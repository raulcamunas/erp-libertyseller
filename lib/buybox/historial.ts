import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { marketplaceById } from '@/lib/types/amazon'
import { aCompetidor, conexionDelCliente, vendedoresInfo } from './datos'
import type { HistorialBB, VentaBB } from './tipos-ui'

/**
 * BUY BOX · EL HISTORIAL DE UN PRODUCTO (la ficha). SOLO SERVIDOR.
 *  · Ventas: los pedidos del tablero de ventas (ventas_lineas, en euros) de este SKU o de su ASIN, pasados a la moneda del país. Sin cancelados.
 *  · Precio: la serie diaria del motor (bb_serie_dia + el día de hoy de bb_estado) y los cambios de precio del registro.
 *  · Competencia: los rivales que han aparecido en ESTE producto (bb_competidores.skus) y cuándo entraron o salieron.
 */
const num = (x: unknown): number | null => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null)
const r2 = (n: number) => Math.round(n * 100) / 100

export async function historialDeProducto(amazonClientId: string, connectionId: string, mkt: string, sku: string, asin: string | null, dias = 90): Promise<HistorialBB | null> {
  const s = createServiceClient()
  if (!(await conexionDelCliente(s, amazonClientId, connectionId))) return null
  const desde = new Date(Date.now() - dias * 86_400_000)
  const desdeDia = desde.toISOString().slice(0, 10)
  const moneda = marketplaceById(mkt)?.currency ?? 'EUR'

  // El mismo producto puede venderse con otro SKU (FBA y FBM, por ejemplo): se junta por ASIN
  const filtroProducto = asin && /^[A-Z0-9]{10}$/.test(asin) ? `sku.eq.${JSON.stringify(sku)},asin.eq.${asin}` : `sku.eq.${JSON.stringify(sku)}`
  const [lineas, serie, estado, cambios, rivales, movs, tipos, info] = await Promise.all([
    s.from('ventas_lineas').select('fecha, marketplace_id, unidades, ventas, promo, canal, estado').eq('connection_id', connectionId).or(filtroProducto).gte('dia', desdeDia).order('fecha', { ascending: false }).limit(2000),
    s.from('bb_serie_dia').select('dia, lecturas, ganadas, precio_min, precio_max, buybox_min, buybox_max').eq('connection_id', connectionId).eq('marketplace_id', mkt).eq('sku', sku).gte('dia', desdeDia).order('dia'),
    s.from('bb_estado').select('dia, dia_lecturas, dia_ganadas, dia_precio_min, dia_precio_max, dia_buybox_min, dia_buybox_max').eq('connection_id', connectionId).eq('marketplace_id', mkt).eq('sku', sku).maybeSingle(),
    s.from('bb_eventos').select('at, tipo, precio_antes, precio_despues').eq('connection_id', connectionId).eq('marketplace_id', mkt).eq('sku', sku).in('tipo', ['precio', 'simulado']).gte('at', desde.toISOString()).order('at').limit(1000),
    s.from('bb_competidores').select('*').eq('connection_id', connectionId).eq('marketplace_id', mkt).contains('skus', [sku]).order('buybox_veces', { ascending: false }).limit(40),
    s.from('bb_eventos').select('at, tipo, vendedor, motivo').eq('connection_id', connectionId).eq('marketplace_id', mkt).eq('sku', sku).in('tipo', ['competidor_entra', 'competidor_sale']).gte('at', desde.toISOString()).order('at', { ascending: false }).limit(60),
    tiposDeCambio(),
    vendedoresInfo(s),
  ])
  if (lineas.error) throw lineas.error

  // ---------- ventas ----------
  const todas = ((lineas.data ?? []) as Array<{ fecha: string; marketplace_id: string; unidades: number; ventas: number | null; promo: number | null; canal: string | null; estado: string | null }>)
    .filter((l) => !/cancel/i.test(l.estado ?? '') && Number(l.unidades) > 0)
  const otros = new Map<string, number>()
  const ventas: VentaBB[] = []
  for (const l of todas) {
    if (l.marketplace_id !== mkt) { otros.set(l.marketplace_id, (otros.get(l.marketplace_id) ?? 0) + Number(l.unidades)); continue }
    const fx = tipos.porEuro[moneda] ?? 1
    const u = Number(l.unidades)
    ventas.push({ fecha: l.fecha, mkt: l.marketplace_id, unidades: u, precio: l.ventas != null && Number(l.ventas) > 0 ? r2((Number(l.ventas) * fx) / u) : null, promo: r2(Number(l.promo ?? 0) * fx), canal: l.canal, estado: l.estado })
  }
  const conPrecio = ventas.filter((v) => v.precio != null)
  const uPrecio = conPrecio.reduce((a, v) => a + v.unidades, 0)
  const hace30 = Date.now() - 30 * 86_400_000
  const porPrecio = new Map<number, number>()
  for (const v of conPrecio) {
    // Al euro (o a 0,50 si el producto vale menos de 20): así se ven los escalones de precio sin que cada céntimo sea una fila
    const paso = v.precio! < 20 ? 0.5 : 1
    const k = Math.round(v.precio! / paso) * paso
    porPrecio.set(k, (porPrecio.get(k) ?? 0) + v.unidades)
  }

  // ---------- serie del motor ----------
  const filas = ((serie.data ?? []) as Array<Record<string, unknown>>).map((x) => ({
    dia: String(x.dia), precioMin: num(x.precio_min), precioMax: num(x.precio_max), buyboxMin: num(x.buybox_min), buyboxMax: num(x.buybox_max),
    pct: Number(x.lecturas) ? Math.round((Number(x.ganadas) / Number(x.lecturas)) * 1000) / 10 : null,
  }))
  const e = estado.data as Record<string, unknown> | null
  if (e?.dia && !filas.some((f) => f.dia === e.dia)) {
    filas.push({ dia: String(e.dia), precioMin: num(e.dia_precio_min), precioMax: num(e.dia_precio_max), buyboxMin: num(e.dia_buybox_min), buyboxMax: num(e.dia_buybox_max), pct: Number(e.dia_lecturas) ? Math.round((Number(e.dia_ganadas) / Number(e.dia_lecturas)) * 1000) / 10 : null })
  }

  return {
    dias, moneda, ventas: ventas.slice(0, 500),
    otrosPaises: [...otros.entries()].map(([m, u]) => ({ mkt: m, unidades: u })).sort((a, b) => b.unidades - a.unidades),
    resumen: {
      unidades: ventas.reduce((a, v) => a + v.unidades, 0), pedidos: ventas.length,
      unidades30: ventas.filter((v) => Date.parse(v.fecha) >= hace30).reduce((a, v) => a + v.unidades, 0),
      precioMedio: uPrecio ? r2(conPrecio.reduce((a, v) => a + v.precio! * v.unidades, 0) / uPrecio) : null,
      precioMin: conPrecio.length ? Math.min(...conPrecio.map((v) => v.precio!)) : null,
      precioMax: conPrecio.length ? Math.max(...conPrecio.map((v) => v.precio!)) : null,
      ingresos: r2(conPrecio.reduce((a, v) => a + v.precio! * v.unidades, 0)),
      ultimaVenta: ventas[0]?.fecha ?? null,
    },
    porPrecio: [...porPrecio.entries()].map(([precio, unidades]) => ({ precio, unidades })).sort((a, b) => a.precio - b.precio),
    serie: filas.sort((a, b) => a.dia.localeCompare(b.dia)),
    cambios: ((cambios.data ?? []) as Array<{ at: string; tipo: string; precio_antes: number | null; precio_despues: number | null }>).map((c) => ({ at: c.at, tipo: c.tipo, antes: num(c.precio_antes), despues: num(c.precio_despues) })),
    rivales: ((rivales.data ?? []) as Array<Record<string, unknown>>).map((c) => aCompetidor(c, info)),
    movimientosRivales: ((movs.data ?? []) as Array<{ at: string; tipo: 'competidor_entra' | 'competidor_sale'; vendedor: string | null; motivo: string | null }>),
  }
}

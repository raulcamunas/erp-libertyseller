import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { emojisDeClientes } from '@/lib/ventas/emoji-servidor'
import { conMemoria } from '@/lib/plataforma/memoria'
import { responsablesDeClientes } from '@/lib/cuentas/datos'
import { marketplaceById } from '@/lib/types/amazon'
import { esGanable } from './decisiones'
import { serieDeBuyBox } from './hoy'
import { leerEvolucion } from './evolucion-servidor'
import { FOEP_VIGENCIA } from './motor'
import type { CuentaDelPanelBB, FilaBB, PanelCuentasBB, PuntoEvolucion } from './tipos-ui'

/**
 * BUY BOX · TODAS LAS CUENTAS (la pantalla de inicio del módulo, sin cliente en la URL; components/buybox/TodasLasCuentas.tsx).
 * Por cliente: su % de Buy Box y la serie de 30 días, cuántas le quitan, cuántas se pueden ganar con margen, los dinámicos, el margen medio, lo
 * de las últimas 24 h (ganadas, perdidas, precios cambiados, fallos), el estado del motor (activo, simulación, freno) y los avisos.
 * Cada cliente se calcula por su lado. Memoria de 2 minutos.
 */

type Servicio = ReturnType<typeof createServiceClient>
const num = (x: unknown) => (x == null ? null : Number.isFinite(Number(x)) ? Number(x) : null)

async function todas<T>(f: (d: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, tope = 40_000): Promise<T[]> {
  const out: T[] = []
  for (let d = 0; d < tope; d += 1000) {
    const { data, error } = await f(d)
    if (error) throw error
    const filas = (data ?? []) as T[]
    out.push(...filas)
    if (filas.length < 1000) break
  }
  return out
}

async function cifrasDeCliente(s: Servicio, amazonClientId: string) {
  const { data: con } = await s.from('amazon_connections').select('id').eq('client_id', amazonClientId).eq('is_active', true)
  const ids = ((con ?? []) as Array<{ id: string }>).map((c) => c.id)
  if (ids.length === 0) return null
  const [{ data: cfgs }, estados, { count: dinamicos }, eventos, evolucion] = await Promise.all([
    s.from('bb_config').select('connection_id, vigilar, modo, frenado_hasta').in('connection_id', ids),
    todas<{ buybox: string | null; leido_at: string | null; dia: string | null; dia_lecturas: number | null; dia_ganadas: number | null; precio_ganar: number | null; suelo_calc: number | null; margen_ganar: number | null; margen_actual_pct: number | null; marketplace_id: string; stock: number | null; precio_nuestro: number | null; foep_estado: string | null; foep_at: string | null }>((d) =>
      s.from('bb_estado').select('buybox, leido_at, dia, dia_lecturas, dia_ganadas, precio_ganar, suelo_calc, margen_ganar, margen_actual_pct, marketplace_id, stock, precio_nuestro, foep_estado, foep_at').in('connection_id', ids).not('leido_at', 'is', null).order('connection_id').order('marketplace_id').order('sku').range(d, d + 999)),
    s.from('bb_productos').select('sku', { count: 'exact', head: true }).in('connection_id', ids).eq('dinamico', true),
    todas<{ tipo: string }>((d) => s.from('bb_eventos').select('tipo').in('connection_id', ids).in('tipo', ['gana', 'pierde', 'precio', 'simulado', 'fallo']).gte('at', new Date(Date.now() - 86_400_000).toISOString()).order('id').range(d, d + 999), 20_000),
    leerEvolucion(s, ids, 30),
  ])
  const config = (cfgs ?? []) as Array<{ vigilar: boolean; modo: string; frenado_hasta: string | null }>
  const vivas = config.filter((c) => c.vigilar)
  const nuestras = estados.filter((e) => e.buybox === 'nuestra').length
  const perdidas = estados.filter((e) => e.buybox === 'de_otro' || e.buybox === 'nadie')
  // El mismo criterio que dentro del cliente (lib/buybox/decisiones.ts): con stock y ganándola BAJANDO, no subiendo
  const ganables = perdidas.filter((e) => esGanable({
    buybox: e.buybox as FilaBB['buybox'], stock: Number(e.stock ?? 0), precio: num(e.precio_nuestro),
    precioGanar: num(e.precio_ganar), suelo: num(e.suelo_calc), margenGanar: num(e.margen_ganar),
    // Como en datos.ts: «no puede ser la destacada» solo si Amazon lo dijo en las 8 h antes de la lectura
    foepEstado: e.foep_estado && e.foep_at && e.leido_at && Date.parse(String(e.leido_at)) - Date.parse(String(e.foep_at)) <= FOEP_VIGENCIA.restoMs ? String(e.foep_estado) : null,
  })).length
  const margenes = estados.map((e) => num(e.margen_actual_pct)).filter((x): x is number => x != null)
  const cuenta = (t: string) => eventos.filter((e) => e.tipo === t).length
  const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
  return {
    vigilada: vivas.length > 0,
    modo: vivas.length === 0 ? null : vivas.some((c) => c.modo === 'simulacion') ? ('simulacion' as const) : ('activo' as const),
    frenado: config.some((c) => c.frenado_hasta != null && Date.parse(c.frenado_hasta) > Date.now()),
    leidas: estados.length,
    nuestras,
    perdidas: perdidas.length,
    ganables,
    dinamicos: dinamicos ?? 0,
    margen: margenes.length ? margenes.reduce((a, b) => a + b, 0) / margenes.length : null,
    ultima: estados.reduce<string | null>((m, e) => (e.leido_at && (!m || e.leido_at > m) ? e.leido_at : m), null),
    paises: [...new Set(estados.map((e) => e.marketplace_id))].map((m) => marketplaceById(m)?.countryCode ?? m.slice(0, 2)),
    gana24: cuenta('gana'),
    pierde24: cuenta('pierde'),
    cambios24: cuenta('precio'),
    simulados24: cuenta('simulado'),
    fallos24: cuenta('fallo'),
    serie: serieDeBuyBox(evolucion.filas, evolucion.porProducto, hoy, estados.filter((e) => e.dia === hoy).map((e) => ({ lecturas: Number(e.dia_lecturas ?? 0), ganadas: Number(e.dia_ganadas ?? 0) }))),
  }
}

const ent = (x: number) => x.toLocaleString('es-ES').replace(/^(\d+)/, (m) => m.replace(/\B(?=(\d{3})+(?!\d))/g, '.'))
const haceTexto = (iso: string) => {
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  return m < 60 ? `${m} min` : `${Math.round(m / 60)} h`
}

async function calculo(clientes: Array<{ slug: string; nombre: string; amazonClientId: string }>): Promise<PanelCuentasBB> {
  const s = createServiceClient()
  const [cifras, emojis, responsables] = await Promise.all([
    Promise.all(clientes.map((c) => cifrasDeCliente(s, c.amazonClientId).catch(() => null))),
    emojisDeClientes(clientes.map((c) => c.nombre)).catch(() => new Map<string, string | null>()),
    responsablesDeClientes(),
  ])
  const cuentas: CuentaDelPanelBB[] = clientes.map((c, i) => {
    const x = cifras[i]
    const base = { slug: c.slug, nombre: c.nombre, emoji: emojis.get(c.nombre) ?? null, responsable: responsables.get(c.amazonClientId) ?? null }
    const vacia = { leidas: 0, nuestras: 0, perdidas: 0, ganables: 0, dinamicos: 0, margen: null, gana24: 0, pierde24: 0, cambios24: 0, simulados24: 0, fallos24: 0, serie: [], avisos: [], paises: [], ultima: null, modo: null, frenado: false }
    if (!x) return { ...base, ...vacia, estado: 'sin_conexion' }
    if (!x.vigilada) return { ...base, ...vacia, estado: 'sin_vigilar' }
    const avisos: CuentaDelPanelBB['avisos'] = []
    if (x.frenado) avisos.push({ texto: 'Freno de emergencia: no escribe precios', tono: 'rojo' })
    if (x.fallos24 > 0) avisos.push({ texto: `${ent(x.fallos24)} fallos al cambiar precios en 24 h`, tono: 'rojo' })
    // Solo si la diferencia pesa: ShoesF gana y pierde ~1.000 al día y la resta va y viene (16 dic: 1.049 frente a 987, nada raro)
    const neto = x.pierde24 - x.gana24
    if (neto >= Math.max(10, x.nuestras * 0.05)) avisos.push({ texto: `Ha perdido ${ent(neto)} más de las que ha ganado en 24 h`, tono: 'rojo' })
    if (x.ganables > 0 && x.dinamicos === 0) avisos.push({ texto: `${ent(x.ganables)} ganables y ningún producto en dinámico`, tono: 'ambar' })
    if (x.ultima && Date.now() - Date.parse(x.ultima) > 3 * 3_600_000) avisos.push({ texto: `Sin lecturas desde hace ${haceTexto(x.ultima)}`, tono: 'ambar' })
    return {
      ...base,
      estado: x.leidas === 0 ? 'esperando' : 'vivo',
      modo: x.modo, frenado: x.frenado, paises: x.paises, ultima: x.ultima,
      leidas: x.leidas, nuestras: x.nuestras, perdidas: x.perdidas, ganables: x.ganables, dinamicos: x.dinamicos, margen: x.margen,
      gana24: x.gana24, pierde24: x.pierde24, cambios24: x.cambios24, simulados24: x.simulados24, fallos24: x.fallos24,
      serie: x.serie, avisos,
    }
  })
  const vivas = cuentas.filter((c) => c.estado === 'vivo')
  const suma = (k: keyof PanelCuentasBB['total']) => vivas.reduce((a, c) => a + c[k], 0)
  const total: PanelCuentasBB['total'] = {
    leidas: suma('leidas'), nuestras: suma('nuestras'), perdidas: suma('perdidas'), ganables: suma('ganables'), dinamicos: suma('dinamicos'),
    gana24: suma('gana24'), pierde24: suma('pierde24'), cambios24: suma('cambios24'), fallos24: suma('fallos24'),
  }
  // La serie de todas las cuentas: se suman lecturas y ganadas de cada día (no se promedian los %)
  // (con la media por producto, lecturas = productos y pct × lecturas = la suma de las partes de cada uno: la media de todas sale igual)
  const dias = new Map<string, { lecturas: number; suma: number; productos: boolean }>()
  for (const c of vivas) {
    for (const p of c.serie) {
      const a = dias.get(p.dia) ?? { lecturas: 0, suma: 0, productos: p.productos != null }
      a.lecturas += p.lecturas
      a.suma += (p.pct / 100) * p.lecturas
      dias.set(p.dia, a)
    }
  }
  const serie: PuntoEvolucion[] = [...dias.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, a]) => ({
    dia, lecturas: a.lecturas, ganadas: Math.round(a.suma), pct: a.lecturas ? Math.round((a.suma / a.lecturas) * 1000) / 10 : 0, ...(a.productos ? { productos: a.lecturas } : {}),
  }))
  return { cuentas, total, serie }
}

export async function cuentasBuyBox(clientes: Array<{ slug: string; nombre: string; amazonClientId: string }>): Promise<PanelCuentasBB> {
  return conMemoria(`cuentasBuyBox:${JSON.stringify(clientes)}`, 120_000, () => calculo(clientes))
}

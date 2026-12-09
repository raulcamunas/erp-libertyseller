import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { conversionDeCuenta, estudiarFba, type MercadoKeepa, type PerfilRival, type TraficoAsin } from './estudio-fba'
import type { Comisiones, Oferta } from './motor'
import { datosDeCliente } from './datos'
import { hay380, reglasDe, type ConfigBB } from './servidor'
import type { FilaBB, FilaEstudio, FuenteTrafico, RespuestaEstudio } from './tipos-ui'

/**
 * BUY BOX · EL ESTUDIO «MÁNDALO A FBA» DE UN CLIENTE. SOLO SERVIDOR. Solo lee.
 *
 * Junta, por cada producto que hoy va por FBM con stock en el almacén: lo que ya tiene la pantalla (precio, Buy Box, coste, comisiones, tarifa FBA
 * si fuera FBA), las ofertas de la última lectura, las visitas de 30 días (bb_trafico, informe de Ventas y tráfico), lo que dice Keepa (bb_mercado)
 * y el perfil de los rivales (bb_competidores). El cálculo es el de lib/buybox/estudio-fba.ts (puro y probado).
 * Pesa (las ofertas de miles de productos): se guarda 5 minutos por cliente.
 */

/** Amazon vendiendo en cada país (además de los que se pongan en Ajustes) */
const AMAZON_CONOCIDOS = ['A1AT7YVPFBWXBL', 'A1X6FK5RDHNB96', 'A3JWKAKR8XB7XF', 'A11IL2PNWYJU7H', 'A3P5ROKL5A1OLE', 'ATVPDKIKX0DER', 'A3DWYIK6Y9EEQB', 'AVDBXBAVVSXLQ']
/** Como mucho tantos productos por estudio (los de más visitas primero); el resto se cuenta */
const MAX_ESTUDIADOS = 2500
const MEMO_MS = 5 * 60_000

const memo = new Map<string, { at: number; datos: Promise<RespuestaEstudio> }>()
export function olvidarEstudio(amazonClientId?: string) {
  if (amazonClientId) memo.delete(amazonClientId)
  else memo.clear()
}

export async function estudioFbaDeCliente(amazonClientId: string, forzar = false): Promise<RespuestaEstudio> {
  const m = memo.get(amazonClientId)
  if (!forzar && m && Date.now() - m.at < MEMO_MS) return m.datos
  const datos = leerEstudio(amazonClientId)
  memo.set(amazonClientId, { at: Date.now(), datos })
  datos.catch(() => memo.delete(amazonClientId))
  if (memo.size > 30) for (const [k, v] of memo) if (Date.now() - v.at > MEMO_MS) memo.delete(k)
  return datos
}

async function paginado<T>(f: (d: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, tope = 40_000): Promise<T[]> {
  const out: T[] = []
  for (let d = 0; d < tope; d += 1000) {
    const { data, error } = await f(d)
    if (error) return out
    out.push(...((data ?? []) as T[]))
    if (((data ?? []) as T[]).length < 1000) break
  }
  return out
}

/** Por qué un producto FBM con stock no se puede estudiar. null = se puede */
function faltaParaEstudiar(f: FilaBB): string | null {
  if (!f.leidoAt) return 'Aún sin leer por el motor'
  if (!f.asin) return 'Sin ASIN'
  if (f.coste == null || !(f.coste > 0) || f.calc.costeLocal == null) return 'Sin coste (ponlo en Ventas › Productos)'
  if (f.feeRefPct == null) return 'Sin comisiones de Amazon todavía'
  if (!(Number(f.feeFbaSiFba) > 0)) return 'Amazon no da la tarifa FBA de este producto'
  if (f.precio == null) return 'Sin precio leído'
  return null
}

async function leerEstudio(amazonClientId: string): Promise<RespuestaEstudio> {
  const s = createServiceClient()
  const [bb, tipos, con380] = await Promise.all([datosDeCliente(amazonClientId), tiposDeCambio(), hay380(s)])
  const porEuro = tipos.porEuro
  const ids = bb.cuentas.map((c) => c.connectionId)
  const cuentaDe = new Map(bb.cuentas.map((c) => [c.connectionId, c]))
  const vacia = (): RespuestaEstudio => ({
    filas: [], resumen: { candidatos: 0, estudiados: 0, manda: 0, prueba: 0, noCompensa: 0, sinDatos: 0, yaGanas: 0, extraMesEur: 0, gananciaEnvioEur: 0, extraMesEurPrueba: 0, unidadesMandar: 0, inversionEur: 0 },
    faltan: [], fuentes: { trafico: [], keepaAsins: 0, keepaFrescos: 0, falta380: !con380 }, sinEstudiar: 0, generado: new Date().toISOString(),
  })
  if (ids.length === 0) return vacia()

  // ---------- quién tiene ya el ASIN por FBA ----------
  const fbaDeAsin = new Map<string, number>()
  // El SKU por FBA de cada ASIN (el primero): una remesa que «repone» manda ESE SKU, no el de FBM
  const skuFbaDeAsin = new Map<string, string>()
  for (const f of bb.filas) if (f.canal === 'FBA' && f.asin) {
    const k = `${f.connectionId}|${f.mkt}|${f.asin}`
    fbaDeAsin.set(k, (fbaDeAsin.get(k) ?? 0) + f.stock)
    if (!skuFbaDeAsin.has(k)) skuFbaDeAsin.set(k, f.sku)
  }

  // ---------- los candidatos ----------
  const candidatos = bb.filas.filter((f) => f.canal === 'FBM' && f.stock > 0)
  const faltan = new Map<string, number>()
  const apuntar = (motivo: string) => faltan.set(motivo, (faltan.get(motivo) ?? 0) + 1)
  let yaGanas = 0
  const aptos: FilaBB[] = []
  for (const f of candidatos) {
    const falta = faltaParaEstudiar(f)
    if (falta) { apuntar(falta); continue }
    const fba = fbaDeAsin.get(`${f.connectionId}|${f.mkt}|${f.asin}`)
    if (fba != null && fba > 0) { apuntar('El ASIN ya está en FBA con stock'); continue }
    if (f.buybox === 'nuestra' && !Number(f.competidoresPrime ?? 0)) { yaGanas++; continue }
    aptos.push(f)
  }

  // ---------- visitas (bb_trafico) y Keepa (bb_mercado) ----------
  const trafico = new Map<string, TraficoAsin>()
  const traficoCuenta = new Map<string, TraficoAsin[]>()
  const fuentesTrafico: FuenteTrafico[] = []
  const mercado = new Map<string, MercadoKeepa & { buybox30: FilaEstudio['buybox30'] }>()
  let keepaFrescos = 0
  if (con380) {
    for (const id of ids) {
      const filasT = await paginado<{ marketplace_id: string; asin: string; desde: string; hasta: string; visitas: number; sesiones: number; buybox_pct: number | null; unidades: number }>(
        (d) => s.from('bb_trafico').select('marketplace_id, asin, desde, hasta, visitas, sesiones, buybox_pct, unidades').eq('connection_id', id).order('marketplace_id').order('asin').range(d, d + 999),
      )
      const lista: TraficoAsin[] = []
      for (const t of filasT) {
        const dias = Math.max(1, Math.round((Date.parse(t.hasta) - Date.parse(t.desde)) / 86_400_000) + 1)
        const x: TraficoAsin = { dias, visitas: Number(t.visitas), sesiones: Number(t.sesiones), buyboxPct: t.buybox_pct == null ? null : Number(t.buybox_pct), unidades: Number(t.unidades) }
        trafico.set(`${id}|${t.marketplace_id}|${t.asin}`, x)
        lista.push(x)
      }
      traficoCuenta.set(id, lista)
    }
    const { data: syncs } = await s.from('bb_trafico_sync').select('connection_id, marketplace_id, estado, leido_at, filas, error').in('connection_id', ids)
    const syncDe = new Map(((syncs ?? []) as Array<Record<string, unknown>>).map((x) => [`${x.connection_id}|${x.marketplace_id}`, x]))
    for (const c of bb.cuentas) {
      if (!c.config.vigilar) continue
      for (const mkt of c.mercados) {
        const x = syncDe.get(`${c.connectionId}|${mkt}`)
        fuentesTrafico.push({
          connectionId: c.connectionId, mkt, estado: (x?.estado as FuenteTrafico['estado']) ?? 'nunca', leidoAt: (x?.leido_at as string | null) ?? null,
          filas: x?.filas == null ? null : Number(x.filas), error: (x?.error as string | null) ?? null,
        })
      }
    }
    const asins = [...new Set(aptos.map((f) => f.asin as string))]
    for (let i = 0; i < asins.length; i += 300) {
      const { data } = await s.from('bb_mercado').select('marketplace_id, asin, ventas_mes, caidas_30, cuota_fba_30, buybox_30, amazon_vende, leido_at').in('asin', asins.slice(i, i + 300))
      for (const k of (data ?? []) as Array<Record<string, unknown>>) {
        mercado.set(`${k.marketplace_id}|${k.asin}`, {
          ventasMes: k.ventas_mes == null ? null : Number(k.ventas_mes), caidas30: k.caidas_30 == null ? null : Number(k.caidas_30),
          cuotaFba30: k.cuota_fba_30 == null ? null : Number(k.cuota_fba_30), amazonVende: k.amazon_vende == null ? null : Boolean(k.amazon_vende),
          buybox30: Array.isArray(k.buybox_30) ? (k.buybox_30 as Array<{ v: string; pct: number; fba: boolean }>).map((b) => ({ v: b.v, pct: Number(b.pct), fba: Boolean(b.fba) })) : null,
        })
        if (Date.now() - Date.parse(String(k.leido_at)) < 3 * 86_400_000) keepaFrescos++
      }
    }
  }

  // ---------- el orden: primero lo que más se ve ----------
  const visitasDe = (f: FilaBB) => trafico.get(`${f.connectionId}|${f.mkt}|${f.asin}`)?.visitas ?? -1
  aptos.sort((a, b) => visitasDe(b) - visitasDe(a) || Number(b.margenGanar ?? -1e9) - Number(a.margenGanar ?? -1e9))
  const aEstudiar = aptos.slice(0, MAX_ESTUDIADOS)

  // ---------- las ofertas de la última lectura ----------
  const ofertasDe = new Map<string, Oferta[]>()
  const porCuenta = new Map<string, string[]>()
  for (const f of aEstudiar) porCuenta.set(f.connectionId, [...(porCuenta.get(f.connectionId) ?? []), f.sku])
  for (const [cid, skus] of porCuenta) {
    const unicos = [...new Set(skus)]
    const trozos: string[][] = []
    for (let i = 0; i < unicos.length; i += 150) trozos.push(unicos.slice(i, i + 150))
    for (let i = 0; i < trozos.length; i += 4) {
      await Promise.all(trozos.slice(i, i + 4).map(async (t) => {
        const { data } = await s.from('bb_estado').select('marketplace_id, sku, ofertas').eq('connection_id', cid).in('sku', t)
        for (const o of (data ?? []) as Array<{ marketplace_id: string; sku: string; ofertas: Oferta[] | null }>) ofertasDe.set(`${cid}|${o.marketplace_id}|${o.sku}`, o.ofertas ?? [])
      }))
    }
  }

  // ---------- los rivales (¿tienen repricer?) ----------
  const rivales = new Map<string, Map<string, PerfilRival>>()
  const comp = await paginado<{ connection_id: string; marketplace_id: string; vendedor: string; reacciones: number; lecturas: number; buybox_veces: number }>(
    (d) => s.from('bb_competidores').select('connection_id, marketplace_id, vendedor, reacciones, lecturas, buybox_veces').in('connection_id', ids).order('lecturas', { ascending: false }).range(d, d + 999), 5000,
  )
  for (const c of comp) {
    const k = `${c.connection_id}|${c.marketplace_id}`
    if (!rivales.has(k)) rivales.set(k, new Map())
    rivales.get(k)!.set(c.vendedor, { reacciones: Number(c.reacciones ?? 0), buyboxPct: Number(c.lecturas) ? (Number(c.buybox_veces ?? 0) / Number(c.lecturas)) * 100 : 0 })
  }

  // ---------- el estudio ----------
  const conversionDe = new Map(ids.map((id) => [id, conversionDeCuenta(traficoCuenta.get(id) ?? [])]))
  const filas: FilaEstudio[] = []
  const vacio = new Map<string, PerfilRival>()
  for (const f of aEstudiar) {
    const cuenta = cuentaDe.get(f.connectionId)
    if (!cuenta) continue
    const cfg = { ...cuenta.config, connectionId: f.connectionId } as ConfigBB
    const fx = Number(porEuro[f.moneda]) > 0 ? Number(porEuro[f.moneda]) : f.moneda === 'EUR' ? 1 : null
    if (fx == null) { apuntar(`Sin tipo de cambio de ${f.moneda}`); continue }
    const reglas = { ...reglasDe(cfg, f.mkt, null, porEuro, f.moneda), ivaPct: f.calc.ivaPct, comisionesConIva: f.calc.comisionesConIva, envioFbm: f.calc.envioFbm, tasaDigital: f.calc.tasaDigital ?? 0 }
    const com: Comisiones = { refPct: f.feeRefPct, fba: f.feeFba, fbaSiFba: f.feeFbaSiFba, otras: f.calc.otras }
    const km = mercado.get(`${f.mkt}|${f.asin}`) ?? null
    const e = estudiarFba({
      precioNuestro: f.precio, envioNuestro: f.calc.envioCobrado ?? null, stock: f.stock, coste: f.calc.costeLocal, com, reglas,
      producto: { margenMinPct: f.margenMinPct, margenMinEur: f.margenMinEur },
      buybox: f.buybox, precioBuybox: f.precioBuybox, envioBuybox: f.envioBuybox, canalBuybox: f.canalBuybox, vendedorBuybox: f.vendedorBuybox,
      ofertas: ofertasDe.get(`${f.connectionId}|${f.mkt}|${f.sku}`) ?? [], amazonVende: f.amazonVende,
      vendedoresAmazon: [...cfg.vendedoresAmazon, ...AMAZON_CONOCIDOS],
      cuotaLecturas: f.diaLecturas > 0 ? f.diaGanadas / f.diaLecturas : null,
      trafico: trafico.get(`${f.connectionId}|${f.mkt}|${f.asin}`) ?? null,
      mercado: km, rivales: rivales.get(`${f.connectionId}|${f.mkt}`) ?? vacio,
      conversionCuenta: conversionDe.get(f.connectionId) ?? null,
      costeLlevar: Math.round(Number(cfg.costeLlevarFba ?? 0) * fx * 100) / 100,
      coberturaDias: cfg.coberturaFbaDias || 45,
      // «Para ganar» de nuestra oferta FBM cuando es el precio que da Amazon (FOEP): la otra forma de ganarla, sin mandar nada
      foepFbm: f.canal === 'FBM' && f.ganarSegunAmazon ? f.precioGanar : null,
    })
    if (e.veredicto === 'sin_datos') { apuntar(e.razones[0] ?? 'Faltan datos'); continue }
    const yaFba = fbaDeAsin.has(`${f.connectionId}|${f.mkt}|${f.asin}`) ? 'sin_stock' as const : null
    if (yaFba) e.razones.unshift('Ya tienes este ASIN en FBA, pero sin stock: es reponer, no empezar.')
    filas.push({
      connectionId: f.connectionId, mkt: f.mkt, sku: f.sku, asin: f.asin, titulo: f.titulo, moneda: f.moneda, stock: f.stock, precio: f.precio,
      buybox: f.buybox, precioBuybox: f.precioBuybox != null ? Math.round((f.precioBuybox + (f.envioBuybox ?? 0)) * 100) / 100 : null, canalBuybox: f.canalBuybox, vendedorBuybox: f.vendedorBuybox,
      ...e, extraMesEur: Math.round((e.extraMes / fx) * 100) / 100, gananciaEnvioEur: Math.round((e.gananciaEnvio / fx) * 100) / 100, yaEnFba: yaFba, skuFba: skuFbaDeAsin.get(`${f.connectionId}|${f.mkt}|${f.asin}`) ?? null, buybox30: km?.buybox30 ?? null, costeEur: f.coste,
    })
  }

  const orden = { manda: 0, prueba: 1, no_compensa: 2, sin_datos: 3 }
  filas.sort((a, b) => orden[a.veredicto] - orden[b.veredicto] || b.extraMesEur - a.extraMesEur)
  const manda = filas.filter((f) => f.veredicto === 'manda')
  const prueba = filas.filter((f) => f.veredicto === 'prueba')
  const noCompensa = filas.filter((f) => f.veredicto === 'no_compensa')
  const r2 = (x: number) => Math.round(x * 100) / 100
  return {
    // Lo que viaja: todo lo que compensa (o se puede probar) y los 150 que más se acercan de los que no
    filas: [...manda.slice(0, 600), ...prueba.slice(0, 600), ...noCompensa.slice(0, 150)],
    resumen: {
      candidatos: candidatos.length, estudiados: filas.length, manda: manda.length, prueba: prueba.length, noCompensa: noCompensa.length,
      sinDatos: [...faltan.values()].reduce((a, n) => a + n, 0), yaGanas,
      extraMesEur: r2(manda.reduce((a, f) => a + f.extraMesEur, 0)), extraMesEurPrueba: r2(prueba.reduce((a, f) => a + f.extraMesEur, 0)),
      unidadesMandar: manda.reduce((a, f) => a + f.mandar, 0),
      gananciaEnvioEur: r2(manda.reduce((a, f) => a + f.gananciaEnvioEur, 0)),
      inversionEur: r2(manda.reduce((a, f) => a + f.mandar * Number(f.costeEur ?? 0), 0)),
    },
    faltan: [...faltan.entries()].map(([motivo, n]) => ({ motivo, n })).sort((a, b) => b.n - a.n),
    fuentes: { trafico: fuentesTrafico, keepaAsins: mercado.size, keepaFrescos, falta380: !con380 },
    sinEstudiar: Math.max(0, aptos.length - aEstudiar.length),
    generado: new Date().toISOString(),
  }
}

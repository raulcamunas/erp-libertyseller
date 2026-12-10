import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { marketplaceById } from '@/lib/types/amazon'
import { compararCanales, datoDudoso, FOEP_NO_ELEGIBLE, FOEP_VIGENCIA, foepVigente, gananciaMinima, limites, precioParaGanar, type Canal, type Comisiones, type Estrategia, type Lectura, type Oferta, type Producto } from './motor'
import { configDeFila, configPorDefecto, costesDelTablero, hay380, quitarFrenoEnMemoria, reglasConEnvio, reglasDe, type ConfigBB } from './servidor'
import { perfilesDeEnvioDeCuenta } from '@/lib/ventas/panel-servidor'
import type { PerfilEnvio } from '@/lib/ventas/envio'
import { reglaVigente } from './regla-amazon-puro'
import { perfilDeRival, type CompetidorBB, type ConfigUI, type CuentaBB, type EventoBB, type FilaBB, type PuntoEvolucion, type RespuestaBB, type VendedorInfo } from './tipos-ui'

/**
 * BUY BOX · LO QUE LEE Y GUARDA LA PANTALLA. SOLO SERVIDOR. El cliente se traduce a SUS conexiones aquí; nada cruza clientes.
 */

type Servicio = ReturnType<typeof createServiceClient>
const num = (x: unknown): number | null => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null)
const esFaltaTabla = (m: string | undefined) => /does not exist|schema cache|Could not find the table/i.test(m ?? '')

export async function conexionesDe(s: Servicio, amazonClientId: string): Promise<Array<{ id: string; name: string; marketplace_ids: string[]; marketplaces_activos: string[] }>> {
  const { data, error } = await s.from('amazon_connections').select('id, name, marketplace_ids, marketplaces_activos').eq('client_id', amazonClientId).eq('is_active', true).order('name')
  if (error) throw error
  return ((data ?? []) as Array<{ id: string; name: string; marketplace_ids: string[] | null; marketplaces_activos: string[] | null }>).map((c) => ({ ...c, marketplace_ids: c.marketplace_ids ?? [], marketplaces_activos: c.marketplaces_activos ?? [] }))
}

/** ¿Es esta conexión de este cliente? La única puerta de las escrituras */
export async function conexionDelCliente(s: Servicio, amazonClientId: string, connectionId: string): Promise<boolean> {
  const { data } = await s.from('amazon_connections').select('id').eq('id', connectionId).eq('client_id', amazonClientId).maybeSingle()
  return Boolean(data)
}

const aUI = (c: ConfigBB): ConfigUI => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { connectionId: _id, ...resto } = c
  return resto
}

async function todas<T>(f: (desde: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, tope = 30_000): Promise<T[]> {
  const out: T[] = []
  for (let desde = 0; desde < tope; desde += 1000) {
    const { data, error } = await f(desde)
    if (error) throw error
    const filas = (data ?? []) as T[]
    out.push(...filas)
    if (filas.length < 1000) break
  }
  return out
}

/**
 * Lo que se manda a la pantalla se guarda 30 s por cliente: con varias pestañas abiertas (o el refresco automático) no se relee la tabla entera cada vez.
 * Cualquier escritura (productos, ajustes, «Leer ahora») lo olvida al momento.
 */
const memo = new Map<string, { at: number; datos: Promise<RespuestaBB> }>()
export function olvidarMemo() { memo.clear() }

export async function datosDeCliente(amazonClientId: string, desde?: string | null): Promise<RespuestaBB> {
  // El refresco de cada minuto pide solo lo leído desde la última vez: pesa poco y no pasa por la memoria
  if (desde && !Number.isNaN(Date.parse(desde))) return leerDatosDeCliente(amazonClientId, new Date(desde).toISOString())
  const m = memo.get(amazonClientId)
  if (m && Date.now() - m.at < 30_000) return m.datos
  const datos = leerDatosDeCliente(amazonClientId)
  memo.set(amazonClientId, { at: Date.now(), datos })
  datos.catch(() => memo.delete(amazonClientId))
  if (memo.size > 50) for (const [k, v] of memo) if (Date.now() - v.at > 30_000) memo.delete(k)
  return datos
}

/** Las ofertas de UN producto (para la ficha) */
export async function ofertasDe(amazonClientId: string, connectionId: string, mkt: string, sku: string): Promise<Oferta[] | null> {
  const s = createServiceClient()
  if (!(await conexionDelCliente(s, amazonClientId, connectionId))) return null
  const { data } = await s.from('bb_estado').select('ofertas').eq('connection_id', connectionId).eq('marketplace_id', mkt).eq('sku', sku).maybeSingle()
  return ((data as { ofertas: Oferta[] | null } | null)?.ofertas ?? [])
}

async function leerDatosDeCliente(amazonClientId: string, desde?: string): Promise<RespuestaBB> {
  const s = createServiceClient()
  const conexiones = await conexionesDe(s, amazonClientId)
  if (conexiones.length === 0) return { cuentas: [], filas: [], evolucion: [] }
  const ids = conexiones.map((c) => c.id)

  const { data: cfgs, error: eCfg } = await s.from('bb_config').select('*').in('connection_id', ids)
  if (eCfg && esFaltaTabla(eCfg.message)) {
    return { cuentas: conexiones.map((c) => ({ connectionId: c.id, nombre: c.name, mercados: [], mercadosPosibles: c.marketplace_ids, config: aUI(configPorDefecto(c.id)) })), filas: [], evolucion: [], faltaMigracion: true }
  }
  const cfgDe = new Map(((cfgs ?? []) as Array<Record<string, unknown>>).map((f) => [String(f.connection_id), configDeFila(f)]))
  const cuentas: CuentaBB[] = conexiones.map((c) => {
    const cfg = cfgDe.get(c.id) ?? configPorDefecto(c.id)
    const mercados = cfg.mercados.length ? cfg.mercados : c.marketplaces_activos.length ? c.marketplaces_activos : c.marketplace_ids
    return { connectionId: c.id, nombre: c.name, mercados, mercadosPosibles: c.marketplace_ids, config: aUI(cfg) }
  })

  // ---------- PARCIAL: solo lo leído desde `desde` (y lo que le hace falta de esos SKU) ----------
  let estadosParciales: Record<string, unknown>[] | null = null
  if (desde) {
    estadosParciales = await todas<Record<string, unknown>>((d) => s.from('bb_estado').select('*').in('connection_id', ids).gt('leido_at', desde).order('connection_id').order('marketplace_id').order('sku').range(d, d + 999), 4000)
    // Si ha cambiado mucho, sale más a cuenta mandarlo todo
    if (estadosParciales.length >= 3000) return datosDeCliente(amazonClientId)
  }
  const skusParcial = estadosParciales ? [...new Set(estadosParciales.map((e) => String(e.sku)))] : null
  /** Con lista de SKU, la consulta va en trozos de 150 (la URL tiene tope); sin lista, paginada entera */
  const porSkus = async <T,>(f: (skus: string[] | null, d: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> => {
    if (!skusParcial) return todas<T>((d) => f(null, d))
    const trozos: string[][] = []
    for (let i = 0; i < skusParcial.length; i += 150) trozos.push(skusParcial.slice(i, i + 150))
    return (await Promise.all(trozos.map((t) => todas<T>((d) => f(t, d))))).flat()
  }
  const [estados, prods, costes, listings, cuentasVentas, tipos, evo] = await Promise.all([
    estadosParciales ?? todas<Record<string, unknown>>((d) => s.from('bb_estado').select('*').in('connection_id', ids).order('connection_id').order('marketplace_id').order('sku').range(d, d + 999)),
    porSkus<Record<string, unknown>>((t, d) => { const q = s.from('bb_productos').select('*').in('connection_id', ids); return (t ? q.in('sku', t) : q).order('connection_id').order('marketplace_id').order('sku').range(d, d + 999) }),
    costesDelTablero(s, ids, skusParcial),
    porSkus<Record<string, unknown>>((t, d) => { const q = s.from('amazon_listings').select('connection_id, marketplace_id, sku, title, marca, quantity, fba_fulfillable_quantity, fulfillment_channel_code').in('connection_id', ids).or('quantity.gt.0,fba_fulfillable_quantity.gt.0'); return (t ? q.in('sku', t) : q).order('id').range(d, d + 999) }),
    s.from('ventas_cuentas').select('connection_id, iva_pct').in('connection_id', ids),
    tiposDeCambio(),
    desde ? Promise.resolve({ data: [] as unknown[] }) : s.rpc('bb_evolucion', { p_conexiones: ids, p_dias: 30 }),
  ])
  const k = (c: unknown, m: unknown, sku: unknown) => `${c}|${m}|${sku}`
  const prodDe = new Map(prods.map((p) => [k(p.connection_id, p.marketplace_id, p.sku), p]))
  const costeDe = costes
  const listingDe = new Map(listings.map((l) => [k(l.connection_id, l.marketplace_id, l.sku), l]))
  const ivaDeCuenta = new Map(((cuentasVentas.data ?? []) as Array<{ connection_id: string; iva_pct: number }>).map((c) => [c.connection_id, num(c.iva_pct)]))

  const hoyMadrid = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
  // «Costo de envío» del tablero de ventas de cada cuenta que no tenga envío propio en Ajustes (lo mismo que usa la pasada)
  const perfilesEnvio = new Map<string, PerfilEnvio[]>(
    await Promise.all(ids.filter((id) => (cfgDe.get(id) ?? configPorDefecto(id)).envioFbm == null).map(async (id) => [id, await perfilesDeEnvioDeCuenta(id).catch(() => [] as PerfilEnvio[])] as const)),
  )
  const filas: FilaBB[] = estados.map((e) => {
    const cid = String(e.connection_id)
    const mkt = String(e.marketplace_id)
    const sku = String(e.sku)
    const p = prodDe.get(k(cid, mkt, sku))
    const l = listingDe.get(k(cid, mkt, sku))
    const moneda = (e.moneda as string | null) ?? marketplaceById(mkt)?.currency ?? 'EUR'
    const costeManual = num(p?.coste)
    const delTablero = costeDe.get(`${cid}|${sku}`) ?? null
    const coste = costeManual ?? delTablero?.coste ?? null
    const fx = tipos.porEuro[moneda] ?? 1
    // Lo mismo que la pasada: sin tipo de cambio de la moneda, el coste no se convierte (y el motor no toca el precio)
    const fxConocido = moneda === 'EUR' || Number(tipos.porEuro[moneda]) > 0
    const cfg = cfgDe.get(cid) ?? configPorDefecto(cid)
    const reglas = reglasConEnvio(reglasDe(cfg, mkt, ivaDeCuenta.get(cid) ?? null, tipos.porEuro, moneda), cfg, perfilesEnvio.get(cid) ?? [], hoyMadrid, sku, mkt, num(e.precio_nuestro) ?? num(e.precio_ganar) ?? num(e.precio_buybox), tipos.porEuro, moneda)
    const ofertas = ((e.ofertas as Oferta[] | null) ?? [])
    const canal = ((e.canal_nuestro as Canal | null) ?? (/AMAZON/i.test(String(l?.fulfillment_channel_code ?? '')) ? 'FBA' : 'FBM')) as Canal
    const com: Comisiones = { refPct: num(e.fee_ref_pct), fba: num(e.fee_fba), fbaSiFba: num(e.fee_fba_si_fba), otras: num(e.fee_otras) }
    const producto: Producto = {
      sku, dinamico: Boolean(p?.dinamico), estrategia: ((p?.estrategia as Estrategia) ?? 'ganar'), suelo: num(p?.suelo), techo: num(p?.techo),
      sueloAuto: p ? p.suelo_auto !== false : true, techoAuto: p ? p.techo_auto !== false : true, margenMinPct: num(p?.margen_min_pct), margenMinEur: num(p?.margen_min_eur),
      coste: coste != null && fxConocido ? Math.round(coste * fx * 100) / 100 : null,
    }
    // El FOEP con la misma vigencia que usó la pasada al leerlo (lib/buybox/motor.ts, foepVigente)
    const leidoMs = e.leido_at ? Date.parse(String(e.leido_at)) : Date.now()
    const foepMs = e.foep_at ? Date.parse(String(e.foep_at)) : null
    const vig = foepVigente(num(e.foep), foepMs, leidoMs, producto.dinamico)
    const foepNoElegible = Boolean(e.foep_estado && FOEP_NO_ELEGIBLE.has(String(e.foep_estado)) && foepMs != null && leidoMs - foepMs <= FOEP_VIGENCIA.restoMs)
    const lect: Lectura = {
      precioNuestro: num(e.precio_nuestro), envioNuestro: num(e.envio_nuestro), canalNuestro: canal, hayOferta: e.hay_oferta !== false,
      buybox: (e.buybox as Lectura['buybox']) ?? 'desconocido', precioBuybox: num(e.precio_buybox), envioBuybox: num(e.envio_buybox), canalBuybox: (e.canal_buybox as Canal | null) ?? null,
      vendedorBuybox: (e.vendedor_buybox as string | null) ?? null, compartida: ofertas.filter((o) => o.g).length > 1, ofertas, foep: vig.foep, foepViejo: vig.viejo, foepNoElegible, amazonVende: ((e.amazon_vende as Lectura['amazonVende']) ?? 'indeterminado'), buyboxMax30: num(e.buybox_max_30),
    }
    const cmp = e.leido_at ? compararCanales(lect, precioParaGanar(lect, reglas), producto, com, reglas) : null
    // Lo que el motor miraría antes de tocar el precio (también en los que no están en dinámico: así se ve ANTES de encenderlo)
    // Solo donde el motor lo miraría: con oferta nuestra y precio (sin eso no toca nada y avisar sería ruido: las FBA sin stock salían todas)
    const dudoso = e.leido_at && producto.coste != null && lect.hayOferta && lect.precioNuestro != null ? datoDudoso(producto, lect, com, reglas, limites(producto, lect, com, reglas)) : null
    return {
      connectionId: cid, mkt, sku, asin: (e.asin as string | null) ?? null, titulo: (l?.title as string | null) ?? null, marca: (l?.marca as string | null) ?? null,
      canal, stock: Number(l?.fba_fulfillable_quantity ?? 0) + Number(l?.quantity ?? 0), moneda,
      precio: lect.precioNuestro, buybox: e.leido_at ? lect.buybox : null, precioBuybox: lect.precioBuybox, envioBuybox: lect.envioBuybox, canalBuybox: lect.canalBuybox, vendedorBuybox: lect.vendedorBuybox,
      compartida: lect.compartida,
      competidores: num(e.competidores), competidoresPrime: num(e.competidores_prime), precioMinRival: num(e.precio_min_rival), amazonVende: (e.amazon_vende as string | null) ?? null,
      // Para subir (con la Buy Box) solo un FOEP reciente; el de hace horas sirve para «Para ganar», no para decir hasta dónde subir
      foep: vig.viejo ? null : vig.foep, foepEstado: foepNoElegible || e.foep_estado === 'disponible' ? String(e.foep_estado) : null,
      ganarSegunAmazon: vig.foep != null && lect.buybox !== 'nuestra' && num(e.precio_ganar) != null && Math.abs(num(e.precio_ganar)! - Math.floor(vig.foep * 100 + 1e-6) / 100) < 0.005,
      precioGanar: num(e.precio_ganar), suelo: num(e.suelo_calc) ?? producto.suelo, techo: num(e.techo_calc) ?? producto.techo, sueloAuto: producto.sueloAuto, techoAuto: producto.techoAuto,
      margenActual: num(e.margen_actual), margenActualPct: num(e.margen_actual_pct), margenGanar: num(e.margen_ganar), margenGanarPct: num(e.margen_ganar_pct),
      decision: (e.decision as string | null) ?? null, objetivo: num(e.precio_objetivo), motivo: (e.motivo as string | null) ?? null,
      leidoAt: (e.leido_at as string | null) ?? null, cambiadoAt: (e.cambiado_at as string | null) ?? null, buyboxDesde: (e.buybox_desde as string | null) ?? null,
      dinamico: producto.dinamico, estrategia: producto.estrategia, margenMinPct: producto.margenMinPct, margenMinEur: producto.margenMinEur ?? null, gananciaMinima: gananciaMinima(producto, reglas),
      coste, costeOrigen: costeManual != null ? 'manual' : delTablero?.origen ?? null,
      dudoso, dinamicoPor: p?.dinamico_por === 'auto' || p?.dinamico_por === 'persona' ? p.dinamico_por : null,
      // El precio automático de Amazon (migración 381): sin la columna, undefined y la pantalla no enseña nada
      reglaAmazon: reglaVigente(e.regla_amazon as string | null | undefined, e.regla_amazon_at as string | null | undefined),
      reglaAmazonB2b: e.regla_amazon_at ? ((e.regla_amazon_b2b as string | null) ?? null) : undefined,
      reglaQuitada: (p?.regla_quitada as string | null | undefined) ?? null,
      reglaQuitandoDesde: (p?.regla_quitando_desde as string | null | undefined) ?? null,
      feeRefPct: com.refPct, feeFba: com.fba, feeFbaSiFba: com.fbaSiFba,
      calc: { ivaPct: reglas.ivaPct, comisionesConIva: reglas.comisionesConIva, envioFbm: reglas.envioFbm, envioCobrado: lect.envioNuestro, tasaDigital: reglas.tasaDigital ?? 0, otras: num(e.fee_otras), costeLocal: producto.coste },
      prioridad: num(e.prioridad), precioOrigen: (e.precio_origen as string | null) ?? null, bajadasHoy: e.dia === hoyMadrid ? Number(e.dia_bajadas ?? 0) : 0, precioEnviado: e.enviado_at ? num(e.precio_enviado) : null,
      // Solo las de HOY: si el producto no se ha leído hoy, las de su último día no son de hoy (el Panel y «Se la reparte» las sumaban)
      diaLecturas: e.dia === hoyMadrid ? Number(e.dia_lecturas ?? 0) : 0, diaGanadas: e.dia === hoyMadrid ? Number(e.dia_ganadas ?? 0) : 0,
      margenFba: cmp?.fba?.importe ?? null, margenFbm: cmp?.fbm?.importe ?? null, mejorCanal: cmp?.mejor ?? null, fbmPuedeGanar: cmp?.fbmPuedeGanar ?? false, canalTexto: cmp?.texto ?? null,
      error: (e.error as string | null) ?? null,
    }
  })

  const porDia = new Map<string, { lecturas: number; ganadas: number }>()
  for (const r of ((evo.data ?? []) as Array<{ dia: string; lecturas: number; ganadas: number }>)) {
    const a = porDia.get(r.dia) ?? { lecturas: 0, ganadas: 0 }
    a.lecturas += Number(r.lecturas)
    a.ganadas += Number(r.ganadas)
    porDia.set(r.dia, a)
  }
  // Hoy, de lo que llevan las filas
  const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
  const deHoy = estados.filter((e) => e.dia === hoy).reduce<{ lecturas: number; ganadas: number }>((a, e) => ({ lecturas: a.lecturas + Number(e.dia_lecturas ?? 0), ganadas: a.ganadas + Number(e.dia_ganadas ?? 0) }), { lecturas: 0, ganadas: 0 })
  if (deHoy.lecturas > 0) porDia.set(hoy, deHoy)
  const evolucion: PuntoEvolucion[] = [...porDia.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, x]) => ({ dia, ...x, pct: x.lecturas ? Math.round((x.ganadas / x.lecturas) * 1000) / 10 : 0 }))

  const hasta = estados.reduce<string | null>((m, e) => (e.leido_at && (!m || String(e.leido_at) > m) ? String(e.leido_at) : m), null)
  if (desde) return { cuentas, filas, evolucion: [], parcial: true, hasta: hasta ?? desde, porEuro: tipos.porEuro }
  return { cuentas, filas, evolucion, vendedores: await vendedoresInfo(s), hasta, porEuro: tipos.porEuro }
}

/** Nombre y valoración de los rivales (Keepa, migración 359). Sin la tabla, vacío */
export async function vendedoresInfo(s: Servicio): Promise<Record<string, VendedorInfo>> {
  const out: Record<string, VendedorInfo> = {}
  const { data, error } = await s.from('bb_vendedores').select('vendedor, nombre, valoracion, valoraciones').limit(20_000)
  if (error) return out
  for (const v of (data ?? []) as Array<{ vendedor: string; nombre: string | null; valoracion: number | null; valoraciones: number | null }>) out[v.vendedor] = { nombre: v.nombre, valoracion: num(v.valoracion), valoraciones: num(v.valoraciones) }
  return out
}

export async function eventosDeCliente(amazonClientId: string, f: { tipo?: string | null; sku?: string | null; antesDe?: number | null; limite?: number }): Promise<EventoBB[]> {
  const s = createServiceClient()
  const ids = (await conexionesDe(s, amazonClientId)).map((c) => c.id)
  if (ids.length === 0) return []
  let q = s.from('bb_eventos').select('*').in('connection_id', ids).order('id', { ascending: false }).limit(Math.min(500, f.limite ?? 300))
  if (f.tipo) q = q.in('tipo', f.tipo.split(','))
  if (f.sku) q = q.eq('sku', f.sku)
  if (f.antesDe) q = q.lt('id', f.antesDe)
  const { data, error } = await q
  if (error) { if (esFaltaTabla(error.message)) return []; throw error }
  return ((data ?? []) as Array<Record<string, unknown>>).map((e) => ({
    id: Number(e.id), connectionId: String(e.connection_id), mkt: String(e.marketplace_id), sku: String(e.sku), asin: (e.asin as string | null) ?? null,
    tipo: e.tipo as EventoBB['tipo'], precioAntes: num(e.precio_antes), precioDespues: num(e.precio_despues), precioBuybox: num(e.precio_buybox),
    vendedor: (e.vendedor as string | null) ?? null, canal: (e.canal as string | null) ?? null, motivo: (e.motivo as string | null) ?? null, usuario: (e.usuario as string | null) ?? null, at: String(e.at),
  }))
}

export async function competidoresDeCliente(amazonClientId: string): Promise<CompetidorBB[]> {
  const s = createServiceClient()
  const ids = (await conexionesDe(s, amazonClientId)).map((c) => c.id)
  if (ids.length === 0) return []
  const { data, error } = await s.from('bb_competidores').select('*').in('connection_id', ids).order('lecturas', { ascending: false }).limit(500)
  if (error) { if (esFaltaTabla(error.message)) return []; throw error }
  const info = await vendedoresInfo(s)
  return ((data ?? []) as Array<Record<string, unknown>>).map((c) => aCompetidor(c, info))
}

/** Una fila de bb_competidores, lista para la pantalla (con su perfil, nombre y valoración) */
export function aCompetidor(c: Record<string, unknown>, info: Record<string, VendedorInfo>): CompetidorBB {
  const lecturas = Number(c.lecturas ?? 0)
  const fba = Number(c.fba_veces ?? 0)
  const fbm = Number(c.fbm_veces ?? 0)
  const base = {
    mkt: String(c.marketplace_id), vendedor: String(c.vendedor), lecturas, buyboxVeces: Number(c.buybox_veces ?? 0),
    buyboxPct: lecturas ? Math.round((Number(c.buybox_veces ?? 0) / lecturas) * 1000) / 10 : 0,
    canal: (fba > fbm * 3 ? 'FBA' : fbm > fba * 3 ? 'FBM' : 'mixto') as CompetidorBB['canal'],
    porDebajoPct: lecturas ? Math.round((Number(c.por_debajo ?? 0) / lecturas) * 1000) / 10 : 0,
    diffMediaPct: lecturas ? Math.round((Number(c.suma_diff_pct ?? 0) / lecturas) * 1000) / 10 : 0,
    bajadas: Number(c.bajadas ?? 0), subidas: Number(c.subidas ?? 0), reacciones: Number(c.reacciones ?? 0),
    productos: ((c.skus as string[] | null) ?? []).length, skus: (c.skus as string[] | null) ?? [], horas: (c.horas as number[] | null) ?? [],
    primeraVez: String(c.primera_vez), ultimaVez: String(c.ultima_vez),
  }
  const v = info[base.vendedor]
  return { ...base, perfil: perfilDeRival(base), nombre: v?.nombre ?? null, valoracion: v?.valoracion ?? null, valoraciones: v?.valoraciones ?? null }
}

/* ------------------------------------------------------------------ */
/* Escrituras                                                          */
/* ------------------------------------------------------------------ */

export interface CambiosProducto {
  dinamico?: boolean
  estrategia?: Estrategia
  suelo?: number | null
  techo?: number | null
  sueloAuto?: boolean
  techoAuto?: boolean
  margenMinPct?: number | null
  margenMinEur?: number | null
  coste?: number | null
}

const ESTRATEGIAS_OK = new Set(['ganar', 'agresiva', 'igualar', 'solo_subir', 'margen'])

export function validarCambios(c: Record<string, unknown>): CambiosProducto | string {
  const out: CambiosProducto = {}
  if ('dinamico' in c) out.dinamico = Boolean(c.dinamico)
  if ('estrategia' in c) { if (!ESTRATEGIAS_OK.has(String(c.estrategia))) return 'Estrategia desconocida'; out.estrategia = c.estrategia as Estrategia }
  for (const k of ['suelo', 'techo', 'margenMinPct', 'margenMinEur', 'coste'] as const) {
    if (k in c) {
      const v = c[k] == null || c[k] === '' ? null : Number(c[k])
      if (v != null && (!Number.isFinite(v) || v < 0 || v > 100_000)) return `Valor no válido en ${k}`
      out[k] = v == null ? null : Math.round(v * 100) / 100
    }
  }
  if ('sueloAuto' in c) out.sueloAuto = Boolean(c.sueloAuto)
  if ('techoAuto' in c) out.techoAuto = Boolean(c.techoAuto)
  if (out.suelo != null && out.techo != null && out.techo < out.suelo) return 'El techo no puede ser menor que el suelo'
  return out
}

/** Guarda los cambios de una lista de SKU (uno, una marca, todos…). Encender el dinámico adelanta su lectura para que actúe ya */
export async function guardarProductos(connectionId: string, items: Array<{ mkt: string; sku: string }>, cambios: CambiosProducto, usuario: string | null, por: 'auto' | 'persona' = 'persona'): Promise<number> {
  const s = createServiceClient()
  // Quién enciende o apaga el dinámico (migración 380): lo que apaga una persona, la puesta en marcha automática no lo vuelve a encender
  const con380 = await hay380(s)
  const filas = items.map((i) => ({
    connection_id: connectionId, marketplace_id: i.mkt, sku: i.sku, updated_at: new Date().toISOString(), updated_by: usuario,
    ...(cambios.dinamico !== undefined ? { dinamico: cambios.dinamico, ...(con380 ? { dinamico_por: por } : {}) } : {}),
    ...(cambios.estrategia !== undefined ? { estrategia: cambios.estrategia } : {}),
    ...(cambios.suelo !== undefined ? { suelo: cambios.suelo } : {}),
    ...(cambios.techo !== undefined ? { techo: cambios.techo } : {}),
    ...(cambios.sueloAuto !== undefined ? { suelo_auto: cambios.sueloAuto } : {}),
    ...(cambios.techoAuto !== undefined ? { techo_auto: cambios.techoAuto } : {}),
    ...(cambios.margenMinPct !== undefined ? { margen_min_pct: cambios.margenMinPct } : {}),
    ...(cambios.margenMinEur !== undefined ? { margen_min_eur: cambios.margenMinEur } : {}),
    ...(cambios.coste !== undefined ? { coste: cambios.coste } : {}),
  }))
  for (let i = 0; i < filas.length; i += 500) {
    let { error } = await s.from('bb_productos').upsert(filas.slice(i, i + 500), { onConflict: 'connection_id,marketplace_id,sku' })
    // Sin la migración 371: si no se pide un mínimo en euros, se guarda lo demás; si se pide, se dice qué falta
    if (error && /margen_min_eur/.test(error.message)) {
      if (cambios.margenMinEur != null) throw new Error('Para la ganancia mínima en euros falta lanzar la migración 371 (371_buybox_ganancia_minima.sql)')
      const sinEur = filas.slice(i, i + 500).map((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== 'margen_min_eur')))
      ;({ error } = await s.from('bb_productos').upsert(sinEur, { onConflict: 'connection_id,marketplace_id,sku' }))
    }
    if (error) throw error
  }
  // Que se lean ya (y el motor actúe con lo nuevo)
  const porMkt = new Map<string, string[]>()
  for (const i of items) porMkt.set(i.mkt, [...(porMkt.get(i.mkt) ?? []), i.sku])
  // Encender el dinámico lo pone el primero de la cola (prioridad 0, migración 360); apagarlo lo devuelve con los demás
  const cambio: Record<string, unknown> = { proxima_at: new Date().toISOString(), ...(cambios.dinamico !== undefined ? { prioridad: cambios.dinamico ? 0 : 2 } : {}) }
  for (const [mkt, skus] of porMkt) {
    for (let i = 0; i < skus.length; i += 300) {
      const { error } = await s.from('bb_estado').update(cambio).eq('connection_id', connectionId).eq('marketplace_id', mkt).in('sku', skus.slice(i, i + 300))
      if (error && 'prioridad' in cambio) await s.from('bb_estado').update({ proxima_at: cambio.proxima_at }).eq('connection_id', connectionId).eq('marketplace_id', mkt).in('sku', skus.slice(i, i + 300))
    }
  }
  olvidarMemo()
  const texto = Object.entries(cambios).map(([k, v]) => `${k}: ${v === null ? 'automático/vacío' : String(v)}`).join(', ')
  const motivo = por === 'auto' && cambios.dinamico === true ? 'Dinámico encendido con «Activar» (puesta en marcha): tiene coste, comisiones y nada raro' : `Cambio a mano: ${texto}`
  const eventos = items.slice(0, 300).map((i) => ({ connection_id: connectionId, marketplace_id: i.mkt, sku: i.sku, tipo: 'manual', motivo: motivo.slice(0, 500), usuario }))
  if (eventos.length > 0) await s.from('bb_eventos').insert(eventos)
  return filas.length
}

const CAMPOS_CONFIG: Record<string, { col: string; tipo: 'bool' | 'num' | 'txt' | 'arr'; min?: number; max?: number; valores?: string[] }> = {
  vigilar: { col: 'vigilar', tipo: 'bool' },
  modo: { col: 'modo', tipo: 'txt', valores: ['activo', 'simulacion'] },
  margenMinPct: { col: 'margen_min_pct', tipo: 'num', min: 0, max: 90 },
  margenMinEur: { col: 'margen_min_eur', tipo: 'num', min: 0, max: 10_000 },
  techoExtraPct: { col: 'techo_extra_pct', tipo: 'num', min: 0, max: 500 },
  pasoBajada: { col: 'paso_bajada', tipo: 'num', min: 0, max: 50 },
  pasoSubidaPct: { col: 'paso_subida_pct', tipo: 'num', min: 0, max: 50 },
  maxCambioPct: { col: 'max_cambio_pct', tipo: 'num', min: 1, max: 90 },
  esperaCambioMin: { col: 'espera_cambio_min', tipo: 'num', min: 2, max: 1440 },
  esperaSubidaMin: { col: 'espera_subida_min', tipo: 'num', min: 5, max: 1440 },
  siNoAlcanza: { col: 'si_no_alcanza', tipo: 'txt', valores: ['mantener', 'suelo'] },
  ventajaPrimePct: { col: 'ventaja_prime_pct', tipo: 'num', min: 0, max: 50 },
  noCompetirAmazon: { col: 'no_competir_amazon', tipo: 'bool' },
  vendedoresIgnorados: { col: 'vendedores_ignorados', tipo: 'arr' },
  vendedoresAmazon: { col: 'vendedores_amazon', tipo: 'arr' },
  comisionesConIva: { col: 'comisiones_con_iva', tipo: 'bool' },
  envioFbm: { col: 'envio_fbm', tipo: 'num', min: 0, max: 500 },
  ivaPorPais: { col: 'iva_por_pais', tipo: 'bool' },
  lecturaDisputadosMin: { col: 'lectura_disputados_min', tipo: 'num', min: 2, max: 1440 },
  lecturaGanadosMin: { col: 'lectura_ganados_min', tipo: 'num', min: 5, max: 1440 },
  lecturaRestoMin: { col: 'lectura_resto_min', tipo: 'num', min: 15, max: 2880 },
  lecturaSinStockMin: { col: 'lectura_sin_stock_min', tipo: 'num', min: 60, max: 10080 },
  mercados: { col: 'mercados', tipo: 'arr' },
  // Blindajes (migración 360)
  maxBajadasDia: { col: 'max_bajadas_dia', tipo: 'num', min: 1, max: 100 },
  bajadaMaxDiaPct: { col: 'bajada_max_dia_pct', tipo: 'num', min: 1, max: 90 },
  stockMinimo: { col: 'stock_minimo', tipo: 'num', min: 0, max: 1000 },
  maxCambiosPasada: { col: 'max_cambios_pasada', tipo: 'num', min: 1, max: 2000 },
  // Puesta en marcha y estudio de FBA (migración 380)
  autoDinamico: { col: 'auto_dinamico', tipo: 'bool' },
  costeLlevarFba: { col: 'coste_llevar_fba', tipo: 'num', min: 0, max: 500 },
  coberturaFbaDias: { col: 'cobertura_fba_dias', tipo: 'num', min: 7, max: 180 },
}

export async function guardarConfig(connectionId: string, cambios: Record<string, unknown>, usuario: string | null): Promise<string | null> {
  const fila: Record<string, unknown> = { connection_id: connectionId, updated_at: new Date().toISOString(), updated_by: usuario }
  for (const [k, v] of Object.entries(cambios)) {
    const c = CAMPOS_CONFIG[k]
    if (!c) continue
    if (c.tipo === 'bool') fila[c.col] = Boolean(v)
    else if (c.tipo === 'txt') { if (!c.valores!.includes(String(v))) return `Valor no válido en ${k}`; fila[c.col] = String(v) }
    else if (c.tipo === 'arr') fila[c.col] = (Array.isArray(v) ? v : String(v ?? '').split(/[\s,;]+/)).map((x) => String(x).trim()).filter(Boolean).slice(0, 200)
    else {
      if (v == null || v === '') { if (k === 'envioFbm' || k === 'margenMinEur' || k === 'costeLlevarFba') { fila[c.col] = null; continue } return `Falta ${k}` }
      const n = Number(v)
      if (!Number.isFinite(n) || n < (c.min ?? -Infinity) || n > (c.max ?? Infinity)) return `${k} fuera de rango (${c.min}–${c.max})`
      fila[c.col] = n
    }
  }
  const s = createServiceClient()
  let { error } = await s.from('bb_config').upsert(fila, { onConflict: 'connection_id' })
  // Sin la migración 380: si no se pide nada de lo suyo (Ajustes manda la configuración entera), se guarda lo demás; si se pide, se dice qué falta
  const DE380 = ['auto_dinamico', 'coste_llevar_fba', 'cobertura_fba_dias']
  if (error && DE380.some((c) => error!.message.includes(c))) {
    if (fila.auto_dinamico === true || fila.coste_llevar_fba != null || (fila.cobertura_fba_dias != null && fila.cobertura_fba_dias !== 45)) return 'Para esto falta lanzar la migración 380 (380_buybox_puesta_en_marcha_y_fba.sql)'
    for (const c of DE380) delete fila[c]
    ;({ error } = await s.from('bb_config').upsert(fila, { onConflict: 'connection_id' }))
  }
  // Sin la migración 360 se guarda todo lo demás (los blindajes se quedan en sus valores de partida hasta que se lance)
  const BLINDAJE = ['max_bajadas_dia', 'bajada_max_dia_pct', 'stock_minimo', 'max_cambios_pasada']
  if (error && BLINDAJE.some((c) => error!.message.includes(c))) {
    for (const c of BLINDAJE) delete fila[c]
    ;({ error } = await s.from('bb_config').upsert(fila, { onConflict: 'connection_id' }))
  }
  if (error && /margen_min_eur/.test(error.message)) return 'Para la ganancia mínima en euros falta lanzar la migración 371 (371_buybox_ganancia_minima.sql)'
  if (error && /auto_dinamico|coste_llevar_fba|cobertura_fba_dias|frenado_/.test(error.message)) return 'Para esto falta lanzar la migración 380 (380_buybox_puesta_en_marcha_y_fba.sql)'
  if (error) throw error
  olvidarMemo()
  return null
}

/** Quita el freno de emergencia de una cuenta (lo puede quitar una persona antes de la media hora) */
export async function quitarFreno(connectionId: string, usuario: string | null): Promise<void> {
  const s = createServiceClient()
  await s.from('bb_config').update({ frenado_hasta: null, frenado_motivo: null, updated_at: new Date().toISOString(), updated_by: usuario }).eq('connection_id', connectionId)
  quitarFrenoEnMemoria(connectionId)
  olvidarMemo()
}

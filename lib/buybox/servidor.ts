import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { conexionDeTrabajo } from '@/lib/plataforma/amazon/conexion'
import { leerOfertas, leerFoep, rolDenegado, MAX_SKUS_OFERTAS, MAX_SKUS_FOEP } from '@/lib/plataforma/buybox/api'
import { leerLoteOfertas, leerLoteFoep } from '@/lib/plataforma/buybox/lectura'
import type { CanalOferta } from '@/lib/plataforma/buybox/tipos'
import { leerTarifas, MAX_SKUS_TARIFAS, type PeticionTarifa } from '@/lib/plataforma/amazon/tarifas'
import { fijarLimitesPrecio } from '@/lib/amazon/sp-api'
import { nombreRegla } from './regla-amazon-puro'
import { bucketFor } from '@/lib/amazon/throttle'
import { AmazonApiError } from '@/lib/amazon/errors'
import { IVA_DE_PAIS } from '@/lib/ventas/panel'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { marketplaceById } from '@/lib/types/amazon'
import { envioDeUnPedido, type PerfilEnvio } from '@/lib/ventas/envio'
import { perfilesDeEnvioDeCuenta } from '@/lib/ventas/panel-servidor'
import {
  barreraEscritura, compararCanales, decidir, FOEP_NO_ELEGIBLE, FOEP_VIGENCIA, foepVigente, margenA, PLAZO_APLICAR_MIN, proximaLectura, REGLAS_POR_DEFECTO,
  type Canal, type Comisiones, type EstadoBuyBox, type Estrategia, type Lectura, type Oferta, type Producto, type Reglas,
} from './motor'
import { aLaVenta, canalDeCodigo, quienLleva, type SkuDelProducto } from './hermanos'

/**
 * BUY BOX · EL SERVIDOR DEL MOTOR. SOLO SERVIDOR: ESCRIBE PRECIOS EN LA TIENDA DE UN CLIENTE.
 *
 * UNA PASADA POR CUENTA (la llama el cron cada minuto):
 *   1. Siembra: los listings con stock de los países vigilados entran en bb_estado (una vez por hora, sin tocar los que ya están).
 *   2. Lee las ofertas de los SKU a los que les toca (bb_estado.proxima_at), de 20 en 20, con el cupo de Amazon (0,5 por segundo).
 *   3. FOEP: una llamada como mucho cada 35 s (40 SKU, Amazon da una cada 30 s): primero los dinámicos (sin la Buy Box y con ella) con el FOEP de
 *      hace más de 30 min; con el cupo que sobra, los demás con stock y SIN la Buy Box cada 6 h (8 dic 2026: para que «Para ganar» sea el precio
 *      que da Amazon y no una estimación). Mira el lote que se lee y el siguiente para llenar los 40.
 *   4. Comisiones: las que no se sepan o tengan más de 3 días, 20 SKU por llamada (y la tarifa FBA «si fuera FBA» para comparar canales).
 *   5. Decide con el motor puro (motor.ts) y, en «activo», escribe el precio CON el mínimo y el máximo de Amazon = suelo y techo
 *      (una red por si algo se tuerce: Amazon no deja publicar fuera). En «simulación» solo lo apunta.
 *   6. Registra: gana/pierde, cada cambio, cada fallo; el patrón de cada rival; y al cambiar de día, una fila de la serie diaria.
 *
 * LO QUE SE ESCRIBE EN LA BASE POR PASADA es pequeño a propósito (la base es pequeña): una fila de bb_estado por SKU leído (upsert en lote),
 * eventos solo cuando PASA algo, y los rivales agregados en una sola escritura.
 */

type Servicio = ReturnType<typeof createServiceClient>

export interface ConfigBB {
  connectionId: string
  vigilar: boolean
  modo: 'activo' | 'simulacion'
  margenMinPct: number
  /** Ganancia mínima por unidad en euros (migración 371). Si está, manda sobre el % */
  margenMinEur: number | null
  techoExtraPct: number
  pasoBajada: number
  pasoSubidaPct: number
  maxCambioPct: number
  esperaCambioMin: number
  esperaSubidaMin: number
  siNoAlcanza: 'mantener' | 'suelo'
  ventajaPrimePct: number
  noCompetirAmazon: boolean
  vendedoresIgnorados: string[]
  vendedoresAmazon: string[]
  comisionesConIva: boolean
  envioFbm: number | null
  ivaPorPais: boolean
  lecturaDisputadosMin: number
  lecturaGanadosMin: number
  lecturaRestoMin: number
  lecturaSinStockMin: number
  mercados: string[]
  maxBajadasDia: number
  bajadaMaxDiaPct: number
  stockMinimo: number
  maxCambiosPasada: number
  /** PUESTA EN MARCHA (migración 380): lo que tiene coste y comisiones se pone en dinámico solo */
  autoDinamico: boolean
  /** Lo que cuesta llevar una unidad a Amazon (transporte + preparación), en euros, para el estudio de FBA. null = 0 */
  costeLlevarFba: number | null
  /** Para cuántos días de venta se propone mandar a FBA */
  coberturaFbaDias: number
  /** FRENO DE EMERGENCIA: hasta esta hora el motor no escribe precios en la cuenta (Amazon rechazó muchos seguidos) */
  frenadoHasta: string | null
  frenadoMotivo: string | null
  existe: boolean
}

export function configPorDefecto(connectionId: string): ConfigBB {
  return {
    connectionId, vigilar: false, modo: 'activo', ...REGLAS_POR_DEFECTO, vendedoresIgnorados: [], vendedoresAmazon: [], envioFbm: null, margenMinEur: null, ivaPorPais: true,
    lecturaDisputadosMin: 5, lecturaGanadosMin: 15, lecturaRestoMin: 60, lecturaSinStockMin: 360, mercados: [], maxCambiosPasada: 150,
    autoDinamico: false, costeLlevarFba: null, coberturaFbaDias: 45, frenadoHasta: null, frenadoMotivo: null, existe: false,
  }
}

const num = (x: unknown): number | null => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null)

export function configDeFila(f: Record<string, unknown>): ConfigBB {
  return {
    connectionId: String(f.connection_id),
    vigilar: Boolean(f.vigilar),
    modo: f.modo === 'simulacion' ? 'simulacion' : 'activo',
    margenMinPct: num(f.margen_min_pct) ?? 10,
    // Migración 371: sin ella la columna no viene y queda null (solo %)
    margenMinEur: num(f.margen_min_eur),
    techoExtraPct: num(f.techo_extra_pct) ?? 25,
    pasoBajada: num(f.paso_bajada) ?? 0.01,
    pasoSubidaPct: num(f.paso_subida_pct) ?? 2,
    maxCambioPct: num(f.max_cambio_pct) ?? 15,
    esperaCambioMin: num(f.espera_cambio_min) ?? 10,
    esperaSubidaMin: num(f.espera_subida_min) ?? 45,
    siNoAlcanza: f.si_no_alcanza === 'suelo' ? 'suelo' : 'mantener',
    ventajaPrimePct: num(f.ventaja_prime_pct) ?? 0,
    noCompetirAmazon: f.no_competir_amazon !== false,
    vendedoresIgnorados: (f.vendedores_ignorados as string[] | null) ?? [],
    vendedoresAmazon: (f.vendedores_amazon as string[] | null) ?? [],
    comisionesConIva: Boolean(f.comisiones_con_iva),
    envioFbm: num(f.envio_fbm),
    ivaPorPais: f.iva_por_pais !== false,
    lecturaDisputadosMin: num(f.lectura_disputados_min) ?? 5,
    lecturaGanadosMin: num(f.lectura_ganados_min) ?? 15,
    lecturaRestoMin: num(f.lectura_resto_min) ?? 60,
    lecturaSinStockMin: num(f.lectura_sin_stock_min) ?? 360,
    mercados: (f.mercados as string[] | null) ?? [],
    maxBajadasDia: num(f.max_bajadas_dia) ?? 6,
    bajadaMaxDiaPct: num(f.bajada_max_dia_pct) ?? 25,
    stockMinimo: num(f.stock_minimo) ?? 0,
    maxCambiosPasada: num(f.max_cambios_pasada) ?? 150,
    // Migración 380: sin ella no vienen y quedan en sus valores de partida
    autoDinamico: f.auto_dinamico === true,
    costeLlevarFba: num(f.coste_llevar_fba),
    coberturaFbaDias: num(f.cobertura_fba_dias) ?? 45,
    frenadoHasta: typeof f.frenado_hasta === 'string' ? f.frenado_hasta : null,
    frenadoMotivo: typeof f.frenado_motivo === 'string' ? f.frenado_motivo : null,
    existe: true,
  }
}

export async function leerConfig(connectionId: string, s: Servicio = createServiceClient()): Promise<ConfigBB> {
  const { data, error } = await s.from('bb_config').select('*').eq('connection_id', connectionId).maybeSingle()
  if (error) throw error
  return data ? configDeFila(data as Record<string, unknown>) : configPorDefecto(connectionId)
}

/** El IVA de un país para esta cuenta: el de cada país (OSS) o el de la cuenta del tablero de ventas */
export function ivaDe(mkt: string, cfg: Pick<ConfigBB, 'ivaPorPais'>, ivaCuenta: number | null): number {
  if (cfg.ivaPorPais) return IVA_DE_PAIS[mkt] ?? ivaCuenta ?? 21
  return IVA_DE_PAIS[mkt] === 0 ? 0 : (ivaCuenta ?? IVA_DE_PAIS[mkt] ?? 21)
}

/** La tasa digital que Amazon suma a sus tarifas en cada país (sale en los pedidos como DigitalServicesFee) */
const TASA_DIGITAL: Record<string, number> = { A1RKKUPIHCS9HS: 0.03, A13V1IB3VIYZZH: 0.03, APJ6JRA9NG5V4: 0.03, A1F83G8C2ARO7P: 0.02 }

/**
 * El envío de un FBM con «Costo de envío» del tablero de ventas, si Ajustes de Buy Box no tiene uno propio (2 dic 2026: Shoplamp salía con
 * 0 € de envío y 9,73 € de margen en un producto que le cuesta 3,60 € mandar). En la moneda del país.
 */
export function reglasConEnvio(reglas: Reglas, cfg: ConfigBB, perfiles: readonly PerfilEnvio[], dia: string, sku: string, mkt: string, precio: number | null, porEuro: Record<string, number>, moneda: string): Reglas {
  if (cfg.envioFbm != null || !perfiles.length) return reglas
  const pais = marketplaceById(mkt)?.countryCode ?? ''
  const fx = porEuro[moneda] ?? 1
  // El país como lo mira el tablero (el del mercado del pedido: lib/ventas/panel-servidor.ts)
  const eur = envioDeUnPedido(perfiles, dia, sku, pais, precio != null ? precio / fx : null, null, porEuro.USD ?? 1)
  if (eur == null) return reglas
  return { ...reglas, envioFbm: Math.round(eur * fx * 100) / 100 }
}

export function reglasDe(cfg: ConfigBB, mkt: string, ivaCuenta: number | null, porEuro: Record<string, number>, moneda: string): Reglas {
  const fx = porEuro[moneda] ?? 1
  return {
    margenMinPct: cfg.margenMinPct, techoExtraPct: cfg.techoExtraPct, pasoBajada: cfg.pasoBajada, pasoSubidaPct: cfg.pasoSubidaPct, maxCambioPct: cfg.maxCambioPct,
    esperaCambioMin: cfg.esperaCambioMin, esperaSubidaMin: cfg.esperaSubidaMin, siNoAlcanza: cfg.siNoAlcanza, ventajaPrimePct: cfg.ventajaPrimePct,
    noCompetirAmazon: cfg.noCompetirAmazon, vendedoresIgnorados: cfg.vendedoresIgnorados, comisionesConIva: cfg.comisionesConIva,
    envioFbm: cfg.envioFbm != null ? Math.round(cfg.envioFbm * fx * 100) / 100 : null,
    tasaDigital: TASA_DIGITAL[mkt] ?? 0,
    // La ganancia mínima de la cuenta va en euros: a la moneda del país
    margenMinEur: cfg.margenMinEur != null ? Math.round(cfg.margenMinEur * fx * 100) / 100 : null,
    ivaPct: ivaDe(mkt, cfg, ivaCuenta),
    maxBajadasDia: cfg.maxBajadasDia, bajadaMaxDiaPct: cfg.bajadaMaxDiaPct, stockMinimo: cfg.stockMinimo,
  }
}

const canalDe = (codigo: string | null | undefined): Canal => (!codigo ? 'desconocido' : /AMAZON/i.test(codigo) ? 'FBA' : 'FBM')

/* ------------------------------------------------------------------ */
/* Siembra                                                              */
/* ------------------------------------------------------------------ */

const sembradoEn = new Map<string, number>()

export async function mercadosDe(s: Servicio, connectionId: string, cfg: ConfigBB): Promise<string[]> {
  // Solo tiendas de Amazon: la cuenta trae también identificadores de mercados que no lo son (y no tienen ofertas)
  const deAmazon = (ids: string[]) => ids.filter((m) => marketplaceById(m))
  if (cfg.mercados.length > 0) return deAmazon(cfg.mercados)
  const { data } = await s.from('amazon_connections').select('marketplace_ids, marketplaces_activos').eq('id', connectionId).maybeSingle()
  const c = data as { marketplace_ids: string[] | null; marketplaces_activos: string[] | null } | null
  return deAmazon((c?.marketplaces_activos?.length ? c.marketplaces_activos : c?.marketplace_ids) ?? [])
}

/** Mete en bb_estado los listings con stock que aún no están (para que les toque leerse). Como mucho una vez por hora por cuenta */
export async function sembrar(s: Servicio, connectionId: string, mercados: string[], forzar = false): Promise<number> {
  const antes = sembradoEn.get(connectionId) ?? 0
  if (!forzar && Date.now() - antes < 3_600_000) return 0
  sembradoEn.set(connectionId, Date.now())
  if (mercados.length === 0) return 0
  let nuevos = 0
  for (let desde = 0; desde < 60_000; desde += 1000) {
    const { data, error } = await s
      .from('amazon_listings')
      .select('marketplace_id, sku, asin, currency, quantity, fba_fulfillable_quantity')
      .eq('connection_id', connectionId)
      .in('marketplace_id', mercados)
      .or('quantity.gt.0,fba_fulfillable_quantity.gt.0')
      .order('id')
      .range(desde, desde + 999)
    if (error) throw error
    const filas = (data ?? []) as Array<{ marketplace_id: string; sku: string; asin: string | null; currency: string | null }>
    if (filas.length === 0) break
    const { error: e2, count } = await s
      .from('bb_estado')
      .upsert(filas.map((f) => ({ connection_id: connectionId, marketplace_id: f.marketplace_id, sku: f.sku, asin: f.asin, moneda: f.currency })), { onConflict: 'connection_id,marketplace_id,sku', ignoreDuplicates: true, count: 'exact' })
    if (e2) throw e2
    nuevos += count ?? 0
    if (filas.length < 1000) break
  }
  return nuevos
}

/* ------------------------------------------------------------------ */
/* La pasada                                                            */
/* ------------------------------------------------------------------ */

export interface ResultadoPasada {
  connectionId: string
  leidos: number
  cambios: number
  simulados: number
  fallos: number
  eventos: number
  errores: string[]
  /** Había otra pasada de esta cuenta en marcha: no se ha hecho nada */
  ocupada?: boolean
  /** Productos que la puesta en marcha automática ha puesto en dinámico en esta pasada */
  encendidos?: number
  /** Se ha echado el freno de emergencia en esta pasada */
  frenada?: boolean
  /** Precios que la barrera final ha parado antes de mandarlos a Amazon */
  bloqueados?: number
}

const ultimaFoep = new Map<string, number>()
const ultimaTarifa = new Map<string, number>()
/** Los motivos por los que Amazon no da la tarifa «si fuera FBA» ya contados: cada uno sale UNA vez por país y arranque (si se repite siempre, no es una avería) */
const motivosTarifaVistos = new Set<string>()

interface FilaEstado {
  marketplace_id: string; sku: string; asin: string | null; moneda: string | null
  buybox: string | null; precio_nuestro: number | null; precio_buybox: number | null; vendedor_buybox: string | null; ofertas: Oferta[] | null
  foep: number | null; foep_at: string | null; foep_estado?: string | null; fee_ref_pct: number | null; fee_fba: number | null; fee_fba_si_fba: number | null; fee_otras: number | null; fees_at: string | null
  canal_nuestro?: string | null; stock?: number | null
  cambiado_at: string | null; subido_at: string | null; buybox_desde: string | null
  decision?: string | null
  dia: string | null; dia_lecturas: number; dia_ganadas: number; dia_precio_min: number | null; dia_precio_max: number | null; dia_buybox_min: number | null; dia_buybox_max: number | null
  buybox_max_30: number | null
}

interface FilaListing { marketplace_id: string; sku: string; asin: string | null; title: string | null; product_type: string | null; fulfillment_channel_code: string | null; currency: string | null; price: number | null; quantity: number | null; fba_fulfillable_quantity: number | null; listing_status?: unknown }

const hoyEnEspana = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })

/** ¿Está la migración 360 (prioridad y blindajes)? Se mira una vez por proceso: sin ella no se mandan sus columnas */
let tiene360: boolean | null = null
async function hay360(s: Servicio): Promise<boolean> {
  if (tiene360 != null) return tiene360
  const { error } = await s.from('bb_estado').select('prioridad').limit(1)
  tiene360 = !error
  return tiene360
}

/** Migración 386 (bb_estado.subida_perdida). Si aún no está, se vuelve a mirar cada 10 min (para que funcione en cuanto se lance, sin reiniciar) */
let tiene386: { si: boolean; at: number } | null = null
async function hay386(s: Servicio): Promise<boolean> {
  if (tiene386 && (tiene386.si || Date.now() - tiene386.at < 10 * 60_000)) return tiene386.si
  const { error } = await s.from('bb_estado').select('subida_perdida').limit(1)
  tiene386 = { si: !error, at: Date.now() }
  return tiene386.si
}

/**
 * VARIOS SKU NUESTROS EN EL MISMO PRODUCTO (10 dic 2026, hermanos.ts): los productos de la cuenta con dos o más SKU nuestros, por país y ASIN.
 * El estado de venta cambia poco: se lee el catálogo una vez cada 10 min por cuenta (no en cada pasada, para no cargar la base).
 */
const hermanosCache = new Map<string, { at: number; porProducto: Map<string, SkuDelProducto[]> }>()
async function hermanosDeCuenta(s: Servicio, connectionId: string): Promise<Map<string, SkuDelProducto[]>> {
  const previo = hermanosCache.get(connectionId)
  if (previo && Date.now() - previo.at < 10 * 60_000) return previo.porProducto
  const filas = await paginado<{ marketplace_id: string; sku: string; asin: string | null; listing_status: unknown; quantity: number | null; fba_fulfillable_quantity: number | null; fulfillment_channel_code: string | null }>(
    (d) => s.from('amazon_listings').select('marketplace_id, sku, asin, listing_status, quantity, fba_fulfillable_quantity, fulfillment_channel_code').eq('connection_id', connectionId).not('asin', 'is', null).order('id').range(d, d + 999), 50_000)
  const grupos = new Map<string, typeof filas>()
  for (const f of filas) {
    const k = `${f.marketplace_id}|${f.asin}`
    grupos.set(k, [...(grupos.get(k) ?? []), f])
  }
  const conVarios = [...grupos.entries()].filter(([, g]) => new Set(g.map((x) => x.sku)).size > 1)
  // Si son dinámicos (el que lo es manda): solo de los SKU con hermanos
  const skusConHermanos = [...new Set(conVarios.flatMap(([, g]) => g.map((x) => x.sku)))]
  const dinamicos = new Set<string>()
  for (let i = 0; i < skusConHermanos.length; i += 150) {
    const { data, error } = await s.from('bb_productos').select('marketplace_id, sku').eq('connection_id', connectionId).eq('dinamico', true).in('sku', skusConHermanos.slice(i, i + 150))
    if (error) throw error
    for (const r of data ?? []) dinamicos.add(`${r.marketplace_id}|${r.sku}`)
  }
  const porProducto = new Map<string, SkuDelProducto[]>()
  for (const [k, g] of conVarios) {
    porProducto.set(k, g.map((x) => ({
      sku: x.sku, estado: x.listing_status, canal: canalDeCodigo(x.fulfillment_channel_code),
      stock: Number(x.quantity ?? 0) + Number(x.fba_fulfillable_quantity ?? 0), dinamico: dinamicos.has(`${x.marketplace_id}|${x.sku}`),
    })))
  }
  hermanosCache.set(connectionId, { at: Date.now(), porProducto })
  return porProducto
}

/** Lee TODAS las filas de una consulta, de 1.000 en 1.000 (el tope de PostgREST: pasarse corta en silencio) */
async function paginado<T>(f: (desde: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, tope = 20_000): Promise<T[]> {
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

/**
 * EL COSTE DE CADA SKU COMO LO VE EL TABLERO DE VENTAS, en euros: el COGS de Ventas › Productos (ventas_costes) y, si no tiene, el del lote más
 * reciente (ventas_costes_lotes, migración 354: las cuentas que llevan el coste por compras). Clave `${connectionId}|${sku}`.
 * Así, al conectar una cuenta nueva y poner sus COGS en el tablero, el motor los usa sin tocar nada más (8 dic 2026).
 */
export async function costesDelTablero(s: Servicio, connectionIds: string[], skus: string[] | null): Promise<Map<string, { coste: number; origen: 'sellerboard' | 'lote' }>> {
  const out = new Map<string, { coste: number; origen: 'sellerboard' | 'lote' }>()
  if (connectionIds.length === 0 || (skus && skus.length === 0)) return out
  const trozos: Array<string[] | null> = []
  if (skus) for (let i = 0; i < skus.length; i += 300) trozos.push(skus.slice(i, i + 300))
  else trozos.push(null)
  for (const t of trozos) {
    const fijos = await paginado<{ connection_id: string; sku: string; coste: number }>((d) => {
      const q = s.from('ventas_costes').select('connection_id, sku, coste').in('connection_id', connectionIds)
      return (t ? q.in('sku', t) : q).order('connection_id').order('sku').range(d, d + 999)
    }, 100_000)
    for (const c of fijos) if (Number(c.coste) >= 0 && Number.isFinite(Number(c.coste))) out.set(`${c.connection_id}|${c.sku}`, { coste: Number(c.coste), origen: 'sellerboard' })
    // Los lotes, del más reciente al más antiguo: el primero de cada SKU es el último comprado. Sin la tabla, nada
    const lotes = await paginado<{ connection_id: string; sku: string; coste: number }>((d) => {
      const q = s.from('ventas_costes_lotes').select('connection_id, sku, coste, fecha').in('connection_id', connectionIds)
      return (t ? q.in('sku', t) : q).order('connection_id').order('sku').order('fecha', { ascending: false }).order('id', { ascending: false }).range(d, d + 999)
    }, 100_000).catch(() => [] as Array<{ connection_id: string; sku: string; coste: number }>)
    for (const l of lotes) {
      const k = `${l.connection_id}|${l.sku}`
      if (!out.has(k) && Number.isFinite(Number(l.coste))) out.set(k, { coste: Number(l.coste), origen: 'lote' })
    }
  }
  return out
}

/** ¿Está la migración 380 (puesta en marcha, freno, estudio FBA)? Se mira una vez por proceso */
let tiene380: boolean | null = null
export async function hay380(s: Servicio): Promise<boolean> {
  if (tiene380 != null) return tiene380
  const { error } = await s.from('bb_productos').select('dinamico_por').limit(1)
  tiene380 = !error
  return tiene380
}

/** ¿Está la migración 381 (el precio automático de Amazon de cada producto)? Sin ella, no se lee ni se quita nada. Solo se recuerda el «sí» */
let tiene381 = false
export async function hay381(s: Servicio): Promise<boolean> {
  if (tiene381) return true
  const { error } = await s.from('bb_productos').select('regla_quitando_desde').limit(1)
  tiene381 = !error
  return tiene381
}

/**
 * PUESTA EN MARCHA AUTOMÁTICA (bb_config.auto_dinamico, migración 380): lo que se vigila, tiene oferta, stock, comisiones leídas y COSTE (el de
 * Ventas › Productos, un lote o el puesto aquí) se pone en dinámico solo. Lo que una persona haya apagado a mano no se vuelve a encender.
 * Como mucho cada 20 minutos por cuenta. Devuelve cuántos se han encendido.
 */
const autoEncendidoEn = new Map<string, number>()
export async function autoEncender(s: Servicio, connectionId: string, mercados: string[], forzar = false): Promise<number> {
  if (!forzar && Date.now() - (autoEncendidoEn.get(connectionId) ?? 0) < 20 * 60_000) return 0
  autoEncendidoEn.set(connectionId, Date.now())
  if (mercados.length === 0 || !(await hay380(s))) return 0
  // Los que Amazon mueve con su precio automático (migración 381) no se encienden solos: se pisarían. Eso se hace con «Pasar al motor»
  const con381 = await hay381(s)
  const estados = (await paginado<{ marketplace_id: string; sku: string; asin: string | null; regla_amazon?: string | null }>((d) =>
    s.from('bb_estado').select(con381 ? 'marketplace_id, sku, asin, regla_amazon' : 'marketplace_id, sku, asin').eq('connection_id', connectionId).in('marketplace_id', mercados).eq('hay_oferta', true).gt('stock', 0).not('fee_ref_pct', 'is', null).order('marketplace_id').order('sku').range(d, d + 999), 60_000))
    .filter((e) => !e.regla_amazon)
  if (estados.length === 0) return 0
  const prods = await paginado<{ marketplace_id: string; sku: string; dinamico: boolean; dinamico_por: string | null; coste: number | null }>((d) =>
    s.from('bb_productos').select('marketplace_id, sku, dinamico, dinamico_por, coste').eq('connection_id', connectionId).order('marketplace_id').order('sku').range(d, d + 999), 60_000)
  const prodDe = new Map(prods.map((p) => [`${p.marketplace_id}|${p.sku}`, p]))
  const costes = await costesDelTablero(s, [connectionId], [...new Set(estados.map((e) => e.sku))])
  const nuevos = estados.filter((e) => {
    const p = prodDe.get(`${e.marketplace_id}|${e.sku}`)
    if (p?.dinamico || p?.dinamico_por === 'persona') return false
    const coste = p?.coste ?? costes.get(`${connectionId}|${e.sku}`)?.coste ?? null
    return coste != null && coste > 0
  }).slice(0, 3000)
  if (nuevos.length === 0) return 0
  const ahora = new Date().toISOString()
  for (let i = 0; i < nuevos.length; i += 500) {
    const { error } = await s.from('bb_productos').upsert(nuevos.slice(i, i + 500).map((e) => ({ connection_id: connectionId, marketplace_id: e.marketplace_id, sku: e.sku, dinamico: true, dinamico_por: 'auto', updated_at: ahora })), { onConflict: 'connection_id,marketplace_id,sku' })
    if (error) throw error
  }
  // Que les toque ya, los primeros de la cola
  const porMkt = new Map<string, string[]>()
  for (const e of nuevos) porMkt.set(e.marketplace_id, [...(porMkt.get(e.marketplace_id) ?? []), e.sku])
  for (const [mkt, lista] of porMkt) {
    for (let i = 0; i < lista.length; i += 300) await s.from('bb_estado').update({ proxima_at: ahora, prioridad: 0 }).eq('connection_id', connectionId).eq('marketplace_id', mkt).in('sku', lista.slice(i, i + 300))
  }
  await s.from('bb_eventos').insert(nuevos.slice(0, 300).map((e) => ({ connection_id: connectionId, marketplace_id: e.marketplace_id, sku: e.sku, asin: e.asin, tipo: 'manual', motivo: 'Dinámico encendido solo: ya tiene coste y comisiones (puesta en marcha automática)' })))
  return nuevos.length
}

/** FRENO DE EMERGENCIA en memoria (por si falta la migración 380 y no se puede guardar en bb_config) */
const frenoEnMemoria = new Map<string, { hasta: number; motivo: string }>()
export const quitarFrenoEnMemoria = (connectionId: string) => { frenoEnMemoria.delete(connectionId) }
/** Con tantos rechazos de Amazon en una pasada (y más que precios aceptados), la cuenta deja de escribir media hora */
export const RECHAZOS_PARA_FRENAR = 5
export const MINUTOS_DE_FRENO = 30

/** La prioridad en la cola: lo que se juega dinero primero */
export function prioridadDe(dinamico: boolean, buybox: string | null | undefined, conStock: boolean): number {
  if (dinamico && buybox !== 'nuestra') return 0
  if (dinamico) return 1
  return conStock ? 2 : 3
}

/** Una sola pasada por cuenta a la vez (el cron y «Leer ahora» podrían cruzarse y pisarse las filas o mandar dos precios) */
const enCurso = new Set<string>()
export const pasadaEnCurso = (connectionId: string) => enCurso.has(connectionId)

export async function pasadaDeCuenta(connectionId: string, opciones: { presupuestoMs: number; forzar?: boolean; skus?: string[] } = { presupuestoMs: 40_000 }): Promise<ResultadoPasada> {
  if (enCurso.has(connectionId)) return { connectionId, leidos: 0, cambios: 0, simulados: 0, fallos: 0, eventos: 0, errores: [], ocupada: true }
  enCurso.add(connectionId)
  try {
    return await pasadaSinCandado(connectionId, opciones)
  } finally {
    enCurso.delete(connectionId)
  }
}

async function pasadaSinCandado(connectionId: string, opciones: { presupuestoMs: number; forzar?: boolean; skus?: string[] }): Promise<ResultadoPasada> {
  const arranque = Date.now()
  const s = createServiceClient()
  const res: ResultadoPasada = { connectionId, leidos: 0, cambios: 0, simulados: 0, fallos: 0, eventos: 0, errores: [] }
  const cfg = await leerConfig(connectionId, s)
  if (!cfg.vigilar && !opciones.forzar) return res
  const conexion = await conexionDeTrabajo(connectionId)
  const mercados = await mercadosDe(s, connectionId, cfg)
  if (mercados.length === 0) return res
  const con360 = await hay360(s)
  const con386 = con360 && (await hay386(s))
  await sembrar(s, connectionId, mercados, opciones.forzar).catch((e) => res.errores.push(`siembra: ${String(e?.message ?? e).slice(0, 160)}`))
  if (cfg.autoDinamico) {
    const n = await autoEncender(s, connectionId, mercados).catch((e) => { res.errores.push(`puesta en marcha: ${String(e?.message ?? e).slice(0, 160)}`); return 0 })
    if (n > 0) res.encendidos = n
  }
  // FRENO DE EMERGENCIA: hasta esa hora no se escribe ningún precio en esta cuenta (se lee y se decide igual, para que se vea qué haría)
  const memoria = frenoEnMemoria.get(connectionId)
  const frenadoHasta = Math.max(cfg.frenadoHasta ? Date.parse(cfg.frenadoHasta) : 0, memoria?.hasta ?? 0)
  const frenado = frenadoHasta > Date.now()
  const motivoFreno = cfg.frenadoMotivo ?? memoria?.motivo ?? ''
  const horaFreno = new Date(frenadoHasta).toLocaleTimeString('es-ES', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' })
  let rechazos = 0
  let primerRechazo: string | null = null
  // Amazon no contesta (límite de peticiones, error suyo, red): no es que rechace el precio, así que no cuenta para el freno; pero no se le
  // siguen mandando precios en esta pasada (fallarían igual): los demás quedan pendientes para la siguiente
  let amazonNoResponde: string | null = null

  // ---------- a quién le toca: lo que se juega dinero primero (dinámicos sin Buy Box, dinámicos, con stock, sin stock) ----------
  // Cuántos caben: Amazon da una lectura de 20 cada 2 s por cuenta; se deja margen para el FOEP, las comisiones y las escrituras
  const limite = Math.max(20, Math.min(1000, Math.floor(opciones.presupuestoMs / 2600) * 20))
  let q = s.from('bb_estado').select('*').eq('connection_id', connectionId).in('marketplace_id', mercados)
  q = opciones.skus?.length ? q.in('sku', opciones.skus.slice(0, 200)) : q.lte('proxima_at', new Date().toISOString())
  const { data: tocan, error } = await (con360 ? q.order('prioridad').order('proxima_at') : q.order('proxima_at')).limit(limite)
  if (error) throw error
  const estados = (tocan ?? []) as unknown as FilaEstado[]
  if (estados.length === 0) return res

  const skus = [...new Set(estados.map((e) => e.sku))]
  const mktsLote = [...new Set(estados.map((e) => e.marketplace_id))]
  const [listings, prods, costes, { data: cuenta }, tipos] = await Promise.all([
    paginado<FilaListing>((d) => s.from('amazon_listings').select('marketplace_id, sku, asin, title, product_type, fulfillment_channel_code, currency, price, quantity, fba_fulfillable_quantity, listing_status').eq('connection_id', connectionId).in('marketplace_id', mktsLote).in('sku', skus).order('id').range(d, d + 999)),
    paginado<Record<string, unknown>>((d) => s.from('bb_productos').select('*').eq('connection_id', connectionId).in('marketplace_id', mktsLote).in('sku', skus).order('marketplace_id').order('sku').range(d, d + 999)),
    costesDelTablero(s, [connectionId], skus),
    s.from('ventas_cuentas').select('iva_pct').eq('connection_id', connectionId).maybeSingle(),
    tiposDeCambio(),
  ])
  const listingDe = new Map(listings.map((l) => [`${l.marketplace_id}|${l.sku}`, l]))
  const prodDe = new Map(prods.map((p) => [`${p.marketplace_id}|${p.sku}`, p]))
  const costeEur = new Map([...costes].map(([k, c]) => [k.slice(connectionId.length + 1), c.coste]))
  const ivaCuenta = num((cuenta as { iva_pct?: number } | null)?.iva_pct)
  // Con varios SKU nuestros en el mismo producto, el que lleva el precio (si no es el propio SKU). Si no se puede leer, como antes
  const llevaDe = new Map<string, string>()
  try {
    const porProducto = await hermanosDeCuenta(s, connectionId)
    for (const e of estados) {
      const asin = listingDe.get(`${e.marketplace_id}|${e.sku}`)?.asin ?? e.asin
      const todos = asin ? porProducto.get(`${e.marketplace_id}|${asin}`) : undefined
      const lleva = todos ? quienLleva(e.sku, todos) : null
      if (lleva) llevaDe.set(`${e.marketplace_id}|${e.sku}`, lleva)
    }
  } catch (e) {
    res.errores.push(`hermanos: ${String((e as Error)?.message ?? e).slice(0, 160)}`)
  }

  const porMercado = new Map<string, FilaEstado[]>()
  for (const e of estados) porMercado.set(e.marketplace_id, [...(porMercado.get(e.marketplace_id) ?? []), e])

  const filasEstado: Record<string, unknown>[] = []
  const eventos: Record<string, unknown>[] = []
  const serie: Record<string, unknown>[] = []
  const rivalesPasada = new Map<string, { mkt: string; v: string; lecturas: number; buybox: number; fba: number; fbm: number; porDebajo: number; diffPct: number; bajadas: number; subidas: number; reacciones: number; skus: Set<string>; hora: number | null }>()
  const ahora = Date.now()
  const iso = new Date(ahora).toISOString()
  const hoy = hoyEnEspana()
  const hora = Number(new Date().toLocaleString('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false })) % 24
  let escritos = 0
  const CONOCIDOS = new Set(['nuestra', 'de_otro', 'nadie'])

  // «Costo de envío» del tablero de ventas: el envío de los FBM si Ajustes no tiene uno propio
  const perfilesEnvio = cfg.envioFbm == null ? await perfilesDeEnvioDeCuenta(connectionId).catch(() => [] as PerfilEnvio[]) : []

  // Todo lo de leer, decidir y escribir va dentro: si algo revienta, lo hecho hasta ahí se guarda igual (abajo)
  try {
  for (const [mkt, grupoSinOrden] of porMercado) {
    const moneda = marketplaceById(mkt)?.currency ?? grupoSinOrden[0]?.moneda ?? 'EUR'
    const reglasMercado = reglasDe(cfg, mkt, ivaCuenta, tipos.porEuro, moneda)
    const fx = tipos.porEuro[moneda] ?? 1
    // BLINDAJE: sin tipo de cambio para la moneda del país, el coste en euros no se puede pasar a esa moneda (con 1 por defecto, un coste de
    // 10 € serían 10 coronas y el suelo saldría por los suelos): sin coste no hay suelo y no se toca
    const fxConocido = moneda === 'EUR' || Number(tipos.porEuro[moneda]) > 0
    // Los dinámicos van en los primeros lotes de su país: si el presupuesto se acaba, que se quede fuera lo que no se juega dinero
    const grupo = [...grupoSinOrden].sort((a, b) => Number(Boolean(prodDe.get(`${mkt}|${b.sku}`)?.dinamico)) - Number(Boolean(prodDe.get(`${mkt}|${a.sku}`)?.dinamico)))

    // El FOEP leído en esta pasada, por SKU (el importe, o null con lo que dijo Amazon): se pide con un lote de adelanto, así que vive en el país
    const foepDe = new Map<string, { importe: number | null; resultado: string | null }>()

    for (let i = 0; i < grupo.length; i += MAX_SKUS_OFERTAS) {
      if (Date.now() - arranque > opciones.presupuestoMs) break
      const lote = grupo.slice(i, i + MAX_SKUS_OFERTAS)
      const skusLote = lote.map((e) => e.sku)
      let lectura: ReturnType<typeof leerLoteOfertas>
      try {
        const r = await leerOfertas(conexion.credenciales, { marketplaceId: mkt, skus: skusLote })
        // Para reconocer la oferta de cada SKU si hay varias nuestras en el mismo producto: el canal (por dónde tiene stock) y el precio
        // (el último que mandó el motor y el del catálogo; el último leído NO, que antes de esto podía ser el de otra oferta)
        const esperado = new Map<string, { canal: CanalOferta | null; precios: Array<number | null> }>(lote.map((est) => {
          const l = listingDe.get(`${mkt}|${est.sku}`)
          const fba = Number(l?.fba_fulfillable_quantity ?? 0) > 0
          const fbm = Number(l?.quantity ?? 0) > 0
          const canalEsperado: CanalOferta | null = fba && !fbm ? 'FBA' : fbm && !fba ? 'FBM' : /AMAZON/i.test(l?.fulfillment_channel_code ?? '') ? 'FBA' : null
          return [est.sku, { canal: canalEsperado, precios: [num((est as unknown as { precio_enviado?: number | null }).precio_enviado), num(l?.price)] }]
        }))
        lectura = leerLoteOfertas(r.datos, skusLote, { nuestroSellerId: conexion.sellingPartnerId, sellersAmazon: cfg.vendedoresAmazon, maxOfertasGuardadas: 20, esperado })
      } catch (e) {
        res.errores.push(`${mkt} ofertas: ${String((e as Error)?.message ?? e).slice(0, 200)}`)
        // No se reintenta en bucle: a estos les toca en 10 min
        for (const est of lote) filasEstado.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, proxima_at: new Date(ahora + 10 * 60_000).toISOString(), error: String((e as Error)?.message ?? e).slice(0, 300) })
        continue
      }

      // ---------- FOEP (una llamada como mucho cada 35 s por cuenta): primero los dinámicos, luego los que no tienen la Buy Box ----------
      // Prioridad (menor = antes): 0 dinámico sin la Buy Box, 1 dinámico con ella, 2 el resto con stock y sin la Buy Box. null = no le hace falta
      const prioridadFoep = (est: FilaEstado): number | null => {
        if (foepDe.has(est.sku) || llevaDe.has(`${mkt}|${est.sku}`)) return null
        const edad = est.foep_at ? ahora - Date.parse(est.foep_at) : Infinity
        // Del lote que se acaba de leer, lo de ahora; del siguiente, lo de la última lectura
        const bb = lectura.porSku.get(est.sku)?.buybox ?? est.buybox
        if (prodDe.get(`${mkt}|${est.sku}`)?.dinamico) return edad > FOEP_VIGENCIA.pedirDinamicoMs ? (bb === 'nuestra' ? 1 : 0) : null
        const l = listingDe.get(`${mkt}|${est.sku}`)
        const stock = l ? Number(l.quantity ?? 0) + Number(l.fba_fulfillable_quantity ?? 0) : Number(est.stock ?? 0)
        if (!(stock > 0) || (bb !== 'de_otro' && bb !== 'nadie')) return null
        return edad > FOEP_VIGENCIA.pedirRestoMs ? 2 : null
      }
      const necesitanFoep = grupo.slice(i, i + 2 * MAX_SKUS_OFERTAS)
        .map((est) => ({ est, pr: prioridadFoep(est) }))
        .filter((x): x is { est: FilaEstado; pr: number } => x.pr != null)
        // A igual prioridad, el que nunca se ha leído y luego el más antiguo
        .sort((a, b) => a.pr - b.pr || (a.est.foep_at ? Date.parse(a.est.foep_at) : 0) - (b.est.foep_at ? Date.parse(b.est.foep_at) : 0))
        .map((x) => x.est.sku).slice(0, MAX_SKUS_FOEP)
      // Sin esperar nunca: si el cupo de Amazon no tiene la ficha (otra parte del ERP la ha gastado) o la cuenta no tiene el rol, otra vez será
      const cupoFoep = bucketFor(connectionId, 'getFeaturedOfferExpectedPriceBatch').availableTokens >= 1
      if (necesitanFoep.length > 0 && cupoFoep && !rolDenegado(connectionId, 'getFeaturedOfferExpectedPriceBatch')
        && Date.now() - (ultimaFoep.get(connectionId) ?? 0) > 35_000 && Date.now() - arranque < opciones.presupuestoMs * 0.85) {
        ultimaFoep.set(connectionId, Date.now())
        try {
          const r = await leerFoep(conexion.credenciales, { marketplaceId: mkt, skus: necesitanFoep, maxIntentos: 1 })
          const lf = leerLoteFoep(r.datos, necesitanFoep, { nuestroSellerId: conexion.sellingPartnerId })
          for (const sku of necesitanFoep) {
            const f = lf.porSku.get(sku)
            // Un fallo de ese SKU (no un «no hay precio») no se apunta: se vuelve a pedir en la siguiente
            if (f) foepDe.set(sku, { importe: f.estado === 'disponible' ? f.importe : null, resultado: f.resultado })
          }
        } catch (e) {
          // Límite de Amazon: se espera un rato sin ensuciar los errores de la pasada (pasa si otra parte del ERP pide FOEP a la vez)
          if (e instanceof AmazonApiError && (e.httpStatus === 429 || e.kind === 'limite')) ultimaFoep.set(connectionId, Date.now() + 90_000)
          else res.errores.push(`${mkt} FOEP: ${String((e as Error)?.message ?? e).slice(0, 160)}`)
        }
      }

      // ---------- comisiones (cada 3 días; lo que falla se reintenta al día siguiente, no en cada pasada) ----------
      const tarifaDe = new Map<string, { refPct: number | null; fba: number | null; otras: number | null; fbaSiFba?: number | null }>()
      const tarifaFallida = new Set<string>()
      // Una oferta FBA sin tarifa FBA (se pidió como FBM porque el listing decía «DEFAULT») se vuelve a pedir a la hora, no a los 3 días: sin esa tarifa el margen
      // y el suelo salen ~5 € más altos de lo real (2 dic 2026: 120 de 277 ofertas FBA de ShoesF)
      // Y una FBM sin la tarifa «si fuera FBA», al día (8 dic 2026: el 16 % de las FBM de ShoesF no la tenían y el estudio de FBA no podía con ellas)
      const sinTarifa = lote.filter((est) => !est.fees_at || ahora - Date.parse(est.fees_at) > 3 * 86_400_000
        || (est.canal_nuestro === 'FBA' && !(Number(est.fee_fba) > 0) && ahora - Date.parse(est.fees_at) > 3_600_000)
        || (est.canal_nuestro === 'FBM' && Number(est.stock) > 0 && !(Number(est.fee_fba_si_fba) > 0) && ahora - Date.parse(est.fees_at) > 86_400_000))
      if (sinTarifa.length > 0 && Date.now() - (ultimaTarifa.get(connectionId) ?? 0) > 2_500 && Date.now() - arranque < opciones.presupuestoMs * 0.8) {
        ultimaTarifa.set(connectionId, Date.now())
        const peticiones: PeticionTarifa[] = []
        for (const est of sinTarifa.slice(0, MAX_SKUS_TARIFAS)) {
          const l = listingDe.get(`${mkt}|${est.sku}`)
          const lo = lectura.porSku.get(est.sku)
          const precio = lo?.precioPropio ?? num(l?.price) ?? lo?.precioBuybox ?? null
          // El canal de la oferta que ve Amazon manda sobre el del listing (que se queda en «DEFAULT» en ofertas que son FBA)
          const canalOferta = lo?.canalPropio && lo.canalPropio !== 'desconocido' ? lo.canalPropio : est.canal_nuestro ?? canalDe(l?.fulfillment_channel_code)
          if (precio && precio > 0) peticiones.push({ sku: est.sku, precio, moneda, esFba: canalOferta === 'FBA' })
        }
        if (peticiones.length > 0) {
          try {
            const t = await leerTarifas(conexion.credenciales, { marketplaceId: mkt, peticiones })
            for (const [sku, x] of t.porSku) tarifaDe.set(sku, { refPct: x.referral != null && x.precioReferencia > 0 ? (x.referralBruto ?? x.referral) / x.precioReferencia : null, fba: x.fba, otras: x.otras })
            for (const p of peticiones) if (!t.porSku.has(p.sku)) tarifaFallida.add(p.sku)
            // La tarifa FBA «si fuera FBA» de los que hoy son FBM, para comparar canales
            const fbm = peticiones.filter((p) => !p.esFba && tarifaDe.has(p.sku)).map((p) => ({ ...p, esFba: true }))
            if (fbm.length > 0) {
              // Aparte: si esta falla, las comisiones de arriba valen igual (y la tarifa FBA que ya se tenía no se pierde, ver `com`)
              try {
                const t2 = await leerTarifas(conexion.credenciales, { marketplaceId: mkt, peticiones: fbm })
                for (const [sku, x] of t2.porSku) { const a = tarifaDe.get(sku); if (a && Number(x.fba) > 0) a.fbaSiFba = x.fba }
                const f0 = t2.fallos.find((f) => !motivosTarifaVistos.has(`${mkt}|${f.codigo}`))
                if (f0) {
                  motivosTarifaVistos.add(`${mkt}|${f0.codigo}`)
                  res.errores.push(`${mkt} tarifa FBA de ${t2.fallos.length} FBM: Amazon dice ${f0.codigo} (${f0.mensaje.slice(0, 120)})`)
                }
              } catch (e) {
                res.errores.push(`${mkt} tarifa FBA de las FBM: ${String((e as Error)?.message ?? e).slice(0, 160)}`)
              }
            }
          } catch (e) {
            res.errores.push(`${mkt} comisiones: ${String((e as Error)?.message ?? e).slice(0, 160)}`)
            for (const p of peticiones) tarifaFallida.add(p.sku)
          }
        }
      }

      // ---------- el ASIN que no da ni el catálogo ni Amazon con las ofertas ----------
      // 8 dic 2026: a ShoesF le faltaba en 2.264 productos de Francia (su catálogo de Francia viene sin ASIN y las ofertas de esos SKU tampoco lo
      // traen). El mismo SKU tiene el mismo ASIN en los demás países en el 99,93 % de los casos (8.470 de 8.476 pares): se toma de ahí, solo si es
      // uno. Consulta pequeña y solo de los que faltan: una vez puesto, no vuelve a hacer falta
      const asinDeOtroPais = new Map<string, string>()
      const sinAsin = lote.filter((est) => !est.asin && !listingDe.get(`${mkt}|${est.sku}`)?.asin && !lectura.porSku.get(est.sku)?.asin).map((est) => est.sku)
      if (sinAsin.length > 0) {
        try {
          const { data } = await s.from('bb_estado').select('sku, asin').eq('connection_id', connectionId).neq('marketplace_id', mkt).in('sku', sinAsin.slice(0, 300)).not('asin', 'is', null)
          const vistos = new Map<string, Set<string>>()
          for (const r of (data ?? []) as Array<{ sku: string; asin: string }>) vistos.set(r.sku, (vistos.get(r.sku) ?? new Set()).add(r.asin))
          for (const [sku, asins] of vistos) if (asins.size === 1) asinDeOtroPais.set(sku, [...asins][0])
        } catch {
          // sin ASIN se sigue igual: solo sirve para el estudio de FBA y para enseñarlo
        }
      }

      // ---------- decidir ----------
      for (const est of lote) {
        // Lo que ya se ha mandado a Amazon de este SKU en esta pasada: si algo falla DESPUÉS, se apunta igual (esperas y bajadas del día)
        let escrito: { precio: number; accion: string; bajadas: number } | null = null
        try {
        const lo = lectura.porSku.get(est.sku)
        const l = listingDe.get(`${mkt}|${est.sku}`)
        const p = prodDe.get(`${mkt}|${est.sku}`)
        const stock = l ? Number(l.quantity ?? 0) + Number(l.fba_fulfillable_quantity ?? 0) : null
        const conStock = (stock ?? 0) > 0
        const dinamico = Boolean(p?.dinamico)
        // Lo lleva otro SKU nuestro del mismo producto: se lee (para verlo), pero ni se mueve ni avisa (hermanos.ts)
        const lleva = llevaDe.get(`${mkt}|${est.sku}`) ?? null
        const mueve = dinamico && !lleva
        if (!lo) {
          filasEstado.push({
            connection_id: connectionId, marketplace_id: mkt, sku: est.sku, leido_at: iso, proxima_at: new Date(ahora + cfg.lecturaRestoMin * 60_000).toISOString(), error: 'Amazon no ha devuelto este SKU', hay_oferta: false,
            ...(con360 ? { stock, prioridad: prioridadDe(dinamico, null, conStock) } : {}),
          })
          continue
        }
        res.leidos++
        const ofertas: Oferta[] = (lectura.ofertasPorSku.get(est.sku) ?? []).map((o) => ({ v: o.v, p: o.p, e: o.e, c: o.c as Canal, g: o.g, n: o.n }))
        // El vendedor de la destacada principal (lib/plataforma/buybox/lectura.ts); las lecturas de antes, la primera marcada
        const vendedorBuybox = lo.vendedorGanador !== undefined ? lo.vendedorGanador : (ofertas.find((o) => o.g)?.v ?? null)
        const t = tarifaDe.get(est.sku)
        const com: Comisiones = {
          refPct: t?.refPct ?? num(est.fee_ref_pct),
          fba: t ? t.fba : num(est.fee_fba),
          // La «si fuera FBA»: la recién leída; si no vino, la FBA de la oferta (si es FBA) o la que ya se tenía (no se borra por un fallo de Amazon)
          fbaSiFba: t ? (t.fbaSiFba ?? (Number(t.fba) > 0 ? t.fba : null) ?? num(est.fee_fba_si_fba)) : num(est.fee_fba_si_fba) ?? num(est.fee_fba),
          otras: t ? t.otras : num(est.fee_otras),
        }
        const canal: Canal = lo.canalPropio !== 'desconocido' ? (lo.canalPropio as Canal) : canalDe(l?.fulfillment_channel_code)
        // Una oferta FBA sin su tarifa FBA (leída como FBM): mientras se vuelve a pedir, la «si fuera FBA» que sí se leyó
        if (canal === 'FBA' && !(Number(com.fba) > 0) && Number(com.fbaSiFba) > 0) com.fba = com.fbaSiFba
        // Lo que se guarda: lo leído ahora o lo que ya había. Lo que usa el motor: solo si está vigente (para mover precios, de hace menos de 45 min)
        const foepLeido = foepDe.get(est.sku)
        const foep = foepLeido ? foepLeido.importe : num(est.foep)
        const foepAt = foepLeido ? ahora : est.foep_at ? Date.parse(est.foep_at) : null
        const vigente = foepVigente(foep, foepAt, ahora, dinamico)
        // Lo que dijo Amazon sin precio: si es «no puede ser la destacada» y es de las últimas horas, el motor no baja (no serviría de nada)
        const foepEstado = foepLeido ? (foepLeido.importe != null ? 'disponible' : foepLeido.resultado) : est.foep_estado ?? null
        const foepNoElegible = Boolean(foepEstado && FOEP_NO_ELEGIBLE.has(foepEstado) && foepAt != null && ahora - foepAt <= FOEP_VIGENCIA.restoMs)
        const costeManualEur = num(p?.coste)
        const cEur = costeManualEur ?? costeEur.get(est.sku) ?? null
        const producto: Producto = {
          sku: est.sku, dinamico, estrategia: ((p?.estrategia as Estrategia) ?? 'ganar'),
          suelo: num(p?.suelo), techo: num(p?.techo), sueloAuto: p ? p.suelo_auto !== false : true, techoAuto: p ? p.techo_auto !== false : true,
          margenMinPct: num(p?.margen_min_pct), margenMinEur: num(p?.margen_min_eur), coste: cEur != null && fxConocido ? Math.round(cEur * fx * 100) / 100 : null,
        }
        // Nuestro precio: el de Amazon si nuestra oferta viene en la respuesta; si no (Amazon solo devuelve las 20 más baratas), el del listing
        let precioNuestro = lo.precioPropio
        let precioOrigen: 'amazon' | 'listing' = 'amazon'
        let hayOferta = lo.hayOfertaPropia
        if (precioNuestro == null && num(l?.price) != null && conStock) {
          // El catálogo se sincroniza de tarde en tarde: si el motor puso un precio hace menos de un día, ese es más fiable que el del listing
          const reciente = est.cambiado_at && ahora - Date.parse(est.cambiado_at) < 86_400_000 && est.precio_nuestro != null
          precioNuestro = reciente ? Number(est.precio_nuestro) : num(l?.price)
          precioOrigen = 'listing'
          // BLINDAJE (10 dic 2026): si Amazon no enseña nuestra oferta y el catálogo dice que no está a la venta (sin BUYABLE), no hay oferta que
          // mover: el motor bajaba el precio de 050005188 en Alemania para ganar una Buy Box que ningún precio podía darle
          hayOferta = aLaVenta(l?.listing_status)
        }
        const lect: Lectura = {
          precioNuestro, envioNuestro: lo.envioPropio, canalNuestro: canal, hayOferta,
          buybox: lo.buybox as EstadoBuyBox, precioBuybox: lo.precioBuybox, envioBuybox: lo.envioBuybox, canalBuybox: (lo.canalGanador as Canal) ?? null,
          vendedorBuybox, compartida: lo.compartida ?? ofertas.filter((o) => o.g).length > 1, ofertas, foep: vigente.foep, foepViejo: vigente.viejo, foepNoElegible, amazonVende: lo.amazon, buyboxMax30: num(est.buybox_max_30), stock, precioOrigen,
          propiaAmbigua: lo.propiaAmbigua === true, otraPropiaGana: lo.otraPropiaGana === true, llevaOtroSku: lleva,
        }
        // Las del país con el envío de este SKU (el de «Costo de envío» si Ajustes no tiene uno)
        // Sin oferta nuestra, el precio de la Buy Box (para los perfiles por precio del pedido)
        const reglas = reglasConEnvio(reglasMercado, cfg, perfilesEnvio, hoy, est.sku, mkt, lect.precioNuestro ?? lect.precioBuybox, tipos.porEuro, moneda)

        // ---------- el día (se cierra la fila del día anterior al cambiar de fecha) ----------
        const nuevoDia = est.dia !== hoy
        const extra = est as unknown as { dia_bajadas?: number; precio_enviado?: number | null; enviado_at?: string | null; subida_perdida?: number | null }
        const bajadasHoy = nuevoDia ? 0 : Number(extra.dia_bajadas ?? 0)
        let subidaPerdida = con386 && !nuevoDia ? num(extra.subida_perdida) : null
        const precioMaxHoy = nuevoDia ? null : num(est.dia_precio_max)
        const precioMinHoy = nuevoDia ? null : num(est.dia_precio_min)

        // Desde cuándo está la Buy Box como ahora (para saber si se reparte): si acaba de cambiar de manos, desde ya
        const cambiaDeManos = est.buybox != null && est.buybox !== lect.buybox && (lect.buybox === 'nuestra' || est.buybox === 'nuestra')
        const d = decidir(producto, lect, com, reglas, { ahora, cambiadoAt: est.cambiado_at ? Date.parse(est.cambiado_at) : null, subidoAt: est.subido_at ? Date.parse(est.subido_at) : null, bajadasHoy, precioMaxHoy, precioMinHoy, lecturasHoy: nuevoDia ? 0 : Number(est.dia_lecturas ?? 0), ganadasHoy: nuevoDia ? 0 : Number(est.dia_ganadas ?? 0), buyboxEstadoDesde: cambiaDeManos ? ahora : est.buybox_desde ? Date.parse(est.buybox_desde) : null, subidaPerdida })
        const mActual = margenA(lect.precioNuestro, producto.coste, com, reglas, canal, 'actual', lect.envioNuestro)
        const mGanar = margenA(d.ganar.precio, producto.coste, com, reglas, canal, 'actual', lect.envioNuestro)
        let precioNuevo = lect.precioNuestro
        let cambiadoAt = est.cambiado_at
        let subidoAt = est.subido_at
        let decisionTexto: string = d.accion
        let motivo: string = d.motivo
        let precioEnviado = extra.precio_enviado ?? null
        let enviadoAt = extra.enviado_at ?? null
        let bajadas = bajadasHoy
        if (cEur != null && !fxConocido) motivo = `Sin tipo de cambio de ${moneda}: el coste no se puede pasar a ${moneda} y no se toca el precio`
        // BLINDAJE: un dato que no cuadra para el precio y se avisa una vez (al entrar en «revisar»)
        if (d.dudoso) {
          decisionTexto = 'revisar'
          if (dinamico && est.decision !== 'revisar') eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'aviso', precio_antes: lect.precioNuestro, motivo: `Precio parado hasta revisarlo: ${d.dudoso}`.slice(0, 600) })
        }

        // ---------- BLINDAJE: ¿aplicó Amazon lo que mandamos? ¿ha cambiado alguien el precio por fuera? ----------
        // Pasado el plazo sin verlo, se avisa y el motor vuelve a decidir, pero el precio mandado se guarda (sin `enviado_at`): si Amazon lo
        // enseña más tarde, es el nuestro que llega tarde, no un cambio de fuera (10 dic 2026: Amazon tarda a veces más de una hora)
        if (con360 && mueve && lo.precioPropio != null) {
          if (precioEnviado != null && enviadoAt) {
            if (Math.abs(lo.precioPropio - precioEnviado) < 0.01) {
              precioEnviado = null
              enviadoAt = null
            } else if (ahora - Date.parse(enviadoAt) > PLAZO_APLICAR_MIN * 60_000) {
              eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'aviso', precio_antes: precioEnviado, precio_despues: lo.precioPropio, motivo: `Amazon no ha aplicado en ${PLAZO_APLICAR_MIN} min el precio que mandamos (${precioEnviado.toFixed(2)}): sigue en ${lo.precioPropio.toFixed(2)}. Revisa si hay reglas de precios automáticos de Amazon en este producto` })
              enviadoAt = null
            }
          } else if (precioEnviado != null && Math.abs(lo.precioPropio - precioEnviado) < 0.01) {
            // El que mandamos, que ha llegado después del plazo
            precioEnviado = null
          } else if (est.precio_nuestro != null && (est as unknown as { precio_origen?: string | null }).precio_origen !== 'listing' && Math.abs(lo.precioPropio - est.precio_nuestro) >= 0.01 && est.cambiado_at && ahora - Date.parse(est.cambiado_at) > 20 * 60_000) {
            eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'aviso', precio_antes: est.precio_nuestro, precio_despues: lo.precioPropio, motivo: `El precio ha cambiado fuera del motor (de ${est.precio_nuestro.toFixed(2)} a ${lo.precioPropio.toFixed(2)}): a mano, en Seller Central o por los precios automáticos de Amazon. Si son los de Amazon, quítalos en este producto o se pisarán` })
            precioEnviado = null
          }
        }

        // ---------- escribir ----------
        const esperandoAmazon = precioEnviado != null && enviadoAt != null && ahora - Date.parse(enviadoAt) < PLAZO_APLICAR_MIN * 60_000
        // BLINDAJE: la barrera final vuelve a mirar el precio que se iría a Amazon (también en simulación, para que se vea)
        const barrera = d.precio != null && d.accion !== 'mantener' ? barreraEscritura(d, lect, reglas, { lectura: lo.moneda, pais: moneda }) : null
        // BLINDAJE: si Amazon también lo mueve con su precio automático (lo leído en las últimas 48 h), el motor no escribe: se pisarían
        const reglaAmazon = (est as unknown as { regla_amazon?: string | null; regla_amazon_at?: string | null })
        const amazonLoMueve = mueve && reglaAmazon.regla_amazon && reglaAmazon.regla_amazon_at && ahora - Date.parse(reglaAmazon.regla_amazon_at) < 2 * 86_400_000 ? reglaAmazon.regla_amazon : null
        if (amazonLoMueve) {
          decisionTexto = 'amazon'
          motivo = `Amazon también le mueve el precio con su precio automático («${nombreRegla(amazonLoMueve)}»): el motor no lo toca para no pisarse. En Productos, el botón «Amazon» se lo quita y lo pasa al motor. Lo que haría: ${d.motivo}`
          if (est.decision !== 'amazon') eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'aviso', precio_antes: lect.precioNuestro, motivo: `En dinámico pero Amazon también lo mueve («${nombreRegla(amazonLoMueve)}»): el motor no escribe hasta que se le quite (botón «Amazon» en Productos)`.slice(0, 600) })
        } else if (barrera) {
          res.bloqueados = (res.bloqueados ?? 0) + 1
          decisionTexto = 'revisar'
          motivo = `Parado antes de mandarlo a Amazon: ${barrera}. El motor quería: ${d.motivo}`
          if (dinamico && est.decision !== 'revisar') eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'aviso', precio_antes: lect.precioNuestro, precio_despues: d.precio, motivo: `Parado antes de mandarlo a Amazon (barrera final): ${barrera}`.slice(0, 600) })
        } else if (d.precio != null && d.accion !== 'mantener') {
          if (cfg.modo === 'activo' && frenado) {
            motivo = `Freno de emergencia hasta las ${horaFreno}: no se escribe ningún precio${motivoFreno ? ` (${motivoFreno.slice(0, 160)})` : ''}. Luego: ${d.motivo}`
            decisionTexto = 'frenado'
          } else if (cfg.modo === 'activo' && esperandoAmazon) {
            // No se manda otro precio encima del que Amazon aún no ha aplicado: se pisarían y no sabríamos cuál quedó
            motivo = `Esperando a que Amazon aplique ${precioEnviado!.toFixed(2)} (mandado ${Math.round((ahora - Date.parse(enviadoAt!)) / 60_000)} min); luego: ${d.motivo}`
            decisionTexto = 'esperando'
          } else if (cfg.modo === 'activo' && amazonNoResponde) {
            motivo = `Amazon no responde ahora (${amazonNoResponde}): se manda en la próxima pasada. Luego: ${d.motivo}`
            decisionTexto = 'pendiente'
          } else if (escritos >= cfg.maxCambiosPasada) {
            motivo = `${d.motivo} · pendiente: tope de ${cfg.maxCambiosPasada} cambios por pasada (sale en la siguiente)`
            decisionTexto = 'pendiente'
          } else if (cfg.modo === 'activo' && l?.product_type) {
            escritos++
            try {
              const r = await fijarLimitesPrecio(conexion.credenciales, { sku: est.sku, marketplaceId: mkt, productType: l.product_type, fulfillmentChannelCode: l.fulfillment_channel_code }, { precio: d.precio, currency: moneda, minimo: d.limites.suelo, maximo: d.limites.techo })
              if (r.status === 'aceptado') {
                res.cambios++
                // El mismo precio que ya se mandó y Amazon no enseñó a tiempo: no es otra bajada (si no, se gastan las del día en mandar lo mismo)
                const repetido = precioEnviado != null && Math.abs(precioEnviado - d.precio) < 0.01
                eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin ?? l?.asin ?? lo.asin ?? asinDeOtroPais.get(est.sku) ?? null, tipo: 'precio', precio_antes: lect.precioNuestro, precio_despues: d.precio, precio_buybox: lect.precioBuybox, vendedor: vendedorBuybox, canal: lect.canalBuybox, motivo: d.motivo })
                precioNuevo = d.precio
                cambiadoAt = iso
                precioEnviado = d.precio
                enviadoAt = iso
                if (d.accion === 'subir') subidoAt = cambiadoAt
                if (d.accion === 'bajar' && !repetido) bajadas++
                escrito = { precio: d.precio, accion: d.accion, bajadas }
              } else {
                res.fallos++
                rechazos++
                primerRechazo ??= (r.message ?? r.issues.map((x) => x.message).join(' · ')).slice(0, 160)
                eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'fallo', precio_antes: lect.precioNuestro, precio_despues: d.precio, motivo: `Amazon no aceptó el precio: ${(r.message ?? r.issues.map((x) => x.message).join(' · ')).slice(0, 300)}` })
                motivo = `Amazon no aceptó ${d.precio.toFixed(2)}: ${(r.message ?? '').slice(0, 160)}`
                decisionTexto = 'fallo'
                // Que no lo reintente en cada pasada: cuenta como cambio para la espera
                cambiadoAt = iso
              }
            } catch (e) {
              const texto = String((e as Error)?.message ?? e)
              if (e instanceof AmazonApiError && e.retryable) {
                // Límite de peticiones, error de Amazon o de red: el precio no se ha rechazado. Ni fallo ni freno: se reintenta en la siguiente pasada
                escritos--
                amazonNoResponde = `${e.httpStatus ?? e.kind}${e.code ? ` ${e.code}` : ''}`.slice(0, 60)
                res.errores.push(`${mkt} escribir: Amazon no responde (${texto.slice(0, 140)})`)
                motivo = `Amazon no responde ahora (${amazonNoResponde}): se manda en la próxima pasada. Luego: ${d.motivo}`
                decisionTexto = 'pendiente'
              } else {
                res.fallos++
                rechazos++
                primerRechazo ??= texto.slice(0, 160)
                eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'fallo', precio_antes: lect.precioNuestro, precio_despues: d.precio, motivo: texto.slice(0, 400) })
                decisionTexto = 'fallo'
                motivo = `No se pudo cambiar: ${texto.slice(0, 200)}`
                cambiadoAt = iso
              }
            }
          } else if (cfg.modo === 'activo') {
            res.fallos++
            motivo = 'Falta el tipo de producto en el catálogo: no se puede cambiar el precio todavía (se rellena con la sincronización del catálogo)'
            decisionTexto = 'fallo'
          } else {
            res.simulados++
            eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'simulado', precio_antes: lect.precioNuestro, precio_despues: d.precio, precio_buybox: lect.precioBuybox, vendedor: vendedorBuybox, canal: lect.canalBuybox, motivo: d.motivo })
            // En simulación el «cambio» cuenta para las esperas y los frenos: así se ve cómo se movería de verdad
            cambiadoAt = iso
            if (d.accion === 'subir') subidoAt = cambiadoAt
            if (d.accion === 'bajar') bajadas++
          }
        }
        if (precioOrigen === 'listing') motivo += ' · nuestro precio sale del listing (nuestra oferta no está entre las 20 más baratas)'

        // ---------- gana / pierde (solo entre estados conocidos: «sin dato» no es ganar ni perder) ----------
        let buyboxDesde = est.buybox_desde
        if (est.buybox && CONOCIDOS.has(est.buybox) && CONOCIDOS.has(lect.buybox) && est.buybox !== lect.buybox && (lect.buybox === 'nuestra' || est.buybox === 'nuestra')) {
          const gana = lect.buybox === 'nuestra'
          buyboxDesde = iso
          // BLINDAJE (10 dic 2026): la perdemos (se la lleva otro o Amazon la quita) justo después de subir: lo último que hizo el motor fue
          // subir, hace menos de 3 h, y Amazon ya no estaba esperando a aplicar nada. Ese precio es demasiado y hoy no se vuelve a subir (motor.ts)
          if (con386 && !gana && lect.hayOferta && lect.precioNuestro != null && est.subido_at && est.subido_at === est.cambiado_at
            && ahora - Date.parse(est.subido_at) < 3 * 3_600_000 && !esperandoAmazon) {
            subidaPerdida = Math.min(subidaPerdida ?? Infinity, lect.precioNuestro)
          }
          if (!lleva) eventos.push({
            connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: gana ? 'gana' : 'pierde', precio_antes: est.precio_nuestro, precio_despues: lect.precioNuestro, precio_buybox: lect.precioBuybox,
            vendedor: gana ? null : vendedorBuybox, canal: lect.canalBuybox,
            motivo: gana
              ? `Ganamos la Buy Box a ${lect.precioNuestro?.toFixed(2) ?? '?'}${est.vendedor_buybox ? ` (la tenía ${est.vendedor_buybox})` : ''}`
              : porQuePerdemos(lect, est),
          })
        } else if (!est.buybox || !buyboxDesde) buyboxDesde = iso

        // ---------- rivales que entran y salen (solo en los dinámicos y entre los que compiten de verdad: ±30 % de nuestro precio) ----------
        if (mueve && est.ofertas && lect.precioNuestro != null) {
          const cerca = (o: Oferta) => !o.n && o.p != null && Math.abs(o.p - lect.precioNuestro!) / lect.precioNuestro! <= 0.3
          const antes = new Set(est.ofertas.filter(cerca).map((o) => o.v))
          const ahoraSet = new Set(ofertas.filter(cerca).map((o) => o.v))
          for (const v of ahoraSet) if (!antes.has(v) && !est.ofertas.some((o) => o.v === v)) eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'competidor_entra', vendedor: v, precio_buybox: lect.precioBuybox, canal: ofertas.find((o) => o.v === v)?.c ?? null, motivo: `Entra un vendedor nuevo a ${ofertas.find((o) => o.v === v)?.p?.toFixed(2) ?? '?'}` })
          for (const v of antes) if (!ofertas.some((o) => o.v === v)) eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'competidor_sale', vendedor: v, motivo: 'Este vendedor ya no tiene oferta' })
        }

        // ---------- patrón de los rivales ----------
        const nuestro = (lect.precioNuestro ?? 0) + (lect.envioNuestro ?? 0)
        for (const o of ofertas) {
          if (o.n || o.p == null) continue
          const k = `${mkt}|${o.v}`
          const r = rivalesPasada.get(k) ?? { mkt, v: o.v, lecturas: 0, buybox: 0, fba: 0, fbm: 0, porDebajo: 0, diffPct: 0, bajadas: 0, subidas: 0, reacciones: 0, skus: new Set<string>(), hora: null }
          r.lecturas++
          if (o.g) { r.buybox++; r.hora = hora }
          if (o.c === 'FBA') r.fba++
          else if (o.c === 'FBM') r.fbm++
          const suyo = o.p + (o.e ?? 0)
          if (nuestro > 0) { if (suyo < nuestro) r.porDebajo++; r.diffPct += (suyo - nuestro) / nuestro }
          const previo = est.ofertas?.find((x) => x.v === o.v)
          if (previo?.p != null && Math.abs(o.p - previo.p) >= 0.01) {
            if (o.p < previo.p) {
              r.bajadas++
              if (est.cambiado_at && ahora - Date.parse(est.cambiado_at) < 60 * 60_000) r.reacciones++
            } else r.subidas++
          }
          r.skus.add(est.sku)
          rivalesPasada.set(k, r)
        }

        // ---------- serie del día ----------
        let dia = est.dia
        let diaLect = est.dia_lecturas ?? 0
        let diaGan = est.dia_ganadas ?? 0
        let pMin = num(est.dia_precio_min), pMax = num(est.dia_precio_max), bMin = num(est.dia_buybox_min), bMax = num(est.dia_buybox_max)
        let max30 = num(est.buybox_max_30)
        if (nuevoDia) {
          if (dia && diaLect > 0) serie.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, dia, lecturas: diaLect, ganadas: diaGan, precio_min: pMin, precio_max: pMax, buybox_min: bMin, buybox_max: bMax })
          // El máximo «de 30 días» se va olvidando: un 3 % al día (un pico de hace un mes ya no infla el techo)
          if (max30 != null) max30 = Math.round(Math.max(bMax ?? 0, max30 * 0.97) * 100) / 100 || null
          dia = hoy; diaLect = 0; diaGan = 0; pMin = pMax = bMin = bMax = null
        }
        diaLect++
        if (lect.buybox === 'nuestra') diaGan++
        for (const x of [lect.precioNuestro, precioNuevo]) if (x != null) { pMin = Math.min(pMin ?? Infinity, x); pMax = Math.max(pMax ?? -Infinity, x) }
        if (lect.precioBuybox != null) { bMin = Math.min(bMin ?? Infinity, lect.precioBuybox); bMax = Math.max(bMax ?? -Infinity, lect.precioBuybox) }
        max30 = Math.max(max30 ?? 0, lect.precioBuybox ?? 0) || null

        const canales = compararCanales(lect, d.ganar, producto, com, reglas)
        const proxima = d.precio != null && cfg.modo === 'activo' && decisionTexto !== 'fallo'
          ? ahora + 6 * 60_000
          : decisionTexto === 'pendiente'
            ? ahora + 60_000
            : decisionTexto === 'esperando'
              ? ahora + 5 * 60_000
            : proximaLectura(mueve, lect, conStock, { disputadosMin: cfg.lecturaDisputadosMin, ganadosMin: cfg.lecturaGanadosMin, restoMin: cfg.lecturaRestoMin, sinStockMin: cfg.lecturaSinStockMin }, ahora)
        filasEstado.push({
          connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin ?? l?.asin ?? lo.asin ?? asinDeOtroPais.get(est.sku) ?? null, moneda,
          precio_nuestro: precioNuevo, envio_nuestro: lect.envioNuestro, canal_nuestro: canal, hay_oferta: lect.hayOferta,
          buybox: lect.buybox, precio_buybox: lect.precioBuybox, envio_buybox: lect.envioBuybox, canal_buybox: lect.canalBuybox, vendedor_buybox: vendedorBuybox,
          competidores: lo.competidores, competidores_prime: lo.competidoresPrime, precio_min_rival: lo.precioCompetidorMin, amazon_vende: lo.amazon, ofertas,
          foep, foep_at: foepLeido ? iso : est.foep_at,
          // Con precio, «disponible»; sin él, lo que dijo Amazon (OFFER_NOT_ELIGIBLE, NO_COMPETING_OFFER…): dice por qué no se puede ganar
          ...(foepLeido ? { foep_estado: foepLeido.importe != null ? 'disponible' : (foepLeido.resultado ?? 'no_disponible').slice(0, 60) } : {}),
          fee_ref_pct: com.refPct, fee_fba: com.fba, fee_fba_si_fba: com.fbaSiFba, fee_otras: com.otras,
          fees_at: t ? iso : tarifaFallida.has(est.sku) ? new Date(ahora - 2 * 86_400_000).toISOString() : est.fees_at,
          suelo_calc: d.limites.suelo, techo_calc: d.limites.techo, precio_ganar: d.ganar.precio,
          margen_actual: mActual?.importe ?? null, margen_actual_pct: mActual?.pct ?? null, margen_ganar: mGanar?.importe ?? null, margen_ganar_pct: mGanar?.pct ?? null,
          decision: decisionTexto, precio_objetivo: d.precio, motivo: `${motivo}${canales.mejor ? ` · ${canales.texto}` : ''}`.slice(0, 700),
          leido_at: iso, proxima_at: new Date(proxima).toISOString(),
          cambiado_at: cambiadoAt, subido_at: subidoAt, buybox_desde: buyboxDesde,
          dia, dia_lecturas: diaLect, dia_ganadas: diaGan, dia_precio_min: pMin, dia_precio_max: pMax, dia_buybox_min: bMin, dia_buybox_max: bMax, buybox_max_30: max30, error: null,
          ...(con360 ? { stock, prioridad: prioridadDe(mueve, lect.buybox, conStock), precio_enviado: precioEnviado, enviado_at: enviadoAt, dia_bajadas: bajadas, precio_origen: precioOrigen } : {}),
          ...(con386 ? { subida_perdida: subidaPerdida } : {}),
        })
        } catch (e) {
          // BLINDAJE: un SKU que revienta no tumba la pasada. Se apunta el error y, si ya se había mandado un precio a Amazon, que conste (si no, la
          // siguiente pasada no sabría que se cambió y lo volvería a mandar saltándose las esperas y el tope de bajadas del día)
          const texto = String((e as Error)?.message ?? e).slice(0, 300)
          res.errores.push(`${mkt} ${est.sku}: ${texto.slice(0, 160)}`)
          console.error('[buybox] SKU', est.sku, texto)
          filasEstado.push({
            connection_id: connectionId, marketplace_id: mkt, sku: est.sku, error: `Fallo interno: ${texto}`, proxima_at: new Date(ahora + 10 * 60_000).toISOString(),
            ...(escrito ? { cambiado_at: iso, precio_nuestro: escrito.precio, ...(escrito.accion === 'subir' ? { subido_at: iso } : {}), ...(con360 ? { precio_enviado: escrito.precio, enviado_at: iso, dia_bajadas: escrito.bajadas } : {}) } : {}),
          })
        }
      }
    }
  }
  } catch (e) {
    // Lo que falle fuera de un SKU (una lectura de la base, por ejemplo) corta la pasada, pero lo hecho hasta aquí se guarda abajo
    res.errores.push(`pasada cortada: ${String((e as Error)?.message ?? e).slice(0, 200)}`)
    console.error('[buybox] pasada cortada', connectionId, e)
  }

  // ---------- FRENO DE EMERGENCIA: muchos rechazos de Amazon en una pasada (más que precios aceptados) → media hora sin escribir ----------
  if (cfg.modo === 'activo' && !frenado && rechazos >= RECHAZOS_PARA_FRENAR && rechazos > res.cambios) {
    const hasta = Date.now() + MINUTOS_DE_FRENO * 60_000
    const texto = `Amazon rechazó ${rechazos} de ${rechazos + res.cambios} precios en una pasada${primerRechazo ? `: ${primerRechazo}` : ''}`.slice(0, 400)
    frenoEnMemoria.set(connectionId, { hasta, motivo: texto })
    await s.from('bb_config').update({ frenado_hasta: new Date(hasta).toISOString(), frenado_motivo: texto }).eq('connection_id', connectionId).then(() => undefined, () => undefined)
    eventos.push({ connection_id: connectionId, marketplace_id: mercados[0], sku: '(cuenta)', tipo: 'aviso', motivo: `Freno de emergencia: ${MINUTOS_DE_FRENO} min sin escribir precios en esta cuenta. ${texto}` })
    res.errores.push(`freno de emergencia: ${texto}`)
    res.frenada = true
  }

  // ---------- guardar (en lote) ----------
  // Cada fila COMPLETA: en un upsert por lote, una columna que falta en una fila se manda como NULL (no como «dejar lo que hay») y una columna
  // NOT NULL tumba el lote entero. Por eso se parte de la fila leída y se pisan solo los campos nuevos.
  // Una fila por SKU (dos del mismo SKU en un upsert hacen fallar el lote entero en Postgres): las de un mismo SKU se juntan, la última manda
  const previoDe = new Map(estados.map((e) => [`${e.marketplace_id}|${e.sku}`, e as unknown as Record<string, unknown>]))
  const unaPorSku = new Map<string, Record<string, unknown>>()
  for (const f of filasEstado) {
    const k = `${f.marketplace_id}|${f.sku}`
    unaPorSku.set(k, { ...(unaPorSku.get(k) ?? previoDe.get(k) ?? {}), ...f })
  }
  // La regla de Amazon la escribe la lectura de segundo plano (regla-amazon.ts) mientras esta pasada corre: si se reenviara lo leído al
  // empezar, se pisaría lo nuevo con lo viejo. Fuera de todas las filas = Postgres no toca esas columnas
  const completas = [...unaPorSku.values()].map((f) => {
    const resto = { ...f } as Record<string, unknown>
    delete resto.regla_amazon
    delete resto.regla_amazon_b2b
    delete resto.regla_amazon_at
    return resto as typeof f
  })
  let sinGuardar = 0
  for (let i = 0; i < completas.length; i += 200) {
    const trozo = completas.slice(i, i + 200)
    let { error: e } = await s.from('bb_estado').upsert(trozo, { onConflict: 'connection_id,marketplace_id,sku' })
    // Un corte de la base: se reintenta una vez
    if (e) {
      await new Promise((r) => setTimeout(r, 2_000))
      ;({ error: e } = await s.from('bb_estado').upsert(trozo, { onConflict: 'connection_id,marketplace_id,sku' }))
    }
    if (e) {
      sinGuardar += trozo.length
      res.errores.push(`guardar estado: ${e.message}`)
      console.error('[buybox] guardar estado', e.message)
    }
  }
  // BLINDAJE: si se han mandado precios a Amazon y no se ha podido apuntar, la siguiente pasada no sabría qué se mandó ni cuándo: 15 min sin
  // escribir en esta cuenta (en memoria: la base no responde), para no repetir cambios a ciegas
  if (sinGuardar > 0 && res.cambios > 0) {
    const hasta = Date.now() + 15 * 60_000
    frenoEnMemoria.set(connectionId, { hasta, motivo: `No se pudo guardar en la base lo que se mandó a Amazon (${res.cambios} precios): 15 min sin escribir para no repetir cambios` })
    res.frenada = true
  }
  if (eventos.length > 0) {
    for (let i = 0; i < eventos.length; i += 500) {
      const { error: e } = await s.from('bb_eventos').insert(eventos.slice(i, i + 500))
      if (e) res.errores.push(`guardar eventos: ${e.message}`)
    }
    res.eventos = eventos.length
  }
  if (serie.length > 0) {
    const { error: e } = await s.from('bb_serie_dia').upsert(serie, { onConflict: 'connection_id,marketplace_id,sku,dia' })
    if (e) res.errores.push(`guardar serie: ${e.message}`)
  }
  if (rivalesPasada.size > 0) await guardarRivales(s, connectionId, [...rivalesPasada.values()]).catch((e) => res.errores.push(`rivales: ${String(e?.message ?? e).slice(0, 160)}`))
  return res
}

function porQuePerdemos(l: Lectura, est: Pick<FilaEstado, 'precio_nuestro'>): string {
  const quien = l.vendedorBuybox ? `la tiene ${l.vendedorBuybox}` : 'ya no es nuestra'
  if (!l.hayOferta) return `Perdemos la Buy Box: nuestra oferta ya no está activa (sin stock o suprimida)`
  if (l.precioBuybox != null && l.precioNuestro != null) {
    const suyo = l.precioBuybox + (l.envioBuybox ?? 0)
    const nuestro = l.precioNuestro + (l.envioNuestro ?? 0)
    if (suyo < nuestro) return `Perdemos la Buy Box: ${quien} a ${l.precioBuybox.toFixed(2)}${l.envioBuybox ? ` + ${l.envioBuybox.toFixed(2)} de envío` : ''}, ${(nuestro - suyo).toFixed(2)} más barato que nosotros (${l.canalBuybox ?? '?'})`
    if (l.canalBuybox && (l.canalBuybox === 'FBA' || l.canalBuybox === 'SFP') && l.canalNuestro === 'FBM') return `Perdemos la Buy Box: ${quien} con Prime aunque es más caro (${l.precioBuybox.toFixed(2)}): Amazon prefiere el envío Prime`
    return `Perdemos la Buy Box: ${quien} a ${l.precioBuybox.toFixed(2)} siendo igual o más caro (rotación de Amazon, métricas del vendedor o plazo de entrega)`
  }
  if (est.precio_nuestro != null && l.precioNuestro != null && l.precioNuestro > est.precio_nuestro) return `Perdemos la Buy Box tras subir el precio a ${l.precioNuestro.toFixed(2)}`
  return `Perdemos la Buy Box: ${quien}`
}

async function guardarRivales(s: Servicio, connectionId: string, lista: Array<{ mkt: string; v: string; lecturas: number; buybox: number; fba: number; fbm: number; porDebajo: number; diffPct: number; bajadas: number; subidas: number; reacciones: number; skus: Set<string>; hora: number | null }>) {
  const vendedores = [...new Set(lista.map((r) => r.v))]
  const previos = new Map<string, Record<string, unknown>>()
  for (let i = 0; i < vendedores.length; i += 150) {
    const { data } = await s.from('bb_competidores').select('*').eq('connection_id', connectionId).in('vendedor', vendedores.slice(i, i + 150))
    for (const p of (data ?? []) as Array<Record<string, unknown>>) previos.set(`${p.marketplace_id}|${p.vendedor}`, p)
  }
  const ahora = new Date().toISOString()
  const filas = lista.map((r) => {
    const p = previos.get(`${r.mkt}|${r.v}`)
    const horas = ((p?.horas as number[] | null) ?? Array(24).fill(0)).slice(0, 24)
    if (r.hora != null) horas[r.hora] = (horas[r.hora] ?? 0) + r.buybox
    const skus = [...new Set([...((p?.skus as string[] | null) ?? []), ...r.skus])].slice(0, 80)
    return {
      connection_id: connectionId, marketplace_id: r.mkt, vendedor: r.v,
      lecturas: Number(p?.lecturas ?? 0) + r.lecturas, buybox_veces: Number(p?.buybox_veces ?? 0) + r.buybox,
      fba_veces: Number(p?.fba_veces ?? 0) + r.fba, fbm_veces: Number(p?.fbm_veces ?? 0) + r.fbm,
      por_debajo: Number(p?.por_debajo ?? 0) + r.porDebajo, suma_diff_pct: Number(p?.suma_diff_pct ?? 0) + r.diffPct,
      bajadas: Number(p?.bajadas ?? 0) + r.bajadas, subidas: Number(p?.subidas ?? 0) + r.subidas, reacciones: Number(p?.reacciones ?? 0) + r.reacciones,
      skus, horas, primera_vez: (p?.primera_vez as string | undefined) ?? ahora, ultima_vez: ahora,
    }
  })
  for (let i = 0; i < filas.length; i += 200) {
    const { error } = await s.from('bb_competidores').upsert(filas.slice(i, i + 200), { onConflict: 'connection_id,marketplace_id,vendedor' })
    if (error) throw error
  }
}

/** Una vez al día: el registro de más de 90 días y la serie de más de 400 días */
export async function purgar(s: Servicio = createServiceClient()): Promise<void> {
  await s.from('bb_eventos').delete().lt('at', new Date(Date.now() - 90 * 86_400_000).toISOString())
  await s.from('bb_serie_dia').delete().lt('dia', new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10))
}

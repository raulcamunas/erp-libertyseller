/**
 * VENTAS (EL «SELLERBOARD» PROPIO) · LO QUE LEE EL PANEL. SOLO SERVIDOR. Las cuentas de beneficio se hacen en el navegador (lib/ventas/panel.ts).
 *
 * El panel pide un rango de días y recibe las filas del resumen diario en forma compacta (una lista por fila, no un objeto), el título de cada SKU, los costes
 * y, para la pestaña «Pedidos», las líneas de pedido de los días que pida (solo existen las de los últimos ~62 días). Nada del comprador.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { bsrDeFilas, type BsrDelProducto, type FilaBsr, type FilaSerieBsr } from './bsr'
import { marketplaceById } from '@/lib/types/amazon'
import { costePickPack, normalizarAjustes, type AjustesCuenta } from './ajustes'
import { costeDelDia, costesFifo, historialPorSku, moverTarifasMensuales, rangoDeMensuales } from './ajustes-filas'
import { todasLasPaginas as paginar } from './paginas'
import { aKg, costeDeFila, esPorPedido, perfilDeLaFila, REGLAS_CON_TABLA, repartirEnvio, type PerfilEnvio, type ReglaEnvio, type TablaEnvio } from './envio'
import { aprenderTarifas, estimarTarifas, paisDeMercado, sinDiferidosLiberados, type LineaGuardada } from './lectura'
import { tarifasDeAmazon } from './lectura-servidor'
export { perfilDeLaFila, type PerfilEnvio } from './envio'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import type { FilaPanel } from './panel'
import { emojisDeClientes } from './emoji-servidor'
import { IVA_UE, totalizar, type Totales } from './panel'

/**
 * CACHÉ EN MEMORIA (rendimiento, 26 nov 2026): las cuentas (30 s) y el catálogo de cada cuenta (títulos, costes, stock y BSR: 5 min) no cambian a cada
 * segundo y eran lo más lento de abrir el panel. Guardar un coste, el IVA o añadir una cuenta los tira al momento.
 */
const cache = new Map<string, { hasta: number; valor: Promise<unknown> }>()
function enCache<T>(clave: string, ms: number, leer: () => Promise<T>): Promise<T> {
  const ahora = Date.now()
  const c = cache.get(clave)
  if (c && c.hasta > ahora) return c.valor as Promise<T>
  const valor = leer()
  cache.set(clave, { hasta: ahora + ms, valor })
  valor.catch(() => cache.delete(clave))
  return valor
}
const olvidar = (prefijo: string) => {
  for (const k of cache.keys()) if (k.startsWith(prefijo)) cache.delete(k)
}
/** Tira todo lo guardado de una cuenta (y el resumen de todas): al cambiar costes, IVA, ajustes, envío o al añadirla */
export const olvidarCuenta = (connectionId: string) => {
  for (const p of ['productos:', 'costes:', 'envio:', 'pesos:', 'filas:', 'ajustes:', 'lotes:', 'fifo:', 'historial:']) olvidar(`${p}${connectionId}`)
  olvidar('resumen:')
  olvidar('cuentas')
}

/** Todas las filas (páginas de 4 en 4 en paralelo; ver lib/ventas/paginas.ts). Aquí, si falla, lanza */
async function todasLasPaginas<T>(pagina: (desde: number) => PromiseLike<{ data: unknown; error: unknown }>, tope = 200): Promise<T[]> {
  const r = await paginar<T>(pagina, tope)
  if (r.error) throw r.error
  return r.data
}

export const cuentasDelPanel = () => enCache('cuentas', 30_000, leerCuentasDelPanel)
export const productosDelPanel = (connectionId: string) => enCache(`productos:${connectionId}`, 5 * 60_000, () => leerProductosDelPanel(connectionId))
/** Solo los COGS de una cuenta (el resumen de todas no necesita el catálogo entero: leerlo por cada cuenta era lo que lo hacía lento) */
export const costesDelPanel = (connectionId: string) =>
  enCache(`costes:${connectionId}`, 5 * 60_000, async () => {
    return leerCostes(connectionId)
  })

/** Todos los COGS de una cuenta, de 1.000 en 1.000: Supabase devuelve como mucho 1.000 filas y ShoesF tiene más de 3.000 */
async function leerCostes(connectionId: string): Promise<Record<string, number>> {
  const costes: Record<string, number> = {}
  const filas = await todasLasPaginas<{ sku: string; coste: number }>((d) => createServiceClient().from('ventas_costes').select('sku, coste').eq('connection_id', connectionId).order('sku').range(d, d + 999))
  for (const c of filas) costes[c.sku] = Number(c.coste)
  return costes
}

/** Lo de cada cuenta en un periodo y en el de comparación, para el panel de TODAS las cuentas */
export interface ResumenDeCuenta {
  id: string
  t: Totales
  c: Totales | null
  /** Ventas por día del periodo */
  serie: number[]
}

/** El resumen se guarda 1 minuto por periodo: volver al panel o cambiar de periodo y volver es al momento (los datos se leen de Amazon cada 5 min) */
export const resumenDeCuentas = (desde: string, hasta: string, compDesde: string | null, compHasta: string | null, serieDesde?: string | null): Promise<ResumenDeCuenta[]> =>
  enCache(`resumen:${desde}|${hasta}|${compDesde}|${compHasta}|${serieDesde ?? ''}`, 60_000, () => leerResumenDeCuentas(desde, hasta, compDesde, compHasta, serieDesde))

async function leerResumenDeCuentas(desde: string, hasta: string, compDesde: string | null, compHasta: string | null, serieDesde?: string | null): Promise<ResumenDeCuenta[]> {
  const cuentas = await cuentasDelPanel()
  // La curva de ventas: el periodo, y como poco las 2 últimas semanas (con «Hoy» una curva de un punto no dice nada)
  const inicio = serieDesde && serieDesde < desde ? serieDesde : desde
  return Promise.all(
    cuentas.map(async (cu) => {
      const iva = { ...cu.ajustes, pct: cu.iva, porPais: cu.ivaPorPais }
      const [todas, comp, costes] = await Promise.all([filasDelPanel(cu.id, inicio, hasta), compDesde && compHasta ? filasDelPanel(cu.id, compDesde, compHasta) : Promise.resolve(null), costesDelPanel(cu.id)])
      const filas = todas.filter((f) => f.dia >= desde && f.dia <= hasta)
      const dias = new Map<string, number>()
      for (let d = Date.parse(`${inicio}T00:00:00Z`); d <= Date.parse(`${hasta}T00:00:00Z`); d += 86_400_000) dias.set(new Date(d).toISOString().slice(0, 10), 0)
      for (const f of todas) dias.set(f.dia, (dias.get(f.dia) ?? 0) + f.ventas)
      return { id: cu.id, t: totalizar(filas, iva, costes), c: comp ? totalizar(comp, iva, costes) : null, serie: [...dias.values()].map((v) => Math.round(v * 100) / 100) }
    }),
  )
}

export interface CuentaDelPanel {
  id: string
  nombre: string
  cliente: string | null
  /** El emoticono del cliente (el de Tareas o, si no está, uno elegido por la IA). null = iniciales */
  emoji: string | null
  iva: number
  /** «IVA de cada país» (OSS, migración 346): a cada venta, el IVA de su mercado */
  ivaPorPais: boolean
  /** Los ajustes de la página «Configuración» (migración 353; sin ella, los de siempre) */
  ajustes: AjustesCuenta
  mercados: string[]
  /** Los mercados marcados como activos en la conexión (vacío = sin marcar): mandan para la moneda de la cuenta */
  mercadosActivos?: string[]
  estado: {
    pedidosHasta: string | null
    dineroHasta: string | null
    publicidadHasta: string | null
    resumenAt: string | null
    error: string | null
    primeraLectura: boolean
    /** El historial: hasta qué día hacia atrás está cargado y hasta dónde llegará (2 años) */
    historicoHasta: string | null
    historicoObjetivo: string | null
  }
}

export interface LineaDelPanel {
  pedido: string
  sku: string
  mkt: string
  fecha: string
  estado: string | null
  unidades: number
  ventas: number | null
  promo: number
  tarifas: number | null
  reales: boolean
  asin: string | null
  /** País al que se envió (migración 361) */
  pais?: string | null
  /** El IVA que Amazon retuvo como facilitador en este pedido (migración 362): su IVA es este */
  ivaRetenido?: number | null
  /** El coste por unidad el día del pedido según el historial de costes (si la cuenta lo tiene) */
  costeUnidad?: number
  /** Sin las tarifas reales: la estimación del tablero (lo cobrado antes a ese SKU, lo que dice Amazon o un 15 %), en negativo y con IVA */
  tarifasEstimadas?: number | null
  /** FBM: lo que cuesta mandarlo según «Costo de envío» (en la línea que lleva el pedido; las demás, 0) */
  envioCoste?: number | null
}

const n = (v: unknown) => (v == null ? 0 : Number(v))

async function leerCuentasDelPanel(): Promise<CuentaDelPanel[]> {
  const s = createServiceClient()
  const { data, error } = await s.from('ventas_cuentas').select('*').eq('activa', true)
  if (error) throw error
  const filas = (data ?? []) as Array<Record<string, unknown>>
  if (filas.length === 0) return []
  const { data: cons } = await s.from('amazon_connections').select('id, name, client_id, marketplace_ids, marketplaces_activos').in('id', filas.map((f) => f.connection_id as string))
  const conexiones = new Map(((cons ?? []) as Array<{ id: string; name: string; client_id: string; marketplace_ids: string[] | null; marketplaces_activos: string[] | null }>).map((c) => [c.id, c]))
  const { data: clis } = await s.from('amazon_clients').select('id, name').in('id', [...conexiones.values()].map((c) => c.client_id))
  const nombreCliente = new Map(((clis ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name]))
  const nombres = [...new Set(filas.map((f) => { const c = conexiones.get(f.connection_id as string); return (c ? nombreCliente.get(c.client_id) : null) ?? c?.name ?? '' }).filter(Boolean))]
  const emojis = await emojisDeClientes(nombres).catch(() => new Map<string, string | null>())
  return filas
    .map((f) => {
      const c = conexiones.get(f.connection_id as string)
      return {
        id: f.connection_id as string,
        nombre: c?.name ?? 'Cuenta',
        cliente: c ? (nombreCliente.get(c.client_id) ?? null) : null,
        emoji: emojis.get((c ? nombreCliente.get(c.client_id) : null) ?? c?.name ?? '') ?? null,
        iva: n(f.iva_pct),
        ivaPorPais: f.iva_por_pais === true,
        ajustes: normalizarAjustes(f.ajustes),
        mercados: c?.marketplace_ids ?? [],
        mercadosActivos: c?.marketplaces_activos ?? [],
        estado: {
          pedidosHasta: (f.pedidos_leido_hasta as string) ?? null,
          dineroHasta: (f.finanzas_leido_hasta as string) ?? null,
          publicidadHasta: (f.ads_leido_hasta as string) ?? null,
          resumenAt: (f.resumen_at as string) ?? null,
          error: (f.ultimo_error as string) ?? null,
          historicoHasta: (f.historico_hasta as string) ?? null,
          historicoObjetivo: (f.historico_objetivo as string) ?? null,
          primeraLectura: !f.pedidos_leido_hasta || !f.finanzas_leido_hasta || Date.parse(String(f.finanzas_leido_hasta)) < Date.now() - 2 * 86_400_000,
        },
      }
    })
    .sort((a, b) => (a.cliente ?? a.nombre).localeCompare(b.cliente ?? b.nombre, 'es'))
}

const COLUMNAS_DIA = 'dia, marketplace_id, sku, asin, unidades, pedidos, ventas, promo, tarifa_referral, tarifa_fba, otras_tarifas, tarifas_estimadas, reembolsos, reembolsado, comision_reembolso, ajustes, publicidad, ventas_ppc, unidades_ppc'
/** ¿Está lanzada la migración 349 (envío FBM)? Se mira una vez (y otra a los 10 minutos si dio que no) */
let hayEnvio: { valor: boolean; at: number } | null = null
async function conEnvio(): Promise<boolean> {
  if (hayEnvio && (hayEnvio.valor || Date.now() - hayEnvio.at < 60_000)) return hayEnvio.valor
  const { error } = await createServiceClient().from('ventas_dia').select('envio_cobrado').limit(1)
  hayEnvio = { valor: !error, at: Date.now() }
  return hayEnvio.valor
}

/** ¿Está lanzada la migración 354 (tarifas por tipo, devoluciones, IVA de Amazon, lotes)? */
let hay354: { valor: boolean; at: number } | null = null
async function con354(): Promise<boolean> {
  if (hay354 && (hay354.valor || Date.now() - hay354.at < 60_000)) return hay354.valor
  const { error } = await createServiceClient().from('ventas_dia').select('lineas_fbm').limit(1)
  hay354 = { valor: !error, at: Date.now() }
  return hay354.valor
}
const COLUMNAS_354 = 'tarifa_entrante, tarifa_almacenamiento, tarifa_suscripcion, lineas_fbm, devueltas_vendibles, devueltas_inservibles, iva_amazon'
/** ¿Está la migración 361 (país de envío y ventas fuera del país)? */
let hay361: { valor: boolean; at: number } | null = null
async function con361(): Promise<boolean> {
  if (hay361 && (hay361.valor || Date.now() - hay361.at < 60_000)) return hay361.valor
  const { error } = await createServiceClient().from('ventas_dia').select('ventas_fuera').limit(1)
  hay361 = { valor: !error, at: Date.now() }
  return hay361.valor
}
/** ¿Está la migración 362 (el IVA que retiene Amazon como facilitador)? */
let hay362: { valor: boolean; at: number } | null = null
async function con362(): Promise<boolean> {
  if (hay362 && (hay362.valor || Date.now() - hay362.at < 60_000)) return hay362.valor
  const { error } = await createServiceClient().from('ventas_dia').select('iva_retenido').limit(1)
  hay362 = { valor: !error, at: Date.now() }
  return hay362.valor
}

/** ¿Está la migración 369 (lo que Amazon pierde, por los ajustes)? */
let hay369: { valor: boolean; at: number } | null = null
async function con369(): Promise<boolean> {
  if (hay369 && (hay369.valor || Date.now() - hay369.at < 60_000)) return hay369.valor
  const { error } = await createServiceClient().from('ventas_dia').select('perdidas').limit(1)
  hay369 = { valor: !error, at: Date.now() }
  return hay369.valor
}

/** ¿Está la migración 392 (el IVA de lo enviado a otro país de la UE, para la ventanilla única)? */
let hay392: { valor: boolean; at: number } | null = null
async function con392(): Promise<boolean> {
  if (hay392 && (hay392.valor || Date.now() - hay392.at < 60_000)) return hay392.valor
  const { error } = await createServiceClient().from('ventas_dia').select('iva_fuera').limit(1)
  hay392 = { valor: !error, at: Date.now() }
  return hay392.valor
}

/** Los ajustes de una cuenta (Configuración) y su mercado principal. 30 s */
const ajustesDeCuenta = (connectionId: string) =>
  enCache(`ajustes:${connectionId}`, 30_000, async () => {
    const s = createServiceClient()
    const [{ data: cu }, { data: con }] = await Promise.all([
      s.from('ventas_cuentas').select('*').eq('connection_id', connectionId).maybeSingle(),
      s.from('amazon_connections').select('default_marketplace_id, marketplace_ids').eq('id', connectionId).maybeSingle(),
    ])
    const c = con as { default_marketplace_id?: string | null; marketplace_ids?: string[] | null } | null
    return { ajustes: normalizarAjustes((cu as { ajustes?: unknown } | null)?.ajustes), mercado: c?.default_marketplace_id ?? c?.marketplace_ids?.[0] ?? 'A1RKKUPIHCS9HS' }
  })

/**
 * Un pedido propio con varios productos sale en UN paquete y su envío se apunta entero en una línea (la «dueña», la de más unidades): las demás salían
 * sin envío y con más beneficio del que tienen. Aquí se reparte entre todas, sin cambiar el total. Las líneas de cada pedido se guardan unos dos meses:
 * en los más antiguos no se sabe con cuál iba y se deja como estaba, marcado en `envioEnOtro` para que la pantalla lo diga.
 */
async function repartirPaquetes(connectionId: string, filas: FilaPanel[], fbm: ReadonlyArray<{ pedidos: number; lineas: number }>, porPedido: (f: FilaPanel) => boolean): Promise<void> {
  const clave = (x: { dia: string; mkt: string; sku: string }) => `${x.dia}|${x.mkt}|${x.sku}`
  const sinPaquete = new Map<string, number>()
  filas.forEach((f, i) => {
    if (fbm[i].lineas > fbm[i].pedidos && porPedido(f)) sinPaquete.set(clave(f), fbm[i].lineas - fbm[i].pedidos)
  })
  if (!sinPaquete.size) return
  const s = createServiceClient()
  type Linea = { pedido: string; sku: string; mkt: string; dia: string; unidades: number }
  const aLinea = (r: Record<string, unknown>): Linea => ({ pedido: String(r.pedido), sku: String(r.sku), mkt: String(r.marketplace_id), dia: String(r.dia), unidades: n(r.unidades) })
  const trozos = <T,>(l: T[], de: number) => Array.from({ length: Math.ceil(l.length / de) }, (_, i) => l.slice(i * de, (i + 1) * de))
  const base = () => s.from('ventas_lineas').select('pedido, sku, marketplace_id, dia, unidades').eq('connection_id', connectionId).eq('canal', 'fbm')
  const dias = [...sinPaquete.keys()].map((k) => k.slice(0, 10)).sort()
  const skus = [...new Set([...sinPaquete.keys()].map((k) => k.split('|').slice(2).join('|')))]
  const suyas = (await Promise.all(trozos(skus, 80).map((t) => todasLasPaginas<Record<string, unknown>>((d) => base().in('sku', t).gte('dia', dias[0]).lte('dia', dias[dias.length - 1]).order('pedido').order('sku').range(d, d + 999))))).flat().map(aLinea)
  const pedidos = [...new Set(suyas.filter((l) => sinPaquete.has(clave(l))).map((l) => l.pedido))]
  const lineas = (await Promise.all(trozos(pedidos, 80).map((t) => todasLasPaginas<Record<string, unknown>>((d) => base().in('pedido', t).order('pedido').order('sku').range(d, d + 999))))).flat().map(aLinea)
  const porId = new Map<string, Linea[]>()
  for (const l of lineas) porId.set(l.pedido, [...(porId.get(l.pedido) ?? []), l])

  const indice = new Map(filas.map((f, i) => [clave(f), i]))
  const costePorPaquete = filas.map((f, i) => (fbm[i].pedidos > 0 ? (f.envio ?? 0) / fbm[i].pedidos : 0))
  for (const ls of porId.values()) {
    if (ls.length < 2) continue
    // La dueña, con la misma regla que el resumen por día (lib/ventas/lectura.ts → resumirDias)
    const duena = ls.reduce((a, b) => (b.unidades > a.unidades || (b.unidades === a.unidades && `${b.mkt}|${b.sku}` < `${a.mkt}|${a.sku}`) ? b : a))
    const indices = ls.map((l) => indice.get(clave(l)))
    const iDuena = indice.get(clave(duena))
    if (iDuena === undefined || indices.some((i) => i === undefined) || !porPedido(filas[iDuena])) continue
    const partes = repartirEnvio(costePorPaquete[iDuena], ls.map((l) => l.unidades))
    const paquete = partes.reduce((a, p) => a + p, 0)
    filas[iDuena].envio = Math.round(((filas[iDuena].envio ?? 0) - paquete) * 100) / 100
    ls.forEach((l, k) => {
      const f = filas[indices[k]!]
      f.envio = Math.round(((f.envio ?? 0) + partes[k]) * 100) / 100
      if (l !== duena) sinPaquete.set(clave(l), (sinPaquete.get(clave(l)) ?? 1) - 1)
    })
  }
  for (const [k, cuantas] of sinPaquete) if (cuantas > 0) filas[indice.get(k)!].envioEnOtro = cuantas
}

export async function filasDelPanel(connectionId: string, desde: string, hasta: string): Promise<FilaPanel[]> {
  const s = createServiceClient()
  const [envio, m354, m361, m362, m369, m392, { ajustes, mercado }] = await Promise.all([conEnvio(), con354(), con361(), con362(), con369(), con392(), ajustesDeCuenta(connectionId)])
  let filas: FilaPanel[] = []
  const fbm: Array<{ unidades: number; pedidos: number; cobrado: number; lineas: number }> = []
  const columnas = [COLUMNAS_DIA, envio ? 'unidades_fbm, pedidos_fbm, envio_cobrado' : '', m354 ? COLUMNAS_354 : '', m361 ? 'ventas_fuera, promo_fuera' : '', m362 ? 'base_retenida, iva_retenido' : '', m369 ? 'perdidas' : '', m392 ? 'iva_fuera' : ''].filter(Boolean).join(', ')
  const crudas = await todasLasPaginas<Record<string, unknown>>((d) => s.from('ventas_dia').select(columnas).eq('connection_id', connectionId).gte('dia', desde).lte('dia', hasta).order('dia').order('marketplace_id').order('sku').range(d, d + 999))
  for (const r of crudas) {
    const f: FilaPanel = {
      dia: String(r.dia),
      mkt: String(r.marketplace_id),
      sku: String(r.sku),
      asin: (r.asin as string) ?? null,
      unidades: n(r.unidades),
      pedidos: n(r.pedidos),
      ventas: n(r.ventas),
      promo: n(r.promo),
      referral: n(r.tarifa_referral),
      fba: n(r.tarifa_fba),
      otras: n(r.otras_tarifas),
      estimadas: n(r.tarifas_estimadas),
      reembolsos: n(r.reembolsos),
      reembolsado: n(r.reembolsado),
      comisionReembolso: n(r.comision_reembolso),
      ajustes: n(r.ajustes),
      publicidad: n(r.publicidad),
      ventasPpc: n(r.ventas_ppc),
      unidadesPpc: n(r.unidades_ppc),
    }
    // Lo que Amazon pierde (perdido, dañado, devoluciones que no volvieron; en negativo lo que aparece): su coste, como Sellerboard (migración 369)
    if (m369 && r.perdidas) f.perdidasEntrada = n(r.perdidas)
    if (m362 && (r.base_retenida || r.iva_retenido)) {
      f.baseRetenida = n(r.base_retenida)
      f.ivaRetenido = n(r.iva_retenido)
    }
    if (m361 && (r.ventas_fuera || r.promo_fuera)) {
      f.ventasFuera = n(r.ventas_fuera)
      f.promoFuera = n(r.promo_fuera)
      // null = fila de antes de la 392 (sin el país de destino): la ventanilla única la cuenta al tipo del mercado
      if (m392 && r.iva_fuera != null) f.ivaFuera = n(r.iva_fuera)
    }
    if (m354) {
      if (r.tarifa_entrante) f.entrante = n(r.tarifa_entrante)
      if (r.tarifa_almacenamiento) f.almacenamiento = n(r.tarifa_almacenamiento)
      if (r.tarifa_suscripcion) f.suscripcion = n(r.tarifa_suscripcion)
      if (r.devueltas_vendibles) f.devueltasVendibles = n(r.devueltas_vendibles)
      if (r.devueltas_inservibles) f.devueltasInservibles = n(r.devueltas_inservibles)
      if (r.iva_amazon != null) f.ivaAmazon = n(r.iva_amazon)
    }
    if (n(r.unidades_fbm)) f.unidadesFbm = n(r.unidades_fbm)
    filas.push(f)
    fbm.push({ unidades: n(r.unidades_fbm), pedidos: n(r.pedidos_fbm), cobrado: n(r.envio_cobrado), lineas: n(r.lineas_fbm) })
  }

  // FBM: pick & pack y coste de envío (antes de mover tarifas: van por fila y las filas nuevas no tienen pedidos)
  if (envio && fbm.some((x) => x.pedidos > 0 || x.lineas > 0)) {
    // «Coste de envío FBM para pedidos con varios productos»: «suma» = un envío por cada producto del pedido; «uno» = un envío por pedido
    const pedidosDe = (x: (typeof fbm)[number]) => (ajustes.envioVarios === 'suma' && m354 && x.lineas ? x.lineas : x.pedidos)
    if (ajustes.pickPaquete > 0 || ajustes.pickArticulo > 0 || (ajustes.pickPrimeros && ajustes.pickPrecioPrimeros)) {
      filas.forEach((f, i) => {
        if (fbm[i].pedidos) f.pickpack = costePickPack(ajustes, fbm[i].pedidos, fbm[i].unidades)
      })
    }
    // El coste de envío de los pedidos FBM de cada fila: lo importado por pedido manda; el resto, según el perfil que le toque
    const [perfiles, importados] = await Promise.all([perfilesDeEnvio(connectionId), envioImportado(connectionId, desde, hasta)])
    // El peso de cada producto (solo si algún perfil va por peso) y el cambio del dólar (solo si alguno está en dólares)
    const pesos = perfiles.some((p) => p.regla === 'peso') ? await pesosDelCatalogo(connectionId) : new Map<string, number>()
    const porEuroUsd = perfiles.some((p) => p.moneda === 'USD') ? ((await tiposDeCambio()).porEuro.USD ?? 1) : 1
    filas.forEach((f, i) => {
      const x = fbm[i]
      const pedidos = pedidosDe(x)
      if (!pedidos && !x.unidades && !x.lineas) return
      const imp = importados.get(`${f.dia}|${f.mkt}|${f.sku}`)
      const resto = !imp ? 1 : pedidos > 0 ? Math.max(0, pedidos - imp.pedidos) / pedidos : 0
      const p = perfilDeLaFila(perfiles, f.dia, f.sku)
      const porRegla = !p
        ? x.cobrado
        : costeDeFila(
            { regla: p.regla, importe: p.importe, tabla: p.tabla ?? null, porEuro: p.moneda === 'USD' ? porEuroUsd : 1 },
            { pedidos, unidades: x.unidades, cobrado: x.cobrado, precioUnidad: f.unidades > 0 ? f.ventas / f.unidades : 0, pais: marketplaceById(f.mkt)?.countryCode ?? '', pesoUnidadKg: pesos.get(f.sku) ?? null }
          )
      f.envio = Math.round(((imp?.coste ?? 0) + porRegla * resto) * 100) / 100
    })
    if (ajustes.envioVarios !== 'suma' && m354) await repartirPaquetes(connectionId, filas, fbm, (f) => esPorPedido(perfilDeLaFila(perfiles, f.dia, f.sku)?.regla))
  }

  if (m354) {
    // Almacenamiento al mes al que corresponde y/o tarifas mensuales amortizadas: hacen falta las de fuera del periodo (el mes de antes y el de después)
    if (ajustes.almacenamiento === 'corresponde' || ajustes.amortizar) {
      const r = rangoDeMensuales(desde, hasta)
      const mensuales = await todasLasPaginas<{ dia: string; tarifa_almacenamiento: number; tarifa_suscripcion: number }>((d) =>
        s.from('ventas_dia').select('dia, marketplace_id, sku, tarifa_almacenamiento, tarifa_suscripcion').eq('connection_id', connectionId).gte('dia', r.desde).lte('dia', r.hasta).or('tarifa_almacenamiento.neq.0,tarifa_suscripcion.neq.0').order('dia').order('marketplace_id').order('sku').range(d, d + 999),
      ).catch(() => [])
      filas = moverTarifasMensuales(filas, mensuales.map((m) => ({ dia: String(m.dia), almacenamiento: n(m.tarifa_almacenamiento), suscripcion: n(m.tarifa_suscripcion) })), ajustes, desde, hasta, mercado)
    }
    // COGS FIFO: el coste de lo vendido sale de los lotes de compra (los SKU que los tengan)
    const fifo = await cogsFifo(connectionId, hasta, ajustes.fifoSobrevendidas).catch(() => null)
    if (fifo && fifo.size) {
      for (const f of filas) {
        if (!f.sku || !f.unidades) continue
        const c = fifo.get(`${f.sku}|${f.dia}`)
        if (c != null) f.cogs = Math.round(c * f.unidades * 100) / 100
      }
    }
  }

  // El coste de cada día según el historial de costes (migración 392), donde los lotes no lo hayan puesto
  await conHistorialDeCostes(connectionId, filas)

  // La publicidad por producto de los meses que Amazon Ads ya no da (migración 367, traída de Sellerboard): entre su primer y su último día manda ELLA
  // (la de las facturas o de los informes de esos días no cuenta, para no sumarla dos veces). Antes de su primer día se quedan las facturas: Sellerboard
  // no tenía la publicidad de los primeros meses de Abril Store y borrarla dejaba esos meses sin gasto
  const externa = await publicidadExterna(connectionId, desde, hasta)
  if (externa) {
    for (const f of filas) {
      if (f.dia > externa.hastaDia || f.dia < externa.desdeDia) continue
      f.publicidad = 0
      f.ventasPpc = 0
      f.unidadesPpc = 0
    }
    for (const e of externa.filas) {
      const f = filas.find((x) => x.dia === e.dia && x.sku === e.sku && x.mkt === e.mkt)
      if (f) {
        f.publicidad += e.publicidad
        f.ventasPpc += e.ventasPpc
        f.unidadesPpc += e.unidadesPpc
      } else filas.push({ dia: e.dia, mkt: e.mkt, sku: e.sku, asin: null, unidades: 0, pedidos: 0, ventas: 0, promo: 0, referral: 0, fba: 0, otras: 0, estimadas: 0, reembolsos: 0, reembolsado: 0, comisionReembolso: 0, ajustes: 0, publicidad: e.publicidad, ventasPpc: e.ventasPpc, unidadesPpc: e.unidadesPpc })
    }
  }

  return filas
}

/** La publicidad traída de Sellerboard (migración 367) en el periodo y hasta qué día la hay. null = esa cuenta no tiene (o falta la migración) */
async function publicidadExterna(connectionId: string, desde: string, hasta: string): Promise<{ desdeDia: string; hastaDia: string; filas: Array<{ dia: string; mkt: string; sku: string; publicidad: number; ventasPpc: number; unidadesPpc: number }> } | null> {
  const s = createServiceClient()
  const [{ data: ultima, error }, { data: primera }] = await Promise.all([
    s.from('ventas_publicidad_externa').select('dia').eq('connection_id', connectionId).order('dia', { ascending: false }).limit(1),
    s.from('ventas_publicidad_externa').select('dia').eq('connection_id', connectionId).order('dia', { ascending: true }).limit(1),
  ])
  if (error || !ultima?.length) return null
  const hastaDia = String((ultima[0] as { dia: string }).dia)
  const desdeDia = primera?.length ? String((primera[0] as { dia: string }).dia) : hastaDia
  if (desde > hastaDia || hasta < desdeDia) return { desdeDia, hastaDia, filas: [] }
  const filas = await todasLasPaginas<{ dia: string; marketplace_id: string; sku: string; publicidad: number; ventas_ppc: number; unidades_ppc: number }>((d) =>
    s.from('ventas_publicidad_externa').select('dia, marketplace_id, sku, publicidad, ventas_ppc, unidades_ppc').eq('connection_id', connectionId).gte('dia', desde).lte('dia', hasta).order('dia').order('sku').range(d, d + 999),
  ).catch(() => [])
  return { desdeDia, hastaDia, filas: filas.map((r) => ({ dia: String(r.dia), mkt: r.marketplace_id, sku: r.sku, publicidad: n(r.publicidad), ventasPpc: n(r.ventas_ppc), unidadesPpc: n(r.unidades_ppc) })) }
}

/** Los lotes de COGS de una cuenta (migración 354) */
export interface LoteDeCosteGuardado {
  id: string
  sku: string
  fecha: string
  unidades: number
  coste: number
  nota: string | null
}
export const lotesDeCoste = (connectionId: string) =>
  enCache(`lotes:${connectionId}`, 5 * 60_000, async (): Promise<LoteDeCosteGuardado[]> => {
    const filas = await todasLasPaginas<Record<string, unknown>>((d) => createServiceClient().from('ventas_costes_lotes').select('id, sku, fecha, unidades, coste, nota').eq('connection_id', connectionId).order('sku').order('fecha').order('id').range(d, d + 999)).catch(() => [])
    return filas.map((l) => ({ id: String(l.id), sku: String(l.sku), fecha: String(l.fecha), unidades: n(l.unidades), coste: n(l.coste), nota: (l.nota as string) ?? null }))
  })

/** El coste medio por unidad de cada SKU y día según sus lotes (FIFO), con las ventas desde el primer lote. 5 min */
const cogsFifo = (connectionId: string, hasta: string, sobrevendidas: 'ultimo' | 'cero' | 'fijo') =>
  enCache(`fifo:${connectionId}|${hasta}|${sobrevendidas}`, 5 * 60_000, async (): Promise<Map<string, number>> => {
    const lotes = await lotesDeCoste(connectionId)
    if (!lotes.length) return new Map()
    const skus = [...new Set(lotes.map((l) => l.sku))]
    const primero = lotes.reduce((m, l) => (l.fecha < m ? l.fecha : m), lotes[0].fecha)
    const ventas: Array<{ sku: string; dia: string; unidades: number }> = []
    for (let i = 0; i < skus.length; i += 150) {
      const trozo = skus.slice(i, i + 150)
      const filas = await todasLasPaginas<{ sku: string; dia: string; unidades: number }>((d) => createServiceClient().from('ventas_dia').select('sku, dia, marketplace_id, unidades').eq('connection_id', connectionId).in('sku', trozo).gte('dia', primero).lte('dia', hasta).gt('unidades', 0).order('dia').order('marketplace_id').order('sku').range(d, d + 999))
      ventas.push(...filas.map((f) => ({ sku: String(f.sku), dia: String(f.dia), unidades: n(f.unidades) })))
    }
    return costesFifo(lotes, ventas, sobrevendidas, await costesDelPanel(connectionId))
  })

/** El historial de costes de una cuenta (migración 392): desde qué día vale cada coste de cada SKU. Sin la tabla, ninguno. 5 min */
export interface CambioDeCosteGuardado {
  id: string
  sku: string
  desde: string | null
  coste: number
  nota: string | null
}
export const historialDeCostes = (connectionId: string) =>
  enCache(`historial:${connectionId}`, 5 * 60_000, async (): Promise<CambioDeCosteGuardado[]> => {
    const filas = await todasLasPaginas<Record<string, unknown>>((d) => createServiceClient().from('ventas_costes_historial').select('id, sku, desde, coste, nota').eq('connection_id', connectionId).order('sku').order('desde', { nullsFirst: true }).order('id').range(d, d + 999)).catch(() => [])
    return filas.map((l) => ({ id: String(l.id), sku: String(l.sku), desde: l.desde == null ? null : String(l.desde), coste: n(l.coste), nota: (l.nota as string) ?? null }))
  })

/** Pone a cada fila con SKU el coste de su día según el historial: `costeUnidad` (para lo devuelto y lo perdido) y, si los lotes FIFO no lo han
 *  puesto ya, su COGS. Los lotes mandan sobre el historial y el historial sobre la ficha */
async function conHistorialDeCostes(connectionId: string, filas: FilaPanel[]): Promise<void> {
  const cambios = await historialDeCostes(connectionId).catch(() => [])
  if (!cambios.length) return
  const historial = historialPorSku(cambios)
  for (const f of filas) {
    if (!f.sku) continue
    const c = costeDelDia(historial, f.sku, f.dia)
    if (c == null) continue
    f.costeUnidad = c
    if (f.cogs == null && f.unidades) f.cogs = Math.round(c * f.unidades * 100) / 100
  }
}

/** Guarda cambios de coste (añadir uno o importar muchos): el que ya hubiera para el mismo SKU y día se sustituye. Tira las cachés de la cuenta */
export async function guardarHistorialDeCostes(connectionId: string, cambios: Array<{ sku: string; desde: string | null; coste: number; nota?: string | null }>, userId: string): Promise<number> {
  olvidarCuenta(connectionId)
  const s = createServiceClient()
  for (const c of cambios) {
    const borrar = s.from('ventas_costes_historial').delete().eq('connection_id', connectionId).eq('sku', c.sku)
    const { error } = await (c.desde == null ? borrar.is('desde', null) : borrar.eq('desde', c.desde))
    if (error) throw error
  }
  const filas = cambios.map((c) => ({ connection_id: connectionId, sku: c.sku, desde: c.desde, coste: c.coste, nota: c.nota ?? null, created_by: userId }))
  for (let i = 0; i < filas.length; i += 500) {
    const { error } = await s.from('ventas_costes_historial').insert(filas.slice(i, i + 500))
    if (error) throw error
  }
  return filas.length
}
export async function borrarCambioDeCoste(connectionId: string, id: string): Promise<void> {
  olvidarCuenta(connectionId)
  const { error } = await createServiceClient().from('ventas_costes_historial').delete().eq('connection_id', connectionId).eq('id', id)
  if (error) throw error
}

/** Guarda lotes (importar o añadir uno) y borra; tira las cachés de la cuenta */
export async function guardarLotes(connectionId: string, lotes: Array<{ sku: string; fecha: string; unidades: number; coste: number; nota?: string | null }>, userId: string): Promise<number> {
  olvidarCuenta(connectionId)
  const filas = lotes.map((l) => ({ connection_id: connectionId, sku: l.sku, fecha: l.fecha, unidades: l.unidades, coste: l.coste, nota: l.nota ?? null, created_by: userId }))
  for (let i = 0; i < filas.length; i += 500) {
    const { error } = await createServiceClient().from('ventas_costes_lotes').insert(filas.slice(i, i + 500))
    if (error) throw error
  }
  return filas.length
}
export async function borrarLote(connectionId: string, id: string): Promise<void> {
  olvidarCuenta(connectionId)
  const { error } = await createServiceClient().from('ventas_costes_lotes').delete().eq('connection_id', connectionId).eq('id', id)
  if (error) throw error
}

/* ------------------------------------------------------------------ */
/* Costo de envío (migración 349)                                      */
/* ------------------------------------------------------------------ */

const COLUMNAS_PERFIL_349 = 'id, nombre, prioridad, desde, hasta, productos_modo, skus, regla, importe'
const COLUMNAS_PERFIL = `${COLUMNAS_PERFIL_349}, tabla, moneda`

const perfilesDeEnvio = (connectionId: string) =>
  enCache(`envio:${connectionId}`, 60_000, async (): Promise<PerfilEnvio[]> => {
    const s0 = createServiceClient()
    const leer = (cols: string) => s0.from('ventas_envio_perfiles').select(cols).eq('connection_id', connectionId).order('prioridad').order('created_at')
    let r = await leer(COLUMNAS_PERFIL)
    // Sin la migración 351 (tabla y moneda) se leen las de antes
    if (r.error) r = await leer(COLUMNAS_PERFIL_349)
    const { data, error } = r
    if (error) return []
    return ((data ?? []) as unknown as Array<Record<string, unknown>>).map((p) => ({ ...(p as unknown as PerfilEnvio), importe: n(p.importe), skus: (p.skus as string[]) ?? [] }))
  })

/** Los perfiles de «Costo de envío» de una cuenta (1 min en memoria): los usa también Buy Box para el margen de los FBM */
export const perfilesDeEnvioDeCuenta = (connectionId: string): Promise<PerfilEnvio[]> => perfilesDeEnvio(connectionId)

/** El peso de una unidad de cada SKU (kg), del catálogo de Amazon. 5 min */
const pesosDelCatalogo = (connectionId: string) =>
  enCache(`pesos:${connectionId}`, 5 * 60_000, async () => {
    const salida = new Map<string, number>()
    const filas = await todasLasPaginas<{ sku: string; peso: number | null; peso_unidad: string | null }>((d) =>
      createServiceClient().from('amazon_listings').select('sku, peso, peso_unidad').eq('connection_id', connectionId).not('peso', 'is', null).order('id').range(d, d + 999),
    ).catch(() => [])
    for (const l of filas) {
      const kg = aKg(l.peso, l.peso_unidad)
      if (kg != null && !salida.has(l.sku)) salida.set(l.sku, kg)
    }
    return salida
  })

async function envioImportado(connectionId: string, desde: string, hasta: string): Promise<Map<string, { coste: number; pedidos: number }>> {
  const salida = new Map<string, { coste: number; pedidos: number }>()
  const filas = await todasLasPaginas<{ dia: string; marketplace_id: string | null; sku: string | null; coste: number }>((d) =>
    createServiceClient().from('ventas_envio_pedidos').select('dia, marketplace_id, sku, coste').eq('connection_id', connectionId).gte('dia', desde).lte('dia', hasta).order('pedido').range(d, d + 999),
  ).catch(() => null)
  if (!filas) return salida
  for (const r of filas) {
    const k = `${r.dia}|${r.marketplace_id ?? ''}|${r.sku ?? ''}`
    const x = salida.get(k) ?? { coste: 0, pedidos: 0 }
    x.coste += n(r.coste)
    x.pedidos++
    salida.set(k, x)
  }
  return salida
}

export async function costoDeEnvio(connectionId: string): Promise<{ hayTabla: boolean; perfiles: PerfilEnvio[]; importados: number; ultimoImportado: string | null }> {
  const s = createServiceClient()
  const [p, i] = await Promise.all([
    (async () => {
      const leer = (cols: string) => s.from('ventas_envio_perfiles').select(cols).eq('connection_id', connectionId).order('prioridad').order('created_at')
      const r = await leer(COLUMNAS_PERFIL)
      return r.error ? leer(COLUMNAS_PERFIL_349) : r
    })(),
    s.from('ventas_envio_pedidos').select('updated_at', { count: 'exact' }).eq('connection_id', connectionId).order('updated_at', { ascending: false }).limit(1),
  ])
  if (p.error) return { hayTabla: false, perfiles: [], importados: 0, ultimoImportado: null }
  return {
    hayTabla: true,
    perfiles: ((p.data ?? []) as unknown as Array<Record<string, unknown>>).map((x) => ({ ...(x as unknown as PerfilEnvio), importe: n(x.importe), skus: (x.skus as string[]) ?? [] })),
    importados: i.count ?? 0,
    ultimoImportado: ((i.data ?? [])[0] as { updated_at?: string } | undefined)?.updated_at ?? null,
  }
}

/** Una tabla tal como llega de la pantalla, saneada: topes crecientes (el último puede ser sin límite), importes ≥ 0, países en mayúsculas */
function limpiarTabla(t: unknown): TablaEnvio | null {
  const x = t as TablaEnvio | null
  if (!x || !Array.isArray(x.topes) || !Array.isArray(x.filas)) return null
  const num = (v: unknown) => (v === null || v === '' || v === undefined ? null : Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v) * 100) / 100 : null)
  const topes = x.topes.slice(0, 12).map(num)
  const filas = x.filas.slice(0, 60).map((f) => ({ zona: String(f.zona ?? '').trim().slice(0, 12) === 'resto' ? 'resto' : String(f.zona ?? '').trim().toUpperCase().slice(0, 2), importes: topes.map((_, i) => num(f.importes?.[i])) })).filter((f) => f.zona)
  return { topes, filas }
}

export async function guardarPerfilEnvio(connectionId: string, p: Partial<PerfilEnvio>): Promise<string> {
  olvidarCuenta(connectionId)
  const fecha = (x: unknown) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x) ? x : null)
  const fila = {
    connection_id: connectionId,
    nombre: (p.nombre ?? 'Por defecto').toString().trim().slice(0, 80) || 'Por defecto',
    prioridad: Math.max(1, Math.min(99, Math.round(Number(p.prioridad ?? 1)))),
    desde: fecha(p.desde),
    hasta: fecha(p.hasta),
    productos_modo: p.productos_modo === 'solo' || p.productos_modo === 'excepto' ? p.productos_modo : 'todos',
    skus: Array.isArray(p.skus) ? p.skus.filter((x) => typeof x === 'string').slice(0, 2000) : [],
    regla: (['ninguno', 'cobrado', 'pedido', 'unidad', 'precio', 'unidades', 'peso'] as const).includes(p.regla as ReglaEnvio) ? (p.regla as ReglaEnvio) : 'cobrado',
    importe: Math.max(0, Math.min(10_000, Math.round(Number(p.importe ?? 0) * 100) / 100)) || 0,
    ...(REGLAS_CON_TABLA.includes(p.regla as ReglaEnvio) ? { tabla: limpiarTabla(p.tabla) } : {}),
    ...(p.moneda ? { moneda: p.moneda === 'USD' ? 'USD' : 'EUR' } : {}),
    updated_at: new Date().toISOString(),
  }
  const s = createServiceClient()
  // Sin la migración 351, las reglas nuevas, la tabla y la moneda no caben: se dice claro
  const claro = (e: { message: string }) => (/tabla|moneda|regla_check/i.test(e.message) ? new Error('Falta lanzar la migración 351 (costo de envío por tablas).') : e)
  if (p.id) {
    const { error } = await s.from('ventas_envio_perfiles').update(fila).eq('id', p.id).eq('connection_id', connectionId)
    if (error) throw claro(error)
    return p.id
  }
  const { data, error } = await s.from('ventas_envio_perfiles').insert(fila).select('id').single()
  if (error) throw claro(error)
  return (data as { id: string }).id
}

export async function borrarPerfilEnvio(connectionId: string, id: string): Promise<void> {
  olvidarCuenta(connectionId)
  const { error } = await createServiceClient().from('ventas_envio_perfiles').delete().eq('id', id).eq('connection_id', connectionId)
  if (error) throw error
}

/** El coste real de envío de pedidos concretos (CSV «pedido;coste»). Se casa con su día, país y SKU (de los pedidos de los últimos 62 días) */
export async function importarEnvioPedidos(connectionId: string, filas: Array<{ pedido: string; coste: number }>): Promise<{ guardados: number; sinCasar: number }> {
  olvidarCuenta(connectionId)
  const s = createServiceClient()
  const pedidos = [...new Set(filas.map((f) => f.pedido))]
  const donde = new Map<string, { dia: string; marketplace_id: string; sku: string }>()
  for (let i = 0; i < pedidos.length; i += 300) {
    const { data } = await s.from('ventas_lineas').select('pedido, dia, marketplace_id, sku, unidades').eq('connection_id', connectionId).in('pedido', pedidos.slice(i, i + 300))
    // Un pedido de varios SKU se apunta al que más unidades lleva
    const mejor = new Map<string, { dia: string; marketplace_id: string; sku: string; unidades: number }>()
    for (const l of (data ?? []) as Array<{ pedido: string; dia: string; marketplace_id: string; sku: string; unidades: number }>) {
      const m = mejor.get(l.pedido)
      if (!m || l.unidades > m.unidades) mejor.set(l.pedido, l)
    }
    for (const [k, v] of mejor) donde.set(k, v)
  }
  const ahora = new Date().toISOString()
  const filasDb = filas.map((f) => ({ connection_id: connectionId, pedido: f.pedido, coste: f.coste, dia: donde.get(f.pedido)?.dia ?? null, marketplace_id: donde.get(f.pedido)?.marketplace_id ?? null, sku: donde.get(f.pedido)?.sku ?? null, updated_at: ahora }))
  for (let i = 0; i < filasDb.length; i += 500) {
    const { error } = await s.from('ventas_envio_pedidos').upsert(filasDb.slice(i, i + 500), { onConflict: 'connection_id,pedido' })
    if (error) throw error
  }
  return { guardados: filasDb.length, sinCasar: filasDb.filter((f) => !f.dia).length }
}

export interface ProductoDelCatalogo {
  sku: string
  /** La ficha que representa al SKU: la del país de la cuenta si está allí (título, precio y enlace salen de ella) */
  mkt: string
  /** Todos los países donde está el SKU. El COGS es del SKU y vale para todos */
  mkts: string[]
  asin: string | null
  titulo: string | null
  precio: number | null
  moneda: string | null
  fba: boolean
  activo: boolean
}

/** El título y el ASIN de cada SKU (del catálogo que ya lee el ERP), el catálogo entero (para «Productos») y los costes puestos */
// El BSR es el de la categoría PRINCIPAL, por país, frente a la lectura anterior: lib/ventas/bsr.ts (16 dic 2026)
export type { BsrDelProducto } from './bsr'

/** El desglose del inventario FBA de un SKU (como el desplegable de Sellerboard) y su ritmo de venta de los últimos 30 días */
export interface InventarioDelProducto {
  reservado: number | null
  enviado: number | null
  noApto: number | null
  /** Unidades al día vendidas en los últimos 30 días (todos los países) */
  ritmo: number
}

async function leerProductosDelPanel(connectionId: string): Promise<{ titulos: Record<string, { titulo: string | null; asin: string | null }>; costes: Record<string, number>; catalogo: ProductoDelCatalogo[]; stock: Record<string, number>; bsr: Record<string, BsrDelProducto>; inventario: Record<string, InventarioDelProducto> }> {
  const s = createServiceClient()
  const titulos: Record<string, { titulo: string | null; asin: string | null }> = {}
  // UN SKU, UNA FILA (Raúl, 7 dic 2026: «¿por qué aparecen otros países?»). El catálogo trae la ficha de cada país (ShoesF: 9.487 SKU en 4 países) y
  // «Productos» cogía una cualquiera, con su bandera, su título en alemán o francés y su precio. El COGS ya era del SKU; ahora la fila también
  const porSku = new Map<string, ProductoDelCatalogo>()
  // Inventario FBA vendible por SKU: el almacén es uno (pan-europeo / EFN), así que se toma el mayor de los países
  const stock: Record<string, number> = {}
  const inventario: Record<string, InventarioDelProducto> = {}
  const mayor = (a: number | null, b: unknown) => (b == null ? a : Math.max(a ?? 0, Number(b)))
  // TODO A LA VEZ (antes eran 5 lecturas en serie de 1.000 en 1.000: ShoesF tardaba 7 s en frío y ahora ~1,5 s)
  const hace30 = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
  type Desglose = { sku: string; fba_reserved_quantity: number | null; fba_inbound_quantity: number | null; fba_unfulfillable_quantity: number | null }
  type Listing = { sku: string; asin: string | null; title: string | null; marketplace_id: string; price: number | null; currency: string | null; is_fba: boolean | null; listing_status: string | null; fba_fulfillable_quantity: number | null; fba_quantity: number | null }
  // El título, del país de la cuenta: el catálogo trae la ficha de cada país y se cogía la primera que llegaba (Opinas: la placa española salía en polaco)
  const { data: con } = await s.from('amazon_connections').select('default_marketplace_id, marketplace_ids').eq('id', connectionId).maybeSingle()
  const mercadoPropio = (con as { default_marketplace_id?: string | null; marketplace_ids?: string[] | null } | null)?.default_marketplace_id ?? (con as { marketplace_ids?: string[] | null } | null)?.marketplace_ids?.[0] ?? null
  const [desglose, recientes, listings, costes, bsr] = await Promise.all([
    // El desglose (migración 271): reservado, enviado y no apto. Sin las columnas, sin desglose
    todasLasPaginas<Desglose>((d) => s.from('amazon_listings').select('sku, fba_reserved_quantity, fba_inbound_quantity, fba_unfulfillable_quantity').eq('connection_id', connectionId).eq('is_fba', true).order('id').range(d, d + 999)).catch(() => [] as Desglose[]),
    // El ritmo: unidades de los últimos 30 días (sin cancelados) entre 30
    todasLasPaginas<{ sku: string; unidades: number | null; estado: string | null }>((d) => s.from('ventas_lineas').select('sku, unidades, estado').eq('connection_id', connectionId).gte('dia', hace30).order('pedido').order('sku').range(d, d + 999)).catch(() => []),
    todasLasPaginas<Listing>((d) => s.from('amazon_listings').select('sku, asin, title, marketplace_id, price, currency, is_fba, listing_status, fba_fulfillable_quantity, fba_quantity').eq('connection_id', connectionId).order('id').range(d, d + 999)).catch(() => [] as Listing[]),
    leerCostes(connectionId),
    bsrDelPanel(connectionId),
  ])
  for (const l of desglose) {
    const x = inventario[l.sku] ?? { reservado: null, enviado: null, noApto: null, ritmo: 0 }
    inventario[l.sku] = { ...x, reservado: mayor(x.reservado, l.fba_reserved_quantity), enviado: mayor(x.enviado, l.fba_inbound_quantity), noApto: mayor(x.noApto, l.fba_unfulfillable_quantity) }
  }
  const vendidas: Record<string, number> = {}
  for (const l of recientes) {
    if (String(l.estado ?? '').toLowerCase() === 'cancelled') continue
    vendidas[l.sku] = (vendidas[l.sku] ?? 0) + Number(l.unidades ?? 0)
  }
  for (const [sku, n] of Object.entries(vendidas)) inventario[sku] = { ...(inventario[sku] ?? { reservado: null, enviado: null, noApto: null, ritmo: 0 }), ritmo: Math.round((n / 30) * 100) / 100 }
  for (const l of listings) {
    if (!titulos[l.sku] || (!titulos[l.sku].titulo && l.title) || (l.title && l.marketplace_id === mercadoPropio)) titulos[l.sku] = { titulo: l.title ?? titulos[l.sku]?.titulo ?? null, asin: l.asin ?? titulos[l.sku]?.asin ?? null }
    const uds = l.fba_fulfillable_quantity ?? l.fba_quantity
    if (l.is_fba && uds != null) stock[l.sku] = Math.max(stock[l.sku] ?? 0, Number(uds))
    const fila: ProductoDelCatalogo = { sku: l.sku, mkt: l.marketplace_id, mkts: [l.marketplace_id], asin: l.asin, titulo: l.title, precio: l.price == null ? null : Number(l.price), moneda: l.currency, fba: Boolean(l.is_fba), activo: !l.listing_status || /active|buyable|discoverable/i.test(l.listing_status) }
    const ya = porSku.get(l.sku)
    if (!ya) {
      porSku.set(l.sku, fila)
      continue
    }
    if (!ya.mkts.includes(fila.mkt)) ya.mkts.push(fila.mkt)
    // Representa al SKU la ficha del país de la cuenta; si no está allí, una activa. Activo si lo está en algún país
    const mejor = ya.mkt !== mercadoPropio && (fila.mkt === mercadoPropio || (!ya.activo && fila.activo))
    if (mejor) porSku.set(l.sku, { ...fila, mkts: ya.mkts, asin: fila.asin ?? ya.asin, titulo: fila.titulo ?? ya.titulo, activo: fila.activo || ya.activo })
    else {
      ya.activo = ya.activo || fila.activo
      ya.asin = ya.asin ?? fila.asin
      ya.titulo = ya.titulo ?? fila.titulo
    }
  }
  return { titulos, costes, catalogo: [...porSku.values()], stock, bsr, inventario }
}

/**
 * El BSR de cada SKU: el de la categoría PRINCIPAL (`tipo = 'grupo'`, el que enseña Sellerboard), por país, y la lectura anterior para la flecha.
 * Antes se leía la subcategoría (`tipo = 'categoria'`) y salía 41 donde Sellerboard dice 2.602. Ver lib/ventas/bsr.ts. Si falla, sin BSR.
 * 3 días cubren todo lo que se guarda (la limpieza deja 2). TODAS las filas: con `.limit(5000)` Supabase daba 1.000.
 */
async function bsrDelPanel(connectionId: string): Promise<Record<string, BsrDelProducto>> {
  const desde = new Date(Date.now() - 3 * 86_400_000).toISOString()
  const [data, series] = await Promise.all([
    todasLasPaginas<FilaBsr>((d) =>
      createServiceClient().from('amazon_snapshots_bsr').select('sku, marketplace_id, fecha, rank, categoria').eq('connection_id', connectionId).eq('tipo', 'grupo').gte('fecha', desde).order('fecha', { ascending: false }).order('sku').order('marketplace_id').order('rank').range(d, d + 999),
    ).catch(() => null),
    // Las medias de 7 y 30 días (migración 400). Sin la tabla, sin medias: el BSR sale igual
    todasLasPaginas<FilaSerieBsr>((d) =>
      createServiceClient().from('amazon_bsr_serie').select('sku, marketplace_id, ultimo_dia, ranks').eq('connection_id', connectionId).order('marketplace_id').order('sku').range(d, d + 999),
    ).catch(() => [] as FilaSerieBsr[]),
  ])
  return data ? bsrDeFilas(data, series, new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })) : {}
}

/** Las sesiones por ASIN y país del periodo (del informe de tráfico, si el cliente lo tiene) */
export async function sesionesDelPanel(connectionId: string, desde: string, hasta: string): Promise<Record<string, number> | null> {
  const s = createServiceClient()
  const { data: con } = await s.from('amazon_connections').select('client_id').eq('id', connectionId).maybeSingle()
  const clientId = (con as { client_id?: string } | null)?.client_id
  if (!clientId) return null
  const salida: Record<string, number> = {}
  const filas = await todasLasPaginas<{ asin: string; marketplace_id: string; sesiones: number }>((d) =>
    s.from('trafico_diario').select('asin, marketplace_id, sesiones').eq('client_id', clientId).gte('fecha', desde).lte('fecha', hasta).order('fecha').order('marketplace_id').order('asin').range(d, d + 999),
  20).catch(() => null)
  if (!filas) return null
  for (const f of filas) {
    const k = `${f.marketplace_id}|${f.asin}`
    salida[k] = (salida[k] ?? 0) + Number(f.sesiones || 0)
  }
  return filas.length ? salida : null
}

/** Lo que se sabe de un pedido para su desglose: una fila del tablero por cada línea (SKU) y lo de cada línea para la cabecera */
export interface PedidoDelPanel {
  pedido: string
  filas: FilaPanel[]
  lineas: Array<{ sku: string; asin: string | null; mkt: string; fecha: string | null; estado: string | null; unidades: number; ventas: number | null; reales: boolean; fbm: boolean; paisEnvio: string | null }>
  /** Reembolsos de este pedido (los de la ventana de 62 días) */
  reembolsos: Array<{ dia: string; sku: string; unidades: number; importe: number }>
}

/**
 * EL DESGLOSE DE UN PEDIDO (2 dic 2026, «cuando busque un pedido, ver el cálculo de todo», como el de Sellerboard): las mismas cuentas que el
 * resumen del tablero, pero solo con ese pedido. Tarifas reales o, si Amazon aún no las ha cobrado, la misma estimación (lo cobrado antes a
 * ese SKU, lo que dice Amazon o un 15 %); sus reembolsos; en FBM, el envío de su perfil de «Costo de envío» y la preparación; y el COGS por lotes
 * si los hay (sin ellos, el de la ficha lo pone `totalizar`). El IVA lo calcula `totalizar` con la Configuración de la cuenta, como siempre.
 */
export async function pedidoDelPanel(connectionId: string, pedido: string): Promise<PedidoDelPanel | null> {
  const s = createServiceClient()
  const { data, error } = await s.from('ventas_lineas').select('*').eq('connection_id', connectionId).eq('pedido', pedido).order('sku')
  if (error) throw error
  const lineas = (data ?? []) as Array<Record<string, unknown>>
  if (!lineas.length) return null
  const guardadas: Array<LineaGuardada & { canal: string | null; fecha: string | null; estado: string | null }> = lineas.map((l) => ({
    pedido: String(l.pedido), sku: String(l.sku), marketplace_id: String(l.marketplace_id), dia: String(l.dia), asin: (l.asin as string | null) ?? null,
    unidades: n(l.unidades), ventas: l.ventas == null ? null : n(l.ventas), promo: n(l.promo),
    tarifa_referral: l.tarifa_referral == null ? null : n(l.tarifa_referral), tarifa_fba: l.tarifa_fba == null ? null : n(l.tarifa_fba), otras_tarifas: l.otras_tarifas == null ? null : n(l.otras_tarifas),
    tarifas_reales: Boolean(l.tarifas_reales), fbm: l.canal === 'fbm', envio: l.envio == null ? null : n(l.envio),
    iva_amazon: l.iva_amazon == null ? null : n(l.iva_amazon), pais_envio: (l.pais_envio as string | null) ?? null, iva_retenido: l.iva_retenido == null ? null : n(l.iva_retenido),
    canal: (l.canal as string | null) ?? null, fecha: (l.fecha as string | null) ?? null, estado: (l.estado as string | null) ?? null,
  }))
  const skus = [...new Set(guardadas.map((l) => l.sku))]
  const sinReales = guardadas.some((l) => !l.tarifas_reales)
  const [reales, movs, aj] = await Promise.all([
    // Lo que Amazon ya cobró a estos SKU (para estimar las que faltan)
    sinReales
      ? s.from('ventas_lineas').select('marketplace_id, sku, unidades, ventas, tarifa_referral, tarifa_fba, otras_tarifas, tarifas_reales').eq('connection_id', connectionId).in('sku', skus).eq('tarifas_reales', true).limit(3000)
      : Promise.resolve({ data: [] as unknown[] }),
    // Sus reembolsos: `r|pedido|…` (los de la v0) y `d|r|pedido|…` (los diferidos que aún no ha liberado)
    s.from('ventas_movimientos').select('*').eq('connection_id', connectionId).eq('tipo', 'reembolso').or(`clave.like.r|${pedido}|*,clave.like.d|r|${pedido}|*`),
    ajustesDeCuenta(connectionId),
  ])
  const realesDeSkus = ((reales.data ?? []) as Array<Record<string, unknown>>).map((r) => ({
    marketplace_id: String(r.marketplace_id), sku: String(r.sku), unidades: n(r.unidades), ventas: r.ventas == null ? null : n(r.ventas),
    tarifa_referral: r.tarifa_referral == null ? null : n(r.tarifa_referral), tarifa_fba: r.tarifa_fba == null ? null : n(r.tarifa_fba), otras_tarifas: r.otras_tarifas == null ? null : n(r.otras_tarifas), tarifas_reales: true,
  }))
  const aprendido = aprenderTarifas(realesDeSkus)
  const amazon = sinReales ? await tarifasDeAmazon(s, connectionId, [...guardadas, ...realesDeSkus]).catch(() => new Map()) : new Map()

  // El pedido cuenta UNA vez: en su línea con más unidades (como el resumen)
  const dueno = guardadas.reduce((a, b) => (b.unidades > a.unidades ? b : a), guardadas[0])
  const filas: FilaPanel[] = guardadas.map((l) => {
    const ventas = l.ventas ?? 0
    const t = l.tarifas_reales
      ? { referral: l.tarifa_referral ?? 0, fba: l.tarifa_fba ?? 0, otras: l.otras_tarifas ?? 0 }
      : estimarTarifas(l, ventas, aprendido.get(`${l.marketplace_id}|${l.sku}`), amazon.get(`${l.marketplace_id}|${l.sku}`))
    const f: FilaPanel = {
      dia: l.dia, mkt: l.marketplace_id, sku: l.sku, asin: l.asin, unidades: l.unidades, pedidos: l === dueno ? 1 : 0, ventas, promo: l.promo,
      referral: t.referral, fba: t.fba, otras: t.otras, estimadas: l.tarifas_reales ? 0 : t.referral + t.fba + t.otras,
      reembolsos: 0, reembolsado: 0, comisionReembolso: 0, ajustes: 0, publicidad: 0, ventasPpc: 0, unidadesPpc: 0,
    }
    if (l.canal === 'fbm') f.unidadesFbm = l.unidades
    if (l.iva_amazon != null) f.ivaAmazon = l.iva_amazon
    // Enviado a otro país que el del mercado (Amazon.es → Portugal): sin IVA con «IVA solo en el país de la cuenta»
    const paisMercado = paisDeMercado(l.marketplace_id)
    if (l.iva_retenido) {
      f.baseRetenida = ventas - l.promo
      f.ivaRetenido = l.iva_retenido
    } else if (l.pais_envio && paisMercado && l.pais_envio !== paisMercado) {
      f.ventasFuera = ventas
      f.promoFuera = l.promo
      // Para la ventanilla única: el IVA del país de destino si es de la UE (el que calculó Amazon o, sin él, el tipo general de allí)
      const tipo = IVA_UE[l.pais_envio]
      f.ivaFuera = tipo == null ? 0 : l.iva_amazon != null ? l.iva_amazon : ((ventas - l.promo) * tipo) / (100 + tipo)
    }
    return f
  })

  // Los reembolsos, a la línea de su SKU (sin contar dos veces un diferido que Amazon ya ha liberado)
  const reembolsos: PedidoDelPanel['reembolsos'] = []
  for (const m of sinDiferidosLiberados((movs.data ?? []) as Array<{ clave: string; dia: string; sku: string; unidades: number; importe: number; extra: number; iva?: number | null; iva_retenido?: number | null }>)) {
    const f = filas.find((x) => x.sku === m.sku) ?? filas[0]
    f.reembolsos += n(m.unidades)
    f.reembolsado += n(m.importe)
    f.comisionReembolso += n(m.extra)
    if (m.iva != null && f.ivaAmazon != null) f.ivaAmazon -= n(m.iva)
    if (m.iva_retenido) {
      f.baseRetenida = (f.baseRetenida ?? 0) - n(m.importe)
      f.ivaRetenido = (f.ivaRetenido ?? 0) - n(m.iva_retenido)
    }
    reembolsos.push({ dia: String(m.dia), sku: m.sku, unidades: n(m.unidades), importe: n(m.importe) })
  }

  // FBM: el envío de su perfil (sin perfil, lo que pagó el comprador) y la preparación, como el tablero
  const { ajustes } = aj
  const fbm = guardadas.filter((l) => l.canal === 'fbm')
  if (fbm.length) {
    const [perfiles, tipos] = await Promise.all([perfilesDeEnvio(connectionId), tiposDeCambio()])
    const pesos = perfiles.some((p) => p.regla === 'peso') ? await pesosDelCatalogo(connectionId) : new Map<string, number>()
    // «Coste de envío FBM para pedidos con varios productos»: «suma» = uno por producto; «uno» = uno por pedido, repartido entre lo que va dentro
    const suma = ajustes.envioVarios === 'suma'
    const duenoFbm = fbm.includes(dueno) ? dueno : fbm[0]
    for (const l of fbm) {
      const f = filas[guardadas.indexOf(l)]
      const p = perfilDeLaFila(perfiles, l.dia, l.sku)
      const ventas = l.ventas ?? 0
      // Lo cobrado al comprador y lo fijo por unidad son de cada línea; lo que va por pedido, solo de la dueña (se reparte abajo)
      if (suma || l === duenoFbm || !esPorPedido(p?.regla)) f.envio = Math.round((!p ? (l.envio ?? 0) : costeDeFila(
        { regla: p.regla, importe: p.importe, tabla: p.tabla ?? null, porEuro: p.moneda === 'USD' ? (tipos.porEuro.USD ?? 1) : 1 },
        { pedidos: 1, unidades: l.unidades, cobrado: l.envio ?? 0, precioUnidad: l.unidades > 0 ? ventas / l.unidades : 0, pais: marketplaceById(l.marketplace_id)?.countryCode ?? '', pesoUnidadKg: pesos.get(l.sku) ?? null },
      )) * 100) / 100
      if ((suma || l === duenoFbm) && (ajustes.pickPaquete > 0 || ajustes.pickArticulo > 0 || (ajustes.pickPrimeros && ajustes.pickPrecioPrimeros))) f.pickpack = costePickPack(ajustes, 1, l.unidades)
    }
    if (!suma && fbm.length > 1 && esPorPedido(perfilDeLaFila(perfiles, duenoFbm.dia, duenoFbm.sku)?.regla)) {
      const suya = filas[guardadas.indexOf(duenoFbm)]
      const partes = repartirEnvio(suya.envio ?? 0, fbm.map((l) => l.unidades))
      suya.envio = 0
      fbm.forEach((l, i) => {
        const f = filas[guardadas.indexOf(l)]
        f.envio = Math.round(((f.envio ?? 0) + partes[i]) * 100) / 100
      })
    }
  }

  // COGS por lotes (FIFO), si la cuenta los tiene: el coste de ese día
  const fifo = await cogsFifo(connectionId, dueno.dia, ajustes.fifoSobrevendidas).catch(() => null)
  if (fifo?.size) for (const f of filas) {
    const c = fifo.get(`${f.sku}|${f.dia}`)
    if (c != null) f.cogs = Math.round(c * f.unidades * 100) / 100
  }
  // Y si no, el del historial de costes de ese día
  await conHistorialDeCostes(connectionId, filas)

  return {
    pedido,
    filas,
    lineas: guardadas.map((l) => ({ sku: l.sku, asin: l.asin, mkt: l.marketplace_id, fecha: l.fecha, estado: l.estado, unidades: l.unidades, ventas: l.ventas, reales: l.tarifas_reales, fbm: l.canal === 'fbm', paisEnvio: l.pais_envio ?? null })),
    reembolsos,
  }
}

export async function lineasDelPanel(connectionId: string, desde: string, hasta: string): Promise<LineaDelPanel[]> {
  const [m361, m362, envio] = await Promise.all([con361(), con362(), conEnvio()])
  // Todas (hasta 10.000): con `.limit(1500)` Supabase daba 1.000 y Creative Toys enseñaba 1.000 de sus 1.876 líneas de 30 días
  const data = await todasLasPaginas<Record<string, unknown>>(
    (d) =>
      createServiceClient()
        .from('ventas_lineas')
        .select(`pedido, sku, marketplace_id, dia, fecha, estado, unidades, ventas, promo, tarifa_referral, tarifa_fba, otras_tarifas, tarifas_reales, asin, canal${envio ? ', envio' : ''}${m361 ? ', pais_envio' : ''}${m362 ? ', iva_retenido' : ''}`)
        .eq('connection_id', connectionId)
        .gte('dia', desde)
        .lte('dia', hasta)
        .order('fecha', { ascending: false })
        .order('pedido')
        .order('sku')
        .range(d, d + 999),
    10,
  )
  // Las mismas cuentas que el resumen y el desglose de un pedido (pedidoDelPanel): tarifas estimadas y envío de los FBM
  const guardadas = data.map((l) => ({
    marketplace_id: String(l.marketplace_id), sku: String(l.sku), unidades: n(l.unidades), ventas: l.ventas == null ? null : n(l.ventas), tarifas_reales: Boolean(l.tarifas_reales),
    tarifa_referral: l.tarifa_referral == null ? null : n(l.tarifa_referral), tarifa_fba: l.tarifa_fba == null ? null : n(l.tarifa_fba), otras_tarifas: l.otras_tarifas == null ? null : n(l.otras_tarifas),
  }))
  const hayEstimadas = guardadas.some((g) => !g.tarifas_reales)
  const aprendido = aprenderTarifas(guardadas)
  const amazon = hayEstimadas ? await tarifasDeAmazon(createServiceClient(), connectionId, guardadas).catch(() => new Map()) : new Map()
  const conFbm = data.some((l) => l.canal === 'fbm')
  const [perfiles, aj, tipos] = conFbm ? await Promise.all([perfilesDeEnvio(connectionId), ajustesDeCuenta(connectionId), tiposDeCambio()]) : [[] as PerfilEnvio[], null, null]
  // El envío va UNA vez por pedido, repartido entre sus productos, salvo «uno por producto»
  const dueno = new Map<string, Record<string, unknown>>()
  const deSuPedido = new Map<string, number[]>()
  data.forEach((l, i) => {
    const k = String(l.pedido)
    const d = dueno.get(k)
    if (!d || n(l.unidades) > n(d.unidades)) dueno.set(k, l)
    if (l.canal === 'fbm') deSuPedido.set(k, [...(deSuPedido.get(k) ?? []), i])
  })
  const suma = aj?.ajustes.envioVarios === 'suma'
  const envioDe = (i: number): number => {
    const l = data[i], g = guardadas[i]
    const p = perfilDeLaFila(perfiles, String(l.dia), g.sku)
    return Math.round((!p ? n(l.envio) : costeDeFila(
      { regla: p.regla, importe: p.importe, tabla: p.tabla ?? null, porEuro: p.moneda === 'USD' ? (tipos?.porEuro.USD ?? 1) : 1 },
      { pedidos: 1, unidades: g.unidades, cobrado: n(l.envio), precioUnidad: g.unidades > 0 ? (g.ventas ?? 0) / g.unidades : 0, pais: marketplaceById(g.marketplace_id)?.countryCode ?? '', pesoUnidadKg: null },
    )) * 100) / 100
  }
  const porPedido = (i: number) => esPorPedido(perfilDeLaFila(perfiles, String(data[i].dia), guardadas[i].sku)?.regla)
  const envios = data.map((l, i) => (l.canal === 'fbm' && (suma || dueno.get(String(l.pedido)) === l || !porPedido(i)) ? envioDe(i) : 0))
  if (!suma) for (const [k, is] of deSuPedido) {
    const iDuena = is.find((i) => data[i] === dueno.get(k))
    if (is.length < 2 || iDuena === undefined || !porPedido(iDuena)) continue
    const partes = repartirEnvio(envios[iDuena], is.map((i) => guardadas[i].unidades))
    envios[iDuena] = 0
    is.forEach((i, j) => { envios[i] = Math.round((envios[i] + partes[j]) * 100) / 100 })
  }
  // El coste de cada línea el día de su pedido, si la cuenta tiene historial de costes (sin él, la lista usa el de la ficha)
  const historial = historialPorSku(await historialDeCostes(connectionId).catch(() => []))
  return data.map((l, i) => {
    const g = guardadas[i]
    const ventas = g.ventas ?? 0
    const costeDia = historial.size ? costeDelDia(historial, g.sku, String(l.dia)) : null
    const est = g.tarifas_reales ? null : estimarTarifas({ ...g, fbm: l.canal === 'fbm' }, ventas, aprendido.get(`${g.marketplace_id}|${g.sku}`), amazon.get(`${g.marketplace_id}|${g.sku}`))
    let envioCoste: number | null = null
    if (l.canal === 'fbm' && aj) {
      const conPreparacion = (suma || dueno.get(String(l.pedido)) === l) && (aj.ajustes.pickPaquete > 0 || aj.ajustes.pickArticulo > 0 || (aj.ajustes.pickPrimeros && aj.ajustes.pickPrecioPrimeros))
      envioCoste = Math.round((envios[i] + (conPreparacion ? costePickPack(aj.ajustes, 1, g.unidades) : 0)) * 100) / 100
    }
    return {
      pedido: String(l.pedido),
      sku: g.sku,
      mkt: g.marketplace_id,
      fecha: String(l.fecha),
      estado: (l.estado as string) ?? null,
      unidades: g.unidades,
      ventas: g.ventas,
      promo: n(l.promo),
      tarifas: g.tarifas_reales ? n(l.tarifa_referral) + n(l.tarifa_fba) + n(l.otras_tarifas) : null,
      reales: g.tarifas_reales,
      asin: (l.asin as string) ?? null,
      pais: (l.pais_envio as string | null) ?? null,
      ivaRetenido: l.iva_retenido == null ? null : n(l.iva_retenido),
      tarifasEstimadas: est ? Math.round((est.referral + est.fba + est.otras) * 100) / 100 : null,
      envioCoste,
      ...(costeDia != null ? { costeUnidad: costeDia } : {}),
    }
  })
}

/** Muchos costes de golpe (importar un CSV) */
export async function guardarCostes(connectionId: string, costes: Array<{ sku: string; coste: number }>, userId: string): Promise<number> {
  olvidarCuenta(connectionId)
  const filas = costes.map((c) => ({ connection_id: connectionId, sku: c.sku, coste: c.coste, updated_by: userId, updated_at: new Date().toISOString() }))
  for (let i = 0; i < filas.length; i += 500) {
    const { error } = await createServiceClient().from('ventas_costes').upsert(filas.slice(i, i + 500), { onConflict: 'connection_id,sku' })
    if (error) throw error
  }
  return filas.length
}

export async function guardarCoste(connectionId: string, sku: string, coste: number | null, userId: string): Promise<void> {
  olvidarCuenta(connectionId)
  const s = createServiceClient()
  if (coste == null) {
    const { error } = await s.from('ventas_costes').delete().eq('connection_id', connectionId).eq('sku', sku)
    if (error) throw error
    return
  }
  const { error } = await s.from('ventas_costes').upsert({ connection_id: connectionId, sku, coste, updated_by: userId, updated_at: new Date().toISOString() }, { onConflict: 'connection_id,sku' })
  if (error) throw error
  // Un SKU con historial de costes: el coste nuevo vale DESDE HOY (como en Sellerboard). Sin esto el historial seguiría mandando y el cambio no se vería
  const cambios = (await historialDeCostes(connectionId).catch(() => [])).filter((c) => c.sku === sku)
  if (cambios.length) {
    const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())
    const vigente = costeDelDia(historialPorSku(cambios), sku, hoy)
    if (vigente !== coste) await guardarHistorialDeCostes(connectionId, [{ sku, desde: hoy, coste, nota: 'Cambio del coste de la ficha' }], userId)
  }
}

/** Las conexiones activas que todavía no están en el panel (para «Añadir cuenta») */
export async function cuentasParaAnadir(): Promise<Array<{ id: string; nombre: string; cliente: string | null }>> {
  const s = createServiceClient()
  const [{ data: cons }, { data: ya }] = await Promise.all([s.from('amazon_connections').select('id, name, client_id').eq('is_active', true).eq('status', 'activa'), s.from('ventas_cuentas').select('connection_id, activa')])
  const dentro = new Set(((ya ?? []) as Array<{ connection_id: string; activa: boolean }>).filter((x) => x.activa).map((x) => x.connection_id))
  const libres = ((cons ?? []) as Array<{ id: string; name: string; client_id: string }>).filter((c) => !dentro.has(c.id))
  const { data: clis } = await s.from('amazon_clients').select('id, name').in('id', libres.map((c) => c.client_id))
  const nombre = new Map(((clis ?? []) as Array<{ id: string; name: string }>).map((c) => [c.id, c.name]))
  return libres.map((c) => ({ id: c.id, nombre: c.name, cliente: nombre.get(c.client_id) ?? null })).sort((a, b) => (a.cliente ?? a.nombre).localeCompare(b.cliente ?? b.nombre, 'es'))
}

export async function anadirCuenta(connectionId: string): Promise<void> {
  olvidarCuenta(connectionId)
  // Una cuenta de EE. UU., Canadá o México no tiene IVA europeo: ni en las ventas ni en las tarifas
  const { data: con } = await createServiceClient().from('amazon_connections').select('region').eq('id', connectionId).maybeSingle()
  const sinIva = (con as { region?: string } | null)?.region === 'na'
  const { error } = await createServiceClient().from('ventas_cuentas').upsert({ connection_id: connectionId, activa: true, ...(sinIva ? { iva_pct: 0 } : {}) }, { onConflict: 'connection_id' })
  if (error) throw error
}

/** Los ajustes de la página «Configuración» (migración 353) */
export async function guardarAjustes(connectionId: string, ajustes: unknown): Promise<AjustesCuenta> {
  olvidarCuenta(connectionId)
  const limpio = normalizarAjustes(ajustes)
  const { error } = await createServiceClient().from('ventas_cuentas').update({ ajustes: limpio }).eq('connection_id', connectionId)
  if (error) {
    if (error.code === '42703' || /ajustes/.test(error.message ?? '')) throw new Error('Falta lanzar la migración 353 (ajustes de la cuenta).')
    throw error
  }
  return limpio
}

export async function cambiarIvaPorPais(connectionId: string, porPais: boolean): Promise<void> {
  olvidarCuenta(connectionId)
  const { error } = await createServiceClient().from('ventas_cuentas').update({ iva_por_pais: porPais }).eq('connection_id', connectionId)
  if (error) throw error
}

export async function cambiarIva(connectionId: string, iva: number): Promise<void> {
  olvidarCuenta(connectionId)
  const { error } = await createServiceClient().from('ventas_cuentas').update({ iva_pct: iva }).eq('connection_id', connectionId)
  if (error) throw error
}

/* ------------------------------------------------------------------ */
/* Los motivos de los reembolsos                                       */
/* ------------------------------------------------------------------ */

export interface MotivosDeReembolso {
  /** Unidades reembolsadas en el periodo (lo mismo que la baldosa) */
  total: number
  /** Por motivo, de más a menos; «Pendiente» = Amazon aún no ha dado la devolución (o no la hay: reembolso sin devolver) */
  grupos: Array<{ motivo: string; unidades: number; comentarios: string[] }>
  /** false = falta la migración 348 o aún no se ha leído el informe de devoluciones */
  conDevoluciones: boolean
}

/** Cada reembolso del periodo con el motivo de su devolución (casada por pedido y SKU) y lo que escribió el comprador */
export async function motivosDeReembolso(connectionId: string, desde: string, hasta: string, filtro: { skus?: string[] | null; mercados?: string[] | null } = {}): Promise<MotivosDeReembolso> {
  const { motivoEnEspanol } = await import('./lectura')
  const s = createServiceClient()
  const reembolsos: Array<{ clave: string; sku: string; marketplace_id: string; unidades: number }> = []
  for (let d = 0; d < 20_000; d += 1000) {
    const { data, error } = await s.from('ventas_movimientos').select('clave, sku, marketplace_id, unidades').eq('connection_id', connectionId).eq('tipo', 'reembolso').gte('dia', desde).lte('dia', hasta).range(d, d + 999)
    if (error) throw error
    reembolsos.push(...((data ?? []) as typeof reembolsos))
    if ((data ?? []).length < 1000) break
  }
  const skus = filtro.skus?.length ? new Set(filtro.skus) : null
  const mercados = filtro.mercados?.length ? new Set(filtro.mercados) : null
  const lista = reembolsos
    .filter((r) => (!skus || skus.has(r.sku)) && (!mercados || mercados.has(r.marketplace_id)))
    .map((r) => ({ pedido: r.clave.startsWith('r|') ? r.clave.split('|')[1] : '', sku: r.sku, unidades: Math.max(1, Number(r.unidades) || 1) }))
  const pedidos = [...new Set(lista.map((r) => r.pedido).filter(Boolean))]
  const devs = new Map<string, Array<{ motivo: string | null; comentario: string | null; fecha: string }>>()
  let conDevoluciones = true
  for (let i = 0; i < pedidos.length; i += 300) {
    const { data, error } = await s.from('ventas_devoluciones').select('pedido, sku, motivo, comentario, fecha').eq('connection_id', connectionId).in('pedido', pedidos.slice(i, i + 300))
    if (error) {
      conDevoluciones = false
      break
    }
    for (const d of (data ?? []) as Array<{ pedido: string; sku: string; motivo: string | null; comentario: string | null; fecha: string }>) {
      const k = `${d.pedido}|${d.sku}`
      devs.set(k, [...(devs.get(k) ?? []), d])
    }
  }
  const grupos = new Map<string, { motivo: string; unidades: number; comentarios: string[] }>()
  for (const r of lista) {
    const ds = (devs.get(`${r.pedido}|${r.sku}`) ?? []).sort((a, b) => b.fecha.localeCompare(a.fecha))
    const motivo = ds.length ? motivoEnEspanol(ds[0].motivo) : 'Pendiente (motivo desconocido)'
    const g = grupos.get(motivo) ?? { motivo, unidades: 0, comentarios: [] }
    g.unidades += r.unidades
    for (const d of ds) if (d.comentario && !g.comentarios.includes(d.comentario)) g.comentarios.push(d.comentario)
    grupos.set(motivo, g)
  }
  return { total: lista.reduce((t, r) => t + r.unidades, 0), grupos: [...grupos.values()].sort((a, b) => b.unidades - a.unidades), conDevoluciones }
}

/** Las ventas de un periodo separadas por canal (FBA / FBM), de las líneas de pedido (62 días). Sin cancelados */
export interface CanalesDeVentas {
  fba: { ventas: number; unidades: number; pedidos: number }
  fbm: { ventas: number; unidades: number; pedidos: number }
}

export async function canalesDeVentas(connectionId: string, desde: string, hasta: string, filtros: { skus?: string[]; mercados?: string[] } = {}): Promise<CanalesDeVentas> {
  const s = createServiceClient()
  const out: CanalesDeVentas = { fba: { ventas: 0, unidades: 0, pedidos: 0 }, fbm: { ventas: 0, unidades: 0, pedidos: 0 } }
  const pedidos = { fba: new Set<string>(), fbm: new Set<string>() }
  for (let d = 0; ; d += 1000) {
    let q = s.from('ventas_lineas').select('pedido, sku, marketplace_id, canal, estado, unidades, ventas').eq('connection_id', connectionId).gte('dia', desde).lte('dia', hasta)
    if (filtros.skus?.length) q = q.in('sku', filtros.skus)
    if (filtros.mercados?.length) q = q.in('marketplace_id', filtros.mercados)
    const { data, error } = await q.order('pedido').range(d, d + 999)
    if (error) throw error
    for (const l of (data ?? []) as Array<{ pedido: string; canal: string | null; estado: string | null; unidades: number | null; ventas: number | null }>) {
      if (String(l.estado ?? '').toLowerCase() === 'cancelled') continue
      const c = String(l.canal ?? '').toLowerCase() === 'fbm' ? 'fbm' : 'fba'
      out[c].ventas += Number(l.ventas ?? 0)
      out[c].unidades += Number(l.unidades ?? 0)
      pedidos[c].add(l.pedido)
    }
    if ((data ?? []).length < 1000) break
  }
  out.fba.pedidos = pedidos.fba.size
  out.fbm.pedidos = pedidos.fbm.size
  out.fba.ventas = Math.round(out.fba.ventas * 100) / 100
  out.fbm.ventas = Math.round(out.fbm.ventas * 100) / 100
  return out
}

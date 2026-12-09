/**
 * EL COGS QUE SALE DEL FICHERO DEL ERP DEL CLIENTE · LO QUE VA A LA BASE. SOLO SERVIDOR. Lo puro (los packs y qué se hace con cada coste) está en costes-erp.ts.
 *
 * Para una cuenta con un perfil de stock (el que ya manda el stock a Amazon): trae su último fichero, lee el coste por unidad de cada artículo
 * («Coste Med.Pond.» en Shoplamp), lo cruza con el diccionario y los EAN igual que el stock (lib/stock-sync/proceso.ts → cruceParaCostes) y escribe en
 * `ventas_costes` el de cada SKU, multiplicado por las unidades del pack que diga su título. Es el COGS que usan el tablero, Productos, el P&L y la Buy Box.
 *
 *   · Solo SKU que están hoy en el catálogo de Amazon (hace falta su título para saber si es un pack, y su precio para no creérselo a ciegas).
 *   · Un SKU que no casa con ningún artículo, o cuyo artículo tiene coste 0 en el ERP, conserva el coste que tenga: no se borra ni se inventa.
 *   · Un coste cambiado a mano DESPUÉS de encenderlo se respeta. Antes de encenderlo manda el ERP (es justo lo que se pide).
 *   · Un pack que costaría más que su precio de venta no se toca: queda en «para revisar».
 *
 * Corre cada 6 horas dentro del cron de ventas (app/api/ventas/cron) para las cuentas encendidas, y cuando se pulsa en Configuración. Migración 382.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { fetchAll } from '@/lib/supabase/paginacion'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { cruceParaCostes } from '@/lib/stock-sync/proceso'
import { loadPerfil } from '@/lib/stock-sync/perfiles'
import { crossStock } from '@/lib/stock-sync/engine'
import { olvidarCuenta } from './panel-servidor'
import { COLUMNAS_COSTE, decidirCoste, type QuePasa } from './costes-erp'

export const MIGRACION_COSTES_ERP = 'Falta lanzar la migración 382 (COGS desde el fichero del ERP) en el editor SQL de Supabase.'
const CADA_HORAS = 6
/** El marketplace cuyo título y precio mandan cuando el SKU está en varios: España */
const ES = 'A1RKKUPIHCS9HS'

export interface PasadaCostesErp {
  at: string
  aplicada: boolean
  fichero: string | null
  ficheroDe: string | null
  /** SKU del catálogo de Amazon */
  skus: number
  /** …que casan con un artículo del fichero */
  casados: number
  /** …de esos, por el SKU igual a la referencia (no están en el diccionario) */
  porSku: number
  /** …que no casan: conservan su coste */
  sinCruce: number
  /** …cuyo artículo tiene coste 0 o vacío en el ERP: conservan su coste */
  sinCosteErp: number
  /** …que son un pack de más de una unidad */
  packs: number
  cambian: number
  nuevos: number
  iguales: number
  aMano: number
  revisar: Array<{ sku: string; motivo: string; actual: number | null }>
  /** Los cambios más grandes primero, y después los nuevos */
  ejemplos: Array<{ sku: string; titulo: string; antes: number | null; ahora: number; unidades: number; unidad: number }>
  avisos: string[]
  error?: string
}

/** Una fila del CSV de «Probar»: sku, artículo, título, coste unidad ERP, unidades, coste actual, coste nuevo, qué pasa, motivo */
export type FilaCosteErp = [string, string, string, number, number, number | null, number | null, QuePasa, string]

interface FilaConfig {
  connection_id: string
  perfil_id: string | null
  activo: boolean
  desde: string | null
  ultima_pasada_at: string | null
  ultima_pasada: PasadaCostesErp | null
}

async function filaDeConfig(connectionId: string): Promise<FilaConfig | null> {
  const { data, error } = await createServiceClient()
    .from('ventas_costes_erp')
    .select('connection_id, perfil_id, activo, desde, ultima_pasada_at, ultima_pasada')
    .eq('connection_id', connectionId)
    .maybeSingle()
  if (error) {
    if (isMissingSchema(error)) throw new Error(MIGRACION_COSTES_ERP)
    throw error
  }
  return (data as FilaConfig | null) ?? null
}

/** Los perfiles de stock que mandan a esta cuenta: de ellos sale el fichero */
async function perfilesDeLaCuenta(connectionId: string): Promise<Array<{ id: string; name: string; is_active: boolean }>> {
  const { data, error } = await createServiceClient()
    .from('stock_read_profiles')
    .select('id, name, is_active')
    .eq('connection_id', connectionId)
    .eq('tipo', 'stock')
    .order('position', { ascending: true, nullsFirst: false })
  if (error) throw error
  return (data ?? []) as Array<{ id: string; name: string; is_active: boolean }>
}

/**
 * Calcula el coste de cada SKU del catálogo con el último fichero del ERP y, si `aplicar`, escribe los que cambian. Devuelve el resumen y, si se pide,
 * todas las filas (para el CSV de «Probar»).
 */
export async function calcularCostesErp(
  connectionId: string,
  opciones: { aplicar: boolean; filas?: boolean; subidas?: Parameters<typeof cruceParaCostes>[3] }
): Promise<{ pasada: PasadaCostesErp; filas?: FilaCosteErp[] }> {
  // Probar no escribe nada, así que funciona aunque falte la migración
  const config = await filaDeConfig(connectionId).catch((e) => {
    if (!opciones.aplicar && e instanceof Error && e.message === MIGRACION_COSTES_ERP) return null
    throw e
  })
  const perfiles = await perfilesDeLaCuenta(connectionId)
  const perfilId = config?.perfil_id ?? (perfiles.find((p) => p.is_active) ?? perfiles[0])?.id
  if (!perfilId) throw new Error('Esta cuenta no tiene ningún perfil de stock: el coste sale de su fichero.')
  const perfil = await loadPerfil(perfilId)
  if (!perfil) throw new Error('El perfil de stock de esta cuenta ya no existe.')

  const s = createServiceClient()
  const [costes, listings] = await Promise.all([
    fetchAll<{ sku: string; coste: number; updated_by: string | null; updated_at: string }>((a, b) =>
      s.from('ventas_costes').select('sku, coste, updated_by, updated_at').eq('connection_id', connectionId).order('sku').range(a, b)
    ),
    fetchAll<{ sku: string; asin: string | null; title: string | null; price: number | null; marketplace_id: string }>((a, b) =>
      s.from('amazon_listings').select('sku, asin, title, price, marketplace_id').eq('connection_id', connectionId).order('id').range(a, b)
    ),
  ])

  const lectura = await cruceParaCostes(perfil, COLUMNAS_COSTE, listings, opciones.subidas)
  const costeDe = new Map<string, number | null>()
  for (const l of lectura.lineas) if (!costeDe.has(l.articulo)) costeDe.set(l.articulo, l.coste)
  if (![...costeDe.values()].some((c) => c != null && c > 0)) {
    throw new Error(`El fichero «${lectura.fichero.nombre}» no trae ninguna columna de coste (se busca «${COLUMNAS_COSTE[0]}»).`)
  }

  // Cada SKU del catálogo con su título y su precio (el de España si está allí)
  const catalogo = new Map<string, { titulo: string; precio: number | null; asin: string | null; es: boolean }>()
  for (const l of listings) {
    if (!l.sku) continue
    const previo = catalogo.get(l.sku)
    const precio = l.price != null && Number(l.price) > 0 ? Number(l.price) : null
    const es = l.marketplace_id === ES
    if (!previo || (es && !previo.es)) catalogo.set(l.sku, { titulo: l.title ?? previo?.titulo ?? '', precio: precio ?? previo?.precio ?? null, asin: l.asin ?? previo?.asin ?? null, es })
    else if (previo.precio == null && precio != null) previo.precio = precio
  }

  // El artículo de cada SKU: el del cruce del stock y, para los que el diccionario no tiene, el SKU como referencia (igual que el stock sin diccionario)
  const articuloDe = new Map<string, { articulo: string; porSku: boolean }>()
  for (const r of lectura.cruce.rows) if (!articuloDe.has(r.sku)) articuloDe.set(r.sku, { articulo: r.articulo, porSku: false })
  if (lectura.origenMapeo === 'tabla') {
    const enDiccionario = new Set([...lectura.cruce.rows.map((r) => r.sku), ...lectura.cruce.unmatched.map((u) => u.sku)])
    const resto = [...catalogo.entries()].filter(([sku]) => !enDiccionario.has(sku)).map(([sku, c]) => ({ sku_amazon: sku, ref_erp: sku, asin: c.asin }))
    if (resto.length) {
      const extra = crossStock({ mappings: resto, stockLines: lectura.lineas })
      for (const r of extra.rows) if (!articuloDe.has(r.sku)) articuloDe.set(r.sku, { articulo: r.articulo, porSku: true })
    }
  }

  const actual = new Map(costes.map((c) => [c.sku, c]))
  const desde = config?.desde ? new Date(config.desde).getTime() : Infinity
  const p: PasadaCostesErp = {
    at: new Date().toISOString(),
    aplicada: opciones.aplicar,
    fichero: lectura.fichero.nombre,
    ficheroDe: lectura.fichero.modificadoAt,
    skus: catalogo.size,
    casados: 0,
    porSku: 0,
    sinCruce: 0,
    sinCosteErp: 0,
    packs: 0,
    cambian: 0,
    nuevos: 0,
    iguales: 0,
    aMano: 0,
    revisar: [],
    ejemplos: [],
    avisos: lectura.avisos,
  }
  const filas: FilaCosteErp[] = []
  const cambios: PasadaCostesErp['ejemplos'] = []
  for (const [sku, c] of catalogo) {
    const a = articuloDe.get(sku)
    if (!a) {
      p.sinCruce++
      continue
    }
    p.casados++
    if (a.porSku) p.porSku++
    const unidad = costeDe.get(a.articulo)
    if (unidad == null || !(unidad > 0)) {
      p.sinCosteErp++
      continue
    }
    const antes = actual.get(sku)
    const previo = antes ? Number(antes.coste) : null
    const d = decidirCoste({
      costeUnidad: unidad,
      titulo: c.titulo,
      precio: c.precio,
      actual: previo,
      aMano: Boolean(antes?.updated_by) && antes != null && new Date(antes.updated_at).getTime() > desde,
    })
    if (d.unidades > 1) p.packs++
    if (d.que === 'revisar') p.revisar.push({ sku, motivo: d.motivo ?? '', actual: previo })
    else if (d.que === 'a mano') p.aMano++
    else if (d.que === 'igual') p.iguales++
    else if (d.coste != null) {
      if (d.que === 'nuevo') p.nuevos++
      else p.cambian++
      cambios.push({ sku, titulo: c.titulo.slice(0, 120), antes: previo, ahora: d.coste, unidades: d.unidades, unidad })
    }
    if (opciones.filas) filas.push([sku, a.articulo, c.titulo.slice(0, 200), unidad, d.unidades, previo, d.coste, d.que, d.motivo ?? ''])
  }
  p.ejemplos = [...cambios]
    .sort((x, y) => (x.antes == null ? 1 : 0) - (y.antes == null ? 1 : 0) || Math.abs(y.ahora - (y.antes ?? 0)) - Math.abs(x.ahora - (x.antes ?? 0)))
    .slice(0, 80)

  if (opciones.aplicar) {
    const ahora = new Date().toISOString()
    const filasCoste = cambios.map((x) => ({ connection_id: connectionId, sku: x.sku, coste: x.ahora, updated_by: null, updated_at: ahora }))
    for (let i = 0; i < filasCoste.length; i += 500) {
      const { error } = await s.from('ventas_costes').upsert(filasCoste.slice(i, i + 500), { onConflict: 'connection_id,sku' })
      if (error) throw error
    }
    if (filasCoste.length) olvidarCuenta(connectionId)
    const { error } = await s
      .from('ventas_costes_erp')
      .upsert({ connection_id: connectionId, perfil_id: perfilId, ultima_pasada_at: p.at, ultima_pasada: p }, { onConflict: 'connection_id' })
    if (error) {
      if (isMissingSchema(error)) throw new Error(MIGRACION_COSTES_ERP)
      throw error
    }
  }
  return { pasada: p, filas: opciones.filas ? filas : undefined }
}

/* ------------------------------------------------------------------ */
/* Lo que usa la pantalla                                              */
/* ------------------------------------------------------------------ */

export interface EstadoCostesErp {
  tabla: boolean
  /** El perfil de stock del que sale el fichero. null = la cuenta no tiene (y la sección no se enseña) */
  perfil: { id: string; nombre: string } | null
  activo: boolean
  desde: string | null
  ultimaPasada: PasadaCostesErp | null
  cadaHoras: number
}

export async function estadoCostesErp(connectionId: string): Promise<EstadoCostesErp> {
  const perfiles = await perfilesDeLaCuenta(connectionId)
  let config: FilaConfig | null = null
  let tabla = true
  try {
    config = await filaDeConfig(connectionId)
  } catch (e) {
    if (!(e instanceof Error && e.message === MIGRACION_COSTES_ERP)) throw e
    tabla = false
  }
  const p = perfiles.find((x) => x.id === config?.perfil_id) ?? perfiles.find((x) => x.is_active) ?? perfiles[0]
  return {
    tabla,
    perfil: p ? { id: p.id, nombre: p.name } : null,
    activo: config?.activo ?? false,
    desde: config?.desde ?? null,
    ultimaPasada: config?.ultima_pasada ?? null,
    cadaHoras: CADA_HORAS,
  }
}

/**
 * Enciende o apaga el cálculo cada 6 horas. La PRIMERA vez que se enciende queda la hora: los costes cambiados a mano después se respetan (apagarlo y
 * volverlo a encender no la mueve, para no pisar lo que se haya corregido a mano entretanto).
 */
export async function encenderCostesErp(connectionId: string, activo: boolean, userId: string): Promise<void> {
  const config = await filaDeConfig(connectionId)
  const perfiles = await perfilesDeLaCuenta(connectionId)
  const perfilId = config?.perfil_id ?? (perfiles.find((p) => p.is_active) ?? perfiles[0])?.id
  if (!perfilId) throw new Error('Esta cuenta no tiene ningún perfil de stock: el coste sale de su fichero.')
  const { error } = await createServiceClient()
    .from('ventas_costes_erp')
    .upsert(
      { connection_id: connectionId, perfil_id: perfilId, activo, desde: config?.desde ?? (activo ? new Date().toISOString() : null), activado_by: userId },
      { onConflict: 'connection_id' }
    )
  if (error) {
    if (isMissingSchema(error)) throw new Error(MIGRACION_COSTES_ERP)
    throw error
  }
}

/* ------------------------------------------------------------------ */
/* El cron                                                             */
/* ------------------------------------------------------------------ */

/**
 * Las cuentas encendidas y sin pasada en las últimas 6 horas: calcula y escribe. Un fallo de una cuenta queda en su `ultima_pasada` (con la hora, para no
 * reintentarlo en cada vuelta del cron) y no para a las demás. Sin la migración 382 no hace nada.
 */
export async function pasadaCostesErp(): Promise<string[]> {
  const s = createServiceClient()
  const { data, error } = await s.from('ventas_costes_erp').select('connection_id, ultima_pasada_at').eq('activo', true)
  if (error) {
    if (isMissingSchema(error)) return []
    throw error
  }
  const limite = Date.now() - CADA_HORAS * 3_600_000
  const hechos: string[] = []
  for (const f of (data ?? []) as Array<{ connection_id: string; ultima_pasada_at: string | null }>) {
    if (f.ultima_pasada_at && new Date(f.ultima_pasada_at).getTime() > limite) continue
    try {
      const { pasada } = await calcularCostesErp(f.connection_id, { aplicar: true })
      hechos.push(`costes del ERP: ${pasada.cambian + pasada.nuevos} escritos de ${pasada.casados}${pasada.revisar.length ? `, ${pasada.revisar.length} para revisar` : ''}`)
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String(e)
      const at = new Date().toISOString()
      const vacia: PasadaCostesErp = { at, aplicada: false, fichero: null, ficheroDe: null, skus: 0, casados: 0, porSku: 0, sinCruce: 0, sinCosteErp: 0, packs: 0, cambian: 0, nuevos: 0, iguales: 0, aMano: 0, revisar: [], ejemplos: [], avisos: [], error: mensaje }
      await s.from('ventas_costes_erp').update({ ultima_pasada_at: at, ultima_pasada: vacia }).eq('connection_id', f.connection_id)
      hechos.push(`costes del ERP: ${mensaje}`)
    }
  }
  return hechos
}

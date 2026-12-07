/**
 * AMAZON ADS · CREAR CAMPAÑAS DE BRANDS Y DISPLAY: LA PARTE PURA (sin red ni base; la prueba está en sbsd-crear-calculo.prueba.ts).
 * ===========================================================================================================================================
 * Raúl, 7 dic 2026: «desde el erp se podrá elegir el vídeo y los productos a mostrar… que funcione en automático como lo otro, sin necesidad de un humano».
 * Aquí está QUÉ se crea con cada papel y cómo se valida lo que llega del formulario; quién llama a Amazon está en sbsd-crear.ts.
 *
 *   Brands (SB, API v4 + keywords/targets de la v3)
 *     · SB VIDEO      anuncio de vídeo de un producto (un vídeo de la biblioteca de Amazon) + keywords
 *     · SB MARCA      colección de productos (o vídeo) con logo y titular + keywords de marca
 *     · SB CATEGORIA  colección de productos (o vídeo) + keywords genéricas de la categoría
 *     · SB ATAQUE     colección de productos (o vídeo) + ASIN de la competencia
 *
 *   Display (SD, API v3)
 *     · SD REMARKETING  a quien VIO el producto y no compró (audiencia «views», 30 días)            táctica T00030
 *     · SD RECOMPRA     a quien lo COMPRÓ (audiencia «purchases», 90 días por defecto)                táctica T00030
 *     · SD DEFENSA      en las fichas de NUESTROS otros productos (asinSameAs)                        táctica T00020
 *     · SD ATAQUE       en las fichas de la COMPETENCIA (asinSameAs)                                  táctica T00020
 *
 * El nombre sigue la nomenclatura de siempre, «ASIN | SKU | RESUMEN | ROL», y con él el resto del ERP (informes, agente PPC) sabe de qué producto es y qué papel tiene.
 */

import { ROLES_SB, ROLES_SD, type RolSbSd } from './sbsd-calculo'

export type RolSb = (typeof ROLES_SB)[number]
export type RolSd = (typeof ROLES_SD)[number]
export type CoincidenciaSb = 'broad' | 'phrase' | 'exact'
export type FormatoSb = 'video' | 'coleccion'

export const LARGO_MAXIMO_NOMBRE_SBSD = 128
export const LARGO_MAXIMO_TITULAR = 50
export const LARGO_MAXIMO_MARCA = 30
export const MAX_KEYWORDS_SB = 100
export const MAX_ASINS_OBJETIVO = 50
/** Una colección de productos que lleva a una lista de productos necesita al menos 3 ASIN (Amazon); con la Tienda de la marca basta con 1 */
export const MIN_ASINS_LISTA = 3
export const MAX_ASINS_COLECCION = 5
export const PRESUPUESTO_MINIMO_SBSD = 1
export const PUJA_MINIMA_SBSD = 0.1
/** Días hacia atrás que Amazon admite en cada audiencia de Display */
export const DIAS_VISTAS = [7, 14, 30, 60, 90] as const
export const DIAS_COMPRAS = [7, 14, 30, 60, 90, 180, 365] as const

export interface ProductoParaSbSd {
  asin: string
  sku: string
  resumen: string
}

export interface OpcionesSb {
  rol: RolSb
  formato: FormatoSb
  presupuestoDiario: number
  puja: number
  /** brandEntityId de la marca (GET /brands): obligatorio para vendedores */
  brandEntityId: string
  /** El nombre que sale en el anuncio (máx. 30) */
  marca: string
  logoAssetId: string | null
  titular: string
  /** Solo vídeo: el id del vídeo en la biblioteca de recursos de Amazon */
  videoAssetId: string | null
  /** Solo colección: los productos que se enseñan (el anunciado va el primero) */
  asinsColeccion: string[]
  /** Solo colección: la Tienda de la marca. Sin ella, la página de destino es la lista de los productos (y hacen falta 3) */
  urlTienda: string | null
  keywords: Array<{ texto: string; coincidencia: CoincidenciaSb }>
  asinsObjetivo: string[]
}

export interface OpcionesSd {
  rol: RolSd
  presupuestoDiario: number
  puja: number
  /** DEFENSA y ATAQUE: en qué fichas sale */
  asinsObjetivo: string[]
  /** REMARKETING y RECOMPRA: hasta cuántos días atrás */
  dias: number
}

export interface PlanSb extends OpcionesSb {
  producto: 'sb'
  nombre: string
  grupo: string
  anuncio: string
}

export interface PlanSd extends OpcionesSd {
  producto: 'sd'
  nombre: string
  grupo: string
  tactica: 'T00020' | 'T00030'
  optimizacion: 'clicks' | 'conversions'
  /** Una expresión por segmentación que se crea */
  expresiones: Array<Array<Record<string, unknown>>>
}

export type Resultado<T> = { ok: true; plan: T } | { ok: false; error: string }

export const esRolSb = (r: string): r is RolSb => (ROLES_SB as readonly string[]).includes(r)
export const esRolSd = (r: string): r is RolSd => (ROLES_SD as readonly string[]).includes(r)

const ASIN = /^[A-Z0-9]{10}$/
export const esAsin = (t: string): boolean => ASIN.test(t.trim().toUpperCase()) && /[A-Z]/.test(t.trim().toUpperCase())

/** El nombre de la campaña con la nomenclatura del SOP. Si pasa de 128, se recorta el RESUMEN (nunca el ASIN ni el rol: de ellos depende reconocerla) */
export function nombreSbSd(p: ProductoParaSbSd, rol: RolSbSd): string {
  const asin = p.asin.trim().toUpperCase()
  const sku = p.sku.trim()
  let resumen = p.resumen.trim()
  const fijo = `${asin} | ${sku} |  | ${rol}`.length
  if (fijo + resumen.length > LARGO_MAXIMO_NOMBRE_SBSD) resumen = resumen.slice(0, Math.max(0, LARGO_MAXIMO_NOMBRE_SBSD - fijo)).trim()
  return `${asin} | ${sku} | ${resumen} | ${rol}`
}

/** Una lista de ASIN del formulario (separados por saltos, comas o espacios): en mayúsculas, sin repetir y solo los que parecen ASIN */
export function asinsDeTexto(texto: string | readonly string[]): { asins: string[]; descartados: string[] } {
  const trozos = (Array.isArray(texto) ? texto : String(texto).split(/[\s,;]+/)).map((t) => String(t).trim().toUpperCase()).filter(Boolean)
  const asins: string[] = []
  const descartados: string[] = []
  for (const t of trozos) {
    if (!esAsin(t)) descartados.push(t)
    else if (!asins.includes(t)) asins.push(t)
  }
  return { asins, descartados }
}

const COINCIDENCIAS: Record<string, CoincidenciaSb> = {
  amplia: 'broad',
  broad: 'broad',
  frase: 'phrase',
  phrase: 'phrase',
  exacta: 'exact',
  exact: 'exact',
}

/**
 * Las keywords del formulario: una por línea, con la concordancia opcional detrás de «|» («juego de mesa | exacta»). Sin ella, la que se elija por defecto.
 * En minúsculas, sin espacios dobles y sin repetir (misma palabra y misma concordancia).
 */
export function keywordsDeTexto(texto: string, porDefecto: CoincidenciaSb): { keywords: Array<{ texto: string; coincidencia: CoincidenciaSb }>; descartadas: string[] } {
  const keywords: Array<{ texto: string; coincidencia: CoincidenciaSb }> = []
  const descartadas: string[] = []
  for (const linea of String(texto).split(/\r?\n/)) {
    const [crudo, conc] = linea.split('|').map((t) => t.trim())
    const t = (crudo ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
    if (!t) continue
    const coincidencia = conc ? COINCIDENCIAS[conc.toLowerCase()] : porDefecto
    // Amazon: hasta 10 palabras por keyword de Brands, sin caracteres raros
    if (!coincidencia || t.split(' ').length > 10 || t.length > 80 || /[<>{}[\]\\^"]/.test(t)) {
      descartadas.push(linea.trim())
      continue
    }
    if (!keywords.some((k) => k.texto === t && k.coincidencia === coincidencia)) keywords.push({ texto: t, coincidencia })
  }
  return { keywords, descartadas }
}

const cifra = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : NaN)

/** Valida lo que llega del formulario de Brands y devuelve el plan, o qué falta */
export function planSb(p: ProductoParaSbSd, o: OpcionesSb): Resultado<PlanSb> {
  if (!esRolSb(o.rol)) return { ok: false, error: 'Papel de Brands desconocido.' }
  if (!esAsin(p.asin)) return { ok: false, error: 'El producto no tiene un ASIN válido.' }
  if (!(cifra(o.presupuestoDiario) >= PRESUPUESTO_MINIMO_SBSD)) return { ok: false, error: `El presupuesto diario tiene que ser de al menos ${PRESUPUESTO_MINIMO_SBSD}.` }
  if (!(cifra(o.puja) >= PUJA_MINIMA_SBSD)) return { ok: false, error: `La puja tiene que ser de al menos ${String(PUJA_MINIMA_SBSD).replace('.', ',')}.` }
  if (o.puja > o.presupuestoDiario) return { ok: false, error: 'La puja no puede ser mayor que el presupuesto diario.' }
  if (!o.brandEntityId?.trim()) return { ok: false, error: 'Elige la marca (Brands solo se puede anunciar con una marca registrada en Brand Registry).' }
  const marca = o.marca?.trim() ?? ''
  if (!marca || marca.length > LARGO_MAXIMO_MARCA) return { ok: false, error: `El nombre de la marca del anuncio es obligatorio y de ${LARGO_MAXIMO_MARCA} caracteres como mucho.` }
  const titular = o.titular?.trim() ?? ''
  if (!titular || titular.length > LARGO_MAXIMO_TITULAR) return { ok: false, error: `El titular es obligatorio y de ${LARGO_MAXIMO_TITULAR} caracteres como mucho.` }

  const formato: FormatoSb = o.rol === 'SB VIDEO' ? 'video' : o.formato
  const asinPropio = p.asin.trim().toUpperCase()
  let asinsColeccion: string[] = []
  const urlTienda = o.urlTienda?.trim() || null
  if (formato === 'video') {
    if (!o.videoAssetId?.trim()) return { ok: false, error: 'Elige el vídeo de la biblioteca de Amazon.' }
  } else {
    if (!o.logoAssetId?.trim()) return { ok: false, error: 'Elige el logo de la marca (una colección de productos lo lleva siempre).' }
    asinsColeccion = [asinPropio, ...asinsDeTexto(o.asinsColeccion ?? []).asins.filter((a) => a !== asinPropio)].slice(0, MAX_ASINS_COLECCION)
    if (urlTienda && !/^https:\/\/(www\.)?amazon\.[a-z.]+\/stores\//i.test(urlTienda)) return { ok: false, error: 'La dirección de la Tienda tiene que ser la de Amazon (https://www.amazon.es/stores/…).' }
    if (!urlTienda && asinsColeccion.length < MIN_ASINS_LISTA) return { ok: false, error: `Una colección sin Tienda lleva a la lista de los productos, y Amazon pide al menos ${MIN_ASINS_LISTA}: añade más productos o pon la dirección de la Tienda.` }
  }

  const keywords = (o.keywords ?? []).slice(0, MAX_KEYWORDS_SB)
  const asinsObjetivo = asinsDeTexto(o.asinsObjetivo ?? []).asins.filter((a) => a !== asinPropio).slice(0, MAX_ASINS_OBJETIVO)
  if (o.rol === 'SB ATAQUE') {
    if (asinsObjetivo.length === 0) return { ok: false, error: 'Brands · ataque necesita los ASIN de la competencia en los que salir.' }
  } else if (keywords.length === 0) return { ok: false, error: 'Pon al menos una keyword.' }

  return {
    ok: true,
    plan: {
      ...o,
      producto: 'sb',
      formato,
      marca,
      titular,
      urlTienda,
      asinsColeccion,
      keywords: o.rol === 'SB ATAQUE' ? [] : keywords,
      asinsObjetivo: o.rol === 'SB ATAQUE' ? asinsObjetivo : [],
      logoAssetId: o.logoAssetId?.trim() || null,
      videoAssetId: formato === 'video' ? o.videoAssetId!.trim() : null,
      nombre: nombreSbSd(p, o.rol),
      grupo: `${o.rol} · ${asinPropio}`,
      anuncio: `${formato === 'video' ? 'Vídeo' : 'Colección'} · ${p.resumen.trim() || asinPropio}`.slice(0, 255),
    },
  }
}

/** La expresión de Display de cada segmentación */
export function expresionesSd(rol: RolSd, asins: readonly string[], dias: number): Array<Array<Record<string, unknown>>> {
  if (rol === 'SD REMARKETING') return [[{ type: 'views', value: [{ type: 'exactProduct' }, { type: 'lookback', value: String(dias) }] }]]
  if (rol === 'SD RECOMPRA') return [[{ type: 'purchases', value: [{ type: 'exactProduct' }, { type: 'lookback', value: String(dias) }] }]]
  return asins.map((a) => [{ type: 'asinSameAs', value: a }])
}

/** Valida lo que llega del formulario de Display y devuelve el plan, o qué falta */
export function planSd(p: ProductoParaSbSd, o: OpcionesSd, asinsPropios: readonly string[] = []): Resultado<PlanSd> {
  if (!esRolSd(o.rol)) return { ok: false, error: 'Papel de Display desconocido.' }
  if (!esAsin(p.asin)) return { ok: false, error: 'El producto no tiene un ASIN válido.' }
  if (!(cifra(o.presupuestoDiario) >= PRESUPUESTO_MINIMO_SBSD)) return { ok: false, error: `El presupuesto diario tiene que ser de al menos ${PRESUPUESTO_MINIMO_SBSD}.` }
  if (!(cifra(o.puja) >= PUJA_MINIMA_SBSD)) return { ok: false, error: `La puja tiene que ser de al menos ${String(PUJA_MINIMA_SBSD).replace('.', ',')}.` }
  if (o.puja > o.presupuestoDiario) return { ok: false, error: 'La puja no puede ser mayor que el presupuesto diario.' }

  const audiencia = o.rol === 'SD REMARKETING' || o.rol === 'SD RECOMPRA'
  const asinPropio = p.asin.trim().toUpperCase()
  let dias = Math.round(cifra(o.dias))
  let asins: string[] = []
  if (audiencia) {
    const validos: readonly number[] = o.rol === 'SD REMARKETING' ? DIAS_VISTAS : DIAS_COMPRAS
    if (!Number.isFinite(dias)) dias = o.rol === 'SD REMARKETING' ? 30 : 90
    if (!validos.includes(dias)) return { ok: false, error: `Días hacia atrás: Amazon admite ${validos.join(', ')}.` }
  } else {
    const propios = new Set(asinsPropios.map((a) => a.trim().toUpperCase()))
    asins = asinsDeTexto(o.asinsObjetivo ?? []).asins.filter((a) => a !== asinPropio).slice(0, MAX_ASINS_OBJETIVO)
    if (o.rol === 'SD ATAQUE') asins = asins.filter((a) => !propios.has(a))
    if (asins.length === 0) return { ok: false, error: o.rol === 'SD DEFENSA' ? 'Elige al menos uno de vuestros productos en cuya ficha salir.' : 'Pon al menos un ASIN de la competencia (que no sea vuestro).' }
    dias = 0
  }

  return {
    ok: true,
    plan: {
      ...o,
      producto: 'sd',
      dias,
      asinsObjetivo: asins,
      nombre: nombreSbSd(p, o.rol),
      grupo: `${o.rol} · ${asinPropio}`,
      tactica: audiencia ? 'T00030' : 'T00020',
      optimizacion: audiencia ? 'conversions' : 'clicks',
      expresiones: expresionesSd(o.rol, asins, dias),
    },
  }
}

/* ============================================================================================================================================================
 * LO QUE SE PROPONE AL ABRIR EL FORMULARIO (de lo que ya vende en Products)
 * ============================================================================================================================================================ */

export interface TerminoParaSugerir {
  termino: string
  campana: string
  clics: number
  pedidos: number
  ventas: number
}

export interface Sugerencias {
  /** Búsquedas que ya han vendido este producto en Products: las primeras candidatas a keyword de Brands */
  keywords: Array<{ texto: string; pedidos: number; ventas: number }>
  /** ASIN en cuyas fichas ya se ha vendido este producto (Products): candidatos a ataque */
  asinsCompetencia: Array<{ asin: string; pedidos: number; clics: number }>
}

/**
 * PURO. De los términos de búsqueda de Products de las campañas de un producto: las búsquedas con pedidos (keywords) y los ASIN rivales con pedidos o, si no hay,
 * con más clics. Fuera los ASIN propios.
 */
export function sugerenciasDeTerminos(filas: readonly TerminoParaSugerir[], asinDelProducto: string, asinsPropios: readonly string[], max = 30): Sugerencias {
  const asin = asinDelProducto.trim().toUpperCase()
  const propios = new Set([asin, ...asinsPropios.map((a) => a.trim().toUpperCase())])
  const kws = new Map<string, { texto: string; pedidos: number; ventas: number }>()
  const rivales = new Map<string, { asin: string; pedidos: number; clics: number }>()
  for (const f of filas) {
    if (!f.campana.toUpperCase().includes(asin)) continue
    const t = f.termino.trim().toLowerCase().replace(/\s+/g, ' ')
    if (!t) continue
    if (esAsin(t)) {
      const a = t.toUpperCase()
      if (propios.has(a)) continue
      const x = rivales.get(a) ?? { asin: a, pedidos: 0, clics: 0 }
      x.pedidos += f.pedidos
      x.clics += f.clics
      rivales.set(a, x)
    } else if (f.pedidos > 0) {
      const x = kws.get(t) ?? { texto: t, pedidos: 0, ventas: 0 }
      x.pedidos += f.pedidos
      x.ventas += f.ventas
      kws.set(t, x)
    }
  }
  return {
    keywords: [...kws.values()].sort((a, b) => b.pedidos - a.pedidos || b.ventas - a.ventas).slice(0, max),
    asinsCompetencia: [...rivales.values()].filter((r) => r.pedidos > 0 || r.clics >= 3).sort((a, b) => b.pedidos - a.pedidos || b.clics - a.clics).slice(0, max),
  }
}

/** PURO. ¿Ya hay en la cuenta una campaña de este producto con este papel (no archivada)? Así pulsar dos veces no duplica */
export function yaHayCampana(campanas: ReadonlyArray<{ nombre: string; estado: string | null }>, asin: string, rol: RolSbSd): boolean {
  const a = asin.trim().toUpperCase()
  const r = rol.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
  return campanas.some((c) => {
    if (c.estado === 'ARCHIVED') return false
    const trozos = c.nombre.split('|').map((t) => t.trim().normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase())
    return trozos[0] === a && trozos[trozos.length - 1] === r
  })
}

/** El primer día de una campaña de Display (YYYYMMDD, hora de Madrid) */
export function hoyParaDisplay(ahora: Date): string {
  return ahora.toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }).replace(/-/g, '')
}

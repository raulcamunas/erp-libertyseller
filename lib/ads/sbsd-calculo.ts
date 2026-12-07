/**
 * AMAZON ADS · SPONSORED BRANDS Y SPONSORED DISPLAY: DE LOS INFORMES A LAS FILAS DEL ERP (fase 1, solo lectura). PURO: sin red ni base, se prueba en
 * sbsd-calculo.prueba.ts y se importa desde el navegador.
 *
 * Lo que cambia respecto a Products (rendimiento-calculo.ts):
 *   · Atribución a 14 días, y las columnas se llaman distinto: `sales`, `purchases`, `unitsSold` (Brands) o `salesClicks`, `purchasesClicks`… (Display).
 *   · En Display se cuentan SOLO las ventas que vienen de un clic: las «por visualización» inflan el resultado y no se pagan por clic.
 *   · Dan los compradores nuevos para la marca (`newToBrand…`).
 * Como Amazon no dice de antemano qué columnas admite cada informe, se piden de más y se podan las que rechaza (sbsd-informes.ts). Por eso aquí cada cifra se
 * lee de la primera columna que haya llegado.
 *
 * LOS PAPELES DE CADA CAMPAÑA (la estrategia de Brands y Display, 7 dic 2026), en el último trozo del nombre «ASIN o MARCA | SKU | RESUMEN | ESTRATEGIA»:
 *   SB MARCA · SB CATEGORÍA · SB VÍDEO · SB ATAQUE · SD REMARKETING · SD DEFENSA · SD ATAQUE · SD RECOMPRA
 */

import type { FilaDiaria } from './rendimiento-calculo'

export type ProductoDeAnuncio = 'sp' | 'sb' | 'sd'

export const NOMBRE_DE_PRODUCTO: Record<ProductoDeAnuncio, string> = {
  sp: 'Sponsored Products',
  sb: 'Sponsored Brands',
  sd: 'Sponsored Display',
}

export const ROLES_SB = ['SB MARCA', 'SB CATEGORIA', 'SB VIDEO', 'SB ATAQUE'] as const
export const ROLES_SD = ['SD REMARKETING', 'SD DEFENSA', 'SD ATAQUE', 'SD RECOMPRA'] as const
export type RolSbSd = (typeof ROLES_SB)[number] | (typeof ROLES_SD)[number]

/** Cómo se llama cada papel en pantalla */
export const NOMBRE_DE_ROL_SBSD: Record<RolSbSd, string> = {
  'SB MARCA': 'Brands · marca',
  'SB CATEGORIA': 'Brands · categoría',
  'SB VIDEO': 'Brands · vídeo',
  'SB ATAQUE': 'Brands · ataque',
  'SD REMARKETING': 'Display · remarketing',
  'SD DEFENSA': 'Display · defensa',
  'SD ATAQUE': 'Display · ataque',
  'SD RECOMPRA': 'Display · recompra',
}

const sinTildes = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .trim()

/**
 * El papel de una campaña de Brands o Display por el último trozo de su nombre. Se acepta con o sin el prefijo («SB VÍDEO» o «VÍDEO» en una de Brands) y
 * con o sin tildes. null = no sigue la nomenclatura (se enseña como «sin nomenclatura»).
 */
export function rolSbSd(nombre: string, producto: 'sb' | 'sd'): RolSbSd | null {
  const trozos = nombre.split('|').map((t) => t.trim())
  if (trozos.length < 2) return null
  const ultimo = sinTildes(trozos[trozos.length - 1])
  const prefijo = producto === 'sb' ? 'SB' : 'SD'
  const roles: readonly RolSbSd[] = producto === 'sb' ? ROLES_SB : ROLES_SD
  const alias: Record<string, RolSbSd> = producto === 'sd' ? { RETARGETING: 'SD REMARKETING', 'SD RETARGETING': 'SD REMARKETING' } : {}
  if (alias[ultimo]) return alias[ultimo]
  const conPrefijo = ultimo.startsWith(`${prefijo} `) ? ultimo : `${prefijo} ${ultimo}`
  return roles.find((r) => r === conPrefijo) ?? null
}

/** El «tipo» de una fila de Brands o Display para la pantalla: su papel, o «SB» / «SD» a secas si no sigue la nomenclatura */
export function tipoSbSd(nombre: string, producto: 'sb' | 'sd'): string {
  return rolSbSd(nombre, producto) ?? (producto === 'sb' ? 'SB' : 'SD')
}

export function nombreDeTipoSbSd(tipo: string): string | null {
  if (tipo === 'SB') return 'Brands · sin nomenclatura'
  if (tipo === 'SD') return 'Display · sin nomenclatura'
  return (NOMBRE_DE_ROL_SBSD as Record<string, string>)[tipo] ?? null
}

/* ============================================================================================================================================================
 * LAS COLUMNAS QUE SE PIDEN (de más: sbsd-informes.ts poda las que Amazon rechace y vuelve a pedir)
 * ============================================================================================================================================================ */

export type ClaseDeInforme = 'sb-campanas' | 'sd-campanas' | 'sb-objetivos' | 'sd-objetivos' | 'sb-terminos'

export interface ConfigDeInforme {
  clase: ClaseDeInforme
  adProduct: 'SPONSORED_BRANDS' | 'SPONSORED_DISPLAY'
  reportTypeId: string
  groupBy: string[]
  columns: string[]
  /** Sin estas columnas el informe no sirve: si Amazon las rechaza, se da por fallido en vez de guardar filas cojas */
  imprescindibles: string[]
}

const METRICAS_SB = ['impressions', 'clicks', 'cost', 'purchases', 'sales', 'unitsSold', 'purchasesClicks', 'salesClicks', 'newToBrandPurchases', 'newToBrandSales']
const METRICAS_SD = ['impressions', 'clicks', 'cost', 'purchasesClicks', 'salesClicks', 'unitsSoldClicks', 'purchases', 'sales', 'unitsSold', 'newToBrandPurchasesClicks', 'newToBrandSalesClicks', 'newToBrandPurchases', 'newToBrandSales']

export const INFORMES_SBSD: readonly ConfigDeInforme[] = [
  {
    clase: 'sb-campanas',
    adProduct: 'SPONSORED_BRANDS',
    reportTypeId: 'sbCampaigns',
    groupBy: ['campaign'],
    columns: ['date', 'campaignId', 'campaignName', 'campaignStatus', 'campaignBudgetAmount', ...METRICAS_SB],
    imprescindibles: ['date', 'campaignId', 'cost'],
  },
  {
    clase: 'sd-campanas',
    adProduct: 'SPONSORED_DISPLAY',
    reportTypeId: 'sdCampaigns',
    groupBy: ['campaign'],
    columns: ['date', 'campaignId', 'campaignName', 'campaignStatus', 'campaignBudgetAmount', ...METRICAS_SD],
    imprescindibles: ['date', 'campaignId', 'cost'],
  },
  {
    clase: 'sb-objetivos',
    adProduct: 'SPONSORED_BRANDS',
    reportTypeId: 'sbTargeting',
    groupBy: ['targeting'],
    columns: ['date', 'campaignId', 'adGroupId', 'keywordId', 'keywordText', 'matchType', 'targetingId', 'targetingText', 'targetingExpression', 'targetingType', ...METRICAS_SB],
    imprescindibles: ['date', 'campaignId', 'cost'],
  },
  {
    clase: 'sd-objetivos',
    adProduct: 'SPONSORED_DISPLAY',
    reportTypeId: 'sdTargeting',
    groupBy: ['targeting'],
    columns: ['date', 'campaignId', 'adGroupId', 'targetingId', 'targetingText', 'targetingExpression', ...METRICAS_SD],
    imprescindibles: ['date', 'campaignId', 'cost'],
  },
  {
    clase: 'sb-terminos',
    adProduct: 'SPONSORED_BRANDS',
    reportTypeId: 'sbSearchTerm',
    groupBy: ['searchTerm'],
    columns: ['date', 'campaignId', 'adGroupId', 'keywordId', 'keywordText', 'matchType', 'searchTerm', 'impressions', 'clicks', 'cost', 'purchases', 'sales', 'purchasesClicks', 'salesClicks'],
    imprescindibles: ['date', 'campaignId', 'searchTerm', 'cost'],
  },
]

/* ============================================================================================================================================================
 * DE LAS FILAS CRUDAS A LAS DEL ERP
 * ============================================================================================================================================================ */

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : Number.NaN
  return Number.isFinite(n) ? n : 0
}
/** La primera de las columnas que haya llegado (con valor), como número. null si no ha llegado ninguna */
function primera(r: Record<string, unknown>, columnas: readonly string[]): number | null {
  for (const c of columnas) if (r[c] != null && r[c] !== '') return num(r[c])
  return null
}
const texto = (v: unknown): string => (v == null ? '' : String(v))
const fechaDe = (r: Record<string, unknown>): string | null => {
  const f = typeof r.date === 'string' ? r.date.slice(0, 10) : ''
  return /^\d{4}-\d{2}-\d{2}$/.test(f) ? f : null
}

/** Ventas, pedidos y unidades: en Brands, lo atribuido (14 días); en Display, solo lo que viene de un clic */
function ventasDe(r: Record<string, unknown>, producto: 'sb' | 'sd') {
  if (producto === 'sb')
    return {
      ventas: primera(r, ['sales', 'sales14d', 'salesClicks']) ?? 0,
      pedidos: primera(r, ['purchases', 'purchases14d', 'purchasesClicks']) ?? 0,
      unidades: primera(r, ['unitsSold', 'unitsSold14d', 'unitsSoldClicks']) ?? 0,
      ventasNuevos: primera(r, ['newToBrandSales', 'newToBrandSales14d']),
      pedidosNuevos: primera(r, ['newToBrandPurchases', 'newToBrandPurchases14d']),
    }
  return {
    ventas: primera(r, ['salesClicks', 'sales']) ?? 0,
    pedidos: primera(r, ['purchasesClicks', 'purchases']) ?? 0,
    unidades: primera(r, ['unitsSoldClicks', 'unitsSold']) ?? 0,
    ventasNuevos: primera(r, ['newToBrandSalesClicks', 'newToBrandSales']),
    pedidosNuevos: primera(r, ['newToBrandPurchasesClicks', 'newToBrandPurchases']),
  }
}

export const estadoNormalizado = (v: unknown): 'ENABLED' | 'PAUSED' | 'ARCHIVED' | null => {
  const e = texto(v).toUpperCase()
  return e === 'ENABLED' || e === 'PAUSED' || e === 'ARCHIVED' ? e : null
}

export interface FilaSbSd extends FilaDiaria {
  producto: 'sb' | 'sd'
  estado: 'ENABLED' | 'PAUSED' | 'ARCHIVED' | null
  presupuesto: number | null
  ventasNuevos: number | null
  pedidosNuevos: number | null
}

export function filasCampanaSbSd(crudas: ReadonlyArray<Record<string, unknown>>, producto: 'sb' | 'sd'): FilaSbSd[] {
  const salida: FilaSbSd[] = []
  for (const r of crudas) {
    const fecha = fechaDe(r)
    const campaignId = texto(r.campaignId)
    if (!fecha || !campaignId) continue
    const presupuesto = primera(r, ['campaignBudgetAmount'])
    salida.push({
      fecha,
      campaignId,
      producto,
      nombre: texto(r.campaignName) || '(sin nombre)',
      estado: estadoNormalizado(r.campaignStatus),
      presupuesto: presupuesto != null && presupuesto > 0 ? presupuesto : null,
      impresiones: num(r.impressions),
      clics: num(r.clicks),
      gasto: num(r.cost),
      ...ventasDe(r, producto),
    })
  }
  return salida
}

export type TipoDeSegmentacionSbSd = 'keyword' | 'producto' | 'categoria' | 'audiencia' | 'otra'

/** Qué es una segmentación por su texto o su expresión: una palabra clave, un ASIN, una categoría o una audiencia (vistas, compras…) */
export function tipoDeSegmentacion(r: { keyword?: string | null; expresion?: string | null; texto?: string | null; tipo?: string | null }): TipoDeSegmentacionSbSd {
  if (r.keyword) return 'keyword'
  const t = `${r.tipo ?? ''} ${r.expresion ?? ''} ${r.texto ?? ''}`.toLowerCase()
  if (/views|purchases|audience|remarketing|lookback|interest|lifestyle|in-market/.test(t)) return 'audiencia'
  if (/category|categor/.test(t)) return 'categoria'
  if (/asin|similarproduct|product/.test(t)) return 'producto'
  return 'otra'
}

/** Exacta / Frase / Amplia, como las escribe la v3 en mayúsculas («exact» → «EXACT»). null si no es una palabra clave */
export const coincidenciaNormalizada = (v: unknown): string | null => {
  const m = texto(v).toUpperCase()
  if (!m) return null
  if (m.includes('EXACT')) return 'EXACT'
  if (m.includes('PHRASE')) return 'PHRASE'
  if (m.includes('BROAD')) return 'BROAD'
  return m
}

export interface FilaObjetivoSbSd {
  fecha: string
  objetivoId: string
  producto: 'sb' | 'sd'
  campaignId: string
  adGroupId: string | null
  texto: string
  coincidencia: string | null
  tipo: TipoDeSegmentacionSbSd
  impresiones: number
  clics: number
  gasto: number
  ventas: number
  pedidos: number
  unidades: number
}

export function filasObjetivoSbSd(crudas: ReadonlyArray<Record<string, unknown>>, producto: 'sb' | 'sd'): FilaObjetivoSbSd[] {
  const salida: FilaObjetivoSbSd[] = []
  for (const r of crudas) {
    const fecha = fechaDe(r)
    const campaignId = texto(r.campaignId)
    const keyword = texto(r.keywordText)
    const objetivoId = texto(r.keywordId) || texto(r.targetingId)
    if (!fecha || !campaignId || !objetivoId) continue
    const expresion = texto(r.targetingExpression)
    const txt = keyword || texto(r.targetingText) || expresion
    const v = ventasDe(r, producto)
    salida.push({
      fecha,
      objetivoId,
      producto,
      campaignId,
      adGroupId: texto(r.adGroupId) || null,
      texto: txt,
      coincidencia: keyword ? coincidenciaNormalizada(r.matchType) : null,
      tipo: tipoDeSegmentacion({ keyword, expresion, texto: texto(r.targetingText), tipo: texto(r.targetingType) }),
      impresiones: num(r.impressions),
      clics: num(r.clicks),
      gasto: num(r.cost),
      ventas: v.ventas,
      pedidos: v.pedidos,
      unidades: v.unidades,
    })
  }
  return salida
}

export interface FilaTerminoSb {
  fecha: string
  campaignId: string
  adGroupId: string | null
  keywordId: string
  keyword: string | null
  coincidencia: string | null
  termino: string
  impresiones: number
  clics: number
  gasto: number
  ventas: number
  pedidos: number
}

export function filasTerminoSb(crudas: ReadonlyArray<Record<string, unknown>>): FilaTerminoSb[] {
  const salida: FilaTerminoSb[] = []
  for (const r of crudas) {
    const fecha = fechaDe(r)
    const campaignId = texto(r.campaignId)
    const termino = texto(r.searchTerm).trim().toLowerCase()
    if (!fecha || !campaignId || !termino) continue
    const v = ventasDe(r, 'sb')
    salida.push({
      fecha,
      campaignId,
      adGroupId: texto(r.adGroupId) || null,
      keywordId: texto(r.keywordId),
      keyword: texto(r.keywordText) || null,
      coincidencia: coincidenciaNormalizada(r.matchType),
      termino,
      impresiones: num(r.impressions),
      clics: num(r.clicks),
      gasto: num(r.cost),
      ventas: v.ventas,
      pedidos: v.pedidos,
    })
  }
  return salida
}

/**
 * PURO. Suma las filas que comparten clave (Amazon puede repetir día y campaña en dos tandas de informe; un upsert no admite la misma clave dos veces en un lote).
 * Las cifras se suman; el resto (nombre, estado…) se queda con la primera.
 */
export function sumarPorClave<T extends { impresiones: number; clics: number; gasto: number; ventas: number; pedidos: number }>(filas: readonly T[], clave: (f: T) => string): T[] {
  const por = new Map<string, T>()
  for (const f of filas) {
    const k = clave(f)
    const x = por.get(k)
    if (!x) {
      por.set(k, { ...f })
      continue
    }
    x.impresiones += f.impresiones
    x.clics += f.clics
    x.gasto += f.gasto
    x.ventas += f.ventas
    x.pedidos += f.pedidos
    const xu = x as unknown as { unidades?: number; ventasNuevos?: number | null; pedidosNuevos?: number | null }
    const fu = f as unknown as { unidades?: number; ventasNuevos?: number | null; pedidosNuevos?: number | null }
    if (typeof xu.unidades === 'number' && typeof fu.unidades === 'number') xu.unidades += fu.unidades
    if (fu.ventasNuevos != null) xu.ventasNuevos = (xu.ventasNuevos ?? 0) + fu.ventasNuevos
    if (fu.pedidosNuevos != null) xu.pedidosNuevos = (xu.pedidosNuevos ?? 0) + fu.pedidosNuevos
  }
  return [...por.values()]
}

/**
 * PURO. De la respuesta de Amazon con las columnas que rechaza («… invalid values: (a, b)») a la lista. null si el error no es de columnas.
 */
export function columnasRechazadas(cuerpo: string): string[] | null {
  const m = /invalid values:\s*\(([^)]*)\)/i.exec(cuerpo)
  if (!m) return null
  const fuera = m[1]
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
  return fuera.length ? fuera : null
}

/**
 * PURO. Una segmentación de Display tal y como la manda la lista en vivo (`[{type:'views', value:[{type:'asinSameAs', value:'B0…'},{type:'lookback', value:'30'}]}]`)
 * en palabras: «Vieron B0… (30 días)», «ASIN B0…», «Categoría 123», «Productos similares». Si no se entiende, el texto crudo.
 */
export function textoDeExpresionSd(expr: unknown): string {
  const partes = Array.isArray(expr) ? expr : expr ? [expr] : []
  const una = (p: unknown): string => {
    if (!p || typeof p !== 'object') return String(p ?? '')
    const { type, value } = p as { type?: string; value?: unknown }
    const t = String(type ?? '')
    const v = Array.isArray(value) ? value : null
    if (t === 'asinSameAs') return `ASIN ${String(value ?? '')}`
    if (t === 'asinCategorySameAs') return `Categoría ${String(value ?? '')}`
    if (t === 'asinBrandSameAs') return `Marca ${String(value ?? '')}`
    if (t === 'similarProduct') return 'Productos similares'
    if (t === 'exactProduct') return 'el producto anunciado'
    if (t === 'relatedProduct') return 'productos relacionados'
    if (t === 'lookback') return `${String(value ?? '')} días`
    if (t === 'views' || t === 'purchases' || t === 'audience') {
      const verbo = t === 'views' ? 'Vieron' : t === 'purchases' ? 'Compraron' : 'Audiencia'
      const dentro = (v ?? []).filter((x) => (x as { type?: string })?.type !== 'lookback').map(una).join(', ')
      const dias = (v ?? []).find((x) => (x as { type?: string })?.type === 'lookback') as { value?: unknown } | undefined
      return `${verbo} ${dentro || 'el producto'}${dias ? ` (${String(dias.value)} días)` : ''}`
    }
    return t ? `${t}${value != null && !v ? ` ${String(value)}` : ''}` : JSON.stringify(p)
  }
  const texto = partes.map(una).filter(Boolean).join(' · ')
  return texto || (typeof expr === 'string' ? expr : '')
}

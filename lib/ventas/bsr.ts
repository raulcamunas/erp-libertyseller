/**
 * EL BSR DEL TABLERO DE VENTAS (Contabilidad Amazon). Lo puro (se comprueba con bsr.prueba.ts); lo lee panel-servidor.ts.
 *
 * 16 dic 2026, Raúl: «el BSR está mal». Lo estaba: el panel leía las filas `tipo = 'categoria'` (classificationRanks, la SUBCATEGORÍA de la
 * ficha) y de cada día se quedaba con la mejor, así que el Poo Fighters salía 41 (en «Coches controlados por aplicación…») donde Sellerboard
 * dice 2.602 (en «Juguetes y juegos»). El BSR que enseña Sellerboard, y el que se entiende por BSR, es el de la categoría PRINCIPAL:
 * `tipo = 'grupo'` (displayGroupRanks). Y dos cosas más:
 *   · el país: un SKU que se vende en cuatro países tiene cuatro BSR. Se guarda por país y la fila usa el suyo (el que más vende); sin el
 *     suyo, el de España y si no, el de cualquiera.
 *   · la flecha: comparaba con una lectura de hace más de 2 días, y el BSR solo se guarda 2 días (lib/plataforma/limpieza.ts), así que no
 *     salía nunca. Ahora es frente a la lectura anterior, la de hace un día (al menos 20 horas antes).
 */

export interface BsrDelProducto {
  rank: number
  /** El de la lectura anterior (para la flecha), si la hay */
  antes: number | null
  /** La media de los últimos 7 y 30 días (amazon_bsr_serie, migración 400): null si aún no hay días suficientes (3 y 10) */
  media7?: number | null
  media30?: number | null
  /** Con cuántos días de lectura se ha hecho cada media */
  dias7?: number
  dias30?: number
  /** La categoría principal, como la nombra Amazon: «Juguetes y juegos». Solo en la del SKU y cuando el país la cambia */
  categoria?: string | null
}

export interface FilaBsr {
  sku: string
  marketplace_id: string
  fecha: string
  rank: number
  categoria: string | null
}

/** Una fila de amazon_bsr_serie: ranks[0] es `ultimo_dia`, ranks[1] el día anterior… (null = ese día no se leyó) */
export interface FilaSerieBsr {
  sku: string
  marketplace_id: string
  ultimo_dia: string
  ranks: ReadonlyArray<number | null>
}

/** Días con lectura que hacen falta para enseñar cada media: con menos, la media de «30 días» sería la de tres y engañaría */
export const MINIMO_DIAS_MEDIA = { 7: 3, 30: 10 } as const

const diaUtc = (d: string) => Date.parse(`${d.slice(0, 10)}T00:00:00Z`)

/** Las medias de 7 y 30 días de una serie, contadas hacia atrás desde `hoy` (no desde su último día: una serie parada no se estira) */
export function mediasDeSerie(ranks: ReadonlyArray<number | null>, ultimoDia: string, hoy: string): Pick<BsrDelProducto, 'media7' | 'media30' | 'dias7' | 'dias30'> {
  const desfase = Math.max(0, Math.round((diaUtc(hoy) - diaUtc(ultimoDia)) / 86_400_000))
  const ventana = (dias: 7 | 30) => {
    const v = ranks.filter((r, i): r is number => typeof r === 'number' && r > 0 && desfase + i < dias)
    return { media: v.length >= MINIMO_DIAS_MEDIA[dias] ? Math.round(v.reduce((a, r) => a + r, 0) / v.length) : null, dias: v.length }
  }
  const s = ventana(7)
  const t = ventana(30)
  return { media7: s.media, dias7: s.dias, media30: t.media, dias30: t.dias }
}

/** Dos lecturas son la misma pasada si están a menos de 20 horas: la medición es diaria */
const MISMA_PASADA_MS = 20 * 3_600_000

export const ESPANA = 'A1RKKUPIHCS9HS'

/**
 * Las filas `tipo = 'grupo'` de una cuenta → el BSR de cada SKU: por SKU a secas el de su país principal (España si lo hay; si no, el de mejor
 * puesto), y por `${mercado}|${sku}` SOLO los demás países, sin repetir la categoría si es la misma. Es lo que viaja al navegador: ShoesF son
 * ~20.000 (SKU × país) y repetirlo todo dos veces engordaba la respuesta sin enseñar nada más. Se lee con `bsrDeFila`.
 */
export function bsrDeFilas(filas: readonly FilaBsr[], series?: readonly FilaSerieBsr[], hoy?: string): Record<string, BsrDelProducto> {
  const serie = new Map<string, FilaSerieBsr>()
  for (const x of series ?? []) serie.set(`${x.marketplace_id}|${x.sku}`, x)
  // Por SKU y país, de la más reciente a la más antigua
  const grupos = new Map<string, FilaBsr[]>()
  for (const f of filas) {
    if (!(f.rank > 0)) continue
    const k = `${f.marketplace_id}|${f.sku}`
    const lista = grupos.get(k) ?? []
    lista.push(f)
    grupos.set(k, lista)
  }
  const porPais = new Map<string, BsrDelProducto>()
  const salida: Record<string, BsrDelProducto> = {}
  for (const [k, lista] of grupos) {
    lista.sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha) || a.rank - b.rank)
    const ultima = lista[0]
    const t0 = Date.parse(ultima.fecha)
    // De la misma pasada puede venir más de un grupo: el mejor puesto (como hace Sellerboard)
    const deLaUltima = lista.filter((f) => t0 - Date.parse(f.fecha) < MISMA_PASADA_MS)
    const mejor = deLaUltima.reduce((m, f) => (f.rank < m.rank ? f : m), deLaUltima[0])
    const anteriores = lista.filter((f) => t0 - Date.parse(f.fecha) >= MISMA_PASADA_MS)
    let antes: number | null = null
    if (anteriores.length > 0) {
      const t1 = Date.parse(anteriores[0].fecha)
      antes = anteriores.filter((f) => t1 - Date.parse(f.fecha) < MISMA_PASADA_MS).reduce((m, f) => Math.min(m, f.rank), Infinity)
    }
    const x = serie.get(k)
    porPais.set(k, { rank: mejor.rank, antes: Number.isFinite(antes) ? antes : null, categoria: mejor.categoria ?? null, ...(x && hoy ? mediasDeSerie(x.ranks, x.ultimo_dia, hoy) : {}) })
  }
  // El país principal de cada SKU: España si lo hay; si no, el de mejor puesto
  const principal = new Map<string, { mercado: string; b: BsrDelProducto }>()
  for (const [k, b] of porPais) {
    const [mercado, ...resto] = k.split('|')
    const sku = resto.join('|')
    const ya = principal.get(sku)
    if (!ya || (ya.mercado !== ESPANA && (mercado === ESPANA || b.rank < ya.b.rank))) principal.set(sku, { mercado, b })
  }
  for (const [sku, { b }] of principal) salida[sku] = b
  for (const [k, b] of porPais) {
    const [mercado, ...resto] = k.split('|')
    const p = principal.get(resto.join('|'))
    if (!p || p.mercado === mercado) continue
    salida[k] = b.categoria && b.categoria !== p.b.categoria ? b : { ...b, categoria: undefined }
  }
  return salida
}

/** El BSR de una fila del tablero: el de su país y, si no lo hay (o es el principal), el del SKU. La categoría, si el país no la cambia, la del SKU */
export function bsrDeFila(bsr: Record<string, BsrDelProducto> | undefined, mercado: string | null | undefined, sku: string): BsrDelProducto | null {
  const base = bsr?.[sku] ?? null
  const delPais = mercado ? bsr?.[`${mercado}|${sku}`] : undefined
  if (!delPais) return base
  return { ...delPais, categoria: delPais.categoria ?? base?.categoria ?? null }
}

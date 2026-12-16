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

/** Dos lecturas son la misma pasada si están a menos de 20 horas: la medición es diaria */
const MISMA_PASADA_MS = 20 * 3_600_000

export const ESPANA = 'A1RKKUPIHCS9HS'

/**
 * Las filas `tipo = 'grupo'` de una cuenta → el BSR de cada SKU: por SKU a secas el de su país principal (España si lo hay; si no, el de mejor
 * puesto), y por `${mercado}|${sku}` SOLO los demás países, sin repetir la categoría si es la misma. Es lo que viaja al navegador: ShoesF son
 * ~20.000 (SKU × país) y repetirlo todo dos veces engordaba la respuesta sin enseñar nada más. Se lee con `bsrDeFila`.
 */
export function bsrDeFilas(filas: readonly FilaBsr[]): Record<string, BsrDelProducto> {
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
    porPais.set(k, { rank: mejor.rank, antes: Number.isFinite(antes) ? antes : null, categoria: mejor.categoria ?? null })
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
    salida[k] = b.categoria && b.categoria !== p.b.categoria ? b : { rank: b.rank, antes: b.antes }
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

/**
 * VARIOS SKU NUESTROS EN EL MISMO PRODUCTO (10 dic 2026). PURO: se prueba con hermanos.prueba.ts.
 *
 * Amazon devuelve las ofertas del producto sin decir de qué SKU es cada una de las nuestras. En Shoplamp, 15 productos con dinámico tenían
 * dos o tres SKU nuestros, y el motor se liaba de dos maneras:
 *   · un SKU que no está a la venta (sin «BUYABLE») leía como suya la oferta del hermano que sí lo está, y movía un precio que no se ve;
 *   · dos SKU a la venta por el mismo canal y al mismo precio salen como UNA oferta: cada uno la creía suya, y al moverse cada uno por su
 *     lado se pisaban («el precio ha cambiado fuera del motor», sube-pierde-baja en bucle).
 *
 * Regla: en cada producto y canal, el motor lleva UN solo SKU (el dinámico; si empatan, el de más stock; si empatan, el primero por nombre).
 * Los demás no se tocan. Un SKU que no está a la venta, si un hermano sí lo está, tampoco.
 * SKU de canales distintos (FBA y FBM) son ofertas distintas y se reconocen por el canal: cada uno lleva la suya.
 */

export type CanalHermano = 'FBA' | 'FBM'

export interface SkuDelProducto {
  sku: string
  /** `listing_status` del catálogo: lista de estados (DISCOVERABLE, BUYABLE…), texto, o null si no se sabe */
  estado: unknown
  canal: CanalHermano
  /** Unidades a la venta (FBM + FBA disponibles); null si no se sabe */
  stock: number | null
  dinamico: boolean
}

/** ¿Está a la venta en Amazon? Sin dato, se da por que sí (no se para un producto por no saberlo) */
export function aLaVenta(estado: unknown): boolean {
  if (Array.isArray(estado)) return estado.some((e) => String(e).toUpperCase() === 'BUYABLE')
  if (typeof estado === 'string' && estado.trim()) return /BUYABLE/i.test(estado)
  return true
}

/** El canal de un listing por su código de envío (AMAZON_EU, AMAZON_NA… = FBA; DEFAULT o nada = FBM) */
export const canalDeCodigo = (codigo: string | null | undefined): CanalHermano => (codigo && /AMAZON/i.test(codigo) ? 'FBA' : 'FBM')

/** El que lleva el precio entre varios: el dinámico, luego el de más stock, luego el primero por nombre */
function elQueLleva(candidatos: SkuDelProducto[]): SkuDelProducto {
  return [...candidatos].sort((a, b) => Number(b.dinamico) - Number(a.dinamico) || (b.stock ?? 0) - (a.stock ?? 0) || a.sku.localeCompare(b.sku))[0]
}

/**
 * Si este SKU NO es el que lleva el precio de su producto, el SKU que lo lleva. null = lo lleva este (o no tiene hermanos).
 * `todos` son los SKU nuestros del mismo producto y país, este incluido.
 */
export function quienLleva(sku: string, todos: readonly SkuDelProducto[]): string | null {
  const yo = todos.find((t) => t.sku === sku)
  if (!yo || todos.length < 2) return null
  const aVenta = todos.filter((t) => aLaVenta(t.estado))
  // No está a la venta: la oferta que se lea es la de un hermano
  if (!aLaVenta(yo.estado)) {
    const mismo = aVenta.filter((t) => t.canal === yo.canal)
    return aVenta.length > 0 ? elQueLleva(mismo.length > 0 ? mismo : aVenta).sku : null
  }
  const mismoCanal = aVenta.filter((t) => t.canal === yo.canal)
  if (mismoCanal.length < 2) return null
  const lider = elQueLleva(mismoCanal)
  return lider.sku === sku ? null : lider.sku
}

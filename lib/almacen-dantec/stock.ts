/**
 * ALMACÉN DANTEC (22 dic 2026) — el stock real de Abril Store en el almacén de Dantec Instalaciones Profesionales SLU, que lleva su inventario en
 * BYA Platform (de Bizarros Y Atrevidos SL). Este fichero es puro: cruza lo que da BYA con los SKU de Amazon y pasa las cajas a unidades.
 *
 * QUÉ ES UNA «BOX»: BYA cuenta los cojines y la bañera por cajas cerradas (uom 'BOX') y el soporte de ducha por unidades ('ud'). Raúl (22 dic): cada
 * caja lleva lo mismo que la caja de serie que mandamos a Amazon, o sea el múltiplo del SKU en Remesas → Múltiplos (fba_reposicion_sku.unidades_caja):
 * 24 cojines, 10 bañeras. Si se cambia el múltiplo allí, cambia aquí. Lo que viene por unidades no se multiplica.
 */

/** El cliente del ERP al que pertenece el almacén (Abril Store) */
export const CLIENTE_ABRIL = 'b8e04b10-6b9c-4c6c-9e41-8deb839f72eb'

/** SKU de BYA → SKU de Amazon. BYA no guarda el EAN ni el ASIN, así que la equivalencia va a mano (por el nombre del producto, 22 dic 2026) */
export const SKU_DE_AMAZON: Readonly<Record<string, string>> = {
  'BYA-SKU-0002': 'CB-01', // Cojines elefante jarra verde
  'BYA-SKU-0001': 'CB-OM', // Cojines oso marrón jarra amarilla
  'BYA-SKU-0000': 'CBO-00', // Cojines oso durmiendo jarra verde
  'BYA-SKU-ELE_ROSA': 'CB-ELEROSA', // Cojines elefante rosa jarra rosa
  'KBPV-A': 'SBB-VERDE', // Kit bañera plegable verde
  'SOPORTE-DUCHA-PATO-KIT': 'SOPORTE-DUCHA-PATO', // Soporte ducha pato + jarra + corona
}

export type ProductoBya = { id: string; sku: string; name: string; status?: string | null }
export type ExistenciaBya = { product_id: string; uom: string; quantity: number }

export type FilaDeStock = {
  productoId: string
  skuBya: string
  skuAmazon: string | null
  nombre: string
  /** Lo que dice BYA, tal cual */
  cantidad: number
  /** true si BYA lo cuenta por cajas */
  enCajas: boolean
  /** Unidades que lleva cada caja (el múltiplo del SKU); null si va por unidades o si falta el múltiplo */
  unidadesPorCaja: number | null
  /** Unidades reales; null si va en cajas y no se sabe cuántas lleva cada una */
  unidades: number | null
}

export type StockDelAlmacen = {
  filas: FilaDeStock[]
  cajas: number
  unidades: number
  /** Productos en cajas sin múltiplo: sus unidades no entran en el total */
  sinMultiplo: string[]
  /** Productos de BYA sin SKU de Amazon */
  sinEquivalencia: string[]
}

const esCaja = (uom: string) => uom.trim().toUpperCase() === 'BOX'

/**
 * Junta el catálogo y las existencias de BYA con los múltiplos de Remesas. Un producto con varias filas de existencias (por ejemplo, en dos palés) se
 * suma. Los productos del catálogo sin existencias salen con 0, para que se vea que están dados de alta pero vacíos.
 */
export function armarStock(catalogo: ProductoBya[], existencias: ExistenciaBya[], multiplos: Readonly<Record<string, number | null | undefined>>): StockDelAlmacen {
  const porProducto = new Map<string, { cantidad: number; enCajas: boolean }>()
  for (const e of existencias) {
    const q = Number(e.quantity)
    if (!Number.isFinite(q)) continue
    const previa = porProducto.get(e.product_id)
    porProducto.set(e.product_id, { cantidad: (previa?.cantidad ?? 0) + q, enCajas: (previa?.enCajas ?? false) || esCaja(e.uom) })
  }
  const conocidos = new Map(catalogo.map((p) => [p.id, p]))
  // Existencias de un producto que no viene en el catálogo: se enseñan igual, con su id
  const ids = [...catalogo.map((p) => p.id), ...[...porProducto.keys()].filter((id) => !conocidos.has(id))]

  const filas: FilaDeStock[] = ids.map((id) => {
    const p = conocidos.get(id)
    const skuBya = p?.sku ?? id
    const skuAmazon = SKU_DE_AMAZON[skuBya] ?? null
    const e = porProducto.get(id) ?? { cantidad: 0, enCajas: false }
    const multiplo = skuAmazon ? multiplos[skuAmazon] : null
    const porCaja = e.enCajas && multiplo && multiplo > 0 ? Math.round(multiplo) : null
    return {
      productoId: id,
      skuBya,
      skuAmazon,
      nombre: p?.name?.trim() || skuBya,
      cantidad: e.cantidad,
      enCajas: e.enCajas,
      unidadesPorCaja: porCaja,
      unidades: e.enCajas ? (porCaja ? e.cantidad * porCaja : null) : e.cantidad,
    }
  })
  filas.sort((a, b) => (b.unidades ?? -1) - (a.unidades ?? -1) || a.nombre.localeCompare(b.nombre, 'es'))

  return {
    filas,
    cajas: filas.reduce((s, f) => s + (f.enCajas ? f.cantidad : 0), 0),
    unidades: filas.reduce((s, f) => s + (f.unidades ?? 0), 0),
    sinMultiplo: filas.filter((f) => f.enCajas && f.unidadesPorCaja === null && f.cantidad > 0).map((f) => f.skuAmazon ?? f.skuBya),
    sinEquivalencia: filas.filter((f) => !f.skuAmazon).map((f) => f.skuBya),
  }
}

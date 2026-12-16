import { exigirCasillaEnPagina } from '@/lib/usuarios/acceso-por-casilla'
import { ProductosVentas } from '@/components/ventas/ProductosVentas'

/** /dashboard/ventas/productos — como «Productos» de Sellerboard: el COGS editable de cada producto, su beneficio por unidad y su velocidad de venta. Un administrador o quien tenga su casilla */
export const dynamic = 'force-dynamic'

export default async function ProductosVentasPage() {
  // Un administrador, o un empleado con la casilla (lib/usuarios/acceso-por-casilla.ts, desde el 16 dic 2026)
  await exigirCasillaEnPagina(['ventas-productos'])
  return <ProductosVentas />
}

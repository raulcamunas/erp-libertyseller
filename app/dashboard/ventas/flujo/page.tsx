import { exigirCasillaEnPagina } from '@/lib/usuarios/acceso-por-casilla'
import { FlujoDeCaja } from '@/components/ventas/FlujoDeCaja'

/**
 * /dashboard/ventas/flujo — FLUJO DE CAJA (Sellerboard propio, 27 nov 2026): los pagos de Amazon de cada liquidación y los apuntes a mano.
 * Un administrador o quien tenga su casilla (el filtro de verdad está en /api/ventas/flujo).
 */
export const dynamic = 'force-dynamic'

export default async function FlujoPage() {
  // Un administrador, o un empleado con la casilla (lib/usuarios/acceso-por-casilla.ts, desde el 16 dic 2026)
  await exigirCasillaEnPagina(['ventas-flujo'])
  return <FlujoDeCaja />
}

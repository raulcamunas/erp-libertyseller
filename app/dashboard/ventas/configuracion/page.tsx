import { exigirCasillaEnPagina } from '@/lib/usuarios/acceso-por-casilla'
import { ConfiguracionVentas } from '@/components/ventas/ConfiguracionVentas'

/**
 * /dashboard/ventas/configuracion — CONFIGURACIÓN (Sellerboard propio, 27 nov 2026): las cuentas del panel y los ajustes de cada una.
 * Un administrador o quien tenga su casilla (el filtro de verdad está en /api/ventas).
 */
export const dynamic = 'force-dynamic'

export default async function ConfiguracionPage() {
  // Un administrador, o un empleado con la casilla (lib/usuarios/acceso-por-casilla.ts, desde el 16 dic 2026)
  await exigirCasillaEnPagina(['ventas-configuracion'])
  return <ConfiguracionVentas />
}

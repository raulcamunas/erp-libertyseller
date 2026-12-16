import { exigirCasillaEnPagina } from '@/lib/usuarios/acceso-por-casilla'
import { CostoDeEnvio } from '@/components/ventas/CostoDeEnvio'

/**
 * /dashboard/ventas/envio — COSTO DE ENVÍO (Sellerboard propio, 27 nov 2026): los perfiles de lo que cuesta mandar los pedidos FBM de cada cuenta.
 * Un administrador o quien tenga su casilla (el filtro de verdad está en /api/ventas).
 */
export const dynamic = 'force-dynamic'

export default async function EnvioPage() {
  // Un administrador, o un empleado con la casilla (lib/usuarios/acceso-por-casilla.ts, desde el 16 dic 2026)
  await exigirCasillaEnPagina(['ventas-envio'])
  return <CostoDeEnvio />
}

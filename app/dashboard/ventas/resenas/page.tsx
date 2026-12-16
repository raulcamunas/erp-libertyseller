import { exigirCasillaEnPagina } from '@/lib/usuarios/acceso-por-casilla'
import { PanelResenas } from '@/components/ventas/PanelResenas'

/**
 * /dashboard/ventas/resenas — RESEÑAS (Sellerboard propio, 26 nov 2026): las solicitudes de reseña de Amazon en automático, por cliente.
 * Sin ?cuenta=: todas las cuentas. Con ?cuenta=: sus campañas, su cola y sus pedidos. Un administrador o quien tenga su casilla (el filtro de verdad está en /api/ventas/resenas).
 */
export const dynamic = 'force-dynamic'

export default async function ResenasPage({ searchParams }: { searchParams: { cuenta?: string } }) {
  // Un administrador, o un empleado con la casilla (lib/usuarios/acceso-por-casilla.ts, desde el 16 dic 2026)
  await exigirCasillaEnPagina(['ventas-resenas'])
  const cuenta = typeof searchParams.cuenta === 'string' && /^[0-9a-f-]{36}$/i.test(searchParams.cuenta) ? searchParams.cuenta : null
  return <PanelResenas key={cuenta ?? 'todas'} cuentaInicial={cuenta} />
}

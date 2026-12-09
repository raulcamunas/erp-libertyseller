import { redirect } from 'next/navigation'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { PortalClientesAdmin } from '@/components/portal/PortalClientesAdmin'

/**
 * /dashboard/portal-clientes — GESTIÓN DE CUENTAS › PORTAL DE CLIENTES (migración 384). Solo administradores: dar a un cliente su usuario del ERP y decidir
 * qué ve (su Sellerboard, sus facturas y sus informes). El filtro de verdad está en /api/portal-clientes.
 */
export const dynamic = 'force-dynamic'

export default async function PaginaPortalClientes() {
  const perfil = await getUserProfile()
  if (!perfil) redirect('/auth/login')
  if (perfil.role !== 'admin') redirect('/dashboard')
  return <PortalClientesAdmin />
}

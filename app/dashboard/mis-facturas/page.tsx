import { redirect } from 'next/navigation'
import { sesionDePortal } from '@/lib/portal/servidor'
import { MisFacturas } from '@/components/portal/MisFacturas'

/** /dashboard/mis-facturas — las facturas de Liberty Seller a un CLIENTE (portal, migración 384), con su estado y el PDF */
export const dynamic = 'force-dynamic'

export default async function PaginaMisFacturas() {
  const a = await sesionDePortal()
  if (!a) redirect('/auth/login')
  if (!a.apartados.includes('facturas')) redirect('/dashboard/portal')
  return <MisFacturas />
}

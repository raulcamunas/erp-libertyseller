import { redirect } from 'next/navigation'
import { sesionDePortal } from '@/lib/portal/servidor'
import { SellerboardDelPortal } from '@/components/portal/SellerboardDelPortal'

/** /dashboard/mi-sellerboard — las ventas y el beneficio de un CLIENTE (portal, migración 384). Solo las cuentas que le ha vinculado un administrador */
export const dynamic = 'force-dynamic'

export default async function PaginaMiSellerboard() {
  const a = await sesionDePortal()
  if (!a) redirect('/auth/login')
  if (!a.apartados.includes('ventas')) redirect('/dashboard/portal')
  return <SellerboardDelPortal titulo={a.titulo} />
}

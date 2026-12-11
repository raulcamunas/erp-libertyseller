import { redirect } from 'next/navigation'
import { sesionDePortal } from '@/lib/portal/servidor'
import { InicioDelPortal } from '@/components/portal/InicioDelPortal'

/** /dashboard/portal — el INICIO de un cliente (rol 'cliente', migración 384): sus apartados en tarjetas */
export const dynamic = 'force-dynamic'

export default async function PaginaPortal() {
  const a = await sesionDePortal()
  if (!a) redirect('/auth/login')
  return <InicioDelPortal nombre={a.nombre} titulo={a.titulo} apartados={a.apartados} conRemesas={a.conRemesas} logo={a.logo} />
}

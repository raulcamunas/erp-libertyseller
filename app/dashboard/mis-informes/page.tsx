import { redirect } from 'next/navigation'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { MisInformes } from '@/components/informes-cliente/MisInformes'

/** /dashboard/mis-informes — los informes publicados de un CLIENTE (rol 'cliente'). La agencia los ve en Informes Clientes */
export const dynamic = 'force-dynamic'

export default async function PaginaMisInformes() {
  const perfil = await getUserProfile()
  if (!perfil) redirect('/auth/login')
  if (perfil.role !== 'cliente') redirect('/dashboard/informes-clientes')
  return <MisInformes />
}

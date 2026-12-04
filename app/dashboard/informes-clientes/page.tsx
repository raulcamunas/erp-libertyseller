import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { entraEnInformes } from '@/lib/cuentas/acceso'
import { InformesClientesApp } from '@/components/informes-cliente/InformesClientesApp'

/** /dashboard/informes-clientes — el calendario de informes, la lista y los accesos de clientes (Gestión de cuentas) */
export const dynamic = 'force-dynamic'

export default async function PaginaInformesClientes() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const perfil = await getUserProfile()
  if (!perfil) redirect('/auth/login')
  if (!(await entraEnInformes(supabase, user.id, perfil.role, perfil.puesto))) redirect('/dashboard')
  return <InformesClientesApp />
}

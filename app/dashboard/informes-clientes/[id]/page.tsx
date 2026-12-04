import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { entraEnInformes } from '@/lib/cuentas/acceso'
import { EditorInformeCliente } from '@/components/informes-cliente/EditorInformeCliente'

/** /dashboard/informes-clientes/<id> — editar el informe y su correo, verlo como el cliente, publicarlo y enviarlo */
export const dynamic = 'force-dynamic'

export default async function PaginaEditorInformeCliente({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const perfil = await getUserProfile()
  if (!perfil) redirect('/auth/login')
  if (!(await entraEnInformes(supabase, user.id, perfil.role, perfil.puesto))) redirect('/dashboard')
  return <EditorInformeCliente id={params.id} />
}

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { entraEnApp } from '@/lib/cuentas/acceso'
import { EditorDeInforme } from '@/components/cuentas/EditorDeInforme'
import { createServiceClient } from '@/lib/supabase/service'

/** /dashboard/cuentas/informe/<id> — revisar el borrador de un informe al cliente, editar la lectura, añadir lo hecho fuera del ERP y enviarlo */
export const dynamic = 'force-dynamic'

export default async function PaginaEditorDeInforme({ params }: { params: { id: string } }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const perfil = await getUserProfile()
  if (!perfil) redirect('/auth/login')
  if (!(await entraEnApp(supabase, user.id, perfil.role, perfil.puesto, 'cuentas'))) redirect('/dashboard')
  // Los informes nuevos (version 2, desde el 4 dic 2026) se editan en Informes Clientes
  const { data } = await createServiceClient().from('cuentas_informes').select('version').eq('id', params.id).maybeSingle()
  if ((data as { version?: number } | null)?.version === 2) redirect(`/dashboard/informes-clientes/${params.id}`)
  return <EditorDeInforme id={params.id} />
}

import { redirect } from 'next/navigation'
import { PanelTracker } from '@/components/tracker/escritorio/PanelTracker'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { createClient } from '@/lib/supabase/server'

/**
 * TRACKER (17 dic 2026, Raúl: «un Hubstaff nuestro»).
 *
 * Lo que manda la app de Windows de cada empleado (escritorio/tracker-windows): quién está trabajando ahora, sus horas,
 * su actividad de teclado y ratón, sus programas y webs, sus ratos inactivos y una captura de pantalla cada ~10 minutos.
 *
 * ESTA PÁGINA SOLO DECIDE QUIÉN LA ABRE (un administrador o quien tenga la casilla «tracker»). Quien manda de verdad es
 * requireAppAccess('tracker') en /api/tracker/panel/*: las tablas y el almacén de capturas están cerrados al navegador
 * (migración 402). El tracker antiguo (extensión + CSV) sigue en /dashboard/tracker/antiguo.
 */
export const dynamic = 'force-dynamic'

export default async function TrackerPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')

  const profile = await getUserProfile()
  if (!profile) redirect('/auth/login')

  if (profile.role !== 'admin') {
    const { data: permiso } = await supabase.from('user_app_permissions').select('can_access').eq('user_id', user.id).eq('app_id', 'tracker').maybeSingle()
    if (!permiso?.can_access) redirect('/dashboard')
  }

  return <PanelTracker esAdmin={profile.role === 'admin'} />
}

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { BarraContabilidad } from '@/components/contabilidad/BarraContabilidad'
import { PantallaResidencia } from '@/components/contabilidad/PantallaResidencia'

/**
 * CONTABILIDAD · CONTADOR RESIDENCIA. Dónde pasa cada día quien mira (España, Dubái, viaje u otro país) para contar los 183 y planificar.
 * Solo en la barra de Contabilidad, no en el menú de la izquierda (Raúl, 28 dic 2026). Administradores y socios; cada uno ve lo suyo.
 */
export default async function ResidenciaPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const profile = await getUserProfile()
  if (!profile) redirect('/auth/login')
  if (profile.role !== 'admin' && profile.role !== 'partner') redirect('/dashboard')

  return (
    <div className="flex min-w-0 flex-col">
      <BarraContabilidad rol={profile.role} />
      <PantallaResidencia />
    </div>
  )
}

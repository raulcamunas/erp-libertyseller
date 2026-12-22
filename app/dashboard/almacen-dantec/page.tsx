import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { leerAlmacenDantec } from '@/lib/almacen-dantec/servidor'
import { AlmacenDantec } from '@/components/almacen-dantec/AlmacenDantec'

/**
 * /dashboard/almacen-dantec — ALMACÉN DANTEC (Herramientas Agencia, 22 dic 2026): el stock real de Abril Store en el almacén de Dantec, leído de
 * BYA Platform cada vez que se abre (lib/almacen-dantec). Solo administradores mientras se prueba.
 */
export const dynamic = 'force-dynamic'

export default async function PaginaAlmacenDantec() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const perfil = await getUserProfile()
  if (!perfil || perfil.role !== 'admin') redirect('/dashboard')
  const lectura = await leerAlmacenDantec(createServiceClient())
  return <AlmacenDantec lectura={lectura} />
}

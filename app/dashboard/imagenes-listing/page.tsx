import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { esCeo } from '@/lib/usuarios/ceo'
import { AppImagenesListing } from '@/components/imagenes-listing/AppImagenesListing'

/**
 * /dashboard/imagenes-listing — IMÁGENES DE LISTING (Herramientas Agencia). Los administradores entran siempre; el resto (y un CEO), con la casilla
 * 'imagenes-listing'. Un partner o un cliente, nunca. El filtro de verdad es requireAppAccess('imagenes-listing') en cada ruta de /api/imagenes-listing.
 * Sin migración: los proyectos viven en el bucket privado `imagenes-listing` (lib/imagenes-listing/servidor.ts).
 */
export const dynamic = 'force-dynamic'

export default async function ImagenesListingPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const perfil = await getUserProfile()
  if (!perfil) redirect('/auth/login')
  if (!(perfil.role === 'admin' && !esCeo(perfil.role, perfil.puesto))) {
    if (perfil.role !== 'admin' && perfil.role !== 'employee') redirect('/dashboard')
    const { data } = await supabase.from('user_app_permissions').select('can_access').eq('user_id', user.id).eq('app_id', 'imagenes-listing').maybeSingle()
    if (!(data as { can_access?: boolean } | null)?.can_access) redirect('/dashboard')
  }
  return (
    <Suspense>
      <AppImagenesListing />
    </Suspense>
  )
}

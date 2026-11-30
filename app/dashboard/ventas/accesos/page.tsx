import { redirect } from 'next/navigation'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { AccesosDeClientes } from '@/components/ventas/AccesosDeClientes'

/** Sellerboard → Accesos de clientes: el enlace y la clave de cada cliente para ver su tablero de ventas (migración 366). Solo administradores */
export const dynamic = 'force-dynamic'

export default async function AccesosDeClientesPage() {
  const perfil = await getUserProfile()
  if (!perfil) redirect('/auth/login')
  if (perfil.role !== 'admin') redirect('/dashboard')
  return <AccesosDeClientes />
}

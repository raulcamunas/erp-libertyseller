import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SalaDeJuegos } from '@/components/juegos/SalaDeJuegos'
import { jugadorDeLaSala } from '@/lib/juegos/jugadores'

export const dynamic = 'force-dynamic'

/** La sala de juegos: solo Raúl y Mario. A cualquier otro, a su Inicio */
export default async function JuegosPage() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/auth/login')
  if (jugadorDeLaSala(data.user.id) === null) redirect('/dashboard')
  return <SalaDeJuegos />
}

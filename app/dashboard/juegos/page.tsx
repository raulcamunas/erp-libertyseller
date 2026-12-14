import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { SalaDeJuegos } from '@/components/juegos/SalaDeJuegos'
import { personaDelUsuario } from '@/lib/juegos/quien-juega'

export const dynamic = 'force-dynamic'

/** La sala de juegos: Raúl, Mario y las personas que ellos dan de alta (migración 393). A cualquier otro, a su Inicio */
export default async function JuegosPage() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/auth/login')
  if ((await personaDelUsuario(data.user.id)) === null) redirect('/dashboard')
  return <SalaDeJuegos />
}

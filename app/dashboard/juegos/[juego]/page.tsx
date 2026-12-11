import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { MesaDeAjedrez } from '@/components/juegos/MesaDeAjedrez'
import { MesaDeBrisca } from '@/components/juegos/MesaDeBrisca'
import { MesaDeDamas } from '@/components/juegos/MesaDeDamas'
import { MesaDeDomino } from '@/components/juegos/MesaDeDomino'
import { MesaDePoker } from '@/components/juegos/MesaDePoker'
import { MesaDePumba } from '@/components/juegos/MesaDePumba'
import { esJuego } from '@/lib/juegos/catalogo'
import { jugadorDeLaSala } from '@/lib/juegos/jugadores'

export const dynamic = 'force-dynamic'

const MESAS = { brisca: MesaDeBrisca, pumba: MesaDePumba, poker: MesaDePoker, domino: MesaDeDomino, damas: MesaDeDamas, ajedrez: MesaDeAjedrez }

/** Una mesa de la sala de juegos: solo Raúl y Mario */
export default async function MesaPage({ params }: { params: { juego: string } }) {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/auth/login')
  if (jugadorDeLaSala(data.user.id) === null) redirect('/dashboard')
  if (!esJuego(params.juego)) notFound()
  const Mesa = MESAS[params.juego]
  return <Mesa />
}

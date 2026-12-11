import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { MesaDeAjedrez } from '@/components/juegos/MesaDeAjedrez'
import { MesaDeBrisca } from '@/components/juegos/MesaDeBrisca'
import { MesaDeDamas } from '@/components/juegos/MesaDeDamas'
import { MesaDeDomino } from '@/components/juegos/MesaDeDomino'
import { MesaDePoker } from '@/components/juegos/MesaDePoker'
import { MesaDePoo } from '@/components/juegos/MesaDePoo'
import { MesaDePumba } from '@/components/juegos/MesaDePumba'
import { ContraLaMaquina } from '@/components/juegos/aspecto'
import { esJuego } from '@/lib/juegos/catalogo'
import { jugadorDeLaSala } from '@/lib/juegos/jugadores'

export const dynamic = 'force-dynamic'

const MESAS = { brisca: MesaDeBrisca, pumba: MesaDePumba, poo: MesaDePoo, poker: MesaDePoker, domino: MesaDeDomino, damas: MesaDeDamas, ajedrez: MesaDeAjedrez }

/** Una mesa de la sala de juegos: solo Raúl y Mario. Con ?contra=maquina, la de cada uno contra la máquina */
export default async function MesaPage({ params, searchParams }: { params: { juego: string }; searchParams: { contra?: string } }) {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/auth/login')
  if (jugadorDeLaSala(data.user.id) === null) redirect('/dashboard')
  if (!esJuego(params.juego)) notFound()
  const Mesa = MESAS[params.juego]
  // ?contra=maquina: tu mesa contra la máquina (cada uno tiene la suya por juego)
  const maquina = searchParams.contra === 'maquina'
  return (
    <ContraLaMaquina key={maquina ? 'maquina' : 'otro'} si={maquina}>
      <Mesa />
    </ContraLaMaquina>
  )
}

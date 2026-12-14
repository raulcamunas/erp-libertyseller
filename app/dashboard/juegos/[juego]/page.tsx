import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { MesaDeAjedrez } from '@/components/juegos/MesaDeAjedrez'
import { MesaDeBrisca } from '@/components/juegos/MesaDeBrisca'
import { MesaDeDamas } from '@/components/juegos/MesaDeDamas'
import { MesaDeDomino } from '@/components/juegos/MesaDeDomino'
import { MesaDePoker } from '@/components/juegos/MesaDePoker'
import { MesaDePoo } from '@/components/juegos/MesaDePoo'
import { MesaDePumba } from '@/components/juegos/MesaDePumba'
import { CualMesa } from '@/components/juegos/aspecto'
import { esJuego } from '@/lib/juegos/catalogo'
import { esClaveMontada, juegoDeLaClave } from '@/lib/juegos/claves'
import { personaDelUsuario } from '@/lib/juegos/quien-juega'

export const dynamic = 'force-dynamic'

const MESAS = { brisca: MesaDeBrisca, pumba: MesaDePumba, poo: MesaDePoo, poker: MesaDePoker, domino: MesaDeDomino, damas: MesaDeDamas, ajedrez: MesaDeAjedrez }

/**
 * Una mesa de la sala de juegos. Cuál: ?mesa=<clave> (una montada desde la sala), ?contra=maquina (la de cada uno contra la máquina) o, sin nada, la
 * de siempre de Raúl contra Mario. Quién puede sentarse lo decide la API (403 a quien no está en ella)
 */
export default async function MesaPage({ params, searchParams }: { params: { juego: string }; searchParams: { contra?: string; mesa?: string } }) {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/auth/login')
  const persona = await personaDelUsuario(data.user.id)
  if (persona === null) redirect('/dashboard')
  if (!esJuego(params.juego)) notFound()
  const Mesa = MESAS[params.juego]
  const mesa = typeof searchParams.mesa === 'string' && esClaveMontada(searchParams.mesa) && juegoDeLaClave(searchParams.mesa) === params.juego ? searchParams.mesa : null
  // La de siempre es de Raúl y Mario: el resto, a la sala a montar una
  if (!mesa && searchParams.contra !== 'maquina' && persona !== 0 && persona !== 1) redirect('/dashboard/juegos')
  const cual = mesa ? { mesa } : searchParams.contra === 'maquina' ? { maquina: true } : {}
  return (
    <CualMesa key={mesa ?? (cual.maquina ? 'maquina' : 'siempre')} {...cual}>
      <Mesa />
    </CualMesa>
  )
}

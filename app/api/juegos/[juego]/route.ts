import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { esJuego } from '@/lib/juegos/catalogo'
import { jugadorDeLaSala } from '@/lib/juegos/jugadores'
import { actuar, esperarCambio, usarAlmacen } from '@/lib/juegos/mesa-servidor'
import { ALMACEN_SUPABASE } from '@/lib/juegos/almacen-servidor'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

usarAlmacen(ALMACEN_SUPABASE)

/**
 * UNA MESA DE LA SALA DE JUEGOS (brisca, pumba, poo, poker, domino, damas, ajedrez). Solo Raúl y Mario; a cualquier otro, 403.
 *   GET  ?v=<versión>  → el estado de la mesa; si ya tienes esa versión, espera a que cambie algo (hasta 20 s)
 *   POST {accion: 'nueva' | 'rendirse' | 'tablas' | 'rechazarTablas' | 'reaccion' | la jugada de cada juego}
 * Con ?maquina=1, la mesa de quien llama contra la máquina (la `nueva` lleva `dificultad`: facil, normal o dificil).
 */
const opciones = (request: NextRequest) => ({ maquina: request.nextUrl.searchParams.get('maquina') === '1' })
async function quienJuega() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  return jugadorDeLaSala(data.user?.id)
}
const prohibido = () => NextResponse.json({ error: 'Esta mesa es solo para Raúl y Mario.' }, { status: 403 })

export async function GET(request: NextRequest, { params }: { params: { juego: string } }) {
  const yo = await quienJuega()
  if (yo === null) return prohibido()
  if (!esJuego(params.juego)) return NextResponse.json({ error: 'Ese juego no existe.' }, { status: 404 })
  const v = Number(request.nextUrl.searchParams.get('v'))
  return NextResponse.json(await esperarCambio(params.juego, yo, Number.isFinite(v) ? v : -1, 20_000, opciones(request)), { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest, { params }: { params: { juego: string } }) {
  const yo = await quienJuega()
  if (yo === null) return prohibido()
  if (!esJuego(params.juego)) return NextResponse.json({ error: 'Ese juego no existe.' }, { status: 404 })
  const cuerpo = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!cuerpo || typeof cuerpo !== 'object' || typeof cuerpo.accion !== 'string') return NextResponse.json({ error: 'Jugada no válida.' }, { status: 400 })
  const r = await actuar(params.juego, yo, cuerpo, opciones(request))
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 })
  return NextResponse.json(r.estado)
}

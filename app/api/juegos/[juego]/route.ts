import { NextResponse, type NextRequest } from 'next/server'
import { esJuego } from '@/lib/juegos/catalogo'
import { quienJuega } from '@/lib/juegos/quien-juega'
import { actuar, esperarCambio, usarAlmacen } from '@/lib/juegos/mesa-servidor'
import { ALMACEN_SUPABASE } from '@/lib/juegos/almacen-servidor'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

usarAlmacen(ALMACEN_SUPABASE)

/**
 * UNA MESA DE LA SALA DE JUEGOS (brisca, pumba, poo, poker, domino, damas, ajedrez). Solo quien está sentado en ella; a cualquier otro, 403.
 *   GET  ?v=<versión>  → el estado de la mesa; si ya tienes esa versión, espera a que cambie algo (hasta 20 s)
 *   POST {accion: 'nueva' | 'rendirse' | 'tablas' | 'rechazarTablas' | 'reaccion' | 'sala' | la jugada de cada juego}
 *        'sala' (las montadas): {que: 'invitar', personas} | {que: 'abierta', si} | {que: 'plazas', n} | {que: 'maquina', dificultad | quitar: sitio}
 *        | {que: 'levantarse'} | {que: 'espera'} (volver a la espera tras una partida)
 * A quien no está sentado en una sala que puede ver (abierta o invitado), el 403 lleva `unirse` con lo que hace falta para pedir sitio.
 * Qué mesa: ?mesa=<clave> (una montada desde la sala), ?maquina=1 (la de quien llama contra la máquina; la `nueva` lleva `dificultad`), o sin nada,
 * la de siempre de Raúl contra Mario.
 */
const opciones = (request: NextRequest) => ({ maquina: request.nextUrl.searchParams.get('maquina') === '1', mesa: request.nextUrl.searchParams.get('mesa') })
const prohibido = () => NextResponse.json({ error: 'Esta mesa es solo para quien está sentado en ella.' }, { status: 403 })

export async function GET(request: NextRequest, { params }: { params: { juego: string } }) {
  const yo = await quienJuega()
  if (yo === null) return prohibido()
  if (!esJuego(params.juego)) return NextResponse.json({ error: 'Ese juego no existe.' }, { status: 404 })
  const v = Number(request.nextUrl.searchParams.get('v'))
  const r = await esperarCambio(params.juego, yo, Number.isFinite(v) ? v : -1, 20_000, opciones(request))
  if (!r.ok) return NextResponse.json({ error: r.error, unirse: r.unirse ?? null }, { status: r.codigo ?? 409 })
  return NextResponse.json(r.estado, { headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: NextRequest, { params }: { params: { juego: string } }) {
  const yo = await quienJuega()
  if (yo === null) return prohibido()
  if (!esJuego(params.juego)) return NextResponse.json({ error: 'Ese juego no existe.' }, { status: 404 })
  const cuerpo = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (!cuerpo || typeof cuerpo !== 'object' || typeof cuerpo.accion !== 'string') return NextResponse.json({ error: 'Jugada no válida.' }, { status: 400 })
  const r = await actuar(params.juego, yo, cuerpo, opciones(request))
  if (!r.ok) return NextResponse.json({ error: r.error, unirse: r.unirse ?? null }, { status: r.codigo ?? 409 })
  return NextResponse.json(r.estado)
}

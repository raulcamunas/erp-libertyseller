import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { jugadorDeLaSala } from '@/lib/juegos/jugadores'
import { equipar, estadoDeLaSala, pedirRescate, usarAlmacen } from '@/lib/juegos/mesa-servidor'
import { ALMACEN_SUPABASE } from '@/lib/juegos/almacen-servidor'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

usarAlmacen(ALMACEN_SUPABASE)

async function quienJuega() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  return jugadorDeLaSala(data.user?.id)
}
const prohibido = () => NextResponse.json({ error: 'La sala de juegos es solo para Raúl y Mario.' }, { status: 403 })

/** LA SALA DE JUEGOS: clasificación, nivel y experiencia, logros, colección, banca, últimas partidas y cómo está cada mesa. Solo Raúl y Mario */
export async function GET() {
  const yo = await quienJuega()
  if (yo === null) return prohibido()
  return NextResponse.json(await estadoDeLaSala(yo), { headers: { 'Cache-Control': 'no-store' } })
}

/**
 * POST {accion: 'rescate'}: fichas para la banca de quien se ha quedado casi sin nada (una vez al día)
 * POST {accion: 'equipar', categoria, id}: ponerse algo de la colección (solo lo desbloqueado)
 */
export async function POST(request: Request) {
  const yo = await quienJuega()
  if (yo === null) return prohibido()
  const cuerpo = (await request.json().catch(() => null)) as { accion?: unknown; categoria?: unknown; id?: unknown } | null
  if (cuerpo?.accion !== 'rescate' && cuerpo?.accion !== 'equipar') return NextResponse.json({ error: 'Acción no válida.' }, { status: 400 })
  const r = cuerpo.accion === 'equipar' ? await equipar(yo, cuerpo.categoria, cuerpo.id) : await pedirRescate(yo)
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 })
  return NextResponse.json(r.sala)
}

import { NextResponse } from 'next/server'
import { quienJuega } from '@/lib/juegos/quien-juega'
import { crearMesa, equipar, estadoDeLaSala, pedirRescate, quitarMesa, unirseAMesa, usarAlmacen } from '@/lib/juegos/mesa-servidor'
import { ALMACEN_SUPABASE } from '@/lib/juegos/almacen-servidor'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

usarAlmacen(ALMACEN_SUPABASE)

const prohibido = () => NextResponse.json({ error: 'La sala de juegos es solo para quien está dado de alta en ella.' }, { status: 403 })

/** LA SALA DE JUEGOS: clasificación, nivel y experiencia, logros, colección, banca, últimas partidas y mis mesas. Solo las personas de la sala */
export async function GET() {
  const yo = await quienJuega()
  if (yo === null) return prohibido()
  return NextResponse.json(await estadoDeLaSala(yo), { headers: { 'Cache-Control': 'no-store' } })
}

/**
 * POST {accion: 'rescate'}: fichas para la banca de quien se ha quedado casi sin nada (una vez al día)
 * POST {accion: 'equipar', categoria, id}: ponerse algo de la colección (solo lo desbloqueado)
 * POST {accion: 'crearMesa', juego, sitios: [{persona: n} | {maquina: 'facil'|'normal'|'dificil'}], plazas?, abierta?, invitar?: [n]}: montar una mesa
 *      (quien la monta, sentado). `plazas` > sitios: sitio libre para que se una más gente (cualquiera si es `abierta`; si no, los invitados)
 * POST {accion: 'unirse', clave}: sentarse en una sala abierta (o a la que te han invitado) con sitio y sin partida en curso
 * POST {accion: 'quitarMesa', clave}: quitar una mesa montada sin partida a medias
 */
export async function POST(request: Request) {
  const yo = await quienJuega()
  if (yo === null) return prohibido()
  const cuerpo = (await request.json().catch(() => null)) as {
    accion?: unknown
    categoria?: unknown
    id?: unknown
    juego?: unknown
    sitios?: unknown
    clave?: unknown
    plazas?: unknown
    abierta?: unknown
    invitar?: unknown
  } | null
  const accion = cuerpo?.accion
  if (accion === 'unirse') {
    const u = await unirseAMesa(yo, cuerpo?.clave)
    if (!u.ok) return NextResponse.json({ error: u.error }, { status: 409 })
    return NextResponse.json({ mesa: u.clave })
  }
  const r =
    accion === 'equipar'
      ? await equipar(yo, cuerpo?.categoria, cuerpo?.id)
      : accion === 'rescate'
        ? await pedirRescate(yo)
        : accion === 'crearMesa'
          ? await crearMesa(yo, cuerpo?.juego, cuerpo?.sitios, { plazas: cuerpo?.plazas, abierta: cuerpo?.abierta, invitar: cuerpo?.invitar })
          : accion === 'quitarMesa'
            ? await quitarMesa(yo, cuerpo?.clave)
            : null
  if (!r) return NextResponse.json({ error: 'Acción no válida.' }, { status: 400 })
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 409 })
  return NextResponse.json('clave' in r ? { ...r.sala, mesaNueva: r.clave } : r.sala)
}

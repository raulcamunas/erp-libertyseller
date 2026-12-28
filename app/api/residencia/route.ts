import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { createServiceClient } from '@/lib/supabase/service'
import { esFecha, esPais, type Pais } from '@/lib/residencia/calculo'

/**
 * CONTADOR DE RESIDENCIA (lib/residencia/calculo.ts). Cada persona lee y escribe SOLO sus días: el user_id sale de la sesión, nunca del cuerpo.
 * Los mismos que entran en Contabilidad: administradores y socios.
 *
 *   GET ?desde=YYYY-MM-DD&hasta=YYYY-MM-DD   → { dias: { fecha, pais }[] }
 *   PUT { dias: { fecha, pais | null }[] }   → guarda (null = borra ese día)
 */

export const dynamic = 'force-dynamic'

const MAX_DIAS = 800

async function quien(): Promise<{ ok: true; id: string } | { ok: false; respuesta: NextResponse }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false, respuesta: NextResponse.json({ error: 'No autorizado' }, { status: 401 }) }
  const profile = await getUserProfile()
  if (!profile || (profile.role !== 'admin' && profile.role !== 'partner')) {
    return { ok: false, respuesta: NextResponse.json({ error: 'Solo administradores y socios' }, { status: 403 }) }
  }
  return { ok: true, id: profile.id }
}

/** La tabla aún no existe: la migración 408 sin lanzar */
const faltaTabla = (e: { code?: string; message?: string } | null) => Boolean(e && (e.code === '42P01' || e.code === 'PGRST205' || /residencia_dias/.test(e.message ?? '')))

function error(e: { code?: string; message?: string }) {
  if (faltaTabla(e)) return NextResponse.json({ error: 'Falta lanzar la migración 408 (residencia_dias) en Supabase.' }, { status: 503 })
  return NextResponse.json({ error: e.message ?? 'Error de la base de datos' }, { status: 500 })
}

export async function GET(request: NextRequest) {
  const q = await quien()
  if (!q.ok) return q.respuesta
  const desde = request.nextUrl.searchParams.get('desde')
  const hasta = request.nextUrl.searchParams.get('hasta')
  if (!esFecha(desde) || !esFecha(hasta) || desde > hasta) return NextResponse.json({ error: 'Fechas no válidas' }, { status: 400 })

  const { data, error: e } = await createServiceClient()
    .from('residencia_dias')
    .select('fecha, pais')
    .eq('user_id', q.id)
    .gte('fecha', desde)
    .lte('fecha', hasta)
    .order('fecha')
    .range(0, 4999)
  if (e) return error(e)
  return NextResponse.json({ dias: data ?? [] })
}

export async function PUT(request: NextRequest) {
  const q = await quien()
  if (!q.ok) return q.respuesta
  const cuerpo = (await request.json().catch(() => null)) as { dias?: { fecha?: unknown; pais?: unknown }[] } | null
  const dias = cuerpo?.dias
  if (!Array.isArray(dias) || dias.length === 0 || dias.length > MAX_DIAS) return NextResponse.json({ error: `Entre 1 y ${MAX_DIAS} días` }, { status: 400 })

  const poner: { user_id: string; fecha: string; pais: Pais; actualizado_at: string }[] = []
  const quitar: string[] = []
  const ahora = new Date().toISOString()
  for (const d of dias) {
    if (!esFecha(d.fecha)) return NextResponse.json({ error: `Fecha no válida: ${String(d.fecha)}` }, { status: 400 })
    if (d.pais === null) quitar.push(d.fecha)
    else if (esPais(d.pais)) poner.push({ user_id: q.id, fecha: d.fecha, pais: d.pais, actualizado_at: ahora })
    else return NextResponse.json({ error: `País no válido: ${String(d.pais)}` }, { status: 400 })
  }

  const service = createServiceClient()
  if (poner.length) {
    const { error: e } = await service.from('residencia_dias').upsert(poner, { onConflict: 'user_id,fecha' })
    if (e) return error(e)
  }
  if (quitar.length) {
    const { error: e } = await service.from('residencia_dias').delete().eq('user_id', q.id).in('fecha', quitar)
    if (e) return error(e)
  }
  return NextResponse.json({ ok: true, guardados: poner.length, borrados: quitar.length })
}

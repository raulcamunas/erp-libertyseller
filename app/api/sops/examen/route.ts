import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { esDelEquipo } from '@/lib/sops/acceso'
import { esAdminDeSops, leerBloqueos } from '@/lib/sops/bloqueos'
import { corregir, resultadoDe } from '@/lib/sops/examen'
import { examenDe } from '@/lib/sops/examenes'
import { guardarIntento } from '@/lib/sops/examenes-servidor'
import { manualPorId } from '@/lib/sops/manuales'
import { seccionesDe } from '@/lib/sops/texto'

/**
 * POST { manual, preguntas: string[], respuestas: { [pregunta]: idDeRespuesta }, segundos }
 * Corrige el examen de un manual, lo guarda y devuelve la nota (lib/sops/examen.ts). Lo hace todo el equipo que entra en SOP's.
 */
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicia sesión para seguir.' }, { status: 401 })
  const perfil = await getUserProfile()
  if (!perfil || !esDelEquipo(perfil.role)) return NextResponse.json({ error: 'Los exámenes son solo para el equipo.' }, { status: 403 })

  const body = (await req.json().catch(() => null)) as { manual?: unknown; preguntas?: unknown; respuestas?: unknown; segundos?: unknown } | null
  const manual = typeof body?.manual === 'string' ? manualPorId(body.manual) : undefined
  const examen = manual && examenDe(manual.id)
  if (!manual || !examen) return NextResponse.json({ error: 'Ese manual no tiene examen.' }, { status: 400 })
  if (!esAdminDeSops(perfil.role) && (await leerBloqueos()).bloqueos[manual.id]) return NextResponse.json({ error: 'Este manual está en revisión: su examen vuelve cuando acabemos.' }, { status: 423 })
  const preguntas = Array.isArray(body?.preguntas) && body.preguntas.every((p): p is string => typeof p === 'string') ? body.preguntas : null
  const respuestas = body?.respuestas && typeof body.respuestas === 'object' && !Array.isArray(body.respuestas) ? (body.respuestas as Record<string, unknown>) : null
  if (!preguntas || !respuestas) return NextResponse.json({ error: 'Faltan las respuestas.' }, { status: 400 })

  const c = corregir(examen, preguntas, respuestas)
  if ('error' in c) return NextResponse.json({ error: c.error }, { status: 400 })
  const segundos = typeof body?.segundos === 'number' && Number.isFinite(body.segundos) ? Math.max(0, Math.min(86_400, Math.round(body.segundos))) : null
  const g = await guardarIntento(user.id, manual.id, examen.version, c, segundos)
  if (!g.ok) return NextResponse.json({ error: g.error }, { status: g.estado })

  const secciones = new Map(seccionesDe(manual).map((s) => [s.id, `Sección ${s.n} · ${s.titulo}`]))
  return NextResponse.json({ resultado: resultadoDe(examen, c, (s) => secciones.get(s) ?? '') })
}

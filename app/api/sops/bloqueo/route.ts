import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { cambiarBloqueo, esAdminDeSops } from '@/lib/sops/bloqueos'
import { manualPorId } from '@/lib/sops/manuales'

/**
 * POST { manual, bloquear }   Bloquea o desbloquea un SOP mientras se revisa (lib/sops/bloqueos.ts). Solo administradores.
 */
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Inicia sesión para seguir.' }, { status: 401 })
  const perfil = await getUserProfile()
  if (!perfil || !esAdminDeSops(perfil.role)) return NextResponse.json({ error: 'Solo un administrador puede bloquear un SOP.' }, { status: 403 })
  const body = (await req.json().catch(() => null)) as { manual?: unknown; bloquear?: unknown } | null
  const manual = typeof body?.manual === 'string' ? body.manual : ''
  if (!manualPorId(manual)) return NextResponse.json({ error: 'Ese manual no existe.' }, { status: 400 })
  if (typeof body?.bloquear !== 'boolean') return NextResponse.json({ error: 'Falta decir si se bloquea o se desbloquea.' }, { status: 400 })
  const r = await cambiarBloqueo(manual, body.bloquear, user.id)
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.estado })
  return NextResponse.json({ ok: true })
}

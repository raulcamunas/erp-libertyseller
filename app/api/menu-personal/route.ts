import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { guardarMenuPersonal, leerMenuPersonal } from '@/lib/layout/menu-personal-servidor'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * EL MENÚ DE QUIEN ESTÁ CONECTADO (lib/layout/menu-personal.ts). Cada persona solo lee y guarda el suyo: el usuario sale de la sesión, nunca de la petición.
 *   GET  → { menu: MenuPersonal | null }
 *   PUT  { menu: MenuPersonal | null } → { menu } (null = volver al menú de siempre)
 */
async function usuario(): Promise<string | null> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user?.id ?? null
}

export async function GET() {
  const id = await usuario()
  if (!id) return NextResponse.json({ error: 'No has iniciado sesión.' }, { status: 401 })
  return NextResponse.json({ menu: await leerMenuPersonal(id) }, { headers: { 'Cache-Control': 'no-store' } })
}

export async function PUT(request: NextRequest) {
  const id = await usuario()
  if (!id) return NextResponse.json({ error: 'No has iniciado sesión.' }, { status: 401 })
  let cuerpo: { menu?: unknown }
  try {
    cuerpo = (await request.json()) as { menu?: unknown }
  } catch {
    return NextResponse.json({ error: 'Petición sin cuerpo.' }, { status: 400 })
  }
  try {
    return NextResponse.json({ menu: await guardarMenuPersonal(id, cuerpo.menu ?? null) })
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : 'No se ha podido guardar.'
    return NextResponse.json({ error: mensaje }, { status: /migración/.test(mensaje) ? 409 : 400 })
  }
}

import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { ErrorDelPortal, ponerLogoDelPortal, quitarLogoDelPortal } from '@/lib/portal/servidor'

/**
 * EL LOGO DE UN CLIENTE EN SU PORTAL (migración 387). SOLO ADMINISTRADORES.
 *   POST (multipart: id, logo)  → { url }   PNG, JPG, WebP o SVG (se guarda como PNG) de hasta 2 MB; sustituye al que tuviera
 *   DELETE ?id=<userId>         → { ok }
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const sinCache = { 'Cache-Control': 'no-store' }
const no = (status: number, error: string) => NextResponse.json({ error }, { status, headers: sinCache })

async function exigirAdmin(): Promise<NextResponse | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return no(401, 'No autorizado')
  const perfil = await getUserProfile()
  if (perfil?.role !== 'admin') return no(403, 'Solo los administradores cambian el logo de un cliente.')
  return null
}

function fallo(e: unknown, que: string) {
  if (e instanceof ErrorDelPortal) return no(e.estado, e.message)
  console.error(`[portal-clientes/logo] ${que}`, e)
  return no(500, e instanceof Error ? e.message : 'No se ha podido guardar el logo.')
}

export async function POST(request: NextRequest) {
  const parada = await exigirAdmin()
  if (parada) return parada
  try {
    const form = await request.formData()
    const id = String(form.get('id') ?? '')
    const logo = form.get('logo')
    if (!(logo instanceof File)) return no(400, 'Falta la imagen del logo.')
    const url = await ponerLogoDelPortal(id, new Uint8Array(await logo.arrayBuffer()))
    return NextResponse.json({ url }, { headers: sinCache })
  } catch (e) {
    return fallo(e, 'POST')
  }
}

export async function DELETE(request: NextRequest) {
  const parada = await exigirAdmin()
  if (parada) return parada
  try {
    await quitarLogoDelPortal(request.nextUrl.searchParams.get('id') ?? '')
    return NextResponse.json({ ok: true }, { headers: sinCache })
  } catch (e) {
    return fallo(e, 'DELETE')
  }
}

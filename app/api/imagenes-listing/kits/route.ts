import { NextResponse, type NextRequest } from 'next/server'
import { fail, requireAppAccess } from '@/lib/auth/api'
import { borrarKit, listarKits, quitarAmbiente } from '@/lib/imagenes-listing/servidor'

/**
 * IMÁGENES DE LISTING · LOS KITS DE MARCA (uno por cliente o marca: diseño, logo y ambiente que se repiten en todos sus productos).
 * Se crean y se actualizan desde un producto (POST /api/imagenes-listing/[id] { accion: 'guardar-kit' }). Con la casilla 'imagenes-listing'.
 *   GET                         → los kits
 *   DELETE ?kit=<id>            → borra un kit (los productos que lo usaban conservan su diseño)
 *   DELETE ?kit=<id>&ambiente=1 → le quita el ambiente
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  try {
    return NextResponse.json({ kits: await listarKits() })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

export async function DELETE(request: NextRequest) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  const kid = request.nextUrl.searchParams.get('kit') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(kid)) return fail(400, 'Kit desconocido')
  try {
    if (request.nextUrl.searchParams.get('ambiente')) await quitarAmbiente(kid)
    else await borrarKit(kid)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

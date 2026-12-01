import { NextResponse, type NextRequest } from 'next/server'
import { fail, requireAppAccess } from '@/lib/auth/api'
import { guardarLogo, leerProyecto, quitarLogo } from '@/lib/imagenes-listing/servidor'

/**
 * IMÁGENES DE LISTING · EL LOGO DE UN PROYECTO. Con la casilla 'imagenes-listing'.
 * El navegador lo manda ya preparado (sin fondo y vectorizado: components/imagenes-listing/procesado.ts + lib/imagenes-listing/vector.ts).
 *   POST multipart { png, datos: JSON { ancho, alto, vector: { d, ancho, alto } | null } }   → el logo guardado
 *   DELETE                                                                                  → lo quita
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  try {
    if (!(await leerProyecto(params.id))) return fail(404, 'Ese proyecto no existe')
    const f = await request.formData()
    const png = f.get('png')
    const datos = JSON.parse(String(f.get('datos') ?? '{}')) as { ancho?: number; alto?: number; vector?: { d?: unknown; ancho?: number; alto?: number } | null }
    if (!(png instanceof Blob) || png.type !== 'image/png') return fail(400, 'Falta el logo')
    if (png.size > 8 * 1024 * 1024) return fail(400, 'El logo pesa demasiado')
    const v = datos.vector
    const vector = v && typeof v.d === 'string' && v.d.length <= 600_000 && /^[MLQZ0-9 .-]*$/.test(v.d) && Number(v.ancho) > 0 && Number(v.alto) > 0
      ? { d: v.d, ancho: Number(v.ancho), alto: Number(v.alto) } : null
    const logo = await guardarLogo(params.id, Buffer.from(await png.arrayBuffer()), { ancho: Number(datos.ancho) || 0, alto: Number(datos.alto) || 0, vector })
    return NextResponse.json({ logo })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

export async function DELETE(_: NextRequest, { params }: { params: { id: string } }) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  try {
    await quitarLogo(params.id)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

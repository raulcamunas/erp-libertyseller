import { NextResponse, type NextRequest } from 'next/server'
import { fail, requireAppAccess } from '@/lib/auth/api'
import { crearProyecto, listarProyectos } from '@/lib/imagenes-listing/servidor'

/**
 * IMÁGENES DE LISTING · LOS PROYECTOS (uno por producto). Con la casilla 'imagenes-listing'; un administrador entra siempre.
 *
 *   GET                                   → la lista de proyectos (con portada, estado del plan y lo gastado en IA)
 *   POST { nombre, marca, notas, kitId? } → crea un proyecto vacío (con el kit de marca de su cliente, si se elige); las fotos se suben después
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  try {
    return NextResponse.json({ proyectos: await listarProyectos() })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

export async function POST(request: NextRequest) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  const b = (await request.json().catch(() => ({}))) as { nombre?: string; marca?: string; notas?: string; kitId?: string | null }
  if (!b.nombre?.trim()) return fail(400, 'Ponle un nombre al producto')
  try {
    const p = await crearProyecto({ nombre: b.nombre, marca: b.marca ?? '', notas: b.notas ?? '', creadoPor: s.userId, kitId: typeof b.kitId === 'string' && b.kitId ? b.kitId : null })
    return NextResponse.json({ proyecto: p })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

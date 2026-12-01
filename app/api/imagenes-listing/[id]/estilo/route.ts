import { NextResponse, type NextRequest } from 'next/server'
import { fail, requireAppAccess } from '@/lib/auth/api'
import { estiloDeImagen, leerProyecto } from '@/lib/imagenes-listing/servidor'

/**
 * IMÁGENES DE LISTING · COPIAR EL ESTILO DE UNA IMAGEN DE EJEMPLO (gpt-6-luna con visión, ≈ medio céntimo). Con la casilla 'imagenes-listing'.
 *   POST multipart { imagen }   → { cambios: Partial<Diseno>, explicacion } (la pantalla los aplica y se pueden deshacer)
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  try {
    if (!(await leerProyecto(params.id))) return fail(404, 'Ese proyecto no existe')
    const f = await request.formData()
    const img = f.get('imagen')
    if (!(img instanceof Blob) || !/^image\/(jpeg|png|webp)$/.test(img.type)) return fail(400, 'Sube una imagen JPG, PNG o WebP')
    if (img.size > 12 * 1024 * 1024) return fail(400, 'La imagen pesa demasiado')
    const r = await estiloDeImagen(params.id, Buffer.from(await img.arrayBuffer()))
    return NextResponse.json({ cambios: r.cambios, explicacion: r.explicacion })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

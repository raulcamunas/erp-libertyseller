import { NextResponse, type NextRequest } from 'next/server'
import { fail, requireAppAccess } from '@/lib/auth/api'
import { anadirFoto, leerProyecto, quitarFoto, recortarDeNuevo } from '@/lib/imagenes-listing/servidor'

/**
 * IMÁGENES DE LISTING · EL BANCO DE FOTOS DE UN PROYECTO. Con la casilla 'imagenes-listing'.
 *
 * El navegador ya manda cada foto reducida (lado largo ≤ 2400 px) y su recorte sin el fondo blanco (lo hace con un canvas al soltarla).
 *   POST multipart { original, recorte, datos: JSON { nombre, ancho, alto, anchoRecorte, altoRecorte, recortada } }   → la foto añadida
 *   PATCH ?foto=<id>                                                                                                   → le vuelve a quitar el fondo
 *                                                                                                                        (con el recorte de ahora)
 *   DELETE ?foto=<id>                                                                                                  → la quita del banco
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const MAX_FOTOS = 40
const MAX_BYTES = 15 * 1024 * 1024

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  try {
    const p = await leerProyecto(params.id)
    if (!p) return fail(404, 'Ese proyecto no existe')
    if (p.fotos.length >= MAX_FOTOS) return fail(400, `Como mucho ${MAX_FOTOS} fotos por producto`)
    const f = await request.formData()
    const original = f.get('original')
    const recorte = f.get('recorte')
    const datos = JSON.parse(String(f.get('datos') ?? '{}')) as { nombre?: string; ancho?: number; alto?: number; anchoRecorte?: number; altoRecorte?: number; recortada?: boolean; cajaRecorte?: unknown }
    if (!(original instanceof Blob) || !(recorte instanceof Blob)) return fail(400, 'Falta la foto')
    if (original.size > MAX_BYTES || recorte.size > MAX_BYTES) return fail(400, 'La foto es demasiado grande')
    if (!/^image\/(jpeg|png|webp)$/.test(original.type) || !/^image\/(png|webp)$/.test(recorte.type)) return fail(400, 'Formato de imagen no admitido')
    const foto = await anadirFoto(params.id, Buffer.from(await original.arrayBuffer()), Buffer.from(await recorte.arrayBuffer()), recorte.type, {
      nombre: String(datos.nombre ?? 'foto'), ancho: Number(datos.ancho) || 0, alto: Number(datos.alto) || 0,
      anchoRecorte: Number(datos.anchoRecorte) || 0, altoRecorte: Number(datos.altoRecorte) || 0, recortada: !!datos.recortada,
      cajaRecorte: Array.isArray(datos.cajaRecorte) && datos.cajaRecorte.length === 4 && datos.cajaRecorte.every((n) => typeof n === 'number' && n >= 0 && n <= 1)
        ? (datos.cajaRecorte as [number, number, number, number]) : [0, 0, 1, 1],
    })
    return NextResponse.json({ foto })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  const fid = request.nextUrl.searchParams.get('foto') ?? ''
  if (!/^f[0-9a-z]{3,16}$/.test(fid)) return fail(400, 'Foto desconocida')
  try {
    await quitarFoto(params.id, fid)
    return NextResponse.json({ ok: true })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const s = await requireAppAccess('imagenes-listing')
  if (s instanceof NextResponse) return s
  const fid = request.nextUrl.searchParams.get('foto') ?? ''
  if (!/^f[0-9a-z]{3,16}$/.test(fid)) return fail(400, 'Foto desconocida')
  try {
    const foto = await recortarDeNuevo(params.id, fid)
    if (!foto) return fail(404, 'Esa foto no está en el producto')
    return NextResponse.json({ foto })
  } catch (e) {
    return fail(500, (e as Error).message)
  }
}

import { readFile } from 'fs/promises'
import path from 'path'
import { NextResponse } from 'next/server'
import { requireSession } from '@/lib/auth/api'
import { esDelEquipo } from '@/lib/sops/acceso'
import CAPTURAS from '@/recursos/sops/capturas/capturas.json'

/**
 * GET /api/sops/captura/ppc-inicio — una captura de los manuales. No están en public/ porque ahí las vería cualquiera sin sesión (el middleware deja pasar las imágenes): son
 * pantallas nuestras por dentro. Solo el equipo. Los ficheros van en la imagen de Docker (`COPY . .`): no mover `recursos/` ni añadirlo al .dockerignore.
 */
export const dynamic = 'force-dynamic'

export async function GET(_: Request, { params }: { params: { id: string } }) {
  const sesion = await requireSession()
  if (sesion instanceof NextResponse) return sesion
  if (!esDelEquipo(sesion.role)) return NextResponse.json({ error: 'Sin acceso' }, { status: 403 })
  // Solo las que están en la lista: el id nunca llega a la ruta del fichero sin comprobar
  if (!Object.prototype.hasOwnProperty.call(CAPTURAS, params.id)) return NextResponse.json({ error: 'No existe' }, { status: 404 })
  try {
    const imagen = await readFile(path.join(process.cwd(), 'recursos', 'sops', 'capturas', `${params.id}.webp`))
    return new NextResponse(new Uint8Array(imagen), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=86400, stale-while-revalidate=604800' } })
  } catch (e) {
    console.error('[sops] no se ha podido leer la captura', params.id, e)
    return NextResponse.json({ error: 'No existe' }, { status: 404 })
  }
}

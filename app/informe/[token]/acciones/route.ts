import { notFound } from 'next/navigation'
import { informePublicadoPorToken } from '@/lib/informes-cliente/servidor'
import { respuestaExcelDeAcciones, respuestaJsonDeAcciones } from '@/lib/informes-cliente/acciones-excel-servidor'

/**
 * EL EXCEL DE LAS ACCIONES DESDE EL ENLACE DEL CLIENTE (/informe/<token>/acciones). Como la página: la credencial es el token y solo vale para un
 * informe PUBLICADO; abre las acciones de ese periodo y nada más. Con `?formato=json`, las mismas en JSON para verlas una a una en el informe web.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: Request, { params }: { params: { token: string } }) {
  const inf = await informePublicadoPorToken(params.token).catch(() => null)
  if (!inf || inf.version !== 2) notFound()
  return new URL(request.url).searchParams.get('formato') === 'json' ? respuestaJsonDeAcciones(inf) : respuestaExcelDeAcciones(inf)
}

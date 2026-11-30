import { NextResponse, type NextRequest } from 'next/server'
import { AdsError } from '@/lib/ads/oauth'
import { altaDelToken, enlaceDePublicidad, enlaceDeTienda, estadoDelAlta, omitirPublicidad } from '@/lib/amazon/altas-servidor'

/**
 * EL ALTA DEL CLIENTE (/alta/<token>): PÚBLICA. El token de la dirección es la credencial y solo abre el alta de ESE cliente (lib/amazon/altas-servidor.ts).
 *   GET  → cómo va (tienda y publicidad), para que la página pase sola al paso siguiente.
 *   POST → { accion: 'tienda' | 'publicidad' } da el enlace de Amazon de ese paso; { accion: 'omitir', omitir } apunta «no hago publicidad».
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const NO_EXISTE = 'Este enlace no existe o ha caducado. Pídenos uno nuevo y lo terminamos en un minuto.'

export async function GET(_request: NextRequest, { params }: { params: { token: string } }) {
  try {
    const alta = await altaDelToken(params.token)
    if (!alta) return NextResponse.json({ error: NO_EXISTE }, { status: 404 })
    return NextResponse.json(await estadoDelAlta(alta, true), { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error('[alta] estado', error)
    return NextResponse.json({ error: 'No se ha podido leer el estado. Vuelve a intentarlo en unos segundos.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest, { params }: { params: { token: string } }) {
  try {
    const alta = await altaDelToken(params.token)
    if (!alta) return NextResponse.json({ error: NO_EXISTE }, { status: 404 })
    const body = (await request.json().catch(() => ({}))) as { accion?: unknown; omitir?: unknown }
    if (body.accion === 'tienda') return NextResponse.json({ url: await enlaceDeTienda(alta) })
    if (body.accion === 'publicidad') return NextResponse.json({ url: await enlaceDePublicidad(alta) })
    if (body.accion === 'omitir') {
      await omitirPublicidad(alta, body.omitir !== false)
      return NextResponse.json(await estadoDelAlta({ ...alta, publicidad_omitida: body.omitir !== false }, true))
    }
    return NextResponse.json({ error: 'Acción desconocida.' }, { status: 400 })
  } catch (error) {
    if (error instanceof AdsError) return NextResponse.json({ error: error.message }, { status: 400 })
    console.error('[alta] acción', error)
    return NextResponse.json({ error: 'No se ha podido abrir Amazon. Vuelve a intentarlo en unos segundos.' }, { status: 500 })
  }
}

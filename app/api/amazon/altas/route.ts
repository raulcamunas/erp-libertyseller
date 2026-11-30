import { NextResponse, type NextRequest } from 'next/server'
import { fail, requireAmazonAdmin } from '@/lib/amazon/api'
import { ErrorDeAlta, altaParaCliente, listarAltas } from '@/lib/amazon/altas-servidor'

/**
 * LAS ALTAS POR ENLACE, DESDE EL ERP (Amazon API → Cuentas). Solo administradores, como el resto de conexiones de Amazon.
 *   GET  → las altas vivas (la última de cada cliente y región).
 *   POST → { clientId, region, nueva? } la del cliente (la que ya hay o una nueva).
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  try {
    const session = await requireAmazonAdmin()
    if (session instanceof NextResponse) return session
    return NextResponse.json(await listarAltas())
  } catch (error) {
    console.error('[amazon/altas] listar', error)
    return fail(500, 'No se han podido leer las altas.')
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireAmazonAdmin()
    if (session instanceof NextResponse) return session
    const body = (await request.json().catch(() => ({}))) as { clientId?: unknown; region?: unknown; nueva?: unknown }
    return NextResponse.json({ alta: await altaParaCliente({ ...body, userId: session.userId }) })
  } catch (error) {
    if (error instanceof ErrorDeAlta) return fail(error.status, error.message)
    console.error('[amazon/altas] crear', error)
    return fail(500, 'No se ha podido preparar el enlace de alta.')
  }
}

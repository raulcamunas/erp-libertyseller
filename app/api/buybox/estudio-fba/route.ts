import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { estudioFbaDeCliente } from '@/lib/buybox/estudio-servidor'

/**
 * BUY BOX · el estudio «Mándalo a FBA» de un cliente: qué productos que hoy van por FBM convendría mandar a FBA, por qué y cuánto ganarías.
 *   GET ?cliente=<amazon_client_id>[&forzar=1]   (se guarda 5 minutos; «forzar» lo rehace)
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const sesion = await requireAppDeCuentas('buybox')
  if (sesion instanceof NextResponse) return sesion
  const cliente = request.nextUrl.searchParams.get('cliente')
  if (!cliente) return fail(400, 'Falta el cliente')
  try {
    return NextResponse.json(await estudioFbaDeCliente(cliente, request.nextUrl.searchParams.get('forzar') === '1'))
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'No se ha podido hacer el estudio')
  }
}

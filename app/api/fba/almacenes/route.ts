import { NextResponse, type NextRequest } from 'next/server'
import { UUID, errorResponse, fail } from '@/lib/amazon/api'
import { esAgencia, requireFbaAccess } from '@/lib/fba/acceso'
import { almacenesDeCliente } from '@/lib/fba/almacenes/servidor'
import { ZONAS, type ZonaAlmacenes } from '@/lib/fba/almacenes/mapas'

/**
 * LOS ALMACENES DE AMAZON DE UN CLIENTE (pestaña «Almacenes» de Remesas FBA, 22 dic 2026): Europa, EE. UU. o México.
 *
 * GET ?cliente=<id>[&zona=eeuu|mexico][&actualizar=1]. Sin zona, la primera de la cuenta (Europa, o EE. UU. en Norteamérica). Contesta enseguida: «leyendo» mientras Amazon prepara los informes (la pantalla vuelve a preguntar)
 * o «listo» con la foto (ver lib/fba/almacenes/servidor.ts). Solo la agencia. Solo LEE.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  try {
    const clienteId = request.nextUrl.searchParams.get('cliente') ?? ''
    if (!UUID.test(clienteId)) return fail(400, 'Hay que decir de qué cliente')

    const sesion = await requireFbaAccess('ver', clienteId)
    if (sesion instanceof NextResponse) return sesion
    if (!esAgencia(sesion)) return fail(403, 'Esta pantalla es solo del equipo')

    const pedida = request.nextUrl.searchParams.get('zona')
    const zona = ZONAS.includes(pedida as ZonaAlmacenes) ? (pedida as ZonaAlmacenes) : null
    const r = await almacenesDeCliente(clienteId, { actualizar: request.nextUrl.searchParams.get('actualizar') === '1', zona })
    return NextResponse.json(r, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error, 'No se han podido leer los almacenes')
  }
}

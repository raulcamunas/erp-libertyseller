import { NextResponse, type NextRequest } from 'next/server'
import { UUID, errorResponse, fail } from '@/lib/amazon/api'
import { esAgencia, requireFbaAccess } from '@/lib/fba/acceso'
import { almacenesDeCliente } from '@/lib/fba/almacenes/servidor'

/**
 * LOS ALMACENES DE AMAZON EN EUROPA DE UN CLIENTE (pestaña «Almacenes» de Remesas FBA, 22 dic 2026).
 *
 * GET ?cliente=<id>[&actualizar=1]. Contesta enseguida: «leyendo» mientras Amazon prepara los informes (la pantalla vuelve a preguntar)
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

    const r = await almacenesDeCliente(clienteId, { actualizar: request.nextUrl.searchParams.get('actualizar') === '1' })
    return NextResponse.json(r, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error, 'No se han podido leer los almacenes')
  }
}

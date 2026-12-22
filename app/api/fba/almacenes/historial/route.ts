import { NextResponse, type NextRequest } from 'next/server'
import { UUID, errorResponse, fail } from '@/lib/amazon/api'
import { esAgencia, requireFbaAccess } from '@/lib/fba/acceso'
import { historialDePais } from '@/lib/fba/almacenes/servidor'

/**
 * EL HISTORIAL DE MOVIMIENTOS DE UN PAÍS (pestaña «Almacenes» de Remesas FBA › Historial, 22 dic 2026).
 * GET ?cliente=<id>&pais=ES (o US-TX). De la base: lo que el cron de remesas ya ha leído del libro mayor. Solo la agencia. Solo LEE.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  try {
    const clienteId = request.nextUrl.searchParams.get('cliente') ?? ''
    const pais = (request.nextUrl.searchParams.get('pais') ?? '').toUpperCase()
    if (!UUID.test(clienteId)) return fail(400, 'Hay que decir de qué cliente')
    // Un país («ES») o un estado de EE. UU. o México («US-TX», «MX-JAL»; «US», los almacenes sin ubicar)
    if (!/^[A-Z]{2}(-[A-Z]{2,3})?$/.test(pais)) return fail(400, 'Hay que decir de qué país o estado')

    const sesion = await requireFbaAccess('ver', clienteId)
    if (sesion instanceof NextResponse) return sesion
    if (!esAgencia(sesion)) return fail(403, 'Esta pantalla es solo del equipo')

    const r = await historialDePais(clienteId, pais)
    if (!r) return fail(404, 'El cliente no tiene una conexión de Amazon activa')
    return NextResponse.json(r, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error, 'No se ha podido leer el historial')
  }
}

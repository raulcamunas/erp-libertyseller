import { NextResponse, type NextRequest } from 'next/server'
import { UUID, errorResponse, fail } from '@/lib/amazon/api'
import { diaEnEspana } from '@/lib/fba/fechas'
import { dineroPorSku } from '@/lib/fba/dinero-servidor'
import { puedeVerCliente, sesionDeRemesas } from '@/lib/fba/resumen-servidor'

/**
 * EL DINERO DE LOS ENVÍOS DE UN CLIENTE: precio, beneficio y coste medios de cada referencia en los últimos 12 meses (lib/fba/dinero-servidor.ts).
 *
 * `GET /api/fba/dinero?cliente=<id>` → `{ porSku, desde, hasta, cuentas }`. SOLO AGENCIA: el cliente no ve su beneficio desde Remesas.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  try {
    const clienteId = request.nextUrl.searchParams.get('cliente') ?? ''
    if (!UUID.test(clienteId)) return fail(400, 'Hay que decir de qué cliente')
    const sesion = await sesionDeRemesas()
    if (sesion instanceof NextResponse) return sesion
    if (sesion.actor !== 'agencia') return fail(403, 'Solo para el equipo')
    if (!puedeVerCliente(sesion, clienteId)) return fail(403, 'No tienes acceso a este cliente')
    return NextResponse.json(await dineroPorSku(clienteId, diaEnEspana()))
  } catch (error) {
    return errorResponse(error, 'No se ha podido leer el dinero de los envíos')
  }
}

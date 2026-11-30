import { NextResponse, type NextRequest } from 'next/server'
import { errorResponse, fail, requireAmazonAdmin, UUID } from '@/lib/amazon/api'
import { connectionCredentials } from '@/lib/amazon/data'
import { spApiRequest } from '@/lib/amazon/sp-api'

/**
 * SONDA DE SOLO LECTURA (solo administradores): los eventos financieros (Finances v0) de UN pedido, TAL CUAL los devuelve Amazon, para ver cómo vienen
 * sus cargos y promociones (envío gratis frente a descuento de precio). No guarda nada.
 *   ?cuenta=<connection_id>&pedido=<id de pedido de Amazon>
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const PEDIDO = /^[0-9A-Z]{3}-\d{7}-\d{7}$/i

export async function GET(request: NextRequest) {
  try {
    const sesion = await requireAmazonAdmin()
    if (sesion instanceof NextResponse) return sesion
    const q = request.nextUrl.searchParams
    const cuenta = q.get('cuenta') ?? ''
    const pedido = q.get('pedido') ?? ''
    if (!UUID.test(cuenta) || !PEDIDO.test(pedido)) return fail(400, 'Faltan ?cuenta=<id>&pedido=<id de pedido>')
    const r = await connectionCredentials(cuenta)
    if (!r) return fail(404, 'Esa cuenta no tiene credenciales.')
    const { data } = await spApiRequest<Record<string, unknown>>(r.credentials, 'listFinancialEvents', {
      method: 'GET',
      path: `/finances/v0/orders/${encodeURIComponent(pedido)}/financialEvents`,
      query: { MaxResultsPerPage: '100' },
      maxAttempts: 3,
    })
    return NextResponse.json(data ?? {})
  } catch (error) {
    return errorResponse(error, 'Ventas: sonda de un pedido')
  }
}

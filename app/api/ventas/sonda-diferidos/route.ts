import { NextResponse, type NextRequest } from 'next/server'
import { errorResponse, fail, requireAmazonAdmin, UUID } from '@/lib/amazon/api'
import { connectionCredentials } from '@/lib/amazon/data'
import { spApiRequest } from '@/lib/amazon/sp-api'

/**
 * SONDA DE SOLO LECTURA (solo administradores): las transacciones de Finances 2024-06-19 de una cuenta, TAL CUAL las devuelve Amazon, para ver los cobros y
 * reembolsos DIFERIDOS (los que Amazon aún no ha liberado y la API v0 no da). No guarda nada.
 *   ?cuenta=<connection_id>&desde=AAAA-MM-DD[&hasta=AAAA-MM-DD][&estado=DEFERRED|RELEASED][&mercado=<marketplaceId>][&paginas=N][&pedido=<id>]
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const DIA = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: NextRequest) {
  try {
    const sesion = await requireAmazonAdmin()
    if (sesion instanceof NextResponse) return sesion
    const q = request.nextUrl.searchParams
    const cuenta = q.get('cuenta') ?? ''
    const desde = q.get('desde') ?? ''
    if (!UUID.test(cuenta) || !DIA.test(desde)) return fail(400, 'Faltan ?cuenta=<id>&desde=AAAA-MM-DD')
    const hasta = q.get('hasta')
    const estado = q.get('estado')
    const mercado = q.get('mercado')
    const pedido = q.get('pedido')
    const maxPaginas = Math.min(20, Math.max(1, Number(q.get('paginas')) || 3))
    const r = await connectionCredentials(cuenta)
    if (!r) return fail(404, 'Esa cuenta no tiene credenciales.')
    const transacciones: unknown[] = []
    let siguiente: string | undefined
    let paginas = 0
    let forma: string[] = []
    do {
      const query: Record<string, string> = siguiente
        ? { nextToken: siguiente }
        : {
            postedAfter: `${desde}T00:00:00Z`,
            ...(hasta && DIA.test(hasta) ? { postedBefore: `${hasta}T00:00:00Z` } : {}),
            ...(estado ? { transactionStatus: estado } : {}),
            ...(mercado ? { marketplaceId: mercado } : {}),
            ...(pedido ? { relatedIdentifierName: 'ORDER_ID', relatedIdentifierValue: pedido } : {}),
          }
      const { data } = await spApiRequest<Record<string, unknown>>(r.credentials, 'listTransactions', { method: 'GET', path: '/finances/2024-06-19/transactions', query, maxAttempts: 3 })
      const p = ((data as { payload?: unknown }).payload ?? data) as { transactions?: unknown[]; nextToken?: string }
      if (paginas === 0) forma = [...Object.keys(data ?? {}), ...Object.keys(p ?? {}).map((k) => `payload.${k}`)]
      transacciones.push(...(p.transactions ?? []))
      siguiente = p.nextToken
      paginas++
    } while (siguiente && paginas < maxPaginas)
    return NextResponse.json({ forma, paginas, hayMas: Boolean(siguiente), total: transacciones.length, transacciones })
  } catch (error) {
    return errorResponse(error, 'Ventas: sonda de transacciones diferidas')
  }
}

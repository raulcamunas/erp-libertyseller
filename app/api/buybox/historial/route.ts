import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { historialDeProducto } from '@/lib/buybox/historial'

/** BUY BOX · el historial de UN producto: ventas con su precio, evolución del precio y de la Buy Box, y sus rivales */
export const dynamic = 'force-dynamic'
const UUID = /^[0-9a-f-]{36}$/i

export async function GET(request: NextRequest) {
  const sesion = await requireAppDeCuentas('buybox')
  if (sesion instanceof NextResponse) return sesion
  const q = request.nextUrl.searchParams
  const cliente = q.get('cliente') ?? ''
  const conexion = q.get('c') ?? ''
  const mkt = q.get('mkt') ?? ''
  const sku = q.get('sku') ?? ''
  const asin = q.get('asin')
  const dias = Math.min(365, Math.max(7, Number(q.get('dias') ?? 90) || 90))
  if (!UUID.test(cliente) || !UUID.test(conexion) || !mkt || !sku) return fail(400, 'Faltan datos')
  try {
    const h = await historialDeProducto(cliente, conexion, mkt, sku, asin, dias)
    if (!h) return fail(403, 'Esa cuenta no es de este cliente')
    return NextResponse.json(h, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[buybox historial]', e)
    return fail(500, e instanceof Error ? e.message : 'No se ha podido leer el historial')
  }
}

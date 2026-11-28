import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { ofertasDe } from '@/lib/buybox/datos'

/** BUY BOX · las ofertas de UN producto (la ficha). No van en la lista general: con miles de productos pesan varios megas */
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
  if (!UUID.test(cliente) || !UUID.test(conexion) || !mkt || !sku) return fail(400, 'Faltan datos')
  try {
    const ofertas = await ofertasDe(cliente, conexion, mkt, sku)
    if (ofertas == null) return fail(403, 'Esa cuenta no es de este cliente')
    return NextResponse.json({ ofertas }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'No se han podido leer las ofertas')
  }
}

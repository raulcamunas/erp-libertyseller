import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { actividadDeCliente } from '@/lib/buybox/actividad-servidor'

/** BUY BOX · lo que ha hecho el motor de un cliente en 24 h (hora a hora) y en 7 días (día a día). ?cliente=<amazon_client_id> */
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const sesion = await requireAppDeCuentas('buybox')
  if (sesion instanceof NextResponse) return sesion
  const cliente = request.nextUrl.searchParams.get('cliente') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(cliente)) return fail(400, 'Falta el cliente')
  try {
    return NextResponse.json(await actividadDeCliente(cliente), { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'No se ha podido leer la actividad del motor')
  }
}

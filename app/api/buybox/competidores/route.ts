import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { competidoresDeCliente } from '@/lib/buybox/datos'

/** BUY BOX · el patrón de cada vendedor rival del cliente */
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const sesion = await requireAppDeCuentas('buybox')
  if (sesion instanceof NextResponse) return sesion
  const cliente = request.nextUrl.searchParams.get('cliente') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(cliente)) return fail(400, 'Falta el cliente')
  try {
    return NextResponse.json({ competidores: await competidoresDeCliente(cliente) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'No se han podido leer los rivales')
  }
}

import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { eventosDeCliente } from '@/lib/buybox/datos'

/** BUY BOX · el registro: cuándo se gana y se pierde y por qué, cada cambio de precio, cada fallo. ?cliente&tipo=gana,pierde&sku&antes=<id> */
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const sesion = await requireAppDeCuentas('buybox')
  if (sesion instanceof NextResponse) return sesion
  const p = request.nextUrl.searchParams
  const cliente = p.get('cliente') ?? ''
  if (!/^[0-9a-f-]{36}$/i.test(cliente)) return fail(400, 'Falta el cliente')
  try {
    const eventos = await eventosDeCliente(cliente, { tipo: p.get('tipo'), sku: p.get('sku'), antesDe: p.get('antes') ? Number(p.get('antes')) : null, limite: 300 })
    return NextResponse.json({ eventos }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'No se ha podido leer el registro')
  }
}

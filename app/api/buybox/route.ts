import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { datosDeCliente } from '@/lib/buybox/datos'
import { aTabla } from '@/lib/buybox/tipos-ui'

/** BUY BOX · todo lo de un cliente: sus cuentas con la configuración, cada producto y país con su Buy Box, márgenes y decisión, y la evolución */
export const dynamic = 'force-dynamic'
const UUID = /^[0-9a-f-]{36}$/i

export async function GET(request: NextRequest) {
  const sesion = await requireAppDeCuentas('buybox')
  if (sesion instanceof NextResponse) return sesion
  const cliente = request.nextUrl.searchParams.get('cliente') ?? ''
  if (!UUID.test(cliente)) return fail(400, 'Falta el cliente')
  try {
    const { filas, ...resto } = await datosDeCliente(cliente, request.nextUrl.searchParams.get('desde'))
    // La lista viaja como tabla (aTabla/deTabla): los nombres de los campos una vez, no en cada producto
    return NextResponse.json({ ...resto, tabla: aTabla(filas) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    console.error('[buybox]', e)
    return fail(500, 'No se han podido leer los datos de Buy Box')
  }
}

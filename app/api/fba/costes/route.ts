import { NextResponse, type NextRequest } from 'next/server'
import { errorResponse } from '@/lib/amazon/api'
import { requireFbaAccess } from '@/lib/fba/acceso'
import { diaEnEspana } from '@/lib/fba/fechas'
import { createServiceClient } from '@/lib/supabase/service'
import { todasLasPaginas } from '@/lib/ventas/paginas'

/**
 * EL COSTE DE CADA REFERENCIA DE UN CLIENTE, para hablar en euros en el Planificador de Remesas.
 *
 * GET ?cliente=<id>  →  { costes: { [sku]: coste por unidad }, fuente: { [sku]: 'plataforma' | 'ventas' } }
 *
 * Dos fuentes, por orden: los costes de producto de la plataforma (amazon_costes_producto, el vigente hoy) y, si una referencia no
 * está ahí, el coste del tablero de ventas (ventas_costes, por conexión). Solo la agencia: el cliente externo no ve dinero (D26).
 * Si una tabla no existe o falla, se sigue con la otra: un coste que falta solo deja la celda en «—».
 */
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(request: NextRequest) {
  try {
    const clienteId = request.nextUrl.searchParams.get('cliente') ?? ''
    if (!UUID.test(clienteId)) return NextResponse.json({ error: 'Hay que decir de qué cliente' }, { status: 400 })
    const sesion = await requireFbaAccess('ver', clienteId)
    if (sesion instanceof NextResponse) return sesion
    if (sesion.actor !== 'agencia') return NextResponse.json({ error: 'Los costes son de Liberty Seller' }, { status: 403 })

    const s = createServiceClient()
    const hoy = diaEnEspana()
    const costes: Record<string, number> = {}
    const fuente: Record<string, 'plataforma' | 'ventas'> = {}

    // 1. Plataforma: por cliente y SKU; el vigente es el de `valido_desde` más alto que no pase de hoy
    const plataforma = await todasLasPaginas<{ sku: string; coste: number; valido_desde: string }>((d) =>
      s.from('amazon_costes_producto').select('sku, coste, valido_desde').eq('client_id', clienteId).lte('valido_desde', hoy)
        .order('sku').order('valido_desde', { ascending: false }).order('id').range(d, d + 999))
    if (!plataforma.error) {
      for (const f of plataforma.data) {
        const c = Number(f.coste)
        if (f.sku && !(f.sku in costes) && Number.isFinite(c) && c > 0) {
          costes[f.sku] = c
          fuente[f.sku] = 'plataforma'
        }
      }
    }

    // 2. Tablero de ventas: por conexión de Amazon del cliente
    const { data: conexiones } = await s.from('amazon_connections').select('id').eq('client_id', clienteId)
    for (const con of conexiones ?? []) {
      const ventas = await todasLasPaginas<{ sku: string; coste: number }>((d) =>
        s.from('ventas_costes').select('sku, coste').eq('connection_id', con.id as string).order('sku').range(d, d + 999))
      if (ventas.error) continue
      for (const f of ventas.data) {
        const c = Number(f.coste)
        if (f.sku && !(f.sku in costes) && Number.isFinite(c) && c > 0) {
          costes[f.sku] = c
          fuente[f.sku] = 'ventas'
        }
      }
    }

    return NextResponse.json({ costes, fuente }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return errorResponse(error, 'No se han podido leer los costes')
  }
}

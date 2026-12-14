import { NextResponse, type NextRequest } from 'next/server'
import { exigirAdmin } from '@/lib/facturacion/acceso'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { BUZON_DE_PAGOS, FALTA_MIGRACION_PAYSET, contextoDeAvisos, movimientosRecientes, resolverMovimiento } from '@/lib/payset/servidor'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * LOS AVISOS DE PAYSET (lo que llega a pagos@ y lee el ERP). Solo los administradores: los socios no ven cobros ni sueldos.
 * NO ESCRIBE EN ZOHO: lo de Zoho lo cuadra el extracto mensual.
 *
 *   GET                                               los movimientos de los dos últimos meses y las facturas que se pueden casar a mano
 *   POST {accion:'casar', id, factura:'inv:…'|'extra:…'} un cobro que se quedó en «revisar», con su factura (queda cobrada en Tesorería y el portal)
 *   POST {accion:'ignorar', id}                       no es nada que apuntar (un correo repetido, una prueba…)
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

async function soloAdmin() {
  const permiso = await exigirAdmin()
  if (!permiso.ok) return permiso
  const perfil = await getUserProfile()
  if (perfil?.role !== 'admin') return { ok: false as const, estado: 403, mensaje: 'Solo los administradores ven los avisos de Payset.' }
  return permiso
}

export async function GET() {
  const permiso = await soloAdmin()
  if (!permiso.ok) return NextResponse.json({ error: permiso.mensaje }, { status: permiso.estado })
  const service = createServiceClient()
  try {
    const [movimientos, ctx] = await Promise.all([movimientosRecientes(service), contextoDeAvisos(service)])
    const facturas = ctx.facturas.map((f) => ({ id: f.id, numero: f.numero, cliente: f.cliente, moneda: f.moneda, saldo: f.saldo, fecha: f.fecha }))
    return NextResponse.json({ buzon: BUZON_DE_PAGOS, movimientos, facturas })
  } catch (error) {
    if (isMissingSchema(error)) return NextResponse.json({ buzon: BUZON_DE_PAGOS, movimientos: [], facturas: [], aviso: FALTA_MIGRACION_PAYSET })
    console.error('Payset · GET', error)
    return NextResponse.json({ error: 'No se han podido leer los avisos de Payset.' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  const permiso = await soloAdmin()
  if (!permiso.ok) return NextResponse.json({ error: permiso.mensaje }, { status: permiso.estado })
  const c = (await request.json().catch(() => ({}))) as { accion?: string; id?: string; factura?: string }
  if (typeof c.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(c.id)) return NextResponse.json({ error: 'Falta el movimiento.' }, { status: 400 })
  const service = createServiceClient()
  try {
    let r
    if (c.accion === 'ignorar') r = await resolverMovimiento(service, permiso.userId, c.id, { tipo: 'ignorar' })
    else if (c.accion === 'casar' && typeof c.factura === 'string' && /^(inv|extra):[\w-]+$/.test(c.factura)) r = await resolverMovimiento(service, permiso.userId, c.id, { tipo: 'casar', factura: c.factura })
    else return NextResponse.json({ error: 'Acción desconocida.' }, { status: 400 })
    if (!r.ok) return NextResponse.json({ error: r.mensaje }, { status: 409 })
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Payset · POST', error)
    return NextResponse.json({ error: 'No se ha podido guardar.' }, { status: 500 })
  }
}

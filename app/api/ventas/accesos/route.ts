import { NextResponse, type NextRequest } from 'next/server'
import { errorResponse, fail, requireAmazonAdmin, UUID } from '@/lib/amazon/api'
import { cambiarAcceso, cambiarClaveDeAcceso, crearAcceso, ErrorDeAccesos, listarAccesos } from '@/lib/ventas/accesos-servidor'
import { cuentasDelPanel } from '@/lib/ventas/panel-servidor'

/**
 * SELLERBOARD → ACCESOS DE CLIENTES (migración 366). Solo administradores.
 *   GET                                        los accesos (sin claves: solo se enseñan al crearlas o cambiarlas) y las cuentas del panel para elegir
 *   POST { accion: 'crear', titulo, cuentas, puedeCostes }   → { id, token, clave }
 *   POST { accion: 'clave', id }               clave nueva (la de antes deja de valer y se cierran las sesiones) → { clave }
 *   POST { accion: 'cambiar', id, titulo?, cuentas?, activo?, puedeCostes? }
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  try {
    const sesion = await requireAmazonAdmin()
    if (sesion instanceof NextResponse) return sesion
    const [{ accesos, disponible }, cuentas] = await Promise.all([listarAccesos(), cuentasDelPanel()])
    return NextResponse.json({ accesos, disponible, cuentas: cuentas.map((c) => ({ id: c.id, nombre: c.nombre, cliente: c.cliente, emoji: c.emoji })) })
  } catch (error) {
    return errorResponse(error, 'Ventas: accesos de clientes')
  }
}

export async function POST(request: NextRequest) {
  try {
    const sesion = await requireAmazonAdmin()
    if (sesion instanceof NextResponse) return sesion
    const b = (await request.json().catch(() => ({}))) as { accion?: string; id?: string; titulo?: unknown; cuentas?: unknown; activo?: unknown; puedeCostes?: unknown }
    if (b.accion === 'crear') return NextResponse.json(await crearAcceso({ titulo: b.titulo, cuentas: b.cuentas, puedeCostes: b.puedeCostes, userId: sesion.userId }))
    if (typeof b.id !== 'string' || !UUID.test(b.id)) return fail(400, 'Falta el acceso.')
    if (b.accion === 'clave') return NextResponse.json({ clave: await cambiarClaveDeAcceso(b.id) })
    if (b.accion === 'cambiar') {
      await cambiarAcceso(b.id, { titulo: b.titulo, cuentas: b.cuentas, activo: b.activo, puedeCostes: b.puedeCostes })
      return NextResponse.json({ ok: true })
    }
    return fail(400, 'Acción desconocida.')
  } catch (error) {
    if (error instanceof ErrorDeAccesos) return fail(error.status, error.message)
    return errorResponse(error, 'Ventas: accesos de clientes')
  }
}

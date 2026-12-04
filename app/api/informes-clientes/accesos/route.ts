import { NextResponse, type NextRequest } from 'next/server'
import { fail, UUID } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { FALTA_375, FALTA_376, ponerAccesos, usuariosClientes } from '@/lib/informes-cliente/servidor'

/**
 * QUÉ INFORMES VE CADA CLIENTE EN «MIS INFORMES».
 *
 *   GET → las personas con rol 'cliente' y los clientes que ve cada una (lo ve quien lleva cuentas)
 *   PUT {usuario, clientes: [amazonClientId]} → SUSTITUYE su lista. SOLO ADMIN: dar a alguien de fuera acceso a datos de un cliente no se delega,
 *       igual que en Remesas a FBA (app/api/fba/accesos). La persona se crea antes en Gestión de Usuarios con rol «Cliente».
 */
export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const sesion = await requireAppDeCuentas('informes-clientes')
    if (sesion instanceof NextResponse) return sesion
    const usuarios = await usuariosClientes()
    return NextResponse.json({ usuarios: usuarios ?? [], falta: usuarios ? null : FALTA_376, esAdmin: sesion.role === 'admin' })
  } catch (error) {
    if (isMissingSchema(error)) return fail(409, FALTA_375)
    console.error('Informes clientes: accesos:', error)
    return fail(500, 'No se han podido leer los accesos.')
  }
}

export async function PUT(request: NextRequest) {
  try {
    const sesion = await requireAppDeCuentas('informes-clientes')
    if (sesion instanceof NextResponse) return sesion
    if (sesion.role !== 'admin') return fail(403, 'Dar acceso a un cliente lo hace un administrador.')
    const b = (await request.json().catch(() => ({}))) as { usuario?: unknown; clientes?: unknown }
    const usuario = typeof b.usuario === 'string' && UUID.test(b.usuario) ? b.usuario : null
    if (!usuario) return fail(400, 'Falta el usuario.')
    if (!Array.isArray(b.clientes)) return fail(400, 'Falta la lista de clientes.')
    const clientes = (b.clientes as unknown[]).filter((c): c is string => typeof c === 'string' && UUID.test(c)).slice(0, 50)
    await ponerAccesos(usuario, clientes, sesion.userId)
    return NextResponse.json({ ok: true })
  } catch (error) {
    if (isMissingSchema(error)) return fail(409, FALTA_375)
    if (error instanceof Error && error.message.startsWith('Solo se dan')) return fail(400, error.message)
    console.error('Informes clientes: poner accesos:', error)
    return fail(500, 'No se han podido guardar los accesos.')
  }
}

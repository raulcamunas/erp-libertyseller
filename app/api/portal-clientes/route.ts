import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import {
  actualizarUsuarioPortal,
  auditoriaPortal,
  borrarUsuarioPortal,
  cambiarClaveDelPortal,
  cerrarTablasSiToca,
  crearUsuarioPortal,
  type DatosDelAcceso,
  ErrorDelPortal,
  FALTA_384,
  listarUsuariosPortal,
  opcionesDelPortal,
} from '@/lib/portal/servidor'

/**
 * GESTIÓN DE CUENTAS › PORTAL DE CLIENTES (migración 384). SOLO ADMINISTRADORES: da a gente de fuera un usuario del ERP y decide qué datos ve.
 *   GET                 → los usuarios cliente con lo que ve cada uno y el estado de la cerradura de la base
 *   GET ?que=opciones   → lo que se puede elegir: cuentas del Sellerboard, contactos de Zoho y clientes de Informes
 *   POST { accion: 'crear' | 'actualizar' | 'clave' | 'borrar', … }
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const sinCache = { 'Cache-Control': 'no-store' }
const no = (status: number, error: string) => NextResponse.json({ error }, { status, headers: sinCache })

async function exigirAdmin(): Promise<string | NextResponse> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return no(401, 'No autorizado')
  const perfil = await getUserProfile()
  if (perfil?.role !== 'admin') return no(403, 'Solo los administradores dan acceso a los clientes.')
  return user.id
}

export async function GET(request: NextRequest) {
  const admin = await exigirAdmin()
  if (typeof admin !== 'string') return admin
  try {
    if (request.nextUrl.searchParams.get('que') === 'opciones') return NextResponse.json(await opcionesDelPortal(), { headers: sinCache })
    void cerrarTablasSiToca()
    const [lista, auditoria] = await Promise.all([listarUsuariosPortal(), auditoriaPortal().catch(() => null)])
    return NextResponse.json({ ...lista, auditoria, falta: lista.disponible ? null : FALTA_384 }, { headers: sinCache })
  } catch (e) {
    console.error('[portal-clientes] GET', e)
    return no(500, 'No se ha podido leer el portal.')
  }
}

export async function POST(request: NextRequest) {
  const admin = await exigirAdmin()
  if (typeof admin !== 'string') return admin
  const b = (await request.json().catch(() => ({}))) as DatosDelAcceso & { accion?: string; id?: string; nombre?: unknown; email?: unknown; clave?: unknown; activo?: unknown }
  try {
    switch (b.accion) {
      case 'crear':
        return NextResponse.json(await crearUsuarioPortal(b, admin), { headers: sinCache })
      case 'actualizar':
        await actualizarUsuarioPortal(String(b.id ?? ''), b, admin)
        return NextResponse.json({ ok: true }, { headers: sinCache })
      case 'clave':
        await cambiarClaveDelPortal(String(b.id ?? ''), b.clave)
        return NextResponse.json({ ok: true }, { headers: sinCache })
      case 'borrar':
        await borrarUsuarioPortal(String(b.id ?? ''))
        return NextResponse.json({ ok: true }, { headers: sinCache })
      default:
        return no(400, 'Acción desconocida.')
    }
  } catch (e) {
    if (e instanceof ErrorDelPortal) return no(e.estado, e.message)
    console.error('[portal-clientes] POST', e)
    return no(500, e instanceof Error ? e.message : 'No se ha podido guardar.')
  }
}

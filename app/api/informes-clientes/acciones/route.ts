import { NextResponse, type NextRequest } from 'next/server'
import { fail, UUID } from '@/lib/amazon/api'
import { createClient } from '@/lib/supabase/server'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { clientesDelUsuario, leerInforme } from '@/lib/informes-cliente/servidor'
import { respuestaExcelDeAcciones, respuestaJsonDeAcciones } from '@/lib/informes-cliente/acciones-excel-servidor'

/**
 * EL EXCEL DE LAS ACCIONES DE PUBLICIDAD DE UN INFORME: GET ?id=<informe>. Con `&formato=json`, las mismas en JSON (el informe web las enseña una a una).
 *   · Un cliente (rol 'cliente'): solo de sus informes publicados (informes_accesos, 375).
 *   · El equipo: quien entra en Informes Clientes, de cualquiera (también de un borrador, para revisarlo antes de publicar).
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get('id') ?? ''
    if (!UUID.test(id)) return fail(400, 'Falta el informe.')
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return fail(401, 'Hay que iniciar sesión.')
    const { data: perfil } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    const inf = await leerInforme(id)
    if ((perfil as { role?: string } | null)?.role === 'cliente') {
      const clientes = await clientesDelUsuario(user.id)
      if (!inf || inf.estado !== 'publicado' || !clientes.includes(inf.amazonClientId)) return fail(404, 'Ese informe no existe.')
    } else {
      const sesion = await requireAppDeCuentas('informes-clientes')
      if (sesion instanceof NextResponse) return sesion
      if (!inf) return fail(404, 'Ese informe no existe.')
    }
    return request.nextUrl.searchParams.get('formato') === 'json' ? await respuestaJsonDeAcciones(inf) : await respuestaExcelDeAcciones(inf)
  } catch (error) {
    console.error('Informes clientes: Excel de acciones:', error)
    return fail(500, 'No se ha podido preparar el Excel.')
  }
}

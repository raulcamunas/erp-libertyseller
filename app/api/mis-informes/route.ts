import { NextResponse, type NextRequest } from 'next/server'
import { fail, UUID } from '@/lib/amazon/api'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { clientesDelUsuario, informeEditado, leerInforme, listarInformes, urlDelInforme } from '@/lib/informes-cliente/servidor'

/**
 * «MIS INFORMES»: lo que ve un CLIENTE con su cuenta del ERP (rol 'cliente'). Solo lo PUBLICADO de los clientes de su fila en informes_accesos (375).
 * Todo con la clave de servicio y filtrado aquí: una lista vacía es «no hay informes», nunca una consulta sin filtro.
 *
 *   GET            → sus informes publicados (lo último primero) y los nombres de sus clientes
 *   GET ?id=…      → uno, ya con las ediciones del gestor aplicadas, y su enlace (para descargar el PDF)
 */
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return fail(401, 'Hay que iniciar sesión.')
    const { data: perfil } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
    if ((perfil as { role?: string } | null)?.role !== 'cliente') return fail(403, 'Esta pantalla es la de los clientes.')
    const clientes = await clientesDelUsuario(user.id)
    const id = request.nextUrl.searchParams.get('id')
    if (id) {
      if (!UUID.test(id)) return fail(400, 'Falta el informe.')
      const inf = await leerInforme(id)
      if (!inf || inf.estado !== 'publicado' || !clientes.includes(inf.amazonClientId)) return fail(404, 'Ese informe no existe.')
      const d = informeEditado(inf)
      if (!d) return NextResponse.json({ antiguo: true, url: urlDelInforme(inf.token) })
      return NextResponse.json({ informe: d, url: urlDelInforme(inf.token), publicadoAt: inf.publicadoAt })
    }
    const informes = clientes.length ? await listarInformes({ clientes, soloPublicados: true, limite: 200 }) : []
    const { data: nombres } = clientes.length ? await createServiceClient().from('amazon_clients').select('id, name').in('id', clientes) : { data: [] }
    return NextResponse.json({ informes, clientes: ((nombres ?? []) as Array<{ id: string; name: string }>).map((c) => ({ id: c.id, nombre: c.name })) })
  } catch (error) {
    console.error('Mis informes:', error)
    return fail(500, 'No se han podido leer tus informes.')
  }
}

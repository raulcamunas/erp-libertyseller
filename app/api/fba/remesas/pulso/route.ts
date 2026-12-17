import { NextResponse, type NextRequest } from 'next/server'
import { UUID, errorResponse, fail } from '@/lib/amazon/api'
import { requireFbaAccess } from '@/lib/fba/acceso'
import { quienLoHizo, tituloDeEvento, type AccionDeHistorial, type ActorDeHistorial } from '@/lib/fba/historial'
import { ACCIONES_QUE_NO_CUENTAN, ESTADOS_EN_CURSO, firmaDelPulso } from '@/lib/fba/pulso'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * EL PULSO DE LOS PEDIDOS DE UN CLIENTE (lib/fba/pulso.ts): ¿qué ha sido lo último que ha cambiado alguien que no soy yo?
 *
 *   GET ?cliente=<amazon_clients.id> → { firma, ultimo }
 *
 * Lo pregunta la pantalla de Pedidos cada 12 s mientras está a la vista. Dos lecturas pequeñas: los envíos en curso del cliente y el último
 * apunte de su historial (índice remesa_id, at). Sin la 309 contesta una firma fija y la pantalla no relee nada.
 */
export const dynamic = 'force-dynamic'

const SIN_CACHE = { 'Cache-Control': 'no-store' }
const faltaLaTabla = (e: { code?: string } | null): boolean => e?.code === '42P01' || e?.code === 'PGRST205' || e?.code === '42703'

export async function GET(request: NextRequest) {
  try {
    const cliente = request.nextUrl.searchParams.get('cliente') ?? ''
    if (!UUID.test(cliente)) return fail(400, 'Falta el cliente')
    const sesion = await requireFbaAccess('ver', cliente)
    if (sesion instanceof NextResponse) return sesion

    const service = createServiceClient()
    const { data: rs, error: errR } = await service.from('fba_remesas').select('id').eq('client_id', cliente).in('estado', [...ESTADOS_EN_CURSO])
    if (errR) throw errR
    const ids = ((rs ?? []) as Array<{ id: string }>).map((r) => r.id)
    if (ids.length === 0) return NextResponse.json({ firma: 'sin-envios', ultimo: null }, { headers: SIN_CACHE })

    const { data, error } = await service
      .from('fba_remesa_historial')
      .select('id, at, actor, user_id, accion, desde, hasta, detalle, veces, remesa_id')
      .in('remesa_id', ids)
      .not('accion', 'in', `(${ACCIONES_QUE_NO_CUENTAN.join(',')})`)
      // Lo que hago yo no me relee la pantalla: ya se relee al hacerlo
      .or(`user_id.is.null,user_id.neq.${sesion.userId}`)
      .order('at', { ascending: false })
      .limit(1)
    if (error) {
      if (faltaLaTabla(error)) return NextResponse.json({ firma: 'sin-historial', ultimo: null }, { headers: SIN_CACHE })
      throw error
    }
    const fila = ((data ?? []) as Array<{
      id: string
      at: string
      actor: ActorDeHistorial
      user_id: string | null
      accion: AccionDeHistorial
      desde: string | null
      hasta: string | null
      detalle: Record<string, unknown> | null
      veces: number | null
      remesa_id: string
    }>)[0]
    if (!fila) return NextResponse.json({ firma: firmaDelPulso(null), ultimo: null }, { headers: SIN_CACHE })

    let autor: string | null = null
    if (fila.user_id) {
      const { data: p } = await service.from('profiles').select('full_name').eq('id', fila.user_id).maybeSingle()
      autor = (p as { full_name: string | null } | null)?.full_name?.trim() || null
    }
    const evento = { actor: fila.actor, autor, accion: fila.accion, desde: fila.desde, hasta: fila.hasta, detalle: fila.detalle ?? {}, veces: fila.veces ?? 1 }
    return NextResponse.json(
      {
        firma: firmaDelPulso(fila),
        ultimo: { remesaId: fila.remesa_id, accion: fila.accion, actor: fila.actor, at: fila.at, quien: quienLoHizo(evento), que: tituloDeEvento(evento) },
      },
      { headers: SIN_CACHE }
    )
  } catch (error) {
    return errorResponse(error, 'No se ha podido leer si ha cambiado algo')
  }
}

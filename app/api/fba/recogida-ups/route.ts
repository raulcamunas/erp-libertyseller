import { NextResponse, type NextRequest } from 'next/server'
import { UUID, errorResponse, fail } from '@/lib/amazon/api'
import { esAgencia, puedeEditar, requireFbaAccess } from '@/lib/fba/acceso'
import { datosDeFila, filaDeDatos, limpiarDatosRecogida, sugerenciaDesdeAmazon, type DatosRecogidaUps, type FilaRecogidaUps } from '@/lib/fba/recogida-ups'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * LOS DATOS DE RECOGIDA DE UPS DE UN CLIENTE (pestaña «Ficha» y paso «Lista» del pedido; migración 405). Solo la agencia.
 *
 *   GET  ?cliente=<id>      → { datos: DatosRecogidaUps | null, sugerencia: DatosRecogidaUps | null, migracion405 }
 *                             `sugerencia`: si aún no hay datos, los de la dirección «Enviar desde» de Amazon (fba_direcciones), para revisar
 *   PUT  { cliente, ...DatosRecogidaUps } → { datos }      agencia que edita ese cliente
 *
 * Sin la migración: GET contesta { datos: null, migracion405: false } y PUT un 409 que la tarjeta enseña tal cual.
 */
export const dynamic = 'force-dynamic'

const TABLA = 'fba_recogida_ups'
const faltaLaTabla = (e: { code?: string; message?: string } | null | undefined) => Boolean(e && (e.code === '42P01' || e.code === 'PGRST205' || /fba_recogida_ups/.test(e.message ?? '')))
const SIN_MIGRACION = 'Falta lanzar la migración 405 (recogida de UPS) en Supabase'

export async function GET(request: NextRequest) {
  try {
    const clienteId = request.nextUrl.searchParams.get('cliente') ?? ''
    if (!UUID.test(clienteId)) return fail(400, 'Hay que decir de qué cliente')
    const sesion = await requireFbaAccess('ver', clienteId)
    if (sesion instanceof NextResponse) return sesion
    if (!esAgencia(sesion)) return fail(403, 'La recogida de UPS es de la agencia')

    const service = createServiceClient()
    const { data, error } = await service.from(TABLA).select('*').eq('client_id', clienteId).maybeSingle()
    const sinTabla = faltaLaTabla(error)
    if (error && !sinTabla) throw error

    const datos: DatosRecogidaUps | null = data ? datosDeFila(data as FilaRecogidaUps) : null
    let sugerencia: DatosRecogidaUps | null = null
    if (!datos) {
      const { data: dir } = await service.from('fba_direcciones').select('nombre, empresa, linea1, linea2, ciudad, codigo_postal, telefono, email').eq('client_id', clienteId).maybeSingle()
      if (dir) sugerencia = sugerenciaDesdeAmazon(dir as Record<string, string | null>)
    }
    return NextResponse.json({ datos, sugerencia, migracion405: !sinTabla })
  } catch (error) {
    return errorResponse(error, 'No se han podido leer los datos de recogida')
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const clienteId = typeof body.cliente === 'string' ? body.cliente : ''
    if (!UUID.test(clienteId)) return fail(400, 'Hay que decir de qué cliente')
    const sesion = await requireFbaAccess('editar', clienteId)
    if (sesion instanceof NextResponse) return sesion
    if (!esAgencia(sesion) || !puedeEditar(sesion, clienteId)) return fail(403, 'La recogida de UPS es de la agencia')

    const limpio = limpiarDatosRecogida(body)
    if (!limpio.ok) return fail(400, limpio.error)

    const { data, error } = await createServiceClient()
      .from(TABLA)
      .upsert({ client_id: clienteId, ...filaDeDatos(limpio.datos), actualizado_por: sesion.userId, updated_at: new Date().toISOString() }, { onConflict: 'client_id' })
      .select('*')
      .single()
    if (error) {
      if (faltaLaTabla(error)) return fail(409, SIN_MIGRACION)
      throw error
    }
    return NextResponse.json({ datos: datosDeFila(data as FilaRecogidaUps) })
  } catch (error) {
    return errorResponse(error, 'No se han podido guardar los datos de recogida')
  }
}

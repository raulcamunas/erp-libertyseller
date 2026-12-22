import { NextResponse, type NextRequest } from 'next/server'
import { UUID, errorResponse, fail } from '@/lib/amazon/api'
import { agenciaQueEdita, esAgencia, requireFbaAccess } from '@/lib/fba/acceso'
import { medidasValidas, LIMITES_CAJA } from '@/lib/fba/cajas-de-serie'
import { FALTA_LA_406, leerCajasDeSerie } from '@/lib/fba/cajas-de-serie-servidor'
import { faltaLaTabla } from '@/lib/fba/planificacion'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * LA CAJA DE SERIE DE CADA PRODUCTO (migración 406, lib/fba/cajas-de-serie.ts).
 *
 *   GET ?cliente=…   { medidas: { [sku]: { largoCm, anchoCm, altoCm, pesoKg } }, serie: { [sku]: … + unidades }, migracion406 }
 *   PUT { cliente, sku, medidas: { largoCm, anchoCm, altoCm, pesoKg } | null }   null = quitarla. Contesta como el GET.
 *
 * Solo la agencia (como «Múltiplos»); guardar, con permiso de editar el cliente. El cliente de fuera, 403.
 */
export const dynamic = 'force-dynamic'

const NO_CLIENTE = 'Las cajas de serie las pone la agencia'
const clienteDe = (v: unknown): string => (typeof v === 'string' ? v.trim() : '')

export async function GET(request: NextRequest) {
  try {
    const clienteId = clienteDe(request.nextUrl.searchParams.get('cliente'))
    if (!UUID.test(clienteId)) return fail(400, 'Hay que decir de qué cliente')
    const sesion = await requireFbaAccess('ver', clienteId)
    if (sesion instanceof NextResponse) return sesion
    if (!esAgencia(sesion)) return fail(403, NO_CLIENTE)
    return NextResponse.json({ ok: true, ...(await leerCajasDeSerie(createServiceClient(), clienteId)) })
  } catch (error) {
    return errorResponse(error, 'No se han podido leer las cajas de serie')
  }
}

export async function PUT(request: NextRequest) {
  try {
    const cuerpo = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) return fail(400, 'Falta el cuerpo de la petición')
    const clienteId = clienteDe(cuerpo.cliente)
    if (!UUID.test(clienteId)) return fail(400, 'Hay que decir de qué cliente')
    const sku = typeof cuerpo.sku === 'string' ? cuerpo.sku.trim() : ''
    if (!sku || sku.length > 120) return fail(400, 'Falta el SKU')

    const sesion = await requireFbaAccess('editar', clienteId)
    if (sesion instanceof NextResponse) return sesion
    if (!esAgencia(sesion)) return fail(403, NO_CLIENTE)
    if (!agenciaQueEdita(sesion, clienteId)) return fail(403, 'Tu acceso a esta cuenta es solo de lectura')

    const service = createServiceClient()
    if (cuerpo.medidas === null) {
      const { error } = await service.from('fba_caja_sku').delete().eq('client_id', clienteId).eq('sku', sku)
      if (error) {
        if (faltaLaTabla(error)) return fail(409, FALTA_LA_406)
        throw error
      }
    } else {
      const m = medidasValidas(cuerpo.medidas)
      if (!m) return fail(400, `Pon las tres medidas en cm (hasta ${LIMITES_CAJA.cm}) y el peso de la caja llena en kg (hasta ${LIMITES_CAJA.kg}).`)
      const { error } = await service.from('fba_caja_sku').upsert(
        { client_id: clienteId, sku, largo_cm: m.largoCm, ancho_cm: m.anchoCm, alto_cm: m.altoCm, peso_kg: m.pesoKg, actualizado_por: sesion.userId, updated_at: new Date().toISOString() },
        { onConflict: 'client_id,sku' },
      )
      if (error) {
        if (faltaLaTabla(error)) return fail(409, FALTA_LA_406)
        if ((error as { code?: string }).code === '23514') return fail(400, 'Alguna medida se sale de lo posible')
        throw error
      }
    }
    return NextResponse.json({ ok: true, ...(await leerCajasDeSerie(service, clienteId)) })
  } catch (error) {
    return errorResponse(error, 'No se ha podido guardar la caja de serie')
  }
}

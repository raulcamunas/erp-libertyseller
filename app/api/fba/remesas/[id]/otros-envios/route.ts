import { NextResponse, type NextRequest } from 'next/server'
import { UUID, errorResponse, fail } from '@/lib/amazon/api'
import { puedeEditar, requireFbaAccess } from '@/lib/fba/acceso'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * LOS OTROS NÚMEROS FBA DE UNA REMESA CREADA A MANO EN SELLER CENTRAL (22 dic 2026).
 *
 * Amazon puede repartir un envío en varios centros: Abril Store, cojines a ZAZ1 y soporte de ducha a MAD6, cada uno con su número FBA y sus
 * etiquetas. La remesa guarda el primero en `referencia_envio`; los demás van como filas de `fba_envios`, igual que los de un envío creado por la
 * API. Así la pasada nocturna (cron-seguimiento) y el botón «Consultar Amazon» siguen TODOS y suman lo recibido por SKU, y la importación
 * automática no trae el segundo como un envío nuevo (lo que contaría sus unidades dos veces en el stock, el FIFO y el plan).
 *
 * POST { numeros: string[] }: deja exactamente esos como «otros números» de la remesa. Solo toca las filas puestas aquí (nombre = MARCA): las de
 * un envío creado por la API no se tocan.
 */
export const dynamic = 'force-dynamic'

const FBA = /^FBA[0-9A-Z]{6,20}$/
const MARCA = 'Añadido a mano al marcar enviada'
const MAX = 10

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!UUID.test(params.id)) return fail(400, 'Esa remesa no existe')
    const session = await requireFbaAccess('editar')
    if (session instanceof NextResponse) return session

    const service = createServiceClient()
    const { data: fila } = await service.from('fba_remesas').select('id, client_id, referencia_envio').eq('id', params.id).maybeSingle()
    if (!fila) return fail(404, 'Esa remesa ya no existe')
    const remesa = fila as { id: string; client_id: string; referencia_envio: string | null }
    if (!puedeEditar(session, remesa.client_id)) return fail(404, 'Esa remesa ya no existe')

    const body = (await request.json().catch(() => ({}))) as { numeros?: unknown }
    if (!Array.isArray(body.numeros)) return fail(400, 'Faltan los números de envío')
    const principal = (remesa.referencia_envio ?? '').trim().toUpperCase()
    const numeros = [...new Set(body.numeros.map((n) => String(n ?? '').trim().toUpperCase()).filter(Boolean))].filter((n) => n !== principal)
    const mal = numeros.find((n) => !FBA.test(n))
    if (mal) return fail(400, `«${mal}» no tiene el formato de un envío de Amazon (empieza por FBA).`)
    if (numeros.length > MAX) return fail(400, `Como mucho ${MAX} números más por remesa.`)

    // UN ENVÍO DE AMAZON, UNA REMESA (como en el PATCH de la referencia): ni como referencia de otra remesa ni entre los envíos de otra
    if (numeros.length > 0) {
      const { data: comoReferencia } = await service
        .from('fba_remesas')
        .select('id, nombre, referencia_envio')
        .eq('client_id', remesa.client_id)
        .in('referencia_envio', numeros)
        .neq('id', params.id)
        .limit(1)
      const r1 = (comoReferencia ?? [])[0] as { nombre: string | null; referencia_envio: string } | undefined
      if (r1) return fail(409, `${r1.referencia_envio} ya está enlazado con ${r1.nombre ? `«${r1.nombre}»` : 'otra remesa'}. Un envío de Amazon solo puede estar en una remesa.`)
      const { data: comoEnvio } = await service.from('fba_envios').select('remesa_id, confirmation_id').in('confirmation_id', numeros).neq('remesa_id', params.id).limit(1)
      const r2 = (comoEnvio ?? [])[0] as { confirmation_id: string } | undefined
      if (r2) return fail(409, `${r2.confirmation_id} ya es de otra remesa. Un envío de Amazon solo puede estar en una remesa.`)
    }

    // Fuera los que se pusieron aquí y ya no están; dentro los nuevos
    const { data: previas, error: errPrevias } = await service.from('fba_envios').select('id, shipment_id').eq('remesa_id', params.id).eq('nombre', MARCA)
    if (errPrevias) throw errPrevias
    const sobran = ((previas ?? []) as Array<{ id: string; shipment_id: string }>).filter((p) => !numeros.includes(p.shipment_id)).map((p) => p.id)
    if (sobran.length > 0) {
      const { error } = await service.from('fba_envios').delete().in('id', sobran)
      if (error) throw error
    }
    if (numeros.length > 0) {
      const ahora = new Date().toISOString()
      const { error } = await service
        .from('fba_envios')
        .upsert(numeros.map((n) => ({ remesa_id: params.id, shipment_id: n, confirmation_id: n, nombre: MARCA, updated_at: ahora })), { onConflict: 'remesa_id,shipment_id' })
      if (error) throw error
    }
    return NextResponse.json({ ok: true, numeros })
  } catch (error) {
    return errorResponse(error, 'No se han podido guardar los otros números de envío')
  }
}

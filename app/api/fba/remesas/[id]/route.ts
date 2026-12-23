import { NextResponse, type NextRequest } from 'next/server'
import { UUID, errorResponse, fail } from '@/lib/amazon/api'
import { puedeEditar, requireFbaAccess } from '@/lib/fba/acceso'
import { invalidarCaches, seguirARemesa } from '@/lib/fba/envios-propuestos-servidor'
import { olvidarNuevos } from '@/lib/fba/envios-nuevos-servidor'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * CORREGIR O BORRAR UNA REMESA.
 *
 * Corregir la fecha es lo que más se va a usar y por eso el reparto no guarda
 * contadores: se cambia la fecha aquí y TODO el histórico se recalcula solo la
 * próxima vez que alguien abra el panel. Con contadores habría que reprocesar.
 *
 * BORRAR una remesa que nació de un envío propuesto (spec remesas-pro D19) devuelve ese envío a «hablado»
 * con la nota `remesa_borrada` en su historial: lo hablado con el cliente sigue valiendo y el plan no lo
 * cuenta ya como comprometido. Sin la migración 316 no hay envío propuesto que devolver y se borra como siempre.
 */
export const dynamic = 'force-dynamic'

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!UUID.test(params.id)) return fail(400, 'Esa remesa no existe')

    const session = await requireFbaAccess('editar')
    if (session instanceof NextResponse) return session

    // La remesa dice de qué cliente es; y ESE cliente tiene que ser editable
    // para esta sesión. Sin esto, un usuario con acceso a un cliente podría
    // corregir remesas de otro conociendo el id.
    const servicio = createServiceClient()
    const { data: duena } = await servicio
      .from('fba_remesas')
      .select('client_id')
      .eq('id', params.id)
      .maybeSingle()
    if (!duena) return fail(404, 'Esa remesa ya no existe')
    if (!puedeEditar(session, (duena as { client_id: string }).client_id)) {
      return fail(404, 'Esa remesa ya no existe')
    }
    const clienteDeLaRemesa = (duena as { client_id: string }).client_id

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const cambios: Record<string, unknown> = {}

    if (typeof body.nombre === 'string') cambios.nombre = body.nombre.trim().slice(0, 120) || null
    if (typeof body.nota === 'string') cambios.nota = body.nota.trim().slice(0, 1000) || null
    if (typeof body.referenciaEnvio === 'string') {
      cambios.referencia_envio = body.referenciaEnvio.trim().slice(0, 120) || null

      /**
       * UN ENVÍO DE AMAZON, UNA REMESA.
       *
       * Si dos remesas apuntan al mismo número, las ventas de ese envío se contarían
       * dos veces y las unidades recibidas se pisarían entre sí. Se avisa de cuál
       * lo tiene ya, en vez de dejar que pase en silencio.
       */
      if (cambios.referencia_envio) {
        const { data: repetida } = await servicio
          .from('fba_remesas')
          .select('id, nombre')
          .eq('client_id', clienteDeLaRemesa)
          .eq('referencia_envio', cambios.referencia_envio as string)
          .neq('id', params.id)
          .limit(1)
          .maybeSingle()
        if (repetida) {
          const nombre = (repetida as { nombre: string | null }).nombre
          return fail(409, `Ese número de envío ya está enlazado con ${nombre ? `«${nombre}»` : 'otra remesa'}. Un envío de Amazon solo puede estar en una remesa.`)
        }
      }
    }
    if (typeof body.fechaEnvio === 'string') {
      const f = body.fechaEnvio.trim()
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f)) return fail(400, 'La fecha tiene que ser 2026-09-18')
      cambios.fecha_envio = f
    }

    if (Object.keys(cambios).length === 0) return fail(400, 'No hay nada que cambiar')
    cambios.updated_at = new Date().toISOString()

    const service = createServiceClient()
    const { data, error } = await service
      .from('fba_remesas')
      .update(cambios)
      .eq('id', params.id)
      .select('id')
      .maybeSingle()
    if (error) throw error
    if (!data) return fail(404, 'Esa remesa ya no existe')

    // La fecha de envío cambia el resumen y las ventas por lote: fuera las cachés en memoria (D32)
    invalidarCaches(clienteDeLaRemesa)
    // Un número de envío enlazado apaga su «+1» de envíos nuevos ya, no dentro de 10 minutos
    if ('referencia_envio' in cambios) olvidarNuevos(clienteDeLaRemesa)
    return NextResponse.json({ ok: true })
  } catch (error) {
    return errorResponse(error, 'No se ha podido cambiar la remesa')
  }
}

export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireFbaAccess('borrar')
    if (session instanceof NextResponse) return session
    if (!UUID.test(params.id)) return fail(400, 'Esa remesa no existe')

    const service = createServiceClient()

    // El envío propuesto enlazado se busca ANTES de borrar: la 316 pone `remesa_id = NULL` al borrar la remesa
    // (ON DELETE SET NULL) y después ya no habría por dónde encontrarlo. Sin la 316 la consulta falla y se sigue.
    const envioEnlazado = await envioPropuestoDeRemesa(service, params.id)

    // Las líneas caen con ella (CASCADE). Los movimientos NO se tocan: son de
    // Amazon, no de la remesa, y el día que se cree otra vuelven a contar.
    const { error } = await service.from('fba_remesas').delete().eq('id', params.id)
    if (error) throw error

    // D19: el envío propuesto vuelve a «hablado» con la nota remesa_borrada. Nunca tumba el borrado
    const envioPropuesto = envioEnlazado ? await seguirARemesa(service, params.id, 'borrada', session.userId, envioEnlazado) : null
    // Sin la remesa cambian el resumen y las ventas por lote: fuera las cachés en memoria (D32)
    invalidarCaches()

    return NextResponse.json({ ok: true, envioPropuesto })
  } catch (error) {
    return errorResponse(error, 'No se ha podido borrar la remesa')
  }
}

/** El envío propuesto que nació con esta remesa (por cualquiera de los dos enlaces). null sin la 316 o si no hay */
async function envioPropuestoDeRemesa(service: ReturnType<typeof createServiceClient>, remesaId: string): Promise<string | null> {
  const [porEnvio, porRemesa] = await Promise.all([
    service.from('fba_envios_propuestos').select('id').eq('remesa_id', remesaId).limit(1),
    service.from('fba_remesas').select('envio_propuesto_id').eq('id', remesaId).maybeSingle(),
  ])
  const a = porEnvio.error ? null : ((porEnvio.data ?? []) as Array<{ id: string }>)[0]?.id ?? null
  const b = porRemesa.error ? null : (porRemesa.data as { envio_propuesto_id?: string | null } | null)?.envio_propuesto_id ?? null
  return a ?? b
}

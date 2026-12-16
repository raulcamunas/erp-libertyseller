import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { conexionesDe } from './datos'
import { actividad, type Actividad, type EventoMinimo } from './hoy'

/**
 * BUY BOX · LO QUE HA HECHO EL MOTOR DE UN CLIENTE (la tarjeta «El motor» de «Hoy»): los eventos de 7 días (solo tipo y hora) contados hora a
 * hora y día a día en lib/buybox/hoy.ts. Solo LEE. Un tope de 40.000 eventos: ShoesF pierde y gana ~2.000 Buy Box al día.
 */
const TIPOS = ['gana', 'pierde', 'precio', 'simulado', 'fallo']

export async function actividadDeCliente(amazonClientId: string, ahora = Date.now()): Promise<Actividad> {
  const s = createServiceClient()
  const ids = (await conexionesDe(s, amazonClientId)).map((c) => c.id)
  const eventos: EventoMinimo[] = []
  if (ids.length > 0) {
    const desde = new Date(ahora - 7 * 86_400_000).toISOString()
    for (let d = 0; d < 40_000; d += 1000) {
      const { data, error } = await s.from('bb_eventos').select('tipo, at').in('connection_id', ids).in('tipo', TIPOS).gte('at', desde).order('id').range(d, d + 999)
      if (error) break
      const filas = (data ?? []) as EventoMinimo[]
      eventos.push(...filas)
      if (filas.length < 1000) break
    }
  }
  return actividad(eventos, ahora)
}

import 'server-only'
import type { createServiceClient } from '@/lib/supabase/service'
import type { FilaEvolucionRpc } from './hoy'

type Servicio = ReturnType<typeof createServiceClient>

/**
 * La serie diaria del % de Buy Box de unas cuentas: la media por producto (bb_evolucion_cuota, migración 401) o, si aún no está lanzada,
 * la de lecturas de siempre (bb_evolucion). `porProducto` dice cuál salió, para que el día de hoy se calcule igual (hoy.ts, serieDeBuyBox).
 */
export async function leerEvolucion(s: Servicio, ids: string[], dias = 30): Promise<{ filas: FilaEvolucionRpc[]; porProducto: boolean }> {
  const nueva = await s.rpc('bb_evolucion_cuota', { p_conexiones: ids, p_dias: dias })
  if (!nueva.error) return { filas: (nueva.data ?? []) as FilaEvolucionRpc[], porProducto: true }
  const vieja = await s.rpc('bb_evolucion', { p_conexiones: ids, p_dias: dias })
  return { filas: vieja.error ? [] : ((vieja.data ?? []) as FilaEvolucionRpc[]), porProducto: false }
}

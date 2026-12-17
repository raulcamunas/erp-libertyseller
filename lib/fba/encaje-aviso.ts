import type { createServiceClient } from '@/lib/supabase/service'
import { avisarPasoDelCliente } from './avisos-cliente'

/**
 * «EL CLIENTE HA TERMINADO DE ENCAJAR» — AVISO AL EQUIPO (24 nov 2026, Raúl). SOLO ESCRIBE AVISOS.
 *
 * Desde el 17 dic 2026 es uno de los pasos de lib/fba/avisos-cliente.ts: lo reciben los managers (admins) y quien tiene ese cliente asignado
 * en Tareas Clientes (antes, todos los que veían Remesas). Se queda esta función para que el enlace público y la ruta de estado no cambien.
 * Nunca lanza.
 */
export async function avisarEncajeTerminado(
  service: ReturnType<typeof createServiceClient>,
  remesaId: string,
  desde: 'enlace' | 'cliente',
  listaAt: string
): Promise<void> {
  await avisarPasoDelCliente(service, remesaId, 'encaje_terminado', { desde, at: listaAt })
}

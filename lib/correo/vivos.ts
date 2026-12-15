import { isMissingSchema } from '@/lib/plataforma/eventos'

/**
 * LOS BUZONES ELIMINADOS DEL ERP NO SALEN EN NINGUNA LISTA (migración 395).
 * ========================================================================
 *
 * «Eliminar del ERP» (Raúl, 15 dic 2026: mariafernanda@, daniella@, naomi@… «hay algunos que ya no vamos a usar») NO borra el buzón:
 * le pone `correo_buzones.eliminado_en`, le quita la contraseña (deja de leerse) y desaparece de la barra, de «Mis correos», de las
 * asignaciones, de «Quién ve qué», de las secuencias y del conector. Lo ya importado se queda en la base, por si hay que recuperarlo
 * (Correo → Equipo y permisos → Eliminados) y para que el historial de los leads no pierda sus correos. En Hostinger no se toca nada.
 *
 * Cada lista de buzones pasa su consulta por aquí: `filtrar` = true le añade `.is('eliminado_en', null)`. Hasta que se lance la 395
 * la columna no existe y PostgREST contesta 42703: entonces se repite la misma consulta sin el filtro (como antes de la 395).
 */
export async function sinEliminados<T>(
  consulta: (filtrar: boolean) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<{ data: T[] | null; error: unknown }> {
  const r = await consulta(true)
  if (r.error && isMissingSchema(r.error)) return consulta(false)
  return r
}

/** El texto de cuando falta lanzar la 395 y alguien intenta eliminar o recuperar */
export const FALTA_LA_395 = 'Falta lanzar la migración 395 para poder eliminar buzones del Correo. Pídeselo a Raúl.'

/**
 * QUIÉN SE MIDE EN RENDIMIENTO.
 * =============================
 * El panel de Rendimiento, su informe semanal y la puerta por la que un administrador vincula el Rinkel de otra persona miden al EQUIPO QUE LLAMA, que son dos clases de
 * perfil: los comerciales (`profiles.is_comercial`), los managers comerciales (`profiles.puesto = 'manager_comercial'`, migración 257) y los comerciales autónomos
 * (`puesto = 'comercial_autonomo'`, migración 261). Un manager supervisa, pero también llama, escribe y agenda —tiene su Rinkel y su WhatsApp de empresa—, y hay que verlo en la misma
 * tabla que a los demás. Un autónomo vende por su cuenta y llama con su propio Rinkel (Naomi y Yarima, nov 2026): hay que medir sus llamadas igual, pero SIN hacerlo `is_comercial`.
 *
 * NO se hace a un manager ni a un autónomo `is_comercial`: esa marca decide a quién se le reparten leads, quién sale en las listas de comerciales de la Agenda y de las Secuencias, quién
 * entra en las comisiones por cita y a quién se le exigen las cifras de un comercial. Son otra cosa (puesto aparte), y por eso Rendimiento mira los tres.
 *
 * Una base sin la migración 257 no tiene `puesto`: se mide solo a los comerciales, como antes (y no se vacía el equipo por una columna que falta). Se comprueba con equipo.prueba.ts.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

/** El filtro de PostgREST (`.or(...)`) de quién se mide */
export const FILTRO_DEL_EQUIPO_MEDIDO = 'is_comercial.eq.true,puesto.eq.manager_comercial,puesto.eq.comercial_autonomo'

export const PUESTO_DE_MANAGER = 'manager_comercial'
export const PUESTO_DE_AUTONOMO = 'comercial_autonomo'

export interface PerfilDelEquipo {
  id: string
  full_name: string | null
  email: string | null
}

/** ¿Es de quienes se miden? Comercial, manager comercial o comercial autónomo */
export const esDelEquipoMedido = (p: { is_comercial?: boolean | null; puesto?: string | null } | null | undefined): boolean =>
  p?.is_comercial === true || p?.puesto === PUESTO_DE_MANAGER || p?.puesto === PUESTO_DE_AUTONOMO

export type ClienteDePerfiles = Pick<SupabaseClient, 'from'>

/** Los perfiles que se miden, por nombre. El error solo viene si fallan las dos lecturas (con y sin `puesto`) */
export async function leerEquipoMedido(db: ClienteDePerfiles): Promise<{ data: PerfilDelEquipo[] | null; error: unknown }> {
  const completa = await db.from('profiles').select('id, full_name, email').or(FILTRO_DEL_EQUIPO_MEDIDO).order('full_name', { ascending: true })
  if (!completa.error) return { data: (completa.data ?? []) as PerfilDelEquipo[], error: null }
  // Sin la migración 257 la base no tiene `puesto`: se mide a los comerciales, como antes de los managers
  const solo = await db.from('profiles').select('id, full_name, email').eq('is_comercial', true).order('full_name', { ascending: true })
  if (solo.error) return { data: null, error: solo.error }
  return { data: (solo.data ?? []) as PerfilDelEquipo[], error: null }
}

/**
 * QUIÉN SALE EN EL INFORME SEMANAL: los comerciales (`is_comercial`), MÁS los que se añaden a mano y MENOS los que se quitan a mano.
 * El 2 nov 2026 Raúl dejó fuera a los managers (Jhanna) porque los medía por otra parte; el 30 nov 2026 pidió quitar a Sharon y poner a Naomi (autónoma) y a Jhanna.
 * Por correo y no por id para que se lea quién es. Yarima (autónoma) sigue fuera: no la pidió.
 * Funciona con o sin la migración 257: sin `puesto` solo se leen los comerciales (y los añadidos que no lo sean no salen).
 */
export const PERSONAS_DEL_INFORME: { anadir: readonly string[]; quitar: readonly string[] } = {
  anadir: ['naomi@libertyseller.es', 'jhanna@libertyseller.es'],
  quitar: ['sharon@libertyseller.com'],
}

export async function leerComercialesDelInforme(
  db: ClienteDePerfiles,
  personas: { anadir: readonly string[]; quitar: readonly string[] } = PERSONAS_DEL_INFORME,
): Promise<{ data: PerfilDelEquipo[] | null; error: unknown }> {
  const anadir = new Set(personas.anadir.map((e) => e.toLowerCase()))
  const quitar = new Set(personas.quitar.map((e) => e.toLowerCase()))
  const entra = (p: PerfilDelEquipo & { is_comercial?: boolean | null }) => {
    const correo = (p.email ?? '').toLowerCase()
    if (quitar.has(correo)) return false
    return p.is_comercial === true || anadir.has(correo)
  }
  const limpio = (filas: unknown): PerfilDelEquipo[] =>
    ((filas ?? []) as Array<PerfilDelEquipo & { is_comercial?: boolean | null }>).filter(entra).map((p) => ({ id: p.id, full_name: p.full_name, email: p.email }))
  const completa = await db.from('profiles').select('id, full_name, email, is_comercial').or(FILTRO_DEL_EQUIPO_MEDIDO).order('full_name', { ascending: true })
  if (!completa.error) return { data: limpio(completa.data), error: null }
  const solo = await db.from('profiles').select('id, full_name, email, is_comercial').eq('is_comercial', true).order('full_name', { ascending: true })
  if (solo.error) return { data: null, error: solo.error }
  return { data: limpio(solo.data), error: null }
}

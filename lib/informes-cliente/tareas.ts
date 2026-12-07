/**
 * LAS TAREAS DEL EQUIPO EN EL INFORME (Raúl, 7 dic 2026: «lo de cuenta revisada a diario… podemos poner algún módulo para añadir tareas, de las que tengamos
 * en Tareas Clientes de ese cliente»). PURO: qué cliente de Tareas Clientes es este y en qué orden se le ofrecen al gestor sus tareas.
 *
 * Las tareas NUNCA entran solas en el informe: sus títulos son internos («Seguir el error del módulo de pedidos», «incidencia en devoluciones»…). El gestor
 * las elige en el editor y puede reescribirlas; lo que sale es su texto (`Ediciones.tareas`).
 */

/** «Farmacia Garrachón» → «farmaciagarrachon» */
export const nombreNormalizado = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

/**
 * ¿Es el mismo cliente? Ningún cliente de Tareas Clientes tenía el enlace a su cuenta de Amazon (`vinculos.amazon_client_id`) el 7 dic 2026, así que se
 * cruzan por el nombre: igual, o uno empieza por el otro («YO by Yolanda» / «YO by YOLANDA HERNÁNDEZ»), con al menos 4 letras para no casar «Yo» con todo.
 */
export function mismoCliente(nombreTareas: string, nombreAmazon: string): boolean {
  const a = nombreNormalizado(nombreTareas)
  const b = nombreNormalizado(nombreAmazon)
  if (!a || !b) return false
  if (a === b) return true
  const [corto, largo] = a.length <= b.length ? [a, b] : [b, a]
  return corto.length >= 4 && largo.startsWith(corto)
}

export interface TareaCandidata {
  id: string
  titulo: string
  area: string | null
  estado: string
  /** En una columna de «hecho» (Completadas, Cierres Sprint…) */
  hecha: boolean
  /** Cerrada dentro del periodo del informe (movida a «hecho» en esas fechas, o editada en Notion entonces ya hecha) */
  enPeriodo: boolean
  /** Para ordenar: la última vez que se tocó */
  tocada: string | null
}

/** PURO. Primero las cerradas en el periodo, luego las demás hechas y al final las que siguen en marcha; dentro, lo último tocado primero */
export function ordenarCandidatas(xs: readonly TareaCandidata[]): TareaCandidata[] {
  const grupo = (t: TareaCandidata) => (t.enPeriodo ? 0 : t.hecha ? 1 : 2)
  return [...xs].sort((a, b) => grupo(a) - grupo(b) || (b.tocada ?? '').localeCompare(a.tocada ?? '') || a.titulo.localeCompare(b.titulo, 'es'))
}

/** PURO. ¿Cae una fecha (ISO) dentro del periodo, días incluidos? */
export const dentroDelPeriodo = (iso: string | null | undefined, desde: string, hasta: string) => Boolean(iso && iso.slice(0, 10) >= desde && iso.slice(0, 10) <= hasta)

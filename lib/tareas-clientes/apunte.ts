import { coincide, palabrasDe, sinAcentos } from './busqueda'
import { estadosDe, ORDEN_DE_GRUPOS, type ClienteTC } from './tipos'

/**
 * EL APUNTE DEL BRIEFING — PURO.
 *
 * Lo que se escribe en «Plan del día» es una nota, o una TAREA del tablero si empieza por «/»: entonces lo escrito es el titular, Intro pregunta el cliente y la tarea nace con la
 * fecha del día y con quien la apunta de responsable. Aquí viven las decisiones que no dependen de la pantalla.
 */

/** Lo que abre el modo tarea, siempre al principio de lo que se escribe */
export const SENAL_DE_TAREA = '/'

/** ¿Lo escrito pide una tarea? Devuelve el titular sin la señal, o null si es una nota normal */
export function titularDeTarea(valor: string): string | null {
  return valor.startsWith(SENAL_DE_TAREA) ? valor.slice(SENAL_DE_TAREA.length).trimStart() : null
}

export const limpiarTitular = (t: string): string => t.replace(/\s+/g, ' ').trim()

type ClienteParaElegir = Pick<ClienteTC, 'id' | 'nombre' | 'grupo'>

/** Los clientes que salen al elegir, en el mismo orden que la barra de la izquierda. Buscando, primero los que EMPIEZAN por lo escrito */
export function clientesParaElegir<T extends ClienteParaElegir>(clientes: readonly T[], consulta: string): T[] {
  const enOrden = [...ORDEN_DE_GRUPOS.flatMap((g) => clientes.filter((c) => c.grupo === g)), ...clientes.filter((c) => !ORDEN_DE_GRUPOS.includes(c.grupo))]
  const palabras = palabrasDe(consulta)
  if (palabras.length === 0) return enOrden
  const empieza = (c: T) => sinAcentos(c.nombre).startsWith(palabras.join(' '))
  const quedan = enOrden.filter((c) => coincide(c.nombre, consulta))
  return [...quedan.filter(empieza), ...quedan.filter((c) => !empieza(c))]
}

/**
 * El cliente que sale ya marcado: el que se nombra en el titular («revisar campaña de Solter») y, si no se nombra ninguno, el último que se eligió. Solo cuenta el nombre ENTERO:
 * con media palabra, «informe de abril» marcaría Abril Store.
 */
export function clienteSugerido<T extends ClienteParaElegir>(titular: string, clientes: readonly T[], ultimo: string | null): string | null {
  const texto = ` ${sinAcentos(titular).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
  const nombrados = clientes.filter((c) => {
    const nombre = sinAcentos(c.nombre).replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
    return nombre !== '' && texto.includes(` ${nombre} `)
  })
  if (nombrados.length > 0) return nombrados.sort((a, b) => b.nombre.length - a.nombre.length)[0].id
  return clientes.some((c) => c.id === ultimo) ? ultimo : null
}

/** La columna donde nace: es algo para hoy, así que «En progreso». Si ese cliente no la tiene, null: el servidor la pone en su primera columna */
export function columnaDelApunte(cliente: Pick<ClienteTC, 'opciones'>): string | null {
  return estadosDe(cliente).find((e) => sinAcentos(e.nombre).trim() === 'en progreso')?.nombre ?? null
}

/** La fecha de la tarea: hoy. Preparando el plan de otro día que aún no ha llegado, ese día; apuntando en uno pasado, hoy */
export const fechaDelApunte = (dia: string, hoy: string): string => (dia > hoy ? dia : hoy)

/** Cómo queda en el plan: igual que las tareas que se añaden con el «+» de «Mis tareas» */
export const textoDelPunto = (cliente: string, titular: string): string => `${cliente} ⇒ ${titular}`

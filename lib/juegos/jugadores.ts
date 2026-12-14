import type { Jugador } from './comun'

/**
 * QUIÉN JUEGA EN LA SALA.
 *
 * Raúl y Mario son fijos (y del equipo: ven los Juegos dentro del ERP). Desde el 14 dic 2026 se pueden dar de alta más personas (las novias): cada
 * una con su propio usuario del ERP de rol «jugador», que solo ve los Juegos (migración 393, tabla `juegos_jugadores`). Las crea Raúl desde la sala.
 *
 * La PERSONA es un número fijo: 0 Raúl, 1 Mario y 2, 3… las que se den de alta, en orden (`juegos_jugadores.numero`). No se reutiliza: una persona
 * desactivada guarda su número, su nivel y su colección. La clasificación, la banca y lo que lleva puesto cada uno van por ese número.
 */
export type Persona = number

/** Los fijos, en este orden: el índice es su número de persona */
export const JUGADORES = [
  { id: '7c20b5d5-6757-42bd-b609-4157eee7999d', nombre: 'Raúl' },
  { id: 'af31119f-b272-4247-9e71-a24c48d41a2d', nombre: 'Mario' },
] as const

/** Una persona de la sala */
export interface FichaDePersona {
  n: Persona
  /** El usuario del ERP */
  id: string
  nombre: string
  /** Raúl y Mario */
  fijo: boolean
  /** Las dadas de baja no pueden entrar ni sentarse, pero siguen en la clasificación */
  activo: boolean
}

export const FIJOS: readonly FichaDePersona[] = JUGADORES.map((j, n) => ({ n, id: j.id, nombre: j.nombre, fijo: true, activo: true }))

/** Raúl o Mario (los fijos), o null. Para lo que no puede preguntar a la base (el menú del navegador); el resto, `quienJuega` */
export function jugadorDeLaSala(userId: string | null | undefined): Jugador | null {
  const i = JUGADORES.findIndex((j) => j.id === userId)
  return i < 0 ? null : (i as Jugador)
}

/** El rol del ERP de las personas que solo juegan */
export const ROL_JUGADOR = 'jugador'

/** Los que pueden dar de alta personas en la sala: Raúl y Mario */
export const puedeDarDeAlta = (p: Persona | null | undefined) => p === 0 || p === 1

export const MAXIMO_DE_PERSONAS = 12

import type { Jugador } from './comun'

/** Los únicos que ven los Juegos (menú, Inicio, pantallas y API): Raúl y Mario. En este orden, porque el índice es su sitio en la mesa y en la clasificación */
export const JUGADORES = [
  { id: '7c20b5d5-6757-42bd-b609-4157eee7999d', nombre: 'Raúl' },
  { id: 'af31119f-b272-4247-9e71-a24c48d41a2d', nombre: 'Mario' },
] as const

export function jugadorDeLaSala(userId: string | null | undefined): Jugador | null {
  const i = JUGADORES.findIndex((j) => j.id === userId)
  return i < 0 ? null : (i as Jugador)
}

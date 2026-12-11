import type { JuegoId } from './catalogo'
import type { Jugador } from './comun'

/**
 * LOS PUNTOS, LOS NIVELES Y LOS LOGROS de la sala de juegos. Puro: todo sale de la lista de partidas terminadas (la clasificación), así que no hay nada
 * más que guardar y se puede recalcular cuando se quiera. Lo usan el servidor (para decir lo que se ha ganado en cada partida) y la sala.
 *
 *   · Ganar da los puntos de su juego (más largo, más puntos) y +5 desde la tercera seguida. Empatar, la mitad. Perder, 2 por jugar (rendirse, 0).
 *   · El nivel sale de los puntos de siempre.
 *   · Los logros se consiguen una vez y se quedan con su fecha.
 */

/** Lo mínimo de una partida terminada que hace falta aquí (la fila de la clasificación) */
export interface PartidaJugada {
  juego: JuegoId
  ganador: Jugador | null
  motivo: string
  detalle: Record<string, unknown>
  cuando: string
}

export const PUNTOS_POR_VICTORIA: Record<JuegoId, number> = { brisca: 10, pumba: 10, domino: 15, damas: 20, poker: 20, ajedrez: 30 }
export const PUNTOS_POR_JUGAR = 2
export const PLUS_DE_RACHA = 5

export const NIVELES: readonly { desde: number; nombre: string }[] = [
  { desde: 0, nombre: 'Novato' },
  { desde: 40, nombre: 'Aprendiz' },
  { desde: 100, nombre: 'Aficionado' },
  { desde: 180, nombre: 'Habitual' },
  { desde: 280, nombre: 'Tahúr' },
  { desde: 400, nombre: 'Veterano' },
  { desde: 550, nombre: 'Maestro' },
  { desde: 750, nombre: 'Gran maestro' },
  { desde: 1000, nombre: 'Leyenda' },
  { desde: 1400, nombre: 'Mito' },
]

export interface Nivel {
  /** Desde 1 */
  n: number
  nombre: string
  desde: number
  /** Los puntos del siguiente nivel (null en el último) */
  hasta: number | null
  /** De 0 a 1, lo recorrido hacia el siguiente */
  avance: number
}

export function nivelDe(puntos: number): Nivel {
  let i = 0
  while (i + 1 < NIVELES.length && puntos >= NIVELES[i + 1].desde) i++
  const desde = NIVELES[i].desde
  const hasta = NIVELES[i + 1]?.desde ?? null
  return { n: i + 1, nombre: NIVELES[i].nombre, desde, hasta, avance: hasta === null ? 1 : Math.min(1, (puntos - desde) / (hasta - desde)) }
}

export interface DefinicionDeLogro {
  id: string
  nombre: string
  texto: string
  /** El nombre del icono de lucide que lo acompaña (la pantalla lo traduce) */
  icono: string
}

export const LOGROS: readonly DefinicionDeLogro[] = [
  { id: 'primera', nombre: 'Primera sangre', texto: 'Gana tu primera partida', icono: 'Sparkles' },
  { id: 'racha3', nombre: 'En racha', texto: 'Gana 3 partidas seguidas', icono: 'Flame' },
  { id: 'racha5', nombre: 'Imparable', texto: 'Gana 5 partidas seguidas', icono: 'Zap' },
  { id: 'todoterreno', nombre: 'Todoterreno', texto: 'Gana al menos una vez a cada juego', icono: 'Medal' },
  { id: 'mate', nombre: 'Jaque mate', texto: 'Gana una partida de ajedrez con mate', icono: 'Castle' },
  { id: 'fulminante', nombre: 'Fulminante', texto: 'Da mate en 25 jugadas o menos', icono: 'Swords' },
  { id: 'limpio', nombre: 'Sin un rasguño', texto: 'Gana a las damas perdiendo 3 piezas o menos', icono: 'ShieldCheck' },
  { id: 'paliza', nombre: 'Paliza', texto: 'Gana la brisca con 90 puntos o más', icono: 'Trophy' },
  { id: 'zapatero', nombre: 'Zapatero', texto: 'Gana al dominó sin que el otro sume un punto', icono: 'Dice5' },
  { id: 'cazador', nombre: 'Cazador', texto: 'Pilla al otro sin cantar ¡Pumba!', icono: 'Target' },
  { id: 'tiburon', nombre: 'Tiburón', texto: 'Levántate de la mesa de póker con 2.000 fichas de ganancia', icono: 'Coins' },
  { id: 'manoDeOro', nombre: 'Mano de oro', texto: 'Liga un póker o una escalera de color', icono: 'Gem' },
  { id: 'veterano', nombre: 'Veterano', texto: 'Juega 50 partidas', icono: 'Crown' },
]

const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null)
const deJugador = (x: unknown, j: Jugador): number | null => (Array.isArray(x) ? num(x[j]) : null)

/** Si en la partida `f` el jugador `j` consigue el logro (los que dependen de una sola partida) */
function consigueEn(id: string, f: PartidaJugada, j: Jugador): boolean {
  const gana = f.ganador === j
  const o = (1 - j) as Jugador
  switch (id) {
    case 'primera':
      return gana
    case 'mate':
      return gana && f.juego === 'ajedrez' && f.motivo === 'Jaque mate'
    case 'fulminante':
      return gana && f.juego === 'ajedrez' && f.motivo === 'Jaque mate' && (num(f.detalle.jugadas) ?? 999) <= 50
    case 'limpio':
      return gana && f.juego === 'damas' && (deJugador(f.detalle.perdidas, j) ?? 99) <= 3
    case 'paliza':
      return gana && f.juego === 'brisca' && (deJugador(f.detalle.puntos, j) ?? 0) >= 90
    case 'zapatero':
      return gana && f.juego === 'domino' && deJugador(f.detalle.puntos, o) === 0
    case 'cazador':
      return f.juego === 'pumba' && (deJugador(f.detalle.cazadas, j) ?? 0) >= 1
    case 'tiburon':
      return f.juego === 'poker' && (deJugador(f.detalle.neto, j) ?? 0) >= 2000
    case 'manoDeOro':
      return f.juego === 'poker' && (deJugador(f.detalle.mejor, j) ?? -1) >= 7
    default:
      return false
  }
}

export interface Puntuacion {
  puntos: [number, number]
  /** Los de los últimos 7 días */
  semana: [number, number]
  nivel: [Nivel, Nivel]
  /** Cuándo consiguió cada uno cada logro (null: aún no) */
  logros: Record<string, [string | null, string | null]>
  /** Los puntos que dio cada partida, en el mismo orden que la lista recibida */
  porPartida: [number, number][]
}

/** Las cuentas de toda la clasificación. `filas` como la guarda la sala: la más reciente primero */
export function puntuar(filas: readonly PartidaJugada[], ahora = Date.now()): Puntuacion {
  const puntos: [number, number] = [0, 0]
  const semana: [number, number] = [0, 0]
  const logros: Record<string, [string | null, string | null]> = Object.fromEntries(LOGROS.map((l) => [l.id, [null, null]]))
  const racha: [number, number] = [0, 0]
  const jugadas: [number, number] = [0, 0]
  const ganadosPorJuego: [Set<JuegoId>, Set<JuegoId>] = [new Set(), new Set()]
  const porPartida: [number, number][] = new Array(filas.length)
  const juegos = new Set<JuegoId>(Object.keys(PUNTOS_POR_VICTORIA) as JuegoId[])
  const haceUnaSemana = ahora - 7 * 24 * 3600 * 1000

  for (let k = filas.length - 1; k >= 0; k--) {
    const f = filas[k]
    const base = PUNTOS_POR_VICTORIA[f.juego] ?? 10
    const rendicion = f.detalle.rendicion === true
    const ganados: [number, number] = [0, 0]
    for (const j of [0, 1] as Jugador[]) {
      jugadas[j]++
      if (f.ganador === null) {
        racha[j] = 0
        ganados[j] = Math.floor(base / 2)
      } else if (f.ganador === j) {
        racha[j]++
        ganados[j] = base + (racha[j] >= 3 ? PLUS_DE_RACHA : 0)
        ganadosPorJuego[j].add(f.juego)
      } else {
        racha[j] = 0
        ganados[j] = rendicion ? 0 : PUNTOS_POR_JUGAR
      }
      puntos[j] += ganados[j]
      if (new Date(f.cuando).getTime() >= haceUnaSemana) semana[j] += ganados[j]
      const marcar = (id: string) => {
        if (!logros[id][j]) logros[id][j] = f.cuando
      }
      for (const l of LOGROS) if (consigueEn(l.id, f, j)) marcar(l.id)
      if (racha[j] >= 3) marcar('racha3')
      if (racha[j] >= 5) marcar('racha5')
      if (jugadas[j] >= 50) marcar('veterano')
      if (ganadosPorJuego[j].size === juegos.size) marcar('todoterreno')
    }
    porPartida[k] = ganados
  }
  return { puntos, semana, nivel: [nivelDe(puntos[0]), nivelDe(puntos[1])], logros, porPartida }
}

/** Los logros que tiene `despues` y no tenía `antes`, por jugador */
export function logrosNuevos(antes: Puntuacion, despues: Puntuacion): [string[], string[]] {
  const r: [string[], string[]] = [[], []]
  for (const l of LOGROS) for (const j of [0, 1] as Jugador[]) if (!antes.logros[l.id]?.[j] && despues.logros[l.id]?.[j]) r[j].push(l.id)
  return r
}

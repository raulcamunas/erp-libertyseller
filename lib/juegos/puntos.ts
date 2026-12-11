import { DIFICULTADES, type Dificultad, type JuegoId } from './catalogo'
import type { Jugador } from './comun'

/**
 * LOS PUNTOS, LA EXPERIENCIA, LOS NIVELES Y LOS LOGROS de la sala de juegos. Puro: todo sale de la lista de partidas terminadas, así que no hay nada
 * más que guardar y se puede recalcular cuando se quiera. Lo usan el servidor (para decir lo que se ha ganado en cada partida) y la sala.
 *
 *   · PUNTOS (la clasificación entre los dos): solo las partidas de uno contra otro. Ganar da los puntos de su juego (más largo, más puntos) y +5 desde
 *     la tercera seguida. Empatar, la mitad. Perder, 2 por jugar (rendirse, 0).
 *   · EXPERIENCIA (XP, la que sube de nivel y desbloquea la colección): los puntos de siempre MÁS lo que se gana contra la máquina, que es bastante
 *     menos (la parte `xp` de su dificultad: Fácil 20 %, Normal 35 %, Difícil 50 %; perder da 1).
 *   · NIVELES: 30, cada vez más caros (25 × (n − 1)^1,5 XP).
 *   · LOGROS: se consiguen una vez y se quedan con su fecha. Los de una sola partida cuentan contra el otro o contra la máquina en Difícil.
 */

/** Lo mínimo de una partida terminada que hace falta aquí (la fila de la clasificación) */
export interface PartidaJugada {
  juego: JuegoId
  /** El sitio que gana (contra la máquina, la máquina se sienta en el sitio del otro) */
  ganador: Jugador | null
  motivo: string
  detalle: Record<string, unknown>
  cuando: string
  /** Si fue contra la máquina: quién jugaba y en qué dificultad */
  maquina?: { humano: Jugador; dificultad: Dificultad } | null
}

export const PUNTOS_POR_VICTORIA: Record<JuegoId, number> = { brisca: 10, pumba: 10, domino: 15, damas: 20, poker: 20, ajedrez: 30 }
export const PUNTOS_POR_JUGAR = 2
export const PLUS_DE_RACHA = 5
export const XP_POR_JUGAR_CONTRA_LA_MAQUINA = 1

/** Lo que da una partida contra la máquina */
export function xpContraLaMaquina(juego: JuegoId, dificultad: Dificultad, como: 'gana' | 'empata' | 'pierde', rendicion = false): number {
  const factor = DIFICULTADES.find((d) => d.id === dificultad)?.xp ?? 0.2
  const base = PUNTOS_POR_VICTORIA[juego] ?? 10
  if (como === 'gana') return Math.max(1, Math.round(base * factor))
  if (como === 'empata') return Math.max(1, Math.round((base * factor) / 2))
  return rendicion ? 0 : XP_POR_JUGAR_CONTRA_LA_MAQUINA
}

export const NIVEL_MAXIMO = 30
/** La experiencia con la que se llega al nivel `n` */
export const xpDelNivel = (n: number): number => (n <= 1 ? 0 : Math.round((25 * Math.pow(Math.min(n, NIVEL_MAXIMO) - 1, 1.5)) / 5) * 5)
/** El rango de cada tramo de niveles */
const RANGOS: readonly [number, string][] = [
  [1, 'Novato'],
  [3, 'Aprendiz'],
  [5, 'Aficionado'],
  [7, 'Habitual'],
  [10, 'Tahúr'],
  [13, 'Veterano'],
  [16, 'Maestro'],
  [20, 'Gran maestro'],
  [24, 'Leyenda'],
  [28, 'Mito'],
]
export const rangoDelNivel = (n: number): string => [...RANGOS].reverse().find(([desde]) => n >= desde)?.[1] ?? 'Novato'

export interface Nivel {
  /** Desde 1 */
  n: number
  nombre: string
  /** La experiencia de este nivel y la del siguiente (null en el último) */
  desde: number
  hasta: number | null
  /** De 0 a 1, lo recorrido hacia el siguiente */
  avance: number
}

export function nivelDe(xp: number): Nivel {
  let n = 1
  while (n < NIVEL_MAXIMO && xp >= xpDelNivel(n + 1)) n++
  const desde = xpDelNivel(n)
  const hasta = n < NIVEL_MAXIMO ? xpDelNivel(n + 1) : null
  return { n, nombre: rangoDelNivel(n), desde, hasta, avance: hasta === null ? 1 : Math.min(1, Math.max(0, (xp - desde) / (hasta - desde))) }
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
  { id: 'racha3', nombre: 'En racha', texto: 'Gana 3 partidas seguidas al otro', icono: 'Flame' },
  { id: 'racha5', nombre: 'Imparable', texto: 'Gana 5 partidas seguidas al otro', icono: 'Zap' },
  { id: 'todoterreno', nombre: 'Todoterreno', texto: 'Gana al otro al menos una vez a cada juego', icono: 'Medal' },
  { id: 'mate', nombre: 'Jaque mate', texto: 'Gana una partida de ajedrez con mate', icono: 'Castle' },
  { id: 'fulminante', nombre: 'Fulminante', texto: 'Da mate en 25 jugadas o menos', icono: 'Swords' },
  { id: 'limpio', nombre: 'Sin un rasguño', texto: 'Gana a las damas perdiendo 3 piezas o menos', icono: 'ShieldCheck' },
  { id: 'paliza', nombre: 'Paliza', texto: 'Gana la brisca con 90 puntos o más', icono: 'Trophy' },
  { id: 'zapatero', nombre: 'Zapatero', texto: 'Gana al dominó sin que el otro sume un punto', icono: 'Dice5' },
  { id: 'cazador', nombre: 'Cazador', texto: 'Pilla al otro sin cantar ¡Pumba!', icono: 'Target' },
  { id: 'tiburon', nombre: 'Tiburón', texto: 'Levántate de la mesa de póker con 2.000 fichas de ganancia', icono: 'Coins' },
  { id: 'manoDeOro', nombre: 'Mano de oro', texto: 'Liga un póker o una escalera de color', icono: 'Gem' },
  { id: 'robot', nombre: 'Más listo que la máquina', texto: 'Gana a la máquina en Difícil', icono: 'Bot' },
  { id: 'sinPiedad', nombre: 'Sin piedad', texto: 'Gana a la máquina en Difícil a los seis juegos', icono: 'Cpu' },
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
/** Los logros de una sola partida (los que valen también contra la máquina en Difícil) */
const DE_UNA_PARTIDA = ['mate', 'fulminante', 'limpio', 'paliza', 'zapatero', 'cazador', 'tiburon', 'manoDeOro']

export interface Puntuacion {
  /** La clasificación entre los dos (solo uno contra otro) */
  puntos: [number, number]
  /** Los de los últimos 7 días */
  semana: [number, number]
  /** La experiencia de siempre (contra el otro y contra la máquina) */
  xp: [number, number]
  nivel: [Nivel, Nivel]
  /** Cuándo consiguió cada uno cada logro (null: aún no) */
  logros: Record<string, [string | null, string | null]>
  /** La experiencia que dio cada partida a cada uno, en el mismo orden que la lista recibida */
  porPartida: [number, number][]
  /** Las veces que cada uno ha ganado a la máquina en cada dificultad */
  contraLaMaquina: [Record<Dificultad, number>, Record<Dificultad, number>]
}

const esContraLaMaquina = (f: PartidaJugada): f is PartidaJugada & { maquina: { humano: Jugador; dificultad: Dificultad } } => Boolean(f.maquina)

/** Las cuentas de toda la clasificación. `filas` como la guarda la sala: la más reciente primero */
export function puntuar(filas: readonly PartidaJugada[], ahora = Date.now()): Puntuacion {
  const puntos: [number, number] = [0, 0]
  const semana: [number, number] = [0, 0]
  const xp: [number, number] = [0, 0]
  const logros: Record<string, [string | null, string | null]> = Object.fromEntries(LOGROS.map((l) => [l.id, [null, null]]))
  const racha: [number, number] = [0, 0]
  const jugadas: [number, number] = [0, 0]
  const ganadosPorJuego: [Set<JuegoId>, Set<JuegoId>] = [new Set(), new Set()]
  const dificilesGanados: [Set<JuegoId>, Set<JuegoId>] = [new Set(), new Set()]
  const contraLaMaquina: Puntuacion['contraLaMaquina'] = [
    { facil: 0, normal: 0, dificil: 0 },
    { facil: 0, normal: 0, dificil: 0 },
  ]
  const porPartida: [number, number][] = new Array(filas.length)
  const juegos = new Set<JuegoId>(Object.keys(PUNTOS_POR_VICTORIA) as JuegoId[])
  const haceUnaSemana = ahora - 7 * 24 * 3600 * 1000

  for (let k = filas.length - 1; k >= 0; k--) {
    const f = filas[k]
    const rendicion = f.detalle.rendicion === true
    const ganados: [number, number] = [0, 0]
    const marcar = (id: string, j: Jugador) => {
      if (!logros[id][j]) logros[id][j] = f.cuando
    }

    if (esContraLaMaquina(f)) {
      const j = f.maquina.humano
      const como = f.ganador === null ? 'empata' : f.ganador === j ? 'gana' : 'pierde'
      ganados[j] = xpContraLaMaquina(f.juego, f.maquina.dificultad, como, rendicion)
      xp[j] += ganados[j]
      jugadas[j]++
      if (como === 'gana') {
        contraLaMaquina[j][f.maquina.dificultad]++
        marcar('primera', j)
        if (f.maquina.dificultad === 'dificil') {
          dificilesGanados[j].add(f.juego)
          marcar('robot', j)
          if (dificilesGanados[j].size === juegos.size) marcar('sinPiedad', j)
        }
      }
      if (f.maquina.dificultad === 'dificil') for (const id of DE_UNA_PARTIDA) if (consigueEn(id, f, j)) marcar(id, j)
      if (jugadas[j] >= 50) marcar('veterano', j)
      porPartida[k] = ganados
      continue
    }

    const base = PUNTOS_POR_VICTORIA[f.juego] ?? 10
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
      xp[j] += ganados[j]
      if (new Date(f.cuando).getTime() >= haceUnaSemana) semana[j] += ganados[j]
      for (const l of LOGROS) if (consigueEn(l.id, f, j)) marcar(l.id, j)
      if (racha[j] >= 3) marcar('racha3', j)
      if (racha[j] >= 5) marcar('racha5', j)
      if (jugadas[j] >= 50) marcar('veterano', j)
      if (ganadosPorJuego[j].size === juegos.size) marcar('todoterreno', j)
    }
    porPartida[k] = ganados
  }
  return { puntos, semana, xp, nivel: [nivelDe(xp[0]), nivelDe(xp[1])], logros, porPartida, contraLaMaquina }
}

/** Los logros que tiene `despues` y no tenía `antes`, por jugador */
export function logrosNuevos(antes: Puntuacion, despues: Puntuacion): [string[], string[]] {
  const r: [string[], string[]] = [[], []]
  for (const l of LOGROS) for (const j of [0, 1] as Jugador[]) if (!antes.logros[l.id]?.[j] && despues.logros[l.id]?.[j]) r[j].push(l.id)
  return r
}

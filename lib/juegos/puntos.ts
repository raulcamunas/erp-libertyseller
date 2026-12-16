import { DIFICULTADES, juegosQueHabia, type Dificultad, type JuegoId } from './catalogo'
import type { Asiento } from './comun'
import type { Persona } from './jugadores'

/**
 * LOS PUNTOS, LA EXPERIENCIA, LOS NIVELES Y LOS LOGROS de la sala de juegos. Puro: todo sale de la lista de partidas terminadas, así que no hay nada
 * más que guardar y se puede recalcular cuando se quiera. Lo usan el servidor (para decir lo que se ha ganado en cada partida) y la sala.
 *
 *   · PUNTOS (la clasificación): solo las partidas con DOS PERSONAS O MÁS en la mesa (las máquinas que se sienten no cuentan, pero se puede perder
 *     contra ellas). Ganar da los puntos de su juego (más largo, más puntos), con un 50 % más por cada sitio pasado de dos (a cuatro, el doble), y +5
 *     desde la tercera seguida. Empatar, la mitad. Perder, 2 por jugar (rendirse, 0).
 *   · EXPERIENCIA (XP, la que sube de nivel y desbloquea la colección): los puntos de siempre MÁS lo que se gana jugando solo contra la máquina, que
 *     es bastante menos (la parte `xp` de la dificultad más dura de la mesa: Fácil 20 %, Normal 35 %, Difícil 50 %; perder da 1).
 *   · NIVELES: 30, cada vez más caros (25 × (n − 1)^1,5 XP).
 *   · LOGROS: se consiguen una vez y se quedan con su fecha. Los de una sola partida cuentan contra otra persona o contra la máquina en Difícil.
 *
 * Todo va por PERSONA (0 Raúl, 1 Mario, 2… jugadores.ts); lo de cada partida, por SITIO de la mesa.
 */

/** Quién se sienta en un sitio de la mesa: una persona de la sala o la máquina en una dificultad */
export type Sitio = { persona: Persona } | { maquina: Dificultad }
export const esPersona = (s: Sitio | undefined): s is { persona: Persona } => Boolean(s && 'persona' in s)
export const esMaquina = (s: Sitio | undefined): s is { maquina: Dificultad } => Boolean(s && 'maquina' in s)
const ORDEN_DIFICULTAD: Record<Dificultad, number> = { facil: 0, normal: 1, dificil: 2 }
/** La dificultad más dura de las máquinas de la mesa (null: no hay) */
export function dificultadDeLaMesa(sitios: readonly Sitio[]): Dificultad | null {
  let d: Dificultad | null = null
  for (const s of sitios) if (esMaquina(s) && (d === null || ORDEN_DIFICULTAD[s.maquina] > ORDEN_DIFICULTAD[d])) d = s.maquina
  return d
}
/** Los sitios con persona */
export const sitiosConPersona = (sitios: readonly Sitio[]): Asiento[] => sitios.flatMap((s, i) => (esPersona(s) ? [i] : []))

/** Lo mínimo de una partida terminada que hace falta aquí (la fila de la clasificación) */
export interface PartidaJugada {
  juego: JuegoId
  /** Quién se sentaba en cada sitio */
  sitios: Sitio[]
  /** El sitio que gana; null es empate (o tablas) */
  ganador: Asiento | null
  motivo: string
  detalle: Record<string, unknown>
  cuando: string
  /** La clave de la mesa en que se jugó (el marcador de cada mesa) */
  mesa: string
}

export const PUNTOS_POR_VICTORIA: Record<JuegoId, number> = { brisca: 10, pumba: 10, poo: 15, domino: 15, damas: 20, poker: 20, ajedrez: 30 }
export const PUNTOS_POR_JUGAR = 2
export const PLUS_DE_RACHA = 5
export const XP_POR_JUGAR_CONTRA_LA_MAQUINA = 1

/** Lo que vale ganar según cuántos se sientan: a dos, lo de siempre; cada sitio más, un 50 % más */
export const factorDeMesa = (asientos: number) => 1 + 0.5 * Math.max(0, asientos - 2)
export const puntosPorGanar = (juego: JuegoId, asientos = 2) => Math.round((PUNTOS_POR_VICTORIA[juego] ?? 10) * factorDeMesa(asientos))

/**
 * A más de dos con puestos (el Pumba: el primero gana y los demás siguen): lo que se lleva el que queda `puesto` (2.º, 3.º…) de `acaban`. El último,
 * lo de jugar; entre medias, de la mitad de lo de ganar hacia abajo. Ej. Pumba a 6 (ganar 30): 15, 11, 8, 4 y 2
 */
export function puntosPorPuesto(base: number, puesto: number, acaban: number, minimo = PUNTOS_POR_JUGAR): number {
  if (puesto <= 1) return base
  if (puesto >= acaban || acaban <= 2) return minimo
  return Math.max(minimo, Math.round((base * 0.5 * (acaban - puesto)) / (acaban - 2)))
}
/** El puesto de cada sitio (1 el que gana; null si lo dejó), si la partida los tiene y es de más de dos */
function puestosDe(f: PartidaJugada): (number | null)[] | null {
  const x = f.detalle.puestos
  if (!Array.isArray(x) || f.sitios.length <= 2) return null
  return f.sitios.map((_, i) => (typeof x[i] === 'number' && x[i] >= 1 ? (x[i] as number) : null))
}

/** Lo que da una partida de una persona sola contra la máquina (o varias máquinas: `asientos`) */
export function xpContraLaMaquina(juego: JuegoId, dificultad: Dificultad, como: 'gana' | 'empata' | 'pierde', rendicion = false, asientos = 2): number {
  const factor = DIFICULTADES.find((d) => d.id === dificultad)?.xp ?? 0.2
  const base = puntosPorGanar(juego, asientos)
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
  { id: 'racha3', nombre: 'En racha', texto: 'Gana 3 partidas seguidas contra otras personas', icono: 'Flame' },
  { id: 'racha5', nombre: 'Imparable', texto: 'Gana 5 partidas seguidas contra otras personas', icono: 'Zap' },
  { id: 'todoterreno', nombre: 'Todoterreno', texto: 'Gana contra otras personas al menos una vez a cada juego', icono: 'Medal' },
  { id: 'mate', nombre: 'Jaque mate', texto: 'Gana una partida de ajedrez con mate', icono: 'Castle' },
  { id: 'fulminante', nombre: 'Fulminante', texto: 'Da mate en 25 jugadas o menos', icono: 'Swords' },
  { id: 'limpio', nombre: 'Sin un rasguño', texto: 'Gana a las damas perdiendo 3 piezas o menos', icono: 'ShieldCheck' },
  { id: 'paliza', nombre: 'Paliza', texto: 'Gana la brisca con 90 puntos o más', icono: 'Trophy' },
  { id: 'zapatero', nombre: 'Zapatero', texto: 'Gana al dominó sin que nadie más sume un punto', icono: 'Dice5' },
  { id: 'cazador', nombre: 'Cazador', texto: 'Pilla a alguien sin cantar ¡Pumba!', icono: 'Target' },
  { id: 'tiburon', nombre: 'Tiburón', texto: 'Levántate de la mesa de póker con 2.000 fichas de ganancia', icono: 'Coins' },
  { id: 'manoDeOro', nombre: 'Mano de oro', texto: 'Liga un póker o una escalera de color', icono: 'Gem' },
  { id: 'robot', nombre: 'Más listo que la máquina', texto: 'Gana a la máquina en Difícil', icono: 'Bot' },
  { id: 'sinPiedad', nombre: 'Sin piedad', texto: 'Gana a la máquina en Difícil a todos los juegos', icono: 'Cpu' },
  { id: 'veterano', nombre: 'Veterano', texto: 'Juega 50 partidas', icono: 'Crown' },
]

const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null)
const deSitio = (x: unknown, i: Asiento): number | null => (Array.isArray(x) ? num(x[i]) : null)

/** Si en la partida `f` el sitio `i` consigue el logro (los que dependen de una sola partida) */
function consigueEn(id: string, f: PartidaJugada, i: Asiento): boolean {
  const gana = f.ganador === i
  switch (id) {
    case 'primera':
      return gana
    case 'mate':
      return gana && f.juego === 'ajedrez' && f.motivo === 'Jaque mate'
    case 'fulminante':
      return gana && f.juego === 'ajedrez' && f.motivo === 'Jaque mate' && (num(f.detalle.jugadas) ?? 999) <= 50
    case 'limpio':
      return gana && f.juego === 'damas' && (deSitio(f.detalle.perdidas, i) ?? 99) <= 3
    case 'paliza':
      return gana && f.juego === 'brisca' && (deSitio(f.detalle.puntos, i) ?? 0) >= 90
    case 'zapatero':
      return gana && f.juego === 'domino' && f.sitios.every((_, k) => k === i || deSitio(f.detalle.puntos, k) === 0)
    case 'cazador':
      return f.juego === 'pumba' && (deSitio(f.detalle.cazadas, i) ?? 0) >= 1
    case 'tiburon':
      return f.juego === 'poker' && (deSitio(f.detalle.neto, i) ?? 0) >= 2000
    case 'manoDeOro':
      return f.juego === 'poker' && (deSitio(f.detalle.mejor, i) ?? -1) >= 7
    default:
      return false
  }
}
/** Los logros de una sola partida (los que valen también contra la máquina en Difícil) */
const DE_UNA_PARTIDA = ['mate', 'fulminante', 'limpio', 'paliza', 'zapatero', 'cazador', 'tiburon', 'manoDeOro']

export interface Puntuacion {
  /** La clasificación (solo las partidas con dos personas o más), por persona */
  puntos: number[]
  /** Los de los últimos 7 días */
  semana: number[]
  /** La experiencia de siempre (contra personas y contra la máquina) */
  xp: number[]
  nivel: Nivel[]
  /** Cuándo consiguió cada persona cada logro (null: aún no) */
  logros: Record<string, (string | null)[]>
  /** La experiencia que dio cada partida a cada SITIO de su mesa, en el mismo orden que la lista recibida */
  porPartida: number[][]
  /** Las veces que cada persona ha ganado a la máquina (sola contra ella) en cada dificultad */
  contraLaMaquina: Record<Dificultad, number>[]
}

/** Los sitios que se rindieron: `detalle.rendidos` o, en las de dos de antes, el que perdió con `detalle.rendicion` */
function rendidosDe(f: PartidaJugada): Set<Asiento> {
  const r = f.detalle.rendidos
  if (Array.isArray(r)) return new Set(r.filter((x): x is number => typeof x === 'number'))
  if (f.detalle.rendicion === true) return new Set(f.sitios.flatMap((_, i) => (i !== f.ganador ? [i] : [])))
  return new Set()
}

/** Cuántas personas hay en la clasificación: las que se digan o las que salgan en las partidas */
function cuantasPersonas(filas: readonly PartidaJugada[], minimo: number): number {
  let n = Math.max(2, minimo)
  for (const f of filas) for (const s of f.sitios) if (esPersona(s) && s.persona + 1 > n) n = s.persona + 1
  return n
}

/** Las cuentas de toda la clasificación. `filas` como la guarda la sala: la más reciente primero. `personas`: cuántas hay (como mínimo) */
export function puntuar(filas: readonly PartidaJugada[], personas = 2, ahora = Date.now()): Puntuacion {
  const n = cuantasPersonas(filas, personas)
  const ceros = () => new Array<number>(n).fill(0)
  const puntos = ceros()
  const semana = ceros()
  const xp = ceros()
  const logros: Record<string, (string | null)[]> = Object.fromEntries(LOGROS.map((l) => [l.id, new Array<string | null>(n).fill(null)]))
  const racha = ceros()
  const jugadas = ceros()
  const ganadosPorJuego = Array.from({ length: n }, () => new Set<JuegoId>())
  const dificilesGanados = Array.from({ length: n }, () => new Set<JuegoId>())
  const contraLaMaquina: Puntuacion['contraLaMaquina'] = Array.from({ length: n }, () => ({ facil: 0, normal: 0, dificil: 0 }))
  const porPartida: number[][] = new Array(filas.length)
  const haceUnaSemana = ahora - 7 * 24 * 3600 * 1000

  for (let k = filas.length - 1; k >= 0; k--) {
    const f = filas[k]
    const rendidos = rendidosDe(f)
    const ganados = new Array<number>(f.sitios.length).fill(0)
    const marcar = (id: string, p: Persona) => {
      if (!logros[id][p]) logros[id][p] = f.cuando
    }
    const conPersona = sitiosConPersona(f.sitios)

    if (conPersona.length === 1) {
      // Una persona sola contra la máquina (o varias)
      const i = conPersona[0]
      const p = (f.sitios[i] as { persona: Persona }).persona
      const d = dificultadDeLaMesa(f.sitios) ?? 'facil'
      const como = f.ganador === null ? 'empata' : f.ganador === i ? 'gana' : 'pierde'
      ganados[i] = xpContraLaMaquina(f.juego, d, como, rendidos.has(i), f.sitios.length)
      // Contra varias máquinas, quedar 2.º o 3.º también da algo (lo de ganar, por puesto)
      const puestosSolo = puestosDe(f)
      const miPuesto = puestosSolo?.[i]
      if (como === 'pierde' && !rendidos.has(i) && miPuesto && puestosSolo) {
        const acaban = puestosSolo.filter((x) => x !== null).length
        ganados[i] = puntosPorPuesto(xpContraLaMaquina(f.juego, d, 'gana', false, f.sitios.length), miPuesto, acaban, XP_POR_JUGAR_CONTRA_LA_MAQUINA)
      }
      xp[p] += ganados[i]
      jugadas[p]++
      if (como === 'gana') {
        contraLaMaquina[p][d]++
        marcar('primera', p)
        if (d === 'dificil') {
          dificilesGanados[p].add(f.juego)
          marcar('robot', p)
          if (dificilesGanados[p].size >= juegosQueHabia(f.cuando)) marcar('sinPiedad', p)
        }
      }
      if (d === 'dificil') for (const id of DE_UNA_PARTIDA) if (consigueEn(id, f, i)) marcar(id, p)
      if (jugadas[p] >= 50) marcar('veterano', p)
      porPartida[k] = ganados
      continue
    }
    if (conPersona.length === 0) {
      porPartida[k] = ganados
      continue
    }

    // Dos personas o más: cuenta para la clasificación
    const base = puntosPorGanar(f.juego, f.sitios.length)
    const puestos = puestosDe(f)
    const acaban = puestos ? puestos.filter((x) => x !== null).length : 0
    for (const i of conPersona) {
      const p = (f.sitios[i] as { persona: Persona }).persona
      jugadas[p]++
      if (f.ganador === null) {
        racha[p] = 0
        // Sin ganador: la mitad a cada uno, menos al que lo ha dejado
        ganados[i] = rendidos.has(i) ? 0 : Math.floor(base / 2)
      } else if (f.ganador === i) {
        racha[p]++
        ganados[i] = base + (racha[p] >= 3 ? PLUS_DE_RACHA : 0)
        ganadosPorJuego[p].add(f.juego)
      } else {
        racha[p] = 0
        const puesto = puestos?.[i]
        ganados[i] = rendidos.has(i) ? 0 : puesto ? puntosPorPuesto(base, puesto, acaban) : PUNTOS_POR_JUGAR
      }
      puntos[p] += ganados[i]
      xp[p] += ganados[i]
      if (new Date(f.cuando).getTime() >= haceUnaSemana) semana[p] += ganados[i]
      for (const l of LOGROS) if (consigueEn(l.id, f, i)) marcar(l.id, p)
      if (racha[p] >= 3) marcar('racha3', p)
      if (racha[p] >= 5) marcar('racha5', p)
      if (jugadas[p] >= 50) marcar('veterano', p)
      if (ganadosPorJuego[p].size >= juegosQueHabia(f.cuando)) marcar('todoterreno', p)
    }
    porPartida[k] = ganados
  }
  return { puntos, semana, xp, nivel: xp.map(nivelDe), logros, porPartida, contraLaMaquina }
}

/** Los logros que tiene `despues` y no tenía `antes`, por persona */
export function logrosNuevos(antes: Puntuacion, despues: Puntuacion): string[][] {
  const r: string[][] = despues.xp.map(() => [])
  for (const l of LOGROS) for (let p = 0; p < r.length; p++) if (!antes.logros[l.id]?.[p] && despues.logros[l.id]?.[p]) r[p].push(l.id)
  return r
}

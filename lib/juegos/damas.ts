import { copiar, otro, type Final, type Hecho, type Jugador, type Reglas } from './comun'

/**
 * DAMAS ESPAÑOLAS (puro; las pruebas en damas.prueba.ts).
 *
 * Tablero de 8×8, 12 piezas cada uno en las casillas oscuras de sus tres primeras filas. Empiezan las blancas. El peón avanza en diagonal una casilla
 * y come hacia delante saltando la pieza contraria si detrás está libre; al llegar al fondo se corona DAMA, que se mueve y come en diagonal a
 * cualquier distancia (vuela). Comer es obligatorio y se encadenan saltos; las piezas comidas se quitan al final y no se pueden saltar dos veces.
 * Entre varias formas de comer: la que come más piezas; a igualdad, comer con dama; a igualdad, la que come más damas. Pierde quien no puede mover
 * (sin piezas o bloqueado). Tablas de mutuo acuerdo, o solas tras SIN_AVANCE_PARA_TABLAS jugadas seguidas sin comer ni mover un peón.
 *
 * Casillas: 0–63, fila × 8 + columna, vistas desde las blancas (la fila 0 es el fondo de las negras).
 */

export interface Pieza {
  blanca: boolean
  dama: boolean
}
export type Casilla = Pieza | null
export interface Movimiento {
  /** La casilla de salida y cada casilla donde cae */
  camino: number[]
  capturas: number[]
  damasComidas: number
  conDama: boolean
}
export interface Damas {
  id: string
  /** Quién lleva las blancas (el que empieza) */
  blancas: Jugador
  tablero: Casilla[]
  turnoBlancas: boolean
  ultima: { camino: number[]; capturas: number[] } | null
  sinAvance: number
  jugadas: number
  final: Final | null
}

export const SIN_AVANCE_PARA_TABLAS = 50
const fila = (i: number) => Math.floor(i / 8)
const col = (i: number) => i % 8
const casilla = (f: number, c: number) => f * 8 + c
const dentro = (f: number, c: number) => f >= 0 && f < 8 && c >= 0 && c < 8
export const esOscura = (i: number) => (fila(i) + col(i)) % 2 === 1
const DIAGONALES: readonly [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
]

export function tableroInicial(): Casilla[] {
  return Array.from({ length: 64 }, (_, i) => (!esOscura(i) ? null : fila(i) <= 2 ? { blanca: false, dama: false } : fila(i) >= 5 ? { blanca: true, dama: false } : null))
}

function capturasDesde(t: readonly Casilla[], origen: number): Movimiento[] {
  const pieza = t[origen] as Pieza
  const libre = (i: number) => i === origen || t[i] === null
  const res: Movimiento[] = []
  const dirs = pieza.dama ? DIAGONALES : DIAGONALES.filter(([df]) => df === (pieza.blanca ? -1 : 1))
  const seguir = (pos: number, camino: number[], comidas: number[]) => {
    let siguio = false
    for (const [df, dc] of dirs) {
      let f = fila(pos) + df
      let c = col(pos) + dc
      if (pieza.dama) {
        while (dentro(f, c) && libre(casilla(f, c))) {
          f += df
          c += dc
        }
      }
      if (!dentro(f, c)) continue
      const m = casilla(f, c)
      const pm = t[m]
      if (!pm || m === origen || pm.blanca === pieza.blanca || comidas.includes(m)) continue
      f += df
      c += dc
      while (dentro(f, c) && libre(casilla(f, c))) {
        const d = casilla(f, c)
        siguio = true
        seguir(d, [...camino, d], [...comidas, m])
        if (!pieza.dama) break
        f += df
        c += dc
      }
    }
    if (!siguio && comidas.length) res.push({ camino, capturas: comidas, damasComidas: comidas.filter((x) => t[x]?.dama).length, conDama: pieza.dama })
  }
  seguir(origen, [origen], [])
  return res
}

/** Las jugadas legales de un color, con las leyes de la captura ya aplicadas */
export function movimientos(t: readonly Casilla[], blancas: boolean): Movimiento[] {
  const mias = t.flatMap((p, i) => (p && p.blanca === blancas ? [i] : []))
  let caps = mias.flatMap((i) => capturasDesde(t, i))
  if (caps.length) {
    const max = Math.max(...caps.map((m) => m.capturas.length))
    caps = caps.filter((m) => m.capturas.length === max)
    if (caps.some((m) => m.conDama)) caps = caps.filter((m) => m.conDama)
    const maxDamas = Math.max(...caps.map((m) => m.damasComidas))
    caps = caps.filter((m) => m.damasComidas === maxDamas)
    const vistos = new Set<string>()
    return caps.filter((m) => {
      const k = m.camino.join(',')
      if (vistos.has(k)) return false
      vistos.add(k)
      return true
    })
  }
  const simples: Movimiento[] = []
  for (const i of mias) {
    const p = t[i] as Pieza
    const dirs = p.dama ? DIAGONALES : DIAGONALES.filter(([df]) => df === (p.blanca ? -1 : 1))
    for (const [df, dc] of dirs) {
      let f = fila(i) + df
      let c = col(i) + dc
      while (dentro(f, c) && t[casilla(f, c)] === null) {
        simples.push({ camino: [i, casilla(f, c)], capturas: [], damasComidas: 0, conDama: p.dama })
        if (!p.dama) break
        f += df
        c += dc
      }
    }
  }
  return simples
}

export function nuevaPartidaDeDamas(id: string, empieza: Jugador): Damas {
  return { id, blancas: empieza, tablero: tableroInicial(), turnoBlancas: true, ultima: null, sinAvance: 0, jugadas: 0, final: null }
}

export const jugadorConTurno = (p: Damas): Jugador => (p.turnoBlancas ? p.blancas : otro(p.blancas))

export function mover(p: Damas, j: Jugador, camino: unknown): Hecho<Damas> {
  if (p.final) return { ok: false, error: 'La partida ha terminado.' }
  if (jugadorConTurno(p) !== j) return { ok: false, error: 'No es tu turno.' }
  if (!Array.isArray(camino) || !camino.every((x) => Number.isInteger(x))) return { ok: false, error: 'Jugada no válida.' }
  const legales = movimientos(p.tablero, p.turnoBlancas)
  const m = legales.find((x) => x.camino.length === camino.length && x.camino.every((v, k) => v === camino[k]))
  if (!m) return { ok: false, error: legales.some((x) => x.capturas.length) ? 'Comer es obligatorio, y comiendo lo máximo.' : 'Ese movimiento no vale.' }
  const q = copiar(p)
  const pieza = q.tablero[m.camino[0]] as Pieza
  const destino = m.camino[m.camino.length - 1]
  q.tablero[m.camino[0]] = null
  for (const x of m.capturas) q.tablero[x] = null
  const corona = !pieza.dama && fila(destino) === (pieza.blanca ? 0 : 7)
  q.tablero[destino] = { blanca: pieza.blanca, dama: pieza.dama || corona }
  q.sinAvance = m.capturas.length || !pieza.dama ? 0 : q.sinAvance + 1
  q.ultima = { camino: m.camino, capturas: m.capturas }
  q.jugadas++
  q.turnoBlancas = !q.turnoBlancas
  const quedan = q.tablero.some((x) => x && x.blanca === q.turnoBlancas)
  // Las piezas que ha perdido cada jugador (para los logros)
  const cuantas = (blanca: boolean) => q.tablero.filter((x) => x && x.blanca === blanca).length
  const perdidas: [number, number] = q.blancas === 0 ? [12 - cuantas(true), 12 - cuantas(false)] : [12 - cuantas(false), 12 - cuantas(true)]
  const detalle = { jugadas: q.jugadas, perdidas }
  if (!quedan) q.final = { ganador: j, motivo: 'Sin piezas', detalle }
  else if (!movimientos(q.tablero, q.turnoBlancas).length) q.final = { ganador: j, motivo: 'Bloqueado', detalle }
  else if (q.sinAvance >= SIN_AVANCE_PARA_TABLAS) q.final = { ganador: null, motivo: `Tablas: ${SIN_AVANCE_PARA_TABLAS} jugadas sin comer`, detalle }
  return { ok: true, partida: q }
}

export interface VistaDamas {
  id: string
  yo: Jugador
  /** Si yo llevo las blancas */
  soyBlancas: boolean
  tablero: Casilla[]
  turno: Jugador | null
  /** Mis jugadas legales, si me toca */
  misMovimientos: Movimiento[]
  ultima: Damas['ultima']
  /** Piezas comidas por mí y por el otro */
  comidas: [number, number]
  sinAvance: number
  jugadas: number
}

export function vistaDamas(p: Damas, yo: Jugador): VistaDamas {
  const soyBlancas = p.blancas === yo
  const quedan = (blancas: boolean) => p.tablero.filter((x) => x && x.blanca === blancas).length
  const turno = p.final ? null : jugadorConTurno(p)
  return {
    id: p.id,
    yo,
    soyBlancas,
    tablero: p.tablero,
    turno,
    misMovimientos: turno === yo ? movimientos(p.tablero, p.turnoBlancas) : [],
    ultima: p.ultima,
    comidas: [12 - quedan(!soyBlancas), 12 - quedan(soyBlancas)],
    sinAvance: p.sinAvance,
    jugadas: p.jugadas,
  }
}

export const REGLAS_DAMAS: Reglas<Damas, VistaDamas> = {
  nueva: (empieza, azar) => nuevaPartidaDeDamas(`${Date.now().toString(36)}${Math.floor(azar() * 1e6).toString(36)}`, empieza),
  empezo: (p) => p.blancas,
  actuar(p, yo, c) {
    if (c.accion === 'mover') return mover(p, yo, c.camino)
    return { ok: false, error: 'Jugada no válida.' }
  },
  vista: vistaDamas,
  final: (p) => p.final,
  turno: (p) => (p.final ? null : jugadorConTurno(p)),
  tablas: true,
  ultimaJugada(p) {
    if (!p.ultima) return null
    const n = p.ultima.capturas.length
    return n ? `te ha comido ${n === 1 ? 'una pieza' : `${n} piezas`}` : 'ha movido'
  },
}

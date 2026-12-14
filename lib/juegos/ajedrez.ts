import { otro, type Final, type Hecho, type Jugador, type Reglas, comoJugador } from './comun'

/**
 * AJEDREZ, con todas las reglas (puro; las pruebas en ajedrez.prueba.ts, con los recuentos de jugadas de referencia, «perft»).
 *
 * Enroques, captura al paso, coronación (a dama por defecto), jaque mate, rey ahogado y tablas solas por material insuficiente, 50 jugadas sin
 * mover peón ni comer, o triple repetición; también de mutuo acuerdo. Sin reloj. La notación, la española: R rey, D dama, T torre, A alfil, C caballo.
 *
 * Casillas 0–63: 0 es a8 y 63 es h1 (fila × 8 + columna, de arriba abajo vistas por las blancas). Piezas como en FEN: mayúsculas las blancas.
 */

export type Color = 'w' | 'b'
export interface Posicion {
  tablero: (string | null)[]
  turno: Color
  /** Los enroques que quedan, de «KQkq» */
  enroques: string
  /** La casilla que se puede comer al paso */
  alPaso: number | null
  /** Medias jugadas desde el último peón movido o la última captura */
  medio: number
  numero: number
}
export interface JugadaA {
  de: number
  a: number
  pieza: string
  captura: string | null
  promocion: string | null
  enroque: 'corto' | 'largo' | null
  alPaso: boolean
}
export interface Ajedrez {
  id: string
  blancas: Jugador
  pos: Posicion
  historial: string[]
  /** Las posiciones por las que se ha pasado, para la triple repetición */
  claves: string[]
  ultima: { de: number; a: number } | null
  final: Final | null
}

export const FEN_INICIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const fila = (i: number) => i >> 3
const col = (i: number) => i & 7
const dentro = (f: number, c: number) => f >= 0 && f < 8 && c >= 0 && c < 8
export const colorDe = (p: string): Color => (p === p.toUpperCase() ? 'w' : 'b')
const tipo = (p: string) => p.toUpperCase()
const rival = (c: Color): Color => (c === 'w' ? 'b' : 'w')
export const nombreDeCasilla = (i: number) => `${'abcdefgh'[col(i)]}${8 - fila(i)}`
export const casillaDe = (n: string) => (8 - Number(n[1])) * 8 + 'abcdefgh'.indexOf(n[0])
const CABALLO: readonly [number, number][] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
]
const REY: readonly [number, number][] = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
]
const ALFIL: readonly [number, number][] = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
]
const TORRE: readonly [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]
/** Letras de la notación española */
export const LETRA: Record<string, string> = { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R', P: '' }

export function desdeFen(fen: string): Posicion {
  const [pos, turno, enr, ep, medio, numero] = fen.trim().split(/\s+/)
  const tablero: (string | null)[] = []
  for (const ch of pos.replace(/\//g, '')) {
    if (/\d/.test(ch)) for (let k = 0; k < Number(ch); k++) tablero.push(null)
    else tablero.push(ch)
  }
  return {
    tablero,
    turno: turno === 'b' ? 'b' : 'w',
    enroques: !enr || enr === '-' ? '' : enr,
    alPaso: !ep || ep === '-' ? null : casillaDe(ep),
    medio: Number(medio ?? 0),
    numero: Number(numero ?? 1),
  }
}

/** Si la casilla `i` la ataca alguna pieza del color `por` */
export function atacada(t: readonly (string | null)[], i: number, por: Color): boolean {
  const F = fila(i)
  const C = col(i)
  const hay = (f: number, c: number, tipos: string) => {
    if (!dentro(f, c)) return false
    const p = t[f * 8 + c]
    return !!p && colorDe(p) === por && tipos.includes(tipo(p))
  }
  const df = por === 'w' ? 1 : -1
  if (hay(F + df, C - 1, 'P') || hay(F + df, C + 1, 'P')) return true
  for (const [a, b] of CABALLO) if (hay(F + a, C + b, 'N')) return true
  for (const [a, b] of REY) if (hay(F + a, C + b, 'K')) return true
  const rayo = (dirs: readonly [number, number][], tipos: string) => {
    for (const [a, b] of dirs) {
      let f = F + a
      let c = C + b
      while (dentro(f, c)) {
        const p = t[f * 8 + c]
        if (p) {
          if (colorDe(p) === por && tipos.includes(tipo(p))) return true
          break
        }
        f += a
        c += b
      }
    }
    return false
  }
  return rayo(ALFIL, 'BQ') || rayo(TORRE, 'RQ')
}

export function enJaque(s: Posicion): boolean {
  const rey = s.tablero.indexOf(s.turno === 'w' ? 'K' : 'k')
  return rey >= 0 && atacada(s.tablero, rey, rival(s.turno))
}

function pseudo(s: Posicion): JugadaA[] {
  const t = s.tablero
  const yo = s.turno
  const res: JugadaA[] = []
  const anadir = (de: number, a: number, extra: Partial<JugadaA> = {}) => res.push({ de, a, pieza: t[de] as string, captura: t[a], promocion: null, enroque: null, alPaso: false, ...extra })
  for (let i = 0; i < 64; i++) {
    const p = t[i]
    if (!p || colorDe(p) !== yo) continue
    const F = fila(i)
    const C = col(i)
    const T = tipo(p)
    if (T === 'P') {
      const dir = yo === 'w' ? -1 : 1
      const avanzar = (a: number, extra: Partial<JugadaA> = {}) => {
        if (fila(a) === (yo === 'w' ? 0 : 7)) for (const pr of 'QRBN') anadir(i, a, { ...extra, promocion: yo === 'w' ? pr : pr.toLowerCase() })
        else anadir(i, a, extra)
      }
      if (dentro(F + dir, C) && !t[(F + dir) * 8 + C]) {
        avanzar((F + dir) * 8 + C)
        if (F === (yo === 'w' ? 6 : 1) && !t[(F + 2 * dir) * 8 + C]) anadir(i, (F + 2 * dir) * 8 + C)
      }
      for (const dc of [-1, 1]) {
        if (!dentro(F + dir, C + dc)) continue
        const a = (F + dir) * 8 + C + dc
        const q = t[a]
        if (q && colorDe(q) !== yo) avanzar(a)
        else if (!q && a === s.alPaso) anadir(i, a, { alPaso: true, captura: yo === 'w' ? 'p' : 'P' })
      }
    } else if (T === 'N' || T === 'K') {
      for (const [a, b] of T === 'N' ? CABALLO : REY) {
        if (!dentro(F + a, C + b)) continue
        const d = (F + a) * 8 + C + b
        const q = t[d]
        if (!q || colorDe(q) !== yo) anadir(i, d)
      }
      if (T === 'K') {
        const otro_ = rival(yo)
        const libres = (xs: number[]) => xs.every((x) => !t[x])
        const seguras = (xs: number[]) => xs.every((x) => !atacada(t, x, otro_))
        if (yo === 'w' && i === 60) {
          if (s.enroques.includes('K') && t[63] === 'R' && libres([61, 62]) && seguras([60, 61, 62])) anadir(60, 62, { enroque: 'corto' })
          if (s.enroques.includes('Q') && t[56] === 'R' && libres([57, 58, 59]) && seguras([60, 59, 58])) anadir(60, 58, { enroque: 'largo' })
        }
        if (yo === 'b' && i === 4) {
          if (s.enroques.includes('k') && t[7] === 'r' && libres([5, 6]) && seguras([4, 5, 6])) anadir(4, 6, { enroque: 'corto' })
          if (s.enroques.includes('q') && t[0] === 'r' && libres([1, 2, 3]) && seguras([4, 3, 2])) anadir(4, 2, { enroque: 'largo' })
        }
      }
    } else {
      const dirs = T === 'B' ? ALFIL : T === 'R' ? TORRE : [...ALFIL, ...TORRE]
      for (const [a, b] of dirs) {
        let f = F + a
        let c = C + b
        while (dentro(f, c)) {
          const d = f * 8 + c
          const q = t[d]
          if (!q) anadir(i, d)
          else {
            if (colorDe(q) !== yo) anadir(i, d)
            break
          }
          f += a
          c += b
        }
      }
    }
  }
  return res
}

export function aplicar(s: Posicion, m: JugadaA): Posicion {
  const t = [...s.tablero]
  const p = t[m.de] as string
  t[m.de] = null
  if (m.alPaso) t[m.a + (s.turno === 'w' ? 8 : -8)] = null
  t[m.a] = m.promocion ?? p
  if (m.enroque) {
    const [de, a] = m.a === 62 ? [63, 61] : m.a === 58 ? [56, 59] : m.a === 6 ? [7, 5] : [0, 3]
    t[a] = t[de]
    t[de] = null
  }
  let enroques = s.enroques
  if (p === 'K') enroques = enroques.replace(/[KQ]/g, '')
  if (p === 'k') enroques = enroques.replace(/[kq]/g, '')
  for (const [x, ch] of [
    [63, 'K'],
    [56, 'Q'],
    [7, 'k'],
    [0, 'q'],
  ] as const)
    if (m.de === x || m.a === x) enroques = enroques.replace(ch, '')
  return {
    tablero: t,
    turno: rival(s.turno),
    enroques,
    alPaso: tipo(p) === 'P' && Math.abs(m.a - m.de) === 16 ? (m.a + m.de) / 2 : null,
    medio: tipo(p) === 'P' || m.captura ? 0 : s.medio + 1,
    numero: s.turno === 'b' ? s.numero + 1 : s.numero,
  }
}

export function legales(s: Posicion): JugadaA[] {
  return pseudo(s).filter((m) => {
    const n = aplicar(s, m)
    const rey = n.tablero.indexOf(s.turno === 'w' ? 'K' : 'k')
    return rey >= 0 && !atacada(n.tablero, rey, n.turno)
  })
}

export function notacion(s: Posicion, m: JugadaA, todas: readonly JugadaA[]): string {
  let base: string
  if (m.enroque) base = m.enroque === 'corto' ? 'O-O' : 'O-O-O'
  else if (tipo(m.pieza) === 'P') base = `${m.captura ? `${'abcdefgh'[col(m.de)]}x` : ''}${nombreDeCasilla(m.a)}${m.promocion ? `=${LETRA[tipo(m.promocion)]}` : ''}`
  else {
    const otras = todas.filter((x) => x.a === m.a && x.de !== m.de && x.pieza === m.pieza)
    let aclara = ''
    if (otras.length) {
      const n = nombreDeCasilla(m.de)
      if (!otras.some((x) => col(x.de) === col(m.de))) aclara = n[0]
      else if (!otras.some((x) => fila(x.de) === fila(m.de))) aclara = n[1]
      else aclara = n
    }
    base = `${LETRA[tipo(m.pieza)]}${aclara}${m.captura ? 'x' : ''}${nombreDeCasilla(m.a)}`
  }
  const n = aplicar(s, m)
  return enJaque(n) ? `${base}${legales(n).length ? '+' : '#'}` : base
}

const claveDe = (s: Posicion) => `${s.tablero.map((x) => x ?? '.').join('')} ${s.turno} ${s.enroques} ${s.alPaso ?? '-'}`

export function materialInsuficiente(t: readonly (string | null)[]): boolean {
  const piezas = t.flatMap((x, i) => (x && tipo(x) !== 'K' ? [{ x, i }] : []))
  if (piezas.length === 0) return true
  if (piezas.length === 1 && 'NB'.includes(tipo(piezas[0].x))) return true
  const tono = (i: number) => (fila(i) + col(i)) % 2
  return piezas.every((p) => tipo(p.x) === 'B') && piezas.every((p) => tono(p.i) === tono(piezas[0].i))
}

export function nuevaPartidaDeAjedrez(id: string, blancas: Jugador): Ajedrez {
  const pos = desdeFen(FEN_INICIAL)
  return { id, blancas, pos, historial: [], claves: [claveDe(pos)], ultima: null, final: null }
}

export const jugadorConTurno = (p: Ajedrez): Jugador => (p.pos.turno === 'w' ? p.blancas : otro(p.blancas))

export function moverPieza(p: Ajedrez, j: Jugador, de: unknown, a: unknown, promocion: unknown): Hecho<Ajedrez> {
  if (p.final) return { ok: false, error: 'La partida ha terminado.' }
  if (jugadorConTurno(p) !== j) return { ok: false, error: 'No es tu turno.' }
  if (!Number.isInteger(de) || !Number.isInteger(a)) return { ok: false, error: 'Jugada no válida.' }
  const todas = legales(p.pos)
  const candidatas = todas.filter((m) => m.de === de && m.a === a)
  if (!candidatas.length) return { ok: false, error: enJaque(p.pos) ? 'Estás en jaque: esa jugada no lo para.' : 'Esa jugada no vale.' }
  const quiere = typeof promocion === 'string' && 'QRBN'.includes(promocion.toUpperCase()) ? promocion.toUpperCase() : 'Q'
  const m = candidatas.find((x) => !x.promocion || tipo(x.promocion) === quiere) ?? candidatas[0]
  const san = notacion(p.pos, m, todas)
  const pos = aplicar(p.pos, m)
  const clave = claveDe(pos)
  const claves = [...p.claves, clave]
  let final: Final | null = null
  const detalle = { jugadas: p.historial.length + 1 }
  if (!legales(pos).length) final = enJaque(pos) ? { ganador: j, motivo: 'Jaque mate', detalle } : { ganador: null, motivo: 'Rey ahogado', detalle }
  else if (materialInsuficiente(pos.tablero)) final = { ganador: null, motivo: 'Tablas por falta de material', detalle }
  else if (pos.medio >= 100) final = { ganador: null, motivo: 'Tablas: 50 jugadas sin comer ni mover peón', detalle }
  else if (claves.filter((k) => k === clave).length >= 3) final = { ganador: null, motivo: 'Tablas por triple repetición', detalle }
  return { ok: true, partida: { ...p, pos, historial: [...p.historial, san], claves, ultima: { de: m.de, a: m.a }, final } }
}

const INICIALES: Record<string, number> = { P: 8, N: 2, B: 2, R: 2, Q: 1 }
/** Lo que le falta a un color respecto a la salida (lo que le han comido) */
function comidasA(t: readonly (string | null)[], color: Color): string[] {
  const res: string[] = []
  for (const T of ['Q', 'R', 'B', 'N', 'P']) {
    const ch = color === 'w' ? T : T.toLowerCase()
    const faltan = INICIALES[T] - t.filter((x) => x === ch).length
    for (let k = 0; k < faltan; k++) res.push(ch)
  }
  return res
}

export interface VistaAjedrez {
  id: string
  yo: Jugador
  soyBlancas: boolean
  tablero: (string | null)[]
  turno: Jugador | null
  /** El color al que le toca (también al acabar: el que ha recibido el mate) */
  mueven: Color
  /** El que mueve está en jaque */
  jaque: boolean
  /** Mis jugadas legales si me toca (una por casilla de salida y llegada; `corona` si es un peón que llega al final) */
  misJugadas: { de: number; a: number; corona: boolean }[]
  ultima: { de: number; a: number } | null
  historial: string[]
  /** Piezas que yo he comido y las que me ha comido el otro */
  comidas: [string[], string[]]
}

export function vistaAjedrez(p: Ajedrez, yo: Jugador): VistaAjedrez {
  const soyBlancas = p.blancas === yo
  const turno = p.final ? null : jugadorConTurno(p)
  const vistas = new Set<string>()
  const misJugadas =
    turno === yo
      ? legales(p.pos).flatMap((m) => {
          const k = `${m.de}-${m.a}`
          if (vistas.has(k)) return []
          vistas.add(k)
          return [{ de: m.de, a: m.a, corona: m.promocion !== null }]
        })
      : []
  return {
    id: p.id,
    yo,
    soyBlancas,
    tablero: p.pos.tablero,
    turno,
    mueven: p.pos.turno,
    jaque: enJaque(p.pos),
    misJugadas,
    ultima: p.ultima,
    historial: p.historial,
    comidas: [comidasA(p.pos.tablero, soyBlancas ? 'b' : 'w'), comidasA(p.pos.tablero, soyBlancas ? 'w' : 'b')],
  }
}

export const REGLAS_AJEDREZ: Reglas<Ajedrez, VistaAjedrez> = {
  nueva: (empieza, azar) => nuevaPartidaDeAjedrez(`${Date.now().toString(36)}${Math.floor(azar() * 1e6).toString(36)}`, comoJugador(empieza)),
  empezo: (p) => p.blancas,
  actuar(p, yo, c) {
    if (c.accion === 'mover') return moverPieza(p, comoJugador(yo), c.de, c.a, c.promocion)
    return { ok: false, error: 'Jugada no válida.' }
  },
  vista: vistaAjedrez,
  final: (p) => p.final,
  turno: (p) => (p.final ? null : jugadorConTurno(p)),
  tablas: true,
  ultimaJugada: (p) => (p.historial.length ? `ha jugado ${p.historial[p.historial.length - 1]}` : null),
}

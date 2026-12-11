import type { Carta, Palo } from './brisca'
import { barajar, copiar, otro, type Contexto, type Final, type Hecho, type Jugador, type Reglas } from './comun'

/**
 * EL PUMBA A DOS, solo las reglas (puro; las pruebas en pumba.prueba.ts). El juego de quitarse cartas de toda la vida con la baraja española.
 *
 * Siete cartas a cada uno y una boca arriba. En tu turno echas una carta del mismo PALO o del mismo NÚMERO que la de arriba; si no puedes o no
 * quieres, robas una: si esa vale la puedes echar, y si no, pasas. Gana el primero que se queda sin cartas.
 *
 * Las especiales: el 2 hace robar dos al otro (y se acumula si contesta con otro 2: entonces solo puede echar un 2 o robar todo lo acumulado);
 * el 1 salta al otro y el 12 cambia el sentido (a dos, las dos cosas son volver a tirar); la sota (10) se echa sobre lo que sea y cambia el palo.
 *
 * ¡PUMBA! Quien se queda con una carta tiene que cantarlo (antes de echar la penúltima o justo después). Si no lo canta y el otro le pilla antes
 * de su siguiente jugada, roba dos.
 */

export type { Carta, Palo }
export const PALOS_P: readonly Palo[] = ['oros', 'copas', 'espadas', 'bastos']
export const NUMEROS_P: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12]
export const CARTAS_POR_MANO = 7
export const CASTIGO = 2

export const esEspecial = (c: Carta) => c.n === 1 || c.n === 2 || c.n === 10 || c.n === 12
export const mismaCarta = (a: Carta, b: Carta) => a.palo === b.palo && a.n === b.n
export const nombreDeCarta = (c: Carta): string => `${{ 1: 'el as', 10: 'la sota', 11: 'el caballo', 12: 'el rey' }[c.n] ?? `el ${c.n}`} de ${c.palo}`

export interface UltimaPumba {
  j: Jugador
  que: 'echa' | 'roba' | 'pasa' | 'canta' | 'caza'
  carta?: Carta
  /** Cartas robadas (robar, castigo de los doses o por no cantar) */
  n?: number
  /** El palo elegido con una sota */
  palo?: Palo
}

export interface Pumba {
  id: string
  empezo: Jugador
  mazo: Carta[]
  /** El montón: la de arriba es la última */
  descarte: Carta[]
  manos: [Carta[], Carta[]]
  turno: Jugador
  /** El palo que manda (el de la carta de arriba, o el que se pidió con la sota) */
  palo: Palo
  /** Cartas que tiene que robar el que tiene el turno por los doses */
  acumulado: number
  /** El que tiene el turno ya ha robado: la robada (si vale) o pasar */
  robada: Carta | null
  /** Ha cantado ¡Pumba! antes de echar la penúltima */
  cantado: [boolean, boolean]
  /** Se ha quedado con una sin cantar: el otro le puede pillar */
  sinCantar: Jugador | null
  cazadas: [number, number]
  ultima: UltimaPumba | null
  /** Cuántas jugadas lleva la partida (para las animaciones) */
  jugadas: number
  ganador: Jugador | null
}

export function baraja40(): Carta[] {
  return PALOS_P.flatMap((palo) => NUMEROS_P.map((n) => ({ palo, n })))
}

const arriba = (p: Pumba): Carta => p.descarte[p.descarte.length - 1]

/** Si `c` se puede echar ahora mismo */
export function vale(p: Pick<Pumba, 'descarte' | 'palo' | 'acumulado'>, c: Carta): boolean {
  const a = p.descarte[p.descarte.length - 1]
  if (p.acumulado > 0) return c.n === 2
  return c.n === 10 || c.palo === p.palo || c.n === a.n
}

/** Roba `n` cartas para `j`: si el mazo se acaba, se baraja el montón menos la de arriba */
function robar(q: Pumba, j: Jugador, n: number, azar: () => number): Carta[] {
  const robadas: Carta[] = []
  for (let i = 0; i < n; i++) {
    if (!q.mazo.length && q.descarte.length > 1) {
      const encima = q.descarte.pop() as Carta
      q.mazo = barajar(q.descarte, azar)
      q.descarte = [encima]
    }
    const c = q.mazo.shift()
    if (!c) break
    q.manos[j].push(c)
    robadas.push(c)
  }
  return robadas
}

export function nuevaPartidaDePumba(id: string, empieza: Jugador, azar: () => number): Pumba {
  const mazo = barajar(baraja40(), azar)
  const manos: [Carta[], Carta[]] = [[], []]
  for (let i = 0; i < CARTAS_POR_MANO * 2; i++) manos[(i % 2 === 0 ? otro(empieza) : empieza) as Jugador].push(mazo.shift() as Carta)
  // La primera de arriba, una normal: las especiales vuelven al fondo
  const k = mazo.findIndex((c) => !esEspecial(c))
  const primera = mazo.splice(k, 1)[0]
  return {
    id,
    empezo: empieza,
    mazo,
    descarte: [primera],
    manos,
    turno: empieza,
    palo: primera.palo,
    acumulado: 0,
    robada: null,
    cantado: [false, false],
    sinCantar: null,
    cazadas: [0, 0],
    ultima: null,
    jugadas: 0,
    ganador: null,
  }
}

function esPalo(x: unknown): x is Palo {
  return typeof x === 'string' && (PALOS_P as readonly string[]).includes(x)
}

export function actuarPumba(p: Pumba, j: Jugador, c: Record<string, unknown>, ctx: Pick<Contexto, 'azar'>): Hecho<Pumba> {
  if (p.ganador !== null) return { ok: false, error: 'La partida ha terminado.' }
  const o = otro(j)

  // Cantar y pillar se puede fuera de turno
  if (c.accion === 'pumba') {
    const q = copiar(p)
    if (q.sinCantar === j) q.sinCantar = null
    else if (q.turno === j && q.manos[j].length === 2 && !q.cantado[j]) q.cantado[j] = true
    else return { ok: false, error: 'Se canta con dos cartas en tu turno, o al quedarte con una.' }
    q.ultima = { j, que: 'canta' }
    q.jugadas++
    return { ok: true, partida: q }
  }
  if (c.accion === 'cazar') {
    if (p.sinCantar !== o) return { ok: false, error: 'No hay nadie a quien pillar.' }
    const q = copiar(p)
    const n = robar(q, o, CASTIGO, ctx.azar).length
    q.sinCantar = null
    q.cazadas[j]++
    q.ultima = { j, que: 'caza', n }
    q.jugadas++
    return { ok: true, partida: q }
  }

  if (p.turno !== j) return { ok: false, error: 'No es tu turno.' }
  const q = copiar(p)
  // Al jugar el otro, ya no se le puede pillar al que se quedó con una sin cantar
  if (q.sinCantar === o) q.sinCantar = null

  switch (c.accion) {
    case 'echar': {
      const carta = c.carta as Partial<Carta> | undefined
      const i = q.manos[j].findIndex((x) => x.palo === carta?.palo && x.n === carta?.n)
      if (i < 0) return { ok: false, error: 'No tienes esa carta.' }
      const x = q.manos[j][i]
      if (q.robada && !mismaCarta(q.robada, x)) return { ok: false, error: 'Después de robar solo puedes echar la robada (o pasar).' }
      if (!vale(q, x)) return { ok: false, error: q.acumulado ? `Echa un 2 o roba ${q.acumulado}.` : 'Esa carta no vale: mismo palo o mismo número (o una sota).' }
      q.manos[j].splice(i, 1)
      q.descarte.push(x)
      q.palo = x.n === 10 && esPalo(c.palo) ? c.palo : x.palo
      q.robada = null
      q.jugadas++
      q.ultima = { j, que: 'echa', carta: x, palo: x.n === 10 ? q.palo : undefined }
      if (!q.manos[j].length) {
        q.ganador = j
        return { ok: true, partida: q }
      }
      if (q.manos[j].length === 1 && !q.cantado[j]) q.sinCantar = j
      q.cantado[j] = false
      if (x.n === 2) q.acumulado += CASTIGO
      // El as salta al otro y el rey cambia el sentido: a dos, vuelves a tirar
      q.turno = x.n === 1 || x.n === 12 ? j : o
      return { ok: true, partida: q }
    }
    case 'robar': {
      if (q.robada) return { ok: false, error: 'Ya has robado: echa la robada o pasa.' }
      q.cantado[j] = false
      q.jugadas++
      if (q.acumulado > 0) {
        const n = robar(q, j, q.acumulado, ctx.azar).length
        if (q.sinCantar === j) q.sinCantar = null
        q.acumulado = 0
        q.turno = o
        q.ultima = { j, que: 'roba', n }
        return { ok: true, partida: q }
      }
      const [nueva] = robar(q, j, 1, ctx.azar)
      if (q.sinCantar === j && q.manos[j].length > 1) q.sinCantar = null
      q.ultima = { j, que: 'roba', n: nueva ? 1 : 0 }
      // Si la robada no vale (o no queda nada que robar), pasa solo
      if (nueva && vale(q, nueva)) q.robada = nueva
      else q.turno = o
      return { ok: true, partida: q }
    }
    case 'pasar':
      if (!q.robada) return { ok: false, error: 'Antes de pasar hay que robar.' }
      q.robada = null
      q.turno = o
      q.jugadas++
      q.ultima = { j, que: 'pasa' }
      return { ok: true, partida: q }
    default:
      return { ok: false, error: 'Jugada no válida.' }
  }
}

// ─── Lo que ve cada uno ─────────────────────────────────────────────────────────────────────────────────────────────

const ORDEN_PALO: Record<Palo, number> = { oros: 0, copas: 1, espadas: 2, bastos: 3 }

export interface VistaPumba {
  id: string
  yo: Jugador
  miMano: Carta[]
  /** Las que puedo echar ahora (índices de `miMano`) */
  jugables: number[]
  cartasDelOtro: number
  /** Al acabar se enseñan */
  manoDelOtro: Carta[] | null
  arriba: Carta
  /** Las de debajo de la de arriba, para pintar el montón */
  debajo: Carta[]
  palo: Palo
  acumulado: number
  enMazo: number
  turno: Jugador | null
  robada: Carta | null
  puedoRobar: boolean
  puedoPasar: boolean
  puedoCantar: boolean
  puedoCazar: boolean
  cantado: [boolean, boolean]
  sinCantar: Jugador | null
  cazadas: [number, number]
  ultima: UltimaPumba | null
  jugadas: number
  ganador: Jugador | null
}

export function vistaPumba(p: Pumba, yo: Jugador): VistaPumba {
  const mia = [...p.manos[yo]].sort((a, b) => ORDEN_PALO[a.palo] - ORDEN_PALO[b.palo] || a.n - b.n)
  const miTurno = p.ganador === null && p.turno === yo
  return {
    id: p.id,
    yo,
    miMano: mia,
    jugables: miTurno ? mia.flatMap((c, i) => ((!p.robada || mismaCarta(p.robada, c)) && vale(p, c) ? [i] : [])) : [],
    cartasDelOtro: p.manos[otro(yo)].length,
    manoDelOtro: p.ganador !== null ? p.manos[otro(yo)] : null,
    arriba: arriba(p),
    debajo: p.descarte.slice(-4, -1),
    palo: p.palo,
    acumulado: p.acumulado,
    enMazo: p.mazo.length,
    turno: p.ganador === null ? p.turno : null,
    robada: miTurno ? p.robada : null,
    puedoRobar: miTurno && !p.robada,
    puedoPasar: miTurno && Boolean(p.robada),
    puedoCantar: p.ganador === null && (p.sinCantar === yo || (miTurno && p.manos[yo].length === 2 && !p.cantado[yo])),
    puedoCazar: p.ganador === null && p.sinCantar === otro(yo),
    cantado: p.cantado,
    sinCantar: p.sinCantar,
    cazadas: p.cazadas,
    ultima: p.ultima,
    jugadas: p.jugadas,
    ganador: p.ganador,
  }
}

export const REGLAS_PUMBA: Reglas<Pumba, VistaPumba> = {
  nueva: (empieza, azar) => nuevaPartidaDePumba(`${Date.now().toString(36)}${Math.floor(azar() * 1e6).toString(36)}`, empieza, azar),
  empezo: (p) => p.empezo,
  actuar: actuarPumba,
  vista: vistaPumba,
  final(p): Final | null {
    if (p.ganador === null) return null
    const n = p.manos[otro(p.ganador)].length
    return { ganador: p.ganador, motivo: `Al otro le ${n === 1 ? 'quedaba 1 carta' : `quedaban ${n} cartas`}`, detalle: { restantes: n, cazadas: p.cazadas, jugadas: p.jugadas } }
  },
  turno: (p) => (p.ganador === null ? p.turno : null),
  ultimaJugada(p) {
    const u = p.ultima
    if (!u) return null
    if (u.que === 'echa' && u.carta) return u.carta.n === 2 ? `ha echado ${nombreDeCarta(u.carta)}: te toca robar ${p.acumulado} o contestar con un 2` : `ha echado ${nombreDeCarta(u.carta)}`
    if (u.que === 'roba') return `ha robado ${u.n === 1 ? 'una carta' : `${u.n} cartas`}`
    if (u.que === 'caza') return 'te ha pillado sin cantar ¡Pumba!'
    return u.que === 'pasa' ? 'ha pasado' : '¡ha cantado Pumba!'
  },
}

import { barajar, copiar, otro, type Contexto, type Final, type Hecho, type Jugador, type Reglas, comoJugador } from './comun'

/**
 * EL PUMBA A DOS, solo las reglas (puro; las pruebas en pumba.prueba.ts). El juego de quitarse cartas de COLORES (desde el 12 dic 2026; antes era con
 * la baraja española y las partidas de entonces se pasan solas a colores con `pumbaAlDia`).
 *
 * Una baraja propia de 108: cuatro colores (rojo, azul, verde y amarillo, cada uno con su forma para no confundirlos) con un 0, dos de cada número del
 * 1 al 9, dos «Chúpate 2», dos «Salta» y dos «Vuelta»; y además cuatro «Color» y cuatro «Chúpate 4» sin color.
 *
 * Siete cartas a cada uno y una de número boca arriba. En tu turno echas una del MISMO COLOR o del MISMO NÚMERO (o símbolo) que la de arriba; las de
 * «Color» y «Chúpate 4» valen siempre y eliges el color que sigue. Si no puedes o no quieres, robas una: si esa vale la puedes echar, y si no, pasas.
 * Gana el primero que se queda sin cartas.
 *
 * «Chúpate 2»: el otro roba dos, salvo que conteste con otro «Chúpate 2» o con un «Chúpate 4» (y se acumulan). «Chúpate 4»: roba cuatro, salvo que
 * conteste con otro «Chúpate 4». «Salta» y «Vuelta»: a dos, el otro se queda sin turno y vuelves a tirar.
 *
 * ¡PUMBA! Quien se queda con una carta tiene que cantarlo (antes de echar la penúltima o justo después). Si no lo canta y el otro le pilla antes de
 * su siguiente jugada, roba dos.
 */

export type Color = 'rojo' | 'azul' | 'verde' | 'amarillo'
export type Especial = 'mas2' | 'salta' | 'vuelta' | 'color' | 'mas4'
export type Valor = number | Especial
export interface Carta {
  /** Único en la baraja (hay dos de casi todas) */
  id: string
  /** null: las de «Color» y «Chúpate 4» */
  color: Color | null
  valor: Valor
}

export const COLORES: readonly Color[] = ['rojo', 'azul', 'verde', 'amarillo']
export const CARTAS_POR_MANO = 7
export const CASTIGO = 2

export const esComodin = (c: Carta) => c.valor === 'color' || c.valor === 'mas4'
export const esEspecial = (c: Carta) => typeof c.valor !== 'number'
export const chupa = (c: Carta) => (c.valor === 'mas2' ? 2 : c.valor === 'mas4' ? 4 : 0)

const NOMBRE_VALOR: Record<Especial, string> = { mas2: 'un Chúpate 2', salta: 'un Salta', vuelta: 'una Vuelta', color: 'un Cambio de color', mas4: 'un Chúpate 4' }
export const nombreDeCarta = (c: Carta): string => (typeof c.valor === 'number' ? `el ${c.valor} ${c.color}` : `${NOMBRE_VALOR[c.valor]}${c.color ? ` ${c.color}` : ''}`)

export interface UltimaPumba {
  j: Jugador
  que: 'echa' | 'roba' | 'pasa' | 'canta' | 'caza'
  carta?: Carta
  /** Cartas robadas (robar, chuparse lo acumulado o por no cantar) */
  n?: number
  /** El color elegido con un comodín */
  color?: Color
}

export interface Pumba {
  id: string
  empezo: Jugador
  mazo: Carta[]
  /** El montón: la de arriba es la última */
  descarte: Carta[]
  manos: [Carta[], Carta[]]
  turno: Jugador
  /** El color que manda (el de la carta de arriba, o el que se pidió con un comodín) */
  color: Color
  /** Cartas que tiene que chuparse el que tiene el turno */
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

const INICIAL: Record<Color, string> = { rojo: 'r', azul: 'a', verde: 'v', amarillo: 'm' }

export function baraja(): Carta[] {
  const cartas: Carta[] = []
  for (const color of COLORES) {
    const k = INICIAL[color]
    cartas.push({ id: `${k}0`, color, valor: 0 })
    for (let n = 1; n <= 9; n++) for (const x of ['a', 'b']) cartas.push({ id: `${k}${n}${x}`, color, valor: n })
    for (const v of ['mas2', 'salta', 'vuelta'] as const) for (const x of ['a', 'b']) cartas.push({ id: `${k}-${v}-${x}`, color, valor: v })
  }
  for (let i = 0; i < 4; i++) {
    cartas.push({ id: `color-${i}`, color: null, valor: 'color' })
    cartas.push({ id: `mas4-${i}`, color: null, valor: 'mas4' })
  }
  return cartas
}

const arriba = (p: Pick<Pumba, 'descarte'>): Carta => p.descarte[p.descarte.length - 1]

/** Si `c` se puede echar ahora mismo */
export function vale(p: Pick<Pumba, 'descarte' | 'color' | 'acumulado'>, c: Carta): boolean {
  const a = arriba(p)
  // Con algo acumulado solo se contesta chupando: a un «Chúpate 2», con otro o con un 4; a un «Chúpate 4», solo con otro 4
  if (p.acumulado > 0) return c.valor === 'mas4' || (c.valor === 'mas2' && a.valor === 'mas2')
  return esComodin(c) || c.color === p.color || c.valor === a.valor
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
  const mazo = barajar(baraja(), azar)
  const manos: [Carta[], Carta[]] = [[], []]
  for (let i = 0; i < CARTAS_POR_MANO * 2; i++) manos[(i % 2 === 0 ? otro(empieza) : empieza) as Jugador].push(mazo.shift() as Carta)
  // La primera de arriba, una de número
  const k = mazo.findIndex((c) => !esEspecial(c))
  const primera = mazo.splice(k, 1)[0]
  return {
    id,
    empezo: empieza,
    mazo,
    descarte: [primera],
    manos,
    turno: empieza,
    color: primera.color as Color,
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

const esColor = (x: unknown): x is Color => typeof x === 'string' && (COLORES as readonly string[]).includes(x)
/** La carta que manda la pantalla: el id (o, por si acaso, la carta entera) */
const idDe = (x: unknown): string | null => (typeof x === 'string' ? x : x && typeof x === 'object' && typeof (x as Carta).id === 'string' ? (x as Carta).id : null)

export function actuarPumba(p: Pumba, j: Jugador, c: Record<string, unknown>, ctx: Pick<Contexto, 'azar'>): Hecho<Pumba> {
  if (p.ganador !== null) return { ok: false, error: 'La partida ha terminado.' }
  const o = otro(j)

  // Cantar y pillar se puede fuera de turno
  if (c.accion === 'pumba') {
    const q = copiar(p)
    if (q.sinCantar === j) q.sinCantar = null
    else if (q.turno === j && q.manos[j].length === 2 && !q.cantado[j]) q.cantado[j] = true
    else if (q.manos[j].length === 1) return { ok: false, error: 'Tarde: ya no se puede cantar (te han pillado o ya ha jugado el siguiente).' }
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
      const cual = idDe(c.carta)
      const i = q.manos[j].findIndex((x) => x.id === cual)
      if (i < 0) return { ok: false, error: 'No tienes esa carta.' }
      const x = q.manos[j][i]
      if (q.robada && q.robada.id !== x.id) return { ok: false, error: 'Después de robar solo puedes echar la robada (o pasar).' }
      if (!vale(q, x)) {
        if (q.acumulado) return { ok: false, error: `Contesta con un Chúpate ${arriba(q).valor === 'mas4' ? '4' : '2 o un 4'}, o chúpate ${q.acumulado}.` }
        return { ok: false, error: 'Esa carta no vale: mismo color o mismo número.' }
      }
      if (esComodin(x) && !esColor(c.color)) return { ok: false, error: 'Elige el color que sigue.' }
      q.manos[j].splice(i, 1)
      q.descarte.push(x)
      q.color = esComodin(x) ? (c.color as Color) : (x.color as Color)
      q.robada = null
      q.jugadas++
      q.ultima = { j, que: 'echa', carta: x, color: esComodin(x) ? q.color : undefined }
      if (!q.manos[j].length) {
        q.ganador = j
        return { ok: true, partida: q }
      }
      if (q.manos[j].length === 1 && !q.cantado[j]) q.sinCantar = j
      q.cantado[j] = false
      q.acumulado += chupa(x)
      // «Salta» y «Vuelta»: a dos, vuelves a tirar
      q.turno = x.valor === 'salta' || x.valor === 'vuelta' ? j : o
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

// ─── Las partidas de antes (baraja española) ────────────────────────────────────────────────────────────────────────

type CartaVieja = { palo: string; n: number }
const COLOR_DE_PALO: Record<string, Color> = { oros: 'amarillo', copas: 'rojo', espadas: 'azul', bastos: 'verde' }
const VALOR_VIEJO: Record<number, Valor> = { 1: 'salta', 2: 'mas2', 10: 'color', 11: 8, 12: 'vuelta' }

/**
 * Una partida guardada con la baraja española (antes del 12 dic 2026) se sigue jugando con colores: cada palo pasa a un color, el as a «Salta», el 2 a
 * «Chúpate 2», la sota a «Cambio de color», el caballo a un 8 y el rey a «Vuelta». Las de ahora pasan tal cual; lo que no se entiende, null.
 */
export function pumbaAlDia(x: unknown): Pumba | null {
  if (!x || typeof x !== 'object') return null
  const p = x as Record<string, unknown>
  if (esColor(p.color) && Array.isArray(p.descarte)) return x as Pumba
  if (typeof p.palo !== 'string' || !Array.isArray(p.descarte) || !Array.isArray(p.mazo) || !Array.isArray(p.manos)) return null
  let k = 0
  const nueva = (c: CartaVieja): Carta => {
    const valor = VALOR_VIEJO[c.n] ?? c.n
    return { id: `v${k++}`, color: valor === 'color' ? null : (COLOR_DE_PALO[c.palo] ?? 'rojo'), valor }
  }
  const pasar = (cs: unknown) => (Array.isArray(cs) ? (cs as CartaVieja[]).map(nueva) : [])
  const manosViejas = p.manos as CartaVieja[][]
  const manos: [Carta[], Carta[]] = [pasar(manosViejas[0]), pasar(manosViejas[1])]
  const robadaVieja = p.robada as CartaVieja | null
  const turno = (p.turno === 1 ? 1 : 0) as Jugador
  const robada = robadaVieja ? (manos[turno][(manosViejas[turno] ?? []).findIndex((c) => c.palo === robadaVieja.palo && c.n === robadaVieja.n)] ?? null) : null
  const descarte = pasar(p.descarte)
  if (!descarte.length) return null
  const u = p.ultima as (Omit<UltimaPumba, 'carta' | 'color'> & { carta?: CartaVieja; palo?: string }) | null
  return {
    id: String(p.id ?? 'x'),
    empezo: (p.empezo === 1 ? 1 : 0) as Jugador,
    mazo: pasar(p.mazo),
    descarte,
    manos,
    turno,
    color: COLOR_DE_PALO[p.palo] ?? 'rojo',
    acumulado: Number(p.acumulado) || 0,
    robada,
    cantado: (p.cantado as [boolean, boolean]) ?? [false, false],
    sinCantar: (p.sinCantar as Jugador | null) ?? null,
    cazadas: (p.cazadas as [number, number]) ?? [0, 0],
    ultima: u ? { j: u.j, que: u.que, n: u.n, carta: u.carta ? nueva(u.carta) : undefined, color: u.palo ? COLOR_DE_PALO[u.palo] : undefined } : null,
    jugadas: Number(p.jugadas) || 0,
    ganador: (p.ganador as Jugador | null) ?? null,
  }
}

// ─── Lo que ve cada uno ─────────────────────────────────────────────────────────────────────────────────────────────

const ORDEN_COLOR: Record<string, number> = { rojo: 0, azul: 1, verde: 2, amarillo: 3 }
const ORDEN_VALOR = (v: Valor) => (typeof v === 'number' ? v : { mas2: 10, salta: 11, vuelta: 12, color: 13, mas4: 14 }[v])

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
  color: Color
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
  const mia = [...p.manos[yo]].sort((a, b) => (ORDEN_COLOR[a.color ?? ''] ?? 9) - (ORDEN_COLOR[b.color ?? ''] ?? 9) || ORDEN_VALOR(a.valor) - ORDEN_VALOR(b.valor) || (a.id < b.id ? -1 : 1))
  const miTurno = p.ganador === null && p.turno === yo
  return {
    id: p.id,
    yo,
    miMano: mia,
    jugables: miTurno ? mia.flatMap((c, i) => ((!p.robada || p.robada.id === c.id) && vale(p, c) ? [i] : [])) : [],
    cartasDelOtro: p.manos[otro(yo)].length,
    manoDelOtro: p.ganador !== null ? p.manos[otro(yo)] : null,
    arriba: arriba(p),
    debajo: p.descarte.slice(-4, -1),
    color: p.color,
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
  nueva: (empieza, azar) => nuevaPartidaDePumba(`${Date.now().toString(36)}${Math.floor(azar() * 1e6).toString(36)}`, comoJugador(empieza), azar),
  empezo: (p) => p.empezo,
  actuar: actuarPumba,
  vista: vistaPumba,
  final(p): Final | null {
    if (p.ganador === null) return null
    const n = p.manos[otro(p.ganador)].length
    return { ganador: p.ganador, motivo: `Al otro le ${n === 1 ? 'quedaba 1 carta' : `quedaban ${n} cartas`}`, detalle: { restantes: n, cazadas: p.cazadas, jugadas: p.jugadas } }
  },
  turno: (p) => (p.ganador === null ? p.turno : null),
  alDia: pumbaAlDia,
  ultimaJugada(p) {
    const u = p.ultima
    if (!u) return null
    if (u.que === 'echa' && u.carta) {
      const pide = u.color ? ` y pide ${u.color}` : ''
      return chupa(u.carta) ? `ha echado ${nombreDeCarta(u.carta)}${pide}: chúpate ${p.acumulado} o contesta` : `ha echado ${nombreDeCarta(u.carta)}${pide}`
    }
    if (u.que === 'roba') return `ha robado ${u.n === 1 ? 'una carta' : `${u.n} cartas`}`
    if (u.que === 'caza') return 'te ha pillado sin cantar ¡Pumba!'
    return u.que === 'pasa' ? 'ha pasado' : '¡ha cantado Pumba!'
  },
}

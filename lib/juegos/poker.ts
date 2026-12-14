import { barajar, copiar, otro, type Contexto, type Final, type Hecho, type Jugador, type Reglas, comoJugador } from './comun'

/**
 * PÓKER TEXAS HOLD'EM MANO A MANO CON DINERO QUE SE GUARDA, solo las reglas (puro; las pruebas en poker.prueba.ts).
 *
 * Cada uno tiene su BANCA de fichas (la guarda la mesa, no estas reglas). Una SESIÓN es una mesa con unas ciegas fijas: cada uno se sienta con lo
 * que quiere de su banca (entre COMPRA_MIN y COMPRA_MAX ciegas grandes) y se juegan manos hasta que alguien se levanta; entonces los dos vuelven a la
 * banca con lo que tengan delante. Quien se queda sin fichas puede recomprar o levantarse. La sesión la gana quien se levanta con más de lo que puso.
 *
 * Cada mano: el BOTÓN pone la ciega pequeña y el otro la grande; dos cartas privadas a cada uno y cinco comunes en tres calles (flop, turn y river).
 * Antes del flop habla primero el botón; después, el otro. Sin límite: se puede subir hasta todo lo que se tiene, y como mínimo lo que subió el último
 * (o la ciega grande). Gana el bote quien no se retira o quien tiene la mejor jugada de cinco cartas entre sus dos y las cinco comunes; si empatan, se
 * reparte.
 */

export type PaloF = 'picas' | 'corazones' | 'diamantes' | 'treboles'
export interface CartaF {
  palo: PaloF
  /** 2–10, 11 jota, 12 dama, 13 rey, 14 as */
  r: number
}
/** `espera`: falta alguien por sentarse. `fin`: la mano ha acabado y se ven las cartas */
export type Fase = 'espera' | 'preflop' | 'flop' | 'turn' | 'river' | 'fin'
export interface Apunte {
  /** null: lo dice la mesa (repartir, una calle nueva) */
  j: Jugador | null
  t: string
}
export interface ResultadoDeMano {
  /** null: bote repartido */
  ganador: Jugador | null
  bote: number
  /** Se lo lleva porque el otro se retira: no se enseña nada */
  retirada: boolean
  jugadas: [string, string] | null
  mejores: [CartaF[], CartaF[]] | null
}
export interface Poker {
  id: string
  empezo: Jugador
  ciegas: [number, number]
  /** Quién está sentado a la mesa */
  sentado: [boolean, boolean]
  /** Lo que ha sacado cada uno de su banca en esta sesión (al sentarse y al recomprar) */
  compras: [number, number]
  /** Lo que ha vuelto a la banca de cada uno al levantarse */
  cobrado: [number, number]
  /** Número de mano, desde 1 (0: aún no se ha repartido ninguna) */
  mano: number
  boton: Jugador
  /** Lo que tiene cada uno delante (sin contar lo apostado en la calle) */
  fichas: [number, number]
  mazo: CartaF[]
  privadas: [CartaF[], CartaF[]]
  comunes: CartaF[]
  fase: Fase
  /** Lo apostado en la calle en curso */
  apuestas: [number, number]
  /** Lo recogido de las calles anteriores */
  bote: number
  turno: Jugador
  /** Lo mínimo que hay que subir por encima de la apuesta del otro */
  subidaMinima: number
  hablado: [boolean, boolean]
  registro: Apunte[]
  resultado: ResultadoDeMano | null
  /** La sesión ha acabado: alguien se ha levantado */
  terminada: boolean
  seLevanto: Jugador | null
  /** La mejor jugada que ha ligado cada uno en la sesión (8 escalera de color … 0 carta alta; −1 ninguna) y el bote más gordo */
  mejor: [number, number]
  boteMayor: number
  /** Cómo va cada uno (lo que tiene más lo cobrado menos lo comprado) tras cada mano, para la gráfica */
  evolucion: [number, number][]
}

export const PALOS_F: readonly PaloF[] = ['picas', 'corazones', 'diamantes', 'treboles']
/** Las mesas que se pueden abrir (ciega pequeña y grande) */
export const ESTACAS: readonly [number, number][] = [
  [5, 10],
  [10, 20],
  [25, 50],
  [50, 100],
  [100, 200],
  // Las mesas grandes (12 dic 2026: «montones de monedas»): para cuando la banca ha crecido, o con un montón de práctica gordo
  [250, 500],
  [500, 1000],
  [1000, 2000],
  [2500, 5000],
]
export const ESTACA_POR_DEFECTO = 1
/** Con cuánto se sienta uno, en ciegas grandes */
export const COMPRA_MIN = 20
export const COMPRA_MAX = 300
/** Las fichas con las que empieza la banca de cada uno */
export const BANCA_INICIAL = 10_000
/** Contra la máquina, el montón con el que empieza cada sesión (se elige al abrir la mesa; son fichas de práctica) */
export const MONTONES_PRACTICA: readonly number[] = [10_000, 50_000, 250_000, 1_000_000]
const PUNTOS_DE_EVOLUCION = 120

/** Lo que se queda a la vista el resultado de una mano antes de repartir la siguiente */
export const PAUSA_TRAS_ENSENAR_MS = 6000
export const PAUSA_TRAS_RETIRADA_MS = 2500

export const idCartaF = (c: CartaF): string => `${c.r}${c.palo[0]}`
const SINGULAR: Record<number, string> = { 2: 'dos', 3: 'tres', 4: 'cuatro', 5: 'cinco', 6: 'seis', 7: 'siete', 8: 'ocho', 9: 'nueve', 10: 'diez', 11: 'jota', 12: 'dama', 13: 'rey', 14: 'as' }
const PLURAL: Record<number, string> = {
  2: 'doses',
  3: 'treses',
  4: 'cuatros',
  5: 'cincos',
  6: 'seises',
  7: 'sietes',
  8: 'ochos',
  9: 'nueves',
  10: 'dieces',
  11: 'jotas',
  12: 'damas',
  13: 'reyes',
  14: 'ases',
}
export const letraDeRango = (r: number): string => ({ 11: 'J', 12: 'Q', 13: 'K', 14: 'A' })[r] ?? String(r)
export const compraMinima = (p: Pick<Poker, 'ciegas'>) => p.ciegas[1] * COMPRA_MIN
export const compraMaxima = (p: Pick<Poker, 'ciegas'>) => p.ciegas[1] * COMPRA_MAX
/** 2.000, 10.000, −340: siempre con el punto de los miles (es-ES no lo pone con 4 cifras y en la mesa quedaba «8000» al lado de «10.000») */
export const miles = (n: number) => {
  const r = Math.round(n)
  return `${r < 0 ? '-' : ''}${String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
}

export function baraja52(): CartaF[] {
  return PALOS_F.flatMap((palo) => Array.from({ length: 13 }, (_, i) => ({ palo, r: i + 2 })))
}

// ─── La mejor jugada ────────────────────────────────────────────────────────────────────────────────────────────────

/** El valor de cinco cartas: [categoría, desempates…]. Categorías: 8 escalera de color, 7 póker, 6 full, 5 color, 4 escalera, 3 trío, 2 doble pareja, 1 pareja, 0 carta alta */
export function valorDeCinco(cs: readonly CartaF[]): number[] {
  const rs = cs.map((c) => c.r).sort((a, b) => b - a)
  const color = cs.every((c) => c.palo === cs[0].palo)
  let escalera = 0
  if (new Set(rs).size === 5) {
    if (rs[0] - rs[4] === 4) escalera = rs[0]
    else if (rs[0] === 14 && rs[1] === 5) escalera = 5
  }
  const cuenta = new Map<number, number>()
  for (const r of rs) cuenta.set(r, (cuenta.get(r) ?? 0) + 1)
  const grupos = [...cuenta.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])
  const forma = grupos.map((g) => g[1])
  const orden = grupos.map((g) => g[0])
  if (escalera && color) return [8, escalera]
  if (forma[0] === 4) return [7, ...orden]
  if (forma[0] === 3 && forma[1] === 2) return [6, ...orden]
  if (color) return [5, ...rs]
  if (escalera) return [4, escalera]
  if (forma[0] === 3) return [3, ...orden]
  if (forma[0] === 2 && forma[1] === 2) return [2, ...orden]
  if (forma[0] === 2) return [1, ...orden]
  return [0, ...rs]
}

export function comparar(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0)
    if (d) return d
  }
  return 0
}

export function nombreDeJugada(v: readonly number[]): string {
  switch (v[0]) {
    case 8:
      return v[1] === 14 ? 'Escalera real' : `Escalera de color al ${SINGULAR[v[1]]}`
    case 7:
      return `Póker de ${PLURAL[v[1]]}`
    case 6:
      return `Full de ${PLURAL[v[1]]} y ${PLURAL[v[2]]}`
    case 5:
      return `Color al ${SINGULAR[v[1]]}`
    case 4:
      return `Escalera al ${SINGULAR[v[1]]}`
    case 3:
      return `Trío de ${PLURAL[v[1]]}`
    case 2:
      return `Doble pareja de ${PLURAL[v[1]]} y ${PLURAL[v[2]]}`
    case 1:
      return `Pareja de ${PLURAL[v[1]]}`
    default:
      return `Carta alta: ${SINGULAR[v[1]]}`
  }
}

/** La mejor jugada de cinco con las cartas que haya (de 5 a 7) */
export function mejorJugada(cartas: readonly CartaF[]): { valor: number[]; cartas: CartaF[]; nombre: string } {
  let mejor: { valor: number[]; cartas: CartaF[] } | null = null
  const n = cartas.length
  const elegir = (desde: number, cogidas: CartaF[]) => {
    if (cogidas.length === 5) {
      const v = valorDeCinco(cogidas)
      if (!mejor || comparar(v, mejor.valor) > 0) mejor = { valor: v, cartas: [...cogidas] }
      return
    }
    for (let i = desde; i <= n - (5 - cogidas.length); i++) elegir(i + 1, [...cogidas, cartas[i]])
  }
  elegir(0, [])
  const m = mejor as unknown as { valor: number[]; cartas: CartaF[] }
  return { ...m, nombre: nombreDeJugada(m.valor) }
}

// ─── La mano ────────────────────────────────────────────────────────────────────────────────────────────────────────

function poner(p: Poker, j: Jugador, n: number) {
  const c = Math.max(0, Math.min(n, p.fichas[j]))
  p.fichas[j] -= c
  p.apuestas[j] += c
  return c
}

/** Si `j` tiene que hablar: le falta igualar, o no ha hablado en esta calle y el otro aún tiene fichas con las que contestar */
function tieneQueHablar(p: Poker, j: Jugador): boolean {
  const o = otro(j)
  return p.fichas[j] > 0 && (p.apuestas[j] < p.apuestas[o] || (!p.hablado[j] && p.fichas[o] > 0))
}

const enJuego = (p: Poker) => p.fase === 'preflop' || p.fase === 'flop' || p.fase === 'turn' || p.fase === 'river'
const neto = (p: Poker, j: Jugador) => p.fichas[j] + p.apuestas[j] + p.cobrado[j] - p.compras[j]

/** Reparte una mano nueva sobre la partida `q` (ya copiada): el botón es `boton` */
function repartirMano(q: Poker, boton: Jugador, azar: () => number): Poker {
  const sb = boton
  const bb = otro(sb)
  q.mano++
  q.boton = sb
  q.mazo = barajar(baraja52(), azar)
  q.privadas = [[], []]
  q.comunes = []
  q.fase = 'preflop'
  q.apuestas = [0, 0]
  q.bote = 0
  q.turno = sb
  q.subidaMinima = q.ciegas[1]
  q.hablado = [false, false]
  q.registro = []
  q.resultado = null
  for (let i = 0; i < 4; i++) q.privadas[i % 2 === 0 ? bb : sb].push(q.mazo.shift() as CartaF)
  q.registro.push({ j: sb, t: `pone la ciega pequeña (${poner(q, sb, q.ciegas[0])})` })
  q.registro.push({ j: bb, t: `pone la ciega grande (${poner(q, bb, q.ciegas[1])})` })
  if (tieneQueHablar(q, sb)) q.turno = sb
  else if (tieneQueHablar(q, bb)) q.turno = bb
  else return cerrarCalle(q)
  return q
}

function cerrarCalle(p: Poker): Poker {
  // Lo que no se ha podido igualar vuelve a quien lo apostó
  const [a0, a1] = p.apuestas
  if (a0 !== a1) {
    const alto: Jugador = a0 > a1 ? 0 : 1
    const d = Math.abs(a0 - a1)
    p.fichas[alto] += d
    p.apuestas[alto] -= d
  }
  p.bote += p.apuestas[0] + p.apuestas[1]
  p.apuestas = [0, 0]
  p.hablado = [false, false]
  p.subidaMinima = p.ciegas[1]
  // Con alguien sin fichas ya no se habla: se sacan las comunes que falten
  if (p.fase === 'river' || p.fichas[0] === 0 || p.fichas[1] === 0) {
    while (p.comunes.length < 5) p.comunes.push(p.mazo.shift() as CartaF)
    return ensenar(p)
  }
  const nuevas = p.fase === 'preflop' ? 3 : 1
  p.fase = p.fase === 'preflop' ? 'flop' : p.fase === 'flop' ? 'turn' : 'river'
  for (let i = 0; i < nuevas; i++) p.comunes.push(p.mazo.shift() as CartaF)
  p.registro.push({ j: null, t: p.fase === 'flop' ? 'Sale el flop' : p.fase === 'turn' ? 'Sale el turn' : 'Sale el river' })
  p.turno = otro(p.boton)
  return p
}

function acabarMano(p: Poker, r: ResultadoDeMano): Poker {
  p.resultado = r
  p.fase = 'fin'
  p.boteMayor = Math.max(p.boteMayor, r.bote)
  p.evolucion = [...p.evolucion, [neto(p, 0), neto(p, 1)] as [number, number]].slice(-PUNTOS_DE_EVOLUCION)
  for (const j of [0, 1] as Jugador[]) if (p.fichas[j] === 0) p.registro.push({ j, t: 'se ha quedado sin fichas' })
  return p
}

function ensenar(p: Poker): Poker {
  const m0 = mejorJugada([...p.privadas[0], ...p.comunes])
  const m1 = mejorJugada([...p.privadas[1], ...p.comunes])
  p.mejor = [Math.max(p.mejor[0], m0.valor[0]), Math.max(p.mejor[1], m1.valor[0])]
  const c = comparar(m0.valor, m1.valor)
  const bote = p.bote
  p.bote = 0
  let ganador: Jugador | null = null
  if (c === 0) {
    // Repartido; la ficha impar, para el que no es botón
    const mitad = Math.floor(bote / 2)
    p.fichas[p.boton] += mitad
    p.fichas[otro(p.boton)] += bote - mitad
  } else {
    ganador = c > 0 ? 0 : 1
    p.fichas[ganador] += bote
  }
  return acabarMano(p, { ganador, bote, retirada: false, jugadas: [m0.nombre, m1.nombre], mejores: [m0.cartas, m1.cartas] })
}

/** `j` deja la mano en curso: el bote entero para el otro */
function dejarLaMano(q: Poker, j: Jugador, texto: string): Poker {
  const o = otro(j)
  q.registro.push({ j, t: texto })
  const bote = q.bote + q.apuestas[0] + q.apuestas[1]
  q.bote = 0
  q.apuestas = [0, 0]
  q.fichas[o] += bote
  return acabarMano(q, { ganador: o, bote, retirada: true, jugadas: null, mejores: null })
}

/** Las opciones de quien tiene el turno */
export function opcionesDe(p: Poker, j: Jugador) {
  if (!enJuego(p) || p.terminada || p.turno !== j) return null
  const o = otro(j)
  const aIgualar = Math.min(p.apuestas[o] - p.apuestas[j], p.fichas[j])
  const tope = Math.min(p.apuestas[j] + p.fichas[j], p.apuestas[o] + p.fichas[o])
  const minimo = Math.min(p.apuestas[o] + p.subidaMinima, tope)
  const puedeSubir = p.fichas[o] > 0 && tope > p.apuestas[o]
  return { pasar: aIgualar <= 0, igualar: Math.max(0, aIgualar), puedeSubir, subirMin: minimo, subirMax: tope, apuestaRival: p.apuestas[o] }
}

/** Se puede repartir: los dos sentados y con fichas, y ninguna mano en juego */
const listosParaRepartir = (p: Poker) => !p.terminada && p.sentado[0] && p.sentado[1] && p.fichas[0] > 0 && p.fichas[1] > 0 && (p.fase === 'espera' || p.fase === 'fin')

function apuesta(p: Poker, j: Jugador, c: Record<string, unknown>): Hecho<Poker> {
  if (p.fase === 'fin') return { ok: false, error: 'Se está repartiendo la siguiente mano.' }
  if (p.turno !== j) return { ok: false, error: 'No es tu turno.' }
  const op = opcionesDe(p, j)
  if (!op) return { ok: false, error: 'No es tu turno.' }
  const q = copiar(p)
  const o = otro(j)
  switch (c.accion) {
    case 'retirarse':
      if (op.pasar) return { ok: false, error: 'No hace falta retirarse: puedes pasar.' }
      return { ok: true, partida: dejarLaMano(q, j, 'se retira') }
    case 'pasar':
      if (!op.pasar) return { ok: false, error: `Para seguir tienes que igualar ${op.igualar}.` }
      q.hablado[j] = true
      q.registro.push({ j, t: 'pasa' })
      break
    case 'igualar':
      if (op.pasar) return { ok: false, error: 'No hay nada que igualar.' }
      poner(q, j, op.igualar)
      q.hablado[j] = true
      q.registro.push({ j, t: q.fichas[j] === 0 ? `iguala con todo (${q.apuestas[j]})` : 'iguala' })
      break
    case 'subir':
    case 'todo': {
      if (!op.puedeSubir) return op.pasar ? { ok: false, error: 'No se puede subir: el otro no tiene más fichas.' } : { ok: false, error: 'Solo puedes igualar o retirarte.' }
      const hasta = c.accion === 'todo' ? op.subirMax : Number(c.hasta)
      if (!Number.isInteger(hasta) || hasta < op.subirMin || hasta > op.subirMax) return { ok: false, error: `Sube entre ${op.subirMin} y ${op.subirMax}.` }
      const subida = hasta - q.apuestas[o]
      poner(q, j, hasta - q.apuestas[j])
      if (subida >= q.subidaMinima) q.subidaMinima = subida
      q.hablado[j] = true
      q.hablado[o] = false
      q.registro.push({ j, t: q.fichas[j] === 0 ? `va con todo (${hasta})` : q.apuestas[o] === 0 ? `apuesta ${hasta}` : `sube a ${hasta}` })
      break
    }
    default:
      return { ok: false, error: 'Jugada no válida.' }
  }
  if (tieneQueHablar(q, o)) q.turno = o
  else if (tieneQueHablar(q, j)) q.turno = j
  else return { ok: true, partida: cerrarCalle(q) }
  return { ok: true, partida: q }
}

function cantidadValida(p: Poker, c: unknown, banca: number): { ok: true; n: number } | { ok: false; error: string } {
  const n = Number(c)
  const min = compraMinima(p)
  const max = compraMaxima(p)
  if (!Number.isInteger(n) || n < min || n > max) return { ok: false, error: `Siéntate con entre ${miles(min)} y ${miles(max)} fichas.` }
  if (n > banca) return { ok: false, error: `No te llega: tienes ${miles(banca)} fichas en la banca.` }
  return { ok: true, n }
}

/** Sentarse (con fichas de la banca), recomprar al quedarse sin nada, levantarse o una apuesta de la mano */
export function actuarPoker(p: Poker, j: Jugador, c: Record<string, unknown>, ctx: Contexto): Hecho<Poker> {
  if (p.terminada) return { ok: false, error: 'La sesión ha terminado.' }
  switch (c.accion) {
    case 'sentarse':
    case 'recomprar': {
      if (c.accion === 'sentarse' && p.sentado[j]) return { ok: false, error: 'Ya estás sentado.' }
      if (c.accion === 'recomprar' && (!p.sentado[j] || p.fichas[j] > 0)) return { ok: false, error: 'Solo se recompra al quedarse sin fichas.' }
      if (enJuego(p)) return { ok: false, error: 'Espera a que acabe la mano.' }
      const v = cantidadValida(p, c.cantidad, ctx.banca[j])
      if (!v.ok) return v
      const q = copiar(p)
      q.sentado[j] = true
      q.compras[j] += v.n
      q.fichas[j] += v.n
      q.registro.push({ j, t: c.accion === 'sentarse' ? `se sienta con ${miles(v.n)}` : `recompra ${miles(v.n)}` })
      return { ok: true, partida: listosParaRepartir(q) ? repartirMano(q, q.mano === 0 ? q.empezo : otro(q.boton), ctx.azar) : q }
    }
    case 'levantarse':
      return levantarse(p, j)
    default:
      return apuesta(p, j, c)
  }
}

/**
 * Levantarse: si hay una mano en juego, se deja (el bote para el otro). Antes de la primera mano solo te vas tú con lo tuyo; después se acaba la sesión
 * y los dos vuelven a la banca con lo que tengan delante.
 */
export function levantarse(p: Poker, j: Jugador): Hecho<Poker> {
  if (p.terminada) return { ok: false, error: 'La sesión ha terminado.' }
  if (!p.sentado[j]) return { ok: false, error: 'No estás sentado.' }
  let q = copiar(p)
  if (enJuego(q)) q = dejarLaMano(q, j, 'se levanta y deja la mano')
  if (q.mano === 0) {
    q.cobrado[j] += q.fichas[j]
    q.fichas[j] = 0
    q.sentado[j] = false
    q.registro.push({ j, t: 'se levanta' })
    return { ok: true, partida: q }
  }
  for (const k of [0, 1] as Jugador[]) {
    q.cobrado[k] += q.fichas[k]
    q.fichas[k] = 0
    q.sentado[k] = false
  }
  q.registro.push({ j, t: 'se levanta: se acaba la sesión' })
  q.terminada = true
  q.seLevanto = j
  q.fase = 'fin'
  return { ok: true, partida: q }
}

export function nuevaSesion(id: string, empieza: Jugador, ciegas: [number, number]): Poker {
  return {
    id,
    empezo: empieza,
    ciegas,
    sentado: [false, false],
    compras: [0, 0],
    cobrado: [0, 0],
    mano: 0,
    boton: empieza,
    fichas: [0, 0],
    mazo: [],
    privadas: [[], []],
    comunes: [],
    fase: 'espera',
    apuestas: [0, 0],
    bote: 0,
    turno: empieza,
    subidaMinima: ciegas[1],
    hablado: [false, false],
    registro: [],
    resultado: null,
    terminada: false,
    seLevanto: null,
    mejor: [-1, -1],
    boteMayor: 0,
    evolucion: [],
  }
}

export function siguienteMano(p: Poker, azar: () => number): Poker {
  if (!listosParaRepartir(p) || p.fase !== 'fin') return p
  return repartirMano(copiar(p), otro(p.boton), azar)
}

/** A quién le toca: en una mano, al que habla; esperando, al que falta por sentarse o al que se ha quedado sin fichas */
export function turnoDelPoker(p: Poker): Jugador | null {
  if (p.terminada) return null
  if (enJuego(p)) return p.turno
  const falta = ([0, 1] as Jugador[]).filter((j) => !p.sentado[j] || p.fichas[j] === 0)
  // Sin nadie sentado no le toca a nadie; si falta uno, a ese
  if (falta.length === 1 && (p.sentado[0] || p.sentado[1])) return falta[0]
  return null
}

// ─── Lo que ve cada uno ─────────────────────────────────────────────────────────────────────────────────────────────

export interface VistaPoker {
  id: string
  yo: Jugador
  mano: number
  ciegas: [number, number]
  compraMin: number
  compraMax: number
  sentado: [boolean, boolean]
  boton: Jugador
  fase: Fase
  comunes: CartaF[]
  misCartas: CartaF[]
  /** Las del otro, solo cuando se enseñan */
  susCartas: CartaF[] | null
  fichas: [number, number]
  apuestas: [number, number]
  bote: number
  /** Lo que ha puesto cada uno de su banca y cómo va (lo que tiene delante + lo cobrado − lo puesto) */
  compras: [number, number]
  neto: [number, number]
  turno: Jugador | null
  opciones: ReturnType<typeof opcionesDe>
  /** Lo que llevo ahora mismo con las comunes que hay */
  miJugada: string | null
  registro: Apunte[]
  resultado: ResultadoDeMano | null
  terminada: boolean
  seLevanto: Jugador | null
  evolucion: [number, number][]
  boteMayor: number
}

export function vistaPoker(p: Poker, yo: Jugador): VistaPoker {
  const ensena = p.resultado && !p.resultado.retirada
  const mias = p.privadas[yo]
  return {
    id: p.id,
    yo,
    mano: p.mano,
    ciegas: p.ciegas,
    compraMin: compraMinima(p),
    compraMax: compraMaxima(p),
    sentado: p.sentado,
    boton: p.boton,
    fase: p.fase,
    comunes: p.comunes,
    misCartas: mias,
    susCartas: ensena ? p.privadas[otro(yo)] : null,
    fichas: p.fichas,
    apuestas: p.apuestas,
    bote: p.bote,
    compras: p.compras,
    neto: [neto(p, 0), neto(p, 1)],
    turno: turnoDelPoker(p),
    opciones: opcionesDe(p, yo),
    miJugada: p.comunes.length >= 3 && mias.length ? mejorJugada([...mias, ...p.comunes]).nombre : mias.length === 2 && mias[0].r === mias[1].r ? `Pareja de ${PLURAL[mias[0].r]}` : null,
    registro: p.registro.slice(-8),
    resultado: p.resultado,
    terminada: p.terminada,
    seLevanto: p.seLevanto,
    evolucion: p.evolucion,
    boteMayor: p.boteMayor,
  }
}

export const REGLAS_POKER: Reglas<Poker, VistaPoker> = {
  nueva(empieza, azar, opciones) {
    const i = Number(opciones?.estaca)
    const ciegas = ESTACAS[Number.isInteger(i) && i >= 0 && i < ESTACAS.length ? i : ESTACA_POR_DEFECTO]
    return nuevaSesion(`${Date.now().toString(36)}${Math.floor(azar() * 1e6).toString(36)}`, comoJugador(empieza), [ciegas[0], ciegas[1]])
  },
  empezo: (p) => p.empezo,
  actuar: actuarPoker,
  vista: vistaPoker,
  final(p): Final | null {
    if (!p.terminada) return null
    const n: [number, number] = [p.cobrado[0] - p.compras[0], p.cobrado[1] - p.compras[1]]
    const detalle = { manos: p.mano, neto: n, mejor: p.mejor, boteMayor: p.boteMayor, ciegas: p.ciegas }
    const manos = `${p.mano} ${p.mano === 1 ? 'mano' : 'manos'}`
    if (n[0] === n[1]) return { ganador: null, motivo: `Cada uno con lo suyo tras ${manos}`, detalle }
    const ganador: Jugador = n[0] > n[1] ? 0 : 1
    return { ganador, motivo: `+${miles(n[ganador])} fichas en ${manos}`, detalle }
  },
  turno: turnoDelPoker,
  pasoSolo(p) {
    if (p.fase !== 'fin' || !listosParaRepartir(p)) return null
    return { enMs: p.resultado?.retirada ? PAUSA_TRAS_RETIRADA_MS : PAUSA_TRAS_ENSENAR_MS, paso: siguienteMano }
  },
  rendirse: levantarse,
  descartable: (p) => p.mano === 0 && !p.sentado[0] && !p.sentado[1],
  banca: (a, d) => [d.cobrado[0] - a.cobrado[0] - (d.compras[0] - a.compras[0]), d.cobrado[1] - a.cobrado[1] - (d.compras[1] - a.compras[1])],
  ultimaJugada(p) {
    const u = [...p.registro].reverse().find((r) => r.j !== null)
    return u ? u.t : null
  },
}

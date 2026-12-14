import { barajar, copiar, type Asiento, type Contexto, type Final, type Hecho, type OpcionesDeNueva, type Reglas } from './comun'

/**
 * PÓKER TEXAS HOLD'EM DE 2 A 6 CON DINERO QUE SE GUARDA, solo las reglas (puro; las pruebas en poker.prueba.ts). A más de dos desde el 14 dic 2026.
 *
 * Cada uno tiene su BANCA de fichas (la guarda la mesa, no estas reglas). Una SESIÓN es una mesa con unas ciegas fijas: cada uno se sienta con lo
 * que quiere de su banca (entre COMPRA_MIN y COMPRA_MAX ciegas grandes). La primera mano se reparte cuando están todos sentados; después juega cada
 * mano quien tenga fichas delante (quien se queda sin nada puede recomprar y entra en la siguiente). Quien se levanta vuelve a la banca con lo suyo; si
 * quedan menos de dos sentados, se acaba la sesión y todos cobran. La sesión la gana quien se levanta con más ganancia.
 *
 * Cada mano: el BOTÓN va rotando; a dos, el botón pone la ciega pequeña y el otro la grande, y antes del flop habla primero el botón; a más, la pequeña
 * la pone el siguiente al botón y la grande el siguiente, y habla primero el de después de la grande. Después del flop habla primero el primero tras el
 * botón. Sin límite: se puede subir hasta todo lo que se tiene, y como mínimo lo que subió el último (o la ciega grande). Gana el bote quien queda sin
 * retirarse o quien tiene la mejor jugada de cinco cartas entre sus dos y las cinco comunes; si empatan, se reparte. Si alguien va con todo y no
 * cubre, solo gana lo que cubre (los botes secundarios son para los demás).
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
  j: Asiento | null
  t: string
}
export interface ResultadoDeMano {
  /** El único que se lleva algo; null si se reparte */
  ganador: Asiento | null
  /** Los que se llevan algo (las de antes no lo tienen) */
  ganadores?: Asiento[]
  /** Lo que se lleva cada sitio (las de antes no lo tienen) */
  cobros?: number[]
  bote: number
  /** Se lo lleva porque los demás se retiran: no se enseña nada */
  retirada: boolean
  /** La jugada de cada uno de los que enseñan (null: se retiró o no jugaba) */
  jugadas: (string | null)[] | null
  mejores: (CartaF[] | null)[] | null
}
export interface Poker {
  id: string
  empezo: Asiento
  ciegas: [number, number]
  /** Quién está sentado a la mesa (uno por sitio) */
  sentado: boolean[]
  /** Se ha levantado con la sesión empezada: ya no vuelve (las de antes no lo tienen) */
  fuera?: boolean[]
  /** Lo que ha sacado cada uno de su banca en esta sesión (al sentarse y al recomprar) */
  compras: number[]
  /** Lo que ha vuelto a la banca de cada uno al levantarse */
  cobrado: number[]
  /** Número de mano, desde 1 (0: aún no se ha repartido ninguna) */
  mano: number
  boton: Asiento
  /** Quién ha puesto la ciega pequeña y la grande en esta mano (las de antes no lo tienen) */
  posCiegas?: [Asiento, Asiento]
  /** Lo que tiene cada uno delante (sin contar lo apostado en la calle) */
  fichas: number[]
  mazo: CartaF[]
  privadas: CartaF[][]
  comunes: CartaF[]
  fase: Fase
  /** Lo apostado en la calle en curso */
  apuestas: number[]
  /** Lo que ha metido cada uno en el bote en esta mano (para los botes secundarios; las de antes no lo tienen) */
  aportado?: number[]
  /** Sigue en la mano: le han repartido y no se ha retirado (las de antes no lo tienen) */
  enMano?: boolean[]
  /** Lo recogido de las calles anteriores */
  bote: number
  turno: Asiento
  /** Lo mínimo que hay que subir por encima de la apuesta más alta */
  subidaMinima: number
  hablado: boolean[]
  registro: Apunte[]
  resultado: ResultadoDeMano | null
  /** La sesión ha acabado */
  terminada: boolean
  seLevanto: Asiento | null
  /** La mejor jugada que ha ligado cada uno en la sesión (8 escalera de color … 0 carta alta; −1 ninguna) y el bote más gordo */
  mejor: number[]
  boteMayor: number
  /** Cómo va cada uno (lo que tiene más lo cobrado menos lo comprado) tras cada mano, para la gráfica */
  evolucion: number[][]
}

export const MAXIMO_POKER = 6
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

const sitiosDe = (p: Pick<Poker, 'sentado'>): Asiento[] => p.sentado.map((_, i) => i)
const enManoDe = (p: Poker, j: Asiento) => (p.enMano ? Boolean(p.enMano[j]) : p.privadas[j]?.length > 0)
const maxApuesta = (p: Poker) => Math.max(0, ...p.apuestas)

function poner(p: Poker, j: Asiento, n: number) {
  const c = Math.max(0, Math.min(n, p.fichas[j]))
  p.fichas[j] -= c
  p.apuestas[j] += c
  if (p.aportado) p.aportado[j] += c
  return c
}

/** Si `j` tiene que hablar: sigue en la mano con fichas, y le falta igualar o no ha hablado en esta calle y alguien más tiene fichas con las que contestar */
function tieneQueHablar(p: Poker, j: Asiento): boolean {
  if (!enManoDe(p, j) || p.fichas[j] <= 0) return false
  if (p.apuestas[j] < maxApuesta(p)) return true
  return !p.hablado[j] && sitiosDe(p).some((k) => k !== j && enManoDe(p, k) && p.fichas[k] > 0)
}

/** El siguiente a `desde` (sin contarle a él hasta el final de la vuelta) que tiene que hablar, o null si ya no habla nadie */
function siguienteQueHabla(p: Poker, desde: Asiento): Asiento | null {
  const n = p.sentado.length
  for (let k = 1; k <= n; k++) {
    const s = (desde + k) % n
    if (tieneQueHablar(p, s)) return s
  }
  return null
}

const enJuego = (p: Poker) => p.fase === 'preflop' || p.fase === 'flop' || p.fase === 'turn' || p.fase === 'river'
const neto = (p: Poker, j: Asiento) => p.fichas[j] + p.apuestas[j] + p.cobrado[j] - p.compras[j]
const juegan = (p: Poker): Asiento[] => sitiosDe(p).filter((j) => p.sentado[j] && p.fichas[j] > 0)

/** Reparte una mano nueva sobre la partida `q` (ya copiada): el botón es `boton` (uno de los que juegan) */
function repartirMano(q: Poker, boton: Asiento, azar: () => number): Poker {
  const n = q.sentado.length
  const en = juegan(q)
  const sig = (s: Asiento) => {
    for (let k = 1; k <= n; k++) if (en.includes((s + k) % n)) return (s + k) % n
    return s
  }
  const sb = en.length === 2 ? boton : sig(boton)
  const bb = sig(sb)
  q.mano++
  q.boton = boton
  q.posCiegas = [sb, bb]
  q.mazo = barajar(baraja52(), azar)
  q.privadas = Array.from({ length: n }, () => [])
  q.comunes = []
  q.fase = 'preflop'
  q.apuestas = Array.from({ length: n }, () => 0)
  q.aportado = Array.from({ length: n }, () => 0)
  q.enMano = sitiosDe(q).map((j) => en.includes(j))
  q.bote = 0
  q.subidaMinima = q.ciegas[1]
  q.hablado = Array.from({ length: n }, () => false)
  q.registro = []
  q.resultado = null
  // Dos cartas a cada uno, empezando por el de después del botón
  let k = boton
  for (let i = 0; i < en.length * 2; i++) {
    k = sig(k)
    q.privadas[k].push(q.mazo.shift() as CartaF)
  }
  q.registro.push({ j: sb, t: `pone la ciega pequeña (${poner(q, sb, q.ciegas[0])})` })
  q.registro.push({ j: bb, t: `pone la ciega grande (${poner(q, bb, q.ciegas[1])})` })
  // Antes del flop: a dos habla primero el botón (la pequeña); a más, el de después de la grande
  const primero = en.length === 2 ? sb : sig(bb)
  const habla = tieneQueHablar(q, primero) ? primero : siguienteQueHabla(q, primero)
  if (habla === null) return cerrarCalle(q)
  q.turno = habla
  return q
}

function cerrarCalle(p: Poker): Poker {
  // Lo que nadie ha podido igualar vuelve a quien lo apostó
  const orden = [...p.apuestas].sort((a, b) => b - a)
  if (orden[0] > (orden[1] ?? 0)) {
    const alto = p.apuestas.indexOf(orden[0])
    const d = orden[0] - (orden[1] ?? 0)
    p.fichas[alto] += d
    p.apuestas[alto] -= d
    if (p.aportado) p.aportado[alto] -= d
  }
  p.bote += p.apuestas.reduce((t, x) => t + x, 0)
  p.apuestas = p.apuestas.map(() => 0)
  p.hablado = p.hablado.map(() => false)
  p.subidaMinima = p.ciegas[1]
  // Con uno o ninguno con fichas ya no se habla: se sacan las comunes que falten
  const conFichas = sitiosDe(p).filter((j) => enManoDe(p, j) && p.fichas[j] > 0)
  if (p.fase === 'river' || conFichas.length <= 1) {
    while (p.comunes.length < 5) p.comunes.push(p.mazo.shift() as CartaF)
    return ensenar(p)
  }
  const nuevas = p.fase === 'preflop' ? 3 : 1
  p.fase = p.fase === 'preflop' ? 'flop' : p.fase === 'flop' ? 'turn' : 'river'
  for (let i = 0; i < nuevas; i++) p.comunes.push(p.mazo.shift() as CartaF)
  p.registro.push({ j: null, t: p.fase === 'flop' ? 'Sale el flop' : p.fase === 'turn' ? 'Sale el turn' : 'Sale el river' })
  p.turno = siguienteQueHabla(p, p.boton) ?? p.boton
  return p
}

function acabarMano(p: Poker, r: ResultadoDeMano): Poker {
  p.resultado = r
  p.fase = 'fin'
  p.boteMayor = Math.max(p.boteMayor, r.bote)
  p.evolucion = [...p.evolucion, sitiosDe(p).map((j) => neto(p, j))].slice(-PUNTOS_DE_EVOLUCION)
  for (const j of sitiosDe(p)) if (p.sentado[j] && p.fichas[j] === 0 && enManoDe(p, j)) p.registro.push({ j, t: 'se ha quedado sin fichas' })
  return p
}

/**
 * Los botes: por niveles de lo que ha metido cada uno de los que siguen en la mano. Cada nivel se lo lleva la mejor jugada de entre los que han
 * llegado a él; si empatan, se reparte y la ficha que sobra va al primero después del botón.
 */
export function repartirBotes(aportado: readonly number[], vivos: readonly Asiento[], valor: (j: Asiento) => number[], boton: Asiento): number[] {
  const n = aportado.length
  const cobros = Array.from({ length: n }, () => 0)
  const niveles = [...new Set(vivos.map((j) => aportado[j]).filter((x) => x > 0))].sort((a, b) => a - b)
  const desdeBoton = (xs: Asiento[]) => [...xs].sort((a, b) => ((a - boton - 1 + n) % n) - ((b - boton - 1 + n) % n))
  let antes = 0
  let repartido = 0
  let ultimos: Asiento[] = []
  for (const nivel of niveles) {
    const bote = aportado.reduce((t, x) => t + Math.min(x, nivel) - Math.min(x, antes), 0)
    const optan = vivos.filter((j) => aportado[j] >= nivel)
    let mejores: Asiento[] = []
    for (const j of optan) {
      if (!mejores.length) mejores = [j]
      else {
        const c = comparar(valor(j), valor(mejores[0]))
        if (c > 0) mejores = [j]
        else if (c === 0) mejores.push(j)
      }
    }
    const orden = desdeBoton(mejores)
    const parte = Math.floor(bote / orden.length)
    orden.forEach((j, i) => (cobros[j] += parte + (i < bote - parte * orden.length ? 1 : 0)))
    repartido += bote
    antes = nivel
    ultimos = orden
  }
  // Lo que pudiera sobrar (no debería), al último que ganó
  const sobra = aportado.reduce((t, x) => t + x, 0) - repartido
  if (sobra > 0 && ultimos.length) cobros[ultimos[0]] += sobra
  return cobros
}

function ensenar(p: Poker): Poker {
  const n = p.sentado.length
  const vivos = sitiosDe(p).filter((j) => enManoDe(p, j))
  const jugadas = new Map(vivos.map((j) => [j, mejorJugada([...p.privadas[j], ...p.comunes])]))
  for (const [j, m] of jugadas) p.mejor[j] = Math.max(p.mejor[j] ?? -1, m.valor[0])
  // Las de antes (sin `aportado`): a dos, lo recogido es de los dos a partes iguales
  const aportado = p.aportado ?? sitiosDe(p).map((j) => (vivos.includes(j) ? p.bote / vivos.length : 0))
  const bote = p.bote
  const cobros = repartirBotes(aportado, vivos, (j) => (jugadas.get(j) as { valor: number[] }).valor, p.boton)
  p.bote = 0
  for (const j of sitiosDe(p)) p.fichas[j] += cobros[j]
  const ganadores = sitiosDe(p).filter((j) => cobros[j] > 0)
  return acabarMano(p, {
    ganador: ganadores.length === 1 ? ganadores[0] : null,
    ganadores,
    cobros,
    bote,
    retirada: false,
    jugadas: Array.from({ length: n }, (_, j) => jugadas.get(j)?.nombre ?? null),
    mejores: Array.from({ length: n }, (_, j) => jugadas.get(j)?.cartas ?? null),
  })
}

/** `j` deja la mano en curso: si solo queda uno, se lo lleva todo; si no, sigue la mano sin él */
function retirar(q: Poker, j: Asiento, texto: string): Poker {
  q.registro.push({ j, t: texto })
  if (!q.enMano) q.enMano = sitiosDe(q).map((k) => q.privadas[k]?.length > 0)
  q.enMano[j] = false
  const vivos = sitiosDe(q).filter((k) => q.enMano?.[k])
  if (vivos.length === 1) {
    const g = vivos[0]
    const bote = q.bote + q.apuestas.reduce((t, x) => t + x, 0)
    q.bote = 0
    q.apuestas = q.apuestas.map(() => 0)
    q.fichas[g] += bote
    const cobros = sitiosDe(q).map((k) => (k === g ? bote : 0))
    return acabarMano(q, { ganador: g, ganadores: [g], cobros, bote, retirada: true, jugadas: null, mejores: null })
  }
  if (q.turno === j || !tieneQueHablar(q, q.turno)) {
    const s = siguienteQueHabla(q, q.turno)
    if (s === null) return cerrarCalle(q)
    q.turno = s
  }
  return q
}

/** Las opciones de quien tiene el turno */
export function opcionesDe(p: Poker, j: Asiento) {
  if (!enJuego(p) || p.terminada || p.turno !== j || !enManoDe(p, j)) return null
  const max = maxApuesta(p)
  const otros = sitiosDe(p).filter((k) => k !== j && enManoDe(p, k))
  const aIgualar = Math.min(max - p.apuestas[j], p.fichas[j])
  const topeOtros = Math.max(0, ...otros.map((k) => p.apuestas[k] + p.fichas[k]))
  const tope = Math.min(p.apuestas[j] + p.fichas[j], topeOtros)
  const minimo = Math.min(max + p.subidaMinima, tope)
  const puedeSubir = otros.some((k) => p.fichas[k] > 0) && tope > max
  return { pasar: aIgualar <= 0, igualar: Math.max(0, aIgualar), puedeSubir, subirMin: minimo, subirMax: tope, apuestaRival: max }
}

/** Se puede repartir: sin mano en juego; la primera vez, todos sentados; después, al menos dos con fichas */
const listosParaRepartir = (p: Poker) =>
  !p.terminada && (p.fase === 'espera' || p.fase === 'fin') && juegan(p).length >= 2 && (p.mano > 0 || p.sentado.every((s, j) => s && p.fichas[j] > 0))

/** El botón de la mano siguiente: el siguiente al de ahora que juega (la primera, el que empieza o el siguiente) */
function botonSiguiente(p: Poker): Asiento {
  const n = p.sentado.length
  const en = juegan(p)
  const desde = p.mano === 0 ? p.empezo - 1 : p.boton
  for (let k = 1; k <= n; k++) if (en.includes((((desde + k) % n) + n) % n)) return (((desde + k) % n) + n) % n
  return en[0] ?? 0
}

function apuesta(p: Poker, j: Asiento, c: Record<string, unknown>): Hecho<Poker> {
  if (p.fase === 'fin') return { ok: false, error: 'Se está repartiendo la siguiente mano.' }
  if (p.turno !== j) return { ok: false, error: 'No es tu turno.' }
  const op = opcionesDe(p, j)
  if (!op) return { ok: false, error: 'No es tu turno.' }
  const q = copiar(p)
  const max = maxApuesta(q)
  switch (c.accion) {
    case 'retirarse':
      if (op.pasar) return { ok: false, error: 'No hace falta retirarse: puedes pasar.' }
      return { ok: true, partida: retirar(q, j, 'se retira') }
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
      if (!op.puedeSubir) return op.pasar ? { ok: false, error: 'No se puede subir: nadie más tiene fichas.' } : { ok: false, error: 'Solo puedes igualar o retirarte.' }
      const hasta = c.accion === 'todo' ? op.subirMax : Number(c.hasta)
      if (!Number.isInteger(hasta) || hasta < op.subirMin || hasta > op.subirMax) return { ok: false, error: `Sube entre ${op.subirMin} y ${op.subirMax}.` }
      const subida = hasta - max
      poner(q, j, hasta - q.apuestas[j])
      if (subida >= q.subidaMinima) q.subidaMinima = subida
      // Los demás vuelven a tener que hablar
      q.hablado = q.hablado.map((h, k) => (k === j ? true : enManoDe(q, k) ? false : h))
      q.registro.push({ j, t: q.fichas[j] === 0 ? `va con todo (${hasta})` : max === 0 ? `apuesta ${hasta}` : `sube a ${hasta}` })
      break
    }
    default:
      return { ok: false, error: 'Jugada no válida.' }
  }
  const s = siguienteQueHabla(q, j)
  if (s === null) return { ok: true, partida: cerrarCalle(q) }
  q.turno = s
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
export function actuarPoker(p: Poker, j: Asiento, c: Record<string, unknown>, ctx: Contexto): Hecho<Poker> {
  if (p.terminada) return { ok: false, error: 'La sesión ha terminado.' }
  if (j < 0 || j >= p.sentado.length) return { ok: false, error: 'No estás en esta mesa.' }
  switch (c.accion) {
    case 'sentarse':
    case 'recomprar': {
      if (p.fuera?.[j]) return { ok: false, error: 'Te has levantado: esta sesión sigue sin ti.' }
      if (c.accion === 'sentarse' && p.sentado[j]) return { ok: false, error: 'Ya estás sentado.' }
      if (c.accion === 'recomprar' && (!p.sentado[j] || p.fichas[j] > 0)) return { ok: false, error: 'Solo se recompra al quedarse sin fichas.' }
      if (enJuego(p) && enManoDe(p, j)) return { ok: false, error: 'Espera a que acabe la mano.' }
      const v = cantidadValida(p, c.cantidad, ctx.banca[j] ?? 0)
      if (!v.ok) return v
      const q = copiar(p)
      q.sentado[j] = true
      q.compras[j] += v.n
      q.fichas[j] += v.n
      q.registro.push({ j, t: c.accion === 'sentarse' ? `se sienta con ${miles(v.n)}` : `recompra ${miles(v.n)}` })
      // Si con esto ya se puede jugar (y antes no), se reparte; si ya se podía, la mesa reparte sola tras la pausa
      return { ok: true, partida: !listosParaRepartir(p) && listosParaRepartir(q) ? repartirMano(q, botonSiguiente(q), ctx.azar) : q }
    }
    case 'levantarse':
      return levantarse(p, j)
    default:
      return apuesta(p, j, c)
  }
}

/**
 * Levantarse: si estás en la mano, la dejas. Antes de la primera mano solo te vas tú con lo tuyo (y puedes volver). Después vuelves a la banca con lo
 * que tengas y ya no vuelves; si quedan menos de dos sentados, se acaba la sesión y todos cobran.
 */
export function levantarse(p: Poker, j: Asiento): Hecho<Poker> {
  if (p.terminada) return { ok: false, error: 'La sesión ha terminado.' }
  if (!p.sentado[j]) return { ok: false, error: 'No estás sentado.' }
  let q = copiar(p)
  if (enJuego(q) && enManoDe(q, j)) q = retirar(q, j, 'se levanta y deja la mano')
  const cobrar = (k: Asiento) => {
    q.cobrado[k] += q.fichas[k]
    q.fichas[k] = 0
    q.sentado[k] = false
  }
  cobrar(j)
  if (q.mano === 0) {
    q.registro.push({ j, t: 'se levanta' })
    return { ok: true, partida: q }
  }
  q.fuera = sitiosDe(q).map((k) => Boolean(q.fuera?.[k]) || k === j)
  const quedan = sitiosDe(q).filter((k) => q.sentado[k])
  if (quedan.length >= 2) {
    q.registro.push({ j, t: 'se levanta' })
    return { ok: true, partida: q }
  }
  for (const k of quedan) cobrar(k)
  q.registro.push({ j, t: 'se levanta: se acaba la sesión' })
  q.terminada = true
  q.seLevanto = j
  q.fase = 'fin'
  return { ok: true, partida: q }
}

export function nuevaSesion(id: string, empieza: Asiento, ciegas: [number, number], n = 2): Poker {
  const sitios = Math.min(MAXIMO_POKER, Math.max(2, Math.floor(n) || 2))
  const ceros = () => Array.from({ length: sitios }, () => 0)
  return {
    id,
    empezo: empieza,
    ciegas,
    sentado: Array.from({ length: sitios }, () => false),
    fuera: Array.from({ length: sitios }, () => false),
    compras: ceros(),
    cobrado: ceros(),
    mano: 0,
    boton: empieza,
    fichas: ceros(),
    mazo: [],
    privadas: Array.from({ length: sitios }, () => []),
    comunes: [],
    fase: 'espera',
    apuestas: ceros(),
    aportado: ceros(),
    enMano: Array.from({ length: sitios }, () => false),
    bote: 0,
    turno: empieza,
    subidaMinima: ciegas[1],
    hablado: Array.from({ length: sitios }, () => false),
    registro: [],
    resultado: null,
    terminada: false,
    seLevanto: null,
    mejor: Array.from({ length: sitios }, () => -1),
    boteMayor: 0,
    evolucion: [],
  }
}

export function siguienteMano(p: Poker, azar: () => number): Poker {
  if (!listosParaRepartir(p) || p.fase !== 'fin') return p
  return repartirMano(copiar(p), botonSiguiente(p), azar)
}

/** A quién le toca: en una mano, al que habla; esperando, al que falta por sentarse o al que se ha quedado sin fichas (si sin él no se puede jugar) */
export function turnoDelPoker(p: Poker): Asiento | null {
  if (p.terminada) return null
  if (enJuego(p)) return p.turno
  const alguien = p.sentado.some(Boolean)
  if (p.mano === 0) {
    const falta = sitiosDe(p).filter((j) => !p.sentado[j] && !p.fuera?.[j])
    return alguien && falta.length ? falta[0] : null
  }
  if (juegan(p).length >= 2) return null
  const sinFichas = sitiosDe(p).filter((j) => p.sentado[j] && p.fichas[j] === 0)
  return sinFichas[0] ?? null
}

/** Una sesión guardada antes de que hubiera más de dos: le pone lo que le falta (a dos, lo recogido es mitad y mitad) */
export function pokerAlDia(x: unknown): Poker | null {
  if (!x || typeof x !== 'object') return null
  const p = x as Poker
  if (!Array.isArray(p.sentado) || !Array.isArray(p.fichas)) return null
  if (p.aportado && p.enMano) return p
  const q = copiar(p)
  const n = q.sentado.length
  const dentro = enJuego(q)
  q.enMano = Array.from({ length: n }, (_, j) => dentro && (q.privadas[j]?.length ?? 0) > 0)
  q.aportado = Array.from({ length: n }, (_, j) => (q.enMano?.[j] ? q.apuestas[j] + q.bote / n : 0))
  q.fuera = q.fuera ?? Array.from({ length: n }, () => false)
  return q
}

// ─── Lo que ve cada uno ─────────────────────────────────────────────────────────────────────────────────────────────

export interface VistaPoker {
  id: string
  yo: Asiento
  /** Cuántos sitios hay */
  n: number
  mano: number
  ciegas: [number, number]
  compraMin: number
  compraMax: number
  sentado: boolean[]
  /** Se han levantado y ya no vuelven */
  fuera: boolean[]
  boton: Asiento
  /** Quién ha puesto la pequeña y la grande en esta mano */
  posCiegas: [Asiento, Asiento] | null
  fase: Fase
  comunes: CartaF[]
  misCartas: CartaF[]
  /** Las cartas de cada uno: las mías siempre; las de los demás, solo cuando se enseñan */
  cartas: (CartaF[] | null)[]
  /** A dos: las del otro, solo cuando se enseñan */
  susCartas: CartaF[] | null
  /** Siguen en la mano (les han repartido y no se han retirado) */
  enMano: boolean[]
  /** Los demás, empezando por el de después de mí */
  otros: Asiento[]
  fichas: number[]
  apuestas: number[]
  bote: number
  /** Lo que ha puesto cada uno de su banca y cómo va (lo que tiene delante + lo cobrado − lo puesto) */
  compras: number[]
  neto: number[]
  turno: Asiento | null
  opciones: ReturnType<typeof opcionesDe>
  /** Lo que llevo ahora mismo con las comunes que hay */
  miJugada: string | null
  registro: Apunte[]
  resultado: ResultadoDeMano | null
  terminada: boolean
  seLevanto: Asiento | null
  evolucion: number[][]
  boteMayor: number
}

export function vistaPoker(p: Poker, yo: Asiento): VistaPoker {
  const n = p.sentado.length
  const ensena = Boolean(p.resultado && !p.resultado.retirada)
  const mias = p.privadas[yo] ?? []
  const cartas = sitiosDe(p).map((j) => (j === yo ? mias : ensena && p.resultado?.jugadas?.[j] ? p.privadas[j] : null))
  const otros: Asiento[] = []
  for (let k = 1; k < n; k++) otros.push((yo + k) % n)
  return {
    id: p.id,
    yo,
    n,
    mano: p.mano,
    ciegas: p.ciegas,
    compraMin: compraMinima(p),
    compraMax: compraMaxima(p),
    sentado: p.sentado,
    fuera: sitiosDe(p).map((j) => Boolean(p.fuera?.[j])),
    boton: p.boton,
    posCiegas: p.posCiegas ?? null,
    fase: p.fase,
    comunes: p.comunes,
    misCartas: mias,
    cartas,
    susCartas: n === 2 ? cartas[1 - yo] : null,
    enMano: sitiosDe(p).map((j) => enJuego(p) || p.fase === 'fin' ? enManoDe(p, j) : false),
    otros,
    fichas: p.fichas,
    apuestas: p.apuestas,
    bote: p.bote,
    compras: p.compras,
    neto: sitiosDe(p).map((j) => neto(p, j)),
    turno: turnoDelPoker(p),
    opciones: opcionesDe(p, yo),
    miJugada: p.comunes.length >= 3 && mias.length ? mejorJugada([...mias, ...p.comunes]).nombre : mias.length === 2 && mias[0].r === mias[1].r ? `Pareja de ${PLURAL[mias[0].r]}` : null,
    registro: p.registro.slice(-10),
    resultado: p.resultado,
    terminada: p.terminada,
    seLevanto: p.seLevanto,
    evolucion: p.evolucion,
    boteMayor: p.boteMayor,
  }
}

export const REGLAS_POKER: Reglas<Poker, VistaPoker> = {
  nueva(empieza, azar, opciones?: OpcionesDeNueva) {
    const i = Number(opciones?.estaca)
    const ciegas = ESTACAS[Number.isInteger(i) && i >= 0 && i < ESTACAS.length ? i : ESTACA_POR_DEFECTO]
    return nuevaSesion(`${Date.now().toString(36)}${Math.floor(azar() * 1e6).toString(36)}`, empieza, [ciegas[0], ciegas[1]], opciones?.asientos ?? 2)
  },
  empezo: (p) => p.empezo,
  actuar: actuarPoker,
  vista: vistaPoker,
  final(p): Final | null {
    if (!p.terminada) return null
    const n = sitiosDe(p).map((j) => p.cobrado[j] - p.compras[j])
    const detalle = { manos: p.mano, neto: n, mejor: p.mejor, boteMayor: p.boteMayor, ciegas: p.ciegas }
    const manos = `${p.mano} ${p.mano === 1 ? 'mano' : 'manos'}`
    const max = Math.max(...n)
    const arriba = sitiosDe(p).filter((j) => n[j] === max)
    if (arriba.length !== 1) return { ganador: null, motivo: n.length === 2 ? `Cada uno con lo suyo tras ${manos}` : `Empate arriba tras ${manos}`, detalle }
    return { ganador: arriba[0], motivo: `+${miles(n[arriba[0]])} fichas en ${manos}`, detalle }
  },
  turno: turnoDelPoker,
  pasoSolo(p) {
    if (p.fase !== 'fin' || !listosParaRepartir(p)) return null
    return { enMs: p.resultado?.retirada ? PAUSA_TRAS_RETIRADA_MS : PAUSA_TRAS_ENSENAR_MS, paso: siguienteMano }
  },
  rendirse: levantarse,
  descartable: (p) => p.mano === 0 && !p.sentado.some(Boolean),
  banca: (a, d) => sitiosDe(d).map((j) => d.cobrado[j] - (a.cobrado[j] ?? 0) - (d.compras[j] - (a.compras[j] ?? 0))),
  alDia: pokerAlDia,
  ultimaJugada(p) {
    const u = [...p.registro].reverse().find((r) => r.j !== null)
    return u ? u.t : null
  },
}

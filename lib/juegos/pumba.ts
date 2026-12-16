import { barajar, copiar, siguienteDe, type Asiento, type Contexto, type Final, type Hecho, type OpcionesDeNueva, type Reglas } from './comun'

/**
 * EL PUMBA, de 2 a 6, solo las reglas (puro; las pruebas en pumba.prueba.ts). El juego de quitarse cartas de COLORES (desde el 12 dic 2026; antes era
 * con la baraja española y las partidas de entonces se pasan solas a colores con `pumbaAlDia`). Para más de dos desde el 14 dic 2026.
 *
 * Una baraja propia de 108: cuatro colores (rojo, azul, verde y amarillo, cada uno con su forma para no confundirlos) con un 0, dos de cada número del
 * 1 al 9, dos «Chúpate 2», dos «Salta» y dos «Vuelta»; y además cuatro «Color» y cuatro «Chúpate 4» sin color.
 *
 * Siete cartas a cada uno y una de número boca arriba. En tu turno echas una del MISMO COLOR o del MISMO NÚMERO (o símbolo) que la de arriba; las de
 * «Color» y «Chúpate 4» valen siempre y eliges el color que sigue. Si no puedes o no quieres, robas una: si esa vale la puedes echar, y si no, pasas.
 * Gana el primero que se queda sin cartas.
 *
 * «Chúpate 2»: el siguiente roba dos, salvo que conteste con otro «Chúpate 2» o con un «Chúpate 4» (y se acumulan). «Chúpate 4»: roba cuatro, salvo que
 * conteste con otro «Chúpate 4». «Salta»: el siguiente se queda sin turno. «Vuelta»: cambia el sentido. A dos, las dos son lo mismo: vuelves a tirar.
 *
 * ¡PUMBA! Quien se queda con una carta tiene que cantarlo. Si lo canta antes (en su turno, con dos), no pasa nada. Si no, se abre una CARRERA: todos
 * ven un botón gordo de ¡PUMBA! y el más rápido en pulsarlo gana: si es el de la carta, se salva; si es otro, le pilla y roba dos. Si nadie pulsa en
 * CARRERA_MS, se libra (16 dic 2026, Raúl: «la gracia está en que sea el más rápido en pulsarlo y vaya en tiempo real»).
 *   Para que sea justo aunque cada uno tenga su red: cada pantalla mide cuánto ha tardado su jugador desde que le SALIÓ el botón (`t`) y la mesa, tras
 *   la primera pulsación que llega, espera VENTANA_CARRERA_MS a las demás y gana el tiempo más bajo (a igual tiempo, el que llegó antes). El tiempo que
 *   se cree nunca es más que lo que ha pasado de verdad en la mesa ni menos de REACCION_MINIMA_MS.
 *
 * PUESTOS (a más de dos, 16 dic 2026): el primero que se queda sin cartas gana, pero la partida SIGUE entre los demás por el 2.º, el 3.º…, hasta que
 * queda uno (el último). Los puntos y la experiencia van por puesto (puntos.ts). A dos, acaba al primero, como siempre.
 *
 * Dejarlo (rendirse) con más de dos en juego: te quedas fuera, tus cartas vuelven al mazo y los demás siguen. Con dos, gana el otro (eso lo hace la mesa),
 * salvo que alguien haya acabado ya: entonces el otro se lleva el puesto que queda.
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
export const MAXIMO_PUMBA = 6
/** Si nadie pulsa ¡Pumba! en este rato desde que alguien se queda con una sin cantar, se libra */
export const CARRERA_MS = 4000
/** Desde la primera pulsación que llega, lo que se espera a las demás (alguien pudo pulsar antes y tener la red más lenta) */
export const VENTANA_CARRERA_MS = 350
/** El tiempo de reacción más rápido que se cree */
export const REACCION_MINIMA_MS = 120

export const esComodin = (c: Carta) => c.valor === 'color' || c.valor === 'mas4'
export const esEspecial = (c: Carta) => typeof c.valor !== 'number'
export const chupa = (c: Carta) => (c.valor === 'mas2' ? 2 : c.valor === 'mas4' ? 4 : 0)

const NOMBRE_VALOR: Record<Especial, string> = { mas2: 'un Chúpate 2', salta: 'un Salta', vuelta: 'una Vuelta', color: 'un Cambio de color', mas4: 'un Chúpate 4' }
export const nombreDeCarta = (c: Carta): string => (typeof c.valor === 'number' ? `el ${c.valor} ${c.color}` : `${NOMBRE_VALOR[c.valor]}${c.color ? ` ${c.color}` : ''}`)

export interface UltimaPumba {
  j: Asiento
  que: 'echa' | 'roba' | 'pasa' | 'canta' | 'caza' | 'deja'
  carta?: Carta
  /** Cartas robadas (robar, chuparse lo acumulado o por no cantar) */
  n?: number
  /** El color elegido con un comodín */
  color?: Color
  /** A quién ha pillado (al cazar) o a quién se ha saltado (con un Salta, a más de dos) */
  a?: Asiento
}

/** Una pulsación de ¡Pumba! en una carrera: quién y su tiempo de reacción (ms desde que le salió el botón) */
export interface Pulso {
  j: Asiento
  t: number
}
/** La carrera del ¡Pumba!: alguien se ha quedado con una sin cantar */
export interface Carrera {
  /** Las jugadas que llevaba la partida al abrirse (para no contar pulsaciones de una carrera que ya pasó) */
  n: number
  /** El que se ha quedado con una */
  de: Asiento
  /** Cuándo se abrió (reloj de la mesa, ms) */
  desde: number
  /** Cuándo se cierra: tras la primera pulsación, VENTANA_CARRERA_MS. null: nadie ha pulsado aún (se cierra a los CARRERA_MS) */
  cierra: number | null
  pulsos: Pulso[]
}
/** Cómo acabó la última carrera (para enseñarlo con los tiempos de cada uno) */
export interface FinDeCarrera {
  n: number
  de: Asiento
  /** El más rápido; null: no pulsó nadie y se libra */
  gana: Asiento | null
  pulsos: Pulso[]
}

export interface Pumba {
  id: string
  empezo: Asiento
  mazo: Carta[]
  /** El montón: la de arriba es la última */
  descarte: Carta[]
  /** Una mano por sitio */
  manos: Carta[][]
  turno: Asiento
  /** 1: hacia el sitio siguiente; −1: al revés (tras una Vuelta, a más de dos). Las partidas de antes no lo tienen: 1 */
  sentido?: 1 | -1
  /** Los que lo han dejado (a más de dos). Las de antes no lo tienen: nadie */
  fuera?: boolean[]
  /** El color que manda (el de la carta de arriba, o el que se pidió con un comodín) */
  color: Color
  /** Cartas que tiene que chuparse el que tiene el turno */
  acumulado: number
  /** El que tiene el turno ya ha robado: la robada (si vale) o pasar */
  robada: Carta | null
  /** Ha cantado ¡Pumba! antes de echar la penúltima */
  cantado: boolean[]
  /** Las de antes del 16 dic 2026: se ha quedado con una sin cantar. Ahora siempre null (es la `carrera`) */
  sinCantar: Asiento | null
  /** La carrera del ¡Pumba! abierta (las de antes no lo tienen) */
  carrera?: Carrera | null
  finCarrera?: FinDeCarrera | null
  /** Los que han acabado, por orden: el primero, el que gana (las de antes no lo tienen) */
  puestos?: Asiento[]
  cazadas: number[]
  ultima: UltimaPumba | null
  /** Cuántas jugadas lleva la partida (para las animaciones) */
  jugadas: number
  ganador: Asiento | null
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
/** Los que lo han dejado */
const fueraDe = (p: Pick<Pumba, 'fuera' | 'manos'>): boolean[] => p.manos.map((_, i) => Boolean(p.fuera?.[i]))
export const puestosDe = (p: Pick<Pumba, 'puestos'>): Asiento[] => p.puestos ?? []
type ParaVivos = Pick<Pumba, 'fuera' | 'manos' | 'puestos'>
/** Los que ya no juegan la mano: lo han dejado o han acabado */
const apartadosDe = (p: ParaVivos): boolean[] => {
  const ya = puestosDe(p)
  return p.manos.map((_, i) => Boolean(p.fuera?.[i]) || ya.includes(i))
}
/** Los sitios que siguen en juego (ni lo han dejado ni han acabado) */
export const vivosDelPumba = (p: ParaVivos): Asiento[] => {
  const a = apartadosDe(p)
  return p.manos.flatMap((_, i) => (a[i] ? [] : [i]))
}
/** El que juega después de `j` (o `pasos` más allá), en el sentido de la partida y sin contar a los que lo han dejado ni a los que han acabado */
export const siguienteEnPumba = (p: ParaVivos & Pick<Pumba, 'sentido'>, j: Asiento, pasos = 1): Asiento =>
  siguienteDe(j, p.manos.length, p.sentido ?? 1, apartadosDe(p), pasos)

/** Si `c` se puede echar ahora mismo */
export function vale(p: Pick<Pumba, 'descarte' | 'color' | 'acumulado'>, c: Carta): boolean {
  const a = arriba(p)
  // Con algo acumulado solo se contesta chupando: a un «Chúpate 2», con otro o con un 4; a un «Chúpate 4», solo con otro 4
  if (p.acumulado > 0) return c.valor === 'mas4' || (c.valor === 'mas2' && a.valor === 'mas2')
  return esComodin(c) || c.color === p.color || c.valor === a.valor
}

/** Roba `n` cartas para `j`: si el mazo se acaba, se baraja el montón menos la de arriba */
function robar(q: Pumba, j: Asiento, n: number, azar: () => number): Carta[] {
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

/** `n`: cuántos se sientan (2 a 6). Se reparte empezando por el siguiente al que sale */
export function nuevaPartidaDePumba(id: string, empieza: Asiento, azar: () => number, n = 2): Pumba {
  const sitios = Math.min(MAXIMO_PUMBA, Math.max(2, Math.floor(n) || 2))
  const mazo = barajar(baraja(), azar)
  const manos: Carta[][] = Array.from({ length: sitios }, () => [])
  for (let i = 0; i < CARTAS_POR_MANO * sitios; i++) manos[(empieza + 1 + i) % sitios].push(mazo.shift() as Carta)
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
    sentido: 1,
    fuera: Array.from({ length: sitios }, () => false),
    color: primera.color as Color,
    acumulado: 0,
    robada: null,
    cantado: Array.from({ length: sitios }, () => false),
    sinCantar: null,
    carrera: null,
    finCarrera: null,
    puestos: [],
    cazadas: Array.from({ length: sitios }, () => 0),
    ultima: null,
    jugadas: 0,
    ganador: null,
  }
}

/** Cierra la carrera (cambia `q`, que ya es una copia): gana el tiempo más bajo; si es otro, el de la carta roba dos. Sin nadie, se libra */
function resolverCarrera(q: Pumba, azar: () => number): Pumba {
  const k = q.carrera
  if (!k) return q
  q.carrera = null
  // El más rápido; a igual tiempo, el que llegó antes (el primero de la lista)
  const gana = k.pulsos.reduce<Pulso | null>((a, x) => (!a || x.t < a.t ? x : a), null)
  q.finCarrera = { n: k.n, de: k.de, gana: gana?.j ?? null, pulsos: k.pulsos }
  if (!gana) return q
  q.jugadas++
  if (gana.j === k.de) {
    q.ultima = { j: k.de, que: 'canta' }
    return q
  }
  // Le pillan (si sigue en la mano: si ha acabado o lo ha dejado entre tanto, ya da igual)
  if (q.fuera?.[k.de] || puestosDe(q).includes(k.de) || !q.manos[k.de].length) return q
  const n = robar(q, k.de, CASTIGO, azar).length
  q.cazadas[gana.j] = (q.cazadas[gana.j] ?? 0) + 1
  q.ultima = { j: gana.j, que: 'caza', n, a: k.de }
  return q
}

/** La carrera del ¡Pumba! se cierra sola: a los VENTANA_CARRERA_MS de la primera pulsación o, si nadie pulsa, a los CARRERA_MS */
export function pasoSoloPumba(p: Pumba, ahora = Date.now()): { enMs: number; paso(p: Pumba, azar: () => number): Pumba } | null {
  const k = p.carrera
  if (p.ganador !== null || !k) return null
  return { enMs: Math.max(0, (k.cierra ?? k.desde + CARRERA_MS) - ahora), paso: (x, azar) => resolverCarrera(copiar(x), azar) }
}

/** Acaba la partida (cambia `q`): los que siguen se ordenan por las cartas que les quedan (el que menos, antes) */
function acabar(q: Pumba): Pumba {
  const quedan = vivosDelPumba(q).sort((a, b) => q.manos[a].length - q.manos[b].length || a - b)
  q.puestos = [...puestosDe(q), ...quedan]
  q.ganador = q.puestos[0] ?? null
  q.carrera = null
  return q
}
/** La mesa la acaba ya (cuando solo quedan máquinas por los últimos puestos): por las cartas que le quedan a cada una */
export const acabarElPumba = (p: Pumba): Pumba => (p.ganador !== null ? p : acabar(copiar(p)))

const esColor = (x: unknown): x is Color => typeof x === 'string' && (COLORES as readonly string[]).includes(x)
/** La carta que manda la pantalla: el id (o, por si acaso, la carta entera) */
const idDe = (x: unknown): string | null => (typeof x === 'string' ? x : x && typeof x === 'object' && typeof (x as Carta).id === 'string' ? (x as Carta).id : null)

export function actuarPumba(p: Pumba, j: Asiento, c: Record<string, unknown>, ctx: Pick<Contexto, 'azar'> & { ahora?: number }): Hecho<Pumba> {
  if (p.ganador !== null) return { ok: false, error: 'La partida ha terminado.' }
  if (!p.manos[j]) return { ok: false, error: 'No estás en esta partida.' }
  if (p.fuera?.[j]) return { ok: false, error: 'Lo has dejado: ya no juegas esta partida.' }
  if (puestosDe(p).includes(j)) return { ok: false, error: 'Ya has acabado: mira cómo se juegan los demás los puestos.' }
  const ahora = ctx.ahora ?? Date.now()

  // ¡Pumba! se pulsa fuera de turno: en una carrera abierta, cuenta tu tiempo; sin carrera, se canta con dos en tu turno. «cazar» es lo de antes
  if (c.accion === 'pumba' || c.accion === 'cazar') {
    const k = p.carrera
    if (k) {
      if (typeof c.carrera === 'number' && c.carrera !== k.n) return { ok: false, error: 'Tarde: esa ya ha pasado.' }
      if (k.pulsos.some((x) => x.j === j)) return { ok: false, error: 'Ya has pulsado.' }
      const q = copiar(p)
      const kq = q.carrera as Carrera
      // Lo que ha pasado de verdad en la mesa desde que se abrió: nadie puede haber tardado más (la red solo suma)
      const pasado = Math.max(0, ahora - kq.desde)
      const dicho = Number(c.t)
      const t = Math.max(REACCION_MINIMA_MS, Number.isFinite(dicho) && dicho >= 0 ? Math.min(dicho, pasado) : pasado)
      kq.pulsos.push({ j, t: Math.round(t) })
      kq.cierra ??= ahora + VENTANA_CARRERA_MS
      // Si ya han pulsado todos los que juegan, no hace falta esperar más
      if (vivosDelPumba(q).every((a) => kq.pulsos.some((x) => x.j === a))) return { ok: true, partida: resolverCarrera(q, ctx.azar) }
      return { ok: true, partida: q }
    }
    if (c.accion === 'cazar') return { ok: false, error: 'No hay nadie a quien pillar.' }
    if (p.turno === j && p.manos[j].length === 2 && !p.cantado[j]) {
      const q = copiar(p)
      q.cantado[j] = true
      q.ultima = { j, que: 'canta' }
      q.jugadas++
      return { ok: true, partida: q }
    }
    if (p.manos[j].length === 1) return { ok: false, error: 'Tarde: ya ha pasado.' }
    return { ok: false, error: 'Se canta con dos cartas en tu turno, o al quedarte con una.' }
  }

  if (p.turno !== j) return { ok: false, error: 'No es tu turno.' }
  const q = copiar(p)
  q.sinCantar = null
  const siguiente = (pasos = 1) => siguienteEnPumba(q, j, pasos)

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
      // Se va a quedar con una sin cantar: si había otra carrera abierta, se cierra antes como esté
      const abre = q.manos[j].length === 2 && !q.cantado[j]
      if (abre && q.carrera) resolverCarrera(q, ctx.azar)
      const vivosAntes = vivosDelPumba(q).length
      q.manos[j].splice(i, 1)
      q.descarte.push(x)
      q.color = esComodin(x) ? (c.color as Color) : (x.color as Color)
      q.robada = null
      q.jugadas++
      q.ultima = { j, que: 'echa', carta: x, color: esComodin(x) ? q.color : undefined }
      q.cantado[j] = false
      const acaba = !q.manos[j].length
      if (acaba) {
        // Acaba: se queda con su puesto (su carrera, si la tenía, ya da igual). Si solo queda uno, ese es el último y se acaba la partida
        if (q.carrera?.de === j) q.carrera = null
        q.puestos = [...puestosDe(q), j]
        if (vivosDelPumba(q).length <= 1) return { ok: true, partida: acabar(q) }
      } else if (abre) {
        q.carrera = { n: q.jugadas, de: j, desde: ahora, cierra: null, pulsos: [] }
      }
      q.acumulado += chupa(x)
      // A dos (sin contar a los que ya han acabado), el Salta y la Vuelta te dejan volver a tirar; si acabas, lo que echas hace lo suyo entre los demás
      const aDos = !acaba && vivosAntes <= 2
      if (x.valor === 'salta') {
        if (!aDos) q.ultima.a = siguiente(1)
        q.turno = siguiente(2)
      } else if (x.valor === 'vuelta') {
        if (aDos) q.turno = j
        else {
          q.sentido = q.sentido === -1 ? 1 : -1
          q.turno = siguiente(1)
        }
      } else q.turno = siguiente(1)
      return { ok: true, partida: q }
    }
    case 'robar': {
      if (q.robada) return { ok: false, error: 'Ya has robado: echa la robada o pasa.' }
      // Si le vuelve a tocar con su carrera abierta: si alguien ya ha pulsado, se cierra ahora; si no, se libra (ya no se queda con una)
      if (q.carrera?.de === j) {
        if (q.carrera.pulsos.length) resolverCarrera(q, ctx.azar)
        else q.carrera = null
      }
      q.cantado[j] = false
      q.jugadas++
      if (q.acumulado > 0) {
        const n = robar(q, j, q.acumulado, ctx.azar).length
        q.acumulado = 0
        q.turno = siguiente(1)
        q.ultima = { j, que: 'roba', n }
        return { ok: true, partida: q }
      }
      const [nueva] = robar(q, j, 1, ctx.azar)
      q.ultima = { j, que: 'roba', n: nueva ? 1 : 0 }
      // Si la robada no vale (o no queda nada que robar), pasa solo
      if (nueva && vale(q, nueva)) q.robada = nueva
      else q.turno = siguiente(1)
      return { ok: true, partida: q }
    }
    case 'pasar':
      if (!q.robada) return { ok: false, error: 'Antes de pasar hay que robar.' }
      q.robada = null
      q.turno = siguiente(1)
      q.jugadas++
      q.ultima = { j, que: 'pasa' }
      return { ok: true, partida: q }
    default:
      return { ok: false, error: 'Jugada no válida.' }
  }
}

/**
 * Dejarlo: fuera, sus cartas al fondo del mazo y sigue el siguiente (lo que tenía que chuparse no pasa a nadie). Con dos en juego solo si alguien ha
 * acabado ya (el otro se lleva el puesto que queda y se acaba); si no, dejarlo es rendirse y eso lo hace la mesa
 */
export function dejarElPumba(p: Pumba, j: Asiento): Hecho<Pumba> {
  if (p.ganador !== null) return { ok: false, error: 'La partida ha terminado.' }
  if (!p.manos[j] || p.fuera?.[j]) return { ok: false, error: 'Ya no juegas esta partida.' }
  if (puestosDe(p).includes(j)) return { ok: false, error: 'Ya has acabado: los demás se juegan el resto de puestos.' }
  if (vivosDelPumba(p).length <= 2 && !puestosDe(p).length) return { ok: false, error: 'Con dos, dejarlo es rendirse.' }
  const q = copiar(p)
  q.fuera = fueraDe(q)
  q.fuera[j] = true
  q.mazo.push(...q.manos[j])
  q.manos[j] = []
  q.cantado[j] = false
  q.sinCantar = null
  if (q.carrera?.de === j) q.carrera = null
  q.ultima = { j, que: 'deja' }
  q.jugadas++
  if (vivosDelPumba(q).length <= 1) return { ok: true, partida: acabar(q) }
  if (q.turno === j) {
    q.robada = null
    q.acumulado = 0
    q.turno = siguienteEnPumba(q, j, 1)
  }
  return { ok: true, partida: q }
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
  // Las de colores pasan tal cual; el «sin cantar» de antes del 16 dic 2026 se olvida (ahora es la carrera)
  if (esColor(p.color) && Array.isArray(p.descarte)) return { ...(x as Pumba), sinCantar: null }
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
  const turno: Asiento = p.turno === 1 ? 1 : 0
  const robada = robadaVieja ? (manos[turno][(manosViejas[turno] ?? []).findIndex((c) => c.palo === robadaVieja.palo && c.n === robadaVieja.n)] ?? null) : null
  const descarte = pasar(p.descarte)
  if (!descarte.length) return null
  const u = p.ultima as (Omit<UltimaPumba, 'carta' | 'color'> & { carta?: CartaVieja; palo?: string }) | null
  return {
    id: String(p.id ?? 'x'),
    empezo: p.empezo === 1 ? 1 : 0,
    mazo: pasar(p.mazo),
    descarte,
    manos,
    turno,
    color: COLOR_DE_PALO[p.palo] ?? 'rojo',
    acumulado: Number(p.acumulado) || 0,
    robada,
    cantado: (p.cantado as [boolean, boolean]) ?? [false, false],
    sinCantar: (p.sinCantar as Asiento | null) ?? null,
    cazadas: (p.cazadas as [number, number]) ?? [0, 0],
    ultima: u ? { j: u.j, que: u.que, n: u.n, carta: u.carta ? nueva(u.carta) : undefined, color: u.palo ? COLOR_DE_PALO[u.palo] : undefined } : null,
    jugadas: Number(p.jugadas) || 0,
    ganador: (p.ganador as Asiento | null) ?? null,
  }
}

// ─── Lo que ve cada uno ─────────────────────────────────────────────────────────────────────────────────────────────

const ORDEN_COLOR: Record<string, number> = { rojo: 0, azul: 1, verde: 2, amarillo: 3 }
const ORDEN_VALOR = (v: Valor) => (typeof v === 'number' ? v : { mas2: 10, salta: 11, vuelta: 12, color: 13, mas4: 14 }[v])

/** Cómo ve uno a cada uno de los demás */
export interface OtroDelPumba {
  a: Asiento
  cartas: number
  /** Al acabar se enseñan */
  mano: Carta[] | null
  cantado: boolean
  cazadas: number
  /** Lo ha dejado */
  fuera: boolean
  /** El puesto con que ha acabado (1, 2…), o null si sigue jugando */
  puesto: number | null
}

/** La carrera del ¡Pumba! tal como la ve cada uno (sin los tiempos hasta que acaba) */
export interface CarreraVista {
  n: number
  de: Asiento
  /** Los que ya han pulsado */
  pulsados: Asiento[]
}

export interface VistaPumba {
  id: string
  yo: Asiento
  /** Cuántos se sientan */
  n: number
  miMano: Carta[]
  /** Las que puedo echar ahora (índices de `miMano`) */
  jugables: number[]
  /** Los demás, empezando por el que juega después de mí (en el sentido de ahora) */
  otros: OtroDelPumba[]
  /** Las del que juega después de mí (a dos, el otro) */
  cartasDelOtro: number
  /** A dos, al acabar: las que le quedaban al otro */
  manoDelOtro: Carta[] | null
  arriba: Carta
  /** Las de debajo de la de arriba, para pintar el montón */
  debajo: Carta[]
  color: Color
  acumulado: number
  enMazo: number
  turno: Asiento | null
  /** 1 o −1 (a más de dos, tras una Vuelta) */
  sentido: 1 | -1
  /** El que juega después del que tiene el turno */
  siguiente: Asiento | null
  robada: Carta | null
  puedoRobar: boolean
  puedoPasar: boolean
  /** Puedo pulsar ¡Pumba!: cantar con dos en mi turno o, con una carrera abierta, pulsar en ella */
  puedoCantar: boolean
  /** Hay una carrera de otro y aún no he pulsado (lo de pillar de antes) */
  puedoCazar: boolean
  cantado: boolean[]
  /** El de la carrera abierta (lo de antes) */
  sinCantar: Asiento | null
  carrera: CarreraVista | null
  finCarrera: FinDeCarrera | null
  cazadas: number[]
  /** Los que lo han dejado */
  fuera: boolean[]
  /** Los que ya no juegan la mano: lo han dejado o han acabado (para saber quién sigue) */
  apartados: boolean[]
  /** Los que han acabado, por orden */
  puestos: Asiento[]
  ultima: UltimaPumba | null
  jugadas: number
  ganador: Asiento | null
}

export function vistaPumba(p: Pumba, yo: Asiento): VistaPumba {
  const mia = [...(p.manos[yo] ?? [])].sort((a, b) => (ORDEN_COLOR[a.color ?? ''] ?? 9) - (ORDEN_COLOR[b.color ?? ''] ?? 9) || ORDEN_VALOR(a.valor) - ORDEN_VALOR(b.valor) || (a.id < b.id ? -1 : 1))
  const fuera = fueraDe(p)
  const apartados = apartadosDe(p)
  const puestos = puestosDe(p)
  const sentido = p.sentido ?? 1
  const n = p.manos.length
  const acabada = p.ganador !== null
  const juego = !acabada && !apartados[yo]
  const miTurno = juego && p.turno === yo
  const k = acabada ? null : (p.carrera ?? null)
  const pulse = Boolean(k && k.pulsos.some((x) => x.j === yo))
  // Los demás en el orden en que juegan después de mí
  const orden: Asiento[] = []
  for (let i = 1; i < n; i++) orden.push((((yo + sentido * i) % n) + n) % n)
  const puestoDe = (a: Asiento) => (puestos.includes(a) ? puestos.indexOf(a) + 1 : null)
  const otros: OtroDelPumba[] = orden.map((a) => ({
    a,
    cartas: p.manos[a].length,
    mano: acabada ? p.manos[a] : null,
    cantado: Boolean(p.cantado[a]),
    cazadas: p.cazadas[a] ?? 0,
    fuera: fuera[a],
    puesto: puestoDe(a),
  }))
  const despues = apartados.every((f, i) => f || i === yo) ? null : siguienteDe(yo, n, sentido, apartados)
  return {
    id: p.id,
    yo,
    n,
    miMano: mia,
    jugables: miTurno ? mia.flatMap((c, i) => ((!p.robada || p.robada.id === c.id) && vale(p, c) ? [i] : [])) : [],
    otros,
    cartasDelOtro: despues === null ? 0 : p.manos[despues].length,
    manoDelOtro: acabada && n === 2 ? p.manos[1 - yo] : null,
    arriba: arriba(p),
    debajo: p.descarte.slice(-4, -1),
    color: p.color,
    acumulado: p.acumulado,
    enMazo: p.mazo.length,
    turno: acabada ? null : p.turno,
    sentido,
    siguiente: acabada ? null : siguienteEnPumba(p, p.turno),
    robada: miTurno ? p.robada : null,
    puedoRobar: miTurno && !p.robada,
    puedoPasar: miTurno && Boolean(p.robada),
    puedoCantar: juego && (k ? !pulse : miTurno && p.manos[yo].length === 2 && !p.cantado[yo]),
    puedoCazar: juego && Boolean(k) && k?.de !== yo && !pulse,
    cantado: p.cantado,
    sinCantar: k?.de ?? null,
    carrera: k ? { n: k.n, de: k.de, pulsados: k.pulsos.map((x) => x.j) } : null,
    finCarrera: p.finCarrera ?? null,
    cazadas: p.cazadas,
    fuera,
    apartados,
    puestos,
    ultima: p.ultima,
    jugadas: p.jugadas,
    ganador: p.ganador,
  }
}

const enLetra = (xs: number[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

export const REGLAS_PUMBA: Reglas<Pumba, VistaPumba> = {
  nueva: (empieza, azar, op?: OpcionesDeNueva) => nuevaPartidaDePumba(`${Date.now().toString(36)}${Math.floor(azar() * 1e6).toString(36)}`, empieza, azar, op?.asientos ?? 2),
  empezo: (p) => p.empezo,
  actuar: actuarPumba,
  vista: vistaPumba,
  final(p): Final | null {
    if (p.ganador === null) return null
    const fuera = fueraDe(p)
    const rendidos = fuera.flatMap((f, i) => (f ? [i] : []))
    // Las de antes no tienen puestos: solo el que gana
    const puestos = puestosDe(p).length ? puestosDe(p) : [p.ganador]
    const puesto = p.manos.map((_, i) => (puestos.includes(i) ? puestos.indexOf(i) + 1 : null))
    // Lo que les quedaba a los que no se quedaron sin cartas (el último; o, si se acabó antes, los que seguían)
    const quedan = p.manos.flatMap((m, i) => (i === p.ganador || fuera[i] || !m.length ? [] : [m.length]))
    const motivo =
      p.manos.length - rendidos.length <= 2 || quedan.length === 0
        ? quedan.length
          ? `Al otro le ${quedan[0] === 1 ? 'quedaba 1 carta' : `quedaban ${quedan[0]} cartas`}`
          : 'Se ha quedado sin cartas'
        : quedan.length === 1
          ? `Al último le ${quedan[0] === 1 ? 'quedaba 1 carta' : `quedaban ${quedan[0]} cartas`}`
          : `A los demás les quedaban ${enLetra(quedan)} cartas`
    return {
      ganador: p.ganador,
      motivo,
      detalle: { restantes: quedan.length ? Math.min(...quedan) : 0, cazadas: p.cazadas, jugadas: p.jugadas, puestos: puesto, ...(rendidos.length ? { rendidos } : {}) },
    }
  },
  turno: (p) => (p.ganador === null ? p.turno : null),
  vivos: (p) => (p.ganador === null ? vivosDelPumba(p) : []),
  puestos: (p) => puestosDe(p),
  acabarYa: acabarElPumba,
  pasoSolo: (p) => pasoSoloPumba(p),
  rendirse: dejarElPumba,
  alDia: pumbaAlDia,
  ultimaJugada(p) {
    const u = p.ultima
    if (!u) return null
    if (u.que === 'echa' && u.carta) {
      const pide = u.color ? ` y pide ${u.color}` : ''
      return chupa(u.carta) ? `ha echado ${nombreDeCarta(u.carta)}${pide}: chúpate ${p.acumulado} o contesta` : `ha echado ${nombreDeCarta(u.carta)}${pide}`
    }
    if (u.que === 'roba') return `ha robado ${u.n === 1 ? 'una carta' : `${u.n} cartas`}`
    if (u.que === 'caza') return 'ha pillado a alguien sin cantar ¡Pumba!'
    if (u.que === 'deja') return 'lo ha dejado'
    return u.que === 'pasa' ? 'ha pasado' : '¡ha cantado Pumba!'
  },
}

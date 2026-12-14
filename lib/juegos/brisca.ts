/**
 * LA BRISCA A DOS, solo las reglas (puro: sin servidor ni pantalla; las pruebas en brisca.prueba.ts).
 *
 * Baraja española de 40 cartas. Se reparten 3 a cada uno, se vuelve la siguiente (la MUESTRA: su palo es el TRIUNFO) y se deja debajo del mazo, así que es
 * la última que se roba. Sale quien es mano; el otro echa la carta que quiera (no hay que asistir ni matar). Gana la baza la carta más alta del palo de
 * salida, salvo que haya un triunfo: entonces gana el triunfo. Quien gana la baza roba primero y sale en la siguiente. Al acabar el mazo se juegan las
 * tres que quedan. Puntos: as 11, tres 10, rey 4, caballo 3, sota 2 (120 en total); gana quien pasa de 60.
 *
 * Cambiar la muestra, en tu turno y mientras quede mazo: el 7 de triunfo por una muestra alta (as, tres o figura) y el 2 de triunfo por una baja (4 a 7).
 */

export type Palo = 'oros' | 'copas' | 'espadas' | 'bastos'
import { otro, type Jugador, type Reglas, comoJugador } from './comun'
export { otro, type Jugador }
export interface Carta {
  palo: Palo
  /** 1–7 y 10 (sota), 11 (caballo), 12 (rey) */
  n: number
}
export interface Jugada {
  jugador: Jugador
  carta: Carta
}
export interface Baza {
  cartas: Jugada[]
  gana: Jugador
  puntos: number
}
export interface Partida {
  id: string
  /** El de arriba es el [0]; la muestra va la última mientras no se robe */
  mazo: Carta[]
  muestra: Carta
  triunfo: Palo
  manos: [Carta[], Carta[]]
  /** Lo echado en la baza en curso (0, 1 o 2 cartas) */
  mesa: Jugada[]
  /** A quién le toca echar */
  turno: Jugador
  /** Quién ha salido en la baza en curso */
  mano: Jugador
  ganadas: [Carta[], Carta[]]
  ultimaBaza: Baza | null
  /** Quién salió en la primera baza (en la siguiente partida sale el otro) */
  empezo: Jugador
  bazas: number
  terminada: boolean
}

export const PALOS: readonly Palo[] = ['oros', 'copas', 'espadas', 'bastos']
export const NUMEROS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 10, 11, 12]
const VALOR: Record<number, number> = { 1: 11, 3: 10, 12: 4, 11: 3, 10: 2 }
/** De más a menos fuerza */
const ORDEN = [1, 3, 12, 11, 10, 7, 6, 5, 4, 2]

export const idDe = (c: Carta): string => `${c.palo}-${c.n}`
export const valor = (c: Carta): number => VALOR[c.n] ?? 0
export const fuerza = (c: Carta): number => ORDEN.length - ORDEN.indexOf(c.n)
export const puntos = (cartas: readonly Carta[]): number => cartas.reduce((s, c) => s + valor(c), 0)

export function nombreDeCarta(c: Carta): string {
  const figura: Record<number, string> = { 1: 'As', 10: 'Sota', 11: 'Caballo', 12: 'Rey' }
  return `${figura[c.n] ?? c.n} de ${c.palo}`
}

export function baraja(): Carta[] {
  return PALOS.flatMap((palo) => NUMEROS.map((n) => ({ palo, n })))
}

/** Fisher–Yates con el azar que se le pase (Math.random en el servidor; uno fijo en las pruebas) */
export function barajar(cartas: readonly Carta[], azar: () => number): Carta[] {
  const c = [...cartas]
  for (let i = c.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1))
    ;[c[i], c[j]] = [c[j], c[i]]
  }
  return c
}

export function nuevaPartida(id: string, empieza: Jugador, azar: () => number): Partida {
  const c = barajar(baraja(), azar)
  // Una a una, como en la mesa: primero al que sale
  const manos: [Carta[], Carta[]] = [[], []]
  for (let i = 0; i < 6; i++) manos[(i % 2 === 0 ? empieza : otro(empieza)) as Jugador].push(c[i])
  const muestra = c[6]
  return {
    id,
    mazo: [...c.slice(7), muestra],
    muestra,
    triunfo: muestra.palo,
    manos,
    mesa: [],
    turno: empieza,
    mano: empieza,
    ganadas: [[], []],
    ultimaBaza: null,
    empezo: empieza,
    bazas: 0,
    terminada: false,
  }
}

/** Qué carta de las dos echadas gana la baza (0 = la primera, 1 = la segunda) */
export function ganaLaBaza(primera: Carta, segunda: Carta, triunfo: Palo): 0 | 1 {
  if (segunda.palo === primera.palo) return fuerza(segunda) > fuerza(primera) ? 1 : 0
  return segunda.palo === triunfo ? 1 : 0
}

type Resultado = { ok: true; partida: Partida } | { ok: false; error: string }
const copia = (p: Partida): Partida => JSON.parse(JSON.stringify(p)) as Partida

/** Echar una carta. Con la segunda, la baza queda en la mesa hasta que se llame a `recoger` (para que los dos la vean) */
export function echar(p: Partida, jugador: Jugador, cartaId: string): Resultado {
  if (p.terminada) return { ok: false, error: 'La partida ya ha terminado.' }
  if (p.mesa.length >= 2) return { ok: false, error: 'Espera a que se recoja la baza.' }
  if (p.turno !== jugador) return { ok: false, error: 'No es tu turno.' }
  const i = p.manos[jugador].findIndex((c) => idDe(c) === cartaId)
  if (i < 0) return { ok: false, error: 'Esa carta no la tienes.' }
  const q = copia(p)
  const [carta] = q.manos[jugador].splice(i, 1)
  q.mesa.push({ jugador, carta })
  q.turno = otro(jugador)
  return { ok: true, partida: q }
}

/** Recoge la baza que hay en la mesa: se la lleva quien la gana, roban los dos (primero el que gana) y sale el que la ha ganado */
export function recoger(p: Partida): Resultado {
  if (p.mesa.length !== 2) return { ok: false, error: 'No hay baza que recoger.' }
  const q = copia(p)
  const [a, b] = q.mesa
  const gana = ganaLaBaza(a.carta, b.carta, q.triunfo) === 0 ? a.jugador : b.jugador
  q.ganadas[gana].push(a.carta, b.carta)
  q.ultimaBaza = { cartas: [a, b], gana, puntos: valor(a.carta) + valor(b.carta) }
  q.mesa = []
  q.bazas++
  for (const j of [gana, otro(gana)] as Jugador[]) {
    const c = q.mazo.shift()
    if (c) q.manos[j].push(c)
  }
  q.mano = gana
  q.turno = gana
  q.terminada = q.manos[0].length === 0 && q.manos[1].length === 0
  return { ok: true, partida: q }
}

/** La carta de triunfo con la que `jugador` puede cambiar la muestra ahora mismo, o null */
export function cartaParaCambiar(p: Partida, jugador: Jugador): Carta | null {
  if (p.terminada || p.turno !== jugador || p.mesa.length >= 2 || p.mazo.length === 0) return null
  const m = p.muestra
  const quiere = [1, 3, 10, 11, 12].includes(m.n) ? 7 : [4, 5, 6, 7].includes(m.n) ? 2 : null
  if (quiere == null) return null
  return p.manos[jugador].find((c) => c.palo === p.triunfo && c.n === quiere) ?? null
}

export function cambiarMuestra(p: Partida, jugador: Jugador): Resultado {
  const suya = cartaParaCambiar(p, jugador)
  if (!suya) return { ok: false, error: 'Ahora no puedes cambiar la muestra.' }
  const q = copia(p)
  const i = q.manos[jugador].findIndex((c) => idDe(c) === idDe(suya))
  const vieja = q.mazo.pop() as Carta
  q.manos[jugador][i] = vieja
  q.mazo.push(suya)
  q.muestra = suya
  return { ok: true, partida: q }
}

/** Lo que ve cada uno: su mano, cuántas tiene el otro y el mazo sin su orden. Los puntos, solo al terminar (hay que llevar la cuenta, como en la mesa) */
export interface VistaDePartida {
  id: string
  yo: Jugador
  miMano: Carta[]
  cartasDelOtro: number
  enMazo: number
  /** La muestra mientras siga en el mazo */
  muestra: Carta | null
  triunfo: Palo
  mesa: Jugada[]
  turno: Jugador
  ultimaBaza: Baza | null
  misBazas: number
  susBazas: number
  puedoCambiar: Carta | null
  terminada: boolean
  /** Solo al terminar: [mis puntos, los suyos] */
  resultado: [number, number] | null
}

export function vistaPara(p: Partida, yo: Jugador): VistaDePartida {
  const el = otro(yo)
  return {
    id: p.id,
    yo,
    miMano: p.manos[yo],
    cartasDelOtro: p.manos[el].length,
    enMazo: p.mazo.length,
    muestra: p.mazo.length > 0 ? p.muestra : null,
    triunfo: p.triunfo,
    mesa: p.mesa,
    turno: p.turno,
    ultimaBaza: p.ultimaBaza,
    misBazas: p.ganadas[yo].length / 2,
    susBazas: p.ganadas[el].length / 2,
    puedoCambiar: cartaParaCambiar(p, yo),
    terminada: p.terminada,
    resultado: p.terminada ? [puntos(p.ganadas[yo]), puntos(p.ganadas[el])] : null,
  }
}

/** La brisca para la mesa del servidor: cuando hay dos cartas en la mesa, se recogen solas al segundo y medio (los dos ven quién se la lleva) */
export const PAUSA_DE_LA_BAZA_MS = 1500

export const REGLAS_BRISCA: Reglas<Partida, VistaDePartida> = {
  nueva: (empieza, azar) => nuevaPartida(`${Date.now().toString(36)}${Math.floor(azar() * 1e6).toString(36)}`, comoJugador(empieza), azar),
  empezo: (p) => p.empezo,
  actuar(p, yo, c) {
    if (c.accion === 'jugar' && typeof c.carta === 'string') return echar(p, comoJugador(yo), c.carta)
    if (c.accion === 'cambiar') return cambiarMuestra(p, comoJugador(yo))
    return { ok: false, error: 'Jugada no válida.' }
  },
  vista: vistaPara,
  final(p) {
    if (!p.terminada) return null
    const a = puntos(p.ganadas[0])
    const b = puntos(p.ganadas[1])
    if (a === b) return { ganador: null, motivo: 'Empate a 60', detalle: { puntos: [a, b] } }
    return { ganador: a > b ? 0 : 1, motivo: `${Math.max(a, b)} a ${Math.min(a, b)}`, detalle: { puntos: [a, b] } }
  },
  turno: (p) => (p.terminada || p.mesa.length >= 2 ? null : p.turno),
  pasoSolo(p) {
    if (p.mesa.length !== 2) return null
    return {
      enMs: PAUSA_DE_LA_BAZA_MS,
      paso: (q) => {
        const r = recoger(q)
        return r.ok ? r.partida : q
      },
    }
  },
}

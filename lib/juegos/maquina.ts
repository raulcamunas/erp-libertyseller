import * as AJ from './ajedrez'
import * as B from './brisca'
import type { Dificultad, JuegoId } from './catalogo'
import { otro, type Jugador } from './comun'
import * as DA from './damas'
import * as D from './domino'
import * as PK from './poker'
import * as PU from './pumba'

/**
 * LA MÁQUINA: el rival de cada juego en tres dificultades. Juega con lo que vería una persona en su sitio (su mano, lo que hay en la mesa y lo que
 * ya ha salido): nunca mira las cartas del otro ni el mazo.
 *
 *   · Fácil: se despista. Muchas jugadas al azar, se olvida de cantar ¡Pumba!, busca poco.
 *   · Normal: reglas sensatas (no regalar puntos, echar las fichas gordas, igualar cuando compensa) y busca un par de jugadas.
 *   · Difícil: cuenta cartas (y en el final de la brisca lo calcula todo), calcula la probabilidad de ganar en el póker con miles de repartos
 *     al azar, farolea, y en las damas y el ajedrez busca varias jugadas por delante.
 *
 * La mesa del servidor le pregunta tras cada cambio con `decidir`: devuelve cuánto «piensa» y la jugada, que se calcula al jugar (lo caro, como
 * buscar en el ajedrez, no frena a nadie mientras espera), o null si no tiene nada que hacer. Puro: el azar se le pasa.
 */

export interface Decision {
  enMs: number
  jugada: () => Record<string, unknown> | null
}
type Azar = () => number
/** Para las pruebas: la parte del tiempo de buscar que se usa en las damas y el ajedrez (1 = todo) */
export const RITMO = { busqueda: 1 }
type Cerebro<P> = (p: P, yo: Jugador, d: Dificultad, azar: Azar) => Decision | null

const entre = (azar: Azar, a: number, b: number) => Math.round(a + azar() * (b - a))
function alAzar<T>(xs: readonly T[], azar: Azar): T {
  return xs[Math.floor(azar() * xs.length)]
}
function mejorPor<T>(xs: readonly T[], nota: (x: T) => number): T {
  let mejor = xs[0]
  let n = -Infinity
  for (const x of xs) {
    const v = nota(x)
    if (v > n) {
      n = v
      mejor = x
    }
  }
  return mejor
}
/** Por dificultad */
const segun = <T>(d: Dificultad, v: Record<Dificultad, T>): T => v[d]

// ─── Brisca ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Lo que cuesta gastar una carta (aparte de sus puntos): un triunfo vale más guardado */
function costeBrisca(c: B.Carta, triunfo: B.Palo): number {
  return c.palo === triunfo ? 3 + B.fuerza(c) * 0.7 : B.fuerza(c) * 0.08
}
/** El resultado de una baza para quien echa la segunda: los puntos (+ si la gana, − si no) */
function bazaPara(primera: B.Carta, segunda: B.Carta, triunfo: B.Palo): number {
  const pts = B.valor(primera) + B.valor(segunda)
  return B.ganaLaBaza(primera, segunda, triunfo) === 1 ? pts + 0.5 : -pts
}
/** Probabilidad de que el otro, con `h` cartas de entre `u` desconocidas, tenga alguna de `k` concretas */
function probAlguna(k: number, u: number, h: number): number {
  if (k <= 0 || h <= 0) return 0
  if (k + h > u) return 1
  let ninguna = 1
  for (let i = 0; i < h; i++) ninguna *= (u - k - i) / (u - i)
  return 1 - ninguna
}

/** El final de la brisca (sin mazo): se sabe todo, así que se calcula la mejor jugada (diferencia de puntos de lo que queda) */
function finalBrisca(mia: B.Carta[], suya: B.Carta[], mesa: B.Carta | null, triunfo: B.Palo): { carta: B.Carta; v: number } {
  // `mesa`: la carta que ha echado el otro (yo respondo); null: salgo yo
  const valorDe = (yoMano: B.Carta[], elMano: B.Carta[], salgoYo: boolean): number => {
    if (!yoMano.length || !elMano.length) return 0
    let mejor = -Infinity
    if (salgoYo) {
      for (const c of yoMano) {
        let peor = Infinity
        for (const r of elMano) {
          const ganaEl = B.ganaLaBaza(c, r, triunfo) === 1
          const pts = B.valor(c) + B.valor(r)
          const resto = valorDe(
            yoMano.filter((x) => x !== c),
            elMano.filter((x) => x !== r),
            !ganaEl,
          )
          peor = Math.min(peor, (ganaEl ? -pts : pts) + resto)
        }
        mejor = Math.max(mejor, peor)
      }
      return mejor
    }
    // Sale él: elige lo peor para mí
    let peor = Infinity
    for (const r of elMano) {
      let mio = -Infinity
      for (const c of yoMano) {
        const gano = B.ganaLaBaza(r, c, triunfo) === 1
        const pts = B.valor(c) + B.valor(r)
        mio = Math.max(
          mio,
          (gano ? pts : -pts) +
            valorDe(
              yoMano.filter((x) => x !== c),
              elMano.filter((x) => x !== r),
              gano,
            ),
        )
      }
      peor = Math.min(peor, mio)
    }
    return peor
  }
  let mejor = { carta: mia[0], v: -Infinity }
  for (const c of mia) {
    let v: number
    if (mesa) {
      const gano = B.ganaLaBaza(mesa, c, triunfo) === 1
      const pts = B.valor(c) + B.valor(mesa)
      v =
        (gano ? pts : -pts) +
        valorDe(
          mia.filter((x) => x !== c),
          suya,
          gano,
        )
    } else {
      v = Infinity
      for (const r of suya) {
        const ganaEl = B.ganaLaBaza(c, r, triunfo) === 1
        const pts = B.valor(c) + B.valor(r)
        v = Math.min(
          v,
          (ganaEl ? -pts : pts) +
            valorDe(
              mia.filter((x) => x !== c),
              suya.filter((x) => x !== r),
              !ganaEl,
            ),
        )
      }
    }
    if (v > mejor.v || (v === mejor.v && costeBrisca(c, triunfo) < costeBrisca(mejor.carta, triunfo))) mejor = { carta: c, v }
  }
  return mejor
}

export function jugadaBrisca(p: B.Partida, yo: Jugador, d: Dificultad, azar: Azar): Record<string, unknown> | null {
  const v = B.vistaPara(p, yo)
  if (v.puedoCambiar && (d !== 'facil' || azar() < 0.5)) return { accion: 'cambiar' }
  const mano = v.miMano
  if (!mano.length) return null
  const T = p.triunfo
  const jugar = (c: B.Carta) => ({ accion: 'jugar', carta: B.idDe(c) })
  if (d === 'facil' && azar() < 0.6) return jugar(alAzar(mano, azar))

  // Lo que se sabe: lo ya jugado (las bazas se ven), la mesa, mi mano y la muestra mientras siga en el mazo
  const vistas = new Set([...p.ganadas[0], ...p.ganadas[1], ...mano, ...p.mesa.map((x) => x.carta)].map(B.idDe))
  if (p.mazo.length) vistas.add(B.idDe(p.muestra))
  const desconocidas = B.baraja().filter((c) => !vistas.has(B.idDe(c)))
  const suya = p.mesa.length === 1 ? p.mesa[0].carta : null

  // Sin mazo, las desconocidas son justo las del otro: se calcula todo
  if (d === 'dificil' && p.mazo.length === 0 && desconocidas.length === v.cartasDelOtro) return jugar(finalBrisca(mano, desconocidas, suya, T).carta)

  if (suya) return jugar(mejorPor(mano, (c) => bazaPara(suya, c, T) - costeBrisca(c, T)))
  if (d === 'normal') return jugar(mejorPor(mano, (c) => -(B.valor(c) * 1.6 + costeBrisca(c, T))))
  // Difícil, saliendo: lo que espero de cada carta según lo que puede tener el otro
  const h = v.cartasDelOtro
  const u = desconocidas.length
  return jugar(
    mejorPor(mano, (c) => {
      const leGanan = desconocidas.filter((r) => B.ganaLaBaza(c, r, T) === 1)
      const pg = probAlguna(leGanan.length, u, h)
      // Si me la gana, lo hará con lo más barato; si no, me echará algo sin valor
      return -pg * (B.valor(c) + 2.5) + (1 - pg) * (B.valor(c) + 1) - costeBrisca(c, T)
    }),
  )
}

const cerebroBrisca: Cerebro<B.Partida> = (p, yo, d, azar) => {
  if (p.terminada || p.mesa.length >= 2 || p.turno !== yo) return null
  return { enMs: entre(azar, 750, 1500), jugada: () => jugadaBrisca(p, yo, d, azar) }
}

// ─── Pumba ──────────────────────────────────────────────────────────────────────────────────────────────────────────

function paloParaSota(mano: readonly PU.Carta[], sin: PU.Carta, azar: Azar): PU.Palo {
  const cuenta = new Map<PU.Palo, number>()
  for (const c of mano) if (c !== sin && c.n !== 10) cuenta.set(c.palo, (cuenta.get(c.palo) ?? 0) + 1)
  if (!cuenta.size) return alAzar(PU.PALOS_P, azar)
  return [...cuenta.entries()].sort((a, b) => b[1] - a[1] || azar() - 0.5)[0][0]
}

export function jugadaPumba(p: PU.Pumba, yo: Jugador, d: Dificultad, azar: Azar): Record<string, unknown> | null {
  const v = PU.vistaPumba(p, yo)
  if (v.turno !== yo) return null
  // Con dos en la mano, se canta antes de echar (el fácil se olvida a menudo y se le puede pillar)
  if (v.puedoCantar && v.miMano.length === 2 && !v.cantado[yo] && azar() < segun(d, { facil: 0.45, normal: 0.9, dificil: 1 })) return { accion: 'pumba' }
  const echar = (c: PU.Carta) => ({ accion: 'echar', carta: { palo: c.palo, n: c.n }, ...(c.n === 10 ? { palo: d === 'facil' ? alAzar(PU.PALOS_P, azar) : paloParaSota(v.miMano, c, azar) } : {}) })
  if (v.robada) return echar(v.robada)
  const jugables = v.jugables.map((i) => v.miMano[i])
  if (!jugables.length) return v.puedoRobar ? { accion: 'robar' } : v.puedoPasar ? { accion: 'pasar' } : null
  if (d === 'facil') return echar(alAzar(jugables, azar))
  const rival = v.cartasDelOtro
  const otrasJugables = jugables.length - 1
  return echar(
    mejorPor(jugables, (c) => {
      const delPalo = v.miMano.filter((x) => x !== c && x.palo === c.palo).length
      let nota = delPalo * 1.2 + azar() * 0.4
      if (c.n === 10) nota -= rival <= 2 ? 0 : 6
      if (c.n === 2) nota += 2 + (rival <= 3 ? 4 : 0)
      if (c.n === 1 || c.n === 12) nota += 1.5 + (otrasJugables > 0 ? 2 : 0)
      if (d === 'dificil' && rival <= 1 && PU.esEspecial(c) && c.n !== 10) nota += 6
      return nota
    }),
  )
}

const cerebroPumba: Cerebro<PU.Pumba> = (p, yo, d, azar) => {
  if (p.ganador !== null) return null
  const v = PU.vistaPumba(p, yo)
  // Si no se da cuenta (o no le da tiempo), sigue con lo suyo: en su turno, juega
  if (v.puedoCazar && azar() < segun(d, { facil: 0.35, normal: 0.75, dificil: 1 })) {
    const [a, b] = segun(d, { facil: [2200, 3600], normal: [1300, 2300], dificil: [650, 1100] })
    return { enMs: entre(azar, a, b), jugada: () => ({ accion: 'cazar' }) }
  }
  if (v.sinCantar === yo && v.turno !== yo && azar() < segun(d, { facil: 0.4, normal: 0.85, dificil: 1 })) {
    const [a, b] = segun(d, { facil: [2400, 3800], normal: [1100, 1900], dificil: [350, 600] })
    return { enMs: entre(azar, a, b), jugada: () => ({ accion: 'pumba' }) }
  }
  if (v.turno !== yo) return null
  return { enMs: entre(azar, 800, 1500), jugada: () => jugadaPumba(p, yo, d, azar) }
}

// ─── Dominó ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export function jugadaDomino(p: D.Domino, yo: Jugador, d: Dificultad, azar: Azar): Record<string, unknown> | null {
  const v = D.vistaDomino(p, yo)
  const opciones = Object.entries(v.jugables).flatMap(([id, lados]) => {
    const f = v.miMano.find((x) => D.idFicha(x) === id) as D.Ficha
    return lados.map((lado) => ({ id, lado, f }))
  })
  if (!opciones.length) return v.puedoRobar ? { accion: 'robar' } : v.puedoPasar ? { accion: 'pasar' } : null
  const poner = (o: (typeof opciones)[number]) => ({ accion: 'poner', ficha: o.id, lado: o.lado })
  if (d === 'facil') return poner(alAzar(opciones, azar))
  if (d === 'normal') return poner(mejorPor(opciones, (o) => o.f[0] + o.f[1] + (o.f[0] === o.f[1] ? 2 : 0) + azar() * 0.5))
  // Difícil: echar puntos, guardar variedad, dejar extremos que yo pueda seguir y que al otro probablemente no le casen
  const e = D.extremos(v.linea)
  const enLinea = (x: number) => v.linea.filter((t) => t.a === x || t.b === x).length
  const apuro = v.fichasDelOtro <= 2 ? 2 : 1
  return poner(
    mejorPor(opciones, (o) => {
      const resto = v.miMano.filter((x) => D.idFicha(x) !== o.id)
      let nuevos: [number, number]
      if (!e) nuevos = [o.f[0], o.f[1]]
      else if (o.lado === 'izq') nuevos = [o.f[0] === e[0] ? o.f[1] : o.f[0], e[1]]
      else nuevos = [e[0], o.f[0] === e[1] ? o.f[1] : o.f[0]]
      let nota = o.f[0] + o.f[1] + (o.f[0] === o.f[1] ? 2.5 : 0)
      nota += new Set(resto.flat()).size * 1
      for (const x of new Set(nuevos)) {
        const mias = resto.filter((t) => t[0] === x || t[1] === x).length
        const vistas = enLinea(x) + mias + (o.f[0] === x || o.f[1] === x ? 1 : 0)
        const ocultas = Math.max(0, 7 - vistas)
        nota += Math.min(mias, 2) * 1.5 - ocultas * 1.1 * apuro
      }
      return nota + azar() * 0.3
    }),
  )
}

const cerebroDomino: Cerebro<D.Domino> = (p, yo, d, azar) => {
  if (p.resultado || p.terminada || p.turno !== yo) return null
  return { enMs: entre(azar, 700, 1300), jugada: () => jugadaDomino(p, yo, d, azar) }
}

// ─── Damas ──────────────────────────────────────────────────────────────────────────────────────────────────────────

const filaD = (i: number) => Math.floor(i / 8)
function aplicarDamas(t: readonly DA.Casilla[], m: DA.Movimiento): DA.Casilla[] {
  const q = t.slice()
  const pz = q[m.camino[0]] as DA.Pieza
  const destino = m.camino[m.camino.length - 1]
  q[m.camino[0]] = null
  for (const x of m.capturas) q[x] = null
  q[destino] = !pz.dama && filaD(destino) === (pz.blanca ? 0 : 7) ? { blanca: pz.blanca, dama: true } : pz
  return q
}
function evaluarDamas(t: readonly DA.Casilla[], blancas: boolean): number {
  let s = 0
  for (let i = 0; i < 64; i++) {
    const pz = t[i]
    if (!pz) continue
    const f = filaD(i)
    const c = i % 8
    let v = pz.dama ? 330 : 100 + (pz.blanca ? 7 - f : f) * 5
    if (c >= 2 && c <= 5) v += 4
    if (!pz.dama && (pz.blanca ? f === 7 : f === 0)) v += 6
    s += pz.blanca === blancas ? v : -v
  }
  return s
}
class SinTiempo extends Error {}

function buscarDamas(t: readonly DA.Casilla[], blancas: boolean, profundidad: number, alfa: number, beta: number, hasta: number, nodos: { n: number }, extra = 4): number {
  if ((++nodos.n & 255) === 0 && Date.now() > hasta) throw new SinTiempo()
  const movs = DA.movimientos(t, blancas)
  if (!movs.length) return -100_000 - profundidad
  // Comer no es obligatorio: al llegar al fondo de la búsqueda se puede «quedar quieto» (vale lo que hay) o seguir mirando solo las capturas
  let orden = movs
  if (profundidad <= 0) {
    const quieto = evaluarDamas(t, blancas)
    const caps = movs.filter((m) => m.capturas.length)
    if (!caps.length || extra <= 0 || quieto >= beta) return quieto
    if (quieto > alfa) alfa = quieto
    orden = caps
  }
  for (const m of orden) {
    const v = -buscarDamas(aplicarDamas(t, m), !blancas, profundidad - 1, -beta, -alfa, hasta, nodos, profundidad <= 0 ? extra - 1 : extra)
    if (v > alfa) alfa = v
    if (alfa >= beta) break
  }
  return alfa
}

export function jugadaDamas(p: DA.Damas, yo: Jugador, d: Dificultad, azar: Azar): Record<string, unknown> | null {
  const blancas = p.turnoBlancas
  const movs = DA.movimientos(p.tablero, blancas)
  if (!movs.length) return null
  if (movs.length === 1) return { accion: 'mover', camino: movs[0].camino }
  if (d === 'facil' && azar() < 0.35) return { accion: 'mover', camino: alAzar(movs, azar).camino }
  const maxProf = segun(d, { facil: 1, normal: 3, dificil: 8 })
  const hasta = Date.now() + segun(d, { facil: 200, normal: 400, dificil: 850 }) * RITMO.busqueda
  const ruido = segun(d, { facil: 60, normal: 12, dificil: 3 })
  let elegido = movs[0]
  for (let prof = 1; prof <= maxProf; prof++) {
    try {
      const nodos = { n: 0 }
      let mejor = -Infinity
      let cual = movs[0]
      for (const m of movs) {
        const v = -buscarDamas(aplicarDamas(p.tablero, m), !blancas, prof - 1, -Infinity, Infinity, hasta, nodos) + azar() * ruido
        if (v > mejor) {
          mejor = v
          cual = m
        }
      }
      elegido = cual
    } catch (e) {
      if (e instanceof SinTiempo) break
      throw e
    }
  }
  return { accion: 'mover', camino: elegido.camino }
}

const cerebroDamas: Cerebro<DA.Damas> = (p, yo, d, azar) => {
  if (p.final || DA.jugadorConTurno(p) !== yo) return null
  return { enMs: entre(azar, 500, 1000), jugada: () => jugadaDamas(p, yo, d, azar) }
}

// ─── Ajedrez ────────────────────────────────────────────────────────────────────────────────────────────────────────

const VALOR_PIEZA: Record<string, number> = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 }
// Tablas por casilla (vistas desde las blancas; la fila 0 es la octava)
const PST: Record<string, number[]> = {
  P: [
    0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10,
    10, 5, 0, 0, 0, 0, 0, 0, 0, 0,
  ],
  N: [
    -50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5,
    -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  B: [
    -20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  R: [
    0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5,
    5, 0, 0, 0,
  ],
  Q: [
    -20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0,
    -10, -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  K: [
    -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30,
    -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20,
  ],
}
const MATE = 1_000_000

function evaluarAjedrez(s: AJ.Posicion): number {
  let v = 0
  for (let i = 0; i < 64; i++) {
    const pz = s.tablero[i]
    if (!pz) continue
    const t = pz.toUpperCase()
    const blanca = pz === t
    const casilla = blanca ? i : (7 - (i >> 3)) * 8 + (i & 7)
    const x = VALOR_PIEZA[t] + PST[t][casilla]
    v += blanca ? x : -x
  }
  return s.turno === 'w' ? v : -v
}
const ordenar = (ms: AJ.JugadaA[]) =>
  ms
    .map((m) => ({ m, k: (m.captura ? 10 * VALOR_PIEZA[m.captura.toUpperCase()] - VALOR_PIEZA[m.pieza.toUpperCase()] / 10 : 0) + (m.promocion ? 800 : 0) }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.m)

function quietud(s: AJ.Posicion, alfa: number, beta: number, extra: number, hasta: number, nodos: { n: number }): number {
  if ((++nodos.n & 127) === 0 && Date.now() > hasta) throw new SinTiempo()
  const quieto = evaluarAjedrez(s)
  if (quieto >= beta) return beta
  if (quieto > alfa) alfa = quieto
  if (extra <= 0) return alfa
  for (const m of ordenar(AJ.legales(s).filter((x) => x.captura || x.promocion))) {
    const v = -quietud(AJ.aplicar(s, m), -beta, -alfa, extra - 1, hasta, nodos)
    if (v >= beta) return beta
    if (v > alfa) alfa = v
  }
  return alfa
}

function buscarAjedrez(s: AJ.Posicion, prof: number, alfa: number, beta: number, ply: number, extra: number, hasta: number, nodos: { n: number }): number {
  if ((++nodos.n & 127) === 0 && Date.now() > hasta) throw new SinTiempo()
  const ms = AJ.legales(s)
  if (!ms.length) return AJ.enJaque(s) ? -MATE + ply : 0
  if (s.medio >= 100) return 0
  if (prof <= 0) return extra > 0 ? quietud(s, alfa, beta, extra, hasta, nodos) : evaluarAjedrez(s)
  for (const m of ordenar(ms)) {
    const v = -buscarAjedrez(AJ.aplicar(s, m), prof - 1, -beta, -alfa, ply + 1, extra, hasta, nodos)
    if (v > alfa) alfa = v
    if (alfa >= beta) break
  }
  return alfa
}

const claveAJ = (s: AJ.Posicion) => `${s.tablero.map((x) => x ?? '.').join('')} ${s.turno} ${s.enroques} ${s.alPaso ?? '-'}`

export function jugadaAjedrez(p: AJ.Ajedrez, yo: Jugador, d: Dificultad, azar: Azar): Record<string, unknown> | null {
  const s = p.pos
  const ms = ordenar(AJ.legales(s))
  if (!ms.length) return null
  const mover = (m: AJ.JugadaA) => ({ accion: 'mover', de: m.de, a: m.a, promocion: m.promocion ? m.promocion.toUpperCase() : undefined })
  if (ms.length === 1) return mover(ms[0])
  const maxProf = segun(d, { facil: 1, normal: 2, dificil: 5 })
  const extra = segun(d, { facil: 0, normal: 3, dificil: 6 })
  const hasta = Date.now() + segun(d, { facil: 150, normal: 450, dificil: 1200 }) * RITMO.busqueda
  // Algo de ruido para que no juegue siempre igual (el fácil, mucho: se equivoca)
  const ruido = segun(d, { facil: 220, normal: 30, dificil: p.historial.length < 12 ? 14 : 2 })
  const vistas = new Set(p.claves)
  let elegido = ms[0]
  let ordenRaiz = ms
  for (let prof = 1; prof <= maxProf; prof++) {
    try {
      const nodos = { n: 0 }
      const notas: { m: AJ.JugadaA; v: number }[] = []
      let alfa = -Infinity
      for (const m of ordenRaiz) {
        const hijo = AJ.aplicar(s, m)
        let v = -buscarAjedrez(hijo, prof - 1, -Infinity, -alfa + ruido, 1, extra, hasta, nodos)
        // Si va ganando, no repetir posiciones (eso acaba en tablas)
        if (v > 50 && vistas.has(claveAJ(hijo))) v -= 150
        v += azar() * ruido
        notas.push({ m, v })
        if (v > alfa) alfa = v
      }
      notas.sort((a, b) => b.v - a.v)
      elegido = notas[0].m
      ordenRaiz = notas.map((x) => x.m)
      if (notas[0].v > MATE / 2) break
    } catch (e) {
      if (e instanceof SinTiempo) break
      throw e
    }
  }
  return mover(elegido)
}

const cerebroAjedrez: Cerebro<AJ.Ajedrez> = (p, yo, d, azar) => {
  if (p.final || AJ.jugadorConTurno(p) !== yo) return null
  return { enMs: entre(azar, d === 'dificil' ? 150 : 450, d === 'dificil' ? 400 : 900), jugada: () => jugadaAjedrez(p, yo, d, azar) }
}

// ─── Póker ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** La probabilidad de ganar con mis cartas contra una mano cualquiera, repartiendo al azar lo que falta `n` veces */
export function equidad(mias: readonly PK.CartaF[], comunes: readonly PK.CartaF[], n: number, azar: Azar): number {
  const usadas = new Set([...mias, ...comunes].map(PK.idCartaF))
  const resto = PK.baraja52().filter((c) => !usadas.has(PK.idCartaF(c)))
  const faltan = 5 - comunes.length
  let gana = 0
  for (let i = 0; i < n; i++) {
    // Las primeras (2 + faltan) de una mezcla parcial
    const k = 2 + faltan
    for (let j = 0; j < k; j++) {
      const r = j + Math.floor(azar() * (resto.length - j))
      ;[resto[j], resto[r]] = [resto[r], resto[j]]
    }
    const mesa = [...comunes, ...resto.slice(2, k)]
    const c = PK.comparar(PK.mejorJugada([...mias, ...mesa]).valor, PK.mejorJugada([resto[0], resto[1], ...mesa]).valor)
    gana += c > 0 ? 1 : c === 0 ? 0.5 : 0
  }
  return gana / n
}

export function jugadaPoker(p: PK.Poker, yo: Jugador, d: Dificultad, azar: Azar): Record<string, unknown> | null {
  const op = PK.opcionesDe(p, yo)
  if (!op) return null
  const eq = equidad(p.privadas[yo], p.comunes, segun(d, { facil: 60, normal: 220, dificil: 600 }), azar)
  const o = otro(yo)
  const bote = p.bote + p.apuestas[0] + p.apuestas[1]
  const aIgualar = op.igualar
  const odds = aIgualar > 0 ? aIgualar / (bote + aIgualar) : 0
  const tardio = p.fase === 'turn' || p.fase === 'river'
  const subir = (fraccion: number) => {
    if (!op.puedeSubir) return aIgualar > 0 ? { accion: 'igualar' } : { accion: 'pasar' }
    const hasta = Math.round(op.apuestaRival + Math.max(p.ciegas[1], bote * fraccion))
    if (hasta >= op.subirMax) return { accion: 'todo' }
    return { accion: 'subir', hasta: Math.max(op.subirMin, hasta) }
  }
  const seguir = () => (aIgualar > 0 ? { accion: 'igualar' } : { accion: 'pasar' })
  const dejar = () => (aIgualar > 0 ? { accion: 'retirarse' } : { accion: 'pasar' })

  if (d === 'facil') {
    if (eq > 0.82 && azar() < 0.6) return subir(0.5)
    if (aIgualar === 0) return azar() < 0.15 ? subir(0.4) : { accion: 'pasar' }
    return eq > 0.3 || azar() < 0.35 ? seguir() : dejar()
  }
  if (d === 'normal') {
    if (aIgualar === 0) {
      if (eq > 0.68) return subir(0.6 + azar() * 0.2)
      if (eq > 0.52 && azar() < 0.35) return subir(0.5)
      return { accion: 'pasar' }
    }
    if (eq > 0.78) return subir(0.8)
    return eq > odds + 0.04 ? seguir() : dejar()
  }
  // Difícil: si el otro aprieta fuerte, su mano suele ser mejor que una cualquiera
  const presion = aIgualar > bote * 0.6 ? 0.08 : aIgualar > bote * 0.3 ? 0.04 : 0
  const e = eq - presion
  const corto = p.fichas[yo] < bote * 1.2
  if (aIgualar === 0) {
    if (e > 0.9 && p.fase === 'flop' && azar() < 0.3) return { accion: 'pasar' }
    if (e > 0.62) return subir(0.5 + azar() * 0.5)
    if (tardio && e < 0.3 && azar() < 0.18) return subir(0.6)
    if (p.fase === 'flop' && e > 0.36 && e < 0.52 && azar() < 0.3) return subir(0.5)
    return { accion: 'pasar' }
  }
  if (e > 0.82) return corto ? { accion: 'todo' } : subir(0.9 + azar() * 0.4)
  if (e > odds + 0.02 || aIgualar <= bote * 0.12) return seguir()
  if (p.fase === 'river' && azar() < 0.05 && p.fichas[o] > 0) return subir(1)
  return dejar()
}

const cerebroPoker: Cerebro<PK.Poker> = (p, yo, d, azar) => {
  if (p.terminada) return null
  const o = otro(yo)
  // Se sienta en cuanto lo hace el otro, con lo mismo que él
  if (!p.sentado[yo] && p.sentado[o]) {
    const cantidad = Math.min(PK.compraMaxima(p), Math.max(PK.compraMinima(p), p.compras[o] || PK.compraMinima(p) * 5))
    return { enMs: entre(azar, 900, 1600), jugada: () => ({ accion: 'sentarse', cantidad }) }
  }
  const enMano = p.fase !== 'espera' && p.fase !== 'fin'
  // Sin fichas: se levanta y la sesión acaba (le has ganado)
  if (p.sentado[yo] && p.fichas[yo] === 0 && !enMano && PK.turnoDelPoker(p) === yo) return { enMs: entre(azar, 1600, 2400), jugada: () => ({ accion: 'levantarse' }) }
  if (!PK.opcionesDe(p, yo)) return null
  return { enMs: entre(azar, 1000, 2300), jugada: () => jugadaPoker(p, yo, d, azar) }
}

// ─── Para la mesa ───────────────────────────────────────────────────────────────────────────────────────────────────

const CEREBROS: Record<JuegoId, Cerebro<never>> = {
  brisca: cerebroBrisca as Cerebro<never>,
  pumba: cerebroPumba as Cerebro<never>,
  poker: cerebroPoker as Cerebro<never>,
  domino: cerebroDomino as Cerebro<never>,
  damas: cerebroDamas as Cerebro<never>,
  ajedrez: cerebroAjedrez as Cerebro<never>,
}

/** Lo que quiere hacer la máquina (sentada en `yo`) con la partida como está, o null si nada */
export function decidir(juego: JuegoId, partida: object, yo: Jugador, d: Dificultad, azar: Azar = Math.random): Decision | null {
  return (CEREBROS[juego] as Cerebro<object>)(partida, yo, d, azar)
}

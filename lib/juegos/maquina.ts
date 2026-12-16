import * as AJ from './ajedrez'
import * as B from './brisca'
import type { Dificultad, JuegoId } from './catalogo'
import { azarFijo, type Asiento, type Jugador } from './comun'
import * as DA from './damas'
import * as D from './domino'
import * as PK from './poker'
import * as PO from './poo'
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
/** Los de los juegos de más de dos: el sitio puede ser cualquiera */
type CerebroN<P> = (p: P, yo: Asiento, d: Dificultad, azar: Azar) => Decision | null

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

/**
 * CUÁNTO «PIENSA» EN SU TURNO (Raúl, 12 dic 2026: «cuando juegas con la IA va muy rápido todo, en todos los juegos»). Antes contestaba entre
 * medio segundo y segundo y medio, casi encima de la animación de tu jugada (en el ajedrez difícil, en 0,15 s más la búsqueda). Ahora tarda lo
 * que una persona: 1,5-3 s, menos cuando solo tiene una salida (`solo`), y alguna vez (`rato`, la probabilidad) se lo piensa un poco más. Lo que
 * es una carrera no cambia: cantar ¡Pumba!, pillar al otro sin cantar y el ¡Ocupado! dentro de su ventana, donde la rapidez es parte del juego.
 */
function pensar(azar: Azar, [a, b]: readonly [number, number], op: { solo?: boolean; rato?: number } = {}): number {
  if (op.solo) return entre(azar, 900, 1400)
  const t = entre(azar, a, b)
  return op.rato && azar() < op.rato ? t + entre(azar, 900, 1800) : t
}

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
  return { enMs: pensar(azar, [1500, 2700], { solo: p.manos[yo].length === 1, rato: 0.1 }), jugada: () => jugadaBrisca(p, yo, d, azar) }
}

// ─── Pumba ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** El color que más tiene en la mano (sin contar `sin` ni los comodines) */
function colorParaComodin(mano: readonly PU.Carta[], sin: PU.Carta, azar: Azar): PU.Color {
  const cuenta = new Map<PU.Color, number>()
  for (const c of mano) if (c.id !== sin.id && c.color) cuenta.set(c.color, (cuenta.get(c.color) ?? 0) + 1)
  if (!cuenta.size) return alAzar(PU.COLORES, azar)
  return [...cuenta.entries()].sort((a, b) => b[1] - a[1] || azar() - 0.5)[0][0]
}

export function jugadaPumba(p: PU.Pumba, yo: Asiento, d: Dificultad, azar: Azar): Record<string, unknown> | null {
  const v = PU.vistaPumba(p, yo)
  if (v.turno !== yo) return null
  // Con dos en la mano, se canta antes de echar (el fácil se olvida a menudo y se le puede pillar)
  if (!v.carrera && v.puedoCantar && v.miMano.length === 2 && !v.cantado[yo] && azar() < segun(d, { facil: 0.45, normal: 0.9, dificil: 1 })) return { accion: 'pumba' }
  const echar = (c: PU.Carta) => ({
    accion: 'echar',
    carta: c.id,
    ...(PU.esComodin(c) ? { color: d === 'facil' ? alAzar(PU.COLORES, azar) : colorParaComodin(v.miMano, c, azar) } : {}),
  })
  if (v.robada) return echar(v.robada)
  const jugables = v.jugables.map((i) => v.miMano[i])
  if (!jugables.length) return v.puedoRobar ? { accion: 'robar' } : v.puedoPasar ? { accion: 'pasar' } : null
  if (d === 'facil') return echar(alAzar(jugables, azar))
  // `siguiente`: las del que juega después (a quien le caen el Chúpate y el Salta); `rival`: las del que va mejor (a dos, el mismo)
  const vivos = v.otros.filter((o) => !o.fuera)
  const siguiente = v.cartasDelOtro
  const rival = vivos.length ? Math.min(...vivos.map((o) => o.cartas)) : siguiente
  const otrasJugables = jugables.length - 1
  return echar(
    mejorPor(jugables, (c) => {
      // Mejor seguir por el color del que más tiene, y guardarse los comodines para cuando hagan falta
      const delColor = c.color ? v.miMano.filter((x) => x.id !== c.id && x.color === c.color).length : 0
      let nota = delColor * 1.2 + azar() * 0.4
      if (c.valor === 'color') nota += rival <= 2 ? 1 : -6
      if (c.valor === 'mas4') nota += v.acumulado ? 0 : rival <= 2 ? 3 : -8
      if (c.valor === 'mas2') nota += 2 + (siguiente <= 3 ? 4 : 0)
      if (c.valor === 'salta') nota += 1.5 + (vivos.length <= 1 && otrasJugables > 0 ? 2 : 0) + (siguiente <= 2 ? 3 : 0)
      // A más de dos, la Vuelta sirve para que no juegue el que va a ganar
      if (c.valor === 'vuelta') nota += 1.5 + (vivos.length <= 1 && otrasJugables > 0 ? 2 : 0) + (vivos.length > 1 && siguiente <= 2 && siguiente < (vivos[vivos.length - 1]?.cartas ?? 99) ? 3 : 0)
      if (d === 'dificil' && siguiente <= 1 && PU.esEspecial(c) && c.valor !== 'color') nota += 6
      // El difícil suelta antes los números altos (por si acaso) y cambia de color hacia el suyo
      if (d === 'dificil' && typeof c.valor === 'number') nota += c.valor * 0.05
      return nota
    }),
  )
}

/**
 * La máquina en la carrera del ¡Pumba!: si se da cuenta y cuánto tarda en pulsar. Fijo para cada carrera (sale de su número y del sitio), para que
 * aunque se vuelva a pensar tras cada cambio de la mesa no cambie de idea ni de tiempo. El tiempo es de reacción, como el de las personas
 */
export function reaccionEnCarrera(k: Pick<PU.Carrera, 'n' | 'de' | 'desde'>, yo: Asiento, d: Dificultad): number | null {
  const az = azarFijo((k.n + 1) * 7919 + (yo + 1) * 104729 + (k.desde % 99991))
  const suya = k.de === yo
  if (az() >= segun(d, suya ? { facil: 0.45, normal: 0.85, dificil: 1 } : { facil: 0.5, normal: 0.85, dificil: 1 })) return null
  const [a, b] = segun(d, suya ? { facil: [1100, 2300], normal: [480, 900], dificil: [290, 500] } : { facil: [1000, 2200], normal: [520, 950], dificil: [310, 540] })
  return Math.round(a + az() * (b - a))
}

const cerebroPumba: CerebroN<PU.Pumba> = (p, yo, d, azar) => {
  if (p.ganador !== null) return null
  const v = PU.vistaPumba(p, yo)
  const k = p.carrera
  // La carrera del ¡Pumba!: pulsa cuando le toca según su reacción (desde que se abrió, como una persona desde que le sale el botón)
  if (k && v.puedoCantar) {
    const reaccion = reaccionEnCarrera(k, yo, d)
    if (reaccion !== null) {
      const pasado = Date.now() - k.desde
      return { enMs: Math.max(0, reaccion - pasado), jugada: () => ({ accion: 'pumba', carrera: k.n, t: Math.max(0, Date.now() - k.desde) }) }
    }
  }
  if (v.turno !== yo) return null
  // La que acaba de robar sale antes (ya la está mirando); sin nada que echar, roba o pasa sin pensarlo mucho
  return { enMs: v.robada ? entre(azar, 900, 1500) : pensar(azar, [1400, 2500], { solo: !v.jugables.length }), jugada: () => jugadaPumba(p, yo, d, azar) }
}

// ─── Dominó ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export function jugadaDomino(p: D.Domino, yo: Asiento, d: Dificultad, azar: Azar): Record<string, unknown> | null {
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

const cerebroDomino: CerebroN<D.Domino> = (p, yo, d, azar) => {
  if (p.resultado || p.terminada || p.turno !== yo) return null
  // Con una ficha que poner (o ninguna: roba o pasa), sin pensarlo mucho
  const opciones = Object.values(D.vistaDomino(p, yo).jugables).reduce((n, lados) => n + lados.length, 0)
  return { enMs: pensar(azar, [1400, 2600], { solo: opciones <= 1 }), jugada: () => jugadaDomino(p, yo, d, azar) }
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
  // A esto se le suma lo que busca al jugar (hasta 0,2 / 0,4 / 0,85 s): en total, 1,6-2,8 s. Si está obligado (comer con la única que puede), menos
  const [a, b] = segun(d, { facil: [1400, 2600], normal: [1200, 2400], dificil: [800, 2000] } as const)
  return { enMs: pensar(azar, [a, b], { solo: DA.movimientos(p.tablero, p.turnoBlancas).length === 1, rato: 0.08 }), jugada: () => jugadaDamas(p, yo, d, azar) }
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
  // A esto se le suma lo que busca al jugar (0,15 / 0,45 / 1,2 s): en total, 1,4-2,6 / 1,8-3,2 / 2,2-3,6 s, y en el medio juego a veces más
  const [a, b] = segun(d, { facil: [1250, 2450], normal: [1350, 2750], dificil: [1000, 2400] } as const)
  const rato = p.historial.length > 8 ? segun(d, { facil: 0.05, normal: 0.12, dificil: 0.18 }) : 0
  return { enMs: pensar(azar, [a, b], { solo: AJ.legales(p.pos).length === 1, rato }), jugada: () => jugadaAjedrez(p, yo, d, azar) }
}

// ─── Póker ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** La probabilidad de ganar con mis cartas contra `rivales` manos cualquiera, repartiendo al azar lo que falta `n` veces (un empate cuenta a partes) */
export function equidad(mias: readonly PK.CartaF[], comunes: readonly PK.CartaF[], n: number, azar: Azar, rivales = 1): number {
  const usadas = new Set([...mias, ...comunes].map(PK.idCartaF))
  const resto = PK.baraja52().filter((c) => !usadas.has(PK.idCartaF(c)))
  const faltan = 5 - comunes.length
  const r = Math.max(1, Math.min(5, rivales))
  let gana = 0
  for (let i = 0; i < n; i++) {
    // Las primeras (2·rivales + faltan) de una mezcla parcial
    const k = 2 * r + faltan
    for (let j = 0; j < k; j++) {
      const x = j + Math.floor(azar() * (resto.length - j))
      ;[resto[j], resto[x]] = [resto[x], resto[j]]
    }
    const mesa = [...comunes, ...resto.slice(2 * r, k)]
    const mio = PK.mejorJugada([...mias, ...mesa]).valor
    let empates = 0
    let pierde = false
    for (let o = 0; o < r && !pierde; o++) {
      const c = PK.comparar(mio, PK.mejorJugada([resto[2 * o], resto[2 * o + 1], ...mesa]).valor)
      if (c < 0) pierde = true
      else if (c === 0) empates++
    }
    if (!pierde) gana += 1 / (empates + 1)
  }
  return gana / n
}

export function jugadaPoker(p: PK.Poker, yo: Asiento, d: Dificultad, azar: Azar): Record<string, unknown> | null {
  const op = PK.opcionesDe(p, yo)
  if (!op) return null
  const sitios = p.sentado.map((_, i) => i)
  const enMano = (j: Asiento) => (p.enMano ? Boolean(p.enMano[j]) : (p.privadas[j]?.length ?? 0) > 0)
  const rivales = sitios.filter((j) => j !== yo && enMano(j))
  // Contra más gente, menos manos de prueba (cada una cuesta más), y no menos de 40
  const pruebas = Math.max(40, Math.round(segun(d, { facil: 60, normal: 220, dificil: 600 }) / Math.sqrt(rivales.length)))
  const eq = equidad(p.privadas[yo], p.comunes, pruebas, azar, rivales.length)
  // Lo que «debería» ganar contra tantos: a dos, la mitad; a tres, un tercio… Se compara la equidad con eso
  const justo = 1 / (rivales.length + 1)
  const e1 = eq >= justo ? 0.5 + (0.5 * (eq - justo)) / (1 - justo) : (0.5 * eq) / justo
  const bote = p.bote + p.apuestas.reduce((t, x) => t + x, 0)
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

  // Las cuentas de las apuestas usan la equidad de verdad (eq) contra el precio; las de fuerza, la equivalente a mano a mano (e1)
  if (d === 'facil') {
    if (e1 > 0.82 && azar() < 0.6) return subir(0.5)
    if (aIgualar === 0) return azar() < 0.15 ? subir(0.4) : { accion: 'pasar' }
    return e1 > 0.3 || azar() < 0.35 ? seguir() : dejar()
  }
  if (d === 'normal') {
    if (aIgualar === 0) {
      if (e1 > 0.68) return subir(0.6 + azar() * 0.2)
      if (e1 > 0.52 && azar() < 0.35) return subir(0.5)
      return { accion: 'pasar' }
    }
    if (e1 > 0.78) return subir(0.8)
    return eq > odds + 0.04 ? seguir() : dejar()
  }
  // Difícil: si alguien aprieta fuerte, su mano suele ser mejor que una cualquiera
  const presion = aIgualar > bote * 0.6 ? 0.08 : aIgualar > bote * 0.3 ? 0.04 : 0
  const e = e1 - presion
  const corto = p.fichas[yo] < bote * 1.2
  if (aIgualar === 0) {
    if (e > 0.9 && p.fase === 'flop' && azar() < 0.3) return { accion: 'pasar' }
    if (e > 0.62) return subir(0.5 + azar() * 0.5)
    // Faroles, solo con poca gente en la mano
    if (rivales.length <= 2 && tardio && e < 0.3 && azar() < 0.18) return subir(0.6)
    if (rivales.length <= 2 && p.fase === 'flop' && e > 0.36 && e < 0.52 && azar() < 0.3) return subir(0.5)
    return { accion: 'pasar' }
  }
  // Con todo solo si se puede subir (si los demás ya van con todo, se iguala)
  if (e > 0.82) return corto && op.puedeSubir ? { accion: 'todo' } : subir(0.9 + azar() * 0.4)
  if (eq - presion / 2 > odds + 0.02 || aIgualar <= bote * 0.12) return seguir()
  if (rivales.length === 1 && p.fase === 'river' && azar() < 0.05 && rivales.some((j) => p.fichas[j] > 0)) return subir(1)
  return dejar()
}

const cerebroPoker: CerebroN<PK.Poker> = (p, yo, d, azar) => {
  if (p.terminada || yo >= p.sentado.length) return null
  const enMano = p.fase !== 'espera' && p.fase !== 'fin'
  // Se sienta en cuanto lo hace alguien, con lo mismo que el que más ha puesto (antes de la primera mano; luego, si se ha ido, no vuelve)
  if (!p.sentado[yo]) {
    if (p.mano > 0 || p.fuera?.[yo] || !p.sentado.some(Boolean)) return null
    const puesto = Math.max(0, ...p.compras.filter((_, i) => i !== yo))
    const cantidad = Math.min(PK.compraMaxima(p), Math.max(PK.compraMinima(p), puesto || PK.compraMinima(p) * 5))
    return { enMs: entre(azar, 1200, 2000) + yo * 150, jugada: () => ({ accion: 'sentarse', cantidad }) }
  }
  // Sin fichas: se levanta (le has ganado). A dos se acaba la sesión; a más, sigue sin ella
  if (p.fichas[yo] === 0 && !enMano && p.mano > 0) return { enMs: entre(azar, 1800, 2600), jugada: () => ({ accion: 'levantarse' }) }
  if (!PK.opcionesDe(p, yo)) return null
  return { enMs: pensar(azar, [1500, 3000], { rato: 0.12 }), jugada: () => jugadaPoker(p, yo, d, azar) }
}

// ─── Poo Fighters ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Lo que vale una carta en la mano (para dar o tirar la que menos) */
const VALOR_POO: Record<PO.Tipo, number> = {
  papel: 100,
  diarrea: -60,
  retortijon: -60,
  ocupado: 32,
  estrenimiento: 30,
  laxante: 28,
  panal: 24,
  aguantarse: 22,
  desatascador: 19,
  tierra: 19,
  cola: 17,
  colaya: 17,
  olfatear: 15,
  chivatazo: 14,
  gemelos: 14,
  cadena: 14,
  rollo: 13,
  fetida: 12,
  pasame: 12,
  melopido: 10,
  apagon: 9,
  vater: 8,
  cena: 8,
  salvaje: 8,
  manchar: 6,
  atracon: 2,
  rockera: 4,
  ninja: 4,
  culturista: 4,
  gafas: 4,
  princesa: 4,
}

/** El peligro de robar ahora: la probabilidad de que la de arriba sea una bomba (con lo que sé) y si sería mortal */
export function peligroPoo(v: PO.VistaPoo): { p: number; mortal: boolean; arriba: PO.Tipo | null } {
  const arriba = v.conocidas.find((k) => k.pos === 0)?.t ?? null
  const papel = v.miMano.some((c) => c.t === 'papel')
  const guardo = v.miMano.some((c) => c.t === 'panal') && !v.miMano.some((c) => c.t === 'diarrea')
  if (arriba) {
    const bomba = PO.esBomba(arriba)
    const mortal = arriba === 'retortijon' ? v.conocidas.some((k) => k.pos === 0 && k.t === 'retortijon') : bomba && !papel && !guardo
    return { p: bomba ? 1 : 0, mortal, arriba }
  }
  const sabidas = v.conocidas.length
  const bombasSabidas = v.conocidas.filter((k) => PO.esBomba(k.t)).length
  const p = Math.max(0, v.bombasEnMazo - bombasSabidas) / Math.max(1, v.enMazo - sabidas)
  return { p, mortal: !papel && !guardo, arriba: null }
}

const QUITAN_EL_ROBO: readonly PO.Tipo[] = ['laxante', 'estrenimiento', 'aguantarse', 'tierra', 'fetida', 'desatascador']

export function jugadaPoo(p: PO.Poo, yo: Asiento, d: Dificultad, azar: Azar): Record<string, unknown> | null {
  const v = PO.vistaPoo(p, yo)
  const f = v.fase
  const mano = v.miMano
  // A más de dos: contra quién. Para robarle, al que más cartas tiene (más fácil que tenga papel); el Apagón y Me lo pido, al siguiente
  const rivales = v.otros.filter((o) => !o.fuera)
  const masCartas = rivales.length ? mejorPor(rivales, (o) => o.mano.length + azar() * 0.5).a : v.siguiente
  const de = (t: PO.Tipo) => mano.filter((c) => c.t === t)
  const tengo = (t: PO.Tipo) => mano.some((c) => c.t === t)
  const peor = (cs: readonly PO.CartaVista[]) => mejorPor(cs, (c) => -(c.t ? VALOR_POO[c.t] : 0) + azar() * 0.5)
  const listo = d !== 'facil'
  const pel = peligroPoo(v)

  // ── Contestar ──
  if (f.t === 'aire') {
    if (f.espera !== yo && !(f.espera === null && f.j !== yo)) return null
    if (!v.puedoOcupado) return f.espera === yo ? { accion: 'vale' } : null
    const contraMi = f.j !== yo
    const viva = f.ocupados.length % 2 === 0
    // Si la jugada es del otro y sigue viva, ¿me hace daño? Si es mía y la han cortado, ¿me importa?
    let importancia = 0
    const j = f.jugada
    if (j.t === 'pareja' || j.t === 'trio') importancia = tengo('papel') ? 0.85 : 0.45
    else if (j.t === 'cinco') importancia = 0.3
    else {
      const t = j.tipo
      if (t === 'laxante') importancia = contraMi ? 0.5 + pel.p : 0.7
      else if (t === 'gemelos') importancia = tengo('gemelos') ? 1 : 0.1
      else if (t === 'pasame') importancia = tengo('papel') ? 0.6 : 0.3
      else if (t === 'aguantarse' || t === 'estrenimiento' || t === 'tierra' || t === 'fetida') importancia = contraMi ? (pel.arriba && PO.esBomba(pel.arriba) ? 0.9 : 0.15) : 0.6
      else if (t === 'melopido') importancia = 0.35
      else if (t === 'apagon' || t === 'manchar') importancia = 0.2
      else importancia = 0.12
    }
    const quiere = contraMi ? viva : !viva
    const prob = importancia * segun(d, { facil: 0.35, normal: 0.75, dificil: 1 })
    if (quiere && azar() < prob) return { accion: 'ocupado' }
    return f.espera === yo ? { accion: 'vale' } : null
  }
  if (f.t === 'explota') return f.j === yo ? { accion: listo || azar() < 0.5 ? 'guardar' : 'papel' } : null
  if (f.t === 'colocar') {
    if (f.j !== yo) return null
    // ¿Quién roba después? Si me quedan turnos, yo: la escondo lejos. Si no, el otro: arriba (o casi)
    const yoDespues = v.turno === yo && v.turnos > 1
    if (d === 'facil' || f.que === 'tierra') return { accion: 'colocar', pos: 'azar' }
    if (yoDespues) return { accion: 'colocar', pos: Math.max(0, v.enMazo - Math.floor(azar() * 3)) }
    const pos = d === 'dificil' ? (f.que === 'retortijon' ? 0 : azar() < 0.6 ? 0 : 1) : Math.floor(azar() * Math.min(4, v.enMazo + 1))
    return { accion: 'colocar', pos: Math.min(pos, v.enMazo) }
  }
  if (f.t === 'ordenar') {
    if (f.j !== yo || !f.cartas) return null
    const cartas = f.cartas
    if (d === 'facil') return { accion: 'ordenar', ids: [...cartas].sort(() => azar() - 0.5).map((c) => c.id) }
    const buenas = cartas.filter((c) => !PO.esBomba(c.t))
    const malas = cartas.filter((c) => PO.esBomba(c.t))
    // La bomba para el otro: si robo yo ahora, la segunda; si me la puedo saltar (o no es mi turno), la primera
    const meLaSalto = v.turno !== yo || mano.some((c) => c.t && QUITAN_EL_ROBO.includes(c.t))
    const orden = meLaSalto ? [...malas, ...buenas] : [...buenas.slice(0, 1), ...malas, ...buenas.slice(1)]
    return { accion: 'ordenar', ids: orden.map((c) => c.id) }
  }
  if (f.t === 'dar') {
    if (f.de !== yo || !mano.length) return null
    const diarrea = de('diarrea')[0]
    if (diarrea && d === 'dificil') return { accion: 'dar', id: diarrea.id }
    const resto = mano.filter((c) => c.t !== 'diarrea')
    return { accion: 'dar', id: (resto.length ? peor(resto) : mano[0]).id }
  }
  if (f.t === 'eligen') {
    if (f.faltan[0] !== yo || !mano.length) return null
    const diarrea = de('diarrea')[0]
    if (diarrea && listo) return { accion: 'elegir', id: diarrea.id }
    return { accion: 'elegir', id: (mano.filter((c) => c.t !== 'diarrea').length ? peor(mano.filter((c) => c.t !== 'diarrea')) : mano[0]).id }
  }
  if (f.t === 'rebuscar') {
    if (f.j !== yo) return null
    const opciones = v.descarteIds.map((id, i) => ({ id, t: v.descarte[i] })).filter((c) => !f.sin.includes(c.id))
    if (!opciones.length) return null
    return { accion: 'rebuscar', id: mejorPor(opciones, (c) => VALOR_POO[c.t] + azar()).id }
  }

  // ── Mi turno ──
  if (!v.puedoRobar) return null
  const robar = { accion: 'robar' }
  const una = (t: PO.Tipo) => ({ accion: 'jugar', ids: [de(t)[0].id], a: t === 'apagon' || t === 'melopido' ? v.siguiente : masCartas })
  // A oscuras: si da miedo, prueba suerte con una carta; si no, roba
  if (v.aCiegas) return mano.length && (pel.p > 0.25 || azar() < 0.2) ? { accion: 'jugar', ids: [alAzar(mano, azar).id] } : robar
  const riesgo = pel.mortal ? pel.p : pel.p * 0.3
  const umbral = segun(d, { facil: 0.55, normal: 0.34, dificil: 0.15 })
  // La normal a veces roba sin pensar
  if (d === 'normal' && riesgo < 0.6 && azar() < 0.12) return robar
  const suCartas = Math.max(0, ...rivales.map((o) => o.mano.length))

  // Lo de fastidiar, antes de pensar en robar
  if (suCartas > 0) {
    // Trío: pedir papel (o un ¡Ocupado! si ya tengo papel)
    const porTipo = new Map<PO.Tipo, PO.CartaVista[]>()
    for (const c of mano) if (c.t && PO.CARTAS[c.t].clase === 'caca') porTipo.set(c.t, [...(porTipo.get(c.t) ?? []), c])
    const salvajes = de('salvaje')
    const grupos = [...porTipo.entries()].filter(([t]) => t !== 'salvaje').map(([, cs]) => [...cs, ...salvajes])
    if (!grupos.length && salvajes.length >= 2) grupos.push(salvajes)
    const trio = grupos.find((g) => g.length >= 3)
    const pareja = grupos.find((g) => g.length >= 2)
    const animo = segun(d, { facil: 0.25, normal: 0.55, dificil: 0.85 })
    if (trio && listo && azar() < animo) return { accion: 'jugar', ids: trio.slice(0, 3).map((c) => c.id), pide: tengo('papel') && d === 'dificil' ? 'ocupado' : 'papel', a: masCartas }
    if (pareja && azar() < animo) return { accion: 'jugar', ids: pareja.slice(0, 2).map((c) => c.id), a: masCartas }
    if (tengo('pasame') && azar() < animo * 0.8) return una('pasame')
    if (tengo('gemelos') && azar() < animo * 0.6) return una('gemelos')
    if (tengo('manchar') && azar() < animo * 0.3) return una('manchar')
    if (tengo('apagon') && azar() < animo * 0.35) return una('apagon')
  }
  // Una Diarrea guardada: al mazo con el váter o, mejor, encima del todo con la Cena si luego me la salto
  if (tengo('diarrea') && listo) {
    if (tengo('cena') && mano.some((c) => c.t && QUITAN_EL_ROBO.slice(0, 3).includes(c.t))) return una('cena')
    if (tengo('vater')) return una('vater')
  }
  if (tengo('melopido') && pel.p < 0.1 && azar() < 0.5) return una('melopido')
  if (tengo('atracon') && (d === 'facil' ? azar() < 0.15 : pel.arriba !== null && !PO.esBomba(pel.arriba) && pel.p === 0 && azar() < 0.3)) return una('atracon')

  if (riesgo < umbral && !(d === 'facil' && azar() < 0.15)) return robar
  // Da miedo: primero mirar, luego librarse
  const sabeArriba = pel.arriba !== null
  if (!sabeArriba) {
    for (const t of ['cola', 'olfatear', 'chivatazo'] as const) if (tengo(t) && (listo || azar() < 0.5)) return una(t)
  }
  const bombaArriba = sabeArriba && PO.esBomba(pel.arriba as PO.Tipo)
  if (bombaArriba && listo) {
    const abajo = v.conocidas.find((k) => k.pos === v.enMazo - 1)
    if (tengo('rollo') && !(abajo && PO.esBomba(abajo.t))) return una('rollo')
    if (tengo('desatascador') && !(abajo && PO.esBomba(abajo.t))) return una('desatascador')
    if (tengo('tierra')) return una('tierra')
  }
  if (tengo('laxante')) return una('laxante')
  if (v.turnos > 1 && tengo('estrenimiento')) return una('estrenimiento')
  for (const t of ['aguantarse', 'estrenimiento', 'fetida', 'desatascador', 'tierra'] as const) if (tengo(t) && !(t === 'desatascador' && bombaArriba && v.enMazo === 1)) return una(t)
  if (bombaArriba && tengo('cadena')) return una('cadena')
  if (bombaArriba && tengo('rollo')) return una('rollo')
  return robar
}

const cerebroPoo: CerebroN<PO.Poo> = (p, yo, d, azar) => {
  if (p.ganador !== null || yo >= p.manos.length || p.fuera?.[yo]) return null
  const f = p.fase
  // En la ventana del ¡Ocupado! del otro tiene que contestar antes de que se cierre
  const enVentana = f.t === 'aire' && f.espera === null
  if (enVentana && f.j === yo) return null
  const jugada = jugadaPoo(p, yo, d, azar)
  if (!jugada) return null
  // En la ventana, a tiempo (es una carrera: no cambia); si le piden algo, contesta en un momento; en su turno, se lo piensa
  if (enVentana) {
    const [a, b] = segun(d, { facil: [1300, 2100], normal: [800, 1700], dificil: [450, 1000] })
    return { enMs: entre(azar, a, b), jugada: () => jugadaPoo(p, yo, d, azar) ?? jugada }
  }
  return { enMs: f.t === 'aire' ? entre(azar, 1100, 2000) : pensar(azar, [1500, 2700], { rato: 0.1 }), jugada: () => jugadaPoo(p, yo, d, azar) ?? jugada }
}

// ─── Para la mesa ───────────────────────────────────────────────────────────────────────────────────────────────────

const CEREBROS: Record<JuegoId, Cerebro<never>> = {
  brisca: cerebroBrisca as Cerebro<never>,
  pumba: cerebroPumba as Cerebro<never>,
  poo: cerebroPoo as Cerebro<never>,
  poker: cerebroPoker as Cerebro<never>,
  domino: cerebroDomino as Cerebro<never>,
  damas: cerebroDamas as Cerebro<never>,
  ajedrez: cerebroAjedrez as Cerebro<never>,
}

/**
 * Lo que quiere hacer la máquina (sentada en el sitio `yo`) con la partida como está, o null si nada. Los juegos de dos solo tienen los sitios 0 y 1;
 * los de más (catalogo.ts · asientos), los que haya: su cerebro sabe cuántos son por la partida.
 */
export function decidir(juego: JuegoId, partida: object, yo: Asiento, d: Dificultad, azar: Azar = Math.random): Decision | null {
  return (CEREBROS[juego] as CerebroN<object>)(partida, yo, d, azar)
}

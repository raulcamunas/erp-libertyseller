import { barajar, copiar, otro, type Final, type Hecho, type Jugador, type Reglas, comoJugador } from './comun'

/**
 * DOMINÓ A DOS, A ROBAR (puro; las pruebas en domino.prueba.ts).
 *
 * 28 fichas del doble cero al doble seis. Siete a cada uno y catorce al pozo. Sale quien es mano (se alterna) con la que quiera; después hay que
 * poner una ficha que case con uno de los dos extremos. Quien no puede poner roba del pozo hasta que pueda; con el pozo vacío, pasa. La mano la
 * gana quien se queda sin fichas (dominó) y se apunta los puntos que le quedan al otro. Si nadie puede poner (cierre), gana quien suma menos y se
 * apunta los del otro; si suman igual, nadie se apunta nada. Gana la partida el primero que llega a META puntos.
 */

export type Ficha = [number, number]
/** Una ficha en la línea, tal como se ve de izquierda a derecha */
export interface Puesta {
  a: number
  b: number
}
export type Lado = 'izq' | 'der'
export interface ResultadoDeMano {
  /** null: cierre con empate */
  ganador: Jugador | null
  puntos: number
  como: 'domino' | 'cierre'
  /** Lo que sumaba lo que le quedaba a cada uno */
  sumas: [number, number]
  manos: [Ficha[], Ficha[]]
}
export interface Domino {
  id: string
  empezo: Jugador
  /** Número de mano, desde 1 */
  numero: number
  salio: Jugador
  puntos: [number, number]
  manos: [Ficha[], Ficha[]]
  pozo: Ficha[]
  linea: Puesta[]
  turno: Jugador
  /** Fichas robadas por cada uno en esta mano (las ve el otro) */
  robadas: [number, number]
  ultima: { j: Jugador; que: 'pone' | 'pasa'; ficha?: Ficha; lado?: Lado } | null
  resultado: ResultadoDeMano | null
  terminada: boolean
}

export const META = 50
export const PAUSA_ENTRE_MANOS_MS = 6000

export const idFicha = (f: Ficha): string => `${f[0]}-${f[1]}`
export const sumaDe = (fs: readonly Ficha[]): number => fs.reduce((s, f) => s + f[0] + f[1], 0)

export function juegoDeFichas(): Ficha[] {
  const fs: Ficha[] = []
  for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) fs.push([a, b])
  return fs
}

export function extremos(linea: readonly Puesta[]): [number, number] | null {
  return linea.length ? [linea[0].a, linea[linea.length - 1].b] : null
}

/** Por qué lados se puede poner esta ficha */
export function ladosPara(f: Ficha, linea: readonly Puesta[]): Lado[] {
  const e = extremos(linea)
  if (!e) return ['der']
  const l: Lado[] = []
  if (f[0] === e[0] || f[1] === e[0]) l.push('izq')
  if (f[0] === e[1] || f[1] === e[1]) l.push('der')
  return l
}

const puedePoner = (mano: readonly Ficha[], linea: readonly Puesta[]) => mano.some((f) => ladosPara(f, linea).length > 0)

function repartir(base: Pick<Domino, 'id' | 'empezo' | 'numero' | 'salio' | 'puntos'>, azar: () => number): Domino {
  const fs = barajar(juegoDeFichas(), azar)
  return {
    ...base,
    puntos: [...base.puntos] as [number, number],
    manos: [fs.slice(0, 7), fs.slice(7, 14)],
    pozo: fs.slice(14),
    linea: [],
    turno: base.salio,
    robadas: [0, 0],
    ultima: null,
    resultado: null,
    terminada: false,
  }
}

export function nuevaPartidaDeDomino(id: string, empieza: Jugador, azar: () => number): Domino {
  return repartir({ id, empezo: empieza, numero: 1, salio: empieza, puntos: [0, 0] }, azar)
}

export function siguienteMano(p: Domino, azar: () => number): Domino {
  if (!p.resultado || p.terminada) return p
  return repartir({ id: p.id, empezo: p.empezo, numero: p.numero + 1, salio: otro(p.salio), puntos: p.puntos }, azar)
}

function acabarMano(q: Domino, como: 'domino' | 'cierre', quien: Jugador | null): Domino {
  const sumas: [number, number] = [sumaDe(q.manos[0]), sumaDe(q.manos[1])]
  let ganador = quien
  if (como === 'cierre') ganador = sumas[0] === sumas[1] ? null : sumas[0] < sumas[1] ? 0 : 1
  const puntos = ganador === null ? 0 : sumas[otro(ganador)]
  if (ganador !== null) q.puntos[ganador] += puntos
  q.resultado = { ganador, puntos, como, sumas, manos: [q.manos[0], q.manos[1]] }
  q.terminada = q.puntos[0] >= META || q.puntos[1] >= META
  return q
}

export function actuarDomino(p: Domino, j: Jugador, c: Record<string, unknown>): Hecho<Domino> {
  if (p.terminada) return { ok: false, error: 'La partida ha terminado.' }
  if (p.resultado) return { ok: false, error: 'Se están repartiendo las fichas.' }
  if (p.turno !== j) return { ok: false, error: 'No es tu turno.' }
  const q = copiar(p)
  const mia = q.manos[j]
  switch (c.accion) {
    case 'poner': {
      const i = mia.findIndex((f) => idFicha(f) === c.ficha)
      if (i < 0) return { ok: false, error: 'Esa ficha no la tienes.' }
      const f = mia[i]
      const lados = ladosPara(f, q.linea)
      if (!lados.length) return { ok: false, error: 'Esa ficha no casa por ningún lado.' }
      const lado: Lado = c.lado === 'izq' || c.lado === 'der' ? c.lado : lados.includes('der') ? 'der' : 'izq'
      if (!lados.includes(lado)) return { ok: false, error: 'Por ese lado no casa.' }
      const e = extremos(q.linea)
      if (!e) q.linea.push({ a: f[0], b: f[1] })
      else if (lado === 'izq') q.linea.unshift(f[1] === e[0] ? { a: f[0], b: f[1] } : { a: f[1], b: f[0] })
      else q.linea.push(f[0] === e[1] ? { a: f[0], b: f[1] } : { a: f[1], b: f[0] })
      mia.splice(i, 1)
      q.ultima = { j, que: 'pone', ficha: f, lado }
      if (mia.length === 0) return { ok: true, partida: acabarMano(q, 'domino', j) }
      break
    }
    case 'robar':
      if (puedePoner(mia, q.linea)) return { ok: false, error: 'Tienes ficha para poner: no hace falta robar.' }
      if (!q.pozo.length) return { ok: false, error: 'No queda pozo: pasa.' }
      mia.push(q.pozo.shift() as Ficha)
      q.robadas[j]++
      return { ok: true, partida: q }
    case 'pasar':
      if (puedePoner(mia, q.linea)) return { ok: false, error: 'Tienes ficha para poner.' }
      if (q.pozo.length) return { ok: false, error: 'Antes de pasar hay que robar.' }
      q.ultima = { j, que: 'pasa' }
      break
    default:
      return { ok: false, error: 'Jugada no válida.' }
  }
  // Cierre: sin pozo y ninguno de los dos puede poner
  if (!q.pozo.length && !puedePoner(q.manos[0], q.linea) && !puedePoner(q.manos[1], q.linea)) return { ok: true, partida: acabarMano(q, 'cierre', null) }
  q.turno = otro(j)
  return { ok: true, partida: q }
}

export interface VistaDomino {
  id: string
  yo: Jugador
  numero: number
  puntos: [number, number]
  meta: number
  miMano: Ficha[]
  fichasDelOtro: number
  enPozo: number
  linea: Puesta[]
  turno: Jugador | null
  /** Mis fichas que se pueden poner ahora y por qué lado */
  jugables: Record<string, Lado[]>
  puedoRobar: boolean
  puedoPasar: boolean
  robadas: [number, number]
  ultima: Domino['ultima']
  resultado: ResultadoDeMano | null
  terminada: boolean
}

export function vistaDomino(p: Domino, yo: Jugador): VistaDomino {
  const miTurno = !p.resultado && !p.terminada && p.turno === yo
  const jugables: Record<string, Lado[]> = {}
  if (miTurno) for (const f of p.manos[yo]) if (ladosPara(f, p.linea).length) jugables[idFicha(f)] = ladosPara(f, p.linea)
  const nada = miTurno && Object.keys(jugables).length === 0
  return {
    id: p.id,
    yo,
    numero: p.numero,
    puntos: p.puntos,
    meta: META,
    miMano: p.manos[yo],
    fichasDelOtro: p.manos[otro(yo)].length,
    enPozo: p.pozo.length,
    linea: p.linea,
    turno: p.resultado || p.terminada ? null : p.turno,
    jugables,
    puedoRobar: nada && p.pozo.length > 0,
    puedoPasar: nada && p.pozo.length === 0,
    robadas: p.robadas,
    ultima: p.ultima,
    resultado: p.resultado,
    terminada: p.terminada,
  }
}

export const REGLAS_DOMINO: Reglas<Domino, VistaDomino> = {
  nueva: (empieza, azar) => nuevaPartidaDeDomino(`${Date.now().toString(36)}${Math.floor(azar() * 1e6).toString(36)}`, comoJugador(empieza), azar),
  empezo: (p) => p.empezo,
  actuar: actuarDomino,
  vista: vistaDomino,
  final(p): Final | null {
    if (!p.terminada) return null
    const ganador: Jugador = p.puntos[0] >= META ? 0 : 1
    return { ganador, motivo: `${p.puntos[ganador]} a ${p.puntos[otro(ganador)]}`, detalle: { puntos: p.puntos, manos: p.numero } }
  },
  turno: (p) => (p.resultado || p.terminada ? null : p.turno),
  ultimaJugada: (p) => (!p.ultima ? null : p.ultima.que === 'pasa' ? 'ha pasado' : p.ultima.ficha ? `ha puesto el ${p.ultima.ficha[0]}-${p.ultima.ficha[1]}` : 'ha puesto ficha'),
  pasoSolo(p) {
    if (!p.resultado || p.terminada) return null
    return { enMs: PAUSA_ENTRE_MANOS_MS, paso: siguienteMano }
  },
}

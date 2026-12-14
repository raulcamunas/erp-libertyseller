import { barajar, copiar, siguienteDe, type Asiento, type Final, type Hecho, type OpcionesDeNueva, type Reglas } from './comun'

/**
 * DOMINÓ A ROBAR, de 2 a 4 y cada uno para sí (puro; las pruebas en domino.prueba.ts). A más de dos desde el 14 dic 2026.
 *
 * 28 fichas del doble cero al doble seis. Siete a cada uno y el resto al pozo (a dos, catorce; a tres, siete; a cuatro, ninguno). Sale quien es mano
 * (va pasando al siguiente) con la que quiera; después hay que poner una ficha que case con uno de los dos extremos. Quien no puede poner roba del pozo
 * hasta que pueda; con el pozo vacío, pasa. La mano la gana quien se queda sin fichas (dominó) y se apunta lo que les queda a los demás. Si nadie puede
 * poner (cierre), gana quien suma menos y se apunta lo de los demás; si los que menos suman empatan, nadie se apunta nada. Gana la partida el primero
 * que llega a META puntos.
 *
 * Dejarlo con más de dos en juego: te quedas fuera (tus fichas van al fondo del pozo) y los demás siguen; en las manos siguientes no se te reparte.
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
  ganador: Asiento | null
  puntos: number
  como: 'domino' | 'cierre'
  /** Lo que sumaba lo que le quedaba a cada uno */
  sumas: number[]
  manos: Ficha[][]
}
export interface Domino {
  id: string
  empezo: Asiento
  /** Número de mano, desde 1 */
  numero: number
  salio: Asiento
  /** Uno por sitio */
  puntos: number[]
  manos: Ficha[][]
  pozo: Ficha[]
  linea: Puesta[]
  turno: Asiento
  /** Fichas robadas por cada uno en esta mano (las ven los demás) */
  robadas: number[]
  /** Los que lo han dejado (a más de dos). Las partidas de antes no lo tienen: nadie */
  fuera?: boolean[]
  ultima: { j: Asiento; que: 'pone' | 'pasa' | 'deja'; ficha?: Ficha; lado?: Lado } | null
  resultado: ResultadoDeMano | null
  terminada: boolean
}

export const META = 50
export const PAUSA_ENTRE_MANOS_MS = 6000
export const POR_MANO = 7
export const MAXIMO_DOMINO = 4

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
const fueraDe = (p: Pick<Domino, 'fuera' | 'manos'>): boolean[] => p.manos.map((_, i) => Boolean(p.fuera?.[i]))
/** Los sitios que siguen en juego */
export const vivosDelDomino = (p: Pick<Domino, 'fuera' | 'manos'>): Asiento[] => p.manos.flatMap((_, i) => (p.fuera?.[i] ? [] : [i]))
const siguienteEnDomino = (p: Pick<Domino, 'fuera' | 'manos'>, j: Asiento) => siguienteDe(j, p.manos.length, 1, fueraDe(p))

function repartir(base: Pick<Domino, 'id' | 'empezo' | 'numero' | 'salio' | 'puntos'> & { fuera?: boolean[] }, azar: () => number): Domino {
  const fs = barajar(juegoDeFichas(), azar)
  const n = base.puntos.length
  const fuera = Array.from({ length: n }, (_, i) => Boolean(base.fuera?.[i]))
  const manos: Ficha[][] = Array.from({ length: n }, () => [])
  let k = 0
  for (let i = 0; i < n; i++) if (!fuera[i]) manos[i] = fs.slice(k, (k += POR_MANO))
  return {
    ...base,
    puntos: [...base.puntos],
    manos,
    pozo: fs.slice(k),
    linea: [],
    turno: base.salio,
    robadas: Array.from({ length: n }, () => 0),
    fuera,
    ultima: null,
    resultado: null,
    terminada: false,
  }
}

/** `n`: cuántos se sientan (2 a 4) */
export function nuevaPartidaDeDomino(id: string, empieza: Asiento, azar: () => number, n = 2): Domino {
  const sitios = Math.min(MAXIMO_DOMINO, Math.max(2, Math.floor(n) || 2))
  return repartir({ id, empezo: empieza, numero: 1, salio: empieza, puntos: Array.from({ length: sitios }, () => 0) }, azar)
}

export function siguienteMano(p: Domino, azar: () => number): Domino {
  if (!p.resultado || p.terminada) return p
  return repartir({ id: p.id, empezo: p.empezo, numero: p.numero + 1, salio: siguienteEnDomino(p, p.salio), puntos: p.puntos, fuera: fueraDe(p) }, azar)
}

function acabarMano(q: Domino, como: 'domino' | 'cierre', quien: Asiento | null): Domino {
  const vivos = vivosDelDomino(q)
  const sumas = q.manos.map((m) => sumaDe(m))
  let ganador = quien
  if (como === 'cierre') {
    const menor = Math.min(...vivos.map((i) => sumas[i]))
    const conMenos = vivos.filter((i) => sumas[i] === menor)
    ganador = conMenos.length === 1 ? conMenos[0] : null
  }
  const puntos = ganador === null ? 0 : vivos.filter((i) => i !== ganador).reduce((t, i) => t + sumas[i], 0)
  if (ganador !== null) q.puntos[ganador] += puntos
  q.resultado = { ganador, puntos, como, sumas, manos: q.manos.map((m) => [...m]) }
  q.terminada = q.puntos.some((x) => x >= META)
  return q
}

/** Cierre: sin pozo y ninguno de los que juegan puede poner */
const cerrada = (q: Domino) => !q.pozo.length && vivosDelDomino(q).every((i) => !puedePoner(q.manos[i], q.linea))

export function actuarDomino(p: Domino, j: Asiento, c: Record<string, unknown>): Hecho<Domino> {
  if (p.terminada) return { ok: false, error: 'La partida ha terminado.' }
  if (p.resultado) return { ok: false, error: 'Se están repartiendo las fichas.' }
  if (!p.manos[j] || p.fuera?.[j]) return { ok: false, error: 'Ya no juegas esta partida.' }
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
      q.robadas[j] = (q.robadas[j] ?? 0) + 1
      return { ok: true, partida: q }
    case 'pasar':
      if (puedePoner(mia, q.linea)) return { ok: false, error: 'Tienes ficha para poner.' }
      if (q.pozo.length) return { ok: false, error: 'Antes de pasar hay que robar.' }
      q.ultima = { j, que: 'pasa' }
      break
    default:
      return { ok: false, error: 'Jugada no válida.' }
  }
  if (cerrada(q)) return { ok: true, partida: acabarMano(q, 'cierre', null) }
  q.turno = siguienteEnDomino(q, j)
  return { ok: true, partida: q }
}

/** Dejarlo con más de dos en juego: fuera, sus fichas al fondo del pozo (se pueden robar) y sigue el siguiente */
export function dejarElDomino(p: Domino, j: Asiento): Hecho<Domino> {
  if (p.terminada) return { ok: false, error: 'La partida ha terminado.' }
  if (!p.manos[j] || p.fuera?.[j]) return { ok: false, error: 'Ya no juegas esta partida.' }
  if (vivosDelDomino(p).length <= 2) return { ok: false, error: 'Con dos, dejarlo es rendirse.' }
  const q = copiar(p)
  q.fuera = fueraDe(q)
  q.fuera[j] = true
  q.pozo.push(...q.manos[j])
  q.manos[j] = []
  q.ultima = { j, que: 'deja' }
  if (q.resultado) return { ok: true, partida: q }
  if (q.salio === j && !q.linea.length) q.salio = siguienteEnDomino(q, j)
  if (q.turno === j) q.turno = siguienteEnDomino(q, j)
  if (cerrada(q)) return { ok: true, partida: acabarMano(q, 'cierre', null) }
  return { ok: true, partida: q }
}

/** Cómo ve uno a cada uno de los demás */
export interface OtroDelDomino {
  a: Asiento
  fichas: number
  robadas: number
  puntos: number
  fuera: boolean
}

export interface VistaDomino {
  id: string
  yo: Asiento
  /** Cuántos se sientan */
  n: number
  numero: number
  puntos: number[]
  meta: number
  miMano: Ficha[]
  /** Los demás, en el orden en que juegan después de mí */
  otros: OtroDelDomino[]
  /** Las del que juega después de mí (a dos, el otro) */
  fichasDelOtro: number
  enPozo: number
  linea: Puesta[]
  turno: Asiento | null
  /** Mis fichas que se pueden poner ahora y por qué lado */
  jugables: Record<string, Lado[]>
  puedoRobar: boolean
  puedoPasar: boolean
  robadas: number[]
  fuera: boolean[]
  ultima: Domino['ultima']
  resultado: ResultadoDeMano | null
  terminada: boolean
}

export function vistaDomino(p: Domino, yo: Asiento): VistaDomino {
  const n = p.manos.length
  const fuera = fueraDe(p)
  const miTurno = !p.resultado && !p.terminada && p.turno === yo && !fuera[yo]
  const jugables: Record<string, Lado[]> = {}
  if (miTurno) for (const f of p.manos[yo]) if (ladosPara(f, p.linea).length) jugables[idFicha(f)] = ladosPara(f, p.linea)
  const nada = miTurno && Object.keys(jugables).length === 0
  const otros: OtroDelDomino[] = []
  for (let k = 1; k < n; k++) {
    const a = (yo + k) % n
    otros.push({ a, fichas: p.manos[a].length, robadas: p.robadas[a] ?? 0, puntos: p.puntos[a] ?? 0, fuera: fuera[a] })
  }
  const despues = fuera.every((f, i) => f || i === yo) ? null : siguienteDe(yo, n, 1, fuera)
  return {
    id: p.id,
    yo,
    n,
    numero: p.numero,
    puntos: p.puntos,
    meta: META,
    miMano: p.manos[yo] ?? [],
    otros,
    fichasDelOtro: despues === null ? 0 : p.manos[despues].length,
    enPozo: p.pozo.length,
    linea: p.linea,
    turno: p.resultado || p.terminada ? null : p.turno,
    jugables,
    puedoRobar: nada && p.pozo.length > 0,
    puedoPasar: nada && p.pozo.length === 0,
    robadas: p.robadas,
    fuera,
    ultima: p.ultima,
    resultado: p.resultado,
    terminada: p.terminada,
  }
}

const enLetra = (xs: number[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

export const REGLAS_DOMINO: Reglas<Domino, VistaDomino> = {
  nueva: (empieza, azar, op?: OpcionesDeNueva) => nuevaPartidaDeDomino(`${Date.now().toString(36)}${Math.floor(azar() * 1e6).toString(36)}`, empieza, azar, op?.asientos ?? 2),
  empezo: (p) => p.empezo,
  actuar: actuarDomino,
  vista: vistaDomino,
  final(p): Final | null {
    if (!p.terminada) return null
    // Gana el que más tiene (el que ha pasado de la meta); si empatan arriba, el que ha ganado la última mano
    const max = Math.max(...p.puntos)
    const arriba = p.puntos.flatMap((x, i) => (x === max ? [i] : []))
    const ganador: Asiento = arriba.length === 1 ? arriba[0] : (p.resultado?.ganador ?? arriba[0])
    const rendidos = fueraDe(p).flatMap((f, i) => (f ? [i] : []))
    const demas = p.puntos.flatMap((x, i) => (i === ganador || rendidos.includes(i) ? [] : [x]))
    return {
      ganador,
      motivo: `${p.puntos[ganador]} a ${enLetra(demas)}`,
      detalle: { puntos: p.puntos, manos: p.numero, ...(rendidos.length ? { rendidos } : {}) },
    }
  },
  turno: (p) => (p.resultado || p.terminada ? null : p.turno),
  vivos: (p) => (p.terminada ? [] : vivosDelDomino(p)),
  rendirse: dejarElDomino,
  ultimaJugada: (p) =>
    !p.ultima ? null : p.ultima.que === 'pasa' ? 'ha pasado' : p.ultima.que === 'deja' ? 'lo ha dejado' : p.ultima.ficha ? `ha puesto el ${p.ultima.ficha[0]}-${p.ultima.ficha[1]}` : 'ha puesto ficha',
  pasoSolo(p) {
    if (!p.resultado || p.terminada) return null
    return { enMs: PAUSA_ENTRE_MANOS_MS, paso: siguienteMano }
  },
}

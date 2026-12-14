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
 * ¡PUMBA! Quien se queda con una carta tiene que cantarlo (antes de echar la penúltima o justo después). Si no lo canta y otro le pilla antes de que
 * juegue el siguiente, roba dos.
 *
 * Dejarlo (rendirse) con más de dos en juego: te quedas fuera, tus cartas vuelven al mazo y los demás siguen. Con dos, gana el otro (eso lo hace la mesa).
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
  /** Se ha quedado con una sin cantar: los demás le pueden pillar */
  sinCantar: Asiento | null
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
const fueraDe = (p: Pick<Pumba, 'fuera' | 'manos'>): boolean[] => p.manos.map((_, i) => Boolean(p.fuera?.[i]))
/** Los sitios que siguen en juego */
export const vivosDelPumba = (p: Pick<Pumba, 'fuera' | 'manos'>): Asiento[] => p.manos.flatMap((_, i) => (p.fuera?.[i] ? [] : [i]))
/** El que juega después de `j` (o `pasos` más allá), en el sentido de la partida y sin contar a los que lo han dejado */
export const siguienteEnPumba = (p: Pick<Pumba, 'fuera' | 'manos' | 'sentido'>, j: Asiento, pasos = 1): Asiento =>
  siguienteDe(j, p.manos.length, p.sentido ?? 1, fueraDe(p), pasos)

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
    cazadas: Array.from({ length: sitios }, () => 0),
    ultima: null,
    jugadas: 0,
    ganador: null,
  }
}

const esColor = (x: unknown): x is Color => typeof x === 'string' && (COLORES as readonly string[]).includes(x)
/** La carta que manda la pantalla: el id (o, por si acaso, la carta entera) */
const idDe = (x: unknown): string | null => (typeof x === 'string' ? x : x && typeof x === 'object' && typeof (x as Carta).id === 'string' ? (x as Carta).id : null)

export function actuarPumba(p: Pumba, j: Asiento, c: Record<string, unknown>, ctx: Pick<Contexto, 'azar'>): Hecho<Pumba> {
  if (p.ganador !== null) return { ok: false, error: 'La partida ha terminado.' }
  if (!p.manos[j]) return { ok: false, error: 'No estás en esta partida.' }
  if (p.fuera?.[j]) return { ok: false, error: 'Lo has dejado: ya no juegas esta partida.' }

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
    const pillado = p.sinCantar
    if (pillado === null || pillado === j) return { ok: false, error: 'No hay nadie a quien pillar.' }
    const q = copiar(p)
    const n = robar(q, pillado, CASTIGO, ctx.azar).length
    q.sinCantar = null
    q.cazadas[j] = (q.cazadas[j] ?? 0) + 1
    q.ultima = { j, que: 'caza', n, a: pillado }
    q.jugadas++
    return { ok: true, partida: q }
  }

  if (p.turno !== j) return { ok: false, error: 'No es tu turno.' }
  const q = copiar(p)
  // En cuanto juega otro, ya no se le puede pillar al que se quedó con una sin cantar
  if (q.sinCantar !== null && q.sinCantar !== j) q.sinCantar = null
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
      const aDos = vivosDelPumba(q).length <= 2
      if (x.valor === 'salta') {
        // Se salta al siguiente (a dos, el otro: vuelves a tirar)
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
      q.cantado[j] = false
      q.jugadas++
      if (q.acumulado > 0) {
        const n = robar(q, j, q.acumulado, ctx.azar).length
        if (q.sinCantar === j) q.sinCantar = null
        q.acumulado = 0
        q.turno = siguiente(1)
        q.ultima = { j, que: 'roba', n }
        return { ok: true, partida: q }
      }
      const [nueva] = robar(q, j, 1, ctx.azar)
      if (q.sinCantar === j && q.manos[j].length > 1) q.sinCantar = null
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

/** Dejarlo con más de dos en juego: fuera, sus cartas al fondo del mazo y sigue el siguiente (lo que tenía que chuparse no pasa a nadie) */
export function dejarElPumba(p: Pumba, j: Asiento): Hecho<Pumba> {
  if (p.ganador !== null) return { ok: false, error: 'La partida ha terminado.' }
  if (!p.manos[j] || p.fuera?.[j]) return { ok: false, error: 'Ya no juegas esta partida.' }
  if (vivosDelPumba(p).length <= 2) return { ok: false, error: 'Con dos, dejarlo es rendirse.' }
  const q = copiar(p)
  q.fuera = fueraDe(q)
  q.fuera[j] = true
  q.mazo.push(...q.manos[j])
  q.manos[j] = []
  q.cantado[j] = false
  if (q.sinCantar === j) q.sinCantar = null
  if (q.turno === j) {
    q.robada = null
    q.acumulado = 0
    q.turno = siguienteEnPumba(q, j, 1)
  }
  q.ultima = { j, que: 'deja' }
  q.jugadas++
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
  puedoCantar: boolean
  puedoCazar: boolean
  cantado: boolean[]
  sinCantar: Asiento | null
  cazadas: number[]
  fuera: boolean[]
  ultima: UltimaPumba | null
  jugadas: number
  ganador: Asiento | null
}

export function vistaPumba(p: Pumba, yo: Asiento): VistaPumba {
  const mia = [...(p.manos[yo] ?? [])].sort((a, b) => (ORDEN_COLOR[a.color ?? ''] ?? 9) - (ORDEN_COLOR[b.color ?? ''] ?? 9) || ORDEN_VALOR(a.valor) - ORDEN_VALOR(b.valor) || (a.id < b.id ? -1 : 1))
  const fuera = fueraDe(p)
  const sentido = p.sentido ?? 1
  const n = p.manos.length
  const miTurno = p.ganador === null && p.turno === yo && !fuera[yo]
  const acabada = p.ganador !== null
  // Los demás en el orden en que juegan después de mí
  const orden: Asiento[] = []
  for (let k = 1; k < n; k++) orden.push((((yo + sentido * k) % n) + n) % n)
  const otros: OtroDelPumba[] = orden.map((a) => ({ a, cartas: p.manos[a].length, mano: acabada ? p.manos[a] : null, cantado: Boolean(p.cantado[a]), cazadas: p.cazadas[a] ?? 0, fuera: fuera[a] }))
  const despues = fuera.every((f, i) => f || i === yo) ? null : siguienteDe(yo, n, sentido, fuera)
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
    puedoCantar: !acabada && !fuera[yo] && (p.sinCantar === yo || (miTurno && p.manos[yo].length === 2 && !p.cantado[yo])),
    puedoCazar: !acabada && !fuera[yo] && p.sinCantar !== null && p.sinCantar !== yo,
    cantado: p.cantado,
    sinCantar: p.sinCantar,
    cazadas: p.cazadas,
    fuera,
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
    const quedan = p.manos.flatMap((m, i) => (i === p.ganador || fuera[i] ? [] : [m.length]))
    const motivo =
      quedan.length === 1
        ? `Al otro le ${quedan[0] === 1 ? 'quedaba 1 carta' : `quedaban ${quedan[0]} cartas`}`
        : `A los demás les quedaban ${enLetra(quedan)} cartas`
    return {
      ganador: p.ganador,
      motivo,
      detalle: { restantes: quedan.length ? Math.min(...quedan) : 0, cazadas: p.cazadas, jugadas: p.jugadas, ...(rendidos.length ? { rendidos } : {}) },
    }
  },
  turno: (p) => (p.ganador === null ? p.turno : null),
  vivos: (p) => (p.ganador === null ? vivosDelPumba(p) : []),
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

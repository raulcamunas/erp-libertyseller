import { barajar, copiar, otro, type Contexto, type Final, type Hecho, type Jugador, type Reglas, comoJugador } from './comun'

/**
 * POO FIGHTERS, solo las reglas (puro; las pruebas en poo.prueba.ts). Un juego de cartas de esquivar la bomba, a dos, con dibujos de cacas.
 *
 * En tu turno juegas las cartas que quieras (o ninguna) y acabas ROBANDO una del mazo. Si te sale la DIARREA, pierdes… salvo que tengas PAPEL
 * HIGIÉNICO: lo gastas y vuelves a esconder la Diarrea en el mazo donde quieras, sin que el otro vea dónde. Gana el que queda limpio.
 *
 * Las cartas de acción ayudan a no robar (Aguantarse, Laxante), a saber qué viene (Olfatear) o a fastidiar al otro (¿Me pasas papel?, parejas de
 * cacas). Casi todo se puede cortar con un ¡OCUPADO!, también fuera de tu turno, y un ¡Ocupado! se contesta con otro.
 *
 * EL ¡OCUPADO! A DOS, EN DIRECTO O POR TURNOS:
 *   · Lo que va contra el otro (Laxante, ¿Me pasas papel?, robarle con parejas…) espera su respuesta: le toca a él decir ¡Ocupado! o «Vale».
 *     Se le pregunta siempre, tenga o no un ¡Ocupado!, para no dar pistas.
 *   · Lo demás (Aguantarse, Olfatear…) se queda unos segundos en el aire (VENTANA_MS) por si el otro lo corta, y luego pasa solo (`pasoSolo`).
 *   · Después de un ¡Ocupado!, el otro siempre puede contestar con el suyo (se le pregunta).
 *
 * TRES PAQUETES que se eligen al empezar (ninguno, uno, dos o los tres): Retortijones, Pañales y Pedos. El mazo se recorta para que con más
 * paquetes la partida no se haga eterna (más variedad, algo más larga).
 */

// ─── Las cartas ─────────────────────────────────────────────────────────────────────────────────────────────────────

export type Paquete = 'retortijones' | 'panales' | 'pedos'
export const PAQUETES: readonly { id: Paquete; nombre: string; texto: string }[] = [
  { id: 'retortijones', nombre: 'Retortijones', texto: 'El Retortijón que se ve venir, el Desatascador, la Caca salvaje y la Cola del baño' },
  { id: 'panales', nombre: 'Pañales', texto: 'El Pañal, Estreñimiento, Todo al váter, la Bomba fétida, Manchar, Apagón… y una Diarrea más' },
  { id: 'pedos', nombre: 'Pedos', texto: 'Pedos gemelos, Echar tierra, Atracón, Cena de Navidad, Chivatazo, Me lo pido y la Cola ¡ya!' },
]
export const esPaquete = (x: unknown): x is Paquete => typeof x === 'string' && PAQUETES.some((p) => p.id === x)

export type Tipo =
  // Básico
  | 'diarrea'
  | 'papel'
  | 'ocupado'
  | 'laxante'
  | 'aguantarse'
  | 'olfatear'
  | 'cadena'
  | 'pasame'
  | 'rockera'
  | 'ninja'
  | 'culturista'
  | 'gafas'
  | 'princesa'
  // Retortijones
  | 'retortijon'
  | 'desatascador'
  | 'salvaje'
  | 'cola'
  // Pañales
  | 'panal'
  | 'estrenimiento'
  | 'rollo'
  | 'vater'
  | 'fetida'
  | 'manchar'
  | 'apagon'
  // Pedos
  | 'gemelos'
  | 'tierra'
  | 'atracon'
  | 'cena'
  | 'chivatazo'
  | 'melopido'
  | 'colaya'

/** bomba: no se juega · defensa: el papel, solo · respuesta: el ¡Ocupado! · accion: se juega sola · caca: para parejas · pasiva: el pañal */
export type Clase = 'bomba' | 'defensa' | 'respuesta' | 'accion' | 'caca' | 'pasiva'

export interface InfoDeCarta {
  nombre: string
  clase: Clase
  paquete: Paquete | null
  /** Las que hay en el montón de partida (el papel y las bombas se cuentan aparte) */
  cuantas: number
  /** Va contra el otro: espera su respuesta (¡Ocupado! o «Vale») */
  contra?: boolean
  /** Lo que hace, corto (en la carta) */
  texto: string
}

export const CARTAS: Record<Tipo, InfoDeCarta> = {
  diarrea: { nombre: 'Diarrea', clase: 'bomba', paquete: null, cuantas: 0, texto: 'Si te sale, pierdes. Salvo que tengas papel.' },
  papel: { nombre: 'Papel higiénico', clase: 'defensa', paquete: null, cuantas: 0, texto: 'Te salva de la Diarrea. Luego la escondes en el mazo donde quieras.' },
  ocupado: { nombre: '¡Ocupado!', clase: 'respuesta', paquete: null, cuantas: 5, texto: 'Corta cualquier carta, aunque no sea tu turno.' },
  laxante: { nombre: 'Laxante', clase: 'accion', paquete: null, cuantas: 4, contra: true, texto: 'Acabas sin robar y el otro juega dos turnos.' },
  aguantarse: { nombre: 'Aguantarse', clase: 'accion', paquete: null, cuantas: 4, texto: 'Acabas el turno sin robar.' },
  olfatear: { nombre: 'Olfatear', clase: 'accion', paquete: null, cuantas: 5, texto: 'Ves las 3 de arriba del mazo.' },
  cadena: { nombre: 'Tirar de la cadena', clase: 'accion', paquete: null, cuantas: 4, texto: 'Barajas el mazo.' },
  pasame: { nombre: '¿Me pasas papel?', clase: 'accion', paquete: null, cuantas: 4, contra: true, texto: 'El otro te da la carta que él elija.' },
  rockera: { nombre: 'Caca rockera', clase: 'caca', paquete: null, cuantas: 4, texto: 'Pareja: le robas una. Trío: le pides una.' },
  ninja: { nombre: 'Caca ninja', clase: 'caca', paquete: null, cuantas: 4, texto: 'Pareja: le robas una. Trío: le pides una.' },
  culturista: { nombre: 'Caca culturista', clase: 'caca', paquete: null, cuantas: 4, texto: 'Pareja: le robas una. Trío: le pides una.' },
  gafas: { nombre: 'Caca con gafas', clase: 'caca', paquete: null, cuantas: 4, texto: 'Pareja: le robas una. Trío: le pides una.' },
  princesa: { nombre: 'Caca princesa', clase: 'caca', paquete: null, cuantas: 4, texto: 'Pareja: le robas una. Trío: le pides una.' },

  retortijon: { nombre: 'Retortijón', clase: 'bomba', paquete: 'retortijones', cuantas: 0, texto: 'La 1.ª vez vuelve al mazo boca arriba. La 2.ª, pierdes: ni el papel te salva.' },
  desatascador: { nombre: 'Desatascador', clase: 'accion', paquete: 'retortijones', cuantas: 4, texto: 'Acabas robando la de abajo del mazo.' },
  salvaje: { nombre: 'Caca salvaje', clase: 'caca', paquete: 'retortijones', cuantas: 4, texto: 'Comodín: hace pareja o trío con cualquier caca.' },
  cola: { nombre: 'Cola del baño', clase: 'accion', paquete: 'retortijones', cuantas: 4, texto: 'Miras las 3 de arriba y las ordenas a tu gusto.' },

  panal: { nombre: 'Pañal', clase: 'pasiva', paquete: 'panales', cuantas: 1, texto: 'Mientras lo tengas, puedes guardarte una Diarrea sin perder.' },
  estrenimiento: { nombre: 'Estreñimiento', clase: 'accion', paquete: 'panales', cuantas: 2, texto: 'Te saltas todos tus turnos, aunque te hayan echado un Laxante.' },
  rollo: { nombre: 'Darle la vuelta al rollo', clase: 'accion', paquete: 'panales', cuantas: 3, texto: 'Cambias la de arriba del mazo por la de abajo.' },
  vater: { nombre: 'Todo al váter', clase: 'accion', paquete: 'panales', cuantas: 2, contra: true, texto: 'Cada uno mete una carta suya en el mazo y se baraja.' },
  fetida: { nombre: 'Bomba fétida', clase: 'accion', paquete: 'panales', cuantas: 1, texto: 'Todas las bombas arriba del mazo. Acabas sin robar.' },
  manchar: { nombre: 'Manchar', clase: 'accion', paquete: 'panales', cuantas: 3, contra: true, texto: 'Una carta del otro, al azar, queda a la vista.' },
  apagon: { nombre: 'Apagón', clase: 'accion', paquete: 'panales', cuantas: 2, contra: true, texto: 'En su siguiente turno, el otro juega a ciegas.' },

  gemelos: { nombre: 'Pedos gemelos', clase: 'accion', paquete: 'pedos', cuantas: 2, contra: true, texto: 'Si el otro tiene el gemelo, o gasta un papel o pierde.' },
  tierra: { nombre: 'Echar tierra', clase: 'accion', paquete: 'pedos', cuantas: 3, texto: 'Entierras la de arriba (sin mirarla) donde quieras. Acabas sin robar.' },
  atracon: { nombre: 'Atracón', clase: 'accion', paquete: 'pedos', cuantas: 3, texto: 'Juegas 3 turnos seguidos.' },
  cena: { nombre: 'Cena de Navidad', clase: 'accion', paquete: 'pedos', cuantas: 2, contra: true, texto: 'Cada uno pone una carta suya boca abajo encima del mazo.' },
  chivatazo: { nombre: 'Chivatazo', clase: 'accion', paquete: 'pedos', cuantas: 3, texto: 'Miras las 3 de arriba, las ordenas y se las enseñas al otro.' },
  melopido: { nombre: 'Me lo pido', clase: 'accion', paquete: 'pedos', cuantas: 2, contra: true, texto: 'La siguiente carta que robe el otro es para ti.' },
  colaya: { nombre: 'Cola del baño ¡ya!', clase: 'accion', paquete: 'pedos', cuantas: 2, texto: 'Como la Cola del baño, pero en cualquier momento.' },
}
export const TIPOS = Object.keys(CARTAS) as Tipo[]
export const esTipo = (x: unknown): x is Tipo => typeof x === 'string' && x in CARTAS
export const CACAS: readonly Tipo[] = ['rockera', 'ninja', 'culturista', 'gafas', 'princesa']
export const esBomba = (t: Tipo) => CARTAS[t].clase === 'bomba'
/** Las que se juegan solas en tu turno */
export const seJuegaSola = (t: Tipo) => CARTAS[t].clase === 'accion'
export const nombreDe = (t: Tipo) => CARTAS[t].nombre

export interface Carta {
  id: number
  t: Tipo
}

export const CARTAS_POR_MANO = 7
export const VENTANA_MS = 2600
/** Lo que queda en el mazo de partida (sin bombas ni papel) con cada paquete más: así no se eterniza */
export const montonMaximo = (paquetes: number) => 32 + 5 * paquetes

// ─── La partida ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Lo que se juega de una vez: una carta de acción, una pareja, un trío (pidiendo una carta) o cinco distintas */
export type Jugada = { t: 'carta'; tipo: Tipo } | { t: 'pareja' } | { t: 'trio'; pide: Tipo } | { t: 'cinco' }

export type Fase =
  | { t: 'juega' }
  /** Una jugada en el aire: `espera` es quien tiene que contestar; null, la ventana para que el otro diga ¡Ocupado! */
  | { t: 'aire'; j: Jugador; jugada: Jugada; ids: number[]; ocupados: Jugador[]; espera: Jugador | null }
  /** Le ha salido una Diarrea y tiene pañal y papel: elige guardársela o gastar el papel */
  | { t: 'explota'; j: Jugador; carta: Carta }
  /** Esconder en el mazo la Diarrea (en secreto), el Retortijón (boca arriba) o la carta enterrada */
  | { t: 'colocar'; j: Jugador; carta: Carta; que: 'diarrea' | 'retortijon' | 'tierra' }
  /** Ordenar las de arriba (Cola del baño, Chivatazo). `ya`: con la Cola ¡ya!, el turno sigue como estaba */
  | { t: 'ordenar'; j: Jugador; ids: number[]; comparte: boolean; ya: boolean }
  /** ¿Me pasas papel?: `de` elige qué carta le da a `a` */
  | { t: 'dar'; de: Jugador; a: Jugador }
  /** Todo al váter y Cena de Navidad: cada uno elige una carta (por orden) */
  | { t: 'eligen'; que: 'vater' | 'cena'; faltan: Jugador[]; puestas: Carta[] }
  /** Cinco distintas: coge la que quiera del montón (menos las cinco que acaba de echar) */
  | { t: 'rebuscar'; j: Jugador; sin: number[] }

/** Lo que va pasando, para el registro de la mesa y las animaciones. `carta` solo la ven los de `ve` */
export interface Suceso {
  n: number
  j: Jugador
  que:
    | 'juega'
    | 'ocupado'
    | 'anulada'
    | 'hecho'
    | 'roba'
    | 'diarrea'
    | 'salva'
    | 'guarda'
    | 'escapa'
    | 'esconde'
    | 'retortijon'
    | 'roba-de'
    | 'da'
    | 'pide-nada'
    | 'plof'
    | 'ordena'
    | 'tira'
    | 'rebusca'
    | 'gemelo'
    | 'pierde'
  jugada?: Jugada
  /** Las cartas echadas (públicas) */
  tipos?: Tipo[]
  /** Una carta concreta (robada, dada…) que solo ven los de `ve` */
  carta?: Tipo
  ve?: Jugador[]
  /** Posición desde arriba (pública: el Retortijón, la enterrada) */
  pos?: number
  abajo?: boolean
  /** Para quien va (robos, dar) */
  a?: Jugador
}

export interface Poo {
  id: string
  empezo: Jugador
  paquetes: Paquete[]
  /** [0] es la de arriba */
  mazo: Carta[]
  /** La última es la de arriba del montón */
  descarte: Carta[]
  manos: [Carta[], Carta[]]
  turno: Jugador
  /** Los turnos que tiene que jugar el del turno, contando este (2 tras un Laxante…) */
  turnos: number
  fase: Fase
  /** Las cartas del mazo de las que cada uno sabe dónde están (lo que ha olfateado, la Diarrea que ha escondido…) */
  sabe: [number[], number[]]
  /** El Retortijón, si ya está boca arriba en el mazo (lo saben los dos) */
  bocaArriba: number | null
  /** Las cartas manchadas: a la vista en la mano de su dueño */
  marcadas: number[]
  /** A quién le han echado el Apagón (lo sufre en su siguiente turno) y quién juega a ciegas ahora */
  apagon: Jugador | null
  aCiegas: Jugador | null
  /** Quien se queda la siguiente carta que robe el otro */
  meLoPido: Jugador | null
  /** Las Diarreas que ha salvado cada uno (papel) */
  salvadas: [number, number]
  registro: Suceso[]
  sucesos: number
  jugadas: number
  ganador: Jugador | null
  motivo: string | null
}

// ─── El reparto ─────────────────────────────────────────────────────────────────────────────────────────────────────

export function paquetesDe(x: unknown): Paquete[] {
  if (!Array.isArray(x)) return []
  return PAQUETES.map((p) => p.id).filter((id) => x.includes(id))
}

export function nuevaPartidaDePoo(id: string, empieza: Jugador, azar: () => number, paquetes: readonly Paquete[] = []): Poo {
  const con = PAQUETES.map((p) => p.id).filter((x) => paquetes.includes(x))
  let n = 0
  const carta = (t: Tipo): Carta => ({ id: ++n, t })
  const monton: Carta[] = []
  for (const t of TIPOS) {
    const info = CARTAS[t]
    if (info.paquete && !con.includes(info.paquete)) continue
    for (let i = 0; i < info.cuantas; i++) monton.push(carta(t))
  }
  const barajado = barajar(monton, azar)
  const manos: [Carta[], Carta[]] = [[], []]
  for (let i = 0; i < CARTAS_POR_MANO * 2; i++) manos[(i % 2) as Jugador].push(barajado.shift() as Carta)
  manos[0].push(carta('papel'))
  manos[1].push(carta('papel'))
  const resto = barajado.slice(0, montonMaximo(con.length))
  const conPanales = con.includes('panales')
  for (let i = 0; i < (conPanales ? 3 : 2); i++) resto.push(carta('papel'))
  for (let i = 0; i < (conPanales ? 2 : 1); i++) resto.push(carta('diarrea'))
  if (con.includes('retortijones')) resto.push(carta('retortijon'))
  return {
    id,
    empezo: empieza,
    paquetes: con,
    mazo: barajar(resto, azar),
    descarte: [],
    manos,
    turno: empieza,
    turnos: 1,
    fase: { t: 'juega' },
    sabe: [[], []],
    bocaArriba: null,
    marcadas: [],
    apagon: null,
    aCiegas: null,
    meLoPido: null,
    salvadas: [0, 0],
    registro: [],
    sucesos: 0,
    jugadas: 0,
    ganador: null,
    motivo: null,
  }
}

// ─── Piezas ─────────────────────────────────────────────────────────────────────────────────────────────────────────

function apuntar(q: Poo, s: Omit<Suceso, 'n'>) {
  q.sucesos++
  q.registro.push({ ...s, n: q.sucesos })
  if (q.registro.length > 10) q.registro.splice(0, q.registro.length - 10)
}

const tiene = (q: Poo, j: Jugador, t: Tipo) => q.manos[j].some((c) => c.t === t)
const olvidar = (q: Poo, ids: readonly number[]) => {
  q.sabe = [q.sabe[0].filter((x) => !ids.includes(x)), q.sabe[1].filter((x) => !ids.includes(x))]
}
const saber = (q: Poo, j: Jugador, ids: readonly number[]) => {
  for (const x of ids) if (!q.sabe[j].includes(x)) q.sabe[j].push(x)
}
/** Tras barajar, nadie sabe nada (salvo el Retortijón boca arriba, que se ve) */
function olvidarTodo(q: Poo) {
  q.sabe = [[], []]
  if (q.bocaArriba !== null) q.sabe = [[q.bocaArriba], [q.bocaArriba]]
}

function perder(q: Poo, j: Jugador, motivo: string) {
  q.ganador = otro(j)
  q.motivo = motivo
  q.fase = { t: 'juega' }
  apuntar(q, { j, que: 'pierde' })
}

/** Mete una carta en el mazo en un sitio al azar (nadie sabe dónde) */
function meterAlAzar(q: Poo, c: Carta, azar: () => number) {
  q.mazo.splice(Math.floor(azar() * (q.mazo.length + 1)), 0, c)
}

/** Gasta el papel de `j` (si tiene): true si se salva */
function gastarPapel(q: Poo, j: Jugador): boolean {
  const i = q.manos[j].findIndex((c) => c.t === 'papel')
  if (i < 0) return false
  const [p] = q.manos[j].splice(i, 1)
  q.marcadas = q.marcadas.filter((x) => x !== p.id)
  q.descarte.push(p)
  q.salvadas[j]++
  return true
}

/** Saca una carta de la mano. Si era el pañal y se queda con una Diarrea en la mano, la Diarrea se escapa: papel o pierde */
function quitar(q: Poo, j: Jugador, id: number, azar: () => number): Carta | null {
  const i = q.manos[j].findIndex((c) => c.id === id)
  if (i < 0) return null
  const [c] = q.manos[j].splice(i, 1)
  q.marcadas = q.marcadas.filter((x) => x !== c.id)
  if (c.t === 'panal') {
    const k = q.manos[j].findIndex((x) => x.t === 'diarrea')
    if (k >= 0) {
      const [d] = q.manos[j].splice(k, 1)
      q.marcadas = q.marcadas.filter((x) => x !== d.id)
      if (gastarPapel(q, j)) {
        meterAlAzar(q, d, azar)
        apuntar(q, { j, que: 'escapa' })
      } else {
        q.mazo.unshift(d)
        perder(q, j, 'Se quedó sin pañal con la Diarrea dentro')
      }
    }
  }
  return c
}

/** Le llega una carta a la mano de `k` que no ha robado él (robo, favor, Me lo pido…). Una bomba que llega así no se esconde: se mete al azar */
function recibir(q: Poo, k: Jugador, c: Carta, azar: () => number) {
  if (c.t === 'diarrea') {
    if (tiene(q, k, 'panal') && !tiene(q, k, 'diarrea')) {
      q.manos[k].push(c)
      apuntar(q, { j: k, que: 'guarda' })
    } else if (gastarPapel(q, k)) {
      meterAlAzar(q, c, azar)
      apuntar(q, { j: k, que: 'salva' })
    } else perder(q, k, 'Le llegó la Diarrea a la mano sin papel')
    return
  }
  if (c.t === 'retortijon') {
    if (q.bocaArriba === c.id) return perder(q, k, 'El Retortijón, por segunda vez')
    meterAlAzar(q, c, azar)
    q.bocaArriba = c.id
    saber(q, 0, [c.id])
    saber(q, 1, [c.id])
    apuntar(q, { j: k, que: 'retortijon' })
    return
  }
  q.manos[k].push(c)
}

/** Pasa el turno a `a` con `n` turnos. Si le habían echado el Apagón, juega este a ciegas (con la mano revuelta) */
function pasarTurno(q: Poo, a: Jugador, n: number, azar: () => number) {
  q.turno = a
  q.turnos = n
  q.aCiegas = null
  if (q.apagon === a) {
    q.apagon = null
    q.aCiegas = a
    q.manos[a] = barajar(q.manos[a], azar)
  }
}

/** Acaba uno de los turnos del que juega */
function acabarTurno(q: Poo, azar: () => number) {
  q.fase = { t: 'juega' }
  if (q.ganador !== null) return
  q.turnos--
  if (q.aCiegas === q.turno) q.aCiegas = null
  if (q.turnos <= 0) pasarTurno(q, otro(q.turno), 1, azar)
}

/** El del turno roba (de arriba o de abajo): con todo lo que puede pasar */
function robar(q: Poo, azar: () => number, abajo = false) {
  const j = q.turno
  const c = abajo ? q.mazo.pop() : q.mazo.shift()
  if (!c) return acabarTurno(q, azar)
  olvidar(q, [c.id])
  // Me lo pido: la carta es para el otro
  if (q.meLoPido !== null && q.meLoPido !== j) {
    const k = q.meLoPido
    q.meLoPido = null
    apuntar(q, { j: k, que: 'roba-de', a: k, carta: c.t, ve: [k], abajo })
    recibir(q, k, c, azar)
    if (q.ganador === null) acabarTurno(q, azar)
    return
  }
  if (c.t === 'diarrea') {
    apuntar(q, { j, que: 'diarrea', abajo })
    const guarda = tiene(q, j, 'panal') && !tiene(q, j, 'diarrea')
    const papel = tiene(q, j, 'papel')
    if (guarda && papel) {
      q.fase = { t: 'explota', j, carta: c }
      return
    }
    if (guarda) {
      q.manos[j].push(c)
      apuntar(q, { j, que: 'guarda' })
      return acabarTurno(q, azar)
    }
    if (gastarPapel(q, j)) {
      apuntar(q, { j, que: 'salva' })
      q.fase = { t: 'colocar', j, carta: c, que: 'diarrea' }
      return
    }
    q.mazo.unshift(c)
    return perder(q, j, 'La Diarrea le pilló sin papel')
  }
  if (c.t === 'retortijon') {
    if (q.bocaArriba === c.id) {
      q.mazo.unshift(c)
      return perder(q, j, 'El Retortijón, por segunda vez')
    }
    apuntar(q, { j, que: 'retortijon', abajo })
    q.fase = { t: 'colocar', j, carta: c, que: 'retortijon' }
    return
  }
  q.manos[j].push(c)
  apuntar(q, { j, que: 'roba', carta: c.t, ve: [j], abajo })
  acabarTurno(q, azar)
}

/** Si unas cartas hacen pareja, trío o cinco distintas (null si no) */
export function combinacion(tipos: readonly Tipo[]): 'pareja' | 'trio' | 'cinco' | null {
  if (tipos.some((t) => esBomba(t))) return null
  if (tipos.length === 5) return new Set(tipos).size === 5 ? 'cinco' : null
  if (tipos.length !== 2 && tipos.length !== 3) return null
  const iguales = tipos.every((t) => t === tipos[0])
  // La caca salvaje vale por cualquier caca
  const cacas = tipos.every((t) => CARTAS[t].clase === 'caca') && new Set(tipos.filter((t) => t !== 'salvaje')).size <= 1
  if (!iguales && !cacas) return null
  return tipos.length === 2 ? 'pareja' : 'trio'
}

// ─── Lo que hace cada jugada (cuando no la han cortado) ─────────────────────────────────────────────────────────────

function efecto(q: Poo, j: Jugador, jugada: Jugada, ids: number[], azar: () => number) {
  const o = otro(j)
  q.fase = { t: 'juega' }
  if (jugada.t === 'pareja') {
    if (!q.manos[o].length) return apuntar(q, { j, que: 'pide-nada', jugada })
    const c = quitar(q, o, q.manos[o][Math.floor(azar() * q.manos[o].length)].id, azar) as Carta
    apuntar(q, { j, que: 'roba-de', a: j, carta: c.t, ve: [0, 1] })
    if (q.ganador === null) recibir(q, j, c, azar)
    return
  }
  if (jugada.t === 'trio') {
    const suya = q.manos[o].find((c) => c.t === jugada.pide)
    if (!suya) return apuntar(q, { j, que: 'pide-nada', jugada })
    const c = quitar(q, o, suya.id, azar) as Carta
    apuntar(q, { j, que: 'roba-de', a: j, carta: c.t, ve: [0, 1] })
    if (q.ganador === null) recibir(q, j, c, azar)
    return
  }
  if (jugada.t === 'cinco') {
    if (!q.descarte.some((c) => !ids.includes(c.id))) return apuntar(q, { j, que: 'pide-nada', jugada })
    q.fase = { t: 'rebuscar', j, sin: ids }
    return
  }
  const top = (k: number) => q.mazo.slice(0, k).map((c) => c.id)
  apuntar(q, { j, que: 'hecho', jugada })
  switch (jugada.tipo) {
    case 'laxante': {
      const n = q.turnos > 1 ? q.turnos + 2 : 2
      q.aCiegas = null
      pasarTurno(q, o, n, azar)
      return
    }
    case 'aguantarse':
    case 'fetida':
      if (jugada.tipo === 'fetida') {
        const bombas = q.mazo.filter((c) => esBomba(c.t))
        const resto = q.mazo.filter((c) => !esBomba(c.t))
        q.mazo = [...barajar(bombas, azar), ...barajar(resto, azar)]
        olvidarTodo(q)
        saber(q, 0, bombas.map((c) => c.id))
        saber(q, 1, bombas.map((c) => c.id))
      }
      return acabarTurno(q, azar)
    case 'estrenimiento':
      q.turnos = 1
      return acabarTurno(q, azar)
    case 'olfatear':
      saber(q, j, top(3))
      return
    case 'cadena':
      q.mazo = barajar(q.mazo, azar)
      olvidarTodo(q)
      return
    case 'pasame':
      if (q.manos[o].length) q.fase = { t: 'dar', de: o, a: j }
      return
    case 'desatascador':
      return robar(q, azar, true)
    case 'cola':
    case 'chivatazo':
    case 'colaya':
      if (q.mazo.length) q.fase = { t: 'ordenar', j, ids: top(3), comparte: jugada.tipo === 'chivatazo', ya: jugada.tipo === 'colaya' }
      return
    case 'rollo':
      if (q.mazo.length > 1) {
        const a = q.mazo[0]
        q.mazo[0] = q.mazo[q.mazo.length - 1]
        q.mazo[q.mazo.length - 1] = a
      }
      return
    case 'vater':
    case 'cena': {
      const faltan = [j, o].filter((x) => q.manos[x].length > 0)
      if (faltan.length) q.fase = { t: 'eligen', que: jugada.tipo, faltan, puestas: [] }
      return
    }
    case 'manchar': {
      const limpias = q.manos[o].filter((c) => !q.marcadas.includes(c.id))
      if (limpias.length) q.marcadas.push(limpias[Math.floor(azar() * limpias.length)].id)
      return
    }
    case 'apagon':
      q.apagon = o
      return
    case 'gemelos': {
      const gemelo = q.manos[o].find((c) => c.t === 'gemelos')
      if (!gemelo) return
      quitar(q, o, gemelo.id, azar)
      q.descarte.push(gemelo)
      apuntar(q, { j: o, que: 'gemelo' })
      if (gastarPapel(q, o)) apuntar(q, { j: o, que: 'salva' })
      else perder(q, o, 'Pillado con el otro Pedo gemelo y sin papel')
      return
    }
    case 'tierra': {
      const c = q.mazo.shift()
      if (!c) return acabarTurno(q, azar)
      q.fase = { t: 'colocar', j, carta: c, que: 'tierra' }
      return
    }
    case 'atracon':
      q.turnos += 2
      return
    case 'melopido':
      q.meLoPido = j
      return
    default:
      return
  }
}

/** Resuelve la jugada en el aire: si la han cortado (número impar de ¡Ocupado!), no hace nada */
function resolver(q: Poo, azar: () => number) {
  if (q.fase.t !== 'aire') return
  const { j, jugada, ids, ocupados } = q.fase
  if (ocupados.length % 2 === 1) {
    q.fase = { t: 'juega' }
    apuntar(q, { j, que: 'anulada', jugada })
    return
  }
  efecto(q, j, jugada, ids, azar)
}

// ─── Las jugadas ────────────────────────────────────────────────────────────────────────────────────────────────────

const enteros = (x: unknown): number[] => (Array.isArray(x) ? x.filter((n): n is number => Number.isInteger(n)) : [])

export function actuarPoo(p: Poo, j: Jugador, c: Record<string, unknown>, ctx: Pick<Contexto, 'azar'>): Hecho<Poo> {
  if (p.ganador !== null) return { ok: false, error: 'La partida ha terminado.' }
  const azar = ctx.azar
  const o = otro(j)
  const f = p.fase
  const q = copiar(p)
  const hecho = (): Hecho<Poo> => {
    q.jugadas++
    return { ok: true, partida: q }
  }

  switch (c.accion) {
    // ── Echar cartas: en tu turno, o la Cola ¡ya! cuando sea ──
    case 'jugar': {
      if (f.t !== 'juega') return { ok: false, error: 'Ahora no se pueden echar cartas.' }
      const ids = [...new Set(enteros(c.ids))]
      const cartas = ids.map((id) => p.manos[j].find((x) => x.id === id))
      if (!ids.length || cartas.some((x) => !x)) return { ok: false, error: 'No tienes esas cartas.' }
      const tipos = (cartas as Carta[]).map((x) => x.t)
      const fuera = p.turno !== j
      if (fuera && !(tipos.length === 1 && tipos[0] === 'colaya')) return { ok: false, error: 'No es tu turno (fuera de turno solo vale la Cola ¡ya! o un ¡Ocupado!).' }
      // A ciegas: una carta, la que salga
      if (p.aCiegas === j && !fuera) {
        if (ids.length !== 1) return { ok: false, error: 'A oscuras solo puedes echar una carta, la que te toque.' }
        const x = cartas[0] as Carta
        if (!seJuegaSola(x.t)) {
          if (x.t === 'diarrea') {
            if (!q.marcadas.includes(x.id)) q.marcadas.push(x.id)
          } else {
            quitar(q, j, x.id, azar)
            q.descarte.push(x)
          }
          apuntar(q, { j, que: 'plof', carta: x.t, ve: [0, 1] })
          return hecho()
        }
      }
      let jugada: Jugada
      if (tipos.length === 1) {
        if (!seJuegaSola(tipos[0])) return { ok: false, error: tipos[0] === 'papel' ? 'El papel se gasta solo cuando te sale la Diarrea.' : tipos[0] === 'ocupado' ? 'El ¡Ocupado! se echa para cortar una carta del otro.' : CARTAS[tipos[0]].clase === 'caca' ? 'Las cacas van en pareja o en trío.' : 'Esa carta no se juega.' }
        jugada = { t: 'carta', tipo: tipos[0] }
      } else {
        const comb = combinacion(tipos)
        if (!comb) return { ok: false, error: 'Eso no es ni pareja, ni trío, ni cinco distintas.' }
        if (comb === 'trio') {
          if (!esTipo(c.pide) || esBomba(c.pide)) return { ok: false, error: '¿Qué carta le pides?' }
          jugada = { t: 'trio', pide: c.pide }
        } else jugada = { t: comb }
      }
      for (const id of ids) {
        const x = quitar(q, j, id, azar) as Carta
        q.descarte.push(x)
      }
      if (q.ganador !== null) return hecho()
      const contra = jugada.t === 'pareja' || jugada.t === 'trio' || (jugada.t === 'carta' && Boolean(CARTAS[jugada.tipo].contra))
      q.fase = { t: 'aire', j, jugada, ids, ocupados: [], espera: contra ? o : null }
      apuntar(q, { j, que: 'juega', jugada, tipos })
      return hecho()
    }

    case 'robar':
      if (f.t !== 'juega' || p.turno !== j) return { ok: false, error: p.turno !== j ? 'No es tu turno.' : 'Termina lo que estás haciendo antes de robar.' }
      robar(q, azar)
      return hecho()

    // ── Contestar a una jugada en el aire ──
    case 'ocupado': {
      if (f.t !== 'aire') return { ok: false, error: 'No hay nada que cortar.' }
      const puede = f.espera === j || (f.espera === null && f.j !== j)
      if (!puede) return { ok: false, error: 'Ahora no te toca contestar.' }
      const i = q.manos[j].findIndex((x) => x.t === 'ocupado')
      if (i < 0) return { ok: false, error: 'No tienes ningún ¡Ocupado!.' }
      const x = quitar(q, j, q.manos[j][i].id, azar) as Carta
      q.descarte.push(x)
      const g = q.fase as Extract<Fase, { t: 'aire' }>
      g.ocupados.push(j)
      g.espera = o
      apuntar(q, { j, que: 'ocupado', jugada: g.jugada })
      return hecho()
    }
    case 'vale':
      if (f.t !== 'aire' || f.espera !== j) return { ok: false, error: 'Ahora no te toca contestar.' }
      resolver(q, azar)
      return hecho()

    // ── La Diarrea con pañal y papel ──
    case 'guardar':
    case 'papel': {
      if (f.t !== 'explota' || f.j !== j) return { ok: false, error: 'No tienes ninguna Diarrea entre manos.' }
      if (c.accion === 'guardar') {
        q.manos[j].push(f.carta)
        apuntar(q, { j, que: 'guarda' })
        acabarTurno(q, azar)
        return hecho()
      }
      gastarPapel(q, j)
      apuntar(q, { j, que: 'salva' })
      q.fase = { t: 'colocar', j, carta: f.carta, que: 'diarrea' }
      return hecho()
    }

    // ── Esconder en el mazo ──
    case 'colocar': {
      if (f.t !== 'colocar' || f.j !== j) return { ok: false, error: 'No tienes nada que esconder.' }
      const pos = c.pos === 'azar' ? Math.floor(azar() * (q.mazo.length + 1)) : Number(c.pos)
      if (!Number.isInteger(pos) || pos < 0 || pos > q.mazo.length) return { ok: false, error: 'Ese sitio no existe en el mazo.' }
      q.mazo.splice(pos, 0, f.carta)
      if (f.que === 'diarrea' && c.pos !== 'azar') saber(q, j, [f.carta.id])
      if (f.que === 'retortijon') {
        q.bocaArriba = f.carta.id
        saber(q, 0, [f.carta.id])
        saber(q, 1, [f.carta.id])
      }
      apuntar(q, { j, que: 'esconde', carta: f.que === 'tierra' ? undefined : f.carta.t, ve: [0, 1], pos: f.que === 'diarrea' ? undefined : pos })
      acabarTurno(q, azar)
      return hecho()
    }

    // ── Ordenar las de arriba ──
    case 'ordenar': {
      if (f.t !== 'ordenar' || f.j !== j) return { ok: false, error: 'No tienes nada que ordenar.' }
      const orden = enteros(c.ids)
      if (orden.length !== f.ids.length || !f.ids.every((id) => orden.includes(id))) return { ok: false, error: 'Ordena las mismas cartas.' }
      const arriba = orden.map((id) => q.mazo.find((x) => x.id === id) as Carta)
      q.mazo = [...arriba, ...q.mazo.filter((x) => !orden.includes(x.id))]
      saber(q, j, orden)
      if (f.comparte) saber(q, o, orden)
      apuntar(q, { j, que: 'ordena' })
      q.fase = { t: 'juega' }
      return hecho()
    }

    // ── ¿Me pasas papel? ──
    case 'dar': {
      if (f.t !== 'dar' || f.de !== j) return { ok: false, error: 'No tienes que darle nada.' }
      const x = quitar(q, j, Number(c.id), azar)
      if (!x) return { ok: false, error: 'No tienes esa carta.' }
      q.fase = { t: 'juega' }
      apuntar(q, { j, que: 'da', a: f.a, carta: x.t, ve: [0, 1] })
      if (q.ganador === null) recibir(q, f.a, x, azar)
      return hecho()
    }

    // ── Todo al váter y Cena de Navidad ──
    case 'elegir': {
      if (f.t !== 'eligen' || f.faltan[0] !== j) return { ok: false, error: 'No te toca elegir.' }
      const x = quitar(q, j, Number(c.id), azar)
      if (!x) return { ok: false, error: 'No tienes esa carta.' }
      const g = q.fase as Extract<Fase, { t: 'eligen' }>
      if (q.ganador !== null) return hecho()
      g.faltan = g.faltan.slice(1).filter((k) => q.manos[k].length > 0)
      g.puestas.push(x)
      apuntar(q, { j, que: 'tira', carta: x.t, ve: [j] })
      if (g.que === 'cena') {
        q.mazo.unshift(x)
        saber(q, j, [x.id])
      }
      if (!g.faltan.length) {
        if (g.que === 'vater') {
          q.mazo = barajar([...q.mazo, ...g.puestas], azar)
          olvidarTodo(q)
        }
        q.fase = { t: 'juega' }
      }
      return hecho()
    }

    // ── Cinco distintas ──
    case 'rebuscar': {
      if (f.t !== 'rebuscar' || f.j !== j) return { ok: false, error: 'No te toca rebuscar.' }
      const id = Number(c.id)
      const i = q.descarte.findIndex((x) => x.id === id)
      if (i < 0 || f.sin.includes(id)) return { ok: false, error: 'Esa carta no está en el montón.' }
      const [x] = q.descarte.splice(i, 1)
      q.manos[j].push(x)
      q.fase = { t: 'juega' }
      apuntar(q, { j, que: 'rebusca', carta: x.t, ve: [0, 1] })
      return hecho()
    }
    default:
      return { ok: false, error: 'Jugada no válida.' }
  }
}

/** El paso solo: la jugada en el aire que nadie ha cortado a tiempo */
export function pasoSoloPoo(p: Poo): { enMs: number; paso(p: Poo, azar: () => number): Poo } | null {
  if (p.ganador !== null || p.fase.t !== 'aire' || p.fase.espera !== null) return null
  return {
    enMs: VENTANA_MS,
    paso(x, azar) {
      if (x.ganador !== null || x.fase.t !== 'aire' || x.fase.espera !== null) return x
      const q = copiar(x)
      resolver(q, azar)
      q.jugadas++
      return q
    },
  }
}

export function turnoPoo(p: Poo): Jugador | null {
  if (p.ganador !== null) return null
  const f = p.fase
  switch (f.t) {
    case 'juega':
      return p.turno
    case 'aire':
      return f.espera
    case 'dar':
      return f.de
    case 'eligen':
      return f.faltan[0] ?? null
    default:
      return f.j
  }
}

// ─── Lo que ve cada uno ─────────────────────────────────────────────────────────────────────────────────────────────

/** Una carta que no se ve (la del otro, o la tuya a oscuras) */
export interface CartaVista {
  id: number
  t: Tipo | null
  marcada?: boolean
}

export interface VistaPoo {
  id: string
  yo: Jugador
  paquetes: Paquete[]
  miMano: CartaVista[]
  /** La mano del otro: boca abajo salvo las manchadas (y al acabar, toda) */
  suMano: CartaVista[]
  enMazo: number
  /** Lo que sabes del mazo: posición desde arriba (0 = la siguiente) y qué es */
  conocidas: { pos: number; t: Tipo }[]
  /** Las bombas que quedan en el mazo (se sabe siempre: robar una es público) */
  bombasEnMazo: number
  /** El montón de descartes, de abajo arriba */
  descarte: Tipo[]
  descarteIds: number[]
  turno: Jugador
  turnos: number
  leToca: Jugador | null
  fase: VistaFase
  aCiegas: boolean
  /** Al otro le han echado el Apagón / te lo han echado a ti */
  apagon: Jugador | null
  meLoPido: Jugador | null
  /** Si el otro tiene la Diarrea guardada en el pañal (se sabe: se vio al robarla) */
  diarreaGuardada: [boolean, boolean]
  salvadas: [number, number]
  registro: Suceso[]
  ganador: Jugador | null
  motivo: string | null
  jugadas: number
  /** Atajos para la pantalla */
  puedoJugar: boolean
  puedoRobar: boolean
  puedoOcupado: boolean
  tengoOcupado: boolean
}

export type VistaFase =
  | { t: 'juega' }
  | { t: 'aire'; j: Jugador; jugada: Jugada; tipos: Tipo[]; ocupados: Jugador[]; espera: Jugador | null }
  | { t: 'explota'; j: Jugador }
  | { t: 'colocar'; j: Jugador; que: 'diarrea' | 'retortijon' | 'tierra' }
  | { t: 'ordenar'; j: Jugador; cartas: Carta[] | null; comparte: boolean }
  | { t: 'dar'; de: Jugador; a: Jugador }
  | { t: 'eligen'; que: 'vater' | 'cena'; faltan: Jugador[] }
  | { t: 'rebuscar'; j: Jugador; sin: number[] }

function vistaDeFase(p: Poo, yo: Jugador): VistaFase {
  const f = p.fase
  switch (f.t) {
    case 'aire':
      return { t: 'aire', j: f.j, jugada: f.jugada, tipos: f.ids.map((id) => p.descarte.find((c) => c.id === id)?.t ?? 'ocupado'), ocupados: f.ocupados, espera: f.espera }
    case 'explota':
      return { t: 'explota', j: f.j }
    case 'colocar':
      return { t: 'colocar', j: f.j, que: f.que }
    case 'ordenar':
      return { t: 'ordenar', j: f.j, cartas: f.j === yo ? f.ids.map((id) => p.mazo.find((c) => c.id === id) as Carta) : null, comparte: f.comparte }
    case 'dar':
      return { t: 'dar', de: f.de, a: f.a }
    case 'eligen':
      return { t: 'eligen', que: f.que, faltan: f.faltan }
    case 'rebuscar':
      return { t: 'rebuscar', j: f.j, sin: f.sin }
    default:
      return { t: 'juega' }
  }
}

export function vistaPoo(p: Poo, yo: Jugador): VistaPoo {
  const el = otro(yo)
  const acabada = p.ganador !== null
  const aCiegas = !acabada && p.aCiegas === yo
  const marcada = (c: Carta) => p.marcadas.includes(c.id)
  const turnoDe = turnoPoo(p)
  const f = p.fase
  const tengoOcupado = p.manos[yo].some((c) => c.t === 'ocupado')
  const conocidas = p.mazo.flatMap((c, pos) => (p.sabe[yo].includes(c.id) ? [{ pos, t: c.t }] : []))
  const guardada = (j: Jugador) => p.manos[j].some((c) => c.t === 'diarrea')
  return {
    id: p.id,
    yo,
    paquetes: p.paquetes,
    miMano: p.manos[yo].map((c) => (aCiegas && !marcada(c) ? { id: c.id, t: null } : { id: c.id, t: c.t, ...(marcada(c) ? { marcada: true } : {}) })),
    suMano: p.manos[el].map((c) => (acabada || marcada(c) ? { id: c.id, t: c.t, ...(marcada(c) ? { marcada: true } : {}) } : { id: c.id, t: null })),
    enMazo: p.mazo.length,
    conocidas,
    bombasEnMazo: p.mazo.filter((c) => esBomba(c.t)).length,
    descarte: p.descarte.map((c) => c.t),
    descarteIds: p.descarte.map((c) => c.id),
    turno: p.turno,
    turnos: p.turnos,
    leToca: turnoDe,
    fase: vistaDeFase(p, yo),
    aCiegas,
    apagon: p.apagon,
    meLoPido: p.meLoPido,
    diarreaGuardada: [guardada(0), guardada(1)],
    salvadas: p.salvadas,
    registro: p.registro.map((s) => (s.carta && s.ve && !s.ve.includes(yo) ? { ...s, carta: undefined } : s)),
    ganador: p.ganador,
    motivo: p.motivo,
    jugadas: p.jugadas,
    puedoJugar: !acabada && f.t === 'juega' && (p.turno === yo || p.manos[yo].some((c) => c.t === 'colaya')),
    puedoRobar: !acabada && f.t === 'juega' && p.turno === yo,
    puedoOcupado: !acabada && f.t === 'aire' && tengoOcupado && (f.espera === yo || (f.espera === null && f.j !== yo)),
    tengoOcupado,
  }
}

// ─── Para la mesa ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Cómo se cuenta una jugada en el aviso: «te ha echado un Laxante» */
export function textoDeJugada(j: Jugada): string {
  if (j.t === 'pareja') return 'una pareja'
  if (j.t === 'trio') return `un trío pidiendo ${nombreDe(j.pide)}`
  if (j.t === 'cinco') return 'cinco cartas distintas'
  return nombreDe(j.tipo)
}

export const REGLAS_POO: Reglas<Poo, VistaPoo> = {
  nueva: (empieza, azar, opciones) => nuevaPartidaDePoo(`${Date.now().toString(36)}${Math.floor(azar() * 1e6).toString(36)}`, comoJugador(empieza), azar, paquetesDe(opciones?.paquetes)),
  empezo: (p) => p.empezo,
  actuar: actuarPoo,
  vista: vistaPoo,
  final(p): Final | null {
    if (p.ganador === null) return null
    return { ganador: p.ganador, motivo: p.motivo ?? 'Se lo ha hecho encima', detalle: { salvadas: p.salvadas, paquetes: p.paquetes, jugadas: p.jugadas } }
  },
  turno: turnoPoo,
  pasoSolo: pasoSoloPoo,
  ultimaJugada(p) {
    const f = p.fase
    if (f.t === 'aire' && f.espera !== null) {
      if (f.ocupados.length) return 'ha dicho ¡Ocupado!: ¿contestas con otro?'
      return `te ha echado ${textoDeJugada(f.jugada)}: ¿le dices ¡Ocupado!?`
    }
    if (f.t === 'dar') return 'te pide papel: elige qué carta le das'
    if (f.t === 'eligen') return f.que === 'vater' ? 'ha tirado de Todo al váter: elige qué carta tiras' : 'ha montado la Cena de Navidad: elige qué carta pones'
    const s = p.registro[p.registro.length - 1]
    if (!s) return null
    if (s.que === 'diarrea' || s.que === 'salva') return 'se ha salvado de la Diarrea con papel y la ha escondido'
    if (s.que === 'esconde') return 'ha escondido algo en el mazo'
    if (s.que === 'roba') return 'ha robado'
    if (s.que === 'hecho' && s.jugada) return `ha jugado ${textoDeJugada(s.jugada)}`
    if (s.que === 'anulada') return 'se ha quedado con las ganas: ¡Ocupado!'
    return null
  },
}

import { esDificultad, esJuego, fichaDe, JUEGOS, NOMBRE_DE_LA_MAQUINA, REACCIONES, RESCATE, UMBRAL_DE_RESCATE, type Dificultad, type JuegoId } from './catalogo'
import { desbloqueosNuevos, equipoDeLaMaquina, equipoValido, esCategoria, objetoDe, progresoDe, desbloqueado, type Equipo } from './coleccion'
import { otro, type Final, type Jugador } from './comun'
import { JUGADORES } from './jugadores'
import { decidir } from './maquina'
import { BANCA_INICIAL, miles, MONTONES_PRACTICA, type Poker } from './poker'
import { logrosNuevos, puntuar, type Nivel, type PartidaJugada, type Puntuacion } from './puntos'
import { REGLAS } from './reglas'

/**
 * LAS MESAS DE LA SALA DE JUEGOS: una partida por juego entre Raúl y Mario, y una por juego y persona contra la máquina.
 *
 * SE QUEDAN A MEDIAS: cada cambio se guarda (tabla `juegos_mesas`, migración 390) y, si el servidor se reinicia o uno cierra la pestaña, la partida
 * sigue donde estaba. Se puede jugar en directo (los dos en la mesa) o por turnos (uno mueve y el otro contesta cuando pueda).
 *
 * AVISA: si le toca a uno que no está en la mesa, le sale en la campana del ERP (y en el móvil si tiene los avisos activados). Un aviso por turno
 * pendiente: hasta que entra, no se le manda otro. Al entrar se dan por leídos. Contra la máquina no se avisa de nada.
 *
 * CONTRA LA MÁQUINA (maquina.ts): la máquina se sienta en el sitio del otro y juega sola tras cada cambio, después de «pensar» un poco. Da menos
 * experiencia (puntos.ts) y no cuenta para la clasificación entre los dos. El póker se juega con fichas de práctica, no con la banca.
 *
 * TIEMPO REAL SIN CARGA: cada pantalla pregunta con `esperarCambio`, que no contesta hasta que algo cambia en su mesa (o a los 20 s). La mesa sola da
 * los pasos que tocan pasado un rato (recoger la baza, repartir la siguiente mano): `pasoSolo` de las reglas.
 *
 * Lo que se guarda en la base: las partidas terminadas (`juegos_partidas`, para la clasificación, la experiencia y los logros), las mesas, la banca
 * de fichas del póker y lo que lleva puesto cada uno de la colección (coleccion.ts). Todo pasa por el Almacen, que en el ERP es Supabase
 * (almacen-servidor.ts) y en la vista previa y las pruebas, la memoria.
 */

/** Dónde está alguien: la sala, la mesa de un juego (contra el otro) o jugando contra la máquina */
export type Lugar = JuegoId | 'sala' | 'maquina'
export type FilaDeResultado = PartidaJugada
export interface GuardadoDeMesa {
  /** El juego, «maquina:<juego>:<0|1>» para las de contra la máquina, o «sala» para la banca y la colección */
  clave: string
  version: number
  estado: unknown
}
export interface AvisoDeJuego {
  para: Jugador
  juego: JuegoId
  titulo: string
  mensaje: string
  /** Única: el mismo aviso no sale dos veces */
  clave: string
}
/** Dónde se guarda todo: la base de datos en el ERP; la memoria en la vista previa y las pruebas */
export interface Almacen {
  nombre: string
  leer(): Promise<FilaDeResultado[]>
  apuntar(f: FilaDeResultado): Promise<void>
  leerMesas(): Promise<GuardadoDeMesa[]>
  guardarMesas(filas: GuardadoDeMesa[]): Promise<void>
  avisar(a: AvisoDeJuego): Promise<void>
  /** Da por leídos los avisos de ese juego de `para` (ha entrado a la mesa) */
  leidos(para: Jugador, juego: JuegoId): Promise<void>
}
export interface Marcador {
  ganadas: [number, number]
  empates: number
}
export interface Reaccion {
  n: number
  j: Jugador
  id: string
  t: number
}
/** Lo que ha dado la partida al acabar a cada uno: experiencia, logros, el nivel antes y después y lo que se ha desbloqueado («reverso:carbono») */
export interface Premio {
  xp: [number, number]
  logros: [string[], string[]]
  nivel: [[number, number], [number, number]]
  desbloqueos: [string[], string[]]
}
export interface EstadoDeMesa<V = unknown> {
  juego: JuegoId
  version: number
  yo: Jugador
  nombres: [string, string]
  rival: { aqui: boolean; en: Lugar | null }
  /** Contra la máquina: en qué dificultad (null: contra el otro) */
  maquina: { dificultad: Dificultad } | null
  marcador: Marcador
  partida: V | null
  final: Final | null
  /** Quién ha ofrecido tablas (sigue en pie hasta la siguiente jugada) */
  tablas: Jugador | null
  admiteTablas: boolean
  turno: Jugador | null
  /** Desde cuándo le toca al que le toca */
  turnoDesde: string | null
  /** Las fichas de la banca de cada uno (el póker; contra la máquina, las de práctica) */
  banca: [number, number]
  /** Las de los últimos segundos */
  reacciones: Reaccion[]
  premio: Premio | null
  /** Lo que lleva puesto cada sitio de la mesa y su nivel */
  aspecto: [Equipo, Equipo]
  niveles: [number, number]
}
export interface ResumenDeMesa {
  enCurso: boolean
  turno: Jugador | null
  turnoDesde: string | null
  ultimaJugada: string | null
  rivalAqui: boolean
}
export interface EstadoDeLaSala {
  yo: Jugador
  nombres: [string, string]
  rival: { en: Lugar | null }
  porJuego: Record<JuegoId, Marcador>
  total: Marcador
  racha: { de: Jugador; seguidas: number } | null
  ultimas: Array<FilaDeResultado & { puntos: [number, number] }>
  mesas: Record<JuegoId, ResumenDeMesa>
  /** Mis partidas contra la máquina a medias */
  contraLaMaquina: Record<JuegoId, { enCurso: boolean; dificultad: Dificultad | null; ultimaJugada: string | null }>
  /** Las veces que cada uno ha ganado a la máquina en cada dificultad */
  victoriasContraLaMaquina: Puntuacion['contraLaMaquina']
  puntos: [number, number]
  semana: [number, number]
  xp: [number, number]
  nivel: [Nivel, Nivel]
  logros: Record<string, [string | null, string | null]>
  equipo: [Equipo, Equipo]
  /** Las fichas de cada uno en la banca y las que tiene ahora en la mesa de póker */
  banca: [number, number]
  enMesa: [number, number]
  rescate: { puede: boolean; cantidad: number; porque: string }
}

interface Mesa {
  clave: string
  juego: JuegoId
  /** Contra la máquina: quién juega (la máquina se sienta en el otro sitio). null: Raúl contra Mario */
  humano: Jugador | null
  dificultad: Dificultad | null
  /** Contra la máquina, las fichas del póker no salen de la banca: son de práctica */
  bancaPractica: [number, number]
  /** El montón de práctica elegido la última vez (la siguiente sesión empieza con el mismo si no se dice otro) */
  montonPractica: number
  partida: object | null
  version: number
  esperando: Array<() => void>
  temporizador: ReturnType<typeof setTimeout> | null
  temporizadorMaquina: ReturnType<typeof setTimeout> | null
  /** Un final que no viene de las reglas: alguien se rinde o tablas de acuerdo */
  forzado: Final | null
  tablas: Jugador | null
  apuntada: boolean
  turnoDe: Jugador | null
  turnoDesde: number | null
  ultimaJugada: number | null
  /** Hay un aviso de esta mesa en la campana de cada uno sin atender */
  avisado: [boolean, boolean]
  premio: Premio | null
  reacciones: Reaccion[]
}
/** Lo de la mesa que se guarda */
const GUARDABLES = ['partida', 'forzado', 'tablas', 'apuntada', 'turnoDe', 'turnoDesde', 'ultimaJugada', 'avisado', 'premio', 'dificultad', 'bancaPractica', 'montonPractica'] as const

interface Salon {
  mesas: Record<string, Mesa>
  visto: [Partial<Record<Lugar, number>>, Partial<Record<Lugar, number>>]
  resultados: FilaDeResultado[] | null
  banca: [number, number]
  /** El día (Madrid) en que cada uno pidió el último rescate */
  rescates: [string | null, string | null]
  /** Lo que lleva puesto cada uno (sin validar: se valida con su nivel al leerlo) */
  equipo: [unknown, unknown]
  listo: boolean
  cargando: Promise<void> | null
  almacen: Almacen
  sucias: Set<string>
  guardando: boolean
  nReaccion: number
}

/** Sin preguntar en este tiempo, el otro ya no está */
const AUSENTE_MS = 35_000
/** Para las pruebas: la escala de las esperas de la mesa y de la máquina (1 = las de verdad) */
let ESCALA_DE_TIEMPO = 1
export function acelerarElTiempo(escala: number) {
  ESCALA_DE_TIEMPO = escala
}
const REACCION_MS = 20_000
const NOMBRES: [string, string] = [JUGADORES[0].nombre, JUGADORES[1].nombre]
const hoy = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
const iso = (t: number | null) => (t === null ? null : new Date(t).toISOString())
const claveDeMesa = (juego: JuegoId, contraLaMaquina: Jugador | null) => (contraLaMaquina === null ? juego : `maquina:${juego}:${contraLaMaquina}`)
function leerClave(clave: string): { juego: JuegoId; humano: Jugador | null } | null {
  if (esJuego(clave)) return { juego: clave, humano: null }
  const m = /^maquina:([a-z]+):([01])$/.exec(clave)
  return m && esJuego(m[1]) ? { juego: m[1], humano: Number(m[2]) as Jugador } : null
}

/** El almacén de la vista previa y las pruebas: todo en memoria (`avisos` para mirar qué se habría mandado) */
export function almacenEnMemoria(nombre = 'memoria'): Almacen & { avisos: AvisoDeJuego[]; mesas: Map<string, GuardadoDeMesa> } {
  const filas: FilaDeResultado[] = []
  const mesas = new Map<string, GuardadoDeMesa>()
  const avisos: AvisoDeJuego[] = []
  return {
    nombre,
    avisos,
    mesas,
    leer: async () => [...filas],
    apuntar: async (f) => {
      filas.unshift(f)
    },
    leerMesas: async () => [...mesas.values()].map((g) => JSON.parse(JSON.stringify(g)) as GuardadoDeMesa),
    guardarMesas: async (gs) => {
      for (const g of gs) mesas.set(g.clave, JSON.parse(JSON.stringify(g)) as GuardadoDeMesa)
    },
    avisar: async (a) => {
      avisos.push(a)
    },
    leidos: async () => {},
  }
}

function salon(): Salon {
  const g = globalThis as unknown as { __salonDeJuegos3?: Salon }
  g.__salonDeJuegos3 ??= {
    mesas: {},
    visto: [{}, {}],
    resultados: null,
    banca: [BANCA_INICIAL, BANCA_INICIAL],
    rescates: [null, null],
    equipo: [null, null],
    listo: false,
    cargando: null,
    almacen: almacenEnMemoria(),
    sucias: new Set(),
    guardando: false,
    nReaccion: 0,
  }
  return g.__salonDeJuegos3
}

/** Dónde guardar (lo fija la API al cargarse). Cambiarlo vuelve a leer todo */
export function usarAlmacen(a: Almacen) {
  const s = salon()
  if (s.almacen.nombre === a.nombre) return
  s.almacen = a
  s.listo = false
  s.resultados = null
}

/** Para las pruebas: como si el servidor se reiniciara (lo guardado sigue en el almacén) */
export function reiniciarElServidor() {
  const g = globalThis as unknown as { __salonDeJuegos3?: Salon }
  const a = g.__salonDeJuegos3?.almacen
  for (const m of Object.values(g.__salonDeJuegos3?.mesas ?? {})) {
    if (m.temporizador) clearTimeout(m.temporizador)
    if (m.temporizadorMaquina) clearTimeout(m.temporizadorMaquina)
  }
  delete g.__salonDeJuegos3
  if (a) salon().almacen = a
}

/** Para las pruebas: espera a que se haya guardado todo */
export async function guardadoTerminado() {
  while (salon().guardando || salon().sucias.size) await new Promise((r) => setTimeout(r, 5))
}

function mesa(juego: JuegoId, contraLaMaquina: Jugador | null = null): Mesa {
  const s = salon()
  const clave = claveDeMesa(juego, contraLaMaquina)
  s.mesas[clave] ??= {
    clave,
    juego,
    humano: contraLaMaquina,
    dificultad: null,
    bancaPractica: [BANCA_INICIAL, BANCA_INICIAL],
    montonPractica: BANCA_INICIAL,
    partida: null,
    version: 1,
    esperando: [],
    temporizador: null,
    temporizadorMaquina: null,
    forzado: null,
    tablas: null,
    apuntada: false,
    turnoDe: null,
    turnoDesde: null,
    ultimaJugada: null,
    avisado: [false, false],
    premio: null,
    reacciones: [],
  }
  return s.mesas[clave]
}

/** La primera vez: la clasificación, las mesas a medias, la banca y la colección, del almacén */
async function cargar(): Promise<void> {
  const s = salon()
  if (s.listo) return
  s.cargando ??= (async () => {
    const [filas, guardadas] = await Promise.all([
      s.almacen.leer().catch((e) => {
        console.error('[juegos] no se ha podido leer la clasificación', e)
        return [] as FilaDeResultado[]
      }),
      s.almacen.leerMesas().catch((e) => {
        console.error('[juegos] no se han podido leer las mesas', e)
        return [] as GuardadoDeMesa[]
      }),
    ])
    s.resultados = filas
    for (const g of guardadas) {
      const e = (g.estado ?? {}) as Record<string, unknown>
      if (g.clave === 'sala') {
        const b = e.banca as unknown
        if (Array.isArray(b) && b.length === 2 && b.every((x) => Number.isFinite(x))) s.banca = [Number(b[0]), Number(b[1])]
        const r = e.rescates as unknown
        if (Array.isArray(r) && r.length === 2) s.rescates = [typeof r[0] === 'string' ? r[0] : null, typeof r[1] === 'string' ? r[1] : null]
        const q = e.equipo as unknown
        if (Array.isArray(q) && q.length === 2) s.equipo = [q[0], q[1]]
        continue
      }
      const donde = leerClave(g.clave)
      if (!donde) continue
      const m = mesa(donde.juego, donde.humano)
      for (const k of GUARDABLES) if (k in e) (m as unknown as Record<string, unknown>)[k] = e[k]
      // Una partida guardada con una versión anterior del juego, a la de ahora (o fuera si ya no se entiende)
      const alDia = REGLAS[donde.juego].alDia
      if (m.partida && alDia) {
        try {
          m.partida = alDia(m.partida)
        } catch {
          m.partida = null
        }
        if (!m.partida) m.forzado = null
      }
      if (!esDificultad(m.dificultad)) m.dificultad = null
      // Una versión nueva para que las pantallas abiertas antes del reinicio pidan el estado otra vez
      m.version = Math.max(m.version, Number(g.version) || 0) + 1
      programarPaso(m)
      programarMaquina(m)
    }
    s.listo = true
  })().finally(() => {
    s.cargando = null
  })
  await s.cargando
}

/** Guarda esas claves en cuanto se pueda; lo que cambie mientras tanto va en la siguiente tanda (siempre lo último, y la banca con la mesa) */
function guardar(...claves: string[]) {
  const s = salon()
  for (const c of claves) s.sucias.add(c)
  if (s.guardando) return
  s.guardando = true
  setTimeout(() => void vaciar(), 0)
}
async function vaciar() {
  const s = salon()
  try {
    while (s.sucias.size) {
      const claves = [...s.sucias]
      s.sucias.clear()
      const filas = claves.flatMap((c): GuardadoDeMesa[] => {
        if (c === 'sala') return [{ clave: 'sala', version: 0, estado: { banca: s.banca, rescates: s.rescates, equipo: s.equipo } }]
        const m = s.mesas[c]
        return m ? [{ clave: c, version: m.version, estado: Object.fromEntries(GUARDABLES.map((k) => [k, m[k]])) }] : []
      })
      await s.almacen.guardarMesas(filas).catch((e) => console.error('[juegos] no se ha podido guardar la mesa', e))
    }
  } finally {
    s.guardando = false
  }
}

const entreLosDos = (filas: readonly FilaDeResultado[]) => filas.filter((f) => !f.maquina)

function marcadorDe(filas: readonly FilaDeResultado[], juego?: JuegoId): Marcador {
  const m: Marcador = { ganadas: [0, 0], empates: 0 }
  for (const f of filas) {
    if (f.maquina || (juego && f.juego !== juego)) continue
    if (f.ganador === null) m.empates++
    else m.ganadas[f.ganador]++
  }
  return m
}
/** Contra la máquina: lo que lleva `humano` en ese juego (la máquina en el otro sitio) */
function marcadorContraLaMaquina(filas: readonly FilaDeResultado[], juego: JuegoId, humano: Jugador): Marcador {
  const m: Marcador = { ganadas: [0, 0], empates: 0 }
  for (const f of filas) {
    if (!f.maquina || f.maquina.humano !== humano || f.juego !== juego) continue
    if (f.ganador === null) m.empates++
    else m.ganadas[f.ganador]++
  }
  return m
}

/** Contesta a las pantallas que esperan un cambio de esta mesa */
function despertar(m: Mesa) {
  m.version++
  const e = m.esperando
  m.esperando = []
  for (const f of e) f()
}

const finalDe = (m: Mesa): Final | null => m.forzado ?? (m.partida ? REGLAS[m.juego].final(m.partida) : null)
const presente = (j: Jugador, lugar: Lugar) => Date.now() - (salon().visto[j][lugar] ?? 0) < AUSENTE_MS
const nombresDe = (m: Mesa): [string, string] => (m.humano === null ? NOMBRES : m.humano === 0 ? [NOMBRES[0], NOMBRE_DE_LA_MAQUINA] : [NOMBRE_DE_LA_MAQUINA, NOMBRES[1]])

/** El equipo de cada uno, comprobado con lo que tiene desbloqueado */
function equipos(p: Puntuacion): [Equipo, Equipo] {
  const s = salon()
  return [equipoValido(s.equipo[0], progresoDe(p, 0)), equipoValido(s.equipo[1], progresoDe(p, 1))]
}

function apuntar(m: Mesa, f: Final) {
  const s = salon()
  const fila: FilaDeResultado = {
    juego: m.juego,
    ganador: f.ganador,
    motivo: f.motivo,
    detalle: f.detalle ?? {},
    cuando: new Date().toISOString(),
    ...(m.humano !== null && m.dificultad ? { maquina: { humano: m.humano, dificultad: m.dificultad } } : {}),
  }
  const filas = s.resultados ?? []
  const antes = puntuar(filas)
  filas.unshift(fila)
  s.resultados = filas
  const despues = puntuar(filas)
  const desbloqueos = ([0, 1] as Jugador[]).map((j) => desbloqueosNuevos(progresoDe(antes, j), progresoDe(despues, j)).map((o) => `${o.categoria}:${o.id}`)) as [string[], string[]]
  m.premio = {
    xp: despues.porPartida[0],
    logros: logrosNuevos(antes, despues),
    nivel: [
      [antes.nivel[0].n, despues.nivel[0].n],
      [antes.nivel[1].n, despues.nivel[1].n],
    ],
    desbloqueos,
  }
  s.almacen.apuntar(fila).catch((e) => console.error('[juegos] no se ha podido guardar el resultado', e))
  // La máquina se despide: «Bien jugado» si le has ganado, chulería si gana ella
  if (m.humano !== null) {
    const maquina = otro(m.humano)
    const id = f.ganador === m.humano ? 'gg' : f.ganador === maquina ? 'chulo' : 'aplausos'
    setTimeout(() => reaccionar(m, maquina, id), 1400)
  }
}

function reaccionar(m: Mesa, j: Jugador, id: string) {
  const ahora = Date.now()
  m.reacciones = [...m.reacciones.filter((x) => ahora - x.t < REACCION_MS).slice(-9), { n: ++salon().nReaccion, j, id, t: ahora }]
  despertar(m)
}

function mandarAviso(a: AvisoDeJuego) {
  salon()
    .almacen.avisar(a)
    .catch((e) => console.error('[juegos] no se ha podido avisar', e))
}

/** Los avisos a la campana de quien no está en la mesa: le toca, le ofrecen tablas o la partida ha acabado (solo entre los dos) */
function avisos(m: Mesa, actor: Jugador | null, acabaDe: Final | null, nueva: boolean) {
  if (m.humano !== null) return
  const juego = m.juego
  const ficha = fichaDe(juego)
  const id = (m.partida as { id?: string } | null)?.id ?? 'x'
  if (acabaDe) {
    for (const j of [0, 1] as Jugador[]) {
      if (j === actor || presente(j, juego)) continue
      const titulo = acabaDe.ganador === null ? `Tablas ${ficha.en}` : acabaDe.ganador === j ? `Has ganado ${ficha.a}` : `${NOMBRES[otro(j)]} te ha ganado ${ficha.a}`
      mandarAviso({ para: j, juego, titulo, mensaje: acabaDe.motivo, clave: `juego:${juego}:${id}:fin:${j}` })
      m.avisado[j] = true
    }
    return
  }
  if (actor !== null && m.tablas === actor && !presente(otro(actor), juego)) {
    mandarAviso({
      para: otro(actor),
      juego,
      titulo: `${NOMBRES[actor]} te ofrece tablas ${ficha.en}`,
      mensaje: 'Entra a aceptarlas o a seguir jugando.',
      clave: `juego:${juego}:${id}:tablas:${m.version}`,
    })
    m.avisado[otro(actor)] = true
    return
  }
  const t = m.turnoDe
  if (t === null || t === actor || presente(t, juego) || m.avisado[t]) return
  const quien = NOMBRES[otro(t)]
  const frase = m.partida ? REGLAS[juego].ultimaJugada?.(m.partida) : null
  const mensaje = nueva ? `${quien} ha empezado una partida. Juega cuando puedas: se queda guardada.` : frase ? `${quien} ${frase}.` : `${quien} ya ha jugado.`
  mandarAviso({ para: t, juego, titulo: `Te toca ${ficha.en}`, mensaje, clave: `juego:${juego}:${id}:${m.version}:${t}` })
  m.avisado[t] = true
}

function programarPaso(m: Mesa) {
  if (m.temporizador) clearTimeout(m.temporizador)
  m.temporizador = null
  const paso = m.partida && !finalDe(m) ? REGLAS[m.juego].pasoSolo?.(m.partida) : null
  if (!paso) return
  m.temporizador = setTimeout(() => {
    m.temporizador = null
    if (!m.partida || finalDe(m)) return
    m.partida = paso.paso(m.partida, Math.random)
    tras(m, null)
  }, paso.enMs * ESCALA_DE_TIEMPO)
}

/** Contra la máquina: tras cada cambio, si tiene algo que hacer, lo hace pasado su rato de «pensar». Cualquier cambio anterior lo cancela */
function programarMaquina(m: Mesa) {
  if (m.temporizadorMaquina) clearTimeout(m.temporizadorMaquina)
  m.temporizadorMaquina = null
  if (m.humano === null || !m.dificultad || !m.partida || finalDe(m)) return
  const yo = otro(m.humano)
  const d = m.dificultad
  let decision: ReturnType<typeof decidir> = null
  try {
    decision = decidir(m.juego, m.partida, yo, d)
  } catch (e) {
    console.error('[juegos] la máquina no ha sabido qué hacer', m.juego, e)
  }
  if (!decision) return
  const { enMs, jugada } = decision
  m.temporizadorMaquina = setTimeout(() => {
    m.temporizadorMaquina = null
    if (!m.partida || finalDe(m)) return
    const intentar = (cuerpo: Record<string, unknown> | null) => (cuerpo ? jugar(m, yo, cuerpo) : null)
    let r: Respuesta | null = null
    try {
      r = intentar(jugada())
    } catch (e) {
      console.error('[juegos] la máquina se ha liado', m.juego, e)
    }
    // Si su jugada no vale (no debería), prueba una cualquiera de las que valen para no dejar la partida parada
    if (!r || !r.ok) {
      if (r && !r.ok) console.error('[juegos] la máquina ha intentado una jugada que no vale', m.juego, r.error)
      try {
        const otra = decidir(m.juego, m.partida, yo, 'facil')
        if (otra) intentar(otra.jugada())
      } catch (e) {
        console.error('[juegos] la máquina no tiene jugada', m.juego, e)
      }
    }
  }, enMs * ESCALA_DE_TIEMPO)
}

/** Tras cualquier cambio: apuntar el final si lo hay, quién tiene el turno y desde cuándo, el paso solo, la máquina, los avisos, guardar y contestar */
function tras(m: Mesa, actor: Jugador | null, op: { nueva?: boolean; banca?: boolean } = {}) {
  const f = finalDe(m)
  let acabaDe: Final | null = null
  if (f && !m.apuntada) {
    m.apuntada = true
    acabaDe = f
    apuntar(m, f)
  }
  const t = m.partida && !f ? REGLAS[m.juego].turno(m.partida) : null
  if (t !== m.turnoDe || op.nueva) {
    m.turnoDe = t
    m.turnoDesde = t === null ? null : Date.now()
  }
  if (actor !== null) m.ultimaJugada = Date.now()
  programarPaso(m)
  programarMaquina(m)
  avisos(m, actor, acabaDe, Boolean(op.nueva))
  despertar(m)
  guardar(m.clave, ...(op.banca ? ['sala'] : []))
}

function pasarLista(yo: Jugador, m: Mesa | null) {
  const s = salon()
  const lugar: Lugar = m === null ? 'sala' : m.humano === null ? m.juego : 'maquina'
  const antes = s.visto[yo][lugar] ?? 0
  s.visto[yo][lugar] = Date.now()
  if (!m || m.humano !== null) return
  // Si llevaba un rato fuera, el otro se entera de que ha llegado
  if (Date.now() - antes > AUSENTE_MS) despertar(m)
  if (m.avisado[yo]) {
    m.avisado[yo] = false
    s.almacen.leidos(yo, m.juego).catch((e) => console.error('[juegos] no se han podido dar por leídos los avisos', e))
    guardar(m.clave)
  }
}

function dondeEsta(j: Jugador): { en: Lugar | null; cuando: Partial<Record<Lugar, number>> } {
  const v = salon().visto[j]
  let en: Lugar | null = null
  let ultimo = 0
  for (const [lugar, t] of Object.entries(v) as [Lugar, number][]) {
    if (Date.now() - t < AUSENTE_MS && t > ultimo) {
      ultimo = t
      en = lugar
    }
  }
  return { en, cuando: v }
}

function estado(m: Mesa, yo: Jugador): EstadoDeMesa {
  const s = salon()
  const r = REGLAS[m.juego]
  const final = finalDe(m)
  const ahora = Date.now()
  const filas = s.resultados ?? []
  const p = puntuar(filas)
  const eq = equipos(p)
  const contraLaMaquina = m.humano !== null
  const el = dondeEsta(otro(yo))
  const aspecto: [Equipo, Equipo] = contraLaMaquina && m.dificultad ? (m.humano === 0 ? [eq[0], equipoDeLaMaquina(m.dificultad)] : [equipoDeLaMaquina(m.dificultad), eq[1]]) : eq
  const nivelMaquina = m.dificultad === 'dificil' ? 30 : m.dificultad === 'normal' ? 15 : 5
  const niveles: [number, number] = contraLaMaquina ? (m.humano === 0 ? [p.nivel[0].n, nivelMaquina] : [nivelMaquina, p.nivel[1].n]) : [p.nivel[0].n, p.nivel[1].n]
  return {
    juego: m.juego,
    version: m.version,
    yo,
    nombres: nombresDe(m),
    rival: contraLaMaquina ? { aqui: true, en: null } : { aqui: ahora - (el.cuando[m.juego] ?? 0) < AUSENTE_MS, en: el.en },
    maquina: contraLaMaquina && m.dificultad ? { dificultad: m.dificultad } : null,
    marcador: contraLaMaquina ? marcadorContraLaMaquina(filas, m.juego, m.humano as Jugador) : marcadorDe(filas, m.juego),
    partida: m.partida ? r.vista(m.partida, yo) : null,
    final,
    tablas: m.tablas,
    admiteTablas: Boolean(r.tablas) && !contraLaMaquina,
    turno: m.partida && !final ? r.turno(m.partida) : null,
    turnoDesde: iso(m.turnoDesde),
    banca: contraLaMaquina ? ([...m.bancaPractica] as [number, number]) : ([...s.banca] as [number, number]),
    reacciones: m.reacciones.filter((x) => ahora - x.t < REACCION_MS),
    premio: final ? m.premio : null,
    aspecto,
    niveles,
  }
}

export interface Opciones {
  /** Contra la máquina (la mesa de quien pregunta) */
  maquina?: boolean
}
const mesaDe = (juego: JuegoId, yo: Jugador, op: Opciones = {}) => mesa(juego, op.maquina ? yo : null)

/** El estado de la mesa para `yo`. Si ya tiene la versión `version`, espera a que cambie algo (como mucho `esperaMs`) */
export async function esperarCambio(juego: JuegoId, yo: Jugador, version: number, esperaMs = 20_000, op: Opciones = {}): Promise<EstadoDeMesa> {
  await cargar()
  const m = mesaDe(juego, yo, op)
  pasarLista(yo, m)
  if (version === m.version) {
    await new Promise<void>((resolver) => {
      const listo = () => {
        clearTimeout(t)
        resolver()
      }
      const t = setTimeout(() => {
        m.esperando = m.esperando.filter((f) => f !== listo)
        resolver()
      }, esperaMs)
      m.esperando.push(listo)
    })
    salon().visto[yo][m.humano === null ? juego : 'maquina'] = Date.now()
  }
  return estado(m, yo)
}

type Respuesta = { ok: true; estado: EstadoDeMesa } | { ok: false; error: string }

export async function actuar(juego: JuegoId, yo: Jugador, cuerpo: Record<string, unknown>, op: Opciones = {}): Promise<Respuesta> {
  await cargar()
  const m = mesaDe(juego, yo, op)
  pasarLista(yo, m)
  return jugar(m, yo, cuerpo)
}

/** Una jugada de quien sea (una persona desde la API o la máquina) en una mesa */
function jugar(m: Mesa, yo: Jugador, cuerpo: Record<string, unknown>): Respuesta {
  const s = salon()
  const r = REGLAS[m.juego]
  const contraLaMaquina = m.humano !== null
  const listo = (): Respuesta => ({ ok: true, estado: estado(m, yo) })

  // Una reacción no es una jugada: no se guarda ni cambia el turno
  if (cuerpo.accion === 'reaccion') {
    if (!REACCIONES.some((x) => x.id === cuerpo.id)) return { ok: false, error: 'Esa reacción no existe.' }
    const ahora = Date.now()
    const mias = m.reacciones.filter((x) => x.j === yo && ahora - x.t < 3000).length
    if (mias >= 3) return { ok: false, error: 'Más despacio, que no le da tiempo a leerlas.' }
    reaccionar(m, yo, String(cuerpo.id))
    return listo()
  }

  const banca = (): [number, number] => (contraLaMaquina ? m.bancaPractica : s.banca)
  /** Aplica una partida nueva que devuelven las reglas, con lo que mueva de la banca */
  const aplicar = (nueva: object): Respuesta => {
    const delta = r.banca?.(m.partida as object, nueva)
    const b = banca()
    if (delta && (b[0] + delta[0] < 0 || b[1] + delta[1] < 0)) return { ok: false, error: 'No hay fichas suficientes en la banca.' }
    const mueve = Boolean(delta && (delta[0] || delta[1]))
    if (delta) {
      if (contraLaMaquina) m.bancaPractica = [b[0] + delta[0], b[1] + delta[1]]
      else s.banca = [b[0] + delta[0], b[1] + delta[1]]
    }
    m.partida = nueva
    m.tablas = null
    tras(m, yo, { banca: mueve && !contraLaMaquina })
    return listo()
  }

  const final = finalDe(m)
  if (cuerpo.accion === 'nueva') {
    if (m.partida && !final && !r.descartable?.(m.partida)) return { ok: false, error: 'Hay una partida a medias: acabadla o ríndete.' }
    if (contraLaMaquina) {
      if (yo !== m.humano) return { ok: false, error: 'Esta mesa no es tuya.' }
      m.dificultad = esDificultad(cuerpo.dificultad) ? cuerpo.dificultad : (m.dificultad ?? 'normal')
      // Cada sesión de práctica empieza con la banca llena, con el montón que se elija (la de la máquina no se acaba)
      const monton = MONTONES_PRACTICA.includes(Number(cuerpo.monton)) ? Number(cuerpo.monton) : MONTONES_PRACTICA.includes(m.montonPractica) ? m.montonPractica : BANCA_INICIAL
      m.montonPractica = monton
      const suya = Math.max(1_000_000, monton * 4)
      m.bancaPractica = m.humano === 0 ? [monton, suya] : [suya, monton]
    }
    // Empieza el que no empezó la anterior; la primera vez, según las que se llevan jugadas (contra la máquina, tú)
    const empieza: Jugador = m.partida
      ? otro(r.empezo(m.partida))
      : contraLaMaquina
        ? (m.humano as Jugador)
        : ((entreLosDos(s.resultados ?? []).filter((f) => f.juego === m.juego).length % 2) as Jugador)
    m.partida = r.nueva(empieza, Math.random, cuerpo)
    m.forzado = null
    m.tablas = null
    m.apuntada = false
    m.premio = null
    tras(m, yo, { nueva: true })
    return listo()
  }
  if (!m.partida) return { ok: false, error: 'No hay partida: empieza una.' }
  if (final) return { ok: false, error: 'La partida ha terminado.' }

  if (cuerpo.accion === 'rendirse') {
    if (r.rendirse) {
      const h = r.rendirse(m.partida, yo)
      return h.ok ? aplicar(h.partida) : h
    }
    m.forzado = { ganador: otro(yo), motivo: `${nombresDe(m)[yo]} se rinde`, detalle: { rendicion: true } }
    m.tablas = null
    tras(m, yo)
    return listo()
  }
  if (cuerpo.accion === 'tablas') {
    if (!r.tablas || contraLaMaquina) return { ok: false, error: contraLaMaquina ? 'La máquina no acepta tablas: a ganar o a rendirse.' : 'En este juego no hay tablas.' }
    if (m.tablas === otro(yo)) m.forzado = { ganador: null, motivo: 'Tablas de mutuo acuerdo' }
    else m.tablas = yo
    tras(m, yo)
    return listo()
  }
  if (cuerpo.accion === 'rechazarTablas') {
    if (m.tablas === otro(yo)) m.tablas = null
    tras(m, yo)
    return listo()
  }
  const h = r.actuar(m.partida, yo, cuerpo, { azar: Math.random, banca: [...banca()] as [number, number] })
  return h.ok ? aplicar(h.partida) : h
}

/** Las fichas que tiene cada uno delante en la mesa de póker (la de los dos) */
function enLaMesaDePoker(): [number, number] {
  const m = salon().mesas.poker
  const p = m?.partida as Poker | null | undefined
  if (!m || !p || finalDe(m)) return [0, 0]
  return [p.fichas[0] + p.apuestas[0], p.fichas[1] + p.apuestas[1]]
}

function rescateDe(yo: Jugador): EstadoDeLaSala['rescate'] {
  const s = salon()
  const tiene = s.banca[yo] + enLaMesaDePoker()[yo]
  if (tiene >= UMBRAL_DE_RESCATE) return { puede: false, cantidad: RESCATE, porque: `Con menos de ${miles(UMBRAL_DE_RESCATE)} fichas, una vez al día` }
  if (s.rescates[yo] === hoy()) return { puede: false, cantidad: RESCATE, porque: 'Ya lo has pedido hoy: mañana otra vez' }
  return { puede: true, cantidad: RESCATE, porque: '' }
}

/** La sala: la clasificación, la experiencia y los logros, la colección, la banca, las últimas partidas y cómo está cada mesa */
export async function estadoDeLaSala(yo: Jugador): Promise<EstadoDeLaSala> {
  await cargar()
  const s = salon()
  const filas = s.resultados ?? []
  pasarLista(yo, null)
  const p = puntuar(filas)
  const humanas = entreLosDos(filas)
  const porJuego = Object.fromEntries(JUEGOS.map((j) => [j.id, marcadorDe(filas, j.id)])) as Record<JuegoId, Marcador>
  let racha: EstadoDeLaSala['racha'] = null
  const primera = humanas[0]
  if (primera && primera.ganador !== null) {
    let n = 0
    while (n < humanas.length && humanas[n].ganador === primera.ganador) n++
    racha = { de: primera.ganador, seguidas: n }
  }
  const el = dondeEsta(otro(yo))
  const mesas = Object.fromEntries(
    JUEGOS.map((j): [JuegoId, ResumenDeMesa] => {
      const m = s.mesas[j.id]
      const enCurso = Boolean(m?.partida && !finalDe(m))
      return [
        j.id,
        {
          enCurso,
          turno: enCurso && m?.partida ? REGLAS[j.id].turno(m.partida) : null,
          turnoDesde: iso(m?.turnoDesde ?? null),
          ultimaJugada: iso(m?.ultimaJugada ?? null),
          rivalAqui: Date.now() - (el.cuando[j.id] ?? 0) < AUSENTE_MS,
        },
      ]
    }),
  ) as Record<JuegoId, ResumenDeMesa>
  const contraLaMaquina = Object.fromEntries(
    JUEGOS.map((j) => {
      const m = s.mesas[claveDeMesa(j.id, yo)]
      return [j.id, { enCurso: Boolean(m?.partida && !finalDe(m)), dificultad: m?.dificultad ?? null, ultimaJugada: iso(m?.ultimaJugada ?? null) }]
    }),
  ) as EstadoDeLaSala['contraLaMaquina']
  return {
    yo,
    nombres: NOMBRES,
    rival: { en: el.en },
    porJuego,
    total: marcadorDe(filas),
    racha,
    ultimas: filas.slice(0, 15).map((f, i) => ({ ...f, puntos: p.porPartida[i] })),
    mesas,
    contraLaMaquina,
    victoriasContraLaMaquina: p.contraLaMaquina,
    puntos: p.puntos,
    semana: p.semana,
    xp: p.xp,
    nivel: p.nivel,
    logros: p.logros,
    equipo: equipos(p),
    banca: [...s.banca] as [number, number],
    enMesa: enLaMesaDePoker(),
    rescate: rescateDe(yo),
  }
}

/** El rescate de la banca: +RESCATE fichas a quien se ha quedado casi sin nada, una vez al día */
export async function pedirRescate(yo: Jugador): Promise<{ ok: true; sala: EstadoDeLaSala } | { ok: false; error: string }> {
  await cargar()
  const s = salon()
  const r = rescateDe(yo)
  if (!r.puede) return { ok: false, error: r.porque }
  s.banca[yo] += RESCATE
  s.rescates[yo] = hoy()
  guardar('sala')
  despertar(mesa('poker'))
  return { ok: true, sala: await estadoDeLaSala(yo) }
}

/** Ponerse algo de la colección (solo si ya lo tiene desbloqueado). Las mesas abiertas se enteran (el otro ve tu avatar y tu dorso nuevos) */
export async function equipar(yo: Jugador, categoria: unknown, id: unknown): Promise<{ ok: true; sala: EstadoDeLaSala } | { ok: false; error: string }> {
  await cargar()
  const s = salon()
  if (!esCategoria(categoria) || typeof id !== 'string') return { ok: false, error: 'Eso no está en la colección.' }
  const o = objetoDe(categoria, id)
  if (!o) return { ok: false, error: 'Eso no está en la colección.' }
  const p = puntuar(s.resultados ?? [])
  if (!desbloqueado(o, progresoDe(p, yo))) return { ok: false, error: 'Aún no lo tienes: sigue jugando.' }
  const actual = equipoValido(s.equipo[yo], progresoDe(p, yo))
  const nuevo = { ...actual, [categoria]: id }
  s.equipo = yo === 0 ? [nuevo, s.equipo[1]] : [s.equipo[0], nuevo]
  guardar('sala')
  for (const m of Object.values(s.mesas)) despertar(m)
  return { ok: true, sala: await estadoDeLaSala(yo) }
}

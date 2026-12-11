import { esJuego, fichaDe, JUEGOS, REACCIONES, RESCATE, UMBRAL_DE_RESCATE, type JuegoId } from './catalogo'
import { otro, type Final, type Jugador } from './comun'
import { JUGADORES } from './jugadores'
import { BANCA_INICIAL, miles, type Poker } from './poker'
import { logrosNuevos, puntuar, type Nivel, type PartidaJugada } from './puntos'
import { REGLAS } from './reglas'

/**
 * LAS MESAS DE LA SALA DE JUEGOS (Raúl contra Mario): una partida por juego.
 *
 * SE QUEDAN A MEDIAS: cada cambio se guarda (tabla `juegos_mesas`, migración 390) y, si el servidor se reinicia o uno cierra la pestaña, la partida
 * sigue donde estaba. Se puede jugar en directo (los dos en la mesa) o por turnos (uno mueve y el otro contesta cuando pueda).
 *
 * AVISA: si le toca a uno que no está en la mesa, le sale en la campana del ERP (y en el móvil si tiene los avisos activados). Un aviso por turno
 * pendiente: hasta que entra, no se le manda otro. Al entrar se dan por leídos.
 *
 * TIEMPO REAL SIN CARGA: cada pantalla pregunta con `esperarCambio`, que no contesta hasta que algo cambia en su mesa (o a los 20 s). La mesa sola da
 * los pasos que tocan pasado un rato (recoger la baza, repartir la siguiente mano): `pasoSolo` de las reglas.
 *
 * Lo que se guarda en la base: las partidas terminadas (`juegos_partidas`, para la clasificación y los puntos), las mesas y la banca de fichas del
 * póker. Todo pasa por el Almacen, que en el ERP es Supabase (almacen-servidor.ts) y en la vista previa y las pruebas, la memoria.
 */

export type Lugar = JuegoId | 'sala'
export type FilaDeResultado = PartidaJugada
export interface GuardadoDeMesa {
  /** El juego, o «sala» para la banca */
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
/** Lo que ha dado la partida al acabar: puntos y logros nuevos de cada uno */
export interface Premio {
  puntos: [number, number]
  logros: [string[], string[]]
}
export interface EstadoDeMesa<V = unknown> {
  juego: JuegoId
  version: number
  yo: Jugador
  nombres: [string, string]
  rival: { aqui: boolean; en: Lugar | null }
  marcador: Marcador
  partida: V | null
  final: Final | null
  /** Quién ha ofrecido tablas (sigue en pie hasta la siguiente jugada) */
  tablas: Jugador | null
  admiteTablas: boolean
  turno: Jugador | null
  /** Desde cuándo le toca al que le toca */
  turnoDesde: string | null
  /** Las fichas de la banca de cada uno (el póker) */
  banca: [number, number]
  /** Las de los últimos segundos */
  reacciones: Reaccion[]
  premio: Premio | null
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
  puntos: [number, number]
  semana: [number, number]
  nivel: [Nivel, Nivel]
  logros: Record<string, [string | null, string | null]>
  /** Las fichas de cada uno en la banca y las que tiene ahora en la mesa de póker */
  banca: [number, number]
  enMesa: [number, number]
  rescate: { puede: boolean; cantidad: number; porque: string }
}

interface Mesa {
  partida: object | null
  version: number
  esperando: Array<() => void>
  temporizador: ReturnType<typeof setTimeout> | null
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
const GUARDABLES = ['partida', 'forzado', 'tablas', 'apuntada', 'turnoDe', 'turnoDesde', 'ultimaJugada', 'avisado', 'premio'] as const

interface Salon {
  mesas: Partial<Record<JuegoId, Mesa>>
  visto: [Partial<Record<Lugar, number>>, Partial<Record<Lugar, number>>]
  resultados: FilaDeResultado[] | null
  banca: [number, number]
  /** El día (Madrid) en que cada uno pidió el último rescate */
  rescates: [string | null, string | null]
  listo: boolean
  cargando: Promise<void> | null
  almacen: Almacen
  sucias: Set<string>
  guardando: boolean
  nReaccion: number
}

/** Sin preguntar en este tiempo, el otro ya no está */
const AUSENTE_MS = 35_000
const REACCION_MS = 20_000
const NOMBRES: [string, string] = [JUGADORES[0].nombre, JUGADORES[1].nombre]
const hoy = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
const iso = (t: number | null) => (t === null ? null : new Date(t).toISOString())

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
  const g = globalThis as unknown as { __salonDeJuegos2?: Salon }
  g.__salonDeJuegos2 ??= {
    mesas: {},
    visto: [{}, {}],
    resultados: null,
    banca: [BANCA_INICIAL, BANCA_INICIAL],
    rescates: [null, null],
    listo: false,
    cargando: null,
    almacen: almacenEnMemoria(),
    sucias: new Set(),
    guardando: false,
    nReaccion: 0,
  }
  return g.__salonDeJuegos2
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
  const g = globalThis as unknown as { __salonDeJuegos2?: Salon }
  const a = g.__salonDeJuegos2?.almacen
  for (const m of Object.values(g.__salonDeJuegos2?.mesas ?? {})) if (m?.temporizador) clearTimeout(m.temporizador)
  delete g.__salonDeJuegos2
  if (a) salon().almacen = a
}

/** Para las pruebas: espera a que se haya guardado todo */
export async function guardadoTerminado() {
  while (salon().guardando || salon().sucias.size) await new Promise((r) => setTimeout(r, 5))
}

function mesa(juego: JuegoId): Mesa {
  const s = salon()
  s.mesas[juego] ??= {
    partida: null,
    version: 1,
    esperando: [],
    temporizador: null,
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
  return s.mesas[juego] as Mesa
}

/** La primera vez: la clasificación, las mesas a medias y la banca, del almacén */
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
        continue
      }
      if (!esJuego(g.clave)) continue
      const m = mesa(g.clave)
      for (const k of GUARDABLES) if (k in e) (m as unknown as Record<string, unknown>)[k] = e[k]
      // Una versión nueva para que las pantallas abiertas antes del reinicio pidan el estado otra vez
      m.version = Math.max(m.version, Number(g.version) || 0) + 1
      programarPaso(g.clave, m)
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
      const filas = claves.map((c): GuardadoDeMesa => {
        if (c === 'sala') return { clave: 'sala', version: 0, estado: { banca: s.banca, rescates: s.rescates } }
        const m = mesa(c as JuegoId)
        return { clave: c, version: m.version, estado: Object.fromEntries(GUARDABLES.map((k) => [k, m[k]])) }
      })
      await s.almacen.guardarMesas(filas).catch((e) => console.error('[juegos] no se ha podido guardar la mesa', e))
    }
  } finally {
    s.guardando = false
  }
}

function marcadorDe(filas: readonly FilaDeResultado[], juego?: JuegoId): Marcador {
  const m: Marcador = { ganadas: [0, 0], empates: 0 }
  for (const f of filas) {
    if (juego && f.juego !== juego) continue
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

const finalDe = (juego: JuegoId, m: Mesa): Final | null => m.forzado ?? (m.partida ? REGLAS[juego].final(m.partida) : null)
const presente = (j: Jugador, lugar: Lugar) => Date.now() - (salon().visto[j][lugar] ?? 0) < AUSENTE_MS

function apuntar(juego: JuegoId, f: Final, m: Mesa) {
  const s = salon()
  const fila: FilaDeResultado = { juego, ganador: f.ganador, motivo: f.motivo, detalle: f.detalle ?? {}, cuando: new Date().toISOString() }
  const filas = s.resultados ?? []
  const antes = puntuar(filas)
  filas.unshift(fila)
  s.resultados = filas
  const despues = puntuar(filas)
  m.premio = { puntos: despues.porPartida[0], logros: logrosNuevos(antes, despues) }
  s.almacen.apuntar(fila).catch((e) => console.error('[juegos] no se ha podido guardar el resultado', e))
}

function mandarAviso(a: AvisoDeJuego) {
  salon()
    .almacen.avisar(a)
    .catch((e) => console.error('[juegos] no se ha podido avisar', e))
}

/** Los avisos a la campana de quien no está en la mesa: le toca, le ofrecen tablas o la partida ha acabado */
function avisos(juego: JuegoId, m: Mesa, actor: Jugador | null, acabaDe: Final | null, nueva: boolean) {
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

function programarPaso(juego: JuegoId, m: Mesa) {
  if (m.temporizador) clearTimeout(m.temporizador)
  m.temporizador = null
  const paso = m.partida && !finalDe(juego, m) ? REGLAS[juego].pasoSolo?.(m.partida) : null
  if (!paso) return
  m.temporizador = setTimeout(() => {
    m.temporizador = null
    if (!m.partida || finalDe(juego, m)) return
    m.partida = paso.paso(m.partida, Math.random)
    tras(juego, m, null)
  }, paso.enMs)
}

/** Tras cualquier cambio: apuntar el final si lo hay, quién tiene el turno y desde cuándo, el paso solo, los avisos, guardar y contestar a los que esperan */
function tras(juego: JuegoId, m: Mesa, actor: Jugador | null, op: { nueva?: boolean; banca?: boolean } = {}) {
  const f = finalDe(juego, m)
  let acabaDe: Final | null = null
  if (f && !m.apuntada) {
    m.apuntada = true
    acabaDe = f
    apuntar(juego, f, m)
  }
  const t = m.partida && !f ? REGLAS[juego].turno(m.partida) : null
  if (t !== m.turnoDe || op.nueva) {
    m.turnoDe = t
    m.turnoDesde = t === null ? null : Date.now()
  }
  if (actor !== null) m.ultimaJugada = Date.now()
  programarPaso(juego, m)
  avisos(juego, m, actor, acabaDe, Boolean(op.nueva))
  despertar(m)
  guardar(juego, ...(op.banca ? ['sala'] : []))
}

function pasarLista(yo: Jugador, lugar: Lugar) {
  const s = salon()
  const antes = s.visto[yo][lugar] ?? 0
  s.visto[yo][lugar] = Date.now()
  if (lugar === 'sala') return
  const m = mesa(lugar)
  // Si llevaba un rato fuera, el otro se entera de que ha llegado
  if (Date.now() - antes > AUSENTE_MS) despertar(m)
  if (m.avisado[yo]) {
    m.avisado[yo] = false
    s.almacen.leidos(yo, lugar).catch((e) => console.error('[juegos] no se han podido dar por leídos los avisos', e))
    guardar(lugar)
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

function estado(juego: JuegoId, m: Mesa, yo: Jugador): EstadoDeMesa {
  const s = salon()
  const r = REGLAS[juego]
  const el = dondeEsta(otro(yo))
  const final = finalDe(juego, m)
  const ahora = Date.now()
  return {
    juego,
    version: m.version,
    yo,
    nombres: NOMBRES,
    rival: { aqui: ahora - (el.cuando[juego] ?? 0) < AUSENTE_MS, en: el.en },
    marcador: marcadorDe(s.resultados ?? [], juego),
    partida: m.partida ? r.vista(m.partida, yo) : null,
    final,
    tablas: m.tablas,
    admiteTablas: Boolean(r.tablas),
    turno: m.partida && !final ? r.turno(m.partida) : null,
    turnoDesde: iso(m.turnoDesde),
    banca: [...s.banca] as [number, number],
    reacciones: m.reacciones.filter((x) => ahora - x.t < REACCION_MS),
    premio: final ? m.premio : null,
  }
}

/** El estado de la mesa para `yo`. Si ya tiene la versión `version`, espera a que cambie algo (como mucho `esperaMs`) */
export async function esperarCambio(juego: JuegoId, yo: Jugador, version: number, esperaMs = 20_000): Promise<EstadoDeMesa> {
  await cargar()
  const m = mesa(juego)
  pasarLista(yo, juego)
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
    salon().visto[yo][juego] = Date.now()
  }
  return estado(juego, m, yo)
}

type Respuesta = { ok: true; estado: EstadoDeMesa } | { ok: false; error: string }

export async function actuar(juego: JuegoId, yo: Jugador, cuerpo: Record<string, unknown>): Promise<Respuesta> {
  await cargar()
  const s = salon()
  const m = mesa(juego)
  const r = REGLAS[juego]
  pasarLista(yo, juego)
  const listo = (): Respuesta => ({ ok: true, estado: estado(juego, m, yo) })

  // Una reacción no es una jugada: no se guarda ni cambia el turno
  if (cuerpo.accion === 'reaccion') {
    if (!REACCIONES.some((x) => x.id === cuerpo.id)) return { ok: false, error: 'Esa reacción no existe.' }
    const ahora = Date.now()
    const mias = m.reacciones.filter((x) => x.j === yo && ahora - x.t < 3000).length
    if (mias >= 3) return { ok: false, error: 'Más despacio, que no le da tiempo a leerlas.' }
    m.reacciones = [...m.reacciones.filter((x) => ahora - x.t < REACCION_MS).slice(-9), { n: ++s.nReaccion, j: yo, id: String(cuerpo.id), t: ahora }]
    despertar(m)
    return listo()
  }

  /** Aplica una partida nueva que devuelven las reglas, con lo que mueva de la banca */
  const aplicar = (nueva: object): Respuesta => {
    const delta = r.banca?.(m.partida as object, nueva)
    if (delta && (s.banca[0] + delta[0] < 0 || s.banca[1] + delta[1] < 0)) return { ok: false, error: 'No hay fichas suficientes en la banca.' }
    if (delta) s.banca = [s.banca[0] + delta[0], s.banca[1] + delta[1]]
    m.partida = nueva
    m.tablas = null
    tras(juego, m, yo, { banca: Boolean(delta && (delta[0] || delta[1])) })
    return listo()
  }

  const final = finalDe(juego, m)
  if (cuerpo.accion === 'nueva') {
    if (m.partida && !final && !r.descartable?.(m.partida)) return { ok: false, error: 'Hay una partida a medias: acabadla o ríndete.' }
    // Empieza el que no empezó la anterior; tras perder la mesa, según las que se llevan jugadas
    const empieza: Jugador = m.partida ? otro(r.empezo(m.partida)) : (((s.resultados ?? []).filter((f) => f.juego === juego).length % 2) as Jugador)
    m.partida = r.nueva(empieza, Math.random, cuerpo)
    m.forzado = null
    m.tablas = null
    m.apuntada = false
    m.premio = null
    tras(juego, m, yo, { nueva: true })
    return listo()
  }
  if (!m.partida) return { ok: false, error: 'No hay partida: empieza una.' }
  if (final) return { ok: false, error: 'La partida ha terminado.' }

  if (cuerpo.accion === 'rendirse') {
    if (r.rendirse) {
      const h = r.rendirse(m.partida, yo)
      return h.ok ? aplicar(h.partida) : h
    }
    m.forzado = { ganador: otro(yo), motivo: `${NOMBRES[yo]} se rinde`, detalle: { rendicion: true } }
    m.tablas = null
    tras(juego, m, yo)
    return listo()
  }
  if (cuerpo.accion === 'tablas') {
    if (!r.tablas) return { ok: false, error: 'En este juego no hay tablas.' }
    if (m.tablas === otro(yo)) m.forzado = { ganador: null, motivo: 'Tablas de mutuo acuerdo' }
    else m.tablas = yo
    tras(juego, m, yo)
    return listo()
  }
  if (cuerpo.accion === 'rechazarTablas') {
    if (m.tablas === otro(yo)) m.tablas = null
    tras(juego, m, yo)
    return listo()
  }
  const h = r.actuar(m.partida, yo, cuerpo, { azar: Math.random, banca: [...s.banca] as [number, number] })
  return h.ok ? aplicar(h.partida) : h
}

/** Las fichas que tiene cada uno delante en la mesa de póker */
function enLaMesaDePoker(): [number, number] {
  const m = salon().mesas.poker
  const p = m?.partida as Poker | null | undefined
  if (!m || !p || finalDe('poker', m)) return [0, 0]
  return [p.fichas[0] + p.apuestas[0], p.fichas[1] + p.apuestas[1]]
}

function rescateDe(yo: Jugador): EstadoDeLaSala['rescate'] {
  const s = salon()
  const tiene = s.banca[yo] + enLaMesaDePoker()[yo]
  if (tiene >= UMBRAL_DE_RESCATE) return { puede: false, cantidad: RESCATE, porque: `Con menos de ${miles(UMBRAL_DE_RESCATE)} fichas, una vez al día` }
  if (s.rescates[yo] === hoy()) return { puede: false, cantidad: RESCATE, porque: 'Ya lo has pedido hoy: mañana otra vez' }
  return { puede: true, cantidad: RESCATE, porque: '' }
}

/** La sala: la clasificación, los puntos y logros, la banca, las últimas partidas y cómo está cada mesa */
export async function estadoDeLaSala(yo: Jugador): Promise<EstadoDeLaSala> {
  await cargar()
  const s = salon()
  const filas = s.resultados ?? []
  pasarLista(yo, 'sala')
  const p = puntuar(filas)
  const porJuego = Object.fromEntries(JUEGOS.map((j) => [j.id, marcadorDe(filas, j.id)])) as Record<JuegoId, Marcador>
  let racha: EstadoDeLaSala['racha'] = null
  const primera = filas[0]
  if (primera && primera.ganador !== null) {
    let n = 0
    while (n < filas.length && filas[n].ganador === primera.ganador) n++
    racha = { de: primera.ganador, seguidas: n }
  }
  const el = dondeEsta(otro(yo))
  const mesas = Object.fromEntries(
    JUEGOS.map((j): [JuegoId, ResumenDeMesa] => {
      const m = s.mesas[j.id]
      const enCurso = Boolean(m?.partida && !finalDe(j.id, m))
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
  return {
    yo,
    nombres: NOMBRES,
    rival: { en: el.en },
    porJuego,
    total: marcadorDe(filas),
    racha,
    ultimas: filas.slice(0, 15).map((f, i) => ({ ...f, puntos: p.porPartida[i] })),
    mesas,
    puntos: p.puntos,
    semana: p.semana,
    nivel: p.nivel,
    logros: p.logros,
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

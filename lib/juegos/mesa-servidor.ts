import { asientosDe, esDificultad, esJuego, fichaDe, JUEGOS, NOMBRE_DE_LA_MAQUINA, REACCIONES, RESCATE, UMBRAL_DE_RESCATE, type Dificultad, type JuegoId } from './catalogo'
import { desbloqueosNuevos, equipoDeLaMaquina, equipoValido, esCategoria, objetoDe, progresoDe, desbloqueado, type Equipo } from './coleccion'
import { claveDePractica, juegoDeLaClave } from './claves'
import { idAlAzar, type Asiento, type Final } from './comun'
import { FIJOS, puedeDarDeAlta, type FichaDePersona, type Persona } from './jugadores'
import { decidir } from './maquina'
import { BANCA_INICIAL, miles, MONTONES_PRACTICA } from './poker'
import { dificultadDeLaMesa, esMaquina, esPersona, logrosNuevos, puntuar, sitiosConPersona, type Nivel, type PartidaJugada, type Puntuacion, type Sitio } from './puntos'
import { REGLAS } from './reglas'

/**
 * LAS MESAS DE LA SALA DE JUEGOS.
 *
 * QUIÉN SE SIENTA: cada mesa tiene sus sitios (`sitios`), y en cada uno una persona de la sala (jugadores.ts) o la máquina en una dificultad. Las
 * reglas de cada juego solo ven sitios (0 … n − 1); la mesa sabe quién es quién. Tres clases de mesa, por su clave:
 *   · «<juego>»: la de siempre de Raúl contra Mario (sitios 0 y 1);
 *   · «maquina:<juego>:<persona>»: cada persona sola contra la máquina (se practica: fichas de práctica y menos experiencia). La de Mario tiene la
 *     máquina en el sitio 0, como desde el principio;
 *   · «mesa:<juego>:<id>» (14 dic 2026): las que se montan eligiendo quién se sienta, de 2 a 6 según el juego, con personas y máquinas. Con dos
 *     personas o más cuenta para la clasificación; con una sola, es practicar.
 *     SALAS (16 dic 2026): una mesa montada puede tener plazas libres (`plazas` > sitios). Si es ABIERTA, cualquiera de la sala la ve y se une; si no,
 *     solo los invitados. Mientras no hay partida en curso, cada uno se puede levantar, invitar a más gente, poner o quitar máquinas y cambiar las
 *     plazas; para empezar hace falta el mínimo del juego. Si se levanta la última persona, la mesa se quita.
 *
 * SE QUEDAN A MEDIAS: cada cambio se guarda (tabla `juegos_mesas`, migración 390) y, si el servidor se reinicia o uno cierra la pestaña, la partida
 * sigue donde estaba. Se puede jugar en directo (todos en la mesa) o por turnos (cada uno juega cuando puede).
 *
 * AVISA: si le toca a una persona que no está en la mesa, le sale en la campana del ERP (y en el móvil si tiene los avisos activados). Un aviso por
 * turno pendiente: hasta que entra, no se le manda otro. Al entrar se dan por leídos. Practicando no se avisa de nada. Las personas que solo juegan
 * (rol «jugador») no tienen campana: ven lo que les toca en la sala.
 *
 * LA MÁQUINA (maquina.ts) juega sola en sus sitios tras cada cambio, después de «pensar» un poco.
 *
 * TIEMPO REAL SIN CARGA: cada pantalla pregunta con `esperarCambio`, que no contesta hasta que algo cambia en su mesa (o a los 20 s). La mesa sola da
 * los pasos que tocan pasado un rato (recoger la baza, repartir la siguiente mano): `pasoSolo` de las reglas.
 *
 * Lo que se guarda en la base: las partidas terminadas (`juegos_partidas`, para la clasificación, la experiencia y los logros), las mesas, la banca
 * de fichas del póker y lo que lleva puesto cada uno de la colección (coleccion.ts). Todo pasa por el Almacen, que en el ERP es Supabase
 * (almacen-servidor.ts) y en la vista previa y las pruebas, la memoria.
 */

/** Dónde está alguien: «sala» o la clave de una mesa */
export type Lugar = string
export type FilaDeResultado = PartidaJugada
export interface GuardadoDeMesa {
  /** La clave de la mesa, o «sala» para la banca y la colección */
  clave: string
  version: number
  estado: unknown
}
export interface AvisoDeJuego {
  para: Persona
  /** El usuario del ERP de `para` */
  paraId: string
  juego: JuegoId
  mesa: string
  titulo: string
  mensaje: string
  /** Única: el mismo aviso no sale dos veces */
  clave: string
}
/** Dónde se guarda todo: la base de datos en el ERP; la memoria en la vista previa y las pruebas */
export interface Almacen {
  nombre: string
  /** Las personas dadas de alta (sin Raúl ni Mario, que son fijos) */
  leerPersonas(): Promise<FichaDePersona[]>
  leer(personas: readonly FichaDePersona[]): Promise<FilaDeResultado[]>
  apuntar(f: FilaDeResultado, personas: readonly FichaDePersona[]): Promise<void>
  leerMesas(): Promise<GuardadoDeMesa[]>
  guardarMesas(filas: GuardadoDeMesa[]): Promise<void>
  borrarMesa(clave: string): Promise<void>
  avisar(a: AvisoDeJuego): Promise<void>
  /** Da por leídos los avisos de esa mesa de `paraId` (ha entrado) */
  leidos(paraId: string, juego: JuegoId, mesa: string): Promise<void>
}
export interface Marcador {
  /** Por sitio (en una mesa) o por persona (en la sala) */
  ganadas: number[]
  jugadas: number[]
  empates: number
}
export interface Reaccion {
  n: number
  /** El sitio de la mesa */
  j: Asiento
  id: string
  t: number
}
/** Lo que ha dado la partida al acabar a cada sitio: experiencia, logros, el nivel antes y después y lo que se ha desbloqueado («reverso:carbono») */
export interface Premio {
  xp: number[]
  logros: string[][]
  nivel: [number, number][]
  desbloqueos: string[][]
}
/** Quién está en cada sitio de la mesa, para la pantalla */
export interface SitioVisto {
  nombre: string
  persona: Persona | null
  maquina: Dificultad | null
  /** Está ahora en la mesa (la máquina, siempre) */
  aqui: boolean
  /** Dónde está si no está aquí */
  en: Lugar | null
}
export interface EstadoDeMesa<V = unknown> {
  juego: JuegoId
  clave: string
  version: number
  /** Mi sitio */
  yo: Asiento
  nombres: string[]
  sitios: SitioVisto[]
  /** En una mesa de dos, el otro; en una de más, si están todos (en: dónde está el primero que falta) */
  rival: { aqui: boolean; en: Lugar | null }
  /** Practicando (una sola persona): la dificultad más dura de la máquina. null: hay más personas */
  maquina: { dificultad: Dificultad } | null
  marcador: Marcador
  partida: V | null
  final: Final | null
  /** Quién ha ofrecido tablas (sigue en pie hasta la siguiente jugada) */
  tablas: Asiento | null
  admiteTablas: boolean
  turno: Asiento | null
  /** Desde cuándo le toca al que le toca */
  turnoDesde: string | null
  /** Las fichas de la banca de cada sitio (el póker; practicando, las de práctica) */
  banca: number[]
  /** Las de los últimos segundos */
  reacciones: Reaccion[]
  premio: Premio | null
  /** Lo que lleva puesto cada sitio y su nivel */
  aspecto: Equipo[]
  niveles: number[]
  /** Las mesas montadas: sus plazas, si es abierta, los invitados y la gente de la sala (para invitar). null en las de siempre y las de practicar */
  sala: SalaDeLaMesa | null
}
/** Lo de una mesa montada como sala */
export interface SalaDeLaMesa {
  plazas: number
  /** Lo que admite el juego */
  min: number
  max: number
  abierta: boolean
  anfitrion: Persona | null
  invitados: Persona[]
  /** Se pueden cambiar los sitios (no hay partida en curso) */
  cambiable: boolean
  /** Las personas activas de la sala, para invitar (y dónde están) */
  gente: { n: Persona; nombre: string; en: Lugar | null }[]
}
/** Lo que ve quien no está sentado en una sala que puede ver (abierta o invitado): para unirse */
export interface Unirse {
  clave: string
  juego: JuegoId
  nombres: string[]
  plazas: number
  libres: number
  enCurso: boolean
  invitado: boolean
  anfitrion: string | null
}
/** Una mesa en la lista de la sala */
export interface ResumenDeMesa {
  clave: string
  juego: JuegoId
  /** Mi sitio */
  yo: Asiento
  nombres: string[]
  personas: (Persona | null)[]
  maquinas: (Dificultad | null)[]
  enCurso: boolean
  turno: Asiento | null
  turnoDesde: string | null
  ultimaJugada: string | null
  /** Los sitios con alguien ahora mismo en la mesa (sin contarme) */
  aqui: Asiento[]
  /** Se puede quitar (las montadas y sin partida en curso) */
  quitable: boolean
  creada: string | null
  /** Las montadas: las plazas y cuántas quedan libres, y si es abierta */
  plazas: number
  libres: number
  abierta: boolean
}
/** Una sala en que no estoy y en la que puedo entrar (abierta o me han invitado) */
export interface SalaParaUnirse extends Unirse {
  creada: string | null
  ultimaJugada: string | null
}
/** Una persona en la sala */
export interface PersonaVista {
  n: Persona
  nombre: string
  fijo: boolean
  activo: boolean
  /** Dónde está ahora (null: no está) */
  en: Lugar | null
}
/** Una partida terminada, para la lista de la sala */
export interface UltimaPartida {
  juego: JuegoId
  mesa: string
  cuando: string
  motivo: string
  ganador: Asiento | null
  sitios: { nombre: string; persona: Persona | null; maquina: Dificultad | null }[]
  /** La experiencia que dio a cada sitio */
  xp: number[]
}
export interface EstadoDeLaSala {
  yo: Persona
  personas: PersonaVista[]
  /** Por número de persona */
  nombres: string[]
  /** Puede dar de alta personas (Raúl y Mario) */
  gestiona: boolean
  /** Las partidas entre personas, por juego y en total, por persona */
  porJuego: Record<JuegoId, Marcador>
  total: Marcador
  racha: { de: Persona; seguidas: number } | null
  ultimas: UltimaPartida[]
  /** Las mesas en que estoy sentado (sin las de practicar) */
  mesas: ResumenDeMesa[]
  /** Las salas en que no estoy y puedo entrar: las abiertas con sitio y a las que me han invitado */
  salas: SalaParaUnirse[]
  /** Mis partidas contra la máquina a medias */
  contraLaMaquina: Record<JuegoId, { enCurso: boolean; dificultad: Dificultad | null; ultimaJugada: string | null }>
  /** Las veces que cada persona ha ganado a la máquina en cada dificultad */
  victoriasContraLaMaquina: Puntuacion['contraLaMaquina']
  puntos: number[]
  semana: number[]
  xp: number[]
  nivel: Nivel[]
  logros: Record<string, (string | null)[]>
  equipo: Equipo[]
  /** Las fichas de cada persona en la banca y las que tiene ahora en mesas de póker */
  banca: number[]
  enMesa: number[]
  rescate: { puede: boolean; cantidad: number; porque: string }
}

interface Mesa {
  clave: string
  juego: JuegoId
  sitios: Sitio[]
  /** Las fichas de los sitios que no juegan con la banca: todos practicando y la máquina siempre */
  bancaPractica: number[]
  /** El montón de práctica elegido la última vez (la siguiente sesión empieza con el mismo si no se dice otro) */
  montonPractica: number
  partida: object | null
  version: number
  esperando: Array<() => void>
  temporizador: ReturnType<typeof setTimeout> | null
  temporizadorMaquina: ReturnType<typeof setTimeout> | null
  /** Un final que no viene de las reglas: alguien se rinde o tablas de acuerdo */
  forzado: Final | null
  tablas: Asiento | null
  apuntada: boolean
  turnoDe: Asiento | null
  turnoDesde: number | null
  ultimaJugada: number | null
  /** Hay un aviso de esta mesa en la campana de cada sitio sin atender */
  avisado: boolean[]
  premio: Premio | null
  reacciones: Reaccion[]
  creada: number | null
  /** Las montadas: cuántos caben (los sitios ocupados pueden ser menos), si cualquiera se puede unir, quién la montó y a quién se ha invitado */
  plazas: number
  abierta: boolean
  anfitrion: Persona | null
  invitados: Persona[]
}
/** Lo de la mesa que se guarda */
const GUARDABLES = [
  'sitios',
  'partida',
  'forzado',
  'tablas',
  'apuntada',
  'turnoDe',
  'turnoDesde',
  'ultimaJugada',
  'avisado',
  'premio',
  'bancaPractica',
  'montonPractica',
  'creada',
  'plazas',
  'abierta',
  'anfitrion',
  'invitados',
] as const

interface Salon {
  mesas: Record<string, Mesa>
  /** Por número de persona (puede haber huecos) */
  personas: (FichaDePersona | undefined)[]
  visto: Record<Persona, Record<Lugar, number>>
  resultados: FilaDeResultado[] | null
  banca: number[]
  /** El día (Madrid) en que cada uno pidió el último rescate */
  rescates: (string | null)[]
  /** Lo que lleva puesto cada uno (sin validar: se valida con su nivel al leerlo) */
  equipo: unknown[]
  listo: boolean
  cargando: Promise<void> | null
  almacen: Almacen
  sucias: Set<string>
  guardando: boolean
  nReaccion: number
  /** La clasificación calculada (se rehace al apuntar una partida, al cambiar las personas o pasado un minuto) */
  puntuacion?: { clave: string; hasta: number; p: Puntuacion }
}

/** Sin preguntar en este tiempo, ya no está */
const AUSENTE_MS = 35_000
/** Para las pruebas: la escala de las esperas de la mesa y de la máquina (1 = las de verdad) */
let ESCALA_DE_TIEMPO = 1
export function acelerarElTiempo(escala: number) {
  ESCALA_DE_TIEMPO = escala
}
const REACCION_MS = 20_000
/** Las mesas montadas que puede tener abiertas una persona */
export const MAXIMO_DE_MESAS = 24
const hoy = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
const iso = (t: number | null) => (t === null ? null : new Date(t).toISOString())

// ─── Las claves ─────────────────────────────────────────────────────────────────────────────────────────────────────

export { claveDePractica, juegoDeLaClave }
/** Los sitios de las mesas de siempre (las montadas los guardan) */
function sitiosDeLaClave(clave: string, dificultad: Dificultad = 'normal'): { juego: JuegoId; sitios: Sitio[] } | null {
  if (esJuego(clave)) return { juego: clave, sitios: [{ persona: 0 }, { persona: 1 }] }
  const m = /^maquina:([a-z]+):(\d{1,3})$/.exec(clave)
  if (m && esJuego(m[1])) {
    const p = Number(m[2])
    // La de Mario, con la máquina en el sitio 0 (como desde el principio: así se leen sus partidas guardadas)
    return { juego: m[1], sitios: p === 1 ? [{ maquina: dificultad }, { persona: 1 }] : [{ persona: p }, { maquina: dificultad }] }
  }
  return null
}
const esMontada = (clave: string) => clave.startsWith('mesa:')
const esDePractica = (clave: string) => clave.startsWith('maquina:')

// ─── El salón ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** El almacén de la vista previa y las pruebas: todo en memoria (`avisos` para mirar qué se habría mandado) */
export function almacenEnMemoria(
  nombre = 'memoria',
  personas: FichaDePersona[] = [],
): Almacen & { avisos: AvisoDeJuego[]; mesas: Map<string, GuardadoDeMesa>; personas: FichaDePersona[]; filas: FilaDeResultado[] } {
  const filas: FilaDeResultado[] = []
  const mesas = new Map<string, GuardadoDeMesa>()
  const avisos: AvisoDeJuego[] = []
  return {
    nombre,
    avisos,
    mesas,
    personas,
    filas,
    leerPersonas: async () => personas.map((p) => ({ ...p })),
    leer: async () => [...filas],
    apuntar: async (f) => {
      filas.unshift(f)
    },
    leerMesas: async () => [...mesas.values()].map((g) => JSON.parse(JSON.stringify(g)) as GuardadoDeMesa),
    guardarMesas: async (gs) => {
      for (const g of gs) mesas.set(g.clave, JSON.parse(JSON.stringify(g)) as GuardadoDeMesa)
    },
    borrarMesa: async (clave) => {
      mesas.delete(clave)
    },
    avisar: async (a) => {
      avisos.push(a)
    },
    leidos: async () => {},
  }
}

function salon(): Salon {
  const g = globalThis as unknown as { __salonDeJuegos4?: Salon }
  g.__salonDeJuegos4 ??= {
    mesas: {},
    personas: [...FIJOS],
    visto: {},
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
  return g.__salonDeJuegos4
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
  const g = globalThis as unknown as { __salonDeJuegos4?: Salon }
  const a = g.__salonDeJuegos4?.almacen
  for (const m of Object.values(g.__salonDeJuegos4?.mesas ?? {})) {
    if (m.temporizador) clearTimeout(m.temporizador)
    if (m.temporizadorMaquina) clearTimeout(m.temporizadorMaquina)
  }
  delete g.__salonDeJuegos4
  if (a) salon().almacen = a
}

/** Para las pruebas: espera a que se haya guardado todo */
export async function guardadoTerminado() {
  while (salon().guardando || salon().sucias.size) await new Promise((r) => setTimeout(r, 5))
}

function nuevaMesa(clave: string, juego: JuegoId, sitios: Sitio[]): Mesa {
  return {
    clave,
    juego,
    sitios,
    bancaPractica: sitios.map(() => BANCA_INICIAL),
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
    avisado: sitios.map(() => false),
    premio: null,
    reacciones: [],
    creada: null,
    plazas: sitios.length,
    abierta: false,
    anfitrion: null,
    invitados: [],
  }
}

/** Una mesa de siempre (la de Raúl y Mario o la de practicar de alguien): si no existe, se crea vacía. Las montadas, solo si existen */
function mesaDeSiempre(clave: string): Mesa | null {
  const s = salon()
  if (s.mesas[clave]) return s.mesas[clave]
  const d = sitiosDeLaClave(clave)
  if (!d) return null
  s.mesas[clave] = nuevaMesa(clave, d.juego, d.sitios)
  return s.mesas[clave]
}

/** Las personas: las fijas y las dadas de alta, cada una en su número */
function ponerPersonas(dadas: readonly FichaDePersona[]) {
  const s = salon()
  const todas: (FichaDePersona | undefined)[] = [...FIJOS]
  for (const p of dadas) if (Number.isInteger(p.n) && p.n >= FIJOS.length && p.n < 100) todas[p.n] = { ...p, fijo: false }
  s.personas = todas
  const n = todas.length
  while (s.banca.length < n) s.banca.push(BANCA_INICIAL)
  while (s.rescates.length < n) s.rescates.push(null)
  while (s.equipo.length < n) s.equipo.push(null)
}
const fichaDePersona = (p: Persona): FichaDePersona | undefined => salon().personas[p]
const nombreDePersona = (p: Persona) => fichaDePersona(p)?.nombre ?? `Jugador ${p + 1}`

/** Vuelve a leer las personas (tras dar de alta o de baja a alguien) */
export async function recargarPersonas(): Promise<void> {
  await cargar()
  const s = salon()
  ponerPersonas(await s.almacen.leerPersonas())
  for (const m of Object.values(s.mesas)) despertar(m)
}

/** La primera vez: las personas, la clasificación, las mesas a medias, la banca y la colección, del almacén */
async function cargar(): Promise<void> {
  const s = salon()
  if (s.listo) return
  s.cargando ??= (async () => {
    const dadas = await s.almacen.leerPersonas().catch((e) => {
      console.error('[juegos] no se han podido leer las personas', e)
      return [] as FichaDePersona[]
    })
    ponerPersonas(dadas)
    const conocidas = s.personas.filter((x): x is FichaDePersona => Boolean(x))
    const [filas, guardadas] = await Promise.all([
      s.almacen.leer(conocidas).catch((e) => {
        console.error('[juegos] no se ha podido leer la clasificación', e)
        return [] as FilaDeResultado[]
      }),
      s.almacen.leerMesas().catch((e) => {
        console.error('[juegos] no se han podido leer las mesas', e)
        return [] as GuardadoDeMesa[]
      }),
    ])
    s.resultados = filas
    const n = s.personas.length
    for (const g of guardadas) {
      const e = (g.estado ?? {}) as Record<string, unknown>
      if (g.clave === 'sala') {
        const b = e.banca as unknown
        if (Array.isArray(b)) s.banca = Array.from({ length: Math.max(n, b.length) }, (_, i) => (Number.isFinite(b[i]) ? Number(b[i]) : BANCA_INICIAL))
        const r = e.rescates as unknown
        if (Array.isArray(r)) s.rescates = Array.from({ length: Math.max(n, r.length) }, (_, i) => (typeof r[i] === 'string' ? (r[i] as string) : null))
        const q = e.equipo as unknown
        if (Array.isArray(q)) s.equipo = Array.from({ length: Math.max(n, q.length) }, (_, i) => q[i] ?? null)
        continue
      }
      const juego = juegoDeLaClave(g.clave)
      if (!juego) continue
      const guardados = Array.isArray(e.sitios) ? (e.sitios as unknown[]).flatMap(leerSitio) : null
      const deSiempre = sitiosDeLaClave(g.clave, esDificultad(e.dificultad) ? e.dificultad : 'normal')
      // Las montadas pueden estar esperando gente (una sola persona sentada); las demás, con sus dos
      const sitios = guardados && guardados.length >= (esMontada(g.clave) ? 1 : 2) ? guardados : deSiempre?.sitios
      if (!sitios) continue
      const m = nuevaMesa(g.clave, juego, sitios)
      s.mesas[g.clave] = m
      for (const k of GUARDABLES) if (k in e && k !== 'sitios') (m as unknown as Record<string, unknown>)[k] = e[k]
      if (!Array.isArray(m.avisado) || m.avisado.length !== sitios.length) m.avisado = sitios.map(() => false)
      const { max } = asientosDe(juego)
      m.plazas = Math.min(max, Math.max(sitios.length, Number(m.plazas) || sitios.length))
      m.abierta = m.abierta === true
      m.anfitrion = Number.isInteger(m.anfitrion) ? m.anfitrion : null
      m.invitados = Array.isArray(m.invitados) ? m.invitados.filter((x) => Number.isInteger(x)) : []
      const bp = m.bancaPractica as unknown
      if (!Array.isArray(bp) || bp.length !== sitios.length) m.bancaPractica = sitios.map((_, i) => (Array.isArray(bp) ? Number(bp[i]) || BANCA_INICIAL : BANCA_INICIAL))
      // Una partida guardada con una versión anterior del juego, a la de ahora (o fuera si ya no se entiende)
      const alDia = REGLAS[juego].alDia
      if (m.partida && alDia) {
        try {
          m.partida = alDia(m.partida)
        } catch {
          m.partida = null
        }
        if (!m.partida) m.forzado = null
      }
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

function leerSitio(x: unknown): Sitio[] {
  if (!x || typeof x !== 'object') return []
  const o = x as Record<string, unknown>
  if (Number.isInteger(o.persona) && (o.persona as number) >= 0) return [{ persona: o.persona as number }]
  if (esDificultad(o.maquina)) return [{ maquina: o.maquina }]
  return []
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
        return m ? [{ clave: c, version: m.version, estado: { ...Object.fromEntries(GUARDABLES.map((k) => [k, m[k]])), dificultad: dificultadDeLaMesa(m.sitios) } }] : []
      })
      await s.almacen.guardarMesas(filas).catch((e) => console.error('[juegos] no se ha podido guardar la mesa', e))
    }
  } finally {
    s.guardando = false
  }
}

// ─── Lo que se cuenta ───────────────────────────────────────────────────────────────────────────────────────────────

/** Con una sola persona se practica: fichas de práctica, menos experiencia y nada de clasificación */
const practica = (m: Pick<Mesa, 'sitios'>) => sitiosConPersona(m.sitios).length < 2
const entrePersonas = (f: FilaDeResultado) => sitiosConPersona(f.sitios).length >= 2
const personaEn = (sitios: readonly Sitio[], i: Asiento): Persona | null => {
  const s = sitios[i]
  return esPersona(s) ? s.persona : null
}
/** El sitio de una persona en una mesa (null si no está sentada) */
const asientoDe = (m: Pick<Mesa, 'sitios'>, p: Persona): Asiento | null => {
  const i = m.sitios.findIndex((s) => esPersona(s) && s.persona === p)
  return i < 0 ? null : i
}

function marcadorDeLaMesa(filas: readonly FilaDeResultado[], m: Mesa): Marcador {
  const r: Marcador = { ganadas: m.sitios.map(() => 0), jugadas: m.sitios.map(() => 0), empates: 0 }
  for (const f of filas) {
    if (f.mesa !== m.clave || f.sitios.length !== m.sitios.length) continue
    for (let i = 0; i < r.jugadas.length; i++) r.jugadas[i]++
    if (f.ganador === null) r.empates++
    else if (f.ganador < r.ganadas.length) r.ganadas[f.ganador]++
  }
  return r
}

/** Entre personas (sin practicar): las ganadas y jugadas de cada persona, de un juego o de todos */
function marcadorDeLaSala(filas: readonly FilaDeResultado[], n: number, juego?: JuegoId): Marcador {
  const r: Marcador = { ganadas: new Array(n).fill(0), jugadas: new Array(n).fill(0), empates: 0 }
  for (const f of filas) {
    if (!entrePersonas(f) || (juego && f.juego !== juego)) continue
    if (f.ganador === null) r.empates++
    for (const i of sitiosConPersona(f.sitios)) {
      const p = personaEn(f.sitios, i) as Persona
      if (p >= n) continue
      r.jugadas[p]++
      if (f.ganador === i) r.ganadas[p]++
    }
  }
  return r
}

/** Contesta a las pantallas que esperan un cambio de esta mesa */
function despertar(m: Mesa) {
  m.version++
  const e = m.esperando
  m.esperando = []
  for (const f of e) f()
}

const finalDe = (m: Mesa): Final | null => m.forzado ?? (m.partida ? REGLAS[m.juego].final(m.partida) : null)
const presente = (p: Persona, lugar: Lugar) => Date.now() - (salon().visto[p]?.[lugar] ?? 0) < AUSENTE_MS

/** El nombre de cada sitio: las personas, el suyo; la máquina, «La máquina» (y si hay varias, numeradas) */
function nombresDe(m: Pick<Mesa, 'sitios'>): string[] {
  const maquinas = m.sitios.filter(esMaquina).length
  let k = 0
  return m.sitios.map((st) => (esPersona(st) ? nombreDePersona(st.persona) : maquinas > 1 ? `Máquina ${++k}` : NOMBRE_DE_LA_MAQUINA))
}

/** El equipo de cada persona, comprobado con lo que tiene desbloqueado */
function equipos(p: Puntuacion): Equipo[] {
  const s = salon()
  return s.personas.map((_, n) => equipoValido(s.equipo[n], progresoDe(p, n)))
}

const cuantas = () => salon().personas.length

/** La clasificación (niveles, equipo…) sin rehacerla en cada pregunta de cada pantalla: se rehace al apuntar una partida o pasado un minuto */
function clasificacion(): Puntuacion {
  const s = salon()
  const filas = s.resultados ?? []
  const ahora = Date.now()
  const clave = `${filas.length}:${cuantas()}:${filas[0]?.cuando ?? ''}`
  if (s.puntuacion && s.puntuacion.clave === clave && s.puntuacion.hasta > ahora) return s.puntuacion.p
  const p = puntuar(filas, cuantas(), ahora)
  s.puntuacion = { clave, hasta: ahora + 60_000, p }
  return p
}

function apuntar(m: Mesa, f: Final) {
  const s = salon()
  const fila: FilaDeResultado = {
    juego: m.juego,
    sitios: m.sitios.map((x) => ({ ...x })),
    ganador: f.ganador,
    motivo: f.motivo,
    detalle: f.detalle ?? {},
    cuando: new Date().toISOString(),
    mesa: m.clave,
  }
  const filas = s.resultados ?? []
  const antes = puntuar(filas, cuantas())
  filas.unshift(fila)
  s.resultados = filas
  const despues = puntuar(filas, cuantas())
  const nuevos = logrosNuevos(antes, despues)
  m.premio = {
    xp: despues.porPartida[0] ?? m.sitios.map(() => 0),
    logros: m.sitios.map((_, i) => {
      const p = personaEn(m.sitios, i)
      return p === null ? [] : (nuevos[p] ?? [])
    }),
    nivel: m.sitios.map((_, i): [number, number] => {
      const p = personaEn(m.sitios, i)
      return p === null ? [1, 1] : [antes.nivel[p]?.n ?? 1, despues.nivel[p]?.n ?? 1]
    }),
    desbloqueos: m.sitios.map((_, i) => {
      const p = personaEn(m.sitios, i)
      return p === null ? [] : desbloqueosNuevos(progresoDe(antes, p), progresoDe(despues, p)).map((o) => `${o.categoria}:${o.id}`)
    }),
  }
  s.almacen.apuntar(fila, s.personas.filter((x): x is FichaDePersona => Boolean(x))).catch((e) => console.error('[juegos] no se ha podido guardar el resultado', e))
  // La máquina se despide: chulería si gana ella, «Bien jugado» si le gana una persona
  const maquinas = m.sitios.flatMap((x, i) => (esMaquina(x) ? [i] : []))
  if (maquinas.length) {
    const gana = f.ganador
    const quien = gana !== null && maquinas.includes(gana) ? gana : maquinas[0]
    const id = gana === null ? 'aplausos' : maquinas.includes(gana) ? 'chulo' : 'gg'
    setTimeout(() => reaccionar(m, quien, id), 1400)
  }
}

function reaccionar(m: Mesa, j: Asiento, id: string) {
  const ahora = Date.now()
  m.reacciones = [...m.reacciones.filter((x) => ahora - x.t < REACCION_MS).slice(-9), { n: ++salon().nReaccion, j, id, t: ahora }]
  despertar(m)
}

// ─── Los avisos ─────────────────────────────────────────────────────────────────────────────────────────────────────

function mandarAviso(a: Omit<AvisoDeJuego, 'paraId'>): boolean {
  const ficha = fichaDePersona(a.para)
  // Solo los del equipo tienen campana (las que solo juegan ven en la sala lo que les toca)
  if (!ficha?.fijo) return false
  salon()
    .almacen.avisar({ ...a, paraId: ficha.id })
    .catch((e) => console.error('[juegos] no se ha podido avisar', e))
  return true
}

/** Los avisos a la campana de quien no está en la mesa: le toca, le ofrecen tablas o la partida ha acabado (no practicando) */
function avisos(m: Mesa, actor: Asiento | null, acabaDe: Final | null, nueva: boolean) {
  if (practica(m)) return
  const juego = m.juego
  const ficha = fichaDe(juego)
  const id = (m.partida as { id?: string } | null)?.id ?? 'x'
  const nombres = nombresDe(m)
  const base = { juego, mesa: m.clave }
  if (acabaDe) {
    for (let i = 0; i < m.sitios.length; i++) {
      const p = personaEn(m.sitios, i)
      if (p === null || i === actor || presente(p, m.clave)) continue
      const g = acabaDe.ganador
      const titulo = g === null ? `Tablas ${ficha.en}` : g === i ? `Has ganado ${ficha.a}` : m.sitios.length === 2 ? `${nombres[g]} te ha ganado ${ficha.a}` : `${nombres[g]} ha ganado ${ficha.a}`
      if (mandarAviso({ ...base, para: p, titulo, mensaje: acabaDe.motivo, clave: `juego:${m.clave}:${id}:fin:${p}` })) m.avisado[i] = true
    }
    return
  }
  if (actor !== null && m.tablas === actor && m.sitios.length === 2) {
    const o = 1 - actor
    const p = personaEn(m.sitios, o)
    if (p !== null && !presente(p, m.clave)) {
      if (mandarAviso({ ...base, para: p, titulo: `${nombres[actor]} te ofrece tablas ${ficha.en}`, mensaje: 'Entra a aceptarlas o a seguir jugando.', clave: `juego:${m.clave}:${id}:tablas:${m.version}` }))
        m.avisado[o] = true
    }
    return
  }
  const t = m.turnoDe
  if (t === null || t === actor || m.avisado[t]) return
  const p = personaEn(m.sitios, t)
  if (p === null || presente(p, m.clave)) return
  const quien = actor !== null ? nombres[actor] : null
  const frase = m.partida ? REGLAS[juego].ultimaJugada?.(m.partida) : null
  const mensaje = nueva ? `${quien ?? 'Alguien'} ha empezado una partida. Juega cuando puedas: se queda guardada.` : quien && frase ? `${quien} ${frase}.` : quien ? `${quien} ya ha jugado.` : 'Es tu turno.'
  if (mandarAviso({ ...base, para: p, titulo: `Te toca ${ficha.en}`, mensaje, clave: `juego:${m.clave}:${id}:${m.version}:${p}` })) m.avisado[t] = true
}

// ─── El paso solo y la máquina ──────────────────────────────────────────────────────────────────────────────────────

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

type Decision = NonNullable<ReturnType<typeof decidir>>

/** Tras cada cambio, si alguna máquina de la mesa tiene algo que hacer, lo hace la primera pasado su rato de «pensar». Cualquier cambio lo cancela */
function programarMaquina(m: Mesa) {
  if (m.temporizadorMaquina) clearTimeout(m.temporizadorMaquina)
  m.temporizadorMaquina = null
  if (!m.partida || finalDe(m)) return
  let elegida: { yo: Asiento; decision: Decision } | null = null
  for (let yo = 0; yo < m.sitios.length; yo++) {
    const st = m.sitios[yo]
    if (!esMaquina(st)) continue
    try {
      const decision = decidir(m.juego, m.partida, yo, st.maquina)
      if (decision && (!elegida || decision.enMs < elegida.decision.enMs)) elegida = { yo, decision }
    } catch (e) {
      console.error('[juegos] la máquina no ha sabido qué hacer', m.juego, e)
    }
  }
  if (!elegida) return
  const { yo, decision } = elegida
  m.temporizadorMaquina = setTimeout(() => {
    m.temporizadorMaquina = null
    if (!m.partida || finalDe(m)) return
    const intentar = (cuerpo: Record<string, unknown> | null) => (cuerpo ? jugar(m, yo, cuerpo) : null)
    let r: Respuesta | null = null
    try {
      r = intentar(decision.jugada())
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
  }, decision.enMs * ESCALA_DE_TIEMPO)
}

/** Tras cualquier cambio: apuntar el final si lo hay, quién tiene el turno y desde cuándo, el paso solo, la máquina, los avisos, guardar y contestar */
function tras(m: Mesa, actor: Asiento | null, op: { nueva?: boolean; banca?: boolean } = {}) {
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

// ─── Quién está dónde ───────────────────────────────────────────────────────────────────────────────────────────────

function pasarLista(p: Persona, m: Mesa | null) {
  const s = salon()
  const lugar: Lugar = m === null ? 'sala' : m.clave
  s.visto[p] ??= {}
  const antes = s.visto[p][lugar] ?? 0
  s.visto[p][lugar] = Date.now()
  if (!m || practica(m)) return
  // Si llevaba un rato fuera, los demás se enteran de que ha llegado
  if (Date.now() - antes > AUSENTE_MS) despertar(m)
  const yo = asientoDe(m, p)
  if (yo !== null && m.avisado[yo]) {
    m.avisado[yo] = false
    const ficha = fichaDePersona(p)
    if (ficha?.fijo) s.almacen.leidos(ficha.id, m.juego, m.clave).catch((e) => console.error('[juegos] no se han podido dar por leídos los avisos', e))
    guardar(m.clave)
  }
}

function dondeEsta(p: Persona): Lugar | null {
  const v = salon().visto[p] ?? {}
  let en: Lugar | null = null
  let ultimo = 0
  for (const [lugar, t] of Object.entries(v)) {
    if (Date.now() - t < AUSENTE_MS && t > ultimo) {
      ultimo = t
      en = lugar
    }
  }
  return en
}

const NIVEL_DE_LA_MAQUINA: Record<Dificultad, number> = { facil: 5, normal: 15, dificil: 30 }

function estado(m: Mesa, yo: Asiento): EstadoDeMesa {
  const s = salon()
  const r = REGLAS[m.juego]
  const final = finalDe(m)
  const ahora = Date.now()
  const filas = s.resultados ?? []
  const p = clasificacion()
  const eq = equipos(p)
  const nombres = nombresDe(m)
  const sitios: SitioVisto[] = m.sitios.map((st, i) => {
    if (esMaquina(st)) return { nombre: nombres[i], persona: null, maquina: st.maquina, aqui: true, en: null }
    return { nombre: nombres[i], persona: st.persona, maquina: null, aqui: ahora - (s.visto[st.persona]?.[m.clave] ?? 0) < AUSENTE_MS, en: dondeEsta(st.persona) }
  })
  const otros = sitios.filter((_, i) => i !== yo)
  const falta = otros.find((x) => !x.aqui)
  const enPractica = practica(m)
  const dificultad = dificultadDeLaMesa(m.sitios)
  return {
    juego: m.juego,
    clave: m.clave,
    version: m.version,
    yo,
    nombres,
    sitios,
    rival: m.sitios.length === 2 ? { aqui: otros[0].aqui, en: otros[0].en } : { aqui: !falta, en: falta?.en ?? null },
    maquina: enPractica && dificultad ? { dificultad } : null,
    marcador: marcadorDeLaMesa(filas, m),
    partida: m.partida ? r.vista(m.partida, yo) : null,
    final,
    tablas: m.tablas,
    admiteTablas: Boolean(r.tablas) && !enPractica && m.sitios.length === 2,
    turno: m.partida && !final ? r.turno(m.partida) : null,
    turnoDesde: iso(m.turnoDesde),
    banca: bancaDe(m),
    reacciones: m.reacciones.filter((x) => ahora - x.t < REACCION_MS),
    premio: final ? m.premio : null,
    aspecto: m.sitios.map((st) => (esMaquina(st) ? equipoDeLaMaquina(st.maquina) : (eq[st.persona] ?? equipoValido(null, { nivel: 1, logros: new Set() })))),
    niveles: m.sitios.map((st) => (esMaquina(st) ? NIVEL_DE_LA_MAQUINA[st.maquina] : (p.nivel[st.persona]?.n ?? 1))),
    sala: esMontada(m.clave)
      ? {
          plazas: m.plazas,
          ...asientosDe(m.juego),
          abierta: m.abierta,
          anfitrion: m.anfitrion,
          invitados: m.invitados,
          cambiable: sitiosCambiables(m),
          gente: s.personas.flatMap((x, n) => (x?.activo ? [{ n, nombre: x.nombre, en: dondeEsta(n) }] : [])),
        }
      : null,
  }
}

/** Se pueden cambiar los sitios: sin partida o con una acabada (o una que aún no ha empezado de verdad) */
const sitiosCambiables = (m: Mesa) => !m.partida || Boolean(finalDe(m)) || Boolean(REGLAS[m.juego].descartable?.(m.partida))
/** Quien no está sentado puede ver (y unirse a) una sala abierta o a la que le han invitado */
const puedeVer = (m: Mesa, p: Persona) => esMontada(m.clave) && (m.abierta || m.invitados.includes(p))

/** Cambia los sitios de una mesa montada (sin partida en curso): la partida acabada se quita (era de otros sitios) y lo de cada sitio se rehace */
function cambiarSitios(m: Mesa, sitios: Sitio[]) {
  const antes = m.sitios
  m.sitios = sitios
  m.plazas = Math.min(asientosDe(m.juego).max, Math.max(m.plazas, sitios.length))
  m.avisado = sitios.map((x) => {
    const k = antes.findIndex((y) => esPersona(y) && esPersona(x) && y.persona === x.persona)
    return k >= 0 ? Boolean(m.avisado[k]) : false
  })
  m.bancaPractica = sitios.map(() => BANCA_INICIAL)
  m.partida = null
  m.forzado = null
  m.tablas = null
  m.apuntada = false
  m.premio = null
  m.turnoDe = null
  m.turnoDesde = null
  if (m.temporizador) clearTimeout(m.temporizador)
  if (m.temporizadorMaquina) clearTimeout(m.temporizadorMaquina)
  m.temporizador = null
  m.temporizadorMaquina = null
}

/** Lo que ve de una sala quien no está sentado (para unirse) */
function paraUnirse(m: Mesa, p: Persona): Unirse {
  const enCurso = !sitiosCambiables(m)
  return {
    clave: m.clave,
    juego: m.juego,
    nombres: nombresDe(m),
    plazas: m.plazas,
    libres: Math.max(0, m.plazas - m.sitios.length),
    enCurso,
    invitado: m.invitados.includes(p),
    anfitrion: m.anfitrion === null ? null : nombreDePersona(m.anfitrion),
  }
}

// ─── La banca de cada sitio ─────────────────────────────────────────────────────────────────────────────────────────

/** Las fichas de cada sitio: las personas, las de su banca (practicando, las de práctica); la máquina, las suyas de mentira */
function bancaDe(m: Mesa): number[] {
  const s = salon()
  const enPractica = practica(m)
  return m.sitios.map((st, i) => (!enPractica && esPersona(st) ? (s.banca[st.persona] ?? BANCA_INICIAL) : (m.bancaPractica[i] ?? 0)))
}
function moverBanca(m: Mesa, delta: readonly number[]): boolean {
  const s = salon()
  const b = bancaDe(m)
  if (delta.some((d, i) => (b[i] ?? 0) + (d || 0) < 0)) return false
  const enPractica = practica(m)
  m.sitios.forEach((st, i) => {
    const d = delta[i] || 0
    if (!d) return
    if (!enPractica && esPersona(st)) s.banca[st.persona] = (s.banca[st.persona] ?? BANCA_INICIAL) + d
    else m.bancaPractica[i] = (m.bancaPractica[i] ?? 0) + d
  })
  return true
}

// ─── Lo que llega de la API ─────────────────────────────────────────────────────────────────────────────────────────

export interface Opciones {
  /** La mesa de quien pregunta contra la máquina */
  maquina?: boolean
  /** La clave de una mesa (la de siempre, la de practicar o una montada) */
  mesa?: string | null
}

type Encontrada = { ok: true; m: Mesa; yo: Asiento } | { ok: false; error: string; codigo: number; unirse?: Unirse }

/** La mesa a la que se refiere quien llama, y su sitio en ella */
function encontrar(juego: JuegoId, p: Persona, op: Opciones): Encontrada {
  const s = salon()
  if (!fichaDePersona(p)?.activo) return { ok: false, error: 'Tu usuario de juegos está desactivado.', codigo: 403 }
  const clave = op.mesa ? op.mesa : op.maquina ? claveDePractica(juego, p) : juego
  if (juegoDeLaClave(clave) !== juego) return { ok: false, error: 'Esa mesa no es de este juego.', codigo: 404 }
  if (esDePractica(clave) && clave !== claveDePractica(juego, p)) return { ok: false, error: 'Esa mesa no es tuya.', codigo: 403 }
  const m = esMontada(clave) ? s.mesas[clave] : mesaDeSiempre(clave)
  if (!m) return { ok: false, error: 'Esa mesa ya no existe.', codigo: 404 }
  const yo = asientoDe(m, p)
  if (yo === null) {
    if (puedeVer(m, p)) return { ok: false, error: 'No estás sentado en esta mesa: únete si hay sitio.', codigo: 403, unirse: paraUnirse(m, p) }
    return { ok: false, error: clave === juego ? 'Esta mesa es la de Raúl y Mario: monta una nueva desde la sala.' : 'No estás sentado en esta mesa.', codigo: 403 }
  }
  return { ok: true, m, yo }
}

export type Respuesta = { ok: true; estado: EstadoDeMesa } | { ok: false; error: string; codigo?: number; unirse?: Unirse }

/** El estado de la mesa para la persona `p`. Si ya tiene la versión `version`, espera a que cambie algo (como mucho `esperaMs`) */
export async function esperarCambio(juego: JuegoId, p: Persona, version: number, esperaMs = 20_000, op: Opciones = {}): Promise<Respuesta> {
  await cargar()
  const f = encontrar(juego, p, op)
  if (!f.ok) return f
  const { m, yo } = f
  pasarLista(p, m)
  if (version === m.version) {
    await new Promise<void>((resolver) => {
      const listo = () => {
        clearTimeout(t)
        resolver()
      }
      const t = setTimeout(() => {
        m.esperando = m.esperando.filter((x) => x !== listo)
        resolver()
      }, esperaMs)
      m.esperando.push(listo)
    })
    const s = salon()
    s.visto[p] ??= {}
    s.visto[p][m.clave] = Date.now()
  }
  // Por si se ha quitado mientras esperaba
  if (esMontada(m.clave) && !salon().mesas[m.clave]) return { ok: false, error: 'Esa mesa ya no existe.', codigo: 404 }
  return { ok: true, estado: estado(m, yo) }
}

export async function actuar(juego: JuegoId, p: Persona, cuerpo: Record<string, unknown>, op: Opciones = {}): Promise<Respuesta> {
  await cargar()
  const f = encontrar(juego, p, op)
  if (!f.ok) return f
  pasarLista(p, f.m)
  return jugar(f.m, f.yo, cuerpo)
}

/** Una jugada de quien sea (una persona desde la API o la máquina) en una mesa */
function jugar(m: Mesa, yo: Asiento, cuerpo: Record<string, unknown>): Respuesta {
  const r = REGLAS[m.juego]
  const enPractica = practica(m)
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

  /** Aplica una partida nueva que devuelven las reglas, con lo que mueva de la banca */
  const aplicar = (nueva: object): Respuesta => {
    const delta = r.banca?.(m.partida as object, nueva)
    const mueve = Boolean(delta && delta.some((d) => d))
    if (delta && mueve && !moverBanca(m, delta)) return { ok: false, error: 'No hay fichas suficientes en la banca.' }
    m.partida = nueva
    m.tablas = null
    // Ya han acabado todas las personas y solo quedan máquinas por los últimos puestos: se acaba ya (por las cartas de cada una)
    const vivos = r.vivos?.(nueva)
    if (r.acabarYa && r.puestos?.(nueva).length && vivos?.length && vivos.every((a) => esMaquina(m.sitios[a]))) m.partida = r.acabarYa(nueva)
    tras(m, yo, { banca: mueve && !enPractica })
    return listo()
  }

  const final = finalDe(m)
  const n = m.sitios.length
  if (cuerpo.accion === 'sala') return cambiarLaSala(m, yo, cuerpo)
  if (cuerpo.accion === 'nueva') {
    if (m.partida && !final && !r.descartable?.(m.partida)) return { ok: false, error: 'Hay una partida a medias: acabadla o ríndete.' }
    const minimo = asientosDe(m.juego).min
    if (n < minimo) return { ok: false, error: `Faltan ${minimo - n} para empezar: espera a que se una alguien, invita o pon una máquina.` }
    // La mesa de practicar de cada uno: se elige la dificultad de la máquina
    if (esDePractica(m.clave) && esDificultad(cuerpo.dificultad)) {
      const d = cuerpo.dificultad
      m.sitios = m.sitios.map((st) => (esMaquina(st) ? { maquina: d } : st))
    }
    // Las fichas de práctica: cada sesión empieza con la banca llena, con el montón que se elija (la de la máquina no se acaba)
    const monton = MONTONES_PRACTICA.includes(Number(cuerpo.monton)) ? Number(cuerpo.monton) : MONTONES_PRACTICA.includes(m.montonPractica) ? m.montonPractica : BANCA_INICIAL
    m.montonPractica = monton
    const suya = Math.max(1_000_000, monton * 4)
    m.bancaPractica = m.sitios.map((st) => (esMaquina(st) ? suya : monton))
    // Empieza el siguiente al que empezó la anterior; la primera vez, practicando, tú; si no, según las que se llevan jugadas en esta mesa
    const empieza: Asiento = m.partida
      ? (r.empezo(m.partida) + 1) % n
      : enPractica
        ? (sitiosConPersona(m.sitios)[0] ?? 0)
        : (salon().resultados ?? []).filter((f) => f.mesa === m.clave).length % n
    m.partida = r.nueva(empieza, Math.random, { ...cuerpo, asientos: n })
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
    const vivos = r.vivos?.(m.partida)
    if (vivos && !vivos.includes(yo)) return { ok: false, error: 'Ya lo has dejado: esta partida la siguen los demás.' }
    const quedan = vivos ? vivos.filter((a) => a !== yo) : m.sitios.map((_, i) => i).filter((a) => a !== yo)
    // Con más de dos en juego, el que lo deja se queda fuera y los demás siguen. Si ya ha acabado alguien (puestos), lo resuelve el juego aunque solo quede otro
    if (r.rendirse && (!vivos || quedan.length >= 2 || (r.puestos?.(m.partida).length ?? 0) > 0)) {
      const h = r.rendirse(m.partida, yo)
      return h.ok ? aplicar(h.partida) : h
    }
    const nombre = nombresDe(m)[yo]
    const rendidos = m.sitios.map((_, i) => i).filter((a) => !quedan.includes(a))
    m.forzado =
      quedan.length === 1
        ? { ganador: quedan[0], motivo: `${nombre} se rinde`, detalle: { rendicion: true, rendidos } }
        : { ganador: null, motivo: `${nombre} lo deja`, detalle: { rendidos } }
    m.tablas = null
    tras(m, yo)
    return listo()
  }
  if (cuerpo.accion === 'tablas') {
    if (!r.tablas || enPractica || n !== 2) return { ok: false, error: enPractica ? 'La máquina no acepta tablas: a ganar o a rendirse.' : 'En este juego no hay tablas.' }
    if (m.tablas === 1 - yo) m.forzado = { ganador: null, motivo: 'Tablas de mutuo acuerdo' }
    else m.tablas = yo
    tras(m, yo)
    return listo()
  }
  if (cuerpo.accion === 'rechazarTablas') {
    if (m.tablas !== null && m.tablas !== yo) m.tablas = null
    tras(m, yo)
    return listo()
  }
  const h = r.actuar(m.partida, yo, cuerpo, { azar: Math.random, banca: bancaDe(m), ahora: Date.now() })
  return h.ok ? aplicar(h.partida) : h
}

const LIMITE_DE_INVITADOS = 40

/** Lo de la sala desde dentro (cualquiera sentado): invitar, levantarse, poner o quitar máquinas, las plazas y si es abierta */
function cambiarLaSala(m: Mesa, yo: Asiento, cuerpo: Record<string, unknown>): Respuesta {
  if (!esMontada(m.clave)) return { ok: false, error: 'Esta mesa no es una sala.' }
  const p = personaEn(m.sitios, yo)
  const { min, max } = asientosDe(m.juego)
  const listo = (): Respuesta => {
    tras(m, null)
    return { ok: true, estado: estado(m, asientoDe(m, p ?? -1) ?? yo) }
  }
  const que = cuerpo.que
  if (que === 'invitar') {
    const lista = Array.isArray(cuerpo.personas) ? cuerpo.personas : [cuerpo.persona]
    const nuevas = lista.filter((x): x is number => Number.isInteger(x) && Boolean(fichaDePersona(x as number)?.activo) && asientoDe(m, x as number) === null)
    if (!nuevas.length) return { ok: false, error: 'Elige a quién invitar.' }
    const nombres = nombresDe(m)
    for (const x of nuevas) {
      if (!m.invitados.includes(x)) m.invitados = [...m.invitados, x].slice(-LIMITE_DE_INVITADOS)
      mandarAviso({
        juego: m.juego,
        mesa: m.clave,
        para: x,
        titulo: `${nombres[yo]} te invita a una mesa ${fichaDe(m.juego).en}`,
        mensaje: `${m.sitios.length} de ${m.plazas} sentados. Entra y únete.`,
        clave: `juego:${m.clave}:invita:${x}:${Date.now()}`,
      })
    }
    // Sin sitio para los invitados, se abre una plaza más (si el juego lo admite)
    if (m.sitios.length + nuevas.length > m.plazas) m.plazas = Math.min(max, m.sitios.length + nuevas.length)
    return listo()
  }
  if (que === 'abierta') {
    m.abierta = cuerpo.si === true
    return listo()
  }
  // Lo demás cambia los sitios: solo sin partida en curso
  if (!sitiosCambiables(m)) return { ok: false, error: 'Hay una partida en curso: espera a que acabe.' }
  if (que === 'plazas') {
    const n = Math.round(Number(cuerpo.n))
    if (!Number.isFinite(n) || n < Math.max(min, m.sitios.length) || n > max) return { ok: false, error: `Entre ${Math.max(min, m.sitios.length)} y ${max}.` }
    m.plazas = n
    return listo()
  }
  if (que === 'maquina') {
    if (cuerpo.quitar !== undefined) {
      const i = Number(cuerpo.quitar)
      if (!esMaquina(m.sitios[i])) return { ok: false, error: 'Ahí no hay una máquina.' }
      cambiarSitios(m, m.sitios.filter((_, k) => k !== i))
      return listo()
    }
    if (m.sitios.length >= max) return { ok: false, error: `${fichaDe(m.juego).nombre} es como mucho de ${max}.` }
    const d = esDificultad(cuerpo.dificultad) ? cuerpo.dificultad : 'normal'
    cambiarSitios(m, [...m.sitios, { maquina: d }])
    return listo()
  }
  if (que === 'levantarse') {
    if (p === null) return { ok: false, error: 'Ese sitio no es de una persona.' }
    const quedan = m.sitios.filter((_, k) => k !== yo)
    // Si no queda nadie (solo máquinas), la mesa se quita
    if (!quedan.some(esPersona)) {
      borrarMesa(m)
      return { ok: false, error: 'Te has levantado y la mesa se ha quitado (no quedaba nadie).', codigo: 410 }
    }
    cambiarSitios(m, quedan)
    if (m.anfitrion === p) m.anfitrion = personaEn(quedan, quedan.findIndex(esPersona))
    tras(m, null)
    return { ok: false, error: 'Te has levantado.', codigo: 403, unirse: paraUnirse(m, p) }
  }
  if (que === 'espera') {
    // Tras una partida, volver a la espera (para cambiar sitios antes de la siguiente)
    if (m.partida && finalDe(m)) cambiarSitios(m, m.sitios)
    return listo()
  }
  return { ok: false, error: 'No se entiende qué cambiar de la sala.' }
}

function borrarMesa(m: Mesa) {
  const s = salon()
  if (m.temporizador) clearTimeout(m.temporizador)
  if (m.temporizadorMaquina) clearTimeout(m.temporizadorMaquina)
  delete s.mesas[m.clave]
  s.sucias.delete(m.clave)
  despertar(m)
  s.almacen.borrarMesa(m.clave).catch((e) => console.error('[juegos] no se ha podido quitar la mesa', e))
}

/** Unirse a una sala (abierta o invitado) con sitio y sin partida en curso */
export async function unirseAMesa(p: Persona, clave: unknown): Promise<{ ok: true; clave: string } | { ok: false; error: string }> {
  await cargar()
  const s = salon()
  if (!fichaDePersona(p)?.activo) return { ok: false, error: 'Tu usuario de juegos está desactivado.' }
  if (typeof clave !== 'string' || !esMontada(clave)) return { ok: false, error: 'Esa sala no existe.' }
  const m = s.mesas[clave]
  if (!m) return { ok: false, error: 'Esa sala ya no existe.' }
  if (asientoDe(m, p) !== null) return { ok: true, clave }
  if (!puedeVer(m, p)) return { ok: false, error: 'Esa sala es solo para invitados.' }
  if (!sitiosCambiables(m)) return { ok: false, error: 'Están en mitad de una partida: espera a que acabe.' }
  const { max } = asientosDe(m.juego)
  if (m.sitios.length >= Math.min(max, m.plazas)) {
    // Si hay una máquina ocupando sitio, se le quita a ella (las personas primero)
    const maq = m.sitios.findIndex(esMaquina)
    if (maq < 0) return { ok: false, error: 'La sala está llena.' }
    cambiarSitios(m, m.sitios.filter((_, k) => k !== maq))
  }
  const mias = Object.values(s.mesas).filter((x) => esMontada(x.clave) && asientoDe(x, p) !== null).length
  if (mias >= MAXIMO_DE_MESAS) return { ok: false, error: `Tienes ${mias} mesas abiertas: quita alguna antes de unirte a otra.` }
  cambiarSitios(m, [...m.sitios, { persona: p }])
  m.invitados = m.invitados.filter((x) => x !== p)
  pasarLista(p, m)
  tras(m, null)
  return { ok: true, clave }
}

// ─── Montar y quitar mesas ──────────────────────────────────────────────────────────────────────────────────────────

/** Una mesa nueva: quién se sienta en cada sitio (personas activas, sin repetir, y quien la monta entre ellas) y máquinas */
export async function crearMesa(
  p: Persona,
  juego: unknown,
  sitiosPedidos: unknown,
  op: { plazas?: unknown; abierta?: unknown; invitar?: unknown } = {},
): Promise<{ ok: true; clave: string; sala: EstadoDeLaSala } | { ok: false; error: string }> {
  await cargar()
  const s = salon()
  if (!esJuego(juego)) return { ok: false, error: 'Ese juego no existe.' }
  if (!Array.isArray(sitiosPedidos)) return { ok: false, error: 'Elige quién se sienta.' }
  const sitios = sitiosPedidos.flatMap(leerSitio)
  const { min, max } = asientosDe(juego)
  if (sitios.length !== sitiosPedidos.length) return { ok: false, error: 'Hay un sitio que no se entiende.' }
  // Las plazas: los que se sientan ya y las libres para que se una más gente (como poco el mínimo del juego)
  const plazas = Math.round(Number(op.plazas ?? sitios.length)) || sitios.length
  if (sitios.length < 1 || sitios.length > max || plazas < Math.max(min, sitios.length) || plazas > max)
    return { ok: false, error: min === max ? `${fichaDe(juego).nombre} es de ${min}.` : `${fichaDe(juego).nombre} es de ${min} a ${max}.` }
  const personas = sitios.flatMap((x) => (esPersona(x) ? [x.persona] : []))
  if (new Set(personas).size !== personas.length) return { ok: false, error: 'Hay alguien sentado dos veces.' }
  if (!personas.includes(p)) return { ok: false, error: 'Tienes que sentarte tú también.' }
  for (const x of personas) if (!fichaDePersona(x)?.activo) return { ok: false, error: 'Hay alguien que no está en la sala (o está desactivado).' }
  const mias = Object.values(s.mesas).filter((m) => esMontada(m.clave) && asientoDe(m, p) !== null).length
  if (mias >= MAXIMO_DE_MESAS) return { ok: false, error: `Tienes ${mias} mesas abiertas: quita alguna antes de montar otra.` }
  const clave = `mesa:${juego}:${idAlAzar()}`
  const m = nuevaMesa(clave, juego, sitios)
  m.creada = Date.now()
  m.plazas = plazas
  m.abierta = op.abierta === true
  m.anfitrion = p
  s.mesas[clave] = m
  guardar(clave)
  // A los demás les llega que les han sentado (si tienen campana)
  const nombres = nombresDe(m)
  const yo = asientoDe(m, p) as Asiento
  sitios.forEach((x, i) => {
    if (!esPersona(x) || x.persona === p) return
    const otros = nombres.filter((_, k) => k !== i && k !== yo)
    mandarAviso({
      juego,
      mesa: clave,
      para: x.persona,
      titulo: `${nombres[yo]} te ha sentado a una mesa ${fichaDe(juego).en}`,
      mensaje: otros.length ? `Con ${otros.join(', ')}. Entra cuando quieras.` : 'Entra cuando quieras.',
      clave: `juego:${clave}:invita:${x.persona}`,
    })
  })
  // Los invitados a las plazas libres (no se sientan hasta que se unen)
  const invitar = Array.isArray(op.invitar) ? op.invitar.filter((x): x is number => Number.isInteger(x) && x !== p && !personas.includes(x as number) && Boolean(fichaDePersona(x as number)?.activo)) : []
  if (invitar.length) cambiarLaSala(m, yo, { accion: 'sala', que: 'invitar', personas: invitar })
  return { ok: true, clave, sala: await estadoDeLaSala(p) }
}

/** Quitar una mesa montada (la de siempre y la de practicar no se quitan). Con una partida en curso, no */
export async function quitarMesa(p: Persona, clave: unknown): Promise<{ ok: true; sala: EstadoDeLaSala } | { ok: false; error: string }> {
  await cargar()
  const s = salon()
  if (typeof clave !== 'string' || !esMontada(clave)) return { ok: false, error: 'Esa mesa no se puede quitar.' }
  const m = s.mesas[clave]
  if (!m) return { ok: true, sala: await estadoDeLaSala(p) }
  if (asientoDe(m, p) === null) return { ok: false, error: 'No estás sentado en esa mesa.' }
  if (m.partida && !finalDe(m) && !REGLAS[m.juego].descartable?.(m.partida)) return { ok: false, error: 'Hay una partida a medias: acabadla antes de quitar la mesa.' }
  borrarMesa(m)
  return { ok: true, sala: await estadoDeLaSala(p) }
}

// ─── La sala ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Las fichas que tiene cada persona delante en mesas de póker de verdad (no de practicar) */
function enMesasDePoker(): number[] {
  const s = salon()
  const r = s.personas.map(() => 0)
  for (const m of Object.values(s.mesas)) {
    if (m.juego !== 'poker' || practica(m) || !m.partida || finalDe(m)) continue
    const q = m.partida as { fichas?: number[]; apuestas?: number[] }
    m.sitios.forEach((st, i) => {
      if (esPersona(st) && st.persona < r.length) r[st.persona] += (q.fichas?.[i] ?? 0) + (q.apuestas?.[i] ?? 0)
    })
  }
  return r
}

function rescateDe(p: Persona): EstadoDeLaSala['rescate'] {
  const s = salon()
  const tiene = (s.banca[p] ?? BANCA_INICIAL) + (enMesasDePoker()[p] ?? 0)
  if (tiene >= UMBRAL_DE_RESCATE) return { puede: false, cantidad: RESCATE, porque: `Con menos de ${miles(UMBRAL_DE_RESCATE)} fichas, una vez al día` }
  if (s.rescates[p] === hoy()) return { puede: false, cantidad: RESCATE, porque: 'Ya lo has pedido hoy: mañana otra vez' }
  return { puede: true, cantidad: RESCATE, porque: '' }
}

function resumen(m: Mesa, p: Persona): ResumenDeMesa {
  const s = salon()
  const yo = asientoDe(m, p) as Asiento
  const enCurso = Boolean(m.partida && !finalDe(m))
  const descartable = Boolean(m.partida && REGLAS[m.juego].descartable?.(m.partida))
  const ahora = Date.now()
  return {
    clave: m.clave,
    juego: m.juego,
    yo,
    nombres: nombresDe(m),
    personas: m.sitios.map((x) => (esPersona(x) ? x.persona : null)),
    maquinas: m.sitios.map((x) => (esMaquina(x) ? x.maquina : null)),
    enCurso: enCurso && !descartable,
    turno: enCurso && m.partida ? REGLAS[m.juego].turno(m.partida) : null,
    turnoDesde: iso(m.turnoDesde),
    ultimaJugada: iso(m.ultimaJugada),
    aqui: m.sitios.flatMap((x, i) => (i !== yo && esPersona(x) && ahora - (s.visto[x.persona]?.[m.clave] ?? 0) < AUSENTE_MS ? [i] : [])),
    quitable: esMontada(m.clave) && (!enCurso || descartable),
    creada: iso(m.creada),
    plazas: m.plazas,
    libres: Math.max(0, m.plazas - m.sitios.length),
    abierta: m.abierta,
  }
}

/** La sala: la clasificación, la experiencia y los logros, la colección, la banca, las últimas partidas y mis mesas */
export async function estadoDeLaSala(p: Persona): Promise<EstadoDeLaSala> {
  await cargar()
  const s = salon()
  const filas = s.resultados ?? []
  pasarLista(p, null)
  const n = s.personas.length
  const q = clasificacion()
  const humanas = filas.filter(entrePersonas)
  const porJuego = Object.fromEntries(JUEGOS.map((j) => [j.id, marcadorDeLaSala(filas, n, j.id)])) as Record<JuegoId, Marcador>
  let racha: EstadoDeLaSala['racha'] = null
  const ganadorDe = (f: FilaDeResultado) => (f.ganador === null ? null : personaEn(f.sitios, f.ganador))
  const quien = humanas[0] ? ganadorDe(humanas[0]) : null
  if (quien !== null) {
    let k = 0
    while (k < humanas.length && ganadorDe(humanas[k]) === quien) k++
    racha = { de: quien, seguidas: k }
  }
  // Las mesas: las montadas en que estoy (la última que se ha movido primero) y, para Raúl y Mario, la de siempre de cada juego
  const deSiempre = p === 0 || p === 1 ? JUEGOS.map((j) => mesaDeSiempre(j.id) as Mesa) : []
  const montadas = Object.values(s.mesas).filter((m) => esMontada(m.clave) && asientoDe(m, p) !== null)
  montadas.sort((a, b) => (b.ultimaJugada ?? b.creada ?? 0) - (a.ultimaJugada ?? a.creada ?? 0))
  const mesas = [...montadas, ...deSiempre].map((m) => resumen(m, p))
  // Las salas a las que me puedo unir: invitado primero, luego las abiertas con sitio (la más reciente antes)
  const salas: SalaParaUnirse[] = Object.values(s.mesas)
    .filter((m) => asientoDe(m, p) === null && puedeVer(m, p) && (m.invitados.includes(p) || m.sitios.length < m.plazas))
    .sort((a, b) => Number(b.invitados.includes(p)) - Number(a.invitados.includes(p)) || (b.ultimaJugada ?? b.creada ?? 0) - (a.ultimaJugada ?? a.creada ?? 0))
    .map((m) => ({ ...paraUnirse(m, p), creada: iso(m.creada), ultimaJugada: iso(m.ultimaJugada) }))
  const contraLaMaquina = Object.fromEntries(
    JUEGOS.map((j) => {
      const m = s.mesas[claveDePractica(j.id, p)]
      return [j.id, { enCurso: Boolean(m?.partida && !finalDe(m)), dificultad: m ? dificultadDeLaMesa(m.sitios) : null, ultimaJugada: iso(m?.ultimaJugada ?? null) }]
    }),
  ) as EstadoDeLaSala['contraLaMaquina']
  const nombres = s.personas.map((x, i) => x?.nombre ?? `Jugador ${i + 1}`)
  const nombreDelSitio = (f: FilaDeResultado, i: Asiento) => {
    const x = f.sitios[i]
    if (esPersona(x)) return nombres[x.persona] ?? `Jugador ${x.persona + 1}`
    return f.sitios.filter(esMaquina).length > 1 ? `Máquina ${f.sitios.slice(0, i + 1).filter(esMaquina).length}` : NOMBRE_DE_LA_MAQUINA
  }
  return {
    yo: p,
    personas: s.personas.flatMap((x, i) => (x ? [{ n: i, nombre: nombres[i], fijo: x.fijo, activo: x.activo, en: dondeEsta(i) }] : [])),
    nombres,
    gestiona: puedeDarDeAlta(p),
    porJuego,
    total: marcadorDeLaSala(filas, n),
    racha,
    ultimas: filas.slice(0, 15).map((f, k) => ({
      juego: f.juego,
      mesa: f.mesa,
      cuando: f.cuando,
      motivo: f.motivo,
      ganador: f.ganador,
      sitios: f.sitios.map((x, i) => ({ nombre: nombreDelSitio(f, i), persona: esPersona(x) ? x.persona : null, maquina: esMaquina(x) ? x.maquina : null })),
      xp: q.porPartida[k] ?? [],
    })),
    mesas,
    salas,
    contraLaMaquina,
    victoriasContraLaMaquina: q.contraLaMaquina,
    puntos: q.puntos,
    semana: q.semana,
    xp: q.xp,
    nivel: q.nivel,
    logros: q.logros,
    equipo: equipos(q),
    banca: s.personas.map((_, i) => s.banca[i] ?? BANCA_INICIAL),
    enMesa: enMesasDePoker(),
    rescate: rescateDe(p),
  }
}

/** El rescate de la banca: +RESCATE fichas a quien se ha quedado casi sin nada, una vez al día */
export async function pedirRescate(p: Persona): Promise<{ ok: true; sala: EstadoDeLaSala } | { ok: false; error: string }> {
  await cargar()
  const s = salon()
  const r = rescateDe(p)
  if (!r.puede) return { ok: false, error: r.porque }
  s.banca[p] = (s.banca[p] ?? BANCA_INICIAL) + RESCATE
  s.rescates[p] = hoy()
  guardar('sala')
  for (const m of Object.values(s.mesas)) if (m.juego === 'poker' && asientoDe(m, p) !== null) despertar(m)
  return { ok: true, sala: await estadoDeLaSala(p) }
}

/** Ponerse algo de la colección (solo si ya lo tiene desbloqueado). Las mesas abiertas se enteran (los demás ven tu avatar y tu dorso nuevos) */
export async function equipar(p: Persona, categoria: unknown, id: unknown): Promise<{ ok: true; sala: EstadoDeLaSala } | { ok: false; error: string }> {
  await cargar()
  const s = salon()
  if (!esCategoria(categoria) || typeof id !== 'string') return { ok: false, error: 'Eso no está en la colección.' }
  const o = objetoDe(categoria, id)
  if (!o) return { ok: false, error: 'Eso no está en la colección.' }
  const q = clasificacion()
  if (!desbloqueado(o, progresoDe(q, p))) return { ok: false, error: 'Aún no lo tienes: sigue jugando.' }
  const actual = equipoValido(s.equipo[p], progresoDe(q, p))
  s.equipo[p] = { ...actual, [categoria]: id }
  guardar('sala')
  for (const m of Object.values(s.mesas)) if (asientoDe(m, p) !== null) despertar(m)
  return { ok: true, sala: await estadoDeLaSala(p) }
}

/** Para las pruebas y la vista previa: la mesa por su clave */
export function mesaPorClave(clave: string): { sitios: Sitio[]; partida: object | null } | null {
  const m = salon().mesas[clave]
  return m ? { sitios: m.sitios, partida: m.partida } : null
}

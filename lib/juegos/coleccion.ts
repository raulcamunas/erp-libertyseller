import type { Dificultad } from './catalogo'
import type { Persona } from './jugadores'
import { LOGROS, nivelDe, NIVEL_MAXIMO, type Puntuacion } from './puntos'

/**
 * LA COLECCIÓN de la sala de juegos: lo que se desbloquea al subir de nivel (y con algunos logros) y se puede llevar puesto. Lo tuyo lo ve también
 * el otro: tu avatar con su marco, el dorso de tus cartas y tus fichas de póker. El tapete, el tablero y la celebración son para tu pantalla.
 *
 * Puro y sin pantallas: lo leen el servidor (para no dejar ponerse algo bloqueado) y la sala. El aspecto de cada cosa son colores CSS.
 */

export type Categoria = 'avatar' | 'marco' | 'reverso' | 'tapete' | 'tablero' | 'fichas' | 'celebracion'
export type Rareza = 'comun' | 'rara' | 'epica' | 'legendaria'
export type Requisito = { nivel: number } | { logro: string }

export interface Objeto {
  id: string
  categoria: Categoria
  nombre: string
  rareza: Rareza
  requisito: Requisito
}

export const CATEGORIAS: readonly { id: Categoria; nombre: string; texto: string }[] = [
  { id: 'avatar', nombre: 'Avatar', texto: 'Tu cara en la mesa y en la sala' },
  { id: 'marco', nombre: 'Marco', texto: 'El aro de tu avatar' },
  { id: 'reverso', nombre: 'Dorso de cartas', texto: 'El que ve el otro en tus cartas' },
  { id: 'fichas', nombre: 'Fichas de póker', texto: 'Las que pones en la mesa' },
  { id: 'tapete', nombre: 'Tapete', texto: 'El fondo de las mesas' },
  { id: 'tablero', nombre: 'Tablero', texto: 'Ajedrez y damas' },
  { id: 'celebracion', nombre: 'Celebración', texto: 'Lo que salta cuando ganas' },
]

const n = (nivel: number): Requisito => ({ nivel })
const l = (logro: string): Requisito => ({ logro })

/**
 * Todo lo que hay, en el orden en que se enseña. Un premio por nivel, del 2 al 30 (el 30, dos), y desde el 16 dic 2026 premios de más en muchos
 * niveles: dorsos y tapetes vivos (que se mueven: cromo, fuego, hielo, rayos, agua, viento, estrellas…; ver `efecto`)
 */
export const OBJETOS: readonly Objeto[] = [
  // Avatares
  { id: 'inicial', categoria: 'avatar', nombre: 'Tu inicial', rareza: 'comun', requisito: n(1) },
  { id: 'comodin', categoria: 'avatar', nombre: 'Comodín', rareza: 'comun', requisito: n(1) },
  { id: 'dado', categoria: 'avatar', nombre: 'Dado', rareza: 'comun', requisito: n(1) },
  { id: 'zorro', categoria: 'avatar', nombre: 'Zorro', rareza: 'comun', requisito: n(2) },
  { id: 'lobo', categoria: 'avatar', nombre: 'Lobo', rareza: 'rara', requisito: n(7) },
  { id: 'leon', categoria: 'avatar', nombre: 'León', rareza: 'rara', requisito: n(12) },
  { id: 'dragon', categoria: 'avatar', nombre: 'Dragón', rareza: 'epica', requisito: n(17) },
  { id: 'aguila', categoria: 'avatar', nombre: 'Águila', rareza: 'epica', requisito: n(23) },
  { id: 'rey', categoria: 'avatar', nombre: 'El Rey', rareza: 'legendaria', requisito: n(29) },
  { id: 'caballo', categoria: 'avatar', nombre: 'Caballo de ajedrez', rareza: 'rara', requisito: l('mate') },
  { id: 'tiburon', categoria: 'avatar', nombre: 'Tiburón', rareza: 'epica', requisito: l('tiburon') },
  { id: 'robot', categoria: 'avatar', nombre: 'Robot', rareza: 'epica', requisito: l('robot') },
  // Marcos
  { id: 'ninguno', categoria: 'marco', nombre: 'Sin marco', rareza: 'comun', requisito: n(1) },
  { id: 'bronce', categoria: 'marco', nombre: 'Bronce', rareza: 'comun', requisito: n(5) },
  { id: 'plata', categoria: 'marco', nombre: 'Plata', rareza: 'rara', requisito: n(10) },
  { id: 'oro', categoria: 'marco', nombre: 'Oro', rareza: 'epica', requisito: n(18) },
  { id: 'diamante', categoria: 'marco', nombre: 'Diamante', rareza: 'legendaria', requisito: n(25) },
  { id: 'fuego', categoria: 'marco', nombre: 'En llamas', rareza: 'legendaria', requisito: n(30) },
  { id: 'rayo', categoria: 'marco', nombre: 'Rayo', rareza: 'epica', requisito: l('racha5') },
  // Dorsos de cartas
  { id: 'clasico', categoria: 'reverso', nombre: 'Clásico', rareza: 'comun', requisito: n(1) },
  { id: 'rojo', categoria: 'reverso', nombre: 'Casino rojo', rareza: 'comun', requisito: n(3) },
  { id: 'carbono', categoria: 'reverso', nombre: 'Carbono', rareza: 'rara', requisito: n(9) },
  { id: 'esmeralda', categoria: 'reverso', nombre: 'Esmeralda', rareza: 'rara', requisito: n(16) },
  { id: 'violeta', categoria: 'reverso', nombre: 'Noche violeta', rareza: 'epica', requisito: n(21) },
  { id: 'holografico', categoria: 'reverso', nombre: 'Holográfico', rareza: 'legendaria', requisito: n(27) },
  { id: 'oro', categoria: 'reverso', nombre: 'Oro macizo', rareza: 'legendaria', requisito: l('manoDeOro') },
  { id: 'circuito', categoria: 'reverso', nombre: 'Circuito', rareza: 'epica', requisito: l('sinPiedad') },
  // Dorsos vivos (16 dic 2026)
  { id: 'cromo', categoria: 'reverso', nombre: 'Cromo', rareza: 'rara', requisito: n(5) },
  { id: 'hielo', categoria: 'reverso', nombre: 'Hielo', rareza: 'rara', requisito: n(8) },
  { id: 'neon', categoria: 'reverso', nombre: 'Neón', rareza: 'rara', requisito: n(11) },
  { id: 'fuego', categoria: 'reverso', nombre: 'Llamarada', rareza: 'epica', requisito: n(14) },
  { id: 'tormenta', categoria: 'reverso', nombre: 'Rayos', rareza: 'epica', requisito: n(18) },
  { id: 'galaxia', categoria: 'reverso', nombre: 'Galaxia', rareza: 'epica', requisito: n(22) },
  { id: 'camaleon', categoria: 'reverso', nombre: 'Camaleón', rareza: 'legendaria', requisito: n(25) },
  // Fichas de póker
  { id: 'naranja', categoria: 'fichas', nombre: 'Naranja', rareza: 'comun', requisito: n(1) },
  { id: 'azul', categoria: 'fichas', nombre: 'Azul casino', rareza: 'comun', requisito: n(6) },
  { id: 'negroOro', categoria: 'fichas', nombre: 'Negro y oro', rareza: 'rara', requisito: n(14) },
  { id: 'neon', categoria: 'fichas', nombre: 'Neón', rareza: 'epica', requisito: n(24) },
  { id: 'oro', categoria: 'fichas', nombre: 'Oro', rareza: 'legendaria', requisito: l('tiburon') },
  // Tapetes
  { id: 'clasico', categoria: 'tapete', nombre: 'El de cada juego', rareza: 'comun', requisito: n(1) },
  { id: 'noche', categoria: 'tapete', nombre: 'Azul noche', rareza: 'comun', requisito: n(4) },
  { id: 'burdeos', categoria: 'tapete', nombre: 'Burdeos', rareza: 'comun', requisito: n(13) },
  { id: 'oceano', categoria: 'tapete', nombre: 'Océano', rareza: 'rara', requisito: n(19) },
  { id: 'aurora', categoria: 'tapete', nombre: 'Aurora', rareza: 'legendaria', requisito: n(26) },
  { id: 'terciopelo', categoria: 'tapete', nombre: 'Terciopelo', rareza: 'epica', requisito: l('veterano') },
  // Tapetes vivos (16 dic 2026)
  { id: 'viento', categoria: 'tapete', nombre: 'Viento', rareza: 'rara', requisito: n(3) },
  { id: 'nieve', categoria: 'tapete', nombre: 'Nevada', rareza: 'rara', requisito: n(6) },
  { id: 'agua', categoria: 'tapete', nombre: 'Agua viva', rareza: 'epica', requisito: n(10) },
  { id: 'estrellas', categoria: 'tapete', nombre: 'Noche estrellada', rareza: 'epica', requisito: n(15) },
  { id: 'nebulosa', categoria: 'tapete', nombre: 'Nebulosa', rareza: 'epica', requisito: n(20) },
  { id: 'brasas', categoria: 'tapete', nombre: 'Brasas', rareza: 'legendaria', requisito: n(24) },
  { id: 'tormenta', categoria: 'tapete', nombre: 'Tormenta', rareza: 'legendaria', requisito: n(28) },
  // Tableros
  { id: 'madera', categoria: 'tablero', nombre: 'Madera', rareza: 'comun', requisito: n(1) },
  { id: 'marmol', categoria: 'tablero', nombre: 'Mármol', rareza: 'comun', requisito: n(8) },
  { id: 'torneo', categoria: 'tablero', nombre: 'Torneo', rareza: 'rara', requisito: n(15) },
  { id: 'hielo', categoria: 'tablero', nombre: 'Hielo', rareza: 'epica', requisito: n(22) },
  { id: 'onice', categoria: 'tablero', nombre: 'Ónice y oro', rareza: 'legendaria', requisito: n(28) },
  // Celebraciones
  { id: 'confeti', categoria: 'celebracion', nombre: 'Confeti', rareza: 'comun', requisito: n(1) },
  { id: 'monedas', categoria: 'celebracion', nombre: 'Lluvia de monedas', rareza: 'rara', requisito: n(11) },
  { id: 'estrellas', categoria: 'celebracion', nombre: 'Estrellas', rareza: 'epica', requisito: n(20) },
  { id: 'fuegos', categoria: 'celebracion', nombre: 'Fuegos artificiales', rareza: 'legendaria', requisito: n(30) },
]

export type Equipo = Record<Categoria, string>
export const EQUIPO_INICIAL: Equipo = { avatar: 'inicial', marco: 'ninguno', reverso: 'clasico', fichas: 'naranja', tapete: 'clasico', tablero: 'madera', celebracion: 'confeti' }

/** Lo que lleva la máquina: robot, dorso de circuito y un marco según lo dura que sea */
export function equipoDeLaMaquina(d: Dificultad): Equipo {
  return { ...EQUIPO_INICIAL, avatar: 'robot', reverso: 'circuito', fichas: 'neon', marco: d === 'dificil' ? 'fuego' : d === 'normal' ? 'plata' : 'ninguno' }
}

export const objetoDe = (categoria: Categoria, id: string): Objeto | undefined => OBJETOS.find((o) => o.categoria === categoria && o.id === id)
export const esCategoria = (x: unknown): x is Categoria => typeof x === 'string' && CATEGORIAS.some((c) => c.id === x)

/** Lo que hace falta para tenerlo, en palabras: «Nivel 12», «Logro: Tiburón» */
export function textoDelRequisito(r: Requisito): string {
  if ('nivel' in r) return `Nivel ${r.nivel}`
  return `Logro: ${LOGROS.find((x) => x.id === r.logro)?.nombre ?? r.logro}`
}

export interface Progreso {
  nivel: number
  logros: ReadonlySet<string>
}
export function progresoDe(p: Pick<Puntuacion, 'xp' | 'logros'>, j: Persona): Progreso {
  return { nivel: nivelDe(p.xp[j] ?? 0).n, logros: new Set(Object.entries(p.logros).flatMap(([id, quien]) => (quien[j] ? [id] : []))) }
}

export function desbloqueado(o: Objeto, pr: Progreso): boolean {
  return 'nivel' in o.requisito ? pr.nivel >= o.requisito.nivel : pr.logros.has(o.requisito.logro)
}

/** El equipo guardado, con lo que no exista o aún no tenga cambiado por lo de serie */
export function equipoValido(e: unknown, pr: Progreso): Equipo {
  const r = { ...EQUIPO_INICIAL }
  if (!e || typeof e !== 'object') return r
  for (const c of CATEGORIAS) {
    const id = (e as Record<string, unknown>)[c.id]
    const o = typeof id === 'string' ? objetoDe(c.id, id) : undefined
    if (o && desbloqueado(o, pr)) r[c.id] = o.id
  }
  return r
}

/** Lo que se ha desbloqueado entre un progreso y otro (al acabar una partida) */
export function desbloqueosNuevos(antes: Progreso, despues: Progreso): Objeto[] {
  return OBJETOS.filter((o) => !desbloqueado(o, antes) && desbloqueado(o, despues))
}

/** El siguiente premio por nivel que aún no se tiene (para «En el nivel 9: Carbono») */
export function siguientePremio(nivel: number): Objeto | null {
  for (let k = nivel + 1; k <= NIVEL_MAXIMO; k++) {
    const o = OBJETOS.find((x) => 'nivel' in x.requisito && x.requisito.nivel === k)
    if (o) return o
  }
  return null
}

// ─── El aspecto de cada cosa (CSS) ─────────────────────────────────────────────────────────────────────────────────

/** `tinta`: el color del dibujo cuando no es un emoji de color */
export const AVATARES: Record<string, { emoji: string | null; fondo: string; tinta?: string }> = {
  inicial: { emoji: null, fondo: 'linear-gradient(135deg, #F26212, #B4440A)' },
  comodin: { emoji: '🃏', fondo: 'linear-gradient(135deg, #3B2F6B, #1D1640)' },
  dado: { emoji: '🎲', fondo: 'linear-gradient(135deg, #3A3F4B, #1C1F26)' },
  zorro: { emoji: '🦊', fondo: 'linear-gradient(135deg, #7C3A12, #3B1A08)' },
  lobo: { emoji: '🐺', fondo: 'linear-gradient(135deg, #3E4A5E, #1B2230)' },
  leon: { emoji: '🦁', fondo: 'linear-gradient(135deg, #8A5A12, #3D2706)' },
  dragon: { emoji: '🐉', fondo: 'linear-gradient(135deg, #14532D, #052E16)' },
  aguila: { emoji: '🦅', fondo: 'linear-gradient(135deg, #1E3A8A, #0B1A45)' },
  rey: { emoji: '👑', fondo: 'linear-gradient(135deg, #6B21A8, #2E0A4F)' },
  caballo: { emoji: '♞', fondo: 'linear-gradient(135deg, #E9D3AE, #B58863)', tinta: '#2A1C13' },
  tiburon: { emoji: '🦈', fondo: 'linear-gradient(135deg, #0E7490, #083344)' },
  robot: { emoji: '🤖', fondo: 'linear-gradient(135deg, #0F766E, #042F2E)' },
}

/** El aro del avatar. `gira`: un degradado que da vueltas */
export const MARCOS: Record<string, { aro: string | null; gira?: boolean; brillo?: string }> = {
  ninguno: { aro: null },
  bronce: { aro: 'linear-gradient(135deg, #7A4A1E, #E0A060, #7A4A1E)' },
  plata: { aro: 'linear-gradient(135deg, #6B7280, #F3F4F6, #6B7280)' },
  oro: { aro: 'linear-gradient(135deg, #8A6212, #FDE68A, #8A6212)', brillo: 'rgba(250, 204, 21, .45)' },
  diamante: { aro: 'conic-gradient(from 0deg, #67E8F9, #A78BFA, #F0ABFC, #FFFFFF, #67E8F9)', gira: true, brillo: 'rgba(165, 243, 252, .5)' },
  fuego: { aro: 'conic-gradient(from 0deg, #EF4444, #F97316, #FACC15, #F97316, #EF4444)', gira: true, brillo: 'rgba(249, 115, 22, .6)' },
  rayo: { aro: 'conic-gradient(from 0deg, #FDE047, #60A5FA, #FDE047, #60A5FA, #FDE047)', gira: true, brillo: 'rgba(96, 165, 250, .5)' },
}

/**
 * Lo que se mueve encima de un dorso o de un tapete (components/juegos/vivos.tsx): capas que solo se desplazan, giran o se encienden (transform y
 * opacidad, que hace la tarjeta gráfica, también en el móvil)
 */
export type Efecto = 'brillo' | 'escarcha' | 'neon' | 'llamas' | 'rayos' | 'estrellas' | 'arcoiris' | 'viento' | 'nieve' | 'agua' | 'brasas' | 'tormenta'
export type EmblemaDelDorso = 'rombo' | 'estrella' | 'corona' | 'chip' | 'llama' | 'copo' | 'rayo' | 'luna'

/** El dorso: el panel de dentro, su filete y el emblema del centro. `mueve`: el fondo se desplaza (brillo); `efecto`: lo que se mueve encima */
/** `papel`: el borde de la carta (por defecto, marfil); `liso`: el color de fondo para lo pequeño (el dorso de las fichas de dominó) */
export const REVERSOS: Record<string, { panel: string; filete: string; emblema: EmblemaDelDorso; color: string; liso: string; mueve?: boolean; papel?: string; efecto?: Efecto }> = {
  clasico: { panel: 'repeating-linear-gradient(45deg, #1B2744 0 5px, #16203A 5px 10px)', filete: '#F26212', emblema: 'rombo', color: '#F26212', liso: '#1B2A4A' },
  rojo: { panel: 'repeating-linear-gradient(45deg, #6B1420 0 5px, #55101A 5px 10px)', filete: '#E8B84A', emblema: 'rombo', color: '#E8B84A', liso: '#5E1220' },
  carbono: {
    panel: 'conic-gradient(from 45deg, #1C1C1E 25%, #2A2A2E 0 50%, #1C1C1E 0 75%, #2A2A2E 0) 0 0 / 8px 8px',
    filete: '#F26212',
    emblema: 'rombo',
    color: '#F26212',
    liso: '#222225',
    papel: '#3A3A3F',
  },
  esmeralda: { panel: 'repeating-linear-gradient(-45deg, #0F4D3A 0 5px, #0B3D2E 5px 10px)', filete: '#D4AF37', emblema: 'estrella', color: '#D4AF37', liso: '#0D4534' },
  violeta: { panel: 'radial-gradient(circle at 50% 45%, #6D3BC4 0%, #3B1A75 55%, #1E0B40 100%)', filete: '#F0ABFC', emblema: 'estrella', color: '#F5D0FE', liso: '#3B1A75' },
  holografico: {
    panel: 'linear-gradient(125deg, #FF6EC4, #7873F5, #4ADE80, #FACC15, #FF6EC4, #7873F5) 0 0 / 300% 300%',
    filete: '#FFFFFF',
    emblema: 'rombo',
    color: '#FFFFFF',
    liso: '#7873F5',
    mueve: true,
    papel: '#F7F5FF',
  },
  oro: {
    panel: 'linear-gradient(125deg, #7A560E, #E8C25A, #8A6212, #F5D97A, #7A560E) 0 0 / 250% 250%',
    filete: '#3A2A08',
    emblema: 'corona',
    color: '#3A2A08',
    liso: '#B8892A',
    mueve: true,
    papel: '#FFF3CC',
  },
  circuito: {
    panel: 'repeating-linear-gradient(0deg, rgba(52,211,153,.16) 0 1px, transparent 1px 7px), repeating-linear-gradient(90deg, rgba(52,211,153,.16) 0 1px, transparent 1px 7px), #0B1F1A',
    filete: '#34D399',
    emblema: 'chip',
    color: '#34D399',
    liso: '#0B1F1A',
    papel: '#12302A',
  },
  cromo: {
    panel: 'linear-gradient(135deg, #5B616B 0%, #E5E7EB 28%, #8E959F 46%, #F9FAFB 64%, #6B7280 100%)',
    filete: '#FFFFFF',
    emblema: 'rombo',
    color: '#1F2937',
    liso: '#9CA3AF',
    papel: '#C9CDD3',
    efecto: 'brillo',
  },
  hielo: {
    panel: 'repeating-linear-gradient(60deg, rgba(255,255,255,.22) 0 1px, transparent 1px 9px), repeating-linear-gradient(-60deg, rgba(255,255,255,.14) 0 1px, transparent 1px 11px), linear-gradient(160deg, #E0F7FF 0%, #9ED8F5 38%, #4F9FD0 74%, #255E8A 100%)',
    filete: '#FFFFFF',
    emblema: 'copo',
    color: '#FFFFFF',
    liso: '#6FB6DE',
    papel: '#EAF8FF',
    efecto: 'escarcha',
  },
  neon: {
    panel: 'repeating-linear-gradient(0deg, rgba(240,171,252,.10) 0 1px, transparent 1px 8px), repeating-linear-gradient(90deg, rgba(34,211,238,.10) 0 1px, transparent 1px 8px), #07070D',
    filete: '#F0ABFC',
    emblema: 'rombo',
    color: '#22D3EE',
    liso: '#0B0B14',
    papel: '#15151F',
    efecto: 'neon',
  },
  fuego: {
    panel: 'radial-gradient(120% 85% at 50% 105%, #FDE047 0%, #F97316 28%, #B91C1C 58%, #3B0A0A 100%)',
    filete: '#FDBA74',
    emblema: 'llama',
    color: '#FFF7ED',
    liso: '#9A1F0E',
    papel: '#2A0A06',
    efecto: 'llamas',
  },
  tormenta: {
    panel: 'radial-gradient(circle at 50% 40%, #1E3A8A 0%, #0F1B45 55%, #060A1C 100%)',
    filete: '#93C5FD',
    emblema: 'rayo',
    color: '#FDE047',
    liso: '#0F1B45',
    papel: '#0B1230',
    efecto: 'rayos',
  },
  galaxia: {
    panel: 'radial-gradient(circle at 28% 30%, rgba(124,58,237,.55) 0%, transparent 46%), radial-gradient(circle at 72% 72%, rgba(219,39,119,.45) 0%, transparent 46%), #0A0620',
    filete: '#C4B5FD',
    emblema: 'luna',
    color: '#E9D5FF',
    liso: '#1A1040',
    papel: '#120A2E',
    efecto: 'estrellas',
  },
  camaleon: { panel: '#1A1A22', filete: '#FFFFFF', emblema: 'estrella', color: '#FFFFFF', liso: '#7873F5', papel: '#FAFAFA', efecto: 'arcoiris' },
}

export const FICHAS: Record<string, { cara: string; canto: string; centro: string; brillo?: string }> = {
  naranja: { cara: '#F26212', canto: 'rgba(255,255,255,.85)', centro: 'rgba(255,255,255,.85)' },
  azul: { cara: '#2563EB', canto: 'rgba(255,255,255,.85)', centro: 'rgba(255,255,255,.9)' },
  negroOro: { cara: '#141414', canto: '#E8B84A', centro: '#E8B84A' },
  neon: { cara: '#0E7490', canto: '#A5F3FC', centro: '#CFFAFE', brillo: 'rgba(34, 211, 238, .75)' },
  oro: { cara: 'linear-gradient(135deg, #8A6212, #F5D97A, #8A6212)', canto: '#FFF7D6', centro: '#FFF7D6', brillo: 'rgba(250, 204, 21, .55)' },
}

/** null: el tapete propio de cada juego. `fondo` es lo de debajo (lo único que se ve en lo pequeño); `efecto`, lo que se mueve encima */
export const TAPETES: Record<string, { fondo: string | null; mueve?: boolean; efecto?: Efecto }> = {
  clasico: { fondo: null },
  noche: { fondo: 'radial-gradient(120% 90% at 50% 30%, #23365E 0%, #172645 50%, #0B1428 100%)' },
  burdeos: { fondo: 'radial-gradient(120% 90% at 50% 30%, #6A1B2E 0%, #4A1220 50%, #24080F 100%)' },
  oceano: { fondo: 'radial-gradient(120% 90% at 50% 30%, #146C74 0%, #0D4E55 50%, #062A2F 100%)' },
  terciopelo: { fondo: 'radial-gradient(120% 90% at 50% 30%, #5E1A4A 0%, #3D0F30 50%, #1A0514 100%)' },
  aurora: { fondo: 'linear-gradient(120deg, #0B3D2E, #123B6B, #4B1F6F, #0E4A4A, #0B3D2E) 0 0 / 400% 400%', mueve: true },
  viento: { fondo: 'radial-gradient(120% 90% at 50% 30%, #2F5163 0%, #1C3442 50%, #0B1820 100%)', efecto: 'viento' },
  nieve: { fondo: 'radial-gradient(120% 90% at 50% 15%, #2E4670 0%, #19294C 55%, #0A1226 100%)', efecto: 'nieve' },
  agua: { fondo: 'radial-gradient(120% 90% at 50% 25%, #0F8A93 0%, #0A5E6C 50%, #04303B 100%)', efecto: 'agua' },
  estrellas: { fondo: 'radial-gradient(120% 100% at 50% 0%, #1D2152 0%, #0D0F2B 55%, #05060F 100%)', efecto: 'estrellas' },
  nebulosa: { fondo: 'radial-gradient(120% 90% at 50% 40%, #2A1550 0%, #160C2E 55%, #08050F 100%)', efecto: 'arcoiris' },
  brasas: { fondo: 'radial-gradient(120% 80% at 50% 110%, #A2300C 0%, #4A0F06 45%, #140303 100%)', efecto: 'brasas' },
  tormenta: { fondo: 'radial-gradient(120% 90% at 50% 15%, #2A3650 0%, #141C2E 55%, #070A12 100%)', efecto: 'tormenta' },
}

/** null: el de cada juego (madera) */
export const TABLEROS: Record<string, { clara: string; oscura: string; marco: string } | null> = {
  madera: null,
  marmol: { clara: '#ECEFF1', oscura: '#8FA0AB', marco: '#2F3B44' },
  torneo: { clara: '#EEEED2', oscura: '#769656', marco: '#26331C' },
  hielo: { clara: '#E3F2FD', oscura: '#6E9CC6', marco: '#173251' },
  onice: { clara: '#D6C08A', oscura: '#5A4632', marco: '#120C06' },
}

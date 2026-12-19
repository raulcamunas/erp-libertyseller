/* MARKETING TEST · EL DISEÑO DE BALDOSAS («5+», 18 dic 2026) · LOS DATOS DE LA CUENTA.
   Todo sale de las mismas rutas que usaban las pestañas de antes (/api/ads/cuenta/*): el informe diario de cada campaña (90 días y los 90 de antes), los productos
   y sus estructuras, el agente (ritmo, stock, línea), las propuestas del motor y el log entero. `cargarDatos` lo calcula una vez al llegar y las pantallas leen
   estas variables (se reasignan al cambiar de cuenta; el armazón vuelve a montar las pantallas con una clave nueva para que recalculen).
   Las keywords de cada campaña y el flujo de cada producto se piden aparte, al abrirlos (ver `useSegmentaciones` y `useFlujo`). */

/* eslint-disable @typescript-eslint/no-explicit-any */

export const ROLES = ['AUTO RADAR', 'MANUAL AMPLIA', 'MANUAL EXACTA / DOMINIO', 'MANUAL EXACTA / ESTABILIDAD', 'ATAQUE ASIN'] as const
export type Rol = (typeof ROLES)[number]
export const ROL_CORTO: Record<Rol, string> = {
  'AUTO RADAR': 'Auto Radar',
  'MANUAL AMPLIA': 'Amplia',
  'MANUAL EXACTA / DOMINIO': 'Exacta Dominio',
  'MANUAL EXACTA / ESTABILIDAD': 'Exacta Estabilidad',
  'ATAQUE ASIN': 'Ataque ASIN',
}
export const ROL_QUE_HACE: Record<Rol, string> = {
  'AUTO RADAR': 'Descubre búsquedas nuevas sola',
  'MANUAL AMPLIA': 'Frases de Helium 10 en concordancia de frase',
  'MANUAL EXACTA / DOMINIO': 'Las búsquedas que ya venden, a tiro fijo',
  'MANUAL EXACTA / ESTABILIDAD': 'Exactas del Cerebro que aún no han vendido',
  'ATAQUE ASIN': 'Aparecer en las fichas de la competencia',
}
export const ROL_COLOR: Record<Rol, string> = {
  'AUTO RADAR': 'var(--rol-auto)',
  'MANUAL AMPLIA': 'var(--rol-amplia)',
  'MANUAL EXACTA / DOMINIO': 'var(--rol-dominio)',
  'MANUAL EXACTA / ESTABILIDAD': 'var(--rol-estab)',
  'ATAQUE ASIN': 'var(--rol-ataque)',
}

/* ---------------------------------------------------------------- formato (un formateador por número de decimales, creado una vez: `toLocaleString` con opciones crea uno en cada llamada) */
const FORMATOS = new Map<number, Intl.NumberFormat>()
const fmt = (n: number, d: number) => {
  let f = FORMATOS.get(d)
  if (!f) FORMATOS.set(d, (f = new Intl.NumberFormat('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d })))
  return f.format(n)
}
const SIMBOLOS: Record<string, string> = { EUR: '€', GBP: '£', USD: '$', MXN: '$', CAD: '$', SEK: 'kr', PLN: 'zł', TRY: '₺', AED: 'AED', SAR: 'SAR', JPY: '¥', AUD: '$', BRL: 'R$', INR: '₹' }
let SIMBOLO = '€'
export const simbolo = () => SIMBOLO
export const eur = (n: number | null | undefined, d = 0) => (n == null || !Number.isFinite(n) ? '—' : `${fmt(n, d)} ${SIMBOLO}`)
export const eur2 = (n: number | null | undefined) => eur(n, 2)
export const num = (n: number | null | undefined, d = 0) => (n == null || !Number.isFinite(n) ? '—' : fmt(n, d))
export const pct = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? '—' : `${fmt(n, d)} %`)
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
export const diaCorto = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1]}`
export const hora = (iso: string) => new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' })
export const haceCuanto = (iso: string) => {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000)
  if (min < 60) return `hace ${Math.max(1, min)} min`
  if (min < 60 * 24) return `hace ${Math.round(min / 60)} h`
  return `hace ${Math.round(min / 1440)} d`
}
/** Hoy en Madrid (AAAA-MM-DD) */
export const hoyMadrid = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
const DIA = 86400000
export const sumarDias = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10)

/* ---------------------------------------------------------------- tipos */
export interface Metricas { impresiones: number; clics: number; gasto: number; ventas: number; pedidos: number; unidades: number }
const vacio = (): Metricas => ({ impresiones: 0, clics: 0, gasto: 0, ventas: 0, pedidos: 0, unidades: 0 })
const n0 = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : Number(x) || 0)
const sumar = (m: Metricas, f: Partial<Metricas>) => {
  m.impresiones += n0(f.impresiones); m.clics += n0(f.clics); m.gasto += n0(f.gasto); m.ventas += n0(f.ventas); m.pedidos += n0(f.pedidos); m.unidades += n0(f.unidades)
  return m
}
export const derivadas = (m: Metricas) => ({
  acos: m.ventas > 0 ? (m.gasto / m.ventas) * 100 : null,
  roas: m.gasto > 0 ? m.ventas / m.gasto : null,
  cpc: m.clics > 0 ? m.gasto / m.clics : null,
  ctr: m.impresiones > 0 ? (m.clics / m.impresiones) * 100 : null,
  cvr: m.clics > 0 ? (m.pedidos / m.clics) * 100 : null,
  cpa: m.pedidos > 0 ? m.gasto / m.pedidos : null,
})
export const suma = (serie: readonly Metricas[]) => serie.reduce((m, f) => sumar(m, f), vacio())

export type Ventana = 7 | 14 | 30 | 90
export const VENTANAS: Ventana[] = [7, 14, 30, 90]

export interface Estructura { id: string; productoId: string; rol: Rol; campaignId: string; nombre: string; presupuestoDiario: number; pujaBase: number; creadaAt: string }
export interface Entrada { id: string; creadoAt: string; origen: 'agente' | 'manual' | 'estructura' | string; entidad: string; accion: string; campo: string; valorAnterior: string | null; valorNuevo: string | null; motivo: string | null; nombreCampana: string | null; campaignId: string | null; entidadId: string | null; propuestaId: string | null; ok: boolean; error: string | null; usuario: string | null }
export interface CambioDeValor { fecha: string; de: number | null; a: number | null; quien: string; motivo: string | null }
export interface Ubicaciones { arriba: number; resto: number; producto: number }
export interface Campana extends Metricas {
  campaignId: string; nombre: string; asin: string; resumen: string; rol: Rol | null
  presupuesto: number | null; usoPct: number | null; agotadaA: string | null; presion: string | null
}
export interface Campana6 extends Campana {
  pausada: boolean
  archivada: boolean
  historialPresupuesto: CambioDeValor[]
  usoDias: Array<{ fecha: string; dia: string; gasto: number; presupuesto: number; uso: number }>
  ubicaciones: Ubicaciones
  historialUbicacion: CambioDeValor[]
  estrategia: string
  pujaDefecto: number | null
  cambios: Entrada[]
  cambiosAgente30: number
  ultimoAgente: Entrada | null
  creadaAt: string | null
}
export interface Producto6 {
  id: string; asin: string; sku: string; titulo: string; nombre: string; precio: number; acosObjetivo: number
  /** El nombre tal como va en sus campañas («ASIN | SKU | NOMBRE | TIPO»), en mayúsculas: el que se cambia con el lápiz */
  resumen: string
  coste: number | null; equilibrio: number | null; tarifaFba: number | null; comisionPct: number | null
  /** Gasto en anuncios de 30 días / ventas totales de 30 días (con las orgánicas) */
  tacos: number | null
  stock: number | null; cobertura: number | null; enCamino: number | null; postura: string | null; motivoPostura: string | null; ventasTotales: number | null; fase: string | null
  campanas6: Campana6[]; ids: string[]
}
export interface Dia extends Metricas { fecha: string; dia: string; acos: number | null }
export interface Propuesta { id: string; tipo: string; asin: string; termino: string | null; campaignNombre: string; estado: string; creadaAt: string; metricas: any }

/** Lo que llega de las rutas */
export interface Crudo {
  perfilId: string
  cuenta: { cliente: string; pais: string; moneda: string | null; nombre: string | null }
  hasta: string
  rendimiento: any
  productos: any
  agente: any
  motor: any
  log: any
  campanasVivas: any[] | null
}

/* ---------------------------------------------------------------- utilidades de texto */
export function rolDeNombre(nombre: string, campaignId?: string): Rol | null {
  if (campaignId && ROL_ESTRUCTURA.has(campaignId)) return ROL_ESTRUCTURA.get(campaignId)!
  const u = nombre.toUpperCase()
  if (u.includes('AUTO')) return 'AUTO RADAR'
  if (u.includes('AMPLIA')) return 'MANUAL AMPLIA'
  if (u.includes('ESTABILIDAD')) return 'MANUAL EXACTA / ESTABILIDAD'
  if (u.includes('ATAQUE')) return 'ATAQUE ASIN'
  if (u.includes('DOMINIO')) return 'MANUAL EXACTA / DOMINIO'
  if (u.includes('EXACTA')) return 'MANUAL EXACTA / ESTABILIDAD' // como lib/ads/reglas.ts: una «Manual Exacta» antigua es la de Estabilidad
  return null
}
const numero = (s: string | null | undefined): number | null => {
  if (!s) return null
  const m = String(s).match(/(-?\d+(?:\.\d{3})*(?:,\d+)?|-?\d+(?:\.\d+)?)\s*(?:%|€|£|\$)?\s*(?:al día)?\s*$/)
  if (!m) return null
  const t = m[1].includes(',') ? m[1].replace(/\./g, '').replace(',', '.') : m[1]
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
function tituloCorto(s: string) {
  return (s || '').toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase()).replace(/\s+/g, ' ').trim()
}

/* ---------------------------------------------------------------- el log: clases de cambio y frases */
export type ClaseCambio = 'puja' | 'presupuesto' | 'negativa' | 'cosecha' | 'ubicacion' | 'estado' | 'alta' | 'propuesta'
export function claseDe(e: Entrada): ClaseCambio {
  const campo = e.campo ?? ''
  if (e.entidad === 'propuesta') return 'propuesta'
  if (e.entidad === 'negativa') return 'negativa'
  if (e.accion === 'promover') return 'cosecha'
  if (campo.startsWith('puja')) return e.accion === 'crear' ? 'alta' : 'puja'
  if (campo.includes('ubicación')) return 'ubicacion'
  if (campo === 'presupuesto diario') return 'presupuesto'
  if (campo.includes('estado') && e.accion !== 'crear') return 'estado'
  return 'alta'
}
export const CLASE_CAMBIO: Record<ClaseCambio, { nombre: string; color: string }> = {
  puja: { nombre: 'Pujas', color: '#7DB1FF' },
  presupuesto: { nombre: 'Presupuestos', color: '#E0B341' },
  negativa: { nombre: 'Negativas', color: '#F87171' },
  cosecha: { nombre: 'Cosechas', color: '#4ADE80' },
  ubicacion: { nombre: 'Ubicaciones', color: '#C4A6FF' },
  estado: { nombre: 'Encender y pausar', color: '#3AC8DE' },
  alta: { nombre: 'Altas', color: '#9AA2AE' },
  propuesta: { nombre: 'Descartes', color: '#9AA2AE' },
}
export const QUIEN: Record<string, string> = { agente: 'Agente PPC', manual: 'A mano', estructura: 'Al crear' }
/** Frase corta del cambio, sin el nombre largo de la campaña */
export function fraseDe(e: Entrada): string {
  const c = claseDe(e)
  const de = e.valorAnterior, a = e.valorNuevo
  const campo = e.campo ?? ''
  if (c === 'negativa') return `Excluir «${a}»`
  if (c === 'cosecha') return `Cosechar «${(a ?? '').split(' → ')[0]}» a Exacta`
  if (c === 'puja') return `Puja de ${campo.replace(/^puja de /, '')}: ${de} → ${a} ${SIMBOLO}`
  if (c === 'presupuesto') return `Presupuesto ${de} → ${a} ${SIMBOLO} al día`
  if (c === 'ubicacion') return `${campo.replace('ajuste de ubicación ', 'Ubicación ')}: ${de} → ${a}`
  if (c === 'estado') return e.entidad === 'campaña' ? (/paus/i.test(a ?? '') ? 'Campaña pausada' : 'Campaña encendida') : `${/paus/i.test(a ?? '') ? 'Pausada' : 'Activada'} ${campo.replace('estado de ', '')}`
  if (c === 'propuesta') return `Descartada: ${campo.replace('negativizar · ', 'excluir ')}`
  if (e.entidad === 'keyword') return `Keyword ${campo.replace('keyword ', '')}: ${(a ?? '').split(' · ')[0]}`
  if (e.entidad === 'target') return `ASIN de la competencia: ${(a ?? '').split(' · ')[0]}`
  if (e.entidad === 'grupo') return `Grupo de anuncios con puja ${(a ?? '').split(' · ')[1] ?? a} ${SIMBOLO}`
  if (e.entidad === 'anuncio') return `Anuncio del SKU ${a ?? ''}`
  if (e.entidad === 'campaña') return `Campaña creada · ${(a ?? '').replace(' hasta montarla', '')}`
  return `${campo}: ${a ?? ''}`
}

/* ================================================================ EL ESTADO DE LA CUENTA ABIERTA (se reasigna en `cargarDatos`) */
export let PERFIL_ID = ''
export let CUENTA = { cliente: '', pais: '', moneda: 'EUR', nombre: '' }
/** El último día con datos completos (ayer) */
export let FIN = hoyMadrid()
/** Cuándo se encendió el agente en esta cuenta (null si nunca) */
export let AGENTE_DESDE: string | null = null
export let AGENTE: any = {}
export let RITMO: { hoy: { gastoEstimado: number; maximoPosible: number; mediaDiaria7: number; proyeccion: number } | null; mes: { gastoMes: number; techo: number; proyeccion: number } | null } = { hoy: null, mes: null }
export let LINEA: Array<{ id: string; at: string; tipo: string; titulo: string; detalle: string; clase: string }> = []
export let TOPES: Record<string, number> = {}
export let HECHOS_HOY: Record<string, number> = {}
export let ESTRUCTURAS: Estructura[] = []
export let CAMPANAS6: Campana6[] = []
export let PRODUCTOS6: Producto6[] = []
export let LOG6: Entrada[] = []
export let PENDIENTES: Propuesta[] = []
export let TERMINOS_SIN_VENTA: Array<{ termino: string; gasto: number; clics: number; asin: string }> = []
export let AHORRO_NEGATIVAS = 0
export let TERMINOS_QUE_VENDEN: Array<{ termino: string; ventas: number; pedidos: number; acos: number | null; asin: string }> = []
/** El ACoS objetivo de la cuenta (la media de sus productos) */
export let OBJETIVO = 25
export let SALUD: { total: number; partes: Array<{ nombre: string; puntos: number; max: number }> } = { total: 0, partes: [] }
/** El flujo y el diario de cada producto, según se van abriendo (ver useFlujo) */
export let FLUJOS6: Record<string, any> = {}
export let DIARIOS6: Record<string, DiaDelDiario[]> = {}
export type DiaDelDiario = { dia: string; etiqueta: string; resumen: Record<string, number>; acciones: Array<{ id: string; hora: string; clase: string; campaignId: string; ok: boolean }> }

let ROL_ESTRUCTURA = new Map<string, Rol>()
let POR_CAMPANA = new Map<string, Map<string, Metricas>>()
let LOG_POR_CAMPANA = new Map<string, Entrada[]>()
/** Pujas de cada alta (keyword o ASIN creados con su puja): campaña + texto → puja */
let PUJA_ALTA = new Map<string, number>()
let PUJAS_POR_ID = new Map<string, CambioDeValor[]>()
let PAUSADA_POR_ID = new Map<string, boolean>()
let HAY_ANTERIOR = false

export const fechasDe = (v: number, atras = 0) => Array.from({ length: v }, (_, i) => sumarDias(FIN, -(v - 1 - i + atras)))
export function serieDe(ids: readonly string[], v: number, atras = 0): Dia[] {
  return fechasDe(v, atras).map((fecha) => {
    const m = vacio()
    for (const id of ids) { const x = POR_CAMPANA.get(id)?.get(fecha); if (x) sumar(m, x) }
    return { fecha, dia: diaCorto(fecha), ...m, acos: m.ventas > 0 ? (m.gasto / m.ventas) * 100 : null }
  })
}
/** El mismo número de días justo antes (para comparar). null si no hay datos de esos días */
export const anteriorDe = (ids: readonly string[], v: Ventana) => {
  if (v >= 90 && !HAY_ANTERIOR) return null
  const s = suma(serieDe(ids, v, v))
  return s.gasto === 0 && s.ventas === 0 && s.impresiones === 0 ? null : s
}
export const logDeCampana = (id: string) => LOG_POR_CAMPANA.get(id) ?? []
export const campana6 = (id: string) => CAMPANAS6.find((c) => c.campaignId === id) ?? null
export const producto6 = (asin: string) => PRODUCTOS6.find((p) => p.asin === asin) ?? null
export const nodoDeFlujo = (asin: string, campaignId: string) => (FLUJOS6[asin]?.nodos as any[] | undefined)?.find((n) => n.id === campaignId) as { entran: number; salen: number; negativas: number; pujas: { suben: number; bajan: number } } | undefined
export const pujaConocida = (campaignId: string, texto: string, id: string) => {
  const h = PUJAS_POR_ID.get(id) ?? []
  return h[h.length - 1]?.a ?? PUJA_ALTA.get(`${campaignId}|${texto.trim().toLowerCase()}`) ?? null
}
export const historialPujaDe = (id: string) => PUJAS_POR_ID.get(id) ?? []
export const pausadaSegunLog = (id: string) => PAUSADA_POR_ID.get(id)

export function cargarDatos(c: Crudo) {
  PERFIL_ID = c.perfilId
  CUENTA = { cliente: c.cuenta.cliente, pais: c.cuenta.pais, moneda: c.cuenta.moneda ?? 'EUR', nombre: c.cuenta.nombre ?? '' }
  SIMBOLO = SIMBOLOS[CUENTA.moneda] ?? CUENTA.moneda
  FIN = c.hasta
  FLUJOS6 = {}
  DIARIOS6 = {}

  /* ---- estructuras y roles */
  ESTRUCTURAS = (c.productos?.estructuras ?? []) as Estructura[]
  ROL_ESTRUCTURA = new Map(ESTRUCTURAS.map((e) => [e.campaignId, e.rol]))
  const estructuraDe = new Map(ESTRUCTURAS.map((e) => [e.campaignId, e]))

  /* ---- rendimiento diario por campaña (90 días y los 90 de antes) */
  POR_CAMPANA = new Map()
  const nombres = new Map<string, string>()
  const filas = [...((c.rendimiento?.actual ?? []) as any[]), ...((c.rendimiento?.anterior ?? []) as any[])]
  const desdeAnterior = sumarDias(FIN, -179)
  HAY_ANTERIOR = false
  for (const f of filas) {
    if (!f?.campaignId || !f.fecha) continue
    if (f.fecha < sumarDias(FIN, -89)) HAY_ANTERIOR = HAY_ANTERIOR || (n0(f.gasto) > 0 || n0(f.ventas) > 0)
    if (f.fecha < desdeAnterior) continue
    let m = POR_CAMPANA.get(f.campaignId)
    if (!m) POR_CAMPANA.set(f.campaignId, (m = new Map()))
    sumar(m.get(f.fecha) ?? (m.set(f.fecha, vacio()), m.get(f.fecha)!), f)
    if (f.nombre && !nombres.has(f.campaignId)) nombres.set(f.campaignId, f.nombre)
  }

  /* ---- el log (más nuevo primero) */
  LOG6 = (((c.log?.entradas ?? []) as Entrada[]).slice()).sort((a, b) => b.creadoAt.localeCompare(a.creadoAt))
  LOG_POR_CAMPANA = new Map()
  for (const e of LOG6) if (e.campaignId) (LOG_POR_CAMPANA.get(e.campaignId) ?? (LOG_POR_CAMPANA.set(e.campaignId, []), LOG_POR_CAMPANA.get(e.campaignId)!)).push(e)
  PUJA_ALTA = new Map()
  for (const e of LOG6) if (e.accion === 'crear' && (e.entidad === 'keyword' || e.entidad === 'target') && e.campaignId && e.valorNuevo?.includes(' · ')) {
    const [texto, puja] = e.valorNuevo.split(' · ')
    const n = numero(puja)
    if (n != null) PUJA_ALTA.set(`${e.campaignId}|${texto.trim().toLowerCase()}`, n)
  }
  PUJAS_POR_ID = new Map()
  PAUSADA_POR_ID = new Map()
  for (const e of LOG6.slice().reverse()) {
    if (e.entidadId && claseDe(e) === 'puja') (PUJAS_POR_ID.get(e.entidadId) ?? (PUJAS_POR_ID.set(e.entidadId, []), PUJAS_POR_ID.get(e.entidadId)!)).push({ fecha: e.creadoAt, de: numero(e.valorAnterior), a: numero(e.valorNuevo), quien: QUIEN[e.origen] ?? e.origen, motivo: e.motivo })
    if (e.entidadId && e.entidad !== 'campaña' && (e.campo ?? '').startsWith('estado de')) PAUSADA_POR_ID.set(e.entidadId, /paus/i.test(e.valorNuevo ?? ''))
  }

  /* ---- el agente */
  AGENTE = c.agente ?? {}
  const act = AGENTE?.config?.activoDesde ?? AGENTE?.config?.encendidoAt ?? null
  AGENTE_DESDE = typeof act === 'string' ? new Date(act).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }) : (LOG6.filter((e) => e.origen === 'agente').at(-1)?.creadoAt.slice(0, 10) ?? null)
  RITMO = { hoy: AGENTE?.ritmo?.hoy ?? null, mes: AGENTE?.ritmo?.mes ?? null }
  LINEA = Array.isArray(AGENTE?.linea) ? AGENTE.linea : []
  TOPES = AGENTE?.topes ?? {}
  HECHOS_HOY = AGENTE?.hechosHoy ?? {}
  const ritmoCampanas = new Map(((AGENTE?.ritmo?.hoy?.campanas ?? []) as any[]).map((x) => [String(x.campaignId), x]))
  const agenteProductos = new Map(((AGENTE?.objetivos?.productos ?? []) as any[]).map((p) => [p.asin, p]))

  /* ---- las campañas vivas (estado y presupuesto de Amazon, si se pudieron leer) */
  const vivas = new Map(((c.campanasVivas ?? []) as any[]).map((x) => [String(x.campaignId), x]))

  /* ---- campañas: las del informe, las de las estructuras y las del ritmo de hoy */
  const ids = new Set<string>([...POR_CAMPANA.keys(), ...ESTRUCTURAS.map((e) => e.campaignId), ...ritmoCampanas.keys()])
  for (const v of vivas.values()) if (v.estado !== 'ARCHIVED') ids.add(String(v.campaignId))
  const desde30 = fechasDe(30)[0]
  const desde90 = fechasDe(90)[0]
  CAMPANAS6 = [...ids].map((id) => {
    const viva = vivas.get(id)
    const r = ritmoCampanas.get(id)
    const e = estructuraDe.get(id)
    const nombre: string = viva?.nombre ?? nombres.get(id) ?? r?.nombre ?? e?.nombre ?? id
    const partes = nombre.split('|').map((s) => s.trim())
    const m = vacio()
    for (const [f, x] of POR_CAMPANA.get(id) ?? []) if (f >= desde90) sumar(m, x)
    const log = logDeCampana(id)
    const asc = log.slice().reverse()
    const estados = log.filter((x) => x.entidad === 'campaña' && claseDe(x) === 'estado')
    const pausadaLog = estados.length ? /paus/i.test(estados[0].valorNuevo ?? '') : false
    const pausada = viva ? viva.estado === 'PAUSED' : pausadaLog
    const historialPresupuesto: CambioDeValor[] = asc.filter((x) => x.campo === 'presupuesto diario').map((x) => ({ fecha: x.creadoAt, de: numero(x.valorAnterior), a: numero(x.valorNuevo), quien: QUIEN[x.origen] ?? x.origen, motivo: x.motivo }))
    const presupuesto: number | null = typeof viva?.presupuesto === 'number' ? viva.presupuesto : (r?.presupuesto ?? e?.presupuestoDiario ?? historialPresupuesto.at(-1)?.a ?? null)
    const alta = asc.find((x) => x.entidad === 'campaña' && x.accion === 'crear')
    const presupuestoInicial = numero(alta?.valorNuevo) ?? historialPresupuesto[0]?.de ?? presupuesto ?? 0
    const presupuestoEn = (fecha: string) => {
      let p = presupuestoInicial
      for (const h of historialPresupuesto) if (h.fecha.slice(0, 10) <= fecha && h.a != null) p = h.a
      return p || presupuesto || 1
    }
    const usoDias = serieDe([id], 14).map((d) => { const p = presupuestoEn(d.fecha); return { fecha: d.fecha, dia: d.dia, gasto: d.gasto, presupuesto: p, uso: p > 0 ? (d.gasto / p) * 100 : 0 } })
    const ub: Ubicaciones = { arriba: 0, resto: 0, producto: 0 }
    const historialUbicacion: CambioDeValor[] = []
    for (const x of asc.filter((y) => claseDe(y) === 'ubicacion')) {
      const v = numero(x.valorNuevo) ?? 0
      if (/Arriba/i.test(x.campo)) ub.arriba = v
      else if (/Resto/i.test(x.campo)) ub.resto = v
      else ub.producto = v
      historialUbicacion.push({ fecha: x.creadoAt, de: numero(x.valorAnterior), a: v, quien: QUIEN[x.origen] ?? x.origen, motivo: x.motivo })
    }
    const grupo = asc.filter((x) => x.entidad === 'grupo' && (x.campo === 'puja por defecto' || x.accion === 'crear')).at(-1)
    const pujaDefecto = (grupo?.campo === 'puja por defecto' ? numero(grupo.valorNuevo) : numero((grupo?.valorNuevo ?? '').split(' · ')[1] ?? null)) ?? e?.pujaBase ?? null
    const agente = log.filter((x) => x.origen === 'agente')
    const estrategia = viva?.estrategiaPuja === 'AUTO_FOR_SALES' ? 'Dinámica · subir y bajar' : viva?.estrategiaPuja === 'MANUAL' ? 'Fija' : 'Dinámica · solo bajar'
    return {
      campaignId: id, nombre, asin: partes[0] ?? '', resumen: partes[2] ?? partes[0] ?? nombre, rol: rolDeNombre(nombre, id),
      presupuesto, usoPct: r?.usoPct ?? null, agotadaA: r?.agotadaA ?? null, presion: r?.presion ?? null, ...m,
      pausada, archivada: viva?.estado === 'ARCHIVED', historialPresupuesto, usoDias, ubicaciones: ub, historialUbicacion, estrategia, pujaDefecto,
      cambios: log, cambiosAgente30: agente.filter((x) => x.creadoAt.slice(0, 10) >= desde30).length, ultimoAgente: agente[0] ?? null,
      creadaAt: e?.creadaAt ?? alta?.creadoAt ?? null,
    } satisfies Campana6
  }).sort((a, b) => b.gasto - a.gasto)

  /* ---- productos */
  const ventasTotales = (c.rendimiento?.ventasTotales?.porAsin ?? {}) as Record<string, { ventas: number }>
  const costesSb = (c.productos?.costesSellerboard ?? {}) as Record<string, number>
  PRODUCTOS6 = ((c.productos?.productos ?? []) as any[]).filter((p) => p.activo !== false).map((p) => {
    const campanas6 = CAMPANAS6.filter((x) => x.asin === p.asin)
    // Si el producto se dio de alta sin título (su nombre es el propio ASIN), vale el que llevan sus campañas: el más repetido
    const propio = p.resumen && String(p.resumen).toUpperCase() !== String(p.asin).toUpperCase() ? String(p.resumen) : ''
    const veces = new Map<string, number>()
    for (const x of campanas6) if (x.resumen && x.resumen.toUpperCase() !== String(p.asin).toUpperCase()) veces.set(x.resumen, (veces.get(x.resumen) ?? 0) + 1)
    const resumen = propio || [...veces].sort((a, b) => b[1] - a[1])[0]?.[0] || ''
    const ag = agenteProductos.get(p.asin)
    const coste = p.costeProducto ?? costesSb[p.sku] ?? null
    const ivaPct = n0(p.ivaPct)
    const precio = n0(p.precio)
    const sinIva = precio / (1 + ivaPct / 100)
    const margen = coste != null && precio > 0 ? sinIva - coste - n0(p.tarifaFba) - (precio * n0(p.comisionPct)) / 100 - n0(p.otrosCostes) : null
    return {
      id: p.id, asin: p.asin, sku: p.sku ?? '', titulo: p.titulo ?? '', nombre: tituloCorto(resumen || p.titulo || p.asin), resumen: resumen.toUpperCase(), precio, acosObjetivo: n0(p.acosObjetivoPct) || n0(ag?.acosObjetivoPct) || 25,
      coste, equilibrio: margen != null && precio > 0 ? (margen / precio) * 100 : (ag?.equilibrioPct ?? null),
      tarifaFba: p.tarifaFba ?? null, comisionPct: p.comisionPct ?? null, tacos: null as number | null,
      stock: ag?.stock ?? null, cobertura: ag?.coberturaDias ?? null, enCamino: ag?.enCamino ?? null, postura: ag?.postura ?? null, motivoPostura: ag?.motivoPostura ?? null,
      ventasTotales: ventasTotales[p.asin]?.ventas ?? ag?.ventasTotales30 ?? null, fase: ag?.fase ?? null,
      campanas6, ids: campanas6.map((x) => x.campaignId),
    }
  })

  for (const p of PRODUCTOS6) { const g = suma(serieDe(p.ids, 30)).gasto; p.tacos = p.ventasTotales && p.ventasTotales > 0 ? (g / p.ventasTotales) * 100 : null }

  /* ---- propuestas del motor */
  const todas = (((c.motor?.propuestas ?? []) as Propuesta[]).slice()).sort((a, b) => (b.creadaAt ?? '').localeCompare(a.creadaAt ?? ''))
  PENDIENTES = todas.filter((p) => p.estado === 'pendiente')
  const AUTO_GRUPOS = new Set(['Arriba de la búsqueda', 'Coincidencia cercana', 'Coincidencia amplia', 'Sustitutos', 'Complementos'])
  TERMINOS_SIN_VENTA = todas
    .filter((p) => p.tipo === 'negativizar' && p.estado === 'aplicada' && p.termino && !p.termino.includes('|'))
    .map((p) => ({ termino: p.termino as string, gasto: n0(p.metricas?.gasto), clics: n0(p.metricas?.clics), asin: p.asin }))
    .sort((a, b) => b.gasto - a.gasto)
  AHORRO_NEGATIVAS = TERMINOS_SIN_VENTA.reduce((s, t) => s + t.gasto, 0)
  const venden = new Map<string, { termino: string; ventas: number; pedidos: number; acos: number | null; asin: string }>()
  for (const p of todas) {
    const t = p.termino
    const x = p.metricas
    if (!t || t.includes('|') || AUTO_GRUPOS.has(t) || t.startsWith('ASIN') || !x || !(x.ventas > 0)) continue
    const prev = venden.get(t)
    if (!prev || x.ventas > prev.ventas) venden.set(t, { termino: t, ventas: x.ventas, pedidos: x.pedidos ?? 0, acos: x.acosPct ?? null, asin: p.asin })
  }
  TERMINOS_QUE_VENDEN = [...venden.values()].sort((a, b) => b.ventas - a.ventas).slice(0, 12)

  /* ---- salud de la cuenta 0–100: ACoS frente al objetivo, gasto dentro del techo, stock y campañas con presupuesto */
  const tot = suma(serieDe(CAMPANAS6.map((x) => x.campaignId), 30))
  const acos = derivadas(tot).acos ?? 0
  const objetivo = PRODUCTOS6.length ? PRODUCTOS6.reduce((s, p) => s + p.acosObjetivo, 0) / PRODUCTOS6.length : 25
  OBJETIVO = Math.round(objetivo)
  const pAcos = Math.max(0, Math.min(40, 40 - Math.max(0, acos - objetivo) * 2))
  const pRitmo = !RITMO.mes || !RITMO.mes.techo ? 20 : RITMO.mes.proyeccion <= RITMO.mes.techo ? 20 : 8
  const sinStock = PRODUCTOS6.filter((p) => p.stock === 0 && p.campanas6.length > 0).length
  const pStock = Math.max(0, 20 - sinStock * 6)
  const pCortas = Math.max(0, 20 - CAMPANAS6.filter((x) => (x.usoPct ?? 0) >= 100).length * 2)
  SALUD = { total: Math.round(pAcos + pRitmo + pStock + pCortas), partes: [
    { nombre: 'ACoS frente al objetivo', puntos: Math.round(pAcos), max: 40 },
    { nombre: 'Gasto dentro del techo', puntos: pRitmo, max: 20 },
    { nombre: 'Stock de lo que se anuncia', puntos: pStock, max: 20 },
    { nombre: 'Campañas con presupuesto', puntos: pCortas, max: 20 },
  ] }
}

/** Guarda el flujo de un producto cuando llega (lo usa la página del producto y el árbol del Flujo) */
export function guardarFlujo(asin: string, json: any) {
  FLUJOS6 = { ...FLUJOS6, [asin]: json?.flujo ?? null }
  DIARIOS6 = { ...DIARIOS6, [asin]: (json?.diario ?? []) as DiaDelDiario[] }
  // El flujo sabe el papel de cada campaña aunque su nombre no lo diga
  for (const n of (json?.flujo?.nodos ?? []) as any[]) {
    if (!ROLES.includes(n.rol)) continue
    const c = CAMPANAS6.find((x) => x.campaignId === n.id)
    if (c && !c.rol) c.rol = n.rol
  }
}

/* ---------------------------------------------------------------- producto */
export function cambiosDeProducto(p: Producto6): Entrada[] {
  const ids = new Set(p.ids)
  return LOG6.filter((e) => (e.campaignId && ids.has(e.campaignId)) || e.nombreCampana?.startsWith(p.asin))
}
export function negativasDeProducto(p: Producto6) {
  const ids = new Set(p.ids)
  return LOG6.filter((e) => e.entidad === 'negativa' && e.ok !== false && e.valorNuevo && e.campaignId && ids.has(e.campaignId)).map((e) => ({ termino: e.valorNuevo ?? '', fecha: e.creadoAt, quien: QUIEN[e.origen] ?? e.origen, motivo: e.motivo ?? '', campana: CAMPANAS6.find((c) => c.campaignId === e.campaignId) ?? null, gasto: numero(e.motivo?.match(/\(([\d.,]+)\)/)?.[1] ?? null) ?? 0 }))
}
export function cosechasDeProducto(p: Producto6) {
  // Solo las que Amazon aceptó: las rechazadas no tienen término y no se cosecharon
  return cambiosDeProducto(p).filter((e) => e.accion === 'promover' && e.ok !== false && e.valorNuevo).map((e) => ({ termino: (e.valorNuevo ?? '').split(' → ')[0], hacia: (e.valorNuevo ?? '').split(' → ')[1] ?? '', desde: e.valorAnterior ?? '', fecha: e.creadoAt, motivo: e.motivo ?? '', quien: QUIEN[e.origen] ?? e.origen }))
}
/** Antes y después: los 14 días antes de encender el agente frente a los 14 últimos; y 30 días frente a los 30 anteriores */
export function mejorasDeProducto(p: Producto6) {
  const diasDesdeAgente = AGENTE_DESDE ? Math.round((Date.parse(FIN) - Date.parse(AGENTE_DESDE)) / DIA) + 1 : null
  const antesAgente = diasDesdeAgente != null && diasDesdeAgente > 0 && diasDesdeAgente < 160 ? suma(serieDe(p.ids, 14, diasDesdeAgente)) : null
  const ultimos14 = suma(serieDe(p.ids, 14))
  const ult30 = suma(serieDe(p.ids, 30))
  const prev30 = suma(serieDe(p.ids, 30, 30))
  return { antesAgente, ultimos14, ult30, prev30 }
}
/** Gasto por tipo de campaña, día a día (y lo que vendió cada tipo ese día, en `v:<rol>`) */
export function gastoPorRol(p: Producto6, v: Ventana) {
  return fechasDe(v).map((fecha) => {
    const fila: Record<string, number | string> = { fecha, dia: diaCorto(fecha) }
    for (const r of ROLES) { fila[r] = 0; fila[`v:${r}`] = 0 }
    for (const c of p.campanas6) if (c.rol) { const x = POR_CAMPANA.get(c.campaignId)?.get(fecha); if (x) { fila[c.rol] = (fila[c.rol] as number) + x.gasto; fila[`v:${c.rol}`] = (fila[`v:${c.rol}`] as number) + x.ventas } }
    return fila
  })
}
/** Cambios del agente por día (las marcas del gráfico) */
export function marcasDeProducto(p: Producto6, v: Ventana) {
  const desde = fechasDe(v)[0]
  const m = new Map<string, Entrada[]>()
  for (const e of cambiosDeProducto(p)) {
    const f = e.creadoAt.slice(0, 10)
    if (f < desde || f > FIN || e.entidad === 'propuesta') continue
    ;(m.get(f) ?? (m.set(f, []), m.get(f)!)).push(e)
  }
  return m
}
export const rolesDe = (p: Producto6) => ROLES.map((rol) => ({ rol, campanas: p.campanas6.filter((c) => c.rol === rol) })) as Array<{ rol: Rol; campanas: Campana6[] }>

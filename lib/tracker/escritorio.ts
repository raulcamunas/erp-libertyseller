/**
 * TRACKER DE ESCRITORIO · LO QUE MANDA LA APP DE WINDOWS. PURO (se prueba en escritorio.prueba.ts).
 *
 * La app (escritorio/tracker-windows) manda cada minuto los minutos cerrados y los tramos en un mismo programa o web.
 * Aquí se decide qué se acepta: nada del futuro, nada de hace más de 14 días, números dentro de su rango y textos
 * recortados. La app es nuestra, pero el token vive en un ordenador que no controlamos: lo que llega se trata como de fuera.
 */

export type EstadoEquipo = 'trabajando' | 'inactivo' | 'parado'

/** Un minuto tal y como lo manda la app (claves cortas: van muchos por petición) */
export interface MinutoEntrante {
  m: string
  s: number
  a: number
  t: number
  r: number
  px: number
  i: number
  app?: string | null
  dom?: string | null
}

export interface UsoEntrante {
  ini: string
  fin: string
  app: string
  tit?: string | null
  dom?: string | null
  url?: string | null
}

export interface FilaMinuto {
  minuto: string
  segundos: number
  activos: number
  teclado: number
  raton: number
  px_raton: number
  inactivos: number
  app: string | null
  dominio: string | null
}

export interface FilaUso {
  inicio: string
  fin: string
  segundos: number
  app: string
  titulo: string | null
  dominio: string | null
  url: string | null
}

export interface AjustesTracker {
  capturasCadaMin: number
  desenfocar: boolean
  inactivoTrasMin: number
  guardarCapturasDias: number
}

/** Fila de tracker_ajustes (la general lo tiene todo; la de una persona, solo lo que pisa) */
export interface FilaAjustes {
  clave: string
  capturas_cada_min: number | null
  desenfocar: boolean | null
  inactivo_tras_min: number | null
  guardar_capturas_dias: number | null
}

export const AJUSTES_DE_PARTIDA: AjustesTracker = { capturasCadaMin: 10, desenfocar: false, inactivoTrasMin: 5, guardarCapturasDias: 90 }

/** Hasta cuánto atrás se acepta un minuto o un tramo: la app guarda lo que no ha podido mandar (sin conexión) */
export const DIAS_ATRAS_ACEPTADOS = 14
/** Lo que se tolera de adelanto del reloj del ordenador (la app corrige su hora con la del servidor) */
const ADELANTO_MS = 2 * 60_000
export const MAX_MINUTOS_POR_PETICION = 3000
export const MAX_USOS_POR_PETICION = 3000

const MINUTO_MS = 60_000

/** Un texto limpio: sin caracteres de control, sin espacios de más, recortado. Vacío = null */
export function texto(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null
  // eslint-disable-next-line no-control-regex
  const limpio = v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  if (limpio === '') return null
  return limpio.length > max ? limpio.slice(0, max) : limpio
}

/** Un entero dentro de [min, max]; lo que no es número, `min` */
export function entero(v: unknown, min: number, max: number): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, Math.round(n)))
}

/** «www.Gmail.com» -> «gmail.com». Solo nombres de dominio con pinta de serlo */
export function dominioValido(v: unknown): string | null {
  const t = texto(v, 253)
  if (!t) return null
  const d = t.toLowerCase().replace(/^www\./, '')
  return /^[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?$/.test(d) && d.length <= 253 ? d : null
}

/** El dominio de una dirección («https://www.amazon.es/dp/X» -> «amazon.es»). Sin http(s), null */
export function dominioDeUrl(url: unknown): string | null {
  if (typeof url !== 'string') return null
  try {
    const u = new URL(url)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return dominioValido(u.host)
  } catch {
    return null
  }
}

/** Una dirección http(s) recortada a 600 caracteres; cualquier otra cosa, null */
export function urlValida(v: unknown): string | null {
  const t = texto(v, 2000)
  if (!t) return null
  try {
    const u = new URL(t)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    const s = u.toString()
    return s.length > 600 ? s.slice(0, 600) : s
  } catch {
    return null
  }
}

/** Un instante ISO dentro de lo que se acepta (ni del futuro ni de hace más de 14 días), en ms; si no, null */
export function instante(v: unknown, ahoraMs: number): number | null {
  if (typeof v !== 'string' || v.length > 40) return null
  const ms = Date.parse(v)
  if (!Number.isFinite(ms)) return null
  if (ms > ahoraMs + ADELANTO_MS) return null
  if (ms < ahoraMs - DIAS_ATRAS_ACEPTADOS * 86_400_000) return null
  return ms
}

export function estadoValido(v: unknown): EstadoEquipo {
  return v === 'trabajando' || v === 'inactivo' ? v : 'parado'
}

/**
 * LOS MINUTOS QUE SE GUARDAN.
 * Cada uno en su minuto exacto (se redondea hacia abajo), los segundos entre 0 y 60 y lo demás nunca por encima de los
 * segundos en marcha. Si el mismo minuto viene dos veces, manda el último (la app lo reenvía cuando lo corrige: al
 * descubrir una inactividad marca hacia atrás los minutos que ya había mandado). Los minutos sin un segundo en marcha no
 * se guardan.
 */
export function minutosValidos(raw: unknown, ahoraMs: number): FilaMinuto[] {
  if (!Array.isArray(raw)) return []
  const porMinuto = new Map<number, FilaMinuto>()
  for (const x of raw.slice(0, MAX_MINUTOS_POR_PETICION)) {
    if (!x || typeof x !== 'object') continue
    const o = x as Partial<MinutoEntrante>
    const ms = instante(o.m, ahoraMs)
    if (ms === null) continue
    const minuto = Math.floor(ms / MINUTO_MS) * MINUTO_MS
    const segundos = entero(o.s, 0, 60)
    if (segundos === 0) continue
    porMinuto.set(minuto, {
      minuto: new Date(minuto).toISOString(),
      segundos,
      activos: entero(o.a, 0, segundos),
      teclado: entero(o.t, 0, segundos),
      raton: entero(o.r, 0, segundos),
      px_raton: entero(o.px, 0, 10_000_000),
      inactivos: entero(o.i, 0, segundos),
      app: texto(o.app, 120),
      dominio: dominioValido(o.dom),
    })
  }
  return [...porMinuto.values()].sort((a, b) => a.minuto.localeCompare(b.minuto))
}

/**
 * LOS TRAMOS QUE SE GUARDAN.
 * Un tramo es el tiempo seguido en un mismo programa (y, en un navegador, en una misma web). Entre 1 s y 1 h, con
 * programa. El dominio sale de la dirección si la hay (manda sobre el que diga la app). Dos tramos no pueden empezar en el
 * mismo instante para la misma persona (es la clave): manda el último.
 */
export function usosValidos(raw: unknown, ahoraMs: number): FilaUso[] {
  if (!Array.isArray(raw)) return []
  const porInicio = new Map<number, FilaUso>()
  for (const x of raw.slice(0, MAX_USOS_POR_PETICION)) {
    if (!x || typeof x !== 'object') continue
    const o = x as Partial<UsoEntrante>
    const ini = instante(o.ini, ahoraMs)
    const fin = instante(o.fin, ahoraMs)
    if (ini === null || fin === null || fin <= ini) continue
    const segundos = Math.round((fin - ini) / 1000)
    if (segundos < 1 || segundos > 3600) continue
    const app = texto(o.app, 120)
    if (!app) continue
    const url = urlValida(o.url)
    porInicio.set(ini, {
      inicio: new Date(ini).toISOString(),
      fin: new Date(fin).toISOString(),
      segundos,
      app,
      titulo: texto(o.tit, 300),
      dominio: dominioDeUrl(url) ?? dominioValido(o.dom),
      url,
    })
  }
  return [...porInicio.values()].sort((a, b) => a.inicio.localeCompare(b.inicio))
}

/** Los ajustes que valen para una persona: los generales, pisados por los suyos que no sean NULL */
export function ajustesEfectivos(general: FilaAjustes | null | undefined, propio?: FilaAjustes | null): AjustesTracker {
  const base: AjustesTracker = {
    capturasCadaMin: general?.capturas_cada_min ?? AJUSTES_DE_PARTIDA.capturasCadaMin,
    desenfocar: general?.desenfocar ?? AJUSTES_DE_PARTIDA.desenfocar,
    inactivoTrasMin: general?.inactivo_tras_min ?? AJUSTES_DE_PARTIDA.inactivoTrasMin,
    guardarCapturasDias: general?.guardar_capturas_dias ?? AJUSTES_DE_PARTIDA.guardarCapturasDias,
  }
  if (!propio) return base
  return {
    capturasCadaMin: propio.capturas_cada_min ?? base.capturasCadaMin,
    desenfocar: propio.desenfocar ?? base.desenfocar,
    inactivoTrasMin: propio.inactivo_tras_min ?? base.inactivoTrasMin,
    guardarCapturasDias: propio.guardar_capturas_dias ?? base.guardarCapturasDias,
  }
}

/** Lo que manda el panel para cambiar unos ajustes: cada campo dentro de su rango; `null` = «como el general» */
export function ajustesDelFormulario(raw: unknown, esGeneral: boolean): Omit<FilaAjustes, 'clave'> | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const num = (v: unknown, min: number, max: number): number | null | undefined => {
    if (v === null) return esGeneral ? undefined : null
    if (v === undefined) return undefined
    const n = typeof v === 'number' ? v : Number(v)
    if (!Number.isFinite(n)) return undefined
    return Math.min(max, Math.max(min, Math.round(n)))
  }
  const bool = (v: unknown): boolean | null | undefined => (v === null ? (esGeneral ? undefined : null) : typeof v === 'boolean' ? v : undefined)
  const salida = {
    capturas_cada_min: num(o.capturasCadaMin, 0, 60),
    desenfocar: bool(o.desenfocar),
    inactivo_tras_min: num(o.inactivoTrasMin, 1, 60),
    guardar_capturas_dias: num(o.guardarCapturasDias, 7, 365),
  }
  // Lo que no viene (undefined) no se toca; en la general, null tampoco
  const limpio = Object.fromEntries(Object.entries(salida).filter(([, v]) => v !== undefined)) as Omit<FilaAjustes, 'clave'>
  return Object.keys(limpio).length > 0 ? limpio : null
}


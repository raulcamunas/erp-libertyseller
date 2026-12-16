/**
 * BUY BOX · «HOY» DE UN CLIENTE Y LA VISTA DE TODAS LAS CUENTAS. PURO (lo usan la pantalla, el servidor y hoy.prueba.ts).
 *
 * 16 dic 2026, Raúl: «un rediseño fuerte a lo de Buy Box, una buena herramienta para el día a día, con control por cuentas y datos
 * interesantes, sin saturar de info, muy visual». Lo que se calcula aquí:
 *   · mapaDelCatalogo()   cada producto en UN tramo (la tenemos, se gana bajando, no es el precio, bajo el suelo, sin coste…): la barra de
 *                         colores de «Hoy». Los mismos criterios que Decisiones y Productos (decisiones.ts), y cada tramo abre su filtro.
 *   · actividadPorHora()  lo que ha hecho el motor en las últimas 24 h, hora a hora (precios cambiados, Buy Box ganadas y perdidas, fallos).
 *   · actividadPorDia()   lo mismo, día a día (7 días): el balance de ganadas y perdidas.
 *   · tendencia()         el % de Buy Box de hoy frente a hace 7 días y la media del periodo, de la serie diaria (bb_evolucion).
 */
import { tramoDelMapa, type FiltroBB, type TramoMapa } from './decisiones'
import type { FilaBB, PuntoEvolucion } from './tipos-ui'

/* ------------------------------------------------------------------ */
/* El mapa del catálogo                                                 */
/* ------------------------------------------------------------------ */

export { tramoDelMapa, type TramoMapa }

export interface TramoDelMapa {
  id: TramoMapa
  texto: string
  /** Una frase corta: qué significa y qué hacer */
  nota: string
  color: string
  n: number
  /** El filtro de Productos que lo enseña (null = no hay uno exacto) */
  filtro: FiltroBB | null
}

const TRAMOS_MAPA: Array<Omit<TramoDelMapa, 'n'>> = [
  { id: 'nuestra', texto: 'La tenemos', nota: 'La oferta destacada es la nuestra', color: 'var(--ls-e-verde)', filtro: 'nuestra' },
  { id: 'ganable', texto: 'Se gana bajando', nota: 'La tiene otro y se gana sin pasar del margen mínimo', color: 'var(--ls-e-cian)', filtro: 'ganables' },
  { id: 'no_es_precio', texto: 'No es el precio', nota: 'Ya vamos más baratos: gana por Prime o plazo, o nuestra oferta no sale', color: 'var(--ls-e-violeta)', filtro: 'no_es_precio' },
  { id: 'sin_remedio', texto: 'Bajo nuestro suelo', nota: 'Para ganarla habría que perder dinero', color: 'var(--ls-e-rojo)', filtro: 'sin_remedio' },
  { id: 'sin_coste', texto: 'Sin coste', nota: 'La tiene otro y sin coste no hay suelo: el motor no los toca', color: 'var(--ls-e-ambar)', filtro: 'mapa_sin_coste' },
  { id: 'sin_stock', texto: 'Sin stock', nota: 'La tiene otro y no tenemos unidades: sin stock no se puede ganar', color: 'color-mix(in srgb, var(--ls-e-rojo) 35%, var(--ls-t4))', filtro: 'mapa_sin_stock' },
  { id: 'sin_precio', texto: 'Sin precio para ganar', nota: 'La tiene otro y la lectura no trae a qué precio se gana', color: 'var(--ls-t4)', filtro: 'mapa_sin_precio' },
  { id: 'sin_ofertas', texto: 'Amazon no dice de quién es', nota: 'La lectura no trae la oferta destacada: ficha inactiva o suprimida, sin stock en ese país o la Buy Box retirada', color: 'color-mix(in srgb, var(--ls-e-violeta) 30%, var(--ls-t4))', filtro: 'sin_ofertas' },
  { id: 'sin_leer', texto: 'Aún sin leer', nota: 'El motor todavía no ha leído su Buy Box', color: 'var(--ls-sup3)', filtro: null },
]


export interface MapaDelCatalogo {
  tramos: TramoDelMapa[]
  total: number
  /** Los leídos (con la Buy Box leída): la base del % */
  leidos: number
  nuestras: number
  /** % de Buy Box de los leídos (0–100), null sin lecturas */
  pct: number | null
}

/** Cada producto en su tramo. Los tramos vacíos no salen (salvo «La tenemos», que es la referencia) */
export function mapaDelCatalogo(filas: readonly FilaBB[]): MapaDelCatalogo {
  const n = new Map<TramoMapa, number>()
  for (const f of filas) {
    const t = tramoDelMapa(f)
    n.set(t, (n.get(t) ?? 0) + 1)
  }
  const tramos = TRAMOS_MAPA.map((t) => ({ ...t, n: n.get(t.id) ?? 0 })).filter((t) => t.n > 0 || t.id === 'nuestra')
  const sinLeer = n.get('sin_leer') ?? 0
  const nuestras = n.get('nuestra') ?? 0
  const leidos = filas.length - sinLeer
  return { tramos, total: filas.length, leidos, nuestras, pct: leidos > 0 ? (nuestras / leidos) * 100 : null }
}

/* ------------------------------------------------------------------ */
/* Lo que ha hecho el motor                                             */
/* ------------------------------------------------------------------ */

export interface EventoMinimo { tipo: string; at: string }
/** Lo de una hora o un día. `simulado`: los precios que habría cambiado una cuenta en simulación (no se mandan a Amazon) */
export interface Cubeta { clave: string; texto: string; precio: number; simulado: number; gana: number; pierde: number; fallo: number }

const ZONA = 'Europe/Madrid'
const horaDe = (ms: number) => new Intl.DateTimeFormat('es-ES', { timeZone: ZONA, hour: '2-digit', hourCycle: 'h23' }).format(new Date(ms))
export const diaDe = (ms: number) => new Date(ms).toLocaleDateString('sv-SE', { timeZone: ZONA })
const diaCorto = (dia: string) => new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).replace('.', '')

function sumar(c: Cubeta, tipo: string) {
  if (tipo === 'precio') c.precio++
  else if (tipo === 'simulado') c.simulado++
  else if (tipo === 'gana') c.gana++
  else if (tipo === 'pierde') c.pierde++
  else if (tipo === 'fallo') c.fallo++
}

/** Las últimas 24 h, hora a hora, de la más antigua a la de ahora (24 cubetas; la última es la hora en curso) */
export function actividadPorHora(eventos: readonly EventoMinimo[], ahora: number): Cubeta[] {
  const HORA = 3_600_000
  const fin = Math.floor(ahora / HORA) * HORA + HORA // el final de la hora en curso
  const cubetas: Cubeta[] = Array.from({ length: 24 }, (_, i) => {
    const inicio = fin - (24 - i) * HORA
    return { clave: new Date(inicio).toISOString(), texto: horaDe(inicio), precio: 0, simulado: 0, gana: 0, pierde: 0, fallo: 0 }
  })
  for (const e of eventos) {
    const t = Date.parse(e.at)
    if (!Number.isFinite(t) || t >= fin) continue
    const i = 23 - Math.floor((fin - 1 - t) / HORA)
    if (i < 0) continue
    sumar(cubetas[i], e.tipo)
  }
  return cubetas
}

/** Los últimos `dias` días (con hoy), día a día en hora de España */
export function actividadPorDia(eventos: readonly EventoMinimo[], ahora: number, dias = 7): Cubeta[] {
  const claves: string[] = []
  for (let i = dias - 1; i >= 0; i--) {
    const d = diaDe(ahora - i * 86_400_000)
    if (!claves.includes(d)) claves.push(d)
  }
  const cubetas = new Map(claves.map((d) => [d, { clave: d, texto: diaCorto(d), precio: 0, simulado: 0, gana: 0, pierde: 0, fallo: 0 } as Cubeta]))
  for (const e of eventos) {
    const t = Date.parse(e.at)
    if (!Number.isFinite(t)) continue
    const c = cubetas.get(diaDe(t))
    if (c) sumar(c, e.tipo)
  }
  return [...cubetas.values()]
}

export interface Actividad {
  porHora: Cubeta[]
  porDia: Cubeta[]
  /** Totales de las últimas 24 h */
  h24: { precio: number; simulado: number; gana: number; pierde: number; fallo: number }
}

export function actividad(eventos: readonly EventoMinimo[], ahora: number): Actividad {
  const porHora = actividadPorHora(eventos, ahora)
  const h24 = porHora.reduce((a, c) => ({ precio: a.precio + c.precio, simulado: a.simulado + c.simulado, gana: a.gana + c.gana, pierde: a.pierde + c.pierde, fallo: a.fallo + c.fallo }), { precio: 0, simulado: 0, gana: 0, pierde: 0, fallo: 0 })
  return { porHora, porDia: actividadPorDia(eventos, ahora), h24 }
}

/* ------------------------------------------------------------------ */
/* La tendencia del % de Buy Box                                        */
/* ------------------------------------------------------------------ */

export interface Tendencia {
  /** El % del último día con lecturas */
  hoy: number | null
  /** El de hace 7 días (o el más cercano por detrás); null si la serie es más corta */
  hace7: number | null
  /** Puntos de diferencia (hoy − hace 7 días) */
  delta: number | null
  media: number | null
}

export function tendencia(puntos: readonly PuntoEvolucion[]): Tendencia {
  const p = [...puntos].filter((x) => x.lecturas > 0).sort((a, b) => a.dia.localeCompare(b.dia))
  if (p.length === 0) return { hoy: null, hace7: null, delta: null, media: null }
  const ultimo = p[p.length - 1]
  const objetivo = diaDe(Date.parse(`${ultimo.dia}T12:00:00Z`) - 7 * 86_400_000)
  const anteriores = p.filter((x) => x.dia <= objetivo)
  const hace7 = anteriores.length ? anteriores[anteriores.length - 1].pct : null
  const media = p.reduce((a, x) => a + x.pct, 0) / p.length
  return { hoy: ultimo.pct, hace7, delta: hace7 == null ? null : Math.round((ultimo.pct - hace7) * 10) / 10, media: Math.round(media * 10) / 10 }
}

/** Una fila de bb_evolucion (lecturas y ganadas sumadas) o de bb_evolucion_cuota (migración 401: productos y la suma de la parte del día de cada uno) */
export interface FilaEvolucionRpc { dia: string; lecturas?: number | string | null; ganadas?: number | string | null; productos?: number | string | null; cuota?: number | string | null }

/**
 * El % de Buy Box de cada día, para la curva. Dos maneras:
 *   · POR PRODUCTO (bb_evolucion_cuota, migración 401): la media de cada producto de la parte del día que tuvo la Buy Box. Cuadra con el
 *     anillo («la tenemos en X de Y productos»): Shoplamp el 15 dic, 31,2 % frente a un 30 % del anillo.
 *   · POR LECTURAS (bb_evolucion, lo de antes): pesan más los productos que más se leen (los nuestros y los dinámicos, cada minuto), y daba
 *     cifras que no cuadraban con nada (Shoplamp 43,5 %, ShoesF 61,6 % con un 35 % en el anillo). Solo si la 401 aún no está lanzada.
 * `deHoy`: los contadores del día de cada producto (bb_estado, el día de hoy aún no está en bb_serie_dia).
 */
export function serieDeBuyBox(filas: readonly FilaEvolucionRpc[], porProducto: boolean, hoy?: string, deHoy: ReadonlyArray<{ lecturas: number; ganadas: number }> = []): PuntoEvolucion[] {
  const m = new Map<string, { lecturas: number; ganadas: number; productos: number; cuota: number }>()
  const de = (d: string) => {
    const a = m.get(d) ?? { lecturas: 0, ganadas: 0, productos: 0, cuota: 0 }
    m.set(d, a)
    return a
  }
  for (const f of filas) {
    const a = de(String(f.dia).slice(0, 10))
    a.lecturas += Number(f.lecturas) || 0
    a.ganadas += Number(f.ganadas) || 0
    a.productos += Number(f.productos) || 0
    a.cuota += Number(f.cuota) || 0
  }
  const hoyLeidos = deHoy.filter((x) => x.lecturas > 0)
  if (hoy && hoyLeidos.length > 0) {
    m.set(hoy, {
      lecturas: hoyLeidos.reduce((a, x) => a + x.lecturas, 0),
      ganadas: hoyLeidos.reduce((a, x) => a + x.ganadas, 0),
      productos: hoyLeidos.length,
      cuota: hoyLeidos.reduce((a, x) => a + Math.min(1, x.ganadas / x.lecturas), 0),
    })
  }
  const r1 = (x: number) => Math.round(x * 1000) / 10
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dia, x]) => (porProducto
    ? { dia, lecturas: x.productos, ganadas: Math.round(x.cuota), pct: x.productos ? r1(x.cuota / x.productos) : 0, productos: x.productos }
    : { dia, lecturas: x.lecturas, ganadas: x.ganadas, pct: x.lecturas ? r1(x.ganadas / x.lecturas) : 0 }))
}

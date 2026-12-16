/**
 * «HOY» DE UN CLIENTE DE REMESAS (16 dic 2026): las cuentas de la pantalla de entrada de la agencia en cada cliente. PURO: sin base ni red.
 * Lo pinta components/remesas/hoy/HoyCliente.tsx y se prueba en hoy-cliente.prueba.ts.
 *
 *   diasDeStock(l)                 los días que aguanta lo que hay en Amazon + lo que ya va de camino (null = todo el horizonte)
 *   ritmoDe(l)                     lo que vende al día (el previsto si lo hay)
 *   mapaDeRoturas(lineas, L, …)    un punto por referencia que se agota en el horizonte, colocado en su día y en un carril que no pisa a otro
 *   seAcabanPrimero(lineas, n)     las n que se agotan antes (agotadas primero, luego por días), sin las paradas
 *   proximoEnvio(guardados, calc)  el envío que toca preparar: el guardado activo que sale antes, o el que calcula el plan
 *   zonaDeDias(dias, L)            'tarde' (se agota antes de que llegue lo que salga hoy) · 'pedir' (≤ L + 14) · 'bien'
 *   columnaDeSalida(salir, hoy)    la columna de la agenda de todos los clientes: ya · esta semana · la que viene · más adelante
 */

export interface LineaParaHoy {
  sku: string
  asin: string | null
  nombre: string | null
  vendibles: number
  deCamino: number
  coberturaDias: number | null
  coberturaReal?: number | null
  roturaReal?: string | null
  agotadoHasta?: string | null
  fechaRotura: string | null
  cantidad: number
  fuera: string | null
  ritmoPrevisto?: number | null
  ritmo: { base: number | null; previsto: number | null; ventas30: number }
  eurosEnRiesgo: number | null
}

export type ZonaRotura = 'tarde' | 'pedir' | 'bien'

/** Lo que se dibuja de cada referencia en el mapa */
export interface PuntoDeRotura {
  sku: string
  asin: string | null
  nombre: string | null
  /** Días hasta que se agota (0 = ya agotada) */
  dias: number
  carril: number
  ritmo: number
  zona: ZonaRotura
  vendibles: number
  deCamino: number
  agotadoHasta: string | null
}

export const HORIZONTE_MAPA = 60
export const MARGEN_PEDIR = 14
const CARRILES = 6

export function ritmoDe(l: Pick<LineaParaHoy, 'ritmoPrevisto' | 'ritmo'>): number {
  const r = l.ritmoPrevisto ?? l.ritmo.previsto ?? l.ritmo.base ?? 0
  return Number.isFinite(r) && r > 0 ? r : 0
}

/** Días que aguanta: lo que hay en Amazon y lo que ya salió hacia Amazon. Agotada = 0. null = aguanta más que el horizonte del plan */
export function diasDeStock(l: Pick<LineaParaHoy, 'vendibles' | 'coberturaReal' | 'coberturaDias' | 'ritmoPrevisto' | 'ritmo'>): number | null {
  if (l.vendibles <= 0 && ritmoDe(l) > 0) return 0
  const d = l.coberturaReal !== undefined ? l.coberturaReal : l.coberturaDias
  return d == null ? null : Math.max(0, Math.round(d))
}

export function zonaDeDias(dias: number, plazoHastaLaVenta: number): ZonaRotura {
  if (dias < plazoHastaLaVenta) return 'tarde'
  if (dias < plazoHastaLaVenta + MARGEN_PEDIR) return 'pedir'
  return 'bien'
}

/** Las que cuentan: venden y no están fuera por paradas o sin ventas */
const cuenta = (l: LineaParaHoy) => ritmoDe(l) > 0 && l.fuera !== 'parado' && l.fuera !== 'sin_ventas'

/**
 * Los puntos del mapa de roturas. El carril se elige para que dos puntos cercanos no se pisen: el primer carril cuyo último punto queda a
 * más de `separacion` días; si no cabe en ninguno, el que lo tiene más lejos. Las agotadas (día 0) van aparte (`agotadas`).
 */
export function mapaDeRoturas(
  lineas: readonly LineaParaHoy[],
  plazoHastaLaVenta: number,
  opciones: { horizonte?: number; separacion?: number; carriles?: number } = {},
): { puntos: PuntoDeRotura[]; agotadas: PuntoDeRotura[]; fuera: number } {
  const horizonte = opciones.horizonte ?? HORIZONTE_MAPA
  const separacion = opciones.separacion ?? horizonte / 34
  const nCarriles = Math.max(1, opciones.carriles ?? CARRILES)
  const todos: PuntoDeRotura[] = []
  let fuera = 0
  for (const l of lineas) {
    if (!cuenta(l)) continue
    const dias = diasDeStock(l)
    if (dias == null || dias > horizonte) {
      fuera++
      continue
    }
    todos.push({
      sku: l.sku,
      asin: l.asin,
      nombre: l.nombre,
      dias,
      carril: 0,
      ritmo: ritmoDe(l),
      zona: zonaDeDias(dias, plazoHastaLaVenta),
      vendibles: l.vendibles,
      deCamino: l.deCamino,
      agotadoHasta: l.agotadoHasta ?? null,
    })
  }
  const agotadas = todos.filter((p) => p.dias === 0).sort((a, b) => b.ritmo - a.ritmo)
  const puntos = todos.filter((p) => p.dias > 0).sort((a, b) => a.dias - b.dias || b.ritmo - a.ritmo)
  const ultimo: number[] = new Array(nCarriles).fill(Number.NEGATIVE_INFINITY)
  for (const p of puntos) {
    let elegido = ultimo.findIndex((x) => p.dias - x >= separacion)
    if (elegido < 0) elegido = ultimo.indexOf(Math.min(...ultimo))
    p.carril = elegido
    ultimo[elegido] = p.dias
  }
  return { puntos, agotadas, fuera }
}

/** Las que se agotan antes: agotadas primero (las que más venden delante), luego por días y por ritmo */
export function seAcabanPrimero<T extends LineaParaHoy>(lineas: readonly T[], n = 8): Array<T & { dias: number; ritmoDia: number }> {
  return lineas
    .filter(cuenta)
    .map((l) => ({ ...l, dias: diasDeStock(l), ritmoDia: ritmoDe(l) }))
    .filter((l): l is T & { dias: number; ritmoDia: number } => l.dias != null)
    .sort((a, b) => a.dias - b.dias || b.ritmoDia - a.ritmoDia)
    .slice(0, n)
}

export interface EnvioParaHoy {
  id: string | null
  salirAntesDe: string
  aLaVenta: string | null
  unidades: number
  referencias: number
  cajas: number | null
  eurosEnRiesgo: number | null
  prioridad: string
  estado: string | null
  porque: string[]
}

const ACTIVOS = ['nuevo', 'hablado', 'esperando_cliente', 'en_preparacion']

/** El envío que toca: el guardado ACTIVO que sale antes; si no hay ninguno, el primero que calcula el plan (sin id: no se puede abrir) */
export function proximoEnvio(
  guardados: ReadonlyArray<{ id: string; estado: string; salirAntesDe: string; aLaVenta: string | null; unidades: number; cajasEstimadas: number | null; eurosEnRiesgo: number | null; prioridad: string; porque: string[]; lineas: ReadonlyArray<unknown> }>,
  calculados: ReadonlyArray<{ salirAntesDe: string; aLaVenta: string; unidades: number; cajasEstimadas: number | null; eurosEnRiesgo: number | null; prioridad: string; porque: string[]; lineas: ReadonlyArray<unknown> }>,
): EnvioParaHoy | null {
  const g = guardados.filter((e) => ACTIVOS.includes(e.estado) && e.unidades > 0).sort((a, b) => a.salirAntesDe.localeCompare(b.salirAntesDe))[0]
  if (g) {
    return { id: g.id, salirAntesDe: g.salirAntesDe, aLaVenta: g.aLaVenta, unidades: g.unidades, referencias: g.lineas.length, cajas: g.cajasEstimadas, eurosEnRiesgo: g.eurosEnRiesgo, prioridad: g.prioridad, estado: g.estado, porque: g.porque }
  }
  const c = calculados.filter((e) => e.unidades > 0).sort((a, b) => a.salirAntesDe.localeCompare(b.salirAntesDe))[0]
  if (!c) return null
  return { id: null, salirAntesDe: c.salirAntesDe, aLaVenta: c.aLaVenta, unidades: c.unidades, referencias: c.lineas.length, cajas: c.cajasEstimadas, eurosEnRiesgo: c.eurosEnRiesgo, prioridad: c.prioridad, estado: null, porque: c.porque }
}

/** Ventas por día en semanas (lunes a domingo no: bloques de 7 desde el final, para que la última barra sea la semana que acaba hoy) */
export function ventasPorSemana(porDia: ReadonlyArray<{ fecha: string; vendidas: number }>, semanas = 12): Array<{ desde: string; hasta: string; vendidas: number }> {
  const out: Array<{ desde: string; hasta: string; vendidas: number }> = []
  for (let i = porDia.length; i > 0 && out.length < semanas; i -= 7) {
    const trozo = porDia.slice(Math.max(0, i - 7), i)
    if (trozo.length < 7) break
    out.unshift({ desde: trozo[0].fecha, hasta: trozo[trozo.length - 1].fecha, vendidas: trozo.reduce((s, d) => s + (d.vendidas || 0), 0) })
  }
  return out
}

/* ------------------------------------------------------------------ */
/* La agenda de todos los clientes (la portada de «Cliente»)          */
/* ------------------------------------------------------------------ */

export interface SalidaDeAgenda {
  clienteId: string
  nombre: string
  emoji: string | null
  envioId: string
  salirAntesDe: string
  /** Días de hoy a la salida (negativo = va tarde) */
  dias: number
  unidades: number
}

export interface LlegadaDeAgenda {
  clienteId: string
  nombre: string
  emoji: string | null
  remesaId: string
  envio: string
  llegadaPrevista: string | null
  dias: number | null
  unidades: number
  recibidas: number
  dudoso: boolean
}

export interface AgendaRemesas {
  salidas: SalidaDeAgenda[]
  llegadas: LlegadaDeAgenda[]
}

export type ColumnaAgenda = 'ya' | 'semana' | 'siguiente' | 'despues'

const aDia = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))

/** Ya (hoy o tarde) · esta semana (hasta el domingo) · la semana que viene · más adelante */
export function columnaDeSalida(salirAntesDe: string, hoy: string): ColumnaAgenda {
  const dias = Math.round((aDia(salirAntesDe) - aDia(hoy)) / 86_400_000)
  if (dias <= 0) return 'ya'
  const diaSemana = new Date(aDia(hoy)).getUTCDay() // 0 domingo
  const hastaDomingo = diaSemana === 0 ? 0 : 7 - diaSemana
  if (dias <= hastaDomingo) return 'semana'
  if (dias <= hastaDomingo + 7) return 'siguiente'
  return 'despues'
}

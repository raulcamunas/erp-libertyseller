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

/**
 * CÓMO REPARTE EL PLAN LO QUE HAY QUE MANDAR: todos sus envíos, no solo el primero. «Hoy» enseñaba el primero (852 ud) y «Reponer» el total
 * (1.950): dos números distintos para la misma pregunta (Creative Toys, 16 dic 2026). Los productos se cuentan una vez aunque vayan en dos envíos.
 */
export function repartoDelPlan(
  calculados: ReadonlyArray<{ salirAntesDe: string; unidades: number; lineas: ReadonlyArray<{ sku: string }> }>
): { unidades: number; productos: number; envios: Array<{ salirAntesDe: string; unidades: number; productos: number }> } | null {
  const envios = calculados.filter((e) => e.unidades > 0).sort((a, b) => a.salirAntesDe.localeCompare(b.salirAntesDe))
  if (envios.length === 0) return null
  const skus = new Set<string>()
  for (const e of envios) for (const l of e.lineas) skus.add(l.sku)
  return {
    unidades: envios.reduce((s, e) => s + e.unidades, 0),
    productos: skus.size,
    envios: envios.map((e) => ({ salirAntesDe: e.salirAntesDe, unidades: e.unidades, productos: e.lineas.length })),
  }
}

/** Los envíos que no llegan (el plan los marca dudosos: mucho tiempo de camino sin que Amazon reciba nada), el más viejo primero */
export function enviosQueNoLlegan(
  enCamino: ReadonlyArray<{ remesaId: string; nombre: string; referenciaEnvio: string | null; fechaEnvio: string | null; unidades: number; recibidas: number; dudoso: boolean }>,
  hoy: string
): Array<{ remesaId: string; nombre: string; referencia: string | null; fechaEnvio: string | null; dias: number | null; faltan: number }> {
  return enCamino
    .filter((e) => e.dudoso)
    .map((e) => ({
      remesaId: e.remesaId,
      nombre: e.nombre,
      referencia: e.referenciaEnvio,
      fechaEnvio: e.fechaEnvio,
      dias: e.fechaEnvio ? entre(e.fechaEnvio, hoy) : null,
      faltan: Math.max(0, e.unidades - e.recibidas),
    }))
    .sort((a, b) => (b.dias ?? 0) - (a.dias ?? 0))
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
  /** Cuándo salió (para saber si va tarde: el plan deja la llegada en «hoy» cuando ya pasó). Puede faltar en datos viejos */
  fechaEnvio?: string | null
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

/* ------------------------------------------------------------------ */
/* Rediseño del 16 dic 2026 (noche): envíos legibles, retrasos, hitos y curva de ventas                                               */
/* ------------------------------------------------------------------ */

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic']
const diaMes = (iso: string) => `${Number(iso.slice(8, 10))} ${MESES[Number(iso.slice(5, 7)) - 1] ?? ''}`.trim()
const entre = (desde: string, hasta: string) => Math.round((aDia(hasta) - aDia(desde)) / 86_400_000)
const masDias = (iso: string, n: number) => new Date(aDia(iso) + n * 86_400_000).toISOString().slice(0, 10)

/**
 * EL NOMBRE DE UN ENVÍO, PARA PERSONAS. Los que crea Seller Central llegan como «FBA STA (23/11/2026 18:49)-XVL1»: se lee «Envío del 23 nov»
 * y el resto («XVL1») queda como código pequeño. Sin nombre, la fecha de salida.
 */
export function nombreDeEnvio(nombre: string | null | undefined, fechaEnvio: string | null | undefined): { titulo: string; codigo: string | null } {
  const n = (nombre ?? '').trim()
  const sta = n.match(/^FBA\s*STA\s*\((\d{1,2})\/(\d{1,2})\/(\d{4})[^)]*\)\s*-?\s*(.*)$/i)
  if (sta) {
    const iso = `${sta[3]}-${sta[2].padStart(2, '0')}-${sta[1].padStart(2, '0')}`
    return { titulo: `Envío del ${diaMes(iso)}`, codigo: sta[4]?.trim() || null }
  }
  if (!n || /^env[ií]o sin nombre$/i.test(n)) {
    return { titulo: fechaEnvio ? `Envío del ${diaMes(fechaEnvio.slice(0, 10))}` : 'Envío sin nombre', codigo: null }
  }
  return { titulo: n, codigo: null }
}

export interface LlegadaDeEnvio {
  texto: string
  tono: 'azul' | 'ambar' | 'rojo' | 'verde'
  /** Días de retraso sobre lo normal (0 = a tiempo) */
  retraso: number
}

/**
 * CUÁNDO LLEGA (O SI VA TARDE). El plan deja la llegada prevista en «hoy» cuando ya se ha pasado, así que «Llega hoy» salía en envíos que
 * salieron hace 23 días sin recibir nada. Lo normal es tardar transporte + recepción desde que sale: si se pasa (con 2 días de cortesía) y
 * todavía no ha llegado todo, va con retraso (rojo con más de una semana).
 */
export function llegadaDeEnvio(
  e: { fechaEnvio: string | null; llegadaPrevista: string | null; unidades: number; recibidas: number },
  hoy: string,
  plazo: { transporte: number; recepcion: number },
): LlegadaDeEnvio {
  if (e.unidades > 0 && e.recibidas >= e.unidades) return { texto: 'Recibido entero', tono: 'verde', retraso: 0 }
  // Casi entero (≥ 97 %): lo que queda suele ser un descuadre o algo que reclamar, no un envío que llega tarde
  if (e.unidades > 0 && e.recibidas >= e.unidades * 0.97) {
    const faltan = e.unidades - e.recibidas
    return { texto: `Recibido · faltan ${faltan} ud${faltan === 1 ? '' : 's'}.`, tono: 'ambar', retraso: 0 }
  }
  const salio = e.fechaEnvio ? entre(e.fechaEnvio.slice(0, 10), hoy) : null
  const normal = Math.max(1, plazo.transporte + plazo.recepcion)
  const d = e.llegadaPrevista ? entre(hoy, e.llegadaPrevista.slice(0, 10)) : null
  const retraso = Math.max(salio != null ? salio - normal : 0, d != null && d < 0 ? -d : 0)
  if (retraso > 2) {
    const tono = retraso > 7 ? 'rojo' : 'ambar'
    if (e.recibidas > 0) return { texto: `Recibiendo con ${retraso} d de retraso`, tono, retraso }
    return { texto: salio != null ? `Va tarde · salió hace ${salio} d` : `Va ${retraso} d tarde`, tono, retraso }
  }
  if (e.recibidas > 0) return { texto: 'Recibiendo', tono: 'azul', retraso: 0 }
  if (d == null) return { texto: 'Sin fecha de llegada', tono: 'azul', retraso: 0 }
  if (d <= 0) return { texto: 'Llega hoy', tono: 'azul', retraso: 0 }
  if (d === 1) return { texto: 'Llega mañana', tono: 'azul', retraso: 0 }
  return { texto: `Llega en ${d} d`, tono: 'azul', retraso: 0 }
}

export type ClaveHito = 'avisar' | 'salir' | 'llegar' | 'venta'
export interface HitoDeEnvio {
  clave: ClaveHito
  texto: string
  fecha: string
  /** Días desde hoy (negativo = ya pasó) */
  dias: number
}

/**
 * EL VIAJE DEL SIGUIENTE ENVÍO, POR HITOS: avisar al cliente (salir − preparación), salir del almacén, llegar a Amazon (salir + transporte) y
 * estar a la venta (la del plan, o salir + transporte + recepción). Se pinta como una línea con «hoy» encima.
 */
export function hitosDelEnvio(
  salirAntesDe: string,
  aLaVenta: string | null,
  plazo: { preparacion: number; transporte: number; recepcion: number },
  hoy: string,
): HitoDeEnvio[] {
  const llegar = masDias(salirAntesDe, Math.max(0, plazo.transporte))
  const venta = aLaVenta && aLaVenta >= llegar ? aLaVenta : masDias(llegar, Math.max(0, plazo.recepcion))
  const hitos: Array<Omit<HitoDeEnvio, 'dias'>> = [
    ...(plazo.preparacion > 0 ? [{ clave: 'avisar' as const, texto: 'Avisar al cliente', fecha: masDias(salirAntesDe, -plazo.preparacion) }] : []),
    { clave: 'salir', texto: 'Sale del almacén', fecha: salirAntesDe },
    { clave: 'llegar', texto: 'Llega a Amazon', fecha: llegar },
    { clave: 'venta', texto: 'A la venta', fecha: venta },
  ]
  return hitos.map((h) => ({ ...h, dias: entre(hoy, h.fecha) }))
}

/** Media móvil de n días (los primeros días, con los que haya) */
export function mediaMovilDias(valores: readonly number[], n = 7): number[] {
  return valores.map((_, i) => {
    const desde = Math.max(0, i - n + 1)
    let s = 0
    for (let j = desde; j <= i; j++) s += valores[j] ?? 0
    return s / (i - desde + 1)
  })
}

/** Ventas de los últimos `dias` frente a los `dias` anteriores (null si no hay nada antes con qué comparar) */
export function ventasFrenteAntes(porDia: ReadonlyArray<{ fecha: string; vendidas: number }>, dias = 30): { ahora: number; antes: number | null; cambio: number | null } {
  const orden = [...porDia].sort((a, b) => a.fecha.localeCompare(b.fecha))
  const ahora = orden.slice(-dias).reduce((s, d) => s + d.vendidas, 0)
  const previos = orden.slice(-2 * dias, -dias)
  if (previos.length < Math.ceil(dias * 0.8)) return { ahora, antes: null, cambio: null }
  const antes = previos.reduce((s, d) => s + d.vendidas, 0)
  return { ahora, antes, cambio: antes > 0 ? Math.round(((ahora - antes) / antes) * 100) : null }
}

/**
 * Una curva suave que no se pasa de los puntos (monótona, Fritsch–Carlson) como `d` de un <path>. Para las gráficas en SVG propio: una curva
 * de Bézier normal se iba por debajo de cero entre dos días seguidos sin ventas.
 */
export function curvaSuave(puntos: ReadonlyArray<readonly [number, number]>): string {
  const n = puntos.length
  if (n === 0) return ''
  if (n === 1) return `M${puntos[0][0]},${puntos[0][1]}`
  const dx: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(puntos[i + 1][0] - puntos[i][0])
    m.push(dx[i] === 0 ? 0 : (puntos[i + 1][1] - puntos[i][1]) / dx[i])
  }
  const t: number[] = [m[0]]
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2)
  t.push(m[n - 2])
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) {
      t[i] = 0
      t[i + 1] = 0
      continue
    }
    const a = t[i] / m[i]
    const b = t[i + 1] / m[i]
    const h = a * a + b * b
    if (h > 9) {
      const k = 3 / Math.sqrt(h)
      t[i] = k * a * m[i]
      t[i + 1] = k * b * m[i]
    }
  }
  const r = (v: number) => Math.round(v * 100) / 100
  let d = `M${r(puntos[0][0])},${r(puntos[0][1])}`
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = puntos[i]
    const [x1, y1] = puntos[i + 1]
    const h = dx[i] / 3
    d += ` C${r(x0 + h)},${r(y0 + t[i] * h)} ${r(x1 - h)},${r(y1 - t[i + 1] * h)} ${r(x1)},${r(y1)}`
  }
  return d
}

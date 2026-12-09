import { ErrorDeHerramienta } from '../protocolo'
import { IVA_DE_PAIS, periodosDe, rangoAComparar, sumarDias, totalizar, variacion, type Comparar, type FilaPanel, type Iva, type Periodo, type Rango, type Totales } from '@/lib/ventas/panel'
import { marketplaceLabel } from '@/lib/types/amazon'
import type { AjustesCuenta } from '@/lib/ventas/ajustes'

/**
 * EL SELLERBOARD PARA CLAUDE · LO PURO (se prueba en calculos.prueba.ts sin base de datos).
 *
 * Nada de esto recalcula el beneficio: lo hace `totalizar` (lib/ventas/panel.ts), la MISMA función que pinta las baldosas, el P&L, el gráfico y la tabla de
 * productos del ERP. Aquí solo se elige la cuenta, se traducen los periodos con nombre a fechas (con las mismas reglas que la pantalla), se agrupa por
 * producto como la tabla y se cuenta el resultado con nombres que se entienden en un chat.
 */

/* ------------------------------------------------------------------ */
/* La cuenta                                                           */
/* ------------------------------------------------------------------ */

export interface CuentaElegible {
  id: string
  nombre: string
  cliente: string | null
}

/** Minúsculas, sin acentos y solo letras y cifras: «Pórtico Global-Brands» → «porticoglobalbrands» */
export const plano = (t: string): string =>
  t
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * La cuenta del Sellerboard que se pide, por su id, por el nombre de la cuenta de Amazon o por el del cliente (o su slug: «shoesf», «portico»). Primero lo
 * exacto y luego lo que lo contiene. Si casan varias, falla con la lista: un cliente puede tener dos cuentas (Europa y Norteamérica) y no se elige por él.
 */
export function elegirCuenta<C extends CuentaElegible>(cuentas: readonly C[], consulta: string): C {
  const q = consulta.trim()
  const lista = () => cuentas.map((c) => `«${c.cliente ?? c.nombre}» (cuenta «${c.nombre}»)`).join(', ')
  if (UUID.test(q)) {
    const c = cuentas.find((x) => x.id === q)
    if (c) return c
  }
  const p = plano(q)
  if (!p) throw new ErrorDeHerramienta(`Falta la cuenta. Las del Sellerboard: ${lista()}.`)
  const exactas = cuentas.filter((c) => plano(c.nombre) === p || (c.cliente != null && plano(c.cliente) === p))
  // «portico llc» también encuentra al cliente «Portico»: lo pedido contiene su nombre (si el nombre tiene al menos 4 letras, para que «yo» no case con todo)
  const contiene = (nombre: string | null) => {
    const x = nombre == null ? '' : plano(nombre)
    return x !== '' && (x.includes(p) || (x.length >= 4 && p.includes(x)))
  }
  const candidatas = exactas.length ? exactas : cuentas.filter((c) => contiene(c.nombre) || contiene(c.cliente))
  if (candidatas.length === 1) return candidatas[0]
  if (candidatas.length > 1) {
    throw new ErrorDeHerramienta(`«${q}» casa con varias cuentas: ${candidatas.map((c) => `«${c.nombre}» (id ${c.id})`).join(', ')}. Pasa el nombre exacto de la cuenta o su id.`)
  }
  throw new ErrorDeHerramienta(`No hay ninguna cuenta en el Sellerboard que se llame «${q}». Las que hay: ${lista()}.`)
}

/* ------------------------------------------------------------------ */
/* Los periodos                                                        */
/* ------------------------------------------------------------------ */

export const PERIODOS = [
  'hoy',
  'ayer',
  'ultimos_7_dias',
  'ultimos_14_dias',
  'ultimos_30_dias',
  'este_mes',
  'pronostico_del_mes',
  'mes_pasado',
  'hace_2_meses',
  'hace_3_meses',
  'este_trimestre',
  'trimestre_pasado',
  'este_anio',
  'anio_pasado',
  'ultimos_12_meses',
] as const
export type NombreDePeriodo = (typeof PERIODOS)[number]

export const COMPARACIONES = ['periodo_anterior', 'mismo_periodo_del_anio_pasado', 'no'] as const
export type Comparacion = (typeof COMPARACIONES)[number]
const COMPARAR: Record<Comparacion, Comparar> = { periodo_anterior: 'anterior', mismo_periodo_del_anio_pasado: 'anio', no: 'no' }

/** El rango más largo que se deja pedir de una vez (dos años y un día: lo que guarda el historial) */
export const DIAS_MAX = 732

const inicioDeMes = (dia: string, menos = 0) => {
  const d = new Date(`${dia}T00:00:00Z`)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - menos, 1)).toISOString().slice(0, 10)
}
const finDeMes = (dia: string, menos = 0) => {
  const d = new Date(`${dia}T00:00:00Z`)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - menos + 1, 0)).toISOString().slice(0, 10)
}
const FECHA = /^\d{4}-\d{2}-\d{2}$/
const fechaValida = (x: string) => FECHA.test(x) && new Date(`${x}T00:00:00Z`).toISOString().slice(0, 10) === x
export const diasDe = (r: Rango) => Math.round((Date.parse(`${r.hasta}T00:00:00Z`) - Date.parse(`${r.desde}T00:00:00Z`)) / 86_400_000) + 1

/**
 * El periodo pedido: uno con nombre o `desde`/`hasta` (días de Madrid, como el panel). El `id` es el que usa la pantalla para decidir con qué se compara
 * («Este mes» con los mismos días del mes anterior; un mes entero, con el mes anterior entero), así que la comparación sale igual que en el ERP.
 */
export function resolverPeriodo(
  pedido: { periodo?: string; desde?: string; hasta?: string },
  hoy: string,
  fraccion: number,
  porDefecto: NombreDePeriodo,
): Periodo {
  if (pedido.desde || pedido.hasta) {
    if (pedido.periodo) throw new ErrorDeHerramienta('Pasa `periodo` o `desde`/`hasta`, no los dos.')
    const desde = pedido.desde ?? ''
    const hasta = pedido.hasta ?? hoy
    if (!fechaValida(desde)) throw new ErrorDeHerramienta('«desde» tiene que ser una fecha AAAA-MM-DD.')
    if (!fechaValida(hasta)) throw new ErrorDeHerramienta('«hasta» tiene que ser una fecha AAAA-MM-DD.')
    if (desde > hasta) throw new ErrorDeHerramienta('«desde» va después de «hasta».')
    if (diasDe({ desde, hasta }) > DIAS_MAX) throw new ErrorDeHerramienta(`Como mucho ${DIAS_MAX} días de una vez (dos años). Para series largas usa ventas_evolucion por meses.`)
    // Un mes entero escrito a mano se compara como el mes entero de la pantalla
    return { id: 'rango', titulo: `Del ${desde} al ${hasta}`, desde, hasta }
  }
  const nombre = (pedido.periodo ?? porDefecto) as NombreDePeriodo
  if (!(PERIODOS as readonly string[]).includes(nombre)) throw new ErrorDeHerramienta(`«periodo» tiene que ser uno de: ${PERIODOS.join(', ')}.`)
  const d = new Date(`${hoy}T00:00:00Z`)
  const trimestre = (n: number): Rango => {
    const q = Math.floor(d.getUTCMonth() / 3) - n
    const desde = new Date(Date.UTC(d.getUTCFullYear(), q * 3, 1)).toISOString().slice(0, 10)
    return { desde, hasta: n === 0 ? hoy : new Date(Date.UTC(d.getUTCFullYear(), q * 3 + 3, 0)).toISOString().slice(0, 10) }
  }
  switch (nombre) {
    case 'hoy':
      return { id: 'hoy', titulo: 'Hoy', desde: hoy, hasta: hoy }
    case 'ayer':
      return { id: 'ayer', titulo: 'Ayer', desde: sumarDias(hoy, -1), hasta: sumarDias(hoy, -1) }
    case 'ultimos_7_dias':
      return { id: '7', titulo: 'Últimos 7 días', desde: sumarDias(hoy, -6), hasta: hoy }
    case 'ultimos_14_dias':
      return { id: '14', titulo: 'Últimos 14 días', desde: sumarDias(hoy, -13), hasta: hoy }
    case 'ultimos_30_dias':
      return { id: '30', titulo: 'Últimos 30 días', desde: sumarDias(hoy, -29), hasta: hoy }
    case 'este_mes':
      return { id: 'mes', titulo: 'Este mes', desde: inicioDeMes(hoy), hasta: hoy }
    case 'pronostico_del_mes':
      // El de la baldosa «Este mes (pronóstico)»: lo que va de mes al ritmo de los días transcurridos
      return periodosDe('clasica', hoy, fraccion).find((p) => p.id === 'pronostico') as Periodo
    case 'mes_pasado':
      return { id: 'pasado', titulo: 'El mes pasado', desde: inicioDeMes(hoy, 1), hasta: finDeMes(hoy, 1) }
    case 'hace_2_meses':
      return { id: 'm2', titulo: 'Hace 2 meses', desde: inicioDeMes(hoy, 2), hasta: finDeMes(hoy, 2) }
    case 'hace_3_meses':
      return { id: 'm3', titulo: 'Hace 3 meses', desde: inicioDeMes(hoy, 3), hasta: finDeMes(hoy, 3) }
    case 'este_trimestre':
      return { id: 'q0', titulo: 'Este trimestre', ...trimestre(0) }
    case 'trimestre_pasado':
      return { id: 'q1', titulo: 'El trimestre pasado', ...trimestre(1) }
    case 'este_anio':
      return { id: 'anio', titulo: 'Este año', desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy }
    case 'anio_pasado': {
      const a = Number(hoy.slice(0, 4)) - 1
      return { id: 'anio1', titulo: `${a}`, desde: `${a}-01-01`, hasta: `${a}-12-31` }
    }
    case 'ultimos_12_meses':
      return { id: '365', titulo: 'Últimos 12 meses', desde: sumarDias(hoy, -364), hasta: hoy }
  }
}

/** El rango con el que se compara (el de la pantalla). null = sin comparación */
export function rangoDeComparacion(p: Periodo, como: Comparacion): Rango | null {
  return rangoAComparar(p, COMPARAR[como])
}

/* ------------------------------------------------------------------ */
/* El dinero                                                           */
/* ------------------------------------------------------------------ */

/**
 * Las cifras del Sellerboard están en EUROS: cada venta se pasa a euros el día que se lee de Amazon. Se pueden enseñar en otra moneda con el cambio DE HOY
 * (lo mismo que «Habilitar el cambio de moneda en el panel» de la Configuración): no es lo que valía cada día, y la respuesta lo dice.
 */
export function factorDeMoneda(moneda: string, porEuro: Readonly<Record<string, number>>): number {
  if (moneda === 'EUR') return 1
  const f = porEuro[moneda]
  if (!f || !Number.isFinite(f) || f <= 0) throw new ErrorDeHerramienta(`No tengo el cambio de ${moneda}. Las monedas que hay: EUR, ${Object.keys(porEuro).filter((m) => m !== 'EUR').sort().join(', ')}.`)
  return f
}

const r2 = (n: number) => Math.round(n * 100) / 100
const pct = (x: number | null) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 1000) / 10)

/** Las tarifas de la cuenta que van dentro de «otras», separadas (migración 354): con el IVA quitado igual que `totalizar` */
export function tarifasDeLaCuenta(filas: readonly FilaPanel[], iva: Iva): { envios_a_amazon: number; almacenamiento: number; suscripcion: number } {
  const aj: Partial<AjustesCuenta> = typeof iva === 'number' ? {} : iva
  const p = Math.max(0, typeof iva === 'number' ? iva : iva.pct)
  const quitar = 1 / (1 + p / 100)
  const factor = (dia: string) => (aj.tarifasConIva === false || (aj.tarifasIvaDesde && dia < aj.tarifasIvaDesde) ? 1 : quitar)
  let entrante = 0
  let almacenamiento = 0
  let suscripcion = 0
  for (const f of filas) {
    const k = factor(f.dia)
    if (!aj.ignorarEntrantes) entrante += (f.entrante ?? 0) * k
    almacenamiento += (f.almacenamiento ?? 0) * k
    suscripcion += (f.suscripcion ?? 0) * k
  }
  return { envios_a_amazon: r2(entrante), almacenamiento: r2(almacenamiento), suscripcion: r2(suscripcion) }
}

/**
 * El desglose de unos totales como lo enseña el Sellerboard: CADA PARTIDA CON EL SIGNO CON QUE SUMA A LA GANANCIA (lo que cuesta, en negativo), de modo
 * que ventas + todas las partidas = ganancia neta. `f` = factor de moneda.
 */
export function desglose(t: Totales, f = 1, cuenta?: { envios_a_amazon: number; almacenamiento: number; suscripcion: number }) {
  const m = (x: number) => r2(x * f)
  const otrasDeProducto = cuenta ? t.otras - cuenta.envios_a_amazon - cuenta.almacenamiento - cuenta.suscripcion : null
  return {
    ventas: m(t.ventas),
    unidades: t.unidades,
    pedidos: t.pedidos,
    unidades_reembolsadas: t.reembolsos,
    promociones: m(-t.promo),
    tarifas_de_amazon: {
      total: m(t.tarifas),
      comision_de_venta: m(t.referral),
      logistica_fba: m(t.fba),
      otras: m(t.otras),
      ...(cuenta
        ? {
            de_las_otras: {
              envios_a_amazon: m(cuenta.envios_a_amazon),
              almacenamiento: m(cuenta.almacenamiento),
              suscripcion: m(cuenta.suscripcion),
              resto: m(otrasDeProducto ?? 0),
            },
          }
        : {}),
      ...(t.estimadas ? { de_ellas_estimadas_porque_amazon_aun_no_las_ha_cobrado: m(t.estimadas) } : {}),
    },
    coste_de_los_reembolsos: {
      total: m(t.costeReembolso),
      devuelto_al_comprador: m(-t.reembolsado),
      valor_de_lo_que_vuelve_al_stock: m(t.valorDevuelto),
    },
    publicidad: m(-t.publicidad),
    iva: m(-t.iva),
    coste_de_los_productos: m(-t.cogs),
    // Unidades que Amazon pierde (o que no recibe de un envío) y su coste; en negativo, las que aparecen después (se recupera el coste)
    inventario_perdido_o_recuperado: t.unidadesPerdidasEntrada ? { unidades: t.unidadesPerdidasEntrada, efecto: m(-t.perdidasEntrada) } : null,
    envio_fbm: t.envio ? m(-t.envio) : 0,
    preparacion_fbm: t.pickpack ? m(-t.pickpack) : 0,
    ajustes_y_reembolsos_de_amazon: m(t.ajustes),
    ganancia_neta: m(t.neto),
    pago_estimado_de_amazon: m(t.pago),
    margen_pct: pct(t.margen),
    roi_pct: pct(t.roi),
    tacos_pct: pct(t.tacos),
    tasa_de_reembolso_pct: pct(t.tasaReembolso),
    precio_medio: t.precioMedio == null ? null : m(t.precioMedio),
    ventas_por_publicidad: m(t.ventasPpc),
    unidades_por_publicidad: t.unidadesPpc,
    unidades_sin_coste_puesto: t.unidadesSinCoste,
  }
}

/** Las cifras clave y su variación contra la comparación (en %) */
export function variaciones(t: Totales, c: Totales | null) {
  if (!c) return null
  const v = (a: number, b: number) => pct(variacion(a, b))
  return {
    ventas: v(t.ventas, c.ventas),
    unidades: v(t.unidades, c.unidades),
    pedidos: v(t.pedidos, c.pedidos),
    publicidad: v(t.publicidad, c.publicidad),
    ganancia_neta: v(t.neto, c.neto),
    unidades_reembolsadas: v(t.reembolsos, c.reembolsos),
  }
}

/** Lo justo de unos totales para una fila de una tabla (todas las cuentas, un producto, un mes) */
export function cifrasClave(t: Totales, f = 1) {
  const m = (x: number) => r2(x * f)
  return {
    ventas: m(t.ventas),
    unidades: t.unidades,
    pedidos: t.pedidos,
    unidades_reembolsadas: t.reembolsos,
    publicidad: m(t.publicidad),
    tarifas_de_amazon: m(t.tarifas),
    coste_de_los_productos: m(t.cogs),
    ganancia_neta: m(t.neto),
    margen_pct: pct(t.margen),
    tacos_pct: pct(t.tacos),
  }
}

/* ------------------------------------------------------------------ */
/* Por producto (la tabla de productos del Sellerboard)                */
/* ------------------------------------------------------------------ */

export interface GrupoDeProducto {
  clave: string
  sku: string
  asin: string | null
  titulo: string | null
  /** Los países donde ha vendido, el que más primero */
  paises: string[]
  skus: string[]
  filas: FilaPanel[]
  t: Totales
}

/**
 * Como la tabla de productos (components/ventas/piezas.tsx): UNA fila por SKU con todos sus países (o una por ASIN), sin las filas de la cuenta (sin SKU:
 * suscripción, almacenamiento, envíos a Amazon), que no son de ningún producto.
 */
export function porProducto(
  filas: readonly FilaPanel[],
  iva: Iva,
  costes: Readonly<Record<string, number>>,
  titulos: Readonly<Record<string, { titulo: string | null; asin: string | null }>>,
  agrupar: 'sku' | 'asin' = 'sku',
): GrupoDeProducto[] {
  const por = new Map<string, FilaPanel[]>()
  for (const f of filas) {
    if (!f.sku) continue
    const k = agrupar === 'asin' ? (f.asin ?? titulos[f.sku]?.asin ?? f.sku) : f.sku
    const g = por.get(k)
    if (g) g.push(f)
    else por.set(k, [f])
  }
  return [...por.entries()].map(([clave, fs]) => {
    const porPais = new Map<string, number>()
    for (const f of fs) porPais.set(f.mkt, (porPais.get(f.mkt) ?? 0) + f.unidades)
    const sku = fs[0].sku
    const skus = [...new Set(fs.map((f) => f.sku))]
    return {
      clave,
      sku,
      asin: fs.find((f) => f.asin)?.asin ?? titulos[sku]?.asin ?? null,
      titulo: titulos[sku]?.titulo ?? null,
      paises: [...porPais.entries()].sort((a, b) => b[1] - a[1]).map(([m]) => m),
      skus,
      filas: fs,
      t: totalizar(fs, iva, costes),
    }
  })
}

export const ORDENES = ['ventas', 'ganancia_neta', 'peor_ganancia_neta', 'unidades', 'margen', 'publicidad', 'reembolsos'] as const
export type Orden = (typeof ORDENES)[number]

export function ordenarProductos(lista: GrupoDeProducto[], orden: Orden): GrupoDeProducto[] {
  const clave: Record<Orden, (g: GrupoDeProducto) => number> = {
    ventas: (g) => -g.t.ventas,
    ganancia_neta: (g) => -g.t.neto,
    peor_ganancia_neta: (g) => g.t.neto,
    unidades: (g) => -g.t.unidades,
    margen: (g) => -(g.t.margen ?? -Infinity),
    publicidad: (g) => -g.t.publicidad,
    reembolsos: (g) => -g.t.reembolsos,
  }
  return [...lista].sort((a, b) => clave[orden](a) - clave[orden](b) || b.t.ventas - a.t.ventas || a.sku.localeCompare(b.sku))
}

/** ¿Casa el producto con lo que se busca (SKU, ASIN o título, sin mayúsculas)? */
export const casaConBusqueda = (g: { sku: string; skus?: string[]; asin: string | null; titulo: string | null }, busca: string): boolean => {
  const q = busca.trim().toLowerCase()
  if (!q) return true
  return g.sku.toLowerCase().includes(q) || (g.skus ?? []).some((s) => s.toLowerCase().includes(q)) || (g.asin ?? '').toLowerCase().includes(q) || (g.titulo ?? '').toLowerCase().includes(q)
}

/* ------------------------------------------------------------------ */
/* Por día, semana o mes (el gráfico y el P&L)                         */
/* ------------------------------------------------------------------ */

export type Cubeta = 'dia' | 'semana' | 'mes'

/** Las cubetas de un rango: días, semanas (de lunes a domingo, recortadas al rango) o meses (recortados al rango) */
export function cubetas(r: Rango, por: Cubeta): Rango[] {
  const out: Rango[] = []
  if (por === 'dia') {
    for (let d = r.desde; d <= r.hasta; d = sumarDias(d, 1)) out.push({ desde: d, hasta: d })
    return out
  }
  if (por === 'semana') {
    const dow = (new Date(`${r.desde}T00:00:00Z`).getUTCDay() + 6) % 7
    for (let lunes = sumarDias(r.desde, -dow); lunes <= r.hasta; lunes = sumarDias(lunes, 7)) {
      const domingo = sumarDias(lunes, 6)
      out.push({ desde: lunes < r.desde ? r.desde : lunes, hasta: domingo > r.hasta ? r.hasta : domingo })
    }
    return out
  }
  for (let ini = inicioDeMes(r.desde); ini <= r.hasta; ini = inicioDeMes(sumarDias(finDeMes(ini), 1))) {
    const fin = finDeMes(ini)
    out.push({ desde: ini < r.desde ? r.desde : ini, hasta: fin > r.hasta ? r.hasta : fin })
  }
  return out
}

/* ------------------------------------------------------------------ */
/* Lo demás                                                            */
/* ------------------------------------------------------------------ */

export const nombreDePais = (mkt: string): string => marketplaceLabel(mkt)

/** El IVA que se descuenta en la cuenta, contado */
export function ivaContado(iva: Iva): string {
  if (typeof iva === 'number') return `${iva} %`
  if (iva.ivaVentas === false) return 'no se descuenta IVA de las ventas'
  if (iva.porPais) return `el de cada país (OSS): ${Object.entries(IVA_DE_PAIS).filter(([, v]) => v > 0).length} tipos, del 19 al 25 %`
  return `${iva.pct} %`
}

/** Días de stock al ritmo de los últimos 30 días (null = no vende o no hay stock leído) */
export function diasDeStock(stock: number | null | undefined, ritmo: number | null | undefined): number | null {
  if (stock == null || !ritmo || ritmo <= 0) return null
  return Math.round(stock / ritmo)
}

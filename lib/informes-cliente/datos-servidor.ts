/**
 * EL INFORME AL CLIENTE · LAS CIFRAS. SOLO SERVIDOR, SOLO LECTURA: ninguna llamada a Amazon, todo sale de lo que el ERP ya guarda.
 *
 *   · Negocio       Sellerboard propio (ventas_dia con las mismas cuentas, IVA y costes que su panel) y las sesiones (trafico_diario).
 *   · Publicidad    ads_rendimiento_diario (por campaña y día) y ads_terminos_semana (las búsquedas, por semana).
 *   · Trabajo       ads_cambios_log (lo que ha cambiado el sistema o una persona), con el resultado medido de ads_efectos; seo_ediciones (fichas).
 *   · Mercado       Brand Analytics (seo_consultas) con el diagnóstico del embudo de SEO, traducido.
 *   · Competencia   los rivales que se siguen en SEO (seo_competidores, su última foto y los cambios detectados).
 *   · Fichas        cumplimiento_diario.
 */
import { createServiceClient } from '@/lib/supabase/service'
import { cuentasDeCliente } from '@/lib/ads/cuenta'
import { consultasGuardadas, cuentasSeoDeClientes } from '@/lib/seo/datos'
import { diagnosticarTodas } from '@/lib/seo/embudo'
import { costesDelPanel, cuentasDelPanel, filasDelPanel, productosDelPanel, sesionesDelPanel } from '@/lib/ventas/panel-servidor'
import { sumarTotales, totalizar, type FilaPanel, type Totales } from '@/lib/ventas/panel'
import { AMAZON_MARKETPLACES } from '@/lib/types/amazon'
import { construirLectura } from './lectura'
import { datosReventa, type BuyBoxPorSku } from './reventa-servidor'
import { NOMBRE_ACCION, desgloseDe, tipoDeCampana, type TipoAccion } from './acciones'
import { leerAcciones } from './acciones-servidor'
import {
  DIAS,
  esMesNatural,
  type Busqueda,
  type BusquedaMercado,
  type CambioDeFicha,
  type CifrasNegocio,
  type CifrasPublicidad,
  type Embudo,
  type InformeCliente,
  type Mercado,
  type MovimientoRival,
  type Rival,
  type TipoDeCampana,
  type TipoInforme,
  type Enfoque,
  type TrabajoHecho,
  type ProductoInforme,
  type ResenasInforme,
  type Seccion,
  entero,
  euros,
  modulosPorDefecto,
  motorDePrecios,
  seccionAplica,
} from './tipos'

const DIA = 86_400_000
const n = (v: unknown) => Number(v ?? 0) || 0
const masDias = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * DIA).toISOString().slice(0, 10)

export const NOMBRE_MERCADO: Record<string, string> = {
  A1RKKUPIHCS9HS: 'España',
  APJ6JRA9NG5V4: 'Italia',
  A1PA6795UKMFR9: 'Alemania',
  A13V1IB3VIYZZH: 'Francia',
  A1F83G8C2ARO7P: 'Reino Unido',
  A1805IZSGTT6HS: 'Países Bajos',
  AMEN7PMS3EDWL: 'Bélgica',
  A2NODRKZP88ZB9: 'Suecia',
  A1C3SOZRARQ6R3: 'Polonia',
  A28R8C7NBKEWEA: 'Irlanda',
  A17E79C6D8DWNP: 'Arabia Saudí',
  A2VIGQ35RCS4UG: 'Emiratos',
  A33AVAJ2PDY3EV: 'Turquía',
}
const ES = 'A1RKKUPIHCS9HS'

async function todas<T>(f: (desde: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const salida: T[] = []
  for (let i = 0; ; i += 1000) {
    const { data, error } = await f(i)
    if (error) throw new Error(error.message)
    const filas = (data ?? []) as T[]
    salida.push(...filas)
    if (filas.length < 1000) return salida
  }
}

/* ------------------------------------------------------------------ */
/* Negocio                                                             */
/* ------------------------------------------------------------------ */

function cifras(filas: readonly FilaPanel[], iva: Parameters<typeof totalizar>[1], costes: Record<string, number>, sesiones: number | null): CifrasNegocio {
  const t = totalizar(filas, iva, costes)
  const devueltas = filas.reduce((a, f) => a + n(f.reembolsos), 0)
  return {
    ventas: t.ventas,
    unidades: t.unidades,
    pedidos: t.pedidos,
    publicidad: Math.abs(t.publicidad),
    ventasPublicidad: t.ventasPpc,
    reembolsos: Math.abs(t.reembolsado),
    tasaDevolucion: t.unidades > 0 ? devueltas / t.unidades : null,
    ticketMedio: t.pedidos > 0 ? t.ventas / t.pedidos : null,
    tacos: t.ventas > 0 ? Math.abs(t.publicidad) / t.ventas : null,
    sesiones,
    conversion: sesiones && sesiones > 0 ? t.unidades / sesiones : null,
  }
}

/* ------------------------------------------------------------------ */
/* Publicidad                                                          */
/* ------------------------------------------------------------------ */

const sumarP = (xs: readonly CifrasPublicidad[]): CifrasPublicidad =>
  xs.reduce((a, x) => ({ gasto: a.gasto + x.gasto, ventas: a.ventas + x.ventas, pedidos: a.pedidos + x.pedidos, clics: a.clics + x.clics, impresiones: a.impresiones + x.impresiones }), { gasto: 0, ventas: 0, pedidos: 0, clics: 0, impresiones: 0 })

/* ------------------------------------------------------------------ */
/* Trabajo hecho                                                       */
/* ------------------------------------------------------------------ */

/**
 * EL TRABAJO EN TRES BLOQUES (propuesta aprobada por Raúl, 7 dic 2026: «lo que hemos hecho en 3–4 bloques con su impacto en €»). Cada bloque junta
 * tipos de acción del desglose; el detalle de cada acción va en el módulo «Desglose de acciones» y en su Excel.
 */
const BLOQUES: Array<{ clave: string; titulo: string; singular: string; porque: string; tipos: TipoAccion[] }> = [
  {
    clave: 'recorte',
    titulo: 'Gasto sin retorno recortado',
    singular: 'gasto sin retorno recortado',
    porque: 'Cada día se revisan las búsquedas y segmentaciones que gastan sin vender: se excluyen, se les baja la puja o se pausan, y ese presupuesto pasa a lo que vende',
    tipos: ['negativa', 'negativa-producto', 'puja-baja', 'pausa', 'presupuesto-baja'],
  },
  {
    clave: 'impulso',
    titulo: 'Impulso a lo que vende',
    singular: 'impulso a lo que vende',
    porque: 'Las segmentaciones y campañas rentables reciben más puja y más presupuesto para ganar visibilidad donde ya venden',
    tipos: ['puja-sube', 'presupuesto-sube', 'activa'],
  },
  {
    clave: 'captacion',
    titulo: 'Búsquedas nuevas captadas',
    singular: 'búsqueda nueva captada',
    porque: 'Palabras clave y fichas de la competencia nuevas, y las búsquedas que ya venden pasan a tener su propia campaña',
    // También el montaje (grupos, anuncios) y las exclusiones que ordenan las campañas nuevas: así la cifra de optimizaciones es la misma que la del desglose de acciones
    tipos: ['promovida', 'keyword-nueva', 'producto-nuevo', 'campana-nueva', 'segmentacion', 'negativa-orden', 'estructura'],
  },
]

interface Medida { dias: number; clics: number; gasto: number; ventas: number; pedidos: number }
interface EfectoFila { clase: string; antes: { unidad?: Medida } | null; provisional: { metricas?: Medida | null } | null; despues: { metricas?: Medida | null } | null }

/** Lo que se habían gastado sin vender las búsquedas excluidas en las dos semanas anteriores */
function ahorroDeExclusiones(efectos: readonly EfectoFila[]): number | null {
  const g = efectos
    .filter((e) => e.clase === 'negativizar')
    .map((e) => e.antes?.unidad)
    .filter((u): u is Medida => Boolean(u && u.pedidos === 0))
    .reduce((a, u) => a + u.gasto, 0)
  return g >= 1 ? g : null
}

/** El resultado medido de un tipo de cambio, en una frase. Null si todavía no hay días suficientes */
function resultadoDe(clase: string, efectos: readonly EfectoFila[]): string | null {
  const conClase = (cs: string[]) => efectos.filter((e) => cs.includes(e.clase))
  if (clase === 'negativizar') {
    const xs = conClase(['negativizar']).map((e) => e.antes?.unidad).filter((u): u is Medida => Boolean(u))
    const sinVenta = xs.filter((u) => u.pedidos === 0)
    const gasto = sinVenta.reduce((a, u) => a + u.gasto, 0)
    if (gasto < 1) return null
    return `Se dejan de gastar unos ${euros(gasto)} cada dos semanas en clics que no vendían: ese dinero queda para las búsquedas que sí venden.`
  }
  if (clase === 'puja-baja') {
    const pares = conClase(['puja_bajar', 'puja_bajar_sin_pedidos'])
      // Solo la medición cerrada (14 días después): la provisional de 7 días cayó en Black Friday y no es comparable
      .map((e) => ({ a: e.antes?.unidad, d: e.despues?.metricas }))
      .filter((p): p is { a: Medida; d: Medida } => Boolean(p.a && p.d && p.a.dias > 0 && p.d.dias > 0))
    if (pares.length < 2) return null
    const gA = pares.reduce((s, p) => s + p.a.gasto / p.a.dias, 0)
    const vA = pares.reduce((s, p) => s + p.a.ventas / p.a.dias, 0)
    const gD = pares.reduce((s, p) => s + p.d.gasto / p.d.dias, 0)
    const vD = pares.reduce((s, p) => s + p.d.ventas / p.d.dias, 0)
    if (vA <= 0 || vD <= 0) return gD < gA ? `El gasto diario de esas segmentaciones baja de ${euros(gA, 2)} a ${euros(gD, 2)}.` : null
    const antes = gA / vA
    const despues = gD / vD
    // Solo se cuenta si ha mejorado
    return despues < antes ? `Cada euro vendido en esas segmentaciones costaba ${euros(antes, 2)} en clics; tras la optimización, ${euros(despues, 2)}.` : null
  }
  return null
}

/* ------------------------------------------------------------------ */
/* Beneficio, fichas, reseñas y envíos                                 */
/* ------------------------------------------------------------------ */

/**
 * El beneficio de la cuenta: la suma de las cuentas, cada una con su IVA. Solo si los costes de producto cubren al menos el 95 % de las unidades:
 * con más huecos el beneficio saldría inflado y es mejor no enseñarlo (lo que no tiene datos no sale).
 */
function beneficioDe(totales: readonly Totales[]): { beneficio: number | null; margen: number | null; roi: number | null } {
  if (!totales.length) return { beneficio: null, margen: null, roi: null }
  const t = sumarTotales(totales)
  const cubierto = t.unidades > 0 && t.cogs > 0 && t.unidadesSinCoste <= t.unidades * 0.05
  if (!cubierto) return { beneficio: null, margen: null, roi: null }
  return { beneficio: t.neto, margen: t.ventas > 0 ? t.neto / t.ventas : null, roi: t.roi }
}

/**
 * El resultado de una ficha cambiada, a las tres semanas: unidades al día en las 3 semanas de antes y en las 3 de después. Solo si mejora un 10 % o más
 * (en positivo, como todo el informe); si no se puede medir todavía o no mejora, null y no se cuenta.
 */
export function resultadoDeFicha(serie: ReadonlyMap<string, number> | undefined, fecha: string, hasta: string): string | null {
  if (!serie) return null
  const fin = masDias(fecha, 21)
  if (fin > hasta) return null
  const ini = masDias(fecha, -21)
  let antes = 0
  let despues = 0
  for (const [dia, u] of serie) {
    if (dia >= ini && dia < fecha) antes += u
    else if (dia > fecha && dia <= fin) despues += u
  }
  if (antes < 3 || despues < antes * 1.1) return null
  const f = (x: number) => (x / 21).toFixed(1).replace('.', ',')
  return `de ${f(antes)} a ${f(despues)} unidades al día en las tres semanas siguientes (+${Math.round((despues / antes - 1) * 100)} %)`
}

/** Las reseñas de los productos (resenas_valoraciones, una foto al día de Keepa): nota, cuántas y cuántas nuevas en el periodo */
async function resenasDe(s: ReturnType<typeof createServiceClient>, amazonClientId: string, prods: ReadonlyArray<[string, ProductoInforme]>, desde: string, hasta: string): Promise<ResenasInforme | null> {
  const asins = [...new Set(prods.map(([, p]) => p.asin.toUpperCase()))].slice(0, 300)
  if (!asins.length) return null
  const filas = await todas<{ pais: string; asin: string; dia: string; valoracion: number | null; num_resenas: number | null }>((i) =>
    s.from('resenas_valoraciones').select('pais, asin, dia, valoracion, num_resenas').eq('amazon_client_id', amazonClientId).in('asin', asins).gte('dia', masDias(desde, -3)).lte('dia', hasta).order('dia').range(i, i + 999),
  )
  if (!filas.length) return null
  const porClave = new Map<string, typeof filas>()
  for (const f of filas) {
    const k = `${f.pais.toUpperCase()}|${f.asin.toUpperCase()}`
    porClave.set(k, [...(porClave.get(k) ?? []), f])
  }
  const lista: ResenasInforme['productos'] = []
  for (const [k, p] of prods) {
    const cc = AMAZON_MARKETPLACES.find((m) => m.id === k.split('|')[0])?.countryCode?.toUpperCase()
    const xs = cc ? porClave.get(`${cc}|${p.asin.toUpperCase()}`) : undefined
    if (!xs?.length) continue
    const ultima = xs[xs.length - 1]
    const primera = xs[0]
    const nota = ultima.valoracion != null ? Number(ultima.valoracion) : null
    const total = ultima.num_resenas != null ? Number(ultima.num_resenas) : null
    const nuevas = primera.dia <= masDias(desde, 3) && total != null && primera.num_resenas != null ? Math.max(0, total - Number(primera.num_resenas)) : null
    p.valoracion = nota
    p.numResenas = total
    p.resenasNuevas = nuevas
    lista.push({ nombre: p.nombre, asin: p.asin, mercado: p.mercado, nota, resenas: total, nuevas })
  }
  if (!lista.length) return null
  const conNota = lista.filter((x) => x.nota != null && (x.resenas ?? 0) > 0)
  const peso = conNota.reduce((a, x) => a + (x.resenas ?? 0), 0)
  return {
    nota: peso > 0 ? conNota.reduce((a, x) => a + x.nota! * (x.resenas ?? 0), 0) / peso : null,
    resenas: lista.reduce((a, x) => a + (x.resenas ?? 0), 0),
    nuevas: lista.reduce((a, x) => a + (x.nuevas ?? 0), 0),
    productos: lista.slice(0, 8),
  }
}

/** Los envíos a Amazon con fecha de salida en el periodo (Remesas) */
async function enviosDelPeriodo(s: ReturnType<typeof createServiceClient>, amazonClientId: string, desde: string, hasta: string): Promise<{ remesas: number; unidades: number }> {
  const { data, error } = await s.from('fba_remesas').select('id').eq('client_id', amazonClientId).gte('fecha_envio', desde).lte('fecha_envio', hasta).limit(500)
  if (error) throw error
  const ids = ((data ?? []) as Array<{ id: string }>).map((x) => x.id)
  if (!ids.length) return { remesas: 0, unidades: 0 }
  const lineas = await todas<{ unidades: number }>((i) => s.from('fba_remesa_lineas').select('unidades').in('remesa_id', ids).order('id').range(i, i + 999))
  return { remesas: ids.length, unidades: lineas.reduce((a, l) => a + n(l.unidades), 0) }
}

/* ------------------------------------------------------------------ */
/* El informe                                                          */
/* ------------------------------------------------------------------ */

/**
 * Las cuentas de Amazon del cliente PARA LEER lo que ya está guardado: todas las activas, también si Amazon ha revocado la autorización
 * (7 dic 2026: Opinas pasó a «revocada» y el informe salía con «0 € vendidos» teniendo las ventas del mes en la base). El estado de la
 * autorización importa para llamar a Amazon, no para contar lo que ya se ha leído.
 */
/**
 * SIN COSTES DE PRODUCTO, LA FACTURACIÓN POR MARCA (Raúl, 7 dic 2026: «hay clientes que no vamos a tener sus COGS… que ponga la facturación en esas cuentas»).
 * La marca de cada referencia sale del catálogo de la cuenta (`amazon_listings.marca`, por SKU y si no por ASIN). Las variantes de un mismo nombre («FLUCHOS» /
 * «Fluchos») se juntan y se enseña la que más vende. Con menos de dos marcas no hay tabla (null): sería una fila al 100 %.
 */
async function facturacionPorMarcaDe(
  s: ReturnType<typeof createServiceClient>,
  conexiones: string[],
  productos: ReadonlyMap<string, ProductoInforme>,
  skusDe: (k: string) => ReadonlySet<string>,
): Promise<NonNullable<InformeCliente['facturacionPorMarca']> | null> {
  const conVenta = [...productos].filter(([, p]) => p.ventas > 0 || p.ventasAntes > 0)
  const skus = [...new Set(conVenta.flatMap(([k]) => [...skusDe(k)]))]
  const marcaSku = new Map<string, string>()
  const marcaAsin = new Map<string, string>()
  for (let i = 0; i < skus.length; i += 150) {
    const { data, error } = await s.from('amazon_listings').select('sku, asin, marca').in('connection_id', conexiones).in('sku', skus.slice(i, i + 150)).not('marca', 'is', null)
    if (error) throw new Error(error.message)
    for (const l of (data ?? []) as Array<{ sku: string; asin: string | null; marca: string | null }>) {
      const m = (l.marca ?? '').replace(/\s+/g, ' ').trim()
      if (!m) continue
      marcaSku.set(l.sku, m)
      if (l.asin) marcaAsin.set(l.asin, m)
    }
  }
  const clave = (m: string) => m.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const por = new Map<string, { nombres: Map<string, number>; ventas: number; unidades: number; ventasAntes: number }>()
  for (const [k, p] of conVenta) {
    const m = [...skusDe(k)].map((x) => marcaSku.get(x)).find(Boolean) ?? marcaAsin.get(p.asin)
    if (!m) continue
    const g = por.get(clave(m)) ?? { nombres: new Map<string, number>(), ventas: 0, unidades: 0, ventasAntes: 0 }
    g.nombres.set(m, (g.nombres.get(m) ?? 0) + p.ventas)
    g.ventas += p.ventas
    g.unidades += p.unidades
    g.ventasAntes += p.ventasAntes
    por.set(clave(m), g)
  }
  // Una marca escrita a medias en el catálogo («SHOPLAM» / «SHOPLAMP», «OSRAM» / «OSRAM LIGHTING») se junta con la larga (5 letras como mínimo, para no juntar siglas)
  const sinEspacios = (k: string) => k.replace(/[^a-z0-9]/g, '')
  for (const k of [...por.keys()].sort((x, y) => sinEspacios(x).length - sinEspacios(y).length)) {
    const corta = sinEspacios(k)
    if (corta.length < 5) continue
    const destino = [...por.keys()].find((o) => o !== k && sinEspacios(o).length > corta.length && sinEspacios(o).startsWith(corta))
    if (!destino) continue
    const g = por.get(k)!
    const d = por.get(destino)!
    // (el nombre que se enseña es el entero: los de la corta no pasan)
    d.ventas += g.ventas
    d.unidades += g.unidades
    d.ventasAntes += g.ventasAntes
    por.delete(k)
  }
  const filas = [...por.values()]
    .filter((g) => g.ventas > 0)
    .map((g) => ({
      marca: [...g.nombres].sort((a, b) => b[1] - a[1])[0][0],
      ventas: Math.round(g.ventas * 100) / 100,
      unidades: g.unidades,
      ventasAntes: Math.round(g.ventasAntes * 100) / 100,
    }))
    .sort((a, b) => b.ventas - a.ventas)
  return filas.length >= 2 ? filas.slice(0, 12) : null
}

async function conexionesDelInforme(s: ReturnType<typeof createServiceClient>, amazonClientId: string): Promise<Array<{ id: string }>> {
  const { data, error } = await s.from('amazon_connections').select('id').eq('client_id', amazonClientId).eq('is_active', true)
  if (error) throw error
  return (data ?? []) as Array<{ id: string }>
}

/**
 * `desdeElegido`: el primer día del periodo cuando lo marca otro (el ciclo S1–S4 de la cuenta: el mensual del ciclo son los 30 días que acaban el domingo).
 * Sin él, el mensual es el mes natural de `hasta` y el resto, los días que tocan hasta `hasta`. Un mes natural se compara con el mes natural anterior;
 * cualquier otro periodo, con los mismos días justo antes.
 */
export async function informeCliente(
  c: { amazonClientId: string; nombre: string },
  tipo: TipoInforme,
  hasta: string,
  desdeElegido?: string | null,
  cfg: Enfoque | { enfoque?: Enfoque; modulos?: Seccion[] | null } = 'marca_propia',
): Promise<InformeCliente> {
  const s = createServiceClient()
  const enfoque: Enfoque = (typeof cfg === 'string' ? cfg : cfg.enfoque) ?? 'marca_propia'
  // Los módulos que lleva: los elegidos para el cliente (o los de su enfoque) que tocan en este tipo de informe
  const modulos = ((typeof cfg === 'string' ? null : cfg.modulos) ?? modulosPorDefecto(enfoque)).filter((m) => seccionAplica(m, tipo, enfoque))
  const quiere = (m: Seccion) => modulos.includes(m)
  const mensual = tipo === 'mensual'
  const desde = desdeElegido && /^\d{4}-\d{2}-\d{2}$/.test(desdeElegido) && desdeElegido <= hasta ? desdeElegido : mensual ? `${hasta.slice(0, 7)}-01` : masDias(hasta, -(DIAS[tipo] - 1))
  const dias = Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / DIA) + 1
  const finAnterior = masDias(desde, -1)
  const mesNatural = esMesNatural(desde, hasta)
  const anterior = mesNatural ? { desde: `${finAnterior.slice(0, 7)}-01`, hasta: finAnterior } : { desde: masDias(desde, -dias), hasta: finAnterior }

  /* ---------- negocio (Sellerboard propio) ---------- */
  const conexiones = await conexionesDelInforme(s, c.amazonClientId)
  const cuentasVentas = (await cuentasDelPanel()).filter((x) => conexiones.some((k) => k.id === x.id))
  const mercadosMap = new Map<string, { actual: FilaPanel[]; anterior: FilaPanel[] }>()
  const productos = new Map<string, ProductoInforme>()
  let filasActual: FilaPanel[] = []
  let filasAnterior: FilaPanel[] = []
  const serieMeses = new Map<string, { ventas: number; publicidad: number }>()
  let ivaCuenta: Parameters<typeof totalizar>[1] = 21
  let costes: Record<string, number> = {}
  let sesionesActual: Record<string, number> | null = null
  let sesionesAnterior: Record<string, number> | null = null
  const inicioSerie = `${masDias(hasta, -365).slice(0, 7)}-01`
  const titulosPorSku: Record<string, string> = {}
  // El beneficio se calcula cuenta a cuenta (cada una con su IVA y sus ajustes) y producto a producto
  const totalesActual: Totales[] = []
  const totalesAnterior: Totales[] = []
  const filasDeProducto = new Map<string, { filas: FilaPanel[]; iva: Parameters<typeof totalizar>[1]; costes: Record<string, number>; skus: Set<string> }>()
  const stockPorSku: Record<string, number> = {}
  const ritmoPorSku: Record<string, number> = {}
  // Unidades por producto y día (toda la serie): para medir las fichas cambiadas
  const unidadesDia = new Map<string, Map<string, number>>()
  for (const cu of cuentasVentas) {
    ivaCuenta = { ...cu.ajustes, pct: cu.iva, porPais: cu.ivaPorPais }
    const ivaEsta = ivaCuenta
    const [filas, cst, catalogo, sa, sb] = await Promise.all([
      filasDelPanel(cu.id, inicioSerie, hasta),
      costesDelPanel(cu.id),
      productosDelPanel(cu.id),
      sesionesDelPanel(cu.id, desde, hasta),
      sesionesDelPanel(cu.id, anterior.desde, anterior.hasta),
    ])
    costes = { ...costes, ...cst }
    sesionesActual = sa ? { ...(sesionesActual ?? {}), ...sa } : sesionesActual
    sesionesAnterior = sb ? { ...(sesionesAnterior ?? {}), ...sb } : sesionesAnterior
    for (const [sku, t] of Object.entries(catalogo.titulos)) if (t?.titulo) titulosPorSku[sku] = t.titulo
    for (const [sku, u] of Object.entries(catalogo.stock ?? {})) stockPorSku[sku] = Math.max(stockPorSku[sku] ?? 0, Number(u) || 0)
    for (const [sku, inv] of Object.entries(catalogo.inventario ?? {})) if (inv?.ritmo) ritmoPorSku[sku] = Math.max(ritmoPorSku[sku] ?? 0, inv.ritmo)
    for (const f of filas) {
      const mes = f.dia.slice(0, 7)
      const m = serieMeses.get(mes) ?? { ventas: 0, publicidad: 0 }
      m.ventas += f.ventas
      m.publicidad += Math.abs(f.publicidad)
      serieMeses.set(mes, m)
    }
    const act = filas.filter((f) => f.dia >= desde && f.dia <= hasta)
    const ant = filas.filter((f) => f.dia >= anterior.desde && f.dia <= anterior.hasta)
    totalesActual.push(totalizar(act, ivaEsta, cst))
    totalesAnterior.push(totalizar(ant, ivaEsta, cst))
    for (const f of filas) {
      if (!f.sku || !f.unidades) continue
      const k = `${f.mkt}|${f.asin ?? f.sku}`
      const m = unidadesDia.get(k) ?? new Map<string, number>()
      m.set(f.dia, (m.get(f.dia) ?? 0) + f.unidades)
      unidadesDia.set(k, m)
    }
    filasActual = filasActual.concat(act)
    filasAnterior = filasAnterior.concat(ant)
    for (const f of [...act, ...ant]) {
      const k = f.mkt
      const x = mercadosMap.get(k) ?? { actual: [], anterior: [] }
      ;(f.dia >= desde ? x.actual : x.anterior).push(f)
      mercadosMap.set(k, x)
    }
    // Producto a producto (por ASIN y mercado)
    for (const f of [...act, ...ant]) {
      const asin = f.asin ?? f.sku
      const k = `${f.mkt}|${asin}`
      const p =
        productos.get(k) ??
        ({
          asin,
          nombre: catalogo.titulos[f.sku]?.titulo ?? asin,
          bsr: catalogo.bsr?.[f.sku]?.rank ?? null,
          bsrAntes: catalogo.bsr?.[f.sku]?.antes ?? null,
          imagen: null,
          mercado: NOMBRE_MERCADO[f.mkt] ?? f.mkt,
          ventas: 0,
          ventasAntes: 0,
          unidades: 0,
          sesiones: null,
          conversion: null,
          publicidad: 0,
          ventasPublicidad: 0,
          acos: null,
          pesoPublicidad: null,
          devueltas: 0,
        } as ProductoInforme)
      if (f.dia >= desde && f.sku) {
        const fp = filasDeProducto.get(k) ?? { filas: [], iva: ivaEsta, costes: cst, skus: new Set<string>() }
        fp.filas.push(f)
        fp.skus.add(f.sku)
        filasDeProducto.set(k, fp)
      }
      if (f.dia >= desde) {
        p.ventas += f.ventas
        p.unidades += f.unidades
        p.publicidad += Math.abs(f.publicidad)
        p.ventasPublicidad += f.ventasPpc
        p.devueltas += n(f.reembolsos)
      } else p.ventasAntes += f.ventas
      productos.set(k, p)
    }
  }
  const sumaSes = (r: Record<string, number> | null, mkt?: string) => (r ? Object.entries(r).filter(([k]) => !mkt || k.startsWith(`${mkt}|`)).reduce((a, [, v]) => a + v, 0) : null)
  const mercados: Mercado[] = [...mercadosMap]
    .map(([codigo, x]) => ({ codigo, nombre: NOMBRE_MERCADO[codigo] ?? codigo, actual: cifras(x.actual, ivaCuenta, costes, sumaSes(sesionesActual, codigo)), anterior: cifras(x.anterior, ivaCuenta, costes, sumaSes(sesionesAnterior, codigo)) }))
    .filter((m) => m.actual.ventas > 0 || m.anterior.ventas > 0)
    .sort((a, b) => b.actual.ventas - a.actual.ventas)
  for (const [k, p] of productos) {
    const ses = sesionesActual?.[k] ?? null
    p.sesiones = ses
    p.conversion = ses ? p.unidades / ses : null
    p.acos = p.ventasPublicidad > 0 ? p.publicidad / p.ventasPublicidad : null
    p.pesoPublicidad = p.ventas > 0 ? p.ventasPublicidad / p.ventas : null
    const fp = filasDeProducto.get(k)
    if (fp) {
      const t = totalizar(fp.filas, fp.iva, fp.costes)
      // El beneficio de un producto, solo con su coste puesto: sin él saldría inflado
      const conCoste = t.cogs > 0 && t.unidadesSinCoste === 0
      p.beneficio = conCoste ? t.neto : null
      p.margenUnidad = conCoste && t.unidades > 0 ? t.neto / t.unidades : null
      p.margen = conCoste ? t.margen : null
      p.roi = conCoste ? t.roi : null
      p.precioMedio = t.precioMedio
      const skus = [...fp.skus]
      const stock = skus.reduce((a, x) => a + (stockPorSku[x] ?? 0), 0)
      const ritmo = skus.reduce((a, x) => a + (ritmoPorSku[x] ?? 0), 0)
      p.stock = skus.some((x) => stockPorSku[x] != null) ? stock : null
      p.diasStock = p.stock != null && ritmo > 0 ? p.stock / ritmo : null
    }
  }
  // Imagen principal (caché de la migración 337), si está
  const asinsProd = [...new Set([...productos.values()].map((p) => p.asin))]
  if (asinsProd.length) {
    const { data: imgs } = await s.from('producto_imagenes').select('*').in('asin', asinsProd).limit(500)
    for (const im of (imgs ?? []) as Array<Record<string, unknown>>) {
      const url = (im.url ?? im.imagen ?? im.image_url) as string | undefined
      if (!url) continue
      for (const p of productos.values()) if (p.asin === im.asin && !p.imagen) p.imagen = url
    }
  }
  const diarioMap = new Map<string, { ventas: number; publicidad: number }>()
  for (const f of filasActual) {
    const d = diarioMap.get(f.dia) ?? { ventas: 0, publicidad: 0 }
    d.ventas += f.ventas
    d.publicidad += Math.abs(f.publicidad)
    diarioMap.set(f.dia, d)
  }

  /* ---------- publicidad ---------- */
  const anunciantes = (await cuentasDeCliente(c.amazonClientId)).filter((a) => (a.moneda ?? 'EUR') === 'EUR')
  const perfiles = anunciantes.map((a) => a.id)
  const filasAds = perfiles.length
    ? await todas<{ fecha: string; campaign_id: string | number | null; nombre: string; gasto: number; ventas: number; pedidos: number; clics: number; impresiones: number }>((i) =>
        s.from('ads_rendimiento_diario').select('fecha, campaign_id, nombre, gasto, ventas, pedidos, clics, impresiones').in('perfil_id', perfiles).gte('fecha', anterior.desde).lte('fecha', hasta).order('fecha').order('campaign_id').range(i, i + 999),
      )
    : []
  const aP = (r: (typeof filasAds)[number]): CifrasPublicidad => ({ gasto: n(r.gasto), ventas: n(r.ventas), pedidos: n(r.pedidos), clics: n(r.clics), impresiones: n(r.impresiones) })
  const pubActual = sumarP(filasAds.filter((r) => r.fecha >= desde).map(aP))
  const pubAnterior = sumarP(filasAds.filter((r) => r.fecha < desde).map(aP))
  const porTipoMap = new Map<string, TipoDeCampana>()
  for (const r of filasAds) {
    if (r.fecha < desde) continue
    const t = tipoDeCampana(r.nombre)
    const x = porTipoMap.get(t.nombre) ?? { nombre: t.nombre, explicacion: t.explicacion, gasto: 0, ventas: 0, pedidos: 0, clics: 0 }
    x.gasto += n(r.gasto)
    x.ventas += n(r.ventas)
    x.pedidos += n(r.pedidos)
    x.clics += n(r.clics)
    porTipoMap.set(t.nombre, x)
  }

  /**
   * LAS BÚSQUEDAS: cada lunes se guarda una foto de los últimos 30 días (ads_terminos_semana), no semanas sueltas. Se usa, por cuenta, la foto más reciente
   * que acaba dentro del informe, y el informe dice qué días cubre. En el semanal no se enseñan: 30 días no describen una semana.
   */
  const terminosTodos =
    perfiles.length && tipo !== 'semanal' && quiere('publicidad')
      ? await todas<{ perfil_id: string; semana: string; termino: string; clics: number; gasto: number; pedidos: number; ventas: number; desde: string; hasta: string }>((i) =>
          s.from('ads_terminos_semana').select('perfil_id, semana, termino, clics, gasto, pedidos, ventas, desde, hasta').in('perfil_id', perfiles).lte('hasta', hasta).gte('hasta', desde).range(i, i + 999),
        )
      : []
  const ultimaFoto = new Map<string, string>()
  for (const t of terminosTodos) if ((ultimaFoto.get(t.perfil_id) ?? '') < t.semana) ultimaFoto.set(t.perfil_id, t.semana)
  const terminos = terminosTodos.filter((t) => ultimaFoto.get(t.perfil_id) === t.semana)
  const porTermino = new Map<string, Busqueda>()
  for (const t of terminos) {
    const k = t.termino.toLowerCase()
    const x = porTermino.get(k) ?? { termino: t.termino, clics: 0, gasto: 0, pedidos: 0, ventas: 0 }
    x.clics += n(t.clics)
    x.gasto += n(t.gasto)
    x.pedidos += n(t.pedidos)
    x.ventas += n(t.ventas)
    porTermino.set(k, x)
  }
  const todasB = [...porTermino.values()]
  const sinVentaB = todasB.filter((b) => b.pedidos === 0 && b.gasto > 0)
  const semanas = [...new Set(terminos.map((t) => `${t.desde}|${t.hasta}`))].sort()
  const busquedasPeriodo = semanas.length ? `${semanas[0].split('|')[0]}|${semanas.at(-1)!.split('|')[1]}` : null

  /* ---------- trabajo hecho: el registro de cambios, traducido (lib/informes-cliente/acciones.ts) ---------- */
  const { acciones, campanas } =
    perfiles.length && (quiere('trabajo') || quiere('acciones')) ? await leerAcciones(anunciantes.map((a) => ({ id: a.id, pais: a.pais ? a.pais.toUpperCase() : null })), desde, hasta) : { acciones: [], campanas: [] }
  const efectos = perfiles.length
    ? await todas<EfectoFila>((i) => s.from('ads_efectos').select('clase, antes, provisional, despues').in('perfil_id', perfiles).gte('aplicada_dia', desde).lte('aplicada_dia', hasta).range(i, i + 999))
    : []
  /** Lo que han vendido por anuncio unas campañas desde que se tocaron (la primera vez en el periodo) hasta el final */
  const vendidoDesde = (tipos: TipoAccion[]) => {
    const primera = new Map<string, string>()
    for (const x of campanas) if (tipos.includes(x.tipo) && (!primera.has(x.campaignId) || x.fecha < primera.get(x.campaignId)!)) primera.set(x.campaignId, x.fecha)
    if (!primera.size) return 0
    return filasAds.reduce((a, r) => {
      const d = primera.get(String(r.campaign_id ?? ''))
      return d && r.fecha >= d && r.fecha <= hasta ? a + n(r.ventas) : a
    }, 0)
  }
  const cuentaTipos = new Map<TipoAccion, number>()
  for (const x of acciones) cuentaTipos.set(x.tipo, (cuentaTipos.get(x.tipo) ?? 0) + 1)
  const hecho: TrabajoHecho[] = []
  for (const bq of BLOQUES) {
    const partes = bq.tipos.filter((t) => cuentaTipos.get(t)).sort((x, y) => cuentaTipos.get(y)! - cuentaTipos.get(x)!)
    const cantidad = partes.reduce((a, t) => a + cuentaTipos.get(t)!, 0)
    if (!cantidad) continue
    const desglose = partes.map((t) => `${entero(cuentaTipos.get(t)!)} ${NOMBRE_ACCION[t][cuentaTipos.get(t)! === 1 ? 0 : 1]}`)
    let resultado: string | null = null
    let impacto: number | null = null
    let ahorro: number | null = null
    if (bq.clave === 'recorte') {
      ahorro = ahorroDeExclusiones(efectos)
      if (ahorro) {
        impacto = ahorro
        resultado = `Las búsquedas excluidas gastaban unos ${euros(ahorro)} cada dos semanas sin vender: ese dinero queda para lo que sí vende.`
      } else resultado = resultadoDe('puja-baja', efectos)
    } else if (bq.clave === 'impulso') {
      const v = vendidoDesde(['puja-sube', 'presupuesto-sube', 'activa'])
      if (v >= 1) {
        impacto = v
        resultado = `Las campañas reforzadas han vendido ${euros(v)} por anuncio desde el ajuste.`
      }
    } else if (bq.clave === 'captacion') {
      const v = vendidoDesde(['campana-nueva'])
      if (v >= 1) {
        impacto = v
        resultado = `Las campañas nuevas ya han vendido ${euros(v)} por anuncio.`
      }
    }
    hecho.push({ clave: bq.clave, titulo: bq.titulo, singular: bq.singular, porque: bq.porque, cantidad, ejemplos: desglose, desglose, resultado, ahorro, impacto })
  }

  // Fichas cambiadas en el periodo
  const fichas: CambioDeFicha[] = []
  if (conexiones.length) {
    const { data: ed } = await s
      .from('seo_ediciones')
      .select('asin, campos, estado, created_at, marketplace_id')
      .in('connection_id', conexiones.map((x) => x.id))
      .eq('estado', 'aplicada')
      .gte('created_at', `${desde}T00:00:00Z`)
      .lt('created_at', `${masDias(hasta, 1)}T00:00:00Z`)
      .order('created_at')
    const CAMPO: Record<string, string> = { titulo: 'título', bullets: 'viñetas', highlights: 'aspectos destacados', backend: 'palabras clave ocultas', descripcion: 'descripción' }
    for (const e of (ed ?? []) as Array<{ asin: string; campos: string[]; created_at: string; marketplace_id: string }>) {
      const p = [...productos.values()].find((x) => x.asin === e.asin)
      fichas.push({ asin: e.asin, producto: `${p?.nombre ?? e.asin} · ${NOMBRE_MERCADO[e.marketplace_id] ?? ''}`, fecha: e.created_at.slice(0, 10), campos: (e.campos ?? []).map((k) => CAMPO[k] ?? k), resultado: tipo === 'mensual' ? resultadoDeFicha(unidadesDia.get(`${e.marketplace_id}|${e.asin}`), e.created_at.slice(0, 10), hasta) : null })
    }
  }

  // El mensual cuenta también cómo han ido las fichas cambiadas en las semanas de antes (ya se pueden medir: tres semanas después)
  const resultadosFichas: Array<{ producto: string; fecha: string; texto: string }> = []
  if (tipo === 'mensual' && quiere('trabajo') && conexiones.length) {
    const { data: prev } = await s
      .from('seo_ediciones')
      .select('asin, created_at, marketplace_id')
      .in('connection_id', conexiones.map((x) => x.id))
      .eq('estado', 'aplicada')
      .gte('created_at', `${masDias(desde, -35)}T00:00:00Z`)
      .lt('created_at', `${masDias(hasta, -20)}T00:00:00Z`)
      .order('created_at')
    const vistos = new Set<string>()
    for (const e of (prev ?? []) as Array<{ asin: string; created_at: string; marketplace_id: string }>) {
      const k = `${e.marketplace_id}|${e.asin}`
      if (vistos.has(k)) continue
      vistos.add(k)
      const texto = resultadoDeFicha(unidadesDia.get(k), e.created_at.slice(0, 10), hasta)
      if (texto) resultadosFichas.push({ producto: `${productos.get(k)?.nombre ?? e.asin} · ${NOMBRE_MERCADO[e.marketplace_id] ?? ''}`, fecha: e.created_at.slice(0, 10), texto })
    }
  }

  /* ---------- mercado (Brand Analytics): no en reventa (el producto no es suyo) ---------- */
  let mercado: InformeCliente['mercado'] = null
  if (quiere('mercado')) {
    const seo = ((await cuentasSeoDeClientes([c.amazonClientId])).get(c.amazonClientId) ?? []).find((x) => x.marketplaceId === ES) ?? ((await cuentasSeoDeClientes([c.amazonClientId])).get(c.amazonClientId) ?? [])[0]
    if (seo) {
      const filas = await consultasGuardadas(seo.connectionId, seo.marketplaceId, tipo === 'mensual' ? 'MONTH' : 'WEEK')
      // Las búsquedas que alguien ya marcó en SEO como de otro producto («ajena»)
      const { data: decididas } = await s.from('seo_busquedas_decididas').select('consulta, decision').eq('connection_id', seo.connectionId)
      const ajenas = new Set(((decididas ?? []) as Array<{ consulta: string; decision: string }>).filter((x) => x.decision === 'ajena').map((x) => x.consulta.toLowerCase()))
      if (filas.length) {
        // Por búsqueda: el sector una vez, lo nuestro sumando todos los productos; la etiqueta, la del producto que más se ve en ella
        const porConsulta = new Map<string, { filas: typeof filas; etiqueta: string | null; ajena: boolean; otro: boolean }>()
        for (const asin of new Set(filas.map((f) => f.asin))) {
          const propias = filas.filter((f) => f.asin === asin)
          const { busquedas } = diagnosticarTodas(propias, null)
          for (const b of busquedas) {
            const k = b.fila.consulta
            const x = porConsulta.get(k) ?? { filas: [], etiqueta: null, ajena: ajenas.has(k.toLowerCase()), otro: false }
            x.filas.push(b.fila)
            const v = b.veredicto as { tipo: string; etapa?: string }
            if (v.tipo === 'ajena') x.ajena = true
            // «Mercado alcanzable»: fuera lo que busca otro producto (tarjetas NFC en blanco) o se compra a otro precio, según el producto que más se ve ahí
            const mejor = x.filas.reduce((m, f) => ((f.impresionesAsin ?? 0) > (m.impresionesAsin ?? 0) ? f : m), x.filas[0])
            if (mejor === b.fila) x.otro = v.tipo === 'ruido' || v.tipo === 'otro-precio'
            porConsulta.set(k, x)
          }
        }
        const embudo: Embudo = { impresiones: { sector: 0, nuestro: 0 }, clics: { sector: 0, nuestro: 0 }, cesta: { sector: 0, nuestro: 0 }, compras: { sector: 0, nuestro: 0 } }
        const busquedas: BusquedaMercado[] = []
        for (const [consulta, x] of porConsulta) {
          if (x.ajena || x.otro) continue
          const f0 = x.filas[0]
          // Donde el producto no sale ni en el 1 % de lo que se enseña y no vende, la búsqueda es de otra cosa («tarjeta» a secas): fuera del mercado alcanzable
          const impPropias = x.filas.reduce((a, f) => a + n(f.impresionesAsin), 0)
          const comprasPropias = x.filas.reduce((a, f) => a + n(f.comprasAsin), 0)
          if (n(f0.impresionesTotal) > 0 && impPropias / n(f0.impresionesTotal) < 0.01 && comprasPropias === 0) continue
          const suma = (k: 'impresionesAsin' | 'clicsAsin' | 'carritosAsin' | 'comprasAsin') => x.filas.reduce((a, f) => a + n(f[k]), 0)
          const nuestro = { impresiones: suma('impresionesAsin'), clics: suma('clicsAsin'), cesta: suma('carritosAsin'), compras: suma('comprasAsin') }
          const sector = { impresiones: n(f0.impresionesTotal), clics: n(f0.clicsTotal), cesta: n(f0.carritosTotal), compras: n(f0.comprasTotal) }
          embudo.impresiones.sector += sector.impresiones
          embudo.impresiones.nuestro += nuestro.impresiones
          embudo.clics.sector += sector.clics
          embudo.clics.nuestro += nuestro.clics
          embudo.cesta.sector += sector.cesta
          embudo.cesta.nuestro += nuestro.cesta
          embudo.compras.sector += sector.compras
          embudo.compras.nuestro += nuestro.compras
          const ci = sector.impresiones ? nuestro.impresiones / sector.impresiones : 0
          const cl = sector.clics ? nuestro.clics / sector.clics : 0
          const cc = sector.compras ? nuestro.compras / sector.compras : 0
          // La etiqueta, con las mismas cuotas que salen en la tabla (sumando todos los productos), para que nunca se contradigan
          x.etiqueta =
            (sector.compras ?? 0) < 2 && nuestro.compras === 0
              ? null
              : cc >= 0.3
                ? 'Búsqueda ganada'
                : cc > ci * 1.2 && ci >= 0.02
                  ? 'Convierte por encima de la media'
                  : ci < 0.02 || cl < ci * 0.7 || cc < cl * 0.7
                    ? 'Con recorrido'
                    : 'En la media del mercado'
          if (!x.etiqueta) continue
          const precioNuestro = x.filas.map((f) => f.precioMedianoAsin).find((p) => p != null) ?? null
          busquedas.push({
            consulta,
            volumen: f0.volumen,
            cuotaImpresiones: sector.impresiones ? nuestro.impresiones / sector.impresiones : null,
            cuotaClics: sector.clics ? nuestro.clics / sector.clics : null,
            cuotaCompras: sector.compras ? nuestro.compras / sector.compras : null,
            comprasSector: sector.compras,
            precioSector: f0.precioMedianoTotal,
            precioNuestro,
            etiqueta: x.etiqueta,
          })
        }
        busquedas.sort((a, b) => (b.comprasSector ?? 0) - (a.comprasSector ?? 0) || (b.volumen ?? 0) - (a.volumen ?? 0))
        const f0 = filas[0]
        mercado = { periodo: `${f0.desde}|${f0.hasta}`, embudo, busquedas: busquedas.slice(0, 14) }
      }
    }
  }

  /* ---------- competencia ---------- */
  let competencia: InformeCliente['competencia'] = null
  if (quiere('competencia') && conexiones.length) {
    const { data: comp } = await s.from('seo_competidores').select('id, asin_rival, asin_propio, nombre, marketplace_id, activo').in('connection_id', conexiones.map((x) => x.id)).eq('activo', true)
    const lista = (comp ?? []) as Array<{ id: string; asin_rival: string; asin_propio: string | null; nombre: string | null; marketplace_id: string }>
    if (lista.length) {
      const ids = lista.map((x) => x.id)
      const fotos = await todas<{ competidor_id: string; fecha: string; titulo: string | null; marca: string | null; precio: number | null; bsr: unknown; imagenes: string[] | null }>((i) =>
        s.from('seo_competidores_fotos').select('competidor_id, fecha, titulo, marca, precio, bsr, imagenes').in('competidor_id', ids).lte('fecha', hasta).order('fecha', { ascending: false }).range(i, i + 999),
      )
      const ultima = new Map<string, (typeof fotos)[number]>()
      for (const f of fotos) if (!ultima.has(f.competidor_id)) ultima.set(f.competidor_id, f)
      const rivales: Rival[] = []
      for (const k of lista) {
        const f = ultima.get(k.id)
        if (!f) continue
        const bsr = Array.isArray(f.bsr) ? (f.bsr as Array<{ rank?: number; ranking?: number; categoria?: string; category?: string; nombre?: string }>) : []
        const b0 = bsr.find((b) => (b.rank ?? b.ranking) != null)
        const frente = [...productos.values()].filter((p) => p.asin === k.asin_propio).sort((x, y) => y.ventas - x.ventas)[0]
        rivales.push({
          precioFrente: frente?.precioMedio ?? null,
          nombre: (f.titulo ?? k.nombre ?? k.asin_rival).slice(0, 70),
          marca: f.marca,
          imagen: Array.isArray(f.imagenes) ? (f.imagenes[0] ?? null) : null,
          precio: f.precio != null ? Number(f.precio) : null,
          ranking: b0 ? Number(b0.rank ?? b0.ranking) : null,
          categoria: b0 ? (b0.categoria ?? b0.category ?? b0.nombre ?? null) : null,
          frente: frente?.nombre ?? k.asin_propio ?? '',
        })
      }
      rivales.sort((a, b) => (a.ranking ?? 1e9) - (b.ranking ?? 1e9))
      const { data: cambios } = await s
        .from('seo_competidores_cambios')
        .select('competidor_id, fecha, campo, resumen, magnitud')
        .in('competidor_id', ids)
        .gte('fecha', desde)
        .lte('fecha', hasta)
        .order('magnitud', { ascending: false })
        .limit(200)
      const movimientos: MovimientoRival[] = []
      const vistos = new Set<string>()
      for (const m of (cambios ?? []) as Array<{ competidor_id: string; fecha: string; campo: string; resumen: string; magnitud: number | null }>) {
        if (m.campo === 'bsr' && (m.magnitud ?? 0) < 40) continue // el ranking baila cada día: solo los saltos grandes
        const k = lista.find((x) => x.id === m.competidor_id)
        const f = ultima.get(m.competidor_id)
        const quien = f?.marca ?? k?.nombre ?? k?.asin_rival ?? 'Un competidor'
        const clave = `${quien}|${m.campo}`
        if (vistos.has(clave)) continue
        vistos.add(clave)
        movimientos.push({ fecha: m.fecha, quien, que: m.resumen })
        if (movimientos.length >= 6) break
      }
      movimientos.sort((a, b) => a.fecha.localeCompare(b.fecha))
      competencia = { rivales: rivales.slice(0, 6), movimientos, seguidos: lista.length }
    }
  }

  /* ---------- fichas ---------- */
  let saludFichas: InformeCliente['fichas'] = null
  if (conexiones.length) {
    const { data } = await s.from('cumplimiento_diario').select('dia, revisados, atencion, ocultos').in('connection_id', conexiones.map((x) => x.id)).lte('dia', hasta).order('dia', { ascending: false }).limit(20)
    const filas = (data ?? []) as Array<{ dia: string; revisados: number; atencion: number; ocultos: number }>
    const dia = filas[0]?.dia
    if (dia) {
      const delDia = filas.filter((f) => f.dia === dia)
      saludFichas = { revisadas: delDia.reduce((a, f) => a + n(f.revisados), 0), conAvisos: delDia.reduce((a, f) => a + n(f.atencion), 0), ocultas: delDia.reduce((a, f) => a + n(f.ocultos), 0) }
    }
  }

  /* ---------- alertas ---------- */
  const alertas: string[] = []
  for (const p of productos.values()) {
    if (p.ventasAntes >= 150 && p.ventas < p.ventasAntes * 0.2) alertas.push(`«${p.nombre.slice(0, 48)}» (${p.mercado}) ha pasado de ${euros(p.ventasAntes)} a ${euros(p.ventas)}: casi no ha vendido en el periodo.`)
  }
  if (saludFichas?.ocultas) alertas.push(`${saludFichas.ocultas} ${saludFichas.ocultas === 1 ? 'ficha está oculta' : 'fichas están ocultas'} en Amazon y no se pueden comprar.`)

  const negocio = {
    actual: { ...cifras(filasActual, ivaCuenta, costes, sumaSes(sesionesActual)), ...beneficioDe(totalesActual) },
    anterior: { ...cifras(filasAnterior, ivaCuenta, costes, sumaSes(sesionesAnterior)), ...beneficioDe(totalesAnterior) },
    mercados,
    serie: [...serieMeses]
      .sort(([a], [b]) => a.localeCompare(b))
      .filter(([mes]) => mes <= hasta.slice(0, 7))
      .map(([mes, v]) => ({ mes, ventas: Math.round(v.ventas * 100) / 100, publicidad: Math.round(v.publicidad * 100) / 100 })),
    diario: [...diarioMap].sort(([a], [b]) => a.localeCompare(b)).map(([dia, v]) => ({ dia, ...v })),
    productos: [...productos.values()].filter((p) => p.ventas > 0 || p.ventasAntes > 0).sort((a, b) => b.ventas - a.ventas),
  }

  /* ---------- mixto: qué productos son de sus marcas propias (Configuración › marcas, amazon_listings.es_marca_propia) ---------- */
  const propiasSku = new Set<string>()
  const propiasAsin = new Set<string>()
  if (enfoque === 'mixto' && conexiones.length) {
    const filasL = await todas<{ sku: string; asin: string | null }>((i) =>
      s.from('amazon_listings').select('sku, asin').in('connection_id', conexiones.map((x) => x.id)).eq('es_marca_propia', true).order('id').range(i, i + 999),
    ).catch(() => [])
    for (const l of filasL) {
      propiasSku.add(l.sku)
      if (l.asin) propiasAsin.add(l.asin)
    }
  }
  for (const [k, p] of productos) {
    if (enfoque === 'marca_propia') p.propia = true
    else if (enfoque === 'reventa') p.propia = false
    else if (propiasSku.size || propiasAsin.size) p.propia = propiasAsin.has(p.asin) || [...(filasDeProducto.get(k)?.skus ?? [])].some((x) => propiasSku.has(x))
    // Sin marcas elegidas: lo que se anuncia cuenta como marca propia y el resto como reventa
    else p.propia = p.publicidad > 0
  }
  // En reventa el ranking no se enseña: el producto no es suyo
  for (const p of productos.values()) if (p.propia === false) {
    p.bsr = null
    p.bsrAntes = null
  }

  /* ---------- reventa: Buy Box, precios y stock (también en mixto; el stock también en una marca propia, en el mensual) ---------- */
  let porSku: BuyBoxPorSku = new Map()
  let reventa: InformeCliente['reventa'] = null
  if (enfoque !== 'marca_propia' || quiere('stock') || quiere('buybox')) {
    const excluirSkus = new Set<string>(propiasSku)
    for (const [k, fp] of filasDeProducto) if (productos.get(k)?.propia) for (const x of fp.skus) excluirSkus.add(x)
    const r = await datosReventa({ amazonClientId: c.amazonClientId, conexiones: conexiones.map((x) => x.id), desde, hasta, titulos: titulosPorSku, excluirSkus: enfoque === 'mixto' ? excluirSkus : undefined })
    reventa = { buybox: quiere('buybox') ? r.datos.buybox : null, stock: quiere('stock') ? r.datos.stock : null }
    porSku = r.porSku
  }
  for (const [k, p] of productos) {
    if (p.propia || !porSku.size) continue
    const mkt = k.split('|')[0]
    const ofertas = [...(filasDeProducto.get(k)?.skus ?? [])].map((x) => porSku.get(`${mkt}|${x}`)).filter((x): x is NonNullable<typeof x> => Boolean(x))
    if (!ofertas.length) continue
    p.buybox = ofertas.some((o) => o.nuestra)
    const o = ofertas.find((x) => x.nuestra) ?? ofertas[0]
    p.precioNuestro = o.precioNuestro
    p.precioBuybox = o.precioBuybox
  }

  /* ---------- reseñas (mensual, productos de marca propia) ---------- */
  let resenas: ResenasInforme | null = null
  if (tipo === 'mensual' && (quiere('resenas') || quiere('productos')))
    resenas = await resenasDe(s, c.amazonClientId, [...productos].filter(([, p]) => p.propia !== false && p.ventas > 0).sort(([, a], [, b]) => b.ventas - a.ventas).slice(0, 40), desde, hasta).catch(() => null)
  if (!quiere('resenas')) resenas = null

  /* ---------- envíos a Amazon en el periodo (Remesas) ---------- */
  const envios = quiere('trabajo') ? await enviosDelPeriodo(s, c.amazonClientId, desde, hasta).catch(() => null) : null
  if (envios && envios.remesas > 0)
    hecho.push({
      clave: 'envios',
      titulo: 'Envíos a Amazon',
      singular: 'envío a Amazon',
      porque: 'Reposición planificada con el ritmo de venta de cada referencia, para no quedarse sin stock en los productos que venden',
      cantidad: envios.remesas,
      ejemplos: [`${entero(envios.unidades)} unidades enviadas`],
      desglose: [`${entero(envios.unidades)} unidades enviadas`],
      resultado: null,
      ahorro: null,
      impacto: null,
    })
  // Los cambios de precio del motor son trabajo del periodo, como los de la publicidad
  const bbx = reventa?.buybox
  // Solo si los pone NUESTRO motor (activo y con productos en dinámico): si no, esos cambios los ha hecho otro (el repricer de Amazon, a mano…)
  if (bbx && motorDePrecios(bbx) && bbx.cambiosPrecio > 0 && quiere('trabajo')) {
    hecho.unshift({
      clave: 'precios',
      titulo: 'Precios ajustados',
      singular: 'precio ajustado',
      porque: `El motor de precios sigue la Buy Box: sube cuando hay margen (${bbx.subidas}) y baja para recuperarla (${bbx.bajadas}), sin pasar nunca del precio mínimo rentable`,
      cantidad: bbx.cambiosPrecio,
      ejemplos: bbx.ejemplos.slice(0, 3).map((e) => `${e.producto.length > 40 ? `${e.producto.slice(0, 38).trim()}…` : e.producto}: de ${euros(e.antes, 2)} a ${euros(e.despues, 2)}`),
      desglose: [`${entero(bbx.subidas)} ${bbx.subidas === 1 ? 'subida' : 'subidas'} donde había margen`, `${entero(bbx.bajadas)} ${bbx.bajadas === 1 ? 'bajada' : 'bajadas'} para recuperar la Buy Box`].filter((t) => !t.startsWith('0 ')),
      impacto: null,
      resultado: bbx.ganadas > 0 ? `La Buy Box se recuperó ${bbx.ganadas} ${bbx.ganadas === 1 ? 'vez' : 'veces'} en el periodo.` : null,
      ahorro: null,
    })
  }

  /* ---------- sin costes de producto (sin beneficio), la facturación por marca en lugar de la rentabilidad ---------- */
  const facturacionPorMarca =
    tipo === 'mensual' && quiere('rentabilidad') && negocio.actual.beneficio == null && conexiones.length
      ? await facturacionPorMarcaDe(s, conexiones.map((x) => x.id), productos, (k) => filasDeProducto.get(k)?.skus ?? new Set<string>()).catch((e) => {
          console.error('Informes: facturación por marca:', e instanceof Error ? e.message : e)
          return null
        })
      : null

  const base: Omit<InformeCliente, 'lectura'> = {
    version: 2,
    facturacionPorMarca,
    mesNatural,
    enfoque,
    reventa,
    modulos,
    acciones: quiere('acciones') && acciones.length ? desgloseDe(acciones) : null,
    resenas,
    tipo,
    cliente: c.nombre,
    desde,
    hasta,
    anterior,
    dias,
    moneda: 'EUR',
    generadoAt: new Date().toISOString(),
    negocio,
    publicidad: {
      actual: pubActual,
      anterior: pubAnterior,
      porTipo: [...porTipoMap.values()].filter((t) => t.gasto > 0).sort((a, b) => b.gasto - a.gasto),
      queVenden: todasB.filter((b) => b.pedidos > 0).sort((a, b) => b.ventas - a.ventas).slice(0, 8),
      sinVenta: sinVentaB.sort((a, b) => b.gasto - a.gasto).slice(0, 8),
      gastoSinVenta: sinVentaB.reduce((a, b) => a + b.gasto, 0),
      gastoBusquedas: todasB.reduce((a, b) => a + b.gasto, 0),
      busquedasSinVenta: sinVentaB.length,
      busquedasConVenta: todasB.filter((b) => b.pedidos > 0).length,
      busquedasPeriodo,
    },
    trabajo: { total: hecho.reduce((a, h) => a + h.cantidad, 0), hecho: quiere('trabajo') ? hecho : [], fichas: quiere('trabajo') ? fichas : [], resultadosFichas: resultadosFichas.slice(0, 6) },
    mercado,
    competencia,
    fichas: saludFichas,
    alertas,
    fuentes: [
      { dato: 'Ventas, unidades, pedidos, devoluciones y publicidad sobre la venta total', fuente: 'Panel de ventas de Liberty Seller (informes de pedidos y finanzas de Amazon)' },
      { dato: 'Sesiones y conversión', fuente: 'Informe de ventas y tráfico de Amazon' },
      { dato: 'Inversión, clics, ventas por publicidad y búsquedas', fuente: 'Amazon Ads (ventas atribuidas a un clic en los 7 días siguientes)' },
      { dato: 'Cuota de mercado y precio del sector', fuente: 'Amazon Brand Analytics · Rendimiento de consultas de búsqueda' },
      { dato: 'Competencia', fuente: 'Fotos diarias de los productos que se siguen (precio, ranking y ficha)' },
      { dato: 'Optimizaciones y su resultado', fuente: 'Registro de trabajo de Liberty Seller, medido antes y después de cada acción' },
      ...(reventa?.buybox ? [{ dato: 'Buy Box y precios', fuente: 'Motor de precios de Liberty Seller (lectura de las ofertas de Amazon)' }] : []),
      ...(reventa?.stock ? [{ dato: 'Stock y reposición', fuente: 'Plan de reposición de Liberty Seller con el inventario FBA de Amazon' }] : []),
      ...(resenas ? [{ dato: 'Reseñas', fuente: 'Nota y número de reseñas de cada producto, una lectura al día (Keepa)' }] : []),
    ],
  }
  return { ...base, lectura: construirLectura(base) }
}

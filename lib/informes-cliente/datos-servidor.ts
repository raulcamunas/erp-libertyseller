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
import { conexionesDeCliente } from '@/lib/cumplimiento/conexiones'
import { claseDeLog } from '@/lib/cuentas/informe'
import { costesDelPanel, cuentasDelPanel, filasDelPanel, productosDelPanel, sesionesDelPanel } from '@/lib/ventas/panel-servidor'
import { totalizar, type FilaPanel } from '@/lib/ventas/panel'
import { construirLectura } from './lectura'
import { datosReventa } from './reventa-servidor'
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
  type ProductoInforme,
  type Rival,
  type TipoDeCampana,
  type TipoInforme,
  type Enfoque,
  type TrabajoHecho,
  euros,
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

/** El último trozo del nombre de campaña es la estrategia (ASIN | SKU | RESUMEN | ESTRATEGIA): se cuenta en lenguaje de cliente */
const TIPOS: Array<{ re: RegExp; nombre: string; explicacion: string }> = [
  { re: /EXACTA|ESTABILIDAD|DOMINIO/i, nombre: 'Búsquedas exactas que ya venden', explicacion: 'Las búsquedas que han demostrado vender, cada una con su propia puja' },
  { re: /AMPLIA|FRASE/i, nombre: 'Búsquedas relacionadas', explicacion: 'Palabras elegidas para el producto y sus variaciones' },
  { re: /AUTO/i, nombre: 'Descubrimiento automático', explicacion: 'Amazon elige dónde enseñar el anuncio: sirve para encontrar búsquedas nuevas' },
  { re: /ATAQUE|ASIN/i, nombre: 'En fichas de la competencia', explicacion: 'El anuncio aparece dentro de productos parecidos' },
]
function tipoDeCampana(nombre: string): { nombre: string; explicacion: string } {
  const estrategia = nombre.split('|').at(-1) ?? nombre
  return TIPOS.find((t) => t.re.test(estrategia)) ?? { nombre: 'Otras campañas', explicacion: 'Marca, vídeo y campañas anteriores a la estructura actual' }
}

const sumarP = (xs: readonly CifrasPublicidad[]): CifrasPublicidad =>
  xs.reduce((a, x) => ({ gasto: a.gasto + x.gasto, ventas: a.ventas + x.ventas, pedidos: a.pedidos + x.pedidos, clics: a.clics + x.clics, impresiones: a.impresiones + x.impresiones }), { gasto: 0, ventas: 0, pedidos: 0, clics: 0, impresiones: 0 })

/* ------------------------------------------------------------------ */
/* Trabajo hecho                                                       */
/* ------------------------------------------------------------------ */

// En positivo: es el trabajo de la agencia contado al cliente (Raúl, 4 dic 2026: «elevando nuestro trabajo»)
const TEXTOS: Record<string, { titulo: string; singular: string; porque: string }> = {
  negativizar: { titulo: 'Búsquedas sin rentabilidad excluidas', singular: 'búsqueda sin rentabilidad excluida', porque: 'El análisis diario detecta las búsquedas que atraen clics de gente que busca otra cosa; ese presupuesto pasa a lo que vende' },
  'puja-baja': { titulo: 'Pujas optimizadas', singular: 'puja optimizada', porque: 'Lo que se paga por cada clic se ajusta al valor real de la venta, para que cada anuncio sea rentable' },
  'puja-sube': { titulo: 'Pujas reforzadas', singular: 'puja reforzada', porque: 'Segmentaciones rentables con margen para ganar más visibilidad' },
  'presupuesto-baja': { titulo: 'Presupuestos redistribuidos', singular: 'presupuesto redistribuido', porque: 'El presupuesto se concentra en las campañas que de verdad lo convierten en ventas' },
  'presupuesto-sube': { titulo: 'Presupuestos ampliados', singular: 'presupuesto ampliado', porque: 'Campañas rentables con recorrido para vender más: se les da más presupuesto' },
  pausar: { titulo: 'Segmentaciones pausadas', singular: 'segmentación pausada', porque: 'Se corta el gasto que no se traducía en ventas' },
  promover: { titulo: 'Búsquedas ganadoras con campaña propia', singular: 'búsqueda ganadora con campaña propia', porque: 'Han demostrado que venden: ahora se gestionan aparte, con su propia puja' },
  crear: { titulo: 'Campañas nuevas', singular: 'campaña nueva', porque: 'Nueva estructura para captar más búsquedas del producto' },
  activar: { titulo: 'Campañas reactivadas', singular: 'campaña reactivada', porque: 'Productos que vuelven a anunciarse' },
}
const ORDEN = ['negativizar', 'puja-baja', 'pausar', 'promover', 'puja-sube', 'presupuesto-sube', 'presupuesto-baja', 'crear', 'activar']

/** El nombre corto de lo cambiado: «reseñas google», «Coincidencia cercana», la campaña */
function objetoDe(campo: string | null, nombreCampana: string | null): string {
  const m = /«([^»]+)»/.exec(campo ?? '')
  if (m) return m[1].replace(/^ASIN (B0[A-Z0-9]{8}) y parecidos$/, 'anuncio en la ficha de un competidor').replace(/^Coincidencia cercana$/, 'búsquedas muy parecidas al producto')
  const partes = (nombreCampana ?? '').split('|').map((x) => x.trim())
  return partes.length >= 4 ? `${partes[2].toLowerCase()} · ${tipoDeCampana(nombreCampana ?? '').nombre.toLowerCase()}` : 'una campaña'
}

const num = (v: string | null) => Number(String(v ?? '').replace(',', '.'))
const dosDec = (v: string | null) => (Number.isFinite(num(v)) ? num(v).toFixed(2).replace('.', ',') : String(v ?? ''))

function ejemploDe(clase: string, r: { campo: string | null; valor_anterior: string | null; valor_nuevo: string | null; nombre_campana: string | null }): string {
  if (clase === 'negativizar') return `«${r.valor_nuevo ?? ''}»`
  if (clase.startsWith('puja')) return `${objetoDe(r.campo, r.nombre_campana)}: de ${dosDec(r.valor_anterior)} € a ${dosDec(r.valor_nuevo)} € por clic`
  if (clase.startsWith('presupuesto')) return `${objetoDe(null, r.nombre_campana)}: de ${dosDec(r.valor_anterior)} € a ${dosDec(r.valor_nuevo)} € al día`
  return objetoDe(r.campo, r.nombre_campana)
}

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
/* El informe                                                          */
/* ------------------------------------------------------------------ */

/**
 * `desdeElegido`: el primer día del periodo cuando lo marca otro (el ciclo S1–S4 de la cuenta: el mensual del ciclo son los 30 días que acaban el domingo).
 * Sin él, el mensual es el mes natural de `hasta` y el resto, los días que tocan hasta `hasta`. Un mes natural se compara con el mes natural anterior;
 * cualquier otro periodo, con los mismos días justo antes.
 */
export async function informeCliente(c: { amazonClientId: string; nombre: string }, tipo: TipoInforme, hasta: string, desdeElegido?: string | null, enfoque: Enfoque = 'marca_propia'): Promise<InformeCliente> {
  const s = createServiceClient()
  const mensual = tipo === 'mensual'
  const desde = desdeElegido && /^\d{4}-\d{2}-\d{2}$/.test(desdeElegido) && desdeElegido <= hasta ? desdeElegido : mensual ? `${hasta.slice(0, 7)}-01` : masDias(hasta, -(DIAS[tipo] - 1))
  const dias = Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / DIA) + 1
  const finAnterior = masDias(desde, -1)
  const mesNatural = esMesNatural(desde, hasta)
  const anterior = mesNatural ? { desde: `${finAnterior.slice(0, 7)}-01`, hasta: finAnterior } : { desde: masDias(desde, -dias), hasta: finAnterior }

  /* ---------- negocio (Sellerboard propio) ---------- */
  const conexiones = await conexionesDeCliente(c.amazonClientId)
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
  for (const cu of cuentasVentas) {
    ivaCuenta = { ...cu.ajustes, pct: cu.iva, porPais: cu.ivaPorPais }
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
    for (const f of filas) {
      const mes = f.dia.slice(0, 7)
      const m = serieMeses.get(mes) ?? { ventas: 0, publicidad: 0 }
      m.ventas += f.ventas
      m.publicidad += Math.abs(f.publicidad)
      serieMeses.set(mes, m)
    }
    const act = filas.filter((f) => f.dia >= desde && f.dia <= hasta)
    const ant = filas.filter((f) => f.dia >= anterior.desde && f.dia <= anterior.hasta)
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
    ? await todas<{ fecha: string; nombre: string; gasto: number; ventas: number; pedidos: number; clics: number; impresiones: number }>((i) =>
        s.from('ads_rendimiento_diario').select('fecha, nombre, gasto, ventas, pedidos, clics, impresiones').in('perfil_id', perfiles).gte('fecha', anterior.desde).lte('fecha', hasta).order('fecha').order('campaign_id').range(i, i + 999),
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
    perfiles.length && tipo !== 'semanal'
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

  /* ---------- trabajo hecho ---------- */
  const log = perfiles.length
    ? await todas<{ accion: string; campo: string | null; valor_anterior: string | null; valor_nuevo: string | null; motivo: string | null; nombre_campana: string | null }>((i) =>
        s
          .from('ads_cambios_log')
          .select('accion, campo, valor_anterior, valor_nuevo, motivo, nombre_campana')
          .in('perfil_id', perfiles)
          .eq('ok', true)
          .gte('creado_at', `${desde}T00:00:00Z`)
          .lt('creado_at', `${masDias(hasta, 1)}T00:00:00Z`)
          .order('creado_at')
          .range(i, i + 999),
      )
    : []
  const grupos = new Map<string, { cantidad: number; ejemplos: string[] }>()
  for (const r of log) {
    const campo = (r.campo ?? '').toLowerCase()
    if (r.accion === 'descartar' || r.accion === 'firmar' || campo === 'deshacer' || campo.includes('tacosobjetivo')) continue
    if (r.accion === 'negativizar' && (r.motivo ?? '').startsWith('Para que no compita')) continue
    const clase = claseDeLog({ accion: r.accion, campo: r.campo, valorAnterior: r.valor_anterior, valorNuevo: r.valor_nuevo })
    if (!clase || clase === 'otro') continue
    const g = grupos.get(clase) ?? { cantidad: 0, ejemplos: [] }
    g.cantidad++
    const ej = ejemploDe(clase, r)
    if (g.ejemplos.length < 4 && !g.ejemplos.includes(ej)) g.ejemplos.push(ej)
    grupos.set(clase, g)
  }
  const efectos = perfiles.length
    ? await todas<EfectoFila>((i) => s.from('ads_efectos').select('clase, antes, provisional, despues').in('perfil_id', perfiles).gte('aplicada_dia', desde).lte('aplicada_dia', hasta).range(i, i + 999))
    : []
  const hecho: TrabajoHecho[] = ORDEN.filter((k) => grupos.has(k)).map((k) => ({
    clave: k,
    titulo: TEXTOS[k].titulo,
    singular: TEXTOS[k].singular,
    porque: TEXTOS[k].porque,
    cantidad: grupos.get(k)!.cantidad,
    ejemplos: grupos.get(k)!.ejemplos,
    resultado: resultadoDe(k, efectos),
    ahorro: k === 'negativizar' ? ahorroDeExclusiones(efectos) : null,
  }))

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
      fichas.push({ asin: e.asin, producto: `${p?.nombre ?? e.asin} · ${NOMBRE_MERCADO[e.marketplace_id] ?? ''}`, fecha: e.created_at.slice(0, 10), campos: (e.campos ?? []).map((k) => CAMPO[k] ?? k) })
    }
  }

  /* ---------- mercado (Brand Analytics): no en reventa (el producto no es suyo) ---------- */
  let mercado: InformeCliente['mercado'] = null
  if (tipo !== 'semanal' && enfoque !== 'reventa') {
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
  if (tipo !== 'semanal' && conexiones.length && enfoque !== 'reventa') {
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
        const frente = [...productos.values()].find((p) => p.asin === k.asin_propio)
        rivales.push({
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
        if (movimientos.length >= 10) break
      }
      movimientos.sort((a, b) => a.fecha.localeCompare(b.fecha))
      competencia = { rivales: rivales.slice(0, 8), movimientos, seguidos: lista.length }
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
    actual: cifras(filasActual, ivaCuenta, costes, sumaSes(sesionesActual)),
    anterior: cifras(filasAnterior, ivaCuenta, costes, sumaSes(sesionesAnterior)),
    mercados,
    serie: [...serieMeses]
      .sort(([a], [b]) => a.localeCompare(b))
      .filter(([mes]) => mes <= hasta.slice(0, 7))
      .map(([mes, v]) => ({ mes, ventas: Math.round(v.ventas * 100) / 100, publicidad: Math.round(v.publicidad * 100) / 100 })),
    diario: [...diarioMap].sort(([a], [b]) => a.localeCompare(b)).map(([dia, v]) => ({ dia, ...v })),
    productos: [...productos.values()].filter((p) => p.ventas > 0 || p.ventasAntes > 0).sort((a, b) => b.ventas - a.ventas),
  }

  /* ---------- reventa: Buy Box, precios y stock (también en mixto) ---------- */
  const reventa = enfoque !== 'marca_propia' ? await datosReventa({ amazonClientId: c.amazonClientId, conexiones: conexiones.map((x) => x.id), desde, hasta, titulos: titulosPorSku }) : null
  // Los cambios de precio del motor son trabajo del periodo, como los de la publicidad
  const bbx = reventa?.buybox
  if (bbx && bbx.cambiosPrecio > 0) {
    hecho.unshift({
      clave: 'precios',
      titulo: 'Precios ajustados',
      singular: 'precio ajustado',
      porque: `El motor de precios sigue la Buy Box: sube cuando hay margen (${bbx.subidas}) y baja para recuperarla (${bbx.bajadas}), sin pasar nunca del precio mínimo rentable`,
      cantidad: bbx.cambiosPrecio,
      ejemplos: bbx.ejemplos.slice(0, 3).map((e) => `${e.producto.length > 40 ? `${e.producto.slice(0, 38).trim()}…` : e.producto}: de ${euros(e.antes, 2)} a ${euros(e.despues, 2)}`),
      resultado: bbx.ganadas > 0 ? `La Buy Box se recuperó ${bbx.ganadas} ${bbx.ganadas === 1 ? 'vez' : 'veces'} en el periodo.` : null,
      ahorro: null,
    })
  }

  const base: Omit<InformeCliente, 'lectura'> = {
    version: 2,
    mesNatural,
    enfoque,
    reventa,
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
    trabajo: { total: hecho.reduce((a, h) => a + h.cantidad, 0), hecho, fichas },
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
    ],
  }
  return { ...base, lectura: construirLectura(base) }
}

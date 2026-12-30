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
import { consultasGuardadas, cuentasSeoDeClientes, historialDeConsultas, periodoMostrado, type ConsultaHistorica } from '@/lib/seo/datos'
import { ultimaSemanaEntera, ultimoMesEntero } from './calculos'
import { diagnosticarTodas } from '@/lib/seo/embudo'
import { resultadoDelCambio, type ResultadoDelCambio } from '@/lib/seo/resultado-cambio'
import { sinVentasPorAsin } from '@/lib/seo/sin-stock-servidor'
import type { TramoSinVentas } from '@/lib/seo/sin-stock'
import type { TextosFicha } from '@/lib/seo/edicion'
import { costesDelPanel, cuentasDelPanel, filasDelPanel, productosDelPanel, sesionesDelPanel } from '@/lib/ventas/panel-servidor'
import { sumarTotales, totalizar, type FilaPanel, type Totales } from '@/lib/ventas/panel'
import { AMAZON_MARKETPLACES } from '@/lib/types/amazon'
import { construirLectura } from './lectura'
import { datosReventa, type BuyBoxPorSku } from './reventa-servidor'
import { NOMBRE_ACCION, desgloseDe, productoDeCampana, type TipoAccion } from './acciones'
import { leerAcciones } from './acciones-servidor'
import { campanasDe } from '@/lib/ads/campanas'
import { busquedasPorClase, campanasDelPeriodo, estadoDeCampana, marcasDeLaCuenta, porProductoDeCampanas, porTipoDeCampana, presupuestoDeLaCuenta, ubicacionesDelPeriodo, type FilaCampana, type LecturaPresupuesto } from './campanas'
import { marcasDe } from '@/lib/productos/imagenes-servidor'
import { ahorroDeExclusiones, precioFrenteAlMercado, seoSinCambio, textoSeoParaCliente, textoDeSeo, textoDelResultadoSeo } from './calculos'
import {
  DIAS,
  esMesNatural,
  type Busqueda,
  type BusquedaMercado,
  type CambioDeFicha,
  type CifrasNegocio,
  type CifrasPublicidad,
  type Embudo,
  type FichaTrabajada,
  type FrenteARivales,
  type InformeCliente,
  type Mercado,
  type MovimientoRival,
  type Rival,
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

/** El ahorro de las exclusiones solo se cuenta si luce: «460 búsquedas excluidas… habían gastado 14 €» resta más que suma (Abril, diciembre; 30 dic 2026) */
const AHORRO_MINIMO = 50

export const NOMBRE_MERCADO: Record<string, string> = {
  ATVPDKIKX0DER: 'Estados Unidos',
  A2EUQ1WTGCTBG2: 'Canadá',
  A1AM78C64UM0Y8: 'México',
  A2Q3Y263D00KWC: 'Brasil',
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
    titulo: 'Búsquedas y competidores nuevos',
    singular: 'búsqueda o competidor nuevo',
    porque: 'Palabras clave y fichas de la competencia nuevas en las campañas, y las búsquedas que ya venden pasan a tener su propia campaña',
    tipos: ['promovida', 'keyword-nueva', 'producto-nuevo', 'segmentacion'],
  },
  /**
   * EL MONTAJE DE CAMPAÑAS NUEVAS, aparte (10 dic 2026, revisión del mensual de Solter): los grupos, los anuncios, la segmentación automática y la activación de una
   * campaña recién creada son ponerla en marcha, no optimizarla. Contados como optimizaciones inflaban la cifra («260 optimizaciones» con 112 grupos y anuncios).
   * La tarjeta cuenta CAMPAÑAS (no acciones) y su resultado es lo que han vendido desde que arrancaron; ese dinero ya no se cuenta en ningún otro bloque.
   */
  {
    clave: 'montaje',
    titulo: 'Campañas nuevas en marcha',
    singular: 'campaña nueva en marcha',
    porque: 'Cada producto recibe su estructura de campañas: búsquedas exactas, amplias, automáticas y en fichas de la competencia, con su presupuesto y las exclusiones que evitan que compitan entre sí',
    tipos: ['campana-nueva', 'estructura', 'negativa-orden'],
  },
]

/** Tipos que, en una campaña creada en el periodo y en sus dos primeros días, son parte de ponerla en marcha (no una optimización) */
const DEL_ARRANQUE: ReadonlySet<TipoAccion> = new Set(['activa', 'segmentacion', 'keyword-nueva', 'producto-nuevo'])

interface Medida { dias: number; clics: number; gasto: number; ventas: number; pedidos: number }
interface EfectoFila { clase: string; antes: { unidad?: Medida } | null; provisional: { metricas?: Medida | null } | null; despues: { metricas?: Medida | null } | null }

/** El resultado medido de un tipo de cambio, en una frase. Null si todavía no hay días suficientes */
function resultadoDe(clase: string, efectos: readonly EfectoFila[]): string | null {
  const conClase = (cs: string[]) => efectos.filter((e) => cs.includes(e.clase))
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

/* ------------------------------------------------------------------ */
/* SEO: las fichas trabajadas                                          */
/* ------------------------------------------------------------------ */

const CAMPO_FICHA: Record<string, string> = { titulo: 'título', bullets: 'viñetas', highlights: 'aspectos destacados', backend: 'palabras clave ocultas', descripcion: 'descripción' }

type Razonamiento = { resumen?: string; cambios?: Array<{ campo?: string; que?: string; porQue?: string }>; palabrasNuevas?: string[] }
type EdicionLeida = { id: string; connection_id: string; asin: string; marketplace_id: string; campos: string[] | null; antes: Partial<TextosFicha> | null; despues: Partial<TextosFicha> | null; propuesta_id: string | null; created_at: string }

/**
 * LAS FICHAS TRABAJADAS EN SEO (Raúl, 10 dic 2026: «que chupe los cambios SEO hechos del módulo SEO, con sus explicaciones»). De seo_ediciones aplicadas:
 *   · una tarjeta por producto (los cambios del mismo producto en el periodo se juntan: el título de antes del primero y el de después del último);
 *   · el porqué, del razonamiento de la propuesta de la IA (seo_propuestas) o, en un cambio a mano, de las búsquedas que el cambio mete en la ficha;
 *   · el resultado a las tres semanas con la misma vara que la pestaña «Cambios» de SEO (lib/seo/resultado-cambio.ts, Brand Analytics), solo si mejora.
 * El mensual cuenta además cómo han ido las fichas cambiadas en las semanas de antes que ya se pueden medir.
 */
async function fichasTrabajadas(
  s: ReturnType<typeof createServiceClient>,
  conexiones: string[],
  productos: ReadonlyMap<string, ProductoInforme>,
  unidadesDia: ReadonlyMap<string, ReadonlyMap<string, number>>,
  desde: string,
  hasta: string,
  tipo: TipoInforme,
): Promise<NonNullable<InformeCliente['seo']> | null> {
  const mensual = tipo === 'mensual'
  const inicio = masDias(desde, -35)
  const ed = await todas<EdicionLeida>((i) =>
    s
      .from('seo_ediciones')
      .select('id, connection_id, asin, marketplace_id, campos, antes, despues, propuesta_id, created_at')
      .in('connection_id', conexiones)
      .eq('estado', 'aplicada')
      .gte('created_at', `${inicio}T00:00:00Z`)
      .lt('created_at', `${masDias(hasta, 1)}T00:00:00Z`)
      .order('created_at')
      .range(i, i + 999),
  )
  if (!ed.some((e) => e.created_at.slice(0, 10) >= desde) && !mensual) return null
  if (!ed.length) return null

  const razon = new Map<string, Razonamiento>()
  const ids = [...new Set(ed.map((e) => e.propuesta_id).filter((x): x is string => Boolean(x)))]
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await s.from('seo_propuestas').select('id, razonamiento').in('id', ids.slice(i, i + 100))
    for (const r of (data ?? []) as Array<{ id: string; razonamiento: Razonamiento | null }>) if (r.razonamiento) razon.set(r.id, r.razonamiento)
  }

  // Un grupo por producto: los cambios del periodo juntos; los de antes del periodo (solo el mensual los mide) aparte
  const grupos = new Map<string, { periodo: boolean; eds: EdicionLeida[] }>()
  for (const e of ed) {
    const periodo = e.created_at.slice(0, 10) >= desde
    if (!periodo && !mensual) continue
    const k = `${e.connection_id}|${e.marketplace_id}|${e.asin}|${periodo ? 'p' : 'a'}`
    const g = grupos.get(k) ?? { periodo, eds: [] }
    g.eds.push(e)
    grupos.set(k, g)
  }

  // Brand Analytics semanal de cada producto (solo hasta el final del periodo) y sus días sin venta (roturas de stock: lo que ensucia la medida)
  const historial = new Map<string, ConsultaHistorica[]>()
  const productosSeo = [...new Set([...grupos.keys()].map((k) => k.split('|').slice(0, 3).join('|')))]
  for (let i = 0; i < productosSeo.length; i += 5)
    await Promise.all(
      productosSeo.slice(i, i + 5).map(async (k) => {
        const [conn, mkt, asin] = k.split('|')
        const filas = await historialDeConsultas(conn, mkt, { asin, semanas: 16 }).catch(() => [] as ConsultaHistorica[])
        historial.set(k, filas.filter((f) => f.hasta <= hasta))
      }),
    )
  const sinVentas = new Map<string, Record<string, TramoSinVentas[]>>()
  for (const conn of new Set(productosSeo.map((k) => k.split('|')[0])))
    sinVentas.set(conn, await sinVentasPorAsin(conn, productosSeo.filter((k) => k.startsWith(`${conn}|`)).map((k) => k.split('|')[2]), Date.parse(`${hasta}T23:59:59Z`)).catch(() => ({})))

  const fichas: FichaTrabajada[] = []
  const medidas: NonNullable<InformeCliente['seo']>['medidas'] = []
  let cambios = 0
  for (const [k, g] of grupos) {
    const [conn, mkt, asin] = k.split('|')
    const eds = g.eds
    if (g.periodo) cambios += eds.length
    const ultima = eds[eds.length - 1]
    const fecha = ultima.created_at.slice(0, 10)
    const antes = eds[0].antes ?? {}
    const despues = eds.reduce<Partial<TextosFicha>>((a, e) => ({ ...a, ...(e.despues ?? {}) }), { ...antes })
    const p = productos.get(`${mkt}|${asin}`)
    const nombre = p?.nombre ?? despues.titulo ?? asin
    // Los cambios del mismo producto con más de 3 días de diferencia son «otro cambio» (ensucian la medida); los de la misma tanda, no
    const otros = ed.filter((e) => e.asin === asin && e.marketplace_id === mkt && Math.abs(Date.parse(e.created_at.slice(0, 10)) - Date.parse(fecha)) > 3 * DIA).map((e) => e.created_at.slice(0, 10))
    let r: ResultadoDelCambio | null = null
    const filas = historial.get(`${conn}|${mkt}|${asin}`) ?? []
    if (filas.length)
      try {
        r = resultadoDelCambio({ asin, fecha, antes, despues, filas, sinVentas: sinVentas.get(conn)?.[asin] ?? null, otrosCambios: otros, hoy: hasta })
      } catch {
        r = null
      }
    const resultado = (r ? textoDelResultadoSeo(r) : null) ?? (mensual ? resultadoDeFicha(unidadesDia.get(`${mkt}|${asin}`), fecha, hasta) : null)
    if (!g.periodo) {
      if (resultado) medidas.push({ producto: `${nombre} · ${NOMBRE_MERCADO[mkt] ?? mkt}`, fecha, texto: resultado })
      continue
    }
    const conRazon = [...eds].reverse().map((e) => (e.propuesta_id ? razon.get(e.propuesta_id) : undefined)).find(Boolean)
    const entran = (r?.tocadas ?? [])
      .filter((t) => t.cambio === 'entra')
      .slice(0, 3)
      .map((t) => ({ consulta: t.consulta, compras: t.comprasMercado > 0 ? Math.round(t.comprasMercado) : null, donde: t.donde }))
    let porque = textoSeoParaCliente(conRazon?.resumen)
    if (!porque && entran.length) {
      const compras = entran.reduce((a, t) => a + (t.compras ?? 0), 0)
      const dondeTxt = entran.some((t) => t.donde === 'titulo') ? 'El título' : 'La ficha'
      porque = `${dondeTxt} recoge ahora ${entran.map((t) => `«${t.consulta}»`).join(entran.length === 2 ? ' y ' : ', ')}${compras >= 3 ? `, ${entran.length === 1 ? 'una búsqueda que mueve' : 'búsquedas que mueven'} unas ${entero(compras)} compras a la semana en Amazon` : ''}.`
    }
    const campos = [...new Set(eds.flatMap((e) => e.campos ?? []))]
    const tituloCambia = campos.includes('titulo') && (antes.titulo ?? '').trim() !== (despues.titulo ?? '').trim()
    fichas.push({
      asin,
      producto: nombre,
      mercado: NOMBRE_MERCADO[mkt] ?? mkt,
      imagen: p?.imagen ?? null,
      fecha,
      campos: campos.map((c) => CAMPO_FICHA[c] ?? c),
      tituloAntes: tituloCambia ? (antes.titulo ?? null) : null,
      tituloDespues: tituloCambia ? (despues.titulo ?? null) : null,
      porque,
      detalle: (conRazon?.cambios ?? [])
        .map((c) => ({ campo: CAMPO_FICHA[c.campo ?? ''] ?? textoDeSeo(c.campo) ?? '', que: textoSeoParaCliente(c.que) ?? '', porQue: textoSeoParaCliente(c.porQue) }))
        // Solo lo que cambia, y sin la cocina de la IA (si el «qué» se queda vacío al limpiarlo, la línea no sale)
        .filter((c) => c.que && !seoSinCambio(c.que))
        .slice(0, 5),
      entran,
      palabrasNuevas: (conRazon?.palabrasNuevas ?? []).filter((x) => typeof x === 'string' && x.trim()).slice(0, 8),
      resultado,
    })
  }
  if (!fichas.length && !medidas.length) return null
  // Primero los productos que más venden
  const ventasDe = (f: FichaTrabajada) => [...productos.values()].find((x) => x.asin === f.asin)?.ventas ?? 0
  fichas.sort((a, b) => ventasDe(b) - ventasDe(a) || a.fecha.localeCompare(b.fecha))
  return { fichas: fichas.slice(0, mensual ? 24 : 12), cambios, productos: fichas.length, medidas: medidas.slice(0, 6) }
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
    // Un producto sin nota ni reseñas no sale en la tabla: una fila de rayas no dice nada (Solter, noviembre 2026: 6 de 8 filas vacías)
    if (nota == null && !(total && total > 0)) continue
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

/**
 * Las búsquedas de Brand Analytics del último periodo de Amazon que cabe ENTERO en el informe. La de SEO es la última que haya: al generar o recalcular
 * un informe pasado, el quincenal del 30 nov al 13 dic salía con la semana del 20 al 26 dic (30 dic 2026). Semanas de domingo a sábado; meses naturales.
 */
async function consultasDelPeriodo(connectionId: string, marketplaceId: string, periodo: 'WEEK' | 'MONTH', hasta: string) {
  const mostrado = await periodoMostrado(connectionId, marketplaceId, periodo)
  if (!mostrado) return []
  const ultimo = periodo === 'WEEK' ? ultimaSemanaEntera(hasta) : ultimoMesEntero(hasta)
  if (mostrado <= ultimo) return consultasGuardadas(connectionId, marketplaceId, periodo, mostrado)
  // El último que cabe y, si Amazon aún no lo tenía leído, el de antes
  for (const desde of [ultimo, periodo === 'WEEK' ? masDias(ultimo, -7) : `${masDias(ultimo, -1).slice(0, 7)}-01`]) {
    const filas = await consultasGuardadas(connectionId, marketplaceId, periodo, desde)
    if (filas.length) return filas
  }
  return []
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
    // El día que un SKU gasta en anuncios sin vender, su fila no trae ASIN: se le pone el de sus otras filas (o el del catálogo) para que ese gasto
    // cuente en su producto y no en una ficha suelta que no sale (Solter, noviembre: 15 € de 203 € llegaban a los productos)
    const asinDeSku = new Map<string, string>()
    for (const [sku, t] of Object.entries(catalogo.titulos)) if (t?.asin) asinDeSku.set(sku, t.asin)
    for (const f of filas) if (f.sku && f.asin) asinDeSku.set(f.sku, f.asin)
    const asinDe = (f: FilaPanel) => f.asin ?? (f.sku ? asinDeSku.get(f.sku) : undefined) ?? f.sku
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
      const k = `${f.mkt}|${asinDe(f)}`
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
      const asin = asinDe(f)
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
    ? await todas<{ perfil_id: string; fecha: string; campaign_id: string | number | null; nombre: string; gasto: number; ventas: number; pedidos: number; clics: number; impresiones: number }>((i) =>
        s.from('ads_rendimiento_diario').select('perfil_id, fecha, campaign_id, nombre, gasto, ventas, pedidos, clics, impresiones').in('perfil_id', perfiles).gte('fecha', anterior.desde).lte('fecha', hasta).order('fecha').order('campaign_id').range(i, i + 999),
      )
    : []
  // Brands y Display (ads_sbsd_diario, desde diciembre de 2026): cuentan en la inversión y en el desglose. Products va en ads_rendimiento_diario; no se repiten
  const filasSbsd = perfiles.length
    ? await todas<{ perfil_id: string; fecha: string; campaign_id: string; producto: string; nombre: string | null; estado: string | null; presupuesto: number | null; gasto: number; ventas: number; pedidos: number; clics: number; impresiones: number }>((i) =>
        s.from('ads_sbsd_diario').select('perfil_id, fecha, campaign_id, producto, nombre, estado, presupuesto, gasto, ventas, pedidos, clics, impresiones').in('perfil_id', perfiles).gte('fecha', anterior.desde).lte('fecha', hasta).order('fecha').order('campaign_id').range(i, i + 999),
      ).catch(() => [])
    : []
  const filasCampana: FilaCampana[] = [
    ...filasAds.map((r) => ({ fecha: r.fecha, campaignId: String(r.campaign_id ?? ''), perfilId: r.perfil_id, nombre: r.nombre ?? '', red: 'sp' as const, gasto: n(r.gasto), ventas: n(r.ventas), pedidos: n(r.pedidos), clics: n(r.clics), impresiones: n(r.impresiones) })),
    ...filasSbsd.map((r) => ({ fecha: r.fecha, campaignId: String(r.campaign_id), perfilId: r.perfil_id, nombre: r.nombre ?? '', red: (r.producto === 'sd' ? 'sd' : 'sb') as 'sb' | 'sd', gasto: n(r.gasto), ventas: n(r.ventas), pedidos: n(r.pedidos), clics: n(r.clics), impresiones: n(r.impresiones) })),
  ]
  const aP = (r: FilaCampana): CifrasPublicidad => ({ gasto: r.gasto, ventas: r.ventas, pedidos: r.pedidos, clics: r.clics, impresiones: r.impresiones })
  const pubActual = sumarP(filasCampana.filter((r) => r.fecha >= desde).map(aP))
  const pubAnterior = sumarP(filasCampana.filter((r) => r.fecha < desde).map(aP))
  const porTipo = porTipoDeCampana(filasCampana, desde, hasta)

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
  const { acciones, campanas, campanaDe, exclusiones } =
    perfiles.length && (quiere('trabajo') || quiere('acciones'))
      ? await leerAcciones(anunciantes.map((a) => ({ id: a.id, pais: a.pais ? a.pais.toUpperCase() : null })), desde, hasta)
      : { acciones: [], campanas: [], campanaDe: [], exclusiones: [] }
  const efectos = perfiles.length
    ? await todas<EfectoFila>((i) => s.from('ads_efectos').select('clase, antes, provisional, despues').in('perfil_id', perfiles).gte('aplicada_dia', desde).lte('aplicada_dia', hasta).range(i, i + 999))
    : []
  // Las campañas creadas en el periodo y el día en que se crearon
  const nuevas = new Map<string, string>()
  for (const x of campanas) if (x.tipo === 'campana-nueva' && (!nuevas.has(x.campaignId) || x.fecha < nuevas.get(x.campaignId)!)) nuevas.set(x.campaignId, x.fecha)
  /** El bloque de cada acción: lo del arranque de una campaña nueva va al montaje aunque su tipo sea de otro bloque */
  const bloqueDe = (i: number): string | null => {
    const t = acciones[i].tipo
    const cid = campanaDe[i]
    const creada = cid ? nuevas.get(cid) : undefined
    if (creada && DEL_ARRANQUE.has(t) && acciones[i].fecha <= masDias(creada, 2)) return 'montaje'
    return BLOQUES.find((b) => b.tipos.includes(t))?.clave ?? null
  }
  const porBloque = new Map<string, number[]>()
  acciones.forEach((_, i) => {
    const b = bloqueDe(i)
    if (b) porBloque.set(b, [...(porBloque.get(b) ?? []), i])
  })
  /** Lo que han vendido por anuncio unas campañas desde un día (cada campaña, su día) hasta el final. Cada campaña cuenta una sola vez */
  const vendidoDesde = (desdeCampana: ReadonlyMap<string, string>) =>
    desdeCampana.size
      ? filasAds.reduce((a, r) => {
          const d = desdeCampana.get(String(r.campaign_id ?? ''))
          return d && r.fecha >= d && r.fecha <= hasta ? a + n(r.ventas) : a
        }, 0)
      : 0
  // El ahorro de las exclusiones: el gasto sin venta de cada búsqueda excluida, de su foto de 30 días anterior
  let ahorroExcl: { gasto: number; busquedas: number } | null = null
  if (exclusiones.length) {
    const cids = [...new Set(exclusiones.map((x) => x.campaignId))]
    const fotosExcl: Array<{ campaign_id: string | number | null; termino: string; semana: string; hasta: string; gasto: number; pedidos: number }> = []
    for (let i = 0; i < cids.length; i += 100) {
      const lote = cids.slice(i, i + 100)
      fotosExcl.push(
        ...(await todas<(typeof fotosExcl)[number]>((k) =>
          s.from('ads_terminos_semana').select('campaign_id, termino, semana, hasta, gasto, pedidos').in('perfil_id', [...new Set(exclusiones.map((x) => x.perfilId))]).in('campaign_id', lote).gte('hasta', masDias(desde, -40)).lte('hasta', hasta).order('semana').order('termino').range(k, k + 999),
        ).catch(() => [])),
      )
    }
    ahorroExcl = ahorroDeExclusiones(exclusiones, fotosExcl)
  }
  const hecho: TrabajoHecho[] = []
  for (const bq of BLOQUES) {
    const indices = porBloque.get(bq.clave) ?? []
    if (!indices.length) continue
    const cuentaTipos = new Map<TipoAccion, number>()
    for (const i of indices) cuentaTipos.set(acciones[i].tipo, (cuentaTipos.get(acciones[i].tipo) ?? 0) + 1)
    const partes = [...cuentaTipos.keys()].sort((x, y) => cuentaTipos.get(y)! - cuentaTipos.get(x)!)
    let cantidad = indices.length
    let desglose = partes.map((t) => `${entero(cuentaTipos.get(t)!)} ${NOMBRE_ACCION[t][cuentaTipos.get(t)! === 1 ? 0 : 1]}`)
    let resultado: string | null = null
    let impacto: number | null = null
    let ahorro: number | null = null
    if (bq.clave === 'recorte') {
      // Solo si es una cifra que diga algo (10 € o más): «4 € que ya no se gastan» no suma
      if (ahorroExcl && ahorroExcl.gasto >= AHORRO_MINIMO) {
        const totalExcl = new Set(exclusiones.map((x) => `${x.campaignId}|${x.termino}`)).size
        ahorro = ahorroExcl.gasto
        impacto = ahorroExcl.gasto
        const quien =
          ahorroExcl.busquedas >= totalExcl
            ? ahorroExcl.busquedas === 1
              ? 'La búsqueda excluida había gastado'
              : `Las ${entero(ahorroExcl.busquedas)} búsquedas excluidas habían gastado`
            : `${entero(ahorroExcl.busquedas)} de las búsquedas excluidas ${ahorroExcl.busquedas === 1 ? 'había' : 'habían'} gastado`
        resultado = `${quien} ${euros(ahorroExcl.gasto)} en los 30 días anteriores sin traer ninguna venta: ese dinero queda para lo que sí vende.`
      } else resultado = resultadoDe('puja-baja', efectos)
    } else if (bq.clave === 'impulso') {
      // Solo campañas que ya existían: lo que venden las nuevas se cuenta en su tarjeta
      const primera = new Map<string, string>()
      for (const i of indices) {
        const cid = campanaDe[i]
        if (cid && !nuevas.has(cid) && (!primera.has(cid) || acciones[i].fecha < primera.get(cid)!)) primera.set(cid, acciones[i].fecha)
      }
      const v = vendidoDesde(primera)
      if (v >= 1) {
        impacto = v
        resultado = `Las campañas reforzadas han vendido ${euros(v)} por anuncio desde el ajuste.`
      }
    } else if (bq.clave === 'montaje') {
      // Se cuentan campañas, no acciones: «12 campañas nuevas en marcha» con su desglose
      const productosNuevos = new Set(indices.filter((i) => acciones[i].tipo === 'campana-nueva').map((i) => acciones[i].producto))
      if (nuevas.size) {
        cantidad = nuevas.size
        desglose = [
          `${entero(nuevas.size)} ${nuevas.size === 1 ? 'campaña' : 'campañas'} para ${entero(productosNuevos.size)} ${productosNuevos.size === 1 ? 'producto' : 'productos'}`,
          ...desglose.filter((t) => !/campañas? nuevas?$/.test(t)),
        ]
      }
      const v = vendidoDesde(nuevas)
      if (v >= 1) {
        impacto = v
        resultado = `Las campañas nuevas ya han vendido ${euros(v)} por anuncio desde su arranque.`
      }
    }
    hecho.push({ clave: bq.clave, titulo: bq.titulo, singular: bq.singular, porque: bq.porque, cantidad, ejemplos: desglose, desglose, resultado, ahorro, impacto })
  }

  /* ---------- el desglose de las campañas (lib/informes-cliente/campanas.ts): campaña a campaña, presupuestos, emplazamiento y tipo de búsqueda ---------- */
  const excluidas = new Set(exclusiones.map((x) => x.termino.toLowerCase()))
  const desgloseCampanas = quiere('publicidad') && filasCampana.length ? await leerDesgloseCampanas() : {}
  async function leerDesgloseCampanas(): Promise<Partial<InformeCliente['publicidad']>> {
    const [presu, ubic] = await Promise.all([
      todas<{ perfil_id: string; campaign_id: string; fecha_local: string; presupuesto: number | null; estado_campana: string | null; agotada_min: number | null; agotada_por_estado: boolean }>((i) =>
        s.from('ads_presupuesto_dia').select('perfil_id, campaign_id, fecha_local, presupuesto, estado_campana, agotada_min, agotada_por_estado').in('perfil_id', perfiles).gte('fecha_local', desde).lte('fecha_local', masDias(hasta, 10)).order('fecha_local').order('campaign_id').range(i, i + 999),
      ).catch(() => []),
      s.from('ads_ubicaciones').select('desde, hasta, filas').in('perfil_id', perfiles).then((r) => (r.data ?? []) as Array<{ desde: string | null; hasta: string | null; filas: Array<{ ubicacion?: string; gasto?: number; ventas?: number; pedidos?: number; clics?: number }> }>, () => []),
    ])
    const lecturas: LecturaPresupuesto[] = [
      ...presu.map((r) => ({ campaignId: String(r.campaign_id), perfilId: r.perfil_id, fecha: r.fecha_local, presupuesto: r.presupuesto == null ? null : n(r.presupuesto), estado: r.estado_campana, agotada: r.agotada_min != null && !r.agotada_por_estado })),
      ...filasSbsd.filter((r) => r.fecha >= desde).map((r) => ({ campaignId: String(r.campaign_id), perfilId: r.perfil_id, fecha: r.fecha, presupuesto: r.presupuesto == null ? null : n(r.presupuesto), estado: r.estado, agotada: null })),
    ]
    const nombreDeAsin = new Map<string, string>()
    for (const p of productos.values()) if (/^B0[A-Z0-9]{8}$/i.test(p.asin) && p.nombre && p.nombre !== p.asin && !nombreDeAsin.has(p.asin.toUpperCase())) nombreDeAsin.set(p.asin.toUpperCase(), p.nombre)
    // El producto de las campañas que monta el ERP aunque su nombre no lleve el ASIN (ads_estructuras → ads_productos)
    const asinDeCampana = new Map<string, string>()
    try {
      const estructuras = await todas<{ campaign_id: string | number | null; producto_id: string | null }>((i) =>
        s.from('ads_estructuras').select('campaign_id, producto_id').in('perfil_id', perfiles).not('campaign_id', 'is', null).order('id').range(i, i + 999),
      )
      const ids = [...new Set(estructuras.map((e) => e.producto_id).filter((x): x is string => !!x))]
      const prods = ids.length ? ((await s.from('ads_productos').select('id, asin, titulo').in('id', ids)).data ?? []) as Array<{ id: string; asin: string | null; titulo: string | null }> : []
      const porId = new Map(prods.map((p) => [p.id, p]))
      for (const e of estructuras) {
        const p = e.producto_id ? porId.get(e.producto_id) : undefined
        if (!p?.asin || e.campaign_id == null) continue
        asinDeCampana.set(String(e.campaign_id), p.asin.toUpperCase())
        if (p.titulo && !nombreDeAsin.has(p.asin.toUpperCase())) nombreDeAsin.set(p.asin.toUpperCase(), p.titulo)
      }
    } catch {
      // Sin la tabla o sin permiso: las campañas se quedan con el producto de su nombre
    }
    const todasC = campanasDelPeriodo({
      asinDeCampana,
      filas: filasCampana,
      lecturas,
      desde,
      hasta,
      nombreDeAsin,
      paisDePerfil: new Map(anunciantes.map((a) => [a.id, anunciantes.length > 1 && a.pais ? a.pais.toUpperCase() : null])),
      nuevas: new Set(nuevas.keys()),
    })
    // Las campañas sin ninguna lectura guardada (paradas antes de que se empezara a guardar el presupuesto): su presupuesto y estado de ahora, de Amazon.
    // Solo en un informe reciente: en uno viejo, el estado de hoy no sería el de entonces
    const sinLectura = todasC.filter((x) => x.estado == null && x.red === 'sp')
    if (sinLectura.length && hasta >= masDias(new Date().toISOString().slice(0, 10), -45)) {
      const vivas = new Map<string, { presupuesto: number | null; estado: string }>()
      await Promise.race([
        Promise.all(
          anunciantes.map((a) =>
            campanasDe(a.conexionId, a.profileId).then(
              (r) => r.campanas.forEach((k) => vivas.set(String(k.campaignId), { presupuesto: k.presupuesto, estado: k.estado })),
              () => undefined,
            ),
          ),
        ),
        new Promise((r) => setTimeout(r, 20_000)),
      ])
      for (const x of sinLectura) {
        const v = vivas.get(x.id)
        if (!v) continue
        x.estado = estadoDeCampana(v.estado)
        x.presupuesto = v.presupuesto
      }
    }
    // Las marcas de lo que se anuncia (catálogo de Amazon) y el nombre del cliente: para separar las búsquedas de marca de las genéricas
    const asinsAnunciados = [...new Set(todasC.map((x) => x.asin).filter((x): x is string => !!x))].slice(0, 80)
    const marcasCat = asinsAnunciados.length
      ? await Promise.race([marcasDe(ES, asinsAnunciados, { connectionId: conexiones[0]?.id ?? null }).catch(() => ({}) as Record<string, string | null>), new Promise<Record<string, string | null>>((r) => setTimeout(() => r({}), 15_000))])
      : {}
    const marcas = marcasDeLaCuenta({
      cliente: c.nombre,
      catalogo: Object.values(marcasCat).filter((x): x is string => !!x),
      titulos: [...nombreDeAsin.values()],
      nombresCampana: [...new Set(filasCampana.map((r) => productoDeCampana(r.nombre)))],
      busquedas: todasB.map((b) => b.termino),
    })
    const MAX = mensual ? 40 : 25
    return {
      porTipoAnterior: porTipoDeCampana(filasCampana, anterior.desde, anterior.hasta),
      campanas: todasC.slice(0, MAX),
      campanasFuera: Math.max(0, todasC.filter((x) => x.gasto > 0).length - MAX),
      activas: {
        actual: new Set(filasCampana.filter((r) => r.fecha >= desde && r.gasto > 0).map((r) => r.campaignId)).size,
        anterior: new Set(filasCampana.filter((r) => r.fecha < desde && r.gasto > 0).map((r) => r.campaignId)).size,
      },
      presupuesto: presupuestoDeLaCuenta(todasC, pubActual.gasto, dias),
      ubicaciones: ubicacionesDelPeriodo(ubic, desde, hasta),
      ventasBusquedas: Math.round(todasB.reduce((a, b) => a + b.ventas, 0) * 100) / 100,
      porClase: busquedasPorClase(todasB, marcas),
      porProducto: porProductoDeCampanas(todasC),
    }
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

  /* ---------- SEO: las fichas trabajadas, con su porqué y su resultado ---------- */
  const seo =
    quiere('seo') && conexiones.length
      ? await fichasTrabajadas(s, conexiones.map((x) => x.id), productos, unidadesDia, desde, hasta, tipo).catch((e) => {
          console.error('Informes: fichas trabajadas en SEO:', e instanceof Error ? e.message : e)
          return null
        })
      : null

  /* ---------- mercado (Brand Analytics): no en reventa (el producto no es suyo) ---------- */
  let mercado: InformeCliente['mercado'] = null
  // También para «Producto a producto» (el tráfico de cada producto en sus búsquedas), aunque el módulo de mercado no vaya
  if ((quiere('mercado') || quiere('productos')) && enfoque !== 'reventa') {
    const cuentasSeo = (await cuentasSeoDeClientes([c.amazonClientId])).get(c.amazonClientId) ?? []
    const cuentaSeo = cuentasSeo.find((x) => x.marketplaceId === ES) ?? cuentasSeo[0]
    if (cuentaSeo) {
      const filas = await consultasDelPeriodo(cuentaSeo.connectionId, cuentaSeo.marketplaceId, tipo === 'mensual' ? 'MONTH' : 'WEEK', hasta)
      // Las búsquedas que alguien ya marcó en SEO como de otro producto («ajena»)
      const { data: decididas } = await s.from('seo_busquedas_decididas').select('consulta, decision').eq('connection_id', cuentaSeo.connectionId)
      const ajenas = new Set(((decididas ?? []) as Array<{ consulta: string; decision: string }>).filter((x) => x.decision === 'ajena').map((x) => x.consulta.toLowerCase()))
      // El tráfico de cada producto en sus búsquedas: lo suyo y lo de todo el mercado en esas mismas búsquedas (cada búsqueda una vez por producto)
      for (const asin of new Set(filas.map((f) => f.asin))) {
        const p = productos.get(`${cuentaSeo.marketplaceId}|${asin}`)
        if (!p) continue
        const t = { impresiones: 0, clics: 0, compras: 0, impresionesMercado: 0, clicsMercado: 0, comprasMercado: 0 }
        const vistas = new Set<string>()
        for (const f of filas) {
          if (f.asin !== asin || ajenas.has(f.consulta.toLowerCase()) || vistas.has(f.consulta)) continue
          vistas.add(f.consulta)
          t.impresiones += n(f.impresionesAsin)
          t.clics += n(f.clicsAsin)
          t.compras += n(f.comprasAsin)
          t.impresionesMercado += n(f.impresionesTotal)
          t.clicsMercado += n(f.clicsTotal)
          t.comprasMercado += n(f.comprasTotal)
        }
        if (t.impresiones > 0) p.busquedas = t
      }
      if (filas.length && quiere('mercado')) {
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
        mercado = { periodo: `${f0.desde}|${f0.hasta}`, embudo, busquedas: busquedas.slice(0, 14), precio: precioFrenteAlMercado(busquedas) }
      }
    }
  }

  /* ---------- competencia: cada producto que vende frente a sus rivales directos (10 dic 2026) ---------- */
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
      const rangosDe = (bsr: unknown) =>
        (Array.isArray(bsr) ? (bsr as Array<{ rank?: number; ranking?: number; categoria?: string; category?: string; nombre?: string; tipo?: string }>) : [])
          .filter((b) => (b.rank ?? b.ranking) != null)
          .map((b) => ({ rank: Number(b.rank ?? b.ranking), categoria: (b.categoria ?? b.category ?? b.nombre ?? '').trim() || null, tipo: b.tipo ?? null }))

      // Los productos propios que venden en el periodo, del que más vende al que menos, y su puesto en cada categoría al final del periodo
      const vendidosPropios = [...productos.entries()].filter(([, p]) => p.ventas > 0 && p.propia !== false).sort(([, a], [, b]) => b.ventas - a.ventas)
      const rangoPropio = new Map<string, Map<string, number>>()
      const asinsPropios = [...new Set(vendidosPropios.map(([, p]) => p.asin))].slice(0, 300)
      if (asinsPropios.length) {
        const rk = await todas<{ asin: string; categoria: string | null; rank: number | null; fecha: string }>((i) =>
          s
            .from('amazon_snapshots_bsr')
            .select('asin, categoria, rank, fecha')
            .in('connection_id', conexiones.map((x) => x.id))
            .eq('tipo', 'categoria')
            .in('asin', asinsPropios)
            // La última lectura: amazon_snapshots_bsr solo guarda dos días (lib/plataforma/limpieza.ts), igual que el «n.º» de cada producto del informe
            .gte('fecha', new Date(Date.now() - 3 * DIA).toISOString())
            .order('fecha', { ascending: false })
            .range(i, i + 999),
        ).catch(() => [])
        const diaDe = new Map<string, string>()
        for (const r of rk) {
          if (!r.categoria || !r.rank) continue
          const dia = r.fecha.slice(0, 10)
          if (diaDe.has(r.asin) && diaDe.get(r.asin) !== dia) continue
          diaDe.set(r.asin, dia)
          const m = rangoPropio.get(r.asin) ?? new Map<string, number>()
          if (!m.has(r.categoria.trim())) m.set(r.categoria.trim(), Number(r.rank))
          rangoPropio.set(r.asin, m)
        }
      }
      const directos: FrenteARivales[] = []
      for (const [k, p] of vendidosPropios) {
        const mkt = k.split('|')[0]
        const suyos = lista.filter((x) => x.asin_propio === p.asin && x.marketplace_id === mkt)
        if (!suyos.length) continue
        const nuestros = rangoPropio.get(p.asin) ?? new Map<string, number>()
        let conRanking = 0
        let porDetras = 0
        let conPrecio = 0
        let masCaros = 0
        let catComparada: string | null = null
        const vistos: Array<{ marca: string; precio: number | null; ranking: number | null; detras: boolean; caro: boolean }> = []
        for (const r of suyos) {
          const f = ultima.get(r.id)
          if (!f) continue
          const comun = rangosDe(f.bsr).find((b) => b.categoria && nuestros.has(b.categoria))
          let detras = false
          if (comun?.categoria) {
            conRanking++
            catComparada ??= comun.categoria
            if (comun.rank > nuestros.get(comun.categoria)!) {
              porDetras++
              detras = true
            }
          }
          const precioRival = f.precio != null ? Number(f.precio) : null
          let caro = false
          if (precioRival != null && precioRival > 0 && p.precioMedio != null && p.precioMedio > 0) {
            conPrecio++
            if (precioRival > p.precioMedio * 1.01) {
              masCaros++
              caro = true
            }
          }
          vistos.push({ marca: (f.marca ?? r.nombre ?? r.asin_rival).slice(0, 40), precio: precioRival, ranking: comun?.rank ?? null, detras, caro })
        }
        // Solo lo que suma: cada cifra sale si deja bien al producto (al menos la mitad de sus rivales por detrás, o más caros). «1 de 10 es más caro» dice que
        // 9 son más baratos: eso no sale (Solter, diciembre 2026)
        const verRanking = conRanking > 0 && porDetras / conRanking >= 0.5
        const verPrecio = conPrecio > 0 && masCaros / conPrecio >= 0.5
        if (!verRanking && !verPrecio) continue
        const supera: FrenteARivales['supera'] = vistos
          .filter((v) => (verRanking && v.detras) || (verPrecio && v.caro))
          .slice(0, 4)
          .map((v) => ({ marca: v.marca, precio: verPrecio && v.caro ? v.precio : null, ranking: verRanking && v.detras ? v.ranking : null }))
        const mejor = catComparada ? ([catComparada, nuestros.get(catComparada)!] as const) : ([...nuestros.entries()].sort((a, b) => a[1] - b[1])[0] ?? null)
        directos.push({
          asin: p.asin,
          producto: p.nombre,
          imagen: p.imagen,
          precio: p.precioMedio ?? null,
          ranking: mejor ? mejor[1] : null,
          categoria: mejor ? mejor[0] : null,
          rivales: suyos.length,
          conRanking: verRanking ? conRanking : 0,
          porDetras: verRanking ? porDetras : 0,
          conPrecio: verPrecio ? conPrecio : 0,
          masCaros: verPrecio ? masCaros : 0,
          supera,
        })
        if (directos.length >= 5) break
      }

      // Las tarjetas de rivales: solo los de productos que venden y que no son más baratos que nosotros (una tarjeta que nos deja caros no suma)
      const rivales: Rival[] = []
      for (const k of lista) {
        const f = ultima.get(k.id)
        if (!f) continue
        const b0 = rangosDe(f.bsr)[0]
        const frente = vendidosPropios.map(([, p]) => p).find((p) => p.asin === k.asin_propio)
        const precio = f.precio != null ? Number(f.precio) : null
        if (!frente?.precioMedio || precio == null || precio < frente.precioMedio * 0.99) continue
        rivales.push({
          precioFrente: frente.precioMedio,
          nombre: (f.titulo ?? k.nombre ?? k.asin_rival).slice(0, 70),
          marca: f.marca,
          imagen: Array.isArray(f.imagenes) ? (f.imagenes[0] ?? null) : null,
          precio,
          ranking: b0 ? b0.rank : null,
          categoria: b0?.categoria ?? null,
          frente: frente.nombre,
        })
      }
      rivales.sort((a, b) => (a.ranking ?? 1e9) - (b.ranking ?? 1e9))

      // Los movimientos: solo de rivales directos de lo que vende, y solo los que cuentan algo útil (no el ranking que baila cada día)
      const idsDirectos = lista.filter((k) => vendidosPropios.some(([, p]) => p.asin === k.asin_propio)).map((k) => k.id)
      const movimientos: Array<MovimientoRival & { peso: number }> = []
      if (idsDirectos.length) {
        const cambiosRival = await todas<{ competidor_id: string; fecha: string; campo: string; resumen: string; magnitud: number | null }>((i) =>
          s.from('seo_competidores_cambios').select('competidor_id, fecha, campo, resumen, magnitud').in('competidor_id', idsDirectos).gte('fecha', desde).lte('fecha', hasta).order('fecha').range(i, i + 999),
        ).catch(() => [])
        const vistos = new Set<string>()
        const numero = (t: string) => Number(t.replace(/\./g, ''))
        for (const m of cambiosRival) {
          const k = lista.find((x) => x.id === m.competidor_id)
          const propio = vendidosPropios.map(([, p]) => p).find((p) => p.asin === k?.asin_propio)
          const quien = ultima.get(m.competidor_id)?.marca ?? k?.nombre ?? k?.asin_rival ?? 'Un competidor'
          let que: string | null = null
          let peso = 0
          if (m.campo === 'precio' && /^sube/i.test(m.resumen) && Math.abs(Number(m.magnitud ?? 0)) >= 3) {
            que = `sube su precio ${m.resumen.replace(/^sube\s*/i, '')}`
            peso = 2
          } else if (m.campo === 'bsr' && propio) {
            const x = /empeora del #([\d.]+) al #([\d.]+) en (.+)$/i.exec(m.resumen)
            const nuestro = x ? rangoPropio.get(propio.asin)?.get(x[3].trim()) : undefined
            if (x && nuestro != null && numero(x[1]) < nuestro && numero(x[2]) > nuestro) {
              que = `pasa por detrás de «${propio.nombre.length > 44 ? `${propio.nombre.slice(0, 43).trim()}…` : propio.nombre}» en el ranking de ${x[3].trim()}`
              peso = 3
            }
          } else if (m.campo === 'titulo') {
            que = 'cambia el título de su ficha'
            peso = 1
          } else if (m.campo === 'bullets') {
            que = 'cambia las viñetas de su ficha'
            peso = 1
          } else if (m.campo === 'imagenes') {
            que = 'cambia las fotos de su ficha'
            peso = 1
          }
          if (!que) continue
          const clave = `${quien}|${m.campo}`
          if (vistos.has(clave)) continue
          vistos.add(clave)
          movimientos.push({ fecha: m.fecha, quien, que, peso })
        }
      }
      const elegidos = movimientos
        .sort((a, b) => b.peso - a.peso || b.fecha.localeCompare(a.fecha))
        .slice(0, 6)
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .map(({ fecha, quien, que }) => ({ fecha, quien, que }))
      competencia = { rivales: rivales.slice(0, 6), movimientos: elegidos, seguidos: lista.length, directos }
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
      porque: `El motor de precios sigue la Buy Box: sube cuando hay margen (${entero(bbx.subidas)}) y baja para recuperarla (${entero(bbx.bajadas)}), sin pasar nunca del precio mínimo rentable`,
      cantidad: bbx.cambiosPrecio,
      ejemplos: bbx.ejemplos.slice(0, 3).map((e) => `${e.producto.length > 40 ? `${e.producto.slice(0, 38).trim()}…` : e.producto}: de ${euros(e.antes, 2)} a ${euros(e.despues, 2)}`),
      desglose: [`${entero(bbx.subidas)} ${bbx.subidas === 1 ? 'subida' : 'subidas'} donde había margen`, `${entero(bbx.bajadas)} ${bbx.bajadas === 1 ? 'bajada' : 'bajadas'} para recuperar la Buy Box`].filter((t) => !t.startsWith('0 ')),
      impacto: null,
      resultado: bbx.ganadas > 0 ? `La Buy Box se recuperó ${entero(bbx.ganadas)} ${bbx.ganadas === 1 ? 'vez' : 'veces'} en el periodo.` : null,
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
    acciones: quiere('acciones') && acciones.length ? desgloseDe(acciones, 10, (i) => bloqueDe(i) === 'montaje', nuevas.size) : null,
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
      porTipo,
      queVenden: todasB.filter((b) => b.pedidos > 0).sort((a, b) => b.ventas - a.ventas).slice(0, 8),
      sinVenta: sinVentaB.sort((a, b) => b.gasto - a.gasto).slice(0, 8).map((b) => (excluidas.has(b.termino.toLowerCase()) ? { ...b, excluida: true } : b)),
      gastoSinVenta: sinVentaB.reduce((a, b) => a + b.gasto, 0),
      gastoBusquedas: todasB.reduce((a, b) => a + b.gasto, 0),
      busquedasSinVenta: sinVentaB.length,
      busquedasConVenta: todasB.filter((b) => b.pedidos > 0).length,
      busquedasPeriodo,
      gastoCampanasNuevas: nuevas.size ? Math.round(filasAds.filter((r) => r.fecha >= desde && nuevas.has(String(r.campaign_id ?? ''))).reduce((a, r) => a + n(r.gasto), 0) * 100) / 100 : null,
      ...desgloseCampanas,
    },
    trabajo: { total: hecho.reduce((a, h) => a + h.cantidad, 0), hecho: quiere('trabajo') ? hecho : [], fichas: quiere('trabajo') ? fichas : [], resultadosFichas: resultadosFichas.slice(0, 6) },
    seo,
    mercado,
    competencia,
    fichas: saludFichas,
    alertas,
    fuentes: [
      { dato: 'Ventas, unidades, pedidos, devoluciones y publicidad sobre la venta total', fuente: 'Nuestro panel de ventas (informes de pedidos y finanzas de Amazon)' },
      { dato: 'Sesiones y conversión', fuente: 'Informe de ventas y tráfico de Amazon' },
      { dato: 'Inversión, clics, ventas por publicidad y búsquedas', fuente: 'Amazon Ads (ventas atribuidas a un clic en los 7 días siguientes)' },
      { dato: 'Cuota de mercado y precio del sector', fuente: 'Amazon Brand Analytics · Rendimiento de consultas de búsqueda' },
      { dato: 'Competencia', fuente: 'Fotos diarias de los productos que se siguen (precio, ranking y ficha)' },
      { dato: 'Optimizaciones y su resultado', fuente: 'Nuestro registro de trabajo, medido antes y después de cada acción' },
      ...(reventa?.buybox ? [{ dato: 'Buy Box y precios', fuente: 'Nuestro motor de precios (lectura de las ofertas de Amazon)' }] : []),
      ...(reventa?.stock ? [{ dato: 'Stock y reposición', fuente: 'Nuestro plan de reposición, con el inventario FBA de Amazon' }] : []),
      ...(resenas ? [{ dato: 'Reseñas', fuente: 'Nota y número de reseñas de cada producto, una lectura al día (Keepa)' }] : []),
      ...(seo ? [{ dato: 'Fichas trabajadas', fuente: 'Cambios de ficha que hemos aplicado en Amazon, con su porqué y su resultado medido con Brand Analytics' }] : []),
    ],
  }
  return { ...base, lectura: construirLectura(base) }
}

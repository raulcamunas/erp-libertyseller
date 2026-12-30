import { productoDeCampana, tipoDeCampana } from './acciones'
import type { CampanaInforme, ClaseDeBusqueda, InformeCliente, PresupuestoInforme, TipoDeCampana, UbicacionInforme } from './tipos'

/**
 * EL DESGLOSE DE LAS CAMPAÑAS DEL INFORME (Raúl, 11 dic 2026: «más info de campañas de marketing de la cuenta y más desglose, no solo de qué se ha excluido…
 * cómo van las campañas, presupuestos y todo eso», con el informe de septiembre de Creative Toys de ejemplo). Cálculos puros: lo lee lib/informes-cliente/
 * campanas-servidor.ts y lo pinta la sección de publicidad. Sin base de datos: se puede probar suelto (campanas.prueba.ts).
 */

export const ASIN_RE = /\b(B0[A-Z0-9]{8})\b/i
const ASIN_SOLO = /^b0[a-z0-9]{8}$/i

/** Una fila diaria de una campaña (Products, Brands o Display) */
export interface FilaCampana {
  fecha: string
  campaignId: string
  perfilId: string
  nombre: string
  red: 'sp' | 'sb' | 'sd'
  gasto: number
  ventas: number
  pedidos: number
  clics: number
  impresiones: number
}

/** La lectura del presupuesto de una campaña un día (ads_presupuesto_dia o ads_sbsd_diario) */
export interface LecturaPresupuesto {
  campaignId: string
  perfilId: string
  fecha: string
  presupuesto: number | null
  estado: string | null
  /** Se quedó sin presupuesto antes de acabar el día; null si esa lectura no lo dice (Brands y Display) */
  agotada: boolean | null
}

const TIPO_RED: Record<'sb' | 'sd', { nombre: string; explicacion: string }> = {
  sb: { nombre: 'Anuncios de marca', explicacion: 'El logo y varios productos de la marca, arriba de los resultados de búsqueda' },
  sd: { nombre: 'Display', explicacion: 'Anuncios que vuelven a enseñar el producto a quien ya lo ha visto, dentro y fuera de Amazon' },
}
export const tipoDeFila = (nombre: string, red: 'sp' | 'sb' | 'sd') => (red === 'sp' ? tipoDeCampana(nombre) : TIPO_RED[red])

export function estadoDeCampana(e: string | null | undefined): CampanaInforme['estado'] {
  const x = (e ?? '').toUpperCase()
  if (x === 'ENABLED' || x === 'ACTIVE' || x === 'DELIVERING') return 'activa'
  if (x === 'PAUSED') return 'pausada'
  if (x === 'ARCHIVED') return 'archivada'
  return null
}

const masDias = (dia: string, d: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10)
const diasEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000) + 1

/**
 * Las campañas del periodo, una fila por campaña, con lo del periodo anterior al lado y su presupuesto.
 *   · Entran las que han tenido impresiones o gasto en el periodo (las de antes que ya no gastan, no: no son de este periodo).
 *   · El presupuesto y el estado son los de la última lectura hasta el final del periodo; si no hay ninguna, la primera de después (hasta 10 días).
 *   · Los días sin presupuesto solo se cuentan si hay lectura de esa cuenta en la mitad de los días del periodo como poco (si no, null: no se sabe).
 */
export function campanasDelPeriodo(o: {
  filas: readonly FilaCampana[]
  lecturas: readonly LecturaPresupuesto[]
  desde: string
  hasta: string
  /** El nombre del producto por ASIN (el que vende la cuenta) */
  nombreDeAsin: ReadonlyMap<string, string>
  /** El país de cada cuenta de anuncios, si el cliente anuncia en más de uno */
  paisDePerfil: ReadonlyMap<string, string | null>
  /** Las campañas creadas en el periodo */
  nuevas: ReadonlySet<string>
  /** El ASIN de cada campaña que no lo lleva en el nombre (las que monta el ERP: ads_estructuras → ads_productos). Opcional */
  asinDeCampana?: ReadonlyMap<string, string>
}): CampanaInforme[] {
  const { desde, hasta } = o
  const porCampana = new Map<string, CampanaInforme & { perfilId: string }>()
  for (const f of o.filas) {
    let c = porCampana.get(f.campaignId)
    if (!c) {
      const asin = ASIN_RE.exec(f.nombre)?.[1]?.toUpperCase() ?? o.asinDeCampana?.get(f.campaignId)?.toUpperCase() ?? null
      const deFicha = asin ? o.nombreDeAsin.get(asin) : undefined
      c = {
        id: f.campaignId,
        perfilId: f.perfilId,
        producto: deFicha ?? productoDeCampana(f.nombre),
        asin,
        tipo: tipoDeFila(f.nombre, f.red).nombre,
        red: f.red,
        pais: o.paisDePerfil.get(f.perfilId) ?? null,
        gasto: 0,
        ventas: 0,
        pedidos: 0,
        clics: 0,
        impresiones: 0,
        gastoAntes: 0,
        ventasAntes: 0,
        pedidosAntes: 0,
        presupuesto: null,
        estado: null,
        diasAgotada: null,
        nueva: o.nuevas.has(f.campaignId),
      }
      porCampana.set(f.campaignId, c)
    }
    if (f.fecha >= desde && f.fecha <= hasta) {
      c.gasto += f.gasto
      c.ventas += f.ventas
      c.pedidos += f.pedidos
      c.clics += f.clics
      c.impresiones += f.impresiones
    } else if (f.fecha < desde) {
      c.gastoAntes += f.gasto
      c.ventasAntes += f.ventas
      c.pedidosAntes += f.pedidos
    }
  }

  // Cobertura de las lecturas de presupuesto por cuenta: días distintos del periodo con una lectura que diga si se agotó
  const diasLeidos = new Map<string, Set<string>>()
  for (const l of o.lecturas) if (l.agotada !== null && l.fecha >= desde && l.fecha <= hasta) diasLeidos.set(l.perfilId, (diasLeidos.get(l.perfilId) ?? new Set()).add(l.fecha))
  const dias = diasEntre(desde, hasta)
  const lecturasDe = new Map<string, LecturaPresupuesto[]>()
  for (const l of o.lecturas) lecturasDe.set(l.campaignId, [...(lecturasDe.get(l.campaignId) ?? []), l])

  const r2 = (x: number) => Math.round(x * 100) / 100
  const salida: CampanaInforme[] = []
  for (const c of porCampana.values()) {
    if (!(c.impresiones > 0 || c.gasto > 0)) continue
    const ls = (lecturasDe.get(c.id) ?? []).sort((a, b) => a.fecha.localeCompare(b.fecha))
    const ultima = [...ls].reverse().find((l) => l.fecha <= hasta && (l.presupuesto != null || l.estado)) ?? ls.find((l) => l.fecha > hasta && l.fecha <= masDias(hasta, 10) && (l.presupuesto != null || l.estado))
    c.presupuesto = ultima?.presupuesto ?? null
    c.estado = estadoDeCampana(ultima?.estado)
    if ((diasLeidos.get(c.perfilId)?.size ?? 0) >= dias / 2 && ls.some((l) => l.agotada !== null)) c.diasAgotada = new Set(ls.filter((l) => l.agotada && l.fecha >= desde && l.fecha <= hasta).map((l) => l.fecha)).size
    const { perfilId: _p, ...limpia } = c
    void _p
    salida.push({ ...limpia, gasto: r2(c.gasto), ventas: r2(c.ventas), gastoAntes: r2(c.gastoAntes), ventasAntes: r2(c.ventasAntes) })
  }
  return salida.sort((a, b) => b.gasto - a.gasto || b.ventas - a.ventas)
}

/** Por tipo de campaña, en un rango de fechas (el periodo o el anterior). Cuenta las campañas que han gastado */
export function porTipoDeCampana(filas: readonly FilaCampana[], desde: string, hasta: string): TipoDeCampana[] {
  const m = new Map<string, TipoDeCampana & { ids: Set<string> }>()
  for (const f of filas) {
    if (f.fecha < desde || f.fecha > hasta) continue
    const t = tipoDeFila(f.nombre, f.red)
    const x = m.get(t.nombre) ?? { nombre: t.nombre, explicacion: t.explicacion, gasto: 0, ventas: 0, pedidos: 0, clics: 0, impresiones: 0, campanas: 0, ids: new Set<string>() }
    x.gasto += f.gasto
    x.ventas += f.ventas
    x.pedidos += f.pedidos
    x.clics += f.clics
    x.impresiones = (x.impresiones ?? 0) + f.impresiones
    if (f.gasto > 0) x.ids.add(f.campaignId)
    m.set(t.nombre, x)
  }
  return [...m.values()]
    .filter((t) => t.gasto > 0)
    .map(({ ids, ...t }) => ({ ...t, campanas: ids.size, gasto: Math.round(t.gasto * 100) / 100, ventas: Math.round(t.ventas * 100) / 100 }))
    .sort((a, b) => b.gasto - a.gasto)
}

/** El presupuesto de la cuenta: la suma de los diarios de las campañas activas, lo invertido de media al día y las que se quedaron sin presupuesto */
export function presupuestoDeLaCuenta(campanas: readonly CampanaInforme[], gasto: number, dias: number): PresupuestoInforme | null {
  const activas = campanas.filter((c) => c.estado === 'activa' && c.presupuesto != null && c.presupuesto > 0)
  if (!activas.length) return null
  const conLectura = campanas.filter((c) => c.diasAgotada != null)
  return {
    diario: Math.round(activas.reduce((a, c) => a + (c.presupuesto ?? 0), 0) * 100) / 100,
    campanas: activas.length,
    gastoDia: dias > 0 ? Math.round((gasto / dias) * 100) / 100 : 0,
    agotadas: conLectura.length ? conLectura.filter((c) => (c.diasAgotada ?? 0) > 0).length : null,
    diasAgotada: conLectura.length ? conLectura.reduce((a, c) => a + (c.diasAgotada ?? 0), 0) : null,
  }
}

/** Las campañas sin producto identificado van juntas en una fila con este nombre */
export const OTRAS_CAMPANAS = 'Otras campañas'

/**
 * La publicidad por producto, de las campañas: cuántas tiene cada uno, lo invertido, lo vendido y su presupuesto diario (de las activas). Solo con dos productos o más.
 * Solo cuentan como producto las campañas con su ASIN (en el nombre o montadas por el ERP); el resto va junto en «Otras campañas». Si menos de la mitad del gasto
 * tiene producto, la tabla no sale: con los nombres de campaña de antes («CBB DE», «ES - SBB-VERDE - auto cerc - h10») salían 35 «productos» que eran
 * campañas sueltas, con nombres internos (Abril, diciembre; 30 dic 2026).
 */
export function porProductoDeCampanas(campanas: readonly CampanaInforme[]): NonNullable<InformeCliente['publicidad']['porProducto']> {
  const gastoTotal = campanas.reduce((t, c) => t + c.gasto, 0)
  const gastoConProducto = campanas.filter((c) => c.asin).reduce((t, c) => t + c.gasto, 0)
  if (!(gastoTotal > 0) || gastoConProducto < gastoTotal * 0.5) return []
  const m = new Map<string, { producto: string; asin: string | null; campanas: number; gasto: number; ventas: number; pedidos: number; presupuesto: number }>()
  for (const c of campanas) {
    const k = c.asin ?? ''
    const x = m.get(k) ?? { producto: c.asin ? c.producto : OTRAS_CAMPANAS, asin: c.asin, campanas: 0, gasto: 0, ventas: 0, pedidos: 0, presupuesto: 0 }
    x.campanas++
    x.gasto += c.gasto
    x.ventas += c.ventas
    x.pedidos += c.pedidos
    if (c.estado === 'activa' && c.presupuesto) x.presupuesto += c.presupuesto
    m.set(k, x)
  }
  // «Otras campañas», al final
  const filas = [...m.values()].filter((x) => x.gasto > 0).sort((a, b) => (a.asin ? 0 : 1) - (b.asin ? 0 : 1) || b.gasto - a.gasto)
  return filas.filter((x) => x.asin).length >= 2 ? filas.map((x) => ({ ...x, gasto: Math.round(x.gasto * 100) / 100, ventas: Math.round(x.ventas * 100) / 100, presupuesto: Math.round(x.presupuesto * 100) / 100 })) : []
}

/* ------------------------------------------------------------------ */
/* Emplazamientos                                                      */
/* ------------------------------------------------------------------ */

const NOMBRE_UBICACION: Record<UbicacionInforme['clave'], string> = {
  arriba: 'Parte alta de la búsqueda',
  resto: 'Resto de la búsqueda',
  producto: 'Páginas de producto',
  otros: 'Resto de Amazon',
}
export function claveDeUbicacion(u: string): UbicacionInforme['clave'] {
  const x = u.toUpperCase()
  if (x.includes('TOP')) return 'arriba'
  if (x.includes('REST_OF_SEARCH') || x.includes('REST OF SEARCH')) return 'resto'
  if (x.includes('PRODUCT')) return 'producto'
  return 'otros'
}

/**
 * Los informes de emplazamiento de cada cuenta (14 días) que caen en el periodo, sumados. Solo los que se solapan con el periodo al menos 7 días
 * (o entero, si el periodo es más corto): uno de otras fechas contaría otra historia. null si no hay ninguno.
 */
export function ubicacionesDelPeriodo(
  informes: ReadonlyArray<{ desde: string | null; hasta: string | null; filas: ReadonlyArray<{ ubicacion?: string; gasto?: number; ventas?: number; pedidos?: number; clics?: number }> }>,
  desde: string,
  hasta: string,
): { desde: string; hasta: string; filas: UbicacionInforme[] } | null {
  const minimo = Math.min(7, diasEntre(desde, hasta))
  const usados = informes.filter((i) => {
    if (!i.desde || !i.hasta || !i.filas?.length) return false
    const a = i.desde > desde ? i.desde : desde
    const b = i.hasta < hasta ? i.hasta : hasta
    return a <= b && diasEntre(a, b) >= minimo
  })
  if (!usados.length) return null
  const m = new Map<UbicacionInforme['clave'], UbicacionInforme>()
  for (const i of usados)
    for (const f of i.filas) {
      const k = claveDeUbicacion(String(f.ubicacion ?? ''))
      const x = m.get(k) ?? { clave: k, nombre: NOMBRE_UBICACION[k], gasto: 0, ventas: 0, pedidos: 0, clics: 0 }
      x.gasto += Number(f.gasto) || 0
      x.ventas += Number(f.ventas) || 0
      x.pedidos += Number(f.pedidos) || 0
      x.clics += Number(f.clics) || 0
      m.set(k, x)
    }
  const filas = (['arriba', 'resto', 'producto', 'otros'] as const)
    .map((k) => m.get(k))
    .filter((x): x is UbicacionInforme => Boolean(x && x.gasto > 0))
    .map((x) => ({ ...x, gasto: Math.round(x.gasto * 100) / 100, ventas: Math.round(x.ventas * 100) / 100 }))
  if (filas.length < 2) return null
  return { desde: usados.map((i) => i.desde!).sort()[0], hasta: usados.map((i) => i.hasta!).sort().at(-1)!, filas }
}

/* ------------------------------------------------------------------ */
/* Búsquedas: genérico, marca o producto                               */
/* ------------------------------------------------------------------ */

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const VACIAS = new Set(['y', 'e', 'o', 'u', 'de', 'del', 'la', 'el', 'los', 'las', 'en', 'para', 'con', 'por', 'a', 'al', 'the', 'of', 'and', 'for', 'un', 'una'])
/** Las palabras con significado de un texto: minúsculas, sin tildes, sin signos y sin las vacías («de», «la», «para»…) */
const palabras = (t: string) =>
  sinTildes(t)
    .replace(/[^a-z0-9ñ ]+/g, ' ')
    .split(' ')
    .filter((x) => x.length >= 2 && !VACIAS.has(x))

/** Las marcas, listas para buscarlas: cada una como sus palabras con significado («Dios, Hitler y Gandhi» → dios hitler gandhi). Fuera las de menos de 3 letras */
export function marcasParaBuscar(marcas: readonly string[]): string[][] {
  const s = new Map<string, string[]>()
  for (const m of marcas) {
    const ps = palabras(m)
    if (ps.join('').length < 3) continue
    s.set(ps.join(' '), ps)
  }
  return [...s.values()]
}

/**
 * Las marcas y los nombres de producto de la cuenta, para separar las búsquedas «de marca» (quien ya busca la marca o el producto por su nombre) de las genéricas.
 *   · El nombre del cliente y las marcas del catálogo de Amazon de lo que se anuncia.
 *   · Lo que va antes del « - » o « | » del título de cada ficha, si son 1–3 palabras («Bad People - Juego de mesa…» → Bad People).
 *   · El nombre del producto de cada campaña («B0… | SKU | Dios Hitler y Gandhi | AUTO») si ninguna de sus palabras sale en el 4 % de las búsquedas de la cuenta
 *     o más: «Dios Hitler y Gandhi» sí; «Lámpara Techo LED», no (lámpara y techo son lo que busca todo el mundo).
 */
export function marcasDeLaCuenta(o: { cliente: string; catalogo: readonly string[]; titulos: readonly string[]; nombresCampana: readonly string[]; busquedas: readonly string[] }): string[][] {
  const frecuencia = new Map<string, number>()
  for (const b of o.busquedas) for (const p of new Set(palabras(b))) frecuencia.set(p, (frecuencia.get(p) ?? 0) + 1)
  const minimo = Math.max(3, o.busquedas.length * 0.04)
  const comunes = new Set([...frecuencia].filter(([, k]) => k >= minimo).map(([p]) => p))
  const prefijos = o.titulos
    .map((t) => {
      const i = t.search(/\s[-–|]\s/)
      return i >= 3 ? t.slice(0, i) : ''
    })
    .filter((x) => x && x.trim().split(/\s+/).length <= 3)
  const deCampana = o.nombresCampana.filter((n) => {
    const ps = palabras(n)
    return ps.length >= 1 && ps.length <= 4 && !ps.some((p) => p.length >= 4 && comunes.has(p))
  })
  return marcasParaBuscar([o.cliente, ...o.catalogo, ...prefijos, ...deCampana])
}

export function claseDeBusqueda(termino: string, marcas: readonly string[][]): ClaseDeBusqueda['clase'] {
  const t = sinTildes(termino).trim()
  if (ASIN_SOLO.test(t)) return 'producto'
  const ps = new Set(palabras(t))
  const junto = [...ps].join('')
  // De marca si están todas las palabras de una marca (en cualquier orden) o la marca escrita junta («creativetoys»)
  if (marcas.some((m) => m.every((p) => ps.has(p)) || (m.length > 1 && m.join('').length >= 6 && junto.includes(m.join(''))))) return 'marca'
  return 'generica'
}

export function busquedasPorClase(busquedas: ReadonlyArray<{ termino: string; gasto: number; ventas: number; pedidos: number }>, marcas: readonly string[][]): ClaseDeBusqueda[] {
  const m = new Map<ClaseDeBusqueda['clase'], ClaseDeBusqueda>()
  for (const b of busquedas) {
    if (!(b.gasto > 0 || b.ventas > 0)) continue
    const k = claseDeBusqueda(b.termino, marcas)
    const x = m.get(k) ?? { clase: k, busquedas: 0, gasto: 0, ventas: 0, pedidos: 0 }
    x.busquedas++
    x.gasto += b.gasto
    x.ventas += b.ventas
    x.pedidos += b.pedidos
    m.set(k, x)
  }
  const filas = (['generica', 'marca', 'producto'] as const).map((k) => m.get(k)).filter((x): x is ClaseDeBusqueda => Boolean(x))
  return filas.length >= 2 ? filas.map((x) => ({ ...x, gasto: Math.round(x.gasto * 100) / 100, ventas: Math.round(x.ventas * 100) / 100 })) : []
}

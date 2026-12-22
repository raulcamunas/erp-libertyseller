/**
 * ALMACENES: EL STOCK DE UN CLIENTE EN CADA PAÍS Y CADA ALMACÉN DE AMAZON EN EUROPA, Y LO QUE SE MUEVE ENTRE ELLOS (22 dic 2026).
 * =================================================================================================================================
 * PURO: sin red ni base. Recibe los dos informes de Amazon ya descargados y los movimientos del libro mayor que el ERP ya guarda, y arma
 * la foto que pinta la pestaña «Almacenes» de Remesas FBA. Se prueba en foto.prueba.ts.
 *
 *   GET_AFN_INVENTORY_DATA_BY_COUNTRY   el stock vendible de AHORA en cada país (quantity-for-local-fulfillment)
 *   GET_LEDGER_SUMMARY_VIEW_DATA (FC)   el cierre de un día por ALMACÉN: saldo vendible y «In Transit Between Warehouses»
 *   fba_movimientos (WhseTransfers)     cada mitad de cada traslado, almacén a almacén (el cron de remesas lo lee a diario)
 *   fba_movimientos (Shipments)         las ventas de cada país, para los días de stock
 *
 * ============ POR QUÉ LOS TRASLADOS ENTRE PAÍSES SON APROXIMADOS ============
 * Amazon no da «de TRN3 a PSR2, 24 uds»: da dos filas sueltas, «TRN3 −24» y «PSR2 +24», a veces en días distintos. Así que, por producto,
 * se suma lo que sale y entra de cada país en el periodo; los que pierden son origen, los que ganan son destino, y lo movido
 * (el menor de lo que sale y lo que entra) se reparte en proporción. Lo que va de un almacén a otro del mismo país no cruza ninguna
 * frontera: se cuenta aparte, en `dentro`.
 *
 * ============ LOS MOVIMIENTOS, DE UN SOLO MERCADO ============
 * Con Pan-EU, el libro mayor de CADA mercado trae los almacenes de toda Europa: el de España y el de Italia son la misma historia dos veces.
 * Quien llama tiene que pasar los de un solo mercado (el de `lecturaDeCliente`), o todo sale el doble.
 */

import type { ZonaAlmacenes } from './mapas'

export interface StockDePais {
  pais: string
  unidades: number
  porSku: Record<string, number>
}

export interface AlmacenFba {
  centro: string
  /** null = no se sabe de qué país es (no aparece en los movimientos guardados) */
  pais: string | null
  unidades: number
  porSku: Record<string, number>
  /** «In Transit Between Warehouses» de ese almacén al cierre del día */
  enTraslado: number
  enTrasladoPorSku: Record<string, number>
}

export interface FlujoEntrePaises {
  de: string
  a: string
  unidades: number
  porSku: Record<string, number>
}

/** Un traslado entre dos almacenes del MISMO país (aproximado igual que los de país a país) */
export interface FlujoEntreAlmacenes {
  pais: string
  de: string
  a: string
  unidades: number
  porSku: Record<string, number>
}

export interface TrasladosDelPeriodo {
  dias: number
  flujos: FlujoEntrePaises[]
  /** Unidades movidas entre almacenes del mismo país */
  dentro: Record<string, number>
  /** Esos mismos movimientos, de almacén a almacén */
  internos: FlujoEntreAlmacenes[]
}

/** Un envío del cliente a Amazon que todavía no se ha recibido entero (de la API de envíos de Amazon) */
export interface EnvioDeCamino {
  envio: string
  nombre: string | null
  /** La remesa del ERP de la que sale, si la hay */
  remesa: string | null
  estado: string
  centro: string | null
  pais: string | null
  lineas: Array<{ sku: string; enviadas: number; recibidas: number }>
  /** Enviadas − recibidas (lo que falta por entrar) */
  pendientes: number
  /** Dudoso (la regla de lib/fba/llegadas.ts): salió hace más de 30 días y no ha entrado nada, o lleva más de 60 recibiéndose */
  parado: boolean
  /** YYYY-MM-DD: el día que salió (el de la remesa del ERP), si se sabe */
  salio: string | null
}

export interface ProductoDeAlmacen {
  sku: string
  asin: string | null
  nombre: string | null
  /** «Cojín Bañera Bebé · Verde» (del título en español, sin la marca) */
  corto: string | null
}

export interface FotoAlmacenes {
  /** Qué mapa: Europa (las regiones son países), EE. UU. o México (estados, «US-TX», «MX-JAL») */
  zona: ZonaAlmacenes
  /** ISO: cuándo se pidió a Amazon */
  leidoEn: string
  /** De dónde sale el stock por país: el informe de ahora o, si Amazon no lo da a tiempo, la suma del cierre por almacén */
  paisesDe: 'ahora' | 'cierre'
  /** YYYY-MM-DD: el día del cierre por almacén (null si Amazon no lo ha dado) */
  diaAlmacenes: string | null
  paises: StockDePais[]
  almacenes: AlmacenFba[]
  enTraslado: { unidades: number; porPais: Record<string, number>; porSku: Record<string, number> }
  traslados: { semana: TrasladosDelPeriodo; mes: TrasladosDelPeriodo }
  /** Envíos del cliente que van de camino a algún almacén */
  llegando: EnvioDeCamino[]
  /** Unidades vendidas en los últimos 30 días: país → SKU → uds */
  ventas30: Record<string, Record<string, number>>
  productos: ProductoDeAlmacen[]
}

export interface MovimientoDeAlmacen {
  fecha: string
  sku: string
  tipo: string
  cantidad: number
  centro: string | null
  pais: string | null
  disposicion: string | null
}

/* ------------------------------------------------------------------ */
/* Leer los informes                                                   */
/* ------------------------------------------------------------------ */

/** Las filas de un informe separado por tabuladores, con o sin comillas, como objetos por nombre de columna */
export function filasDeInforme(texto: string): Array<Record<string, string>> {
  const lineas = (texto ?? '').replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0)
  if (lineas.length < 2) return []
  const limpiar = (c: string) => c.trim().replace(/^"(.*)"$/, '$1').replace(/""/g, '"')
  const cabecera = lineas[0].split('\t').map(limpiar)
  return lineas.slice(1).map((l) => {
    const celdas = l.split('\t').map(limpiar)
    const o: Record<string, string> = {}
    cabecera.forEach((c, i) => (o[c] = celdas[i] ?? ''))
    return o
  })
}

const numero = (v: string | undefined): number => {
  const n = Number(String(v ?? '').replace(',', '.'))
  return Number.isFinite(n) ? Math.round(n) : 0
}

const sumar = (o: Record<string, number>, k: string, n: number) => {
  if (n) o[k] = (o[k] ?? 0) + n
}

/** Un país («ES») o un estado de EE. UU. o México («US-TX», «MX-JAL»; «US» solo, sin ubicar) */
const PAIS = /^[A-Z]{2}(-[A-Z]{2,3})?$/

/** GET_AFN_INVENTORY_DATA_BY_COUNTRY → el stock vendible de ahora en cada país, de más a menos */
export function stockPorPais(texto: string): { paises: StockDePais[]; productos: ProductoDeAlmacen[] } {
  const porPais = new Map<string, StockDePais>()
  const productos = new Map<string, ProductoDeAlmacen>()
  for (const f of filasDeInforme(texto)) {
    const sku = f['seller-sku']?.trim()
    const pais = (f['country'] ?? '').trim().toUpperCase()
    if (!sku || !PAIS.test(pais)) continue
    const n = numero(f['quantity-for-local-fulfillment'])
    if (!productos.has(sku)) productos.set(sku, { sku, asin: f['asin']?.trim() || null, nombre: null, corto: null })
    if (n <= 0) continue
    const p = porPais.get(pais) ?? { pais, unidades: 0, porSku: {} }
    p.unidades += n
    sumar(p.porSku, sku, n)
    porPais.set(pais, p)
  }
  return { paises: Array.from(porPais.values()).sort((a, b) => b.unidades - a.unidades || a.pais.localeCompare(b.pais)), productos: Array.from(productos.values()) }
}

/**
 * GET_LEDGER_SUMMARY_VIEW_DATA agregado por almacén → el saldo vendible de cada almacén al cierre del día y lo que está en traslado.
 * `paisDe` dice de qué país es cada almacén (sale de los movimientos guardados).
 */
export function almacenesDelLibro(texto: string, paisDe: ReadonlyMap<string, string>): { almacenes: AlmacenFba[]; dia: string | null; productos: ProductoDeAlmacen[] } {
  const porCentro = new Map<string, AlmacenFba>()
  const productos = new Map<string, ProductoDeAlmacen>()
  let dia: string | null = null
  for (const f of filasDeInforme(texto)) {
    const centro = (f['Location'] ?? '').trim().toUpperCase()
    const sku = (f['MSKU'] ?? '').trim()
    if (!centro || !sku) continue
    if (!productos.has(sku)) productos.set(sku, { sku, asin: f['ASIN']?.trim() || null, nombre: f['Title']?.trim() || null, corto: null })
    if ((f['Disposition'] ?? '').trim().toUpperCase() !== 'SELLABLE') continue
    dia = dia ?? diaDelLibro(f['Date'])
    const a = porCentro.get(centro) ?? { centro, pais: paisDe.get(centro) ?? null, unidades: 0, porSku: {}, enTraslado: 0, enTrasladoPorSku: {} }
    const saldo = numero(f['Ending Warehouse Balance'])
    if (saldo > 0) {
      a.unidades += saldo
      sumar(a.porSku, sku, saldo)
    }
    const enTraslado = Math.max(0, numero(f['In Transit Between Warehouses']))
    a.enTraslado += enTraslado
    sumar(a.enTrasladoPorSku, sku, enTraslado)
    porCentro.set(centro, a)
  }
  const almacenes = Array.from(porCentro.values())
    .filter((a) => a.unidades > 0 || a.enTraslado > 0)
    .sort((a, b) => b.unidades - a.unidades || a.centro.localeCompare(b.centro))
  return { almacenes, dia, productos: Array.from(productos.values()) }
}

/** «12/20/2026» o «2026-12-20» → «2026-12-20» */
export function diaDelLibro(texto: string | undefined): string | null {
  const t = (texto ?? '').trim()
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t)
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  return null
}

/* ------------------------------------------------------------------ */
/* Los movimientos                                                     */
/* ------------------------------------------------------------------ */

/** De qué país es cada almacén, según los movimientos */
export function paisDeCadaAlmacen(movimientos: readonly Pick<MovimientoDeAlmacen, 'centro' | 'pais'>[]): Map<string, string> {
  const m = new Map<string, string>()
  for (const x of movimientos) {
    const c = x.centro?.trim().toUpperCase()
    const p = x.pais?.trim().toUpperCase()
    if (c && p && PAIS.test(p) && !m.has(c)) m.set(c, p)
  }
  return m
}

/** Lo que se ha movido entre países desde `desde` (incluido), según el reparto proporcional de la cabecera */
export function trasladosEntrePaises(movimientos: readonly MovimientoDeAlmacen[], desde: string, dias: number): TrasladosDelPeriodo {
  // SKU → país → { entra, sale }, y SKU → país → almacén → neto (para los traslados de almacén a almacén)
  const porSku = new Map<string, Map<string, { entra: number; sale: number }>>()
  const porAlmacen = new Map<string, Map<string, Map<string, number>>>()
  for (const x of movimientos) {
    if (x.tipo !== 'WhseTransfers' || x.fecha < desde) continue
    if ((x.disposicion ?? 'SELLABLE').toUpperCase() !== 'SELLABLE') continue
    const pais = x.pais?.trim().toUpperCase()
    if (!pais || !PAIS.test(pais) || !x.cantidad) continue
    const paises = porSku.get(x.sku) ?? new Map()
    const e = paises.get(pais) ?? { entra: 0, sale: 0 }
    if (x.cantidad > 0) e.entra += x.cantidad
    else e.sale += -x.cantidad
    paises.set(pais, e)
    porSku.set(x.sku, paises)
    const centro = x.centro?.trim().toUpperCase()
    if (centro) {
      const pa = porAlmacen.get(x.sku) ?? new Map<string, Map<string, number>>()
      const ca = pa.get(pais) ?? new Map<string, number>()
      ca.set(centro, (ca.get(centro) ?? 0) + x.cantidad)
      pa.set(pais, ca)
      porAlmacen.set(x.sku, pa)
    }
  }

  const flujos = new Map<string, FlujoEntrePaises>()
  const dentro: Record<string, number> = {}
  for (const [sku, paises] of Array.from(porSku.entries())) {
    const salen: Array<[string, number]> = []
    const entran: Array<[string, number]> = []
    for (const [pais, e] of Array.from(paises.entries())) {
      sumar(dentro, pais, Math.min(e.entra, e.sale))
      const neto = e.entra - e.sale
      if (neto < 0) salen.push([pais, -neto])
      else if (neto > 0) entran.push([pais, neto])
    }
    const totalSale = salen.reduce((s, [, n]) => s + n, 0)
    const totalEntra = entran.reduce((s, [, n]) => s + n, 0)
    const movido = Math.min(totalSale, totalEntra)
    if (movido <= 0) continue
    for (const [de, s] of salen) {
      for (const [a, e] of entran) {
        const n = Math.round((movido * s * e) / (totalSale * totalEntra))
        if (n <= 0) continue
        const clave = `${de}>${a}`
        const f = flujos.get(clave) ?? { de, a, unidades: 0, porSku: {} }
        f.unidades += n
        sumar(f.porSku, sku, n)
        flujos.set(clave, f)
      }
    }
  }
  // Dentro de cada país: lo que sale de unos almacenes y entra en otros, repartido igual (lo que cruza la frontera ya está arriba)
  const internos = new Map<string, FlujoEntreAlmacenes>()
  for (const [sku, paises] of Array.from(porAlmacen.entries())) {
    for (const [pais, centros] of Array.from(paises.entries())) {
      const salen = Array.from(centros.entries()).filter(([, n]) => n < 0).map(([c, n]) => [c, -n] as [string, number])
      const entran = Array.from(centros.entries()).filter(([, n]) => n > 0)
      const totalSale = salen.reduce((s, [, n]) => s + n, 0)
      const totalEntra = entran.reduce((s, [, n]) => s + n, 0)
      const movido = Math.min(totalSale, totalEntra)
      if (movido <= 0) continue
      for (const [de, sv] of salen) {
        for (const [a, ev] of entran) {
          const n = Math.round((movido * sv * ev) / (totalSale * totalEntra))
          if (n <= 0) continue
          const clave = `${de}>${a}`
          const f = internos.get(clave) ?? { pais, de, a, unidades: 0, porSku: {} }
          f.unidades += n
          sumar(f.porSku, sku, n)
          internos.set(clave, f)
        }
      }
    }
  }

  return {
    dias,
    flujos: Array.from(flujos.values()).sort((x, y) => y.unidades - x.unidades || `${x.de}${x.a}`.localeCompare(`${y.de}${y.a}`)),
    dentro,
    internos: Array.from(internos.values()).sort((x, y) => y.unidades - x.unidades || `${x.de}${x.a}`.localeCompare(`${y.de}${y.a}`)),
  }
}

/** Unidades vendidas por país y SKU desde `desde` (Shipments va en negativo en el libro) */
export function ventasPorPais(movimientos: readonly MovimientoDeAlmacen[], desde: string): Record<string, Record<string, number>> {
  const r: Record<string, Record<string, number>> = {}
  for (const x of movimientos) {
    if (x.tipo !== 'Shipments' || x.fecha < desde) continue
    const pais = x.pais?.trim().toUpperCase()
    if (!pais || !PAIS.test(pais)) continue
    r[pais] = r[pais] ?? {}
    sumar(r[pais], x.sku, -x.cantidad)
  }
  return r
}

/** Días de stock: unidades / (vendidas en 30 días / 30). null = no se ha vendido nada (no se puede decir) */
export function diasDeStock(unidades: number, vendidas30: number | undefined): number | null {
  if (!vendidas30 || vendidas30 <= 0) return null
  return Math.round((unidades * 30) / vendidas30)
}

/* ------------------------------------------------------------------ */
/* La foto entera                                                      */
/* ------------------------------------------------------------------ */

/** El stock por país sumando sus almacenes (cuando Amazon no da el informe por país a tiempo) */
export function paisesDelCierre(almacenes: readonly AlmacenFba[]): StockDePais[] {
  const m = new Map<string, StockDePais>()
  for (const a of almacenes) {
    if (!a.pais || a.unidades <= 0) continue
    const p = m.get(a.pais) ?? { pais: a.pais, unidades: 0, porSku: {} }
    p.unidades += a.unidades
    for (const [sku, n] of Object.entries(a.porSku)) sumar(p.porSku, sku, n)
    m.set(a.pais, p)
  }
  // «US» (almacenes de EE. UU. sin ubicar) siempre al final
  const alFinal = (p: string) => (p === 'US' ? 1 : 0)
  return Array.from(m.values()).sort((a, b) => alFinal(a.pais) - alFinal(b.pais) || b.unidades - a.unidades || a.pais.localeCompare(b.pais))
}

/** YYYY-MM-DD menos n días */
export function restarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

export function armarFoto(entrada: {
  /** Por defecto, Europa */
  zona?: ZonaAlmacenes
  leidoEn: string
  hoy: string
  informePaises: string | null
  informeAlmacenes: string | null
  movimientos: readonly MovimientoDeAlmacen[]
  /** Almacén → país de movimientos más antiguos (los que no salen en los 30 días) */
  paisesConocidos?: ReadonlyMap<string, string>
  /** Los envíos de camino, ya con su país */
  llegando?: EnvioDeCamino[]
  /** SKU → título de la ficha en el mercado del cliente (en español para España) */
  titulos?: ReadonlyMap<string, string>
}): FotoAlmacenes {
  const paisDe = new Map<string, string>(entrada.paisesConocidos ?? [])
  for (const [c, p] of Array.from(paisDeCadaAlmacen(entrada.movimientos).entries())) paisDe.set(c, p)

  const libro = entrada.informeAlmacenes ? almacenesDelLibro(entrada.informeAlmacenes, paisDe) : { almacenes: [], dia: null, productos: [] }
  const { paises, productos: prodPaises } = entrada.informePaises !== null ? stockPorPais(entrada.informePaises) : { paises: paisesDelCierre(libro.almacenes), productos: [] }

  const enTraslado = { unidades: 0, porPais: {} as Record<string, number>, porSku: {} as Record<string, number> }
  for (const a of libro.almacenes) {
    if (!a.enTraslado) continue
    enTraslado.unidades += a.enTraslado
    sumar(enTraslado.porPais, a.pais ?? '??', a.enTraslado)
  }
  // Por SKU hace falta volver a las filas (el almacén solo guarda la suma)
  if (entrada.informeAlmacenes) {
    for (const f of filasDeInforme(entrada.informeAlmacenes)) {
      if ((f['Disposition'] ?? '').toUpperCase() !== 'SELLABLE') continue
      sumar(enTraslado.porSku, (f['MSKU'] ?? '').trim(), Math.max(0, numero(f['In Transit Between Warehouses'])))
    }
  }

  // Los productos: el título, el de la ficha (o el del libro); el ASIN, de cualquiera de los dos. Incluye los que solo van de camino
  const productos = new Map<string, ProductoDeAlmacen>()
  const deCamino = (entrada.llegando ?? []).flatMap((e) => e.lineas.map((l) => ({ sku: l.sku, asin: null, nombre: null, corto: null })))
  for (const p of [...libro.productos, ...prodPaises, ...deCamino]) {
    const ya = productos.get(p.sku)
    productos.set(p.sku, { sku: p.sku, asin: ya?.asin ?? p.asin, nombre: entrada.titulos?.get(p.sku) ?? ya?.nombre ?? p.nombre, corto: null })
  }
  const marca = marcaComun(Array.from(productos.values()).map((p) => p.nombre))
  for (const p of Array.from(productos.values())) p.corto = nombreResumido(p.nombre, marca)

  return {
    zona: entrada.zona ?? 'europa',
    leidoEn: entrada.leidoEn,
    paisesDe: entrada.informePaises !== null ? 'ahora' : 'cierre',
    diaAlmacenes: libro.dia,
    paises,
    almacenes: libro.almacenes,
    enTraslado,
    traslados: {
      semana: trasladosEntrePaises(entrada.movimientos, restarDias(entrada.hoy, 7), 7),
      mes: trasladosEntrePaises(entrada.movimientos, restarDias(entrada.hoy, 30), 30),
    },
    llegando: entrada.llegando ?? [],
    ventas30: ventasPorPais(entrada.movimientos, restarDias(entrada.hoy, 30)),
    productos: Array.from(productos.values()).sort((a, b) => a.sku.localeCompare(b.sku)),
  }
}

/* ------------------------------------------------------------------ */
/* Nombres cortos                                                      */
/* ------------------------------------------------------------------ */

/** La primera palabra que comparten casi todos los títulos (la marca: «BabyBebloo»), en minúsculas. null si no hay */
export function marcaComun(titulos: ReadonlyArray<string | null | undefined>): string | null {
  const primeras = titulos.map((t) => (t ?? '').trim().split(/\s+/)[0]?.toLowerCase()).filter(Boolean) as string[]
  if (primeras.length < 2) return null
  const cuenta = new Map<string, number>()
  for (const p of primeras) cuenta.set(p, (cuenta.get(p) ?? 0) + 1)
  const [mas, n] = Array.from(cuenta.entries()).sort((a, b) => b[1] - a[1])[0]
  return n / primeras.length >= 0.6 ? mas : null
}

const ENLACES = new Set(['con', 'de', 'del', 'para', 'y', 'e', 'a', 'en', 'la', 'el', 'los', 'las', 'por', 'sin', 'with', 'and', 'for', 'of', 'the', 'per', 'di', 'con', 'mit', 'und', 'für', 'avec', 'et', 'pour'])

/**
 * «BabyBebloo Cojín Bañera Bebé con Jarra de Baño, Soporte Reductor, Verde» → «Cojín Bañera Bebé · Verde».
 * Sin la marca; la primera parte (antes de « – », « | » o « - ») recortada a cuatro palabras sin un «con/de» colgando; y, si lo último
 * tras una coma es corto (una o dos palabras: el color, el animal), se añade detrás.
 */
export function nombreResumido(titulo: string | null | undefined, marca: string | null = null): string | null {
  let t = (titulo ?? '').replace(/\s+/g, ' ').trim()
  if (!t) return null
  if (marca && t.split(' ')[0].toLowerCase() === marca) t = t.split(' ').slice(1).join(' ')
  const cabeza = t.split(/\s[–|-]\s|\s\|\s?/)[0].trim()
  const partes = cabeza.split(',').map((x) => x.trim()).filter(Boolean)
  const palabras = (partes[0] ?? cabeza).split(' ')
  let base = palabras.slice(0, 4)
  while (base.length > 1 && ENLACES.has(base[base.length - 1].toLowerCase())) base = base.slice(0, -1)
  const ultima = partes.length > 1 ? partes[partes.length - 1] : ''
  const variante = ultima && ultima.split(' ').length <= 2 && ultima.length <= 22 ? ultima : ''
  const r = base.join(' ') + (variante ? ` · ${variante}` : '')
  return r.length > 44 ? `${r.slice(0, 43).trimEnd()}…` : r
}

/* ------------------------------------------------------------------ */
/* El historial de un país                                             */
/* ------------------------------------------------------------------ */

export type TipoDeHistorial = 'recibido' | 'traslado_entra' | 'traslado_sale' | 'devolucion' | 'ajuste' | 'retirada'

export interface ApunteDeHistorial {
  tipo: TipoDeHistorial
  centro: string | null
  sku: string
  cantidad: number
  /** El número de envío de una recepción */
  referencia: string | null
}

export interface DiaDeHistorial {
  fecha: string
  apuntes: ApunteDeHistorial[]
  /** Las ventas del día van juntas, por SKU (son muchas filas sueltas) */
  vendidas: Record<string, number>
}

const TIPO_DEL_LIBRO: Record<string, (n: number) => TipoDeHistorial | null> = {
  Receipts: () => 'recibido',
  WhseTransfers: (n) => (n > 0 ? 'traslado_entra' : 'traslado_sale'),
  CustomerReturns: () => 'devolucion',
  Adjustments: () => 'ajuste',
  VendorReturns: () => 'retirada',
}

/** Los movimientos de un país, día a día (del más reciente al más antiguo), juntando lo igual del mismo día y almacén */
export function historialAgrupado(movimientos: ReadonlyArray<MovimientoDeAlmacen & { referencia?: string | null }>): DiaDeHistorial[] {
  const dias = new Map<string, { apuntes: Map<string, ApunteDeHistorial>; vendidas: Record<string, number> }>()
  for (const x of movimientos) {
    if (!x.cantidad) continue
    const d = dias.get(x.fecha) ?? { apuntes: new Map(), vendidas: {} }
    dias.set(x.fecha, d)
    if (x.tipo === 'Shipments') {
      sumar(d.vendidas, x.sku, -x.cantidad)
      continue
    }
    const tipo = TIPO_DEL_LIBRO[x.tipo]?.(x.cantidad)
    if (!tipo) continue
    if (tipo !== 'ajuste' && (x.disposicion ?? 'SELLABLE').toUpperCase() !== 'SELLABLE' && tipo !== 'devolucion') continue
    const referencia = tipo === 'recibido' ? x.referencia ?? null : null
    const clave = `${tipo}|${x.centro ?? ''}|${x.sku}|${referencia ?? ''}`
    const a = d.apuntes.get(clave) ?? { tipo, centro: x.centro?.toUpperCase() ?? null, sku: x.sku, cantidad: 0, referencia }
    a.cantidad += x.cantidad
    d.apuntes.set(clave, a)
  }
  const ORDEN: TipoDeHistorial[] = ['recibido', 'traslado_entra', 'traslado_sale', 'devolucion', 'ajuste', 'retirada']
  return Array.from(dias.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([fecha, d]) => ({
      fecha,
      apuntes: Array.from(d.apuntes.values())
        .filter((a) => a.cantidad !== 0)
        .sort((a, b) => ORDEN.indexOf(a.tipo) - ORDEN.indexOf(b.tipo) || Math.abs(b.cantidad) - Math.abs(a.cantidad)),
      vendidas: d.vendidas,
    }))
    .filter((d) => d.apuntes.length > 0 || Object.keys(d.vendidas).length > 0)
}

/**
 * El informe del libro solo con las filas de los almacenes que son de México (el de Amazon.com.mx trae también los de EE. UU. que le
 * envían). `fuera` = lo vendible en los demás (los de EE. UU.): si no queda ninguna fila de México y `fuera` > 0, México se sirve desde EE. UU.
 */
export function soloAlmacenesDeMexico(texto: string, deMexico: (centro: string) => string | null): { texto: string | null; fuera: number } {
  const lineas = texto.split('\n').filter((l) => l.trim())
  const cab = (lineas[0] ?? '').split('\t').map((c) => c.replace(/"/g, '').trim())
  const iL = cab.indexOf('Location')
  const iE = cab.indexOf('Ending Warehouse Balance')
  const iD = cab.indexOf('Disposition')
  if (iL < 0) return { texto: null, fuera: 0 }
  const dentro: string[] = []
  let fuera = 0
  for (const l of lineas.slice(1)) {
    const c = l.split('\t').map((x) => x.replace(/"/g, '').trim())
    if (deMexico(c[iL] ?? '')) dentro.push(l)
    else if ((c[iD] ?? '').toUpperCase() === 'SELLABLE') fuera += Math.max(0, Number(c[iE]) || 0)
  }
  return { texto: dentro.length ? [lineas[0], ...dentro].join('\n') : null, fuera }
}

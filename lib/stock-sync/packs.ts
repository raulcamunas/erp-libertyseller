/**
 * LOS PACKS: un SKU de Amazon que vende varias unidades del artículo del ERP.
 *
 * Shoplamp, 31 dic 2026. Argi cuenta bombillas sueltas y el SKU 1500000602 es un
 * «Lote de 5». El fichero decía 4 bombillas y a Amazon se mandaban 4 lotes; entró
 * un pedido de 2 lotes (10 bombillas) que no se podía servir. Antes había pasado
 * con 20 y con 9. Lo que se publica es el stock del ERP dividido entre las
 * unidades del pack, redondeando hacia abajo: 4 sueltas son 0 lotes de 5.
 *
 * DE DÓNDE SALE EL NÚMERO. Primero, lo que diga el diccionario
 * (`stock_mappings.unidades_pack`, puesto a mano). Si no dice nada, el título del
 * listing en CUALQUIER país: el mismo ASIN lleva «Lote de 5 bombillas» en España
 * y «lampadine alogene» a secas en Italia, y el pedido de Italia gasta el mismo
 * stock. Se lee con el detector del COGS (`unidadesDelTitulo`), así que el pack
 * que divide el coste y el que divide el stock son el mismo.
 *
 * SOLO EN LOS PERFILES QUE LO TIENEN ENCENDIDO (`packs_por_titulo`). En Solter el
 * artículo del ERP YA es el blíster de 35 que se vende: dividir por el título
 * dejaría su catálogo en cero. Ver la migración 410.
 *
 * Si dos países dicen packs distintos se divide por el MAYOR y se avisa: publicar
 * de menos se arregla solo con el siguiente fichero; un pedido que no se puede
 * servir se paga en la métrica de cancelaciones de la cuenta.
 *
 * TODO LO DE AQUÍ ES PURO.
 */

import { unidadesDelTitulo } from '@/lib/ventas/costes-erp'
import { formatInt } from '@/lib/types/stock-sync'

/** Tope de cordura del número puesto a mano; el mismo que el CHECK de la migración 410 */
export const MAX_UNIDADES_PACK = 1000

export interface PackDeSku {
  /** Cuántas unidades del ERP lleva cada unidad que se vende en Amazon. 1 = suelto */
  unidades: number
  origen: 'diccionario' | 'titulo' | 'suelto'
  /** El trozo del título que lo dice, para enseñarlo */
  texto: string | null
  /** Los títulos de los países no coinciden: se ha tomado el mayor */
  dudoso: boolean
}

/** Las unidades del pack de un SKU: lo puesto a mano en el diccionario y, si no hay nada, los títulos de todos los países */
export function packDeSku(manual: number | null | undefined, titulos: ReadonlyArray<string | null | undefined>): PackDeSku {
  if (manual != null && Number.isInteger(manual) && manual >= 1 && manual <= MAX_UNIDADES_PACK) {
    return { unidades: manual, origen: manual > 1 ? 'diccionario' : 'suelto', texto: null, dudoso: false }
  }
  const leidos = titulos.map((t) => unidadesDelTitulo(t))
  const packs = leidos.filter((u) => u.unidades > 1)
  // Un título que dice dos cantidades («Pack 2 x 5 unidades») no se adivina: se queda fuera y, si es el único, cuenta como dudoso
  const dudosoEnSi = leidos.some((u) => u.dudoso)
  if (packs.length === 0) return { unidades: 1, origen: 'suelto', texto: null, dudoso: dudosoEnSi }
  const mayor = packs.reduce((a, b) => (b.unidades > a.unidades ? b : a))
  const distintos = new Set(packs.map((u) => u.unidades)).size > 1
  return { unidades: mayor.unidades, origen: 'titulo', texto: mayor.texto, dudoso: distintos || dudosoEnSi }
}

/** El stock que se publica de un pack: las unidades del ERP entre las del pack, hacia abajo (4 sueltas son 0 lotes de 5) */
export function stockEnPacks(unidadesErp: number, unidadesPack: number): number {
  if (!(unidadesPack > 1)) return unidadesErp
  return Math.max(0, Math.floor(unidadesErp / unidadesPack))
}

export interface CambioPorPack {
  sku: string
  unidades: number
  /** Lo que decía el fichero (unidades sueltas) */
  sueltas: number
  /** Lo que se publica (packs) */
  packs: number
  texto: string | null
  origen: PackDeSku['origen']
  dudoso: boolean
}

/**
 * Divide el stock de las filas del cruce que son packs. Devuelve filas NUEVAS (no toca las que entran) y la lista de lo que ha cambiado.
 *
 * `titulosPorSku`: todos los títulos del SKU en la cuenta, de todos los países. `manualPorSku`: lo del diccionario.
 */
export function aplicarPacks<T extends { sku: string; stock: number }>(
  filas: ReadonlyArray<T>,
  titulosPorSku: ReadonlyMap<string, ReadonlyArray<string | null>>,
  manualPorSku: ReadonlyMap<string, number | null>,
): { filas: T[]; cambios: CambioPorPack[] } {
  const cambios: CambioPorPack[] = []
  const salida = filas.map((f) => {
    const pack = packDeSku(manualPorSku.get(f.sku), titulosPorSku.get(f.sku) ?? [])
    if (pack.unidades <= 1) return f
    const packs = stockEnPacks(f.stock, pack.unidades)
    cambios.push({ sku: f.sku, unidades: pack.unidades, sueltas: f.stock, packs, texto: pack.texto, origen: pack.origen, dudoso: pack.dudoso })
    return { ...f, stock: packs }
  })
  return { filas: salida, cambios }
}

/** El aviso de la pasada: cuántos SKU van en packs y unos ejemplos, en castellano */
export function avisoDePacks(cambios: ReadonlyArray<CambioPorPack>): string | null {
  if (cambios.length === 0) return null
  const fmt = formatInt
  const ejemplos = [...cambios]
    .sort((a, b) => b.sueltas - a.sueltas)
    .slice(0, 5)
    .map((c) => `${c.sku}: ${fmt(c.sueltas)} sueltas → ${fmt(c.packs)} de ${c.unidades}`)
  const dudosos = cambios.filter((c) => c.dudoso).map((c) => c.sku)
  return (
    `${fmt(cambios.length)} ${cambios.length === 1 ? 'referencia se vende' : 'referencias se venden'} en packs, así que se publica el stock del ERP ` +
    `dividido entre las unidades del pack (${ejemplos.join('; ')}).` +
    (dudosos.length > 0
      ? ` En ${dudosos.slice(0, 5).join(', ')}${dudosos.length > 5 ? ' y otras' : ''} los títulos de los países no dicen lo mismo: se ha tomado el pack mayor. ` +
        'Si no es así, pon las unidades en la columna UNIDADES_PACK del diccionario.'
      : '')
  )
}

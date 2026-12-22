import { multiploValido } from './multiplos'

/**
 * LAS CAJAS DE SERIE (Raúl, 22 dic 2026): «¿cómo podemos hacer en clientes que ya tienen cajas preconfiguradas?» y «que salgan
 * solas al pasar a encajando».
 *
 * Hay clientes que mandan cada producto siempre en la misma caja cerrada, y la tienen como plantilla de embalaje en Seller Central
 * (Abril Store: CB-01 en cajas de 24, de 50 × 40 × 50 cm y 7 kg). Con eso el encaje no hay que hacerlo: 336 unidades de CB-01 son
 * 14 cajas iguales. Este fichero es la única regla para armarlas.
 *
 *   · Unidades por caja: el MÚLTIPLO del producto (fba_reposicion_sku.unidades_caja), si no el de todo el catálogo, si no 1 (cada
 *     unidad en su caja, p. ej. un producto grande).
 *   · Medidas y peso de la caja llena: `fba_caja_sku` (migración 406), pestaña «Múltiplos».
 *
 * Solo se hacen CAJAS ENTERAS. Lo que no llena una caja (si alguien mandó una cantidad que no es múltiplo) se queda pendiente de
 * repartir, a mano: una caja a medias no pesa lo de la plantilla y Amazon no aceptaría el peso de la llena.
 *
 * Lo usan el paso a «Encajando» (app/api/fba/remesas/[id]/estado, las cajas salen solas) y el botón «Encajar con sus cajas» del
 * editor, para un envío que ya estaba encajándose.
 */

export interface MedidasDeCaja {
  largoCm: number
  anchoCm: number
  altoCm: number
  pesoKg: number
}

export interface CajaDeSerie extends MedidasDeCaja {
  /** Unidades que caben en la caja llena */
  unidades: number
}

export type CajasDeSerie = Record<string, CajaDeSerie>

/** Una caja como la guarda el encaje (CajaEntrante / CajaUI) */
export interface CajaArmada {
  numero: number
  largoCm: number | null
  anchoCm: number | null
  altoCm: number | null
  pesoKg: number | null
  contenido: Array<{ sku: string; unidades: number }>
}

/** Los mismos límites que la migración 406 */
export const LIMITES_CAJA = { cm: 300, kg: 1000 } as const

const redondear = (n: number, decimales: number) => Math.round(n * 10 ** decimales) / 10 ** decimales

function numero(v: unknown): number | null {
  const n = typeof v === 'string' ? Number(v.trim().replace(',', '.')) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? n : null
}

/** Las cuatro medidas, validadas (cm con un decimal, kg con dos), o null si falta alguna o se sale de lo posible */
export function medidasValidas(v: unknown): MedidasDeCaja | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const l = numero(o.largoCm)
  const a = numero(o.anchoCm)
  const h = numero(o.altoCm)
  const p = numero(o.pesoKg)
  if (l === null || a === null || h === null || p === null) return null
  const cm = [l, a, h].map((x) => redondear(x, 1))
  const kg = redondear(p, 2)
  if (cm.some((x) => x <= 0 || x > LIMITES_CAJA.cm) || kg <= 0 || kg > LIMITES_CAJA.kg) return null
  return { largoCm: cm[0], anchoCm: cm[1], altoCm: cm[2], pesoKg: kg }
}

/** Las unidades de la caja de un producto: su múltiplo, el de todo el catálogo o 1 */
export const unidadesDeLaCaja = (multiploSku: number | null | undefined, multiploCliente: number | null | undefined): number =>
  multiploValido(multiploSku) ?? multiploValido(multiploCliente) ?? 1

/** «50 × 40 × 50 cm · 7 kg» */
export function textoDeMedidas(m: MedidasDeCaja): string {
  const f = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 })
  return `${f(m.largoCm)} × ${f(m.anchoCm)} × ${f(m.altoCm)} cm · ${f(m.pesoKg)} kg`
}

/** Las cajas de serie del cliente, juntando las medidas guardadas con los múltiplos */
export function cajasDeSerieDe(
  medidas: Readonly<Record<string, MedidasDeCaja>>,
  multiplos: Readonly<Record<string, number | null | undefined>>,
  multiploCliente: number | null | undefined,
): CajasDeSerie {
  const r: CajasDeSerie = {}
  for (const [sku, m] of Object.entries(medidas)) r[sku] = { ...m, unidades: unidadesDeLaCaja(multiplos[sku], multiploCliente) }
  return r
}

export interface ResultadoDeSerie {
  /** Todas las cajas, las que había con algo y las nuevas, numeradas 1..N */
  cajas: CajaArmada[]
  /** Cuántas se han hecho ahora */
  nuevas: number
  /** Lo que no llena una caja de serie o no tiene caja de serie: queda por repartir a mano */
  sueltas: Array<{ sku: string; unidades: number }>
}

/**
 * Lo que falta por encajar, en cajas de serie.
 *
 * Se conserva lo que ya hay en las cajas (nadie pierde lo que encajó a mano) y se quitan las cajas que no tienen nada: ni contenido ni
 * ninguna medida (la «Caja 1» vacía con la que abre el editor). Las nuevas van detrás, producto a producto en el orden del envío, y
 * todo se numera 1..N, que es como lo guarda el servidor.
 */
export function rellenarConCajasDeSerie(
  actuales: readonly CajaArmada[],
  lineas: ReadonlyArray<{ sku: string; unidades: number }>,
  serie: Readonly<CajasDeSerie>,
): ResultadoDeSerie {
  const encajadas = new Map<string, number>()
  for (const c of actuales) for (const x of c.contenido) encajadas.set(x.sku, (encajadas.get(x.sku) ?? 0) + Math.max(0, x.unidades))

  const conAlgo = actuales.filter(
    (c) => c.contenido.some((x) => x.unidades > 0) || [c.largoCm, c.anchoCm, c.altoCm, c.pesoKg].some((v) => v !== null && v > 0),
  )

  const nuevas: CajaArmada[] = []
  const sueltas: Array<{ sku: string; unidades: number }> = []
  const vistas = new Set<string>()
  for (const l of lineas) {
    if (vistas.has(l.sku)) continue
    vistas.add(l.sku)
    const total = lineas.filter((x) => x.sku === l.sku).reduce((s, x) => s + Math.max(0, Math.round(x.unidades)), 0)
    const pendiente = total - (encajadas.get(l.sku) ?? 0)
    if (pendiente <= 0) continue
    const caja = serie[l.sku]
    const k = caja ? Math.max(1, Math.round(caja.unidades)) : 0
    const enteras = caja ? Math.floor(pendiente / k) : 0
    for (let i = 0; i < enteras; i++) {
      nuevas.push({ numero: 0, largoCm: caja!.largoCm, anchoCm: caja!.anchoCm, altoCm: caja!.altoCm, pesoKg: caja!.pesoKg, contenido: [{ sku: l.sku, unidades: k }] })
    }
    const resto = pendiente - enteras * k
    if (resto > 0) sueltas.push({ sku: l.sku, unidades: resto })
  }

  const cajas = [...conAlgo.map((c) => ({ ...c, contenido: c.contenido.map((x) => ({ ...x })) })), ...nuevas].map((c, i) => ({ ...c, numero: i + 1 }))
  return { cajas, nuevas: nuevas.length, sueltas }
}

/** Cuántas cajas de serie salen de cada producto de un envío: para decirlo junto al manifiesto. Solo los que tienen caja de serie */
export function cajasPorProducto(
  lineas: ReadonlyArray<{ sku: string; unidades: number }>,
  serie: Readonly<CajasDeSerie>,
): Array<{ sku: string; cajas: number; unidadesPorCaja: number; sueltas: number }> {
  const salida: Array<{ sku: string; cajas: number; unidadesPorCaja: number; sueltas: number }> = []
  for (const l of lineas) {
    const caja = serie[l.sku]
    const u = Math.max(0, Math.round(l.unidades))
    if (!caja || u <= 0) continue
    const k = Math.max(1, Math.round(caja.unidades))
    salida.push({ sku: l.sku, cajas: Math.floor(u / k), unidadesPorCaja: k, sueltas: u % k })
  }
  return salida
}

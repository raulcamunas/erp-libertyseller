/**
 * CONTADOR DE RESIDENCIA: cuántos días pasa una persona en España y en Dubái, para no pasar de 183 en España y llegar a 183 en Dubái
 * (Raúl, 28 dic 2026). Cada día tiene un país; lo que ya ha pasado (hoy incluido) cuenta como REAL y lo que viene como PLAN.
 *
 * - España cuenta por año natural: más de 183 días en el año hace residente fiscal.
 * - Dubái pide 183 días en 12 meses seguidos: además del año, se da la cuenta de los últimos 365 días hasta hoy.
 * - Un día de viaje (ES_AE) cuenta en los dos: el día que llegas o te vas también estuviste allí.
 *
 * Las fechas van siempre como texto 'YYYY-MM-DD' y se suman en UTC, así un cambio de hora no mueve ningún día.
 */

export type Pais = 'AE' | 'ES' | 'ES_AE' | 'OTRO'
export const PAISES: readonly Pais[] = ['AE', 'ES', 'ES_AE', 'OTRO']
export const LIMITE = 183

const dos = (n: number) => String(n).padStart(2, '0')

export const esFecha = (s: unknown): s is string => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

export const esPais = (s: unknown): s is Pais => typeof s === 'string' && (PAISES as readonly string[]).includes(s)

export function sumarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

/** Hoy en el reloj del ordenador de quien mira (si está en Dubái, el día de Dubái) */
export function hoyLocal(ahora = new Date()): string {
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`
}

/** 0 = lunes … 6 = domingo */
const diaSemana = (iso: string) => (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7

export const cuentaEn = (p: Pais | undefined, pais: 'ES' | 'AE') => p === pais || p === 'ES_AE'

/** Número de semana ISO (la del jueves de esa semana) */
export function semanaISO(iso: string): number {
  const jueves = sumarDias(iso, 3 - diaSemana(iso))
  const enero4 = `${jueves.slice(0, 4)}-01-04`
  const lunes1 = sumarDias(enero4, -diaSemana(enero4))
  return Math.round((Date.parse(`${jueves}T00:00:00Z`) - Date.parse(`${lunes1}T00:00:00Z`)) / (7 * 86_400_000)) + 1
}

/** Las semanas (de lunes a domingo) que tocan el año: la primera empieza el lunes de la semana del 1 de enero y la última acaba el domingo de la del 31 de diciembre */
export function semanasDelAnio(anio: number): string[][] {
  const primero = `${anio}-01-01`
  const ultimo = `${anio}-12-31`
  const semanas: string[][] = []
  for (let lunes = sumarDias(primero, -diaSemana(primero)); lunes <= ultimo; lunes = sumarDias(lunes, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i)))
  }
  return semanas
}

export interface Recuento {
  /** Días ya vividos (hasta hoy, incluido) */
  real: number
  /** Días por venir que ya están apuntados */
  plan: number
  total: number
}

export interface Resumen {
  es: Recuento
  ae: Recuento
  otro: Recuento
  /** Días del año que ya han pasado (hasta hoy) y no tienen país */
  sinApuntar: number
  /** Días en Dubái en los últimos 365 días, hasta hoy incluido (lo que mira el certificado de residencia) */
  aeUltimos12: number
  diasDelAnio: number
}

const vacio = (): Recuento => ({ real: 0, plan: 0, total: 0 })

export function resumir(dias: ReadonlyMap<string, Pais>, anio: number, hoy: string): Resumen {
  const r: Resumen = { es: vacio(), ae: vacio(), otro: vacio(), sinApuntar: 0, aeUltimos12: 0, diasDelAnio: 0 }
  const sumar = (c: Recuento, real: boolean) => {
    if (real) c.real++
    else c.plan++
    c.total++
  }
  for (let f = `${anio}-01-01`; f <= `${anio}-12-31`; f = sumarDias(f, 1)) {
    r.diasDelAnio++
    const p = dias.get(f)
    const real = f <= hoy
    if (!p) {
      if (real) r.sinApuntar++
      continue
    }
    if (cuentaEn(p, 'ES')) sumar(r.es, real)
    if (cuentaEn(p, 'AE')) sumar(r.ae, real)
    if (p === 'OTRO') sumar(r.otro, real)
  }
  for (let f = sumarDias(hoy, -364); f <= hoy; f = sumarDias(f, 1)) if (cuentaEn(dias.get(f), 'AE')) r.aeUltimos12++
  return r
}

/** Qué pasa con un país respecto a los 183: España es un máximo (183 como mucho), Dubái un mínimo */
export function margen(pais: 'ES' | 'AE', total: number): { dias: number; bien: boolean } {
  return pais === 'ES' ? { dias: LIMITE - total, bien: total <= LIMITE } : { dias: LIMITE - total, bien: total >= LIMITE }
}

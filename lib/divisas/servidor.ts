/**
 * LOS TIPOS DE CAMBIO (euros por cada moneda) para enseñar en EUROS lo interno que viene en otra moneda (p. ej. la facturación en dólares de los vendedores
 * de Amazon México). SOLO SERVIDOR. Fuente: el Banco Central Europeo a través de la API pública de Frankfurter (sin clave, sin datos nuestros). Se guarda
 * 12 horas en memoria; si no contesta, se usa lo último que se tuvo o, la primera vez, unos valores de respaldo aproximados.
 */
export interface TiposDeCambio {
  /** Cuántas unidades de cada moneda vale 1 € (como lo da el BCE): USD 1,0992 = 1 € son 1,0992 $ */
  porEuro: Record<string, number>
  fecha: string
  respaldo: boolean
}

/**
 * Monedas que el BCE no publica pero van atadas al dólar por ley (el rial saudí y el dírham de los Emiratos): se sacan del dólar del día.
 * Una cuenta de Amazon.es vende en Amazon.sa y Amazon.ae con el programa de exportación; sin esto los riales se sumaban como si fueran euros.
 */
const PARIDAD_CON_DOLAR: Record<string, number> = { SAR: 3.75, AED: 3.6725 }
function conParidades(porEuro: Record<string, number>): Record<string, number> {
  const usd = porEuro.USD
  if (!usd) return porEuro
  const r = { ...porEuro }
  for (const [m, p] of Object.entries(PARIDAD_CON_DOLAR)) if (!r[m]) r[m] = Math.round(usd * p * 10_000) / 10_000
  return r
}

const RESPALDO: TiposDeCambio = { porEuro: conParidades({ EUR: 1, USD: 1.1, MXN: 20.8, GBP: 0.85, PLN: 4.25, SEK: 11.2, TRY: 40, CAD: 1.55, BRL: 6.2, INR: 95, SGD: 1.45, AUD: 1.7, JPY: 170, CZK: 25, DKK: 7.46, NOK: 11.8, CHF: 0.94 }), fecha: '2026-11-19', respaldo: true }
let guardado: { t: TiposDeCambio; en: number } | null = null

export async function tiposDeCambio(): Promise<TiposDeCambio> {
  if (guardado && Date.now() - guardado.en < 12 * 3_600_000) return guardado.t
  try {
    const r = await fetch('https://api.frankfurter.dev/v1/latest?base=EUR', { cache: 'no-store', signal: AbortSignal.timeout(8_000) })
    const j = (await r.json()) as { date?: string; rates?: Record<string, number> }
    if (!r.ok || !j.rates?.USD) throw new Error('sin datos')
    const t: TiposDeCambio = { porEuro: conParidades({ EUR: 1, ...j.rates }), fecha: j.date ?? '', respaldo: false }
    guardado = { t, en: Date.now() }
    return t
  } catch {
    return guardado?.t ?? RESPALDO
  }
}

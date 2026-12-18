/**
 * VENTA POR TALLA (solo agencia, 18 dic 2026). PURO.
 *
 * Para clientes de calzado o ropa: cuánto de lo que llegó de cada talla se ha vendido, cuánto se devuelve, cuánto queda y para cuántos días, sumando todos
 * los envíos. Con ShoesF sale que la 35 y la 36 se venden mucho menos (24 % y 55 %) que la 37–46 (80–95 %): es lo que decide cuántas mandar de cada una.
 *
 * La talla sale de la variante («Talla 38») o del final del SKU (FBA209065-38, FBA909559-46-). Solo se enseña si la tienen al menos el 80 % de las
 * unidades: así un cliente sin tallas no ve una tabla inventada por un número que se parece a una talla.
 */

export interface LineaConTalla {
  sku: string
  variante?: string | null
  enviadas: number
  recibidas: number | null
  /** Vendidas en neto de devoluciones (ventasDeLinea) */
  vendidas: number
  devueltas: number
  quedan: number
  porDia?: Readonly<Record<string, number>>
}

export interface FilaTalla {
  talla: string
  llegaron: number
  vendidas: number
  /** Vendidas ÷ llegaron */
  pctVendido: number | null
  devueltas: number
  /** Devueltas ÷ (vendidas + devueltas): de cada 100 que salen, cuántas vuelven */
  pctDevuelto: number | null
  quedan: number
  /** Salidas de los últimos 30 días ÷ 30 */
  ritmo: number
  /** Quedan ÷ ritmo. null si no se vende */
  diasDeStock: number | null
}

const TALLA_MIN = 16
const TALLA_MAX = 50

export function tallaDe(sku: string, variante?: string | null): string | null {
  const valida = (t: string | undefined) => {
    if (!t) return null
    const n = Number(t.replace(',', '.'))
    return n >= TALLA_MIN && n <= TALLA_MAX ? t.replace('.', ',') : null
  }
  const deVariante = variante?.match(/(?:^|\D)(\d{2}(?:[.,]5)?)(?:\D|$)/)?.[1]
  return valida(deVariante) ?? valida(sku.match(/[-_ ](\d{2}(?:[.,]5)?)(?=[-_ ]|$)/)?.[1])
}

const masDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

/** La tabla por talla, ordenada de menor a mayor; null si el cliente no tiene tallas (menos del 80 % de lo que llegó la lleva) */
export function ventaPorTalla(remesas: ReadonlyArray<{ lineas: readonly LineaConTalla[] }>, hoy: string): FilaTalla[] | null {
  const desde = masDias(hoy, -30)
  const m = new Map<string, { llegaron: number; vendidas: number; devueltas: number; quedan: number; ultimos30: number }>()
  let total = 0
  let conTalla = 0
  for (const r of remesas) {
    for (const l of r.lineas) {
      const llegaron = Math.max(0, l.recibidas ?? l.enviadas)
      total += llegaron
      const t = tallaDe(l.sku, l.variante)
      if (!t) continue
      conTalla += llegaron
      const x = m.get(t) ?? { llegaron: 0, vendidas: 0, devueltas: 0, quedan: 0, ultimos30: 0 }
      x.llegaron += llegaron
      x.vendidas += Math.max(0, l.vendidas)
      x.devueltas += Math.max(0, l.devueltas)
      x.quedan += Math.max(0, l.quedan)
      for (const [dia, n] of Object.entries(l.porDia ?? {})) if (dia > desde && dia <= hoy) x.ultimos30 += n
      m.set(t, x)
    }
  }
  if (total === 0 || conTalla / total < 0.8 || m.size < 3) return null
  return [...m]
    .sort((a, b) => Number(a[0].replace(',', '.')) - Number(b[0].replace(',', '.')))
    .map(([talla, x]) => {
      const ritmo = Math.max(0, x.ultimos30) / 30
      return {
        talla,
        llegaron: x.llegaron,
        vendidas: x.vendidas,
        pctVendido: x.llegaron > 0 ? x.vendidas / x.llegaron : null,
        devueltas: x.devueltas,
        pctDevuelto: x.vendidas + x.devueltas > 0 ? x.devueltas / (x.vendidas + x.devueltas) : null,
        quedan: x.quedan,
        ritmo,
        diasDeStock: ritmo > 0 ? x.quedan / ritmo : null,
      }
    })
}

/**
 * BUY BOX · LO PURO DE LAS FUENTES DEL ESTUDIO «MÁNDALO A FBA» (lo usan lib/buybox/mercado.ts y lib/buybox/trafico.ts, y las pruebas).
 */

/** Dominios de Keepa por país de Amazon. Keepa no tiene Países Bajos, Suecia, Polonia, Bélgica ni Irlanda */
export const DOMINIO_KEEPA: Record<string, number> = {
  ATVPDKIKX0DER: 1, A1F83G8C2ARO7P: 2, A1PA6795UKMFR9: 3, A13V1IB3VIYZZH: 4, A2EUQ1WTGCTBG2: 6, APJ6JRA9NG5V4: 8, A1RKKUPIHCS9HS: 9, A1AM78C64UM0Y8: 11,
}

/** Del producto de Keepa (stats=30&buybox=1) a una fila de bb_mercado */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function filaDeKeepa(mkt: string, p: any): Record<string, unknown> {
  const st = p?.stats ?? {}
  const bb = (st.buyBoxStats ?? {}) as Record<string, { percentageWon?: number; isFBA?: boolean; avgPrice?: number }>
  const vendedores = Object.entries(bb)
    .map(([v, x]) => ({ v, pct: Math.round(Number(x?.percentageWon ?? 0) * 10) / 10, fba: Boolean(x?.isFBA), precio: Number(x?.avgPrice) > 0 ? Number(x.avgPrice) / 100 : null }))
    .filter((x) => x.pct > 0)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 8)
  const total = vendedores.reduce((a, x) => a + x.pct, 0)
  const fba = vendedores.filter((x) => x.fba).reduce((a, x) => a + x.pct, 0)
  const n = (x: unknown) => (Number.isFinite(Number(x)) && Number(x) >= 0 ? Math.round(Number(x)) : null)
  const disp = p?.availabilityAmazon
  return {
    marketplace_id: mkt, asin: String(p?.asin ?? '').toUpperCase(),
    ventas_mes: Number(p?.monthlySold) > 0 ? Math.round(Number(p.monthlySold)) : null,
    caidas_30: n(st.salesRankDrops30),
    rango: Array.isArray(st.current) && Number(st.current[3]) > 0 ? Math.round(Number(st.current[3])) : null,
    cuota_fba_30: total > 0 ? Math.round((fba / total) * 1000) / 10 : null,
    buybox_30: vendedores,
    amazon_vende: disp == null ? (st.buyBoxIsAmazon === true ? true : null) : Number(disp) === -1 ? st.buyBoxIsAmazon === true : true,
    ofertas: n(st.totalOfferCount),
    leido_at: new Date().toISOString(),
  }
}

/** El informe de Ventas y tráfico de cada cuenta y país (bb_trafico_sync) */
export interface SyncTrafico { connection_id: string; marketplace_id: string; estado: 'reposo' | 'pedido' | 'error'; report_id: string | null; pedido_at: string | null; leido_at: string | null; intentos: number }
/** Se pide una vez al día; tras un error, a las 6 h; a los 6 errores seguidos se deja (hasta que alguien lo mire) */
export const CADA_MS = 20 * 3_600_000
export const REINTENTO_MS = 6 * 3_600_000
export const MAX_INTENTOS = 6

/** ¿Toca pedir el informe de esta cuenta y país? */
export function tocaPedir(x: Pick<SyncTrafico, 'estado' | 'pedido_at' | 'leido_at' | 'intentos'> | undefined, ahora: number): boolean {
  if (!x) return true
  if (x.estado === 'pedido') return false
  if (x.estado === 'error') return x.intentos < MAX_INTENTOS && (!x.pedido_at || ahora - Date.parse(x.pedido_at) > REINTENTO_MS)
  return !x.leido_at || ahora - Date.parse(x.leido_at) > CADA_MS
}

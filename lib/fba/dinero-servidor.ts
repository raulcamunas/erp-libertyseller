/**
 * PRECIO, BENEFICIO Y COSTE MEDIOS DE CADA REFERENCIA DE UN CLIENTE (últimos 12 meses), PARA EL DINERO DE SUS ENVÍOS. SOLO SERVIDOR, SOLO AGENCIA.
 *
 * Sale de la contabilidad de Amazon del ERP (lib/ventas: las mismas cuentas, IVA, ajustes y costes que el tablero), referencia a referencia, todas las
 * cuentas de vendedor del cliente juntas. El cálculo del envío está en dinero-envio.ts.
 */
import { createServiceClient } from '@/lib/supabase/service'
import { costesDelPanel, cuentasDelPanel, filasDelPanel } from '@/lib/ventas/panel-servidor'
import { totalizar, type FilaPanel } from '@/lib/ventas/panel'
import type { DineroDeSku } from './dinero-envio'

/** La moneda de las cifras: la del mercado principal de la cuenta (las ventas de lib/ventas van en la moneda de su mercado) */
const MONEDA_DE_MERCADO: Record<string, string> = { ATVPDKIKX0DER: 'USD', A2EUQ1WTGCTBG2: 'CAD', A1AM78C64UM0Y8: 'MXN', A1F83G8C2ARO7P: 'GBP' }

const masDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

export async function dineroPorSku(clienteId: string, hoy: string): Promise<{ porSku: Record<string, DineroDeSku>; desde: string; hasta: string; cuentas: number; moneda: string }> {
  const s = createServiceClient()
  const { data, error } = await s.from('amazon_connections').select('id').eq('client_id', clienteId).eq('is_active', true)
  if (error) throw error
  const ids = new Set(((data ?? []) as Array<{ id: string }>).map((c) => c.id))
  const cuentas = (await cuentasDelPanel()).filter((c) => ids.has(c.id))
  const hasta = masDias(hoy, -1)
  const desde = masDias(hoy, -365)

  // Por SKU: sus filas de cada cuenta (cada una con su IVA) y los costes
  const grupos = new Map<string, Array<{ filas: FilaPanel[]; iva: Parameters<typeof totalizar>[1]; costes: Record<string, number> }>>()
  const coste: Record<string, number> = {}
  for (const cu of cuentas) {
    const [filas, costes] = await Promise.all([filasDelPanel(cu.id, desde, hasta), costesDelPanel(cu.id)])
    const iva = { ...cu.ajustes, pct: cu.iva, porPais: cu.ivaPorPais }
    Object.assign(coste, costes)
    const porSku = new Map<string, FilaPanel[]>()
    for (const f of filas) {
      if (!f.sku) continue
      const xs = porSku.get(f.sku) ?? []
      xs.push(f)
      porSku.set(f.sku, xs)
    }
    for (const [sku, fs] of porSku) {
      const g = grupos.get(sku) ?? []
      g.push({ filas: fs, iva, costes })
      grupos.set(sku, g)
    }
  }

  const porSku: Record<string, DineroDeSku> = {}
  for (const [sku, g] of grupos) {
    let ventas = 0
    let unidades = 0
    let neto = 0
    let conCoste = true
    for (const x of g) {
      const t = totalizar(x.filas, x.iva, x.costes)
      ventas += t.ventas
      unidades += t.unidades
      neto += t.neto
      if (!(t.cogs > 0) || t.unidadesSinCoste > 0) conCoste = false
    }
    porSku[sku] = {
      precio: unidades > 0 ? Math.round((ventas / unidades) * 100) / 100 : null,
      neto: unidades > 0 && conCoste ? Math.round((neto / unidades) * 100) / 100 : null,
      coste: coste[sku] ?? null,
    }
  }
  for (const [sku, c] of Object.entries(coste)) if (!porSku[sku]) porSku[sku] = { precio: null, neto: null, coste: c }
  const mercado = cuentas[0] ? ((cuentas[0].mercadosActivos?.length ? cuentas[0].mercadosActivos : cuentas[0].mercados)[0] ?? null) : null
  return { porSku, desde, hasta, cuentas: cuentas.length, moneda: (mercado && MONEDA_DE_MERCADO[mercado]) || 'EUR' }
}

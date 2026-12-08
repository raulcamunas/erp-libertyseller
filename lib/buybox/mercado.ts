import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { pedir, saldoKeepa, SinTokens } from '@/lib/analisis-amazon/keepa'
import { hay380 } from './servidor'
import { DOMINIO_KEEPA as DOMINIO, filaDeKeepa } from './fuentes-fba'

/**
 * BUY BOX · LO QUE DICE KEEPA DE CADA LISTING CANDIDATO A FBA (bb_mercado). SOLO SERVIDOR. Solo lee en Keepa.
 *
 * Para el estudio «Mándalo a FBA»: quién se llevó la Buy Box en los últimos 30 días y si iba por FBA (`buyBoxStats`), las caídas del ranking (≈ pedidos)
 * y el «X comprados el mes pasado» de Amazon. Cuesta 3 tokens por ASIN (1 del producto + 2 de la Buy Box), así que:
 *   · solo los candidatos de verdad: FBM con stock, coste y comisiones, sin la Buy Box o con rivales Prime; primero los de más visitas;
 *   · solo si a Keepa le sobran tokens (deja un colchón para reseñas, análisis de cuentas y nombres de rivales), 30 ASIN por pasada como mucho;
 *   · cada ASIN se renueva a los 3 días.
 * Keepa no tiene Países Bajos, Suecia, Polonia, Bélgica ni Irlanda: esos se quedan sin datos de Keepa (el estudio usa las visitas de Amazon).
 */

type Servicio = ReturnType<typeof createServiceClient>

const COLCHON = 300
const TOKENS_POR_ASIN = 3
const POR_PASADA = 30
const FRESCO_MS = 3 * 86_400_000

/** La lista de candidatos se rehace como mucho cada hora (leerla pesa) */
let candidatos: { at: number; lista: Array<{ mkt: string; asin: string }> } | null = null

async function leerCandidatos(s: Servicio): Promise<Array<{ mkt: string; asin: string }>> {
  if (candidatos && Date.now() - candidatos.at < 3_600_000) return candidatos.lista
  const { data: vigiladas } = await s.from('bb_config').select('connection_id').eq('vigilar', true)
  const ids = ((vigiladas ?? []) as Array<{ connection_id: string }>).map((c) => c.connection_id)
  const filas: Array<{ connection_id: string; marketplace_id: string; asin: string | null; buybox: string | null; competidores_prime: number | null }> = []
  for (const id of ids) {
    for (let d = 0; d < 40_000; d += 1000) {
      const { data, error } = await s.from('bb_estado').select('connection_id, marketplace_id, asin, buybox, competidores_prime')
        .eq('connection_id', id).eq('canal_nuestro', 'FBM').eq('hay_oferta', true).gt('stock', 0).not('margen_ganar', 'is', null)
        .order('marketplace_id').order('sku').range(d, d + 999)
      if (error) break
      filas.push(...((data ?? []) as typeof filas))
      if ((data ?? []).length < 1000) break
    }
  }
  const utiles = filas.filter((f) => f.asin && DOMINIO[f.marketplace_id] && (f.buybox !== 'nuestra' || Number(f.competidores_prime ?? 0) > 0))
  // Primero los de más visitas (si ya se tienen)
  const visitas = new Map<string, number>()
  for (const id of ids) {
    for (let d = 0; d < 40_000; d += 1000) {
      const { data, error } = await s.from('bb_trafico').select('marketplace_id, asin, visitas').eq('connection_id', id).order('marketplace_id').order('asin').range(d, d + 999)
      if (error) break
      for (const t of (data ?? []) as Array<{ marketplace_id: string; asin: string; visitas: number }>) visitas.set(`${t.marketplace_id}|${t.asin}`, Number(t.visitas))
      if ((data ?? []).length < 1000) break
    }
  }
  const vistos = new Set<string>()
  const lista = utiles
    .map((f) => ({ mkt: f.marketplace_id, asin: f.asin as string, v: visitas.get(`${f.marketplace_id}|${f.asin}`) ?? 0 }))
    .filter((x) => { const k = `${x.mkt}|${x.asin}`; if (vistos.has(k)) return false; vistos.add(k); return true })
    .sort((a, b) => b.v - a.v)
    .map(({ mkt, asin }) => ({ mkt, asin }))
  candidatos = { at: Date.now(), lista }
  return lista
}

export async function rellenarMercado(s: Servicio = createServiceClient()): Promise<{ pedidos: number; motivo?: string }> {
  const clave = (process.env.KEEPA_KEY ?? '').trim()
  if (!clave) return { pedidos: 0, motivo: 'sin KEEPA_KEY' }
  if (!(await hay380(s))) return { pedidos: 0, motivo: 'falta la migración 380' }
  // Los 6.000 de más visitas como mucho: de los demás no se comprobaría si están al día y se volverían a pedir
  const lista = (await leerCandidatos(s)).slice(0, 6000)
  if (lista.length === 0) return { pedidos: 0 }
  // Los que ya están frescos no se piden. Por país y de 300 en 300: sin filtrar el país, 300 ASIN en varios países pasaban de las 1.000 filas que
  // devuelve la base como mucho, los que quedaban fuera parecían caducados y se volvían a pagar en Keepa
  const frescos = new Set<string>()
  const porPais = new Map<string, string[]>()
  for (const x of lista) porPais.set(x.mkt, [...(porPais.get(x.mkt) ?? []), x.asin])
  for (const [mkt, asins] of porPais) {
    for (let i = 0; i < asins.length; i += 300) {
      const { data, error } = await s.from('bb_mercado').select('asin, leido_at').eq('marketplace_id', mkt).in('asin', asins.slice(i, i + 300))
      // Si no se puede leer qué está fresco, no se pide nada (mejor esperar que pagar dos veces)
      if (error) return { pedidos: 0, motivo: `no se pudo leer bb_mercado: ${error.message.slice(0, 120)}` }
      for (const m of (data ?? []) as Array<{ asin: string; leido_at: string }>) if (Date.now() - Date.parse(m.leido_at) < FRESCO_MS) frescos.add(`${mkt}|${m.asin}`)
    }
  }
  const pendientes = lista.filter((x) => !frescos.has(`${x.mkt}|${x.asin}`))
  if (pendientes.length === 0) return { pedidos: 0 }
  const saldo = await saldoKeepa(clave).catch(() => null)
  if (!saldo || saldo.tokens < COLCHON + TOKENS_POR_ASIN * 5) return { pedidos: 0, motivo: `Keepa con ${saldo?.tokens ?? '?'} tokens: se espera` }
  const cuantos = Math.min(POR_PASADA, Math.floor((saldo.tokens - COLCHON) / TOKENS_POR_ASIN), pendientes.length)
  const lote = pendientes.slice(0, cuantos)
  const porDominio = new Map<string, string[]>()
  for (const x of lote) porDominio.set(x.mkt, [...(porDominio.get(x.mkt) ?? []), x.asin])
  const filas: Record<string, unknown>[] = []
  try {
    for (const [mkt, asins] of porDominio) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r: any = await pedir(clave, `product?domain=${DOMINIO[mkt]}&asin=${asins.join(',')}&stats=30&buybox=1&history=0`)
      for (const p of (r?.products ?? []) as unknown[]) filas.push(filaDeKeepa(mkt, p))
    }
  } catch (e) {
    if (!(e instanceof SinTokens)) throw e
  }
  const validas = filas.filter((f) => /^[A-Z0-9]{10}$/.test(String(f.asin)))
  if (validas.length > 0) await s.from('bb_mercado').upsert(validas, { onConflict: 'marketplace_id,asin' })
  return { pedidos: validas.length }
}

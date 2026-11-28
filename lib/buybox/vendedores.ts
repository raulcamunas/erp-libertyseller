import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { pedir, saldoKeepa } from '@/lib/analisis-amazon/keepa'

/**
 * BUY BOX · EL NOMBRE DE LOS VENDEDORES RIVALES, DE KEEPA. SOLO SERVIDOR.
 *
 * La API de Amazon solo da el ID de vendedor. Keepa da el nombre de la tienda y su valoración (endpoint `seller`, hasta 100 por llamada, 1 token cada
 * uno). Se piden poco a poco desde el cron, SOLO si a Keepa le sobran tokens (deja un colchón para reseñas y análisis), y se renuevan al mes.
 * Un ID que Keepa no conoce se apunta como «sin datos» para no volver a pedirlo hasta el mes siguiente.
 */

/** El dominio de Keepa de cada tienda de Amazon. Las que Keepa no tiene (NL, SE, PL, BE, IE, TR) se preguntan en Alemania: el ID de vendedor es el mismo en Europa */
const DOMINIO: Record<string, number> = {
  ATVPDKIKX0DER: 1, A1F83G8C2ARO7P: 2, A1PA6795UKMFR9: 3, A13V1IB3VIYZZH: 4, A2EUQ1WTGCTBG2: 6, APJ6JRA9NG5V4: 8, A1RKKUPIHCS9HS: 9, A1AM78C64UM0Y8: 11,
}
const dominioDe = (mkt: string) => DOMINIO[mkt] ?? 3
const COLCHON = 150
const POR_PASADA = 60
const MES = 30 * 86_400_000

export async function rellenarNombres(): Promise<{ pedidos: number; nombres: number; motivo?: string }> {
  const clave = (process.env.KEEPA_KEY ?? '').trim()
  if (!clave) return { pedidos: 0, nombres: 0, motivo: 'sin KEEPA_KEY' }
  const s = createServiceClient()
  const { data: conocidos, error } = await s.from('bb_vendedores').select('vendedor, leido_at').limit(20_000)
  if (error) return { pedidos: 0, nombres: 0, motivo: /does not exist|schema cache/i.test(error.message) ? 'falta la migración 359' : error.message }
  const frescos = new Set(((conocidos ?? []) as Array<{ vendedor: string; leido_at: string }>).filter((v) => Date.now() - Date.parse(v.leido_at) < MES).map((v) => v.vendedor))
  const { data: rivales } = await s.from('bb_competidores').select('vendedor, marketplace_id, lecturas').order('lecturas', { ascending: false }).limit(5000)
  const pendientes = new Map<string, string>()
  for (const r of (rivales ?? []) as Array<{ vendedor: string; marketplace_id: string }>) if (!frescos.has(r.vendedor) && !pendientes.has(r.vendedor)) pendientes.set(r.vendedor, r.marketplace_id)
  if (pendientes.size === 0) return { pedidos: 0, nombres: 0 }

  const saldo = await saldoKeepa(clave).catch(() => null)
  if (!saldo || saldo.tokens < COLCHON + 10) return { pedidos: 0, nombres: 0, motivo: `Keepa con ${saldo?.tokens ?? '?'} tokens: se espera` }
  const cuantos = Math.min(POR_PASADA, saldo.tokens - COLCHON, pendientes.size)
  const lote = [...pendientes.entries()].slice(0, cuantos)
  const porDominio = new Map<number, string[]>()
  for (const [v, mkt] of lote) porDominio.set(dominioDe(mkt), [...(porDominio.get(dominioDe(mkt)) ?? []), v])

  let nombres = 0
  const filas: Record<string, unknown>[] = []
  for (const [dom, ids] of porDominio) {
    for (let i = 0; i < ids.length; i += 100) {
      const trozo = ids.slice(i, i + 100)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const r: any = await pedir(clave, `seller?domain=${dom}&seller=${trozo.join(',')}`)
      for (const id of trozo) {
        const x = r?.sellers?.[id]
        const nombre = typeof x?.sellerName === 'string' && x.sellerName.trim() ? x.sellerName.trim().slice(0, 160) : null
        if (nombre) nombres++
        // Keepa da la valoración en % (0–100) del último año; la última de la serie
        const rating = Array.isArray(x?.ratings) ? x.ratings[x.ratings.length - 1] : x?.currentRating
        const count = Array.isArray(x?.ratingCount) ? x.ratingCount[x.ratingCount.length - 1] : x?.currentRatingCount
        filas.push({ vendedor: id, nombre, valoracion: Number.isFinite(Number(rating)) && Number(rating) >= 0 ? Number(rating) : null, valoraciones: Number.isFinite(Number(count)) && Number(count) >= 0 ? Math.round(Number(count)) : null, dominio: dom, sin_datos: !nombre, leido_at: new Date().toISOString() })
      }
    }
  }
  if (filas.length > 0) await s.from('bb_vendedores').upsert(filas, { onConflict: 'vendedor' })
  return { pedidos: filas.length, nombres }
}

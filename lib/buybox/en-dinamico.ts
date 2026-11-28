import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * BUY BOX · QUÉ PRECIOS LLEVA EL MOTOR DE BUY BOX. SOLO SERVIDOR.
 *
 * Los otros motores que escriben precios en Amazon (Shoplamp y Entrais) se saltan estos SKU y países: si no, cada uno pondría el suyo y se pisarían
 * en cada pasada. Clave `${marketplaceId}|${sku}`. Si la tabla no existe todavía (migración 358 sin lanzar) o falla la lectura, el conjunto sale vacío
 * y todo sigue como antes.
 */
export async function preciosEnDinamico(connectionId: string): Promise<Set<string>> {
  const out = new Set<string>()
  try {
    const s = createServiceClient()
    for (let d = 0; d < 50_000; d += 1000) {
      const { data, error } = await s.from('bb_productos').select('marketplace_id, sku').eq('connection_id', connectionId).eq('dinamico', true).order('marketplace_id').order('sku').range(d, d + 999)
      if (error) return out
      for (const r of (data ?? []) as Array<{ marketplace_id: string; sku: string }>) out.add(`${r.marketplace_id}|${r.sku}`)
      if ((data ?? []).length < 1000) break
    }
  } catch {
    // sin la tabla, nada que saltar
  }
  return out
}

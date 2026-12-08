import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * BUY BOX · QUÉ PRECIOS LLEVA EL MOTOR DE BUY BOX. SOLO SERVIDOR.
 *
 * Los otros motores que escriben precios en Amazon (Shoplamp y Entrais) se saltan estos SKU y países: si no, cada uno pondría el suyo y se pisarían
 * en cada pasada. Clave `${marketplaceId}|${sku}`. Si la tabla no existe todavía (migración 358 sin lanzar), el conjunto sale vacío y todo sigue como
 * antes.
 * BLINDAJE (8 dic 2026): si la lectura FALLA (la base no responde, a media paginación…) devuelve null = «no se sabe». Antes salía vacío (o a medias)
 * y el otro motor habría escrito encima de los precios que lleva la Buy Box. Con null, quien llama no manda precios en esa pasada.
 */
export async function preciosEnDinamico(connectionId: string): Promise<Set<string> | null> {
  const out = new Set<string>()
  try {
    const s = createServiceClient()
    for (let d = 0; d < 50_000; d += 1000) {
      const { data, error } = await s.from('bb_productos').select('marketplace_id, sku').eq('connection_id', connectionId).eq('dinamico', true).order('marketplace_id').order('sku').range(d, d + 999)
      if (error) return /does not exist|schema cache|42P01/i.test(`${error.code ?? ''} ${error.message}`) ? out : null
      for (const r of (data ?? []) as Array<{ marketplace_id: string; sku: string }>) out.add(`${r.marketplace_id}|${r.sku}`)
      if ((data ?? []).length < 1000) break
    }
  } catch {
    return null
  }
  return out
}

export const NO_SE_SABE_DINAMICO = 'No se ha podido leer qué precios lleva el motor de Buy Box (la base no ha respondido): no se manda ningún precio en esta pasada para no pisarlos. Se reintenta en la siguiente.'

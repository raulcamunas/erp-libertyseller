import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { createServiceClient } from '@/lib/supabase/service'
import { conexionDelCliente, guardarProductos, validarCambios } from '@/lib/buybox/datos'

/**
 * BUY BOX · cambiar productos: el dinámico, la estrategia, el suelo, el techo, el margen o el coste. De UNO, de una lista, de una MARCA o de TODOS
 * los de una cuenta (y de un país si se dice). Encender el dinámico adelanta la lectura para que el motor actúe en el próximo minuto.
 *   POST { cliente, connectionId, items?: [{ mkt, sku }], marca?, todos?, mkt?, cambios: {…} }
 */
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const sesion = await requireAppDeCuentas('buybox')
  if (sesion instanceof NextResponse) return sesion
  const b = (await request.json().catch(() => null)) as { cliente?: string; connectionId?: string; items?: Array<{ mkt: string; sku: string }>; marca?: string; todos?: boolean; mkt?: string; cambios?: Record<string, unknown> } | null
  if (!b?.cliente || !b.connectionId || !b.cambios) return fail(400, 'Faltan datos')
  const s = createServiceClient()
  if (!(await conexionDelCliente(s, b.cliente, b.connectionId))) return fail(403, 'Esa cuenta no es de este cliente')
  const cambios = validarCambios(b.cambios)
  if (typeof cambios === 'string') return fail(400, cambios)

  let items = (b.items ?? []).filter((i) => i && typeof i.sku === 'string' && typeof i.mkt === 'string').slice(0, 20_000)
  if (b.marca || b.todos) {
    // Por marca o todos: los que el motor ya vigila (bb_estado), del país si se pide
    const consulta = () => {
      const q = s.from('bb_estado').select('marketplace_id, sku').eq('connection_id', b.connectionId as string)
      return b.mkt ? q.eq('marketplace_id', b.mkt) : q
    }
    const todos: Array<{ marketplace_id: string; sku: string }> = []
    for (let d = 0; d < 50_000; d += 1000) {
      const { data, error } = await consulta().order('marketplace_id').order('sku').range(d, d + 999)
      if (error) return fail(500, error.message)
      todos.push(...((data ?? []) as Array<{ marketplace_id: string; sku: string }>))
      if ((data ?? []).length < 1000) break
    }
    let lista = todos
    if (b.marca) {
      const skus = [...new Set(todos.map((t) => t.sku))]
      const deMarca = new Set<string>()
      for (let i = 0; i < skus.length; i += 300) {
        const { data } = await s.from('amazon_listings').select('sku').eq('connection_id', b.connectionId).eq('marca', b.marca).in('sku', skus.slice(i, i + 300))
        for (const r of (data ?? []) as Array<{ sku: string }>) deMarca.add(r.sku)
      }
      lista = todos.filter((t) => deMarca.has(t.sku))
    }
    items = lista.map((t) => ({ mkt: t.marketplace_id, sku: t.sku }))
  }
  if (items.length === 0) return fail(400, 'No hay ningún producto al que aplicarlo')
  try {
    const n = await guardarProductos(b.connectionId, items, cambios, sesion.userId)
    return NextResponse.json({ ok: true, productos: n })
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'No se ha podido guardar')
  }
}

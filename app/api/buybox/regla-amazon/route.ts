import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { createServiceClient } from '@/lib/supabase/service'
import { conexionDelCliente } from '@/lib/buybox/datos'
import { devolverAAmazon, pasarAlMotor } from '@/lib/buybox/regla-amazon'

/**
 * BUY BOX · EL PRECIO AUTOMÁTICO DE AMAZON DE UNOS PRODUCTOS (migración 381).
 *   POST { cliente, connectionId, items: [{ mkt, sku }], accion: 'quitar' | 'devolver' }
 *   · quitar   → se lo quita a Amazon, comprueba que lo ha quitado y enciende el dinámico (lo que tarde más, lo termina el cron)
 *   · devolver → apaga el dinámico y lo vuelve a meter en la regla de Amazon que tenía
 * Devuelve { resultados: [{ mkt, sku, estado: 'hecho' | 'verificando' | 'error', texto }] }
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: NextRequest) {
  const sesion = await requireAppDeCuentas('buybox')
  if (sesion instanceof NextResponse) return sesion
  const b = (await request.json().catch(() => null)) as { cliente?: string; connectionId?: string; items?: Array<{ mkt: string; sku: string }>; accion?: string } | null
  if (!b?.cliente || !b.connectionId || (b.accion !== 'quitar' && b.accion !== 'devolver')) return fail(400, 'Faltan datos')
  const items = (b.items ?? []).filter((i) => i && typeof i.sku === 'string' && typeof i.mkt === 'string').slice(0, 100)
  if (items.length === 0) return fail(400, 'No hay ningún producto')
  const s = createServiceClient()
  if (!(await conexionDelCliente(s, b.cliente, b.connectionId))) return fail(403, 'Esa cuenta no es de este cliente')
  try {
    const resultados = b.accion === 'quitar'
      // Uno solo: se espera hasta ~25 s a que Amazon lo confirme (suele bastar); muchos, poco (el resto lo confirma el cron)
      ? await pasarAlMotor(b.connectionId, items, sesion.userId, items.length === 1 ? 25_000 : 8_000)
      : await devolverAAmazon(b.connectionId, items, sesion.userId)
    return NextResponse.json({ ok: true, resultados })
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'No se ha podido hacer')
  }
}

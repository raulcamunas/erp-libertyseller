import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { createServiceClient } from '@/lib/supabase/service'
import { conexionDelCliente, olvidarMemo } from '@/lib/buybox/datos'
import { pasadaDeCuenta } from '@/lib/buybox/servidor'

/**
 * BUY BOX · «Leer ahora»: una pasada de la cuenta sin esperar al minuto (los productos que se pidan o, sin lista, lo que toque). Actúa igual que el cron:
 * en los productos con el dinámico encendido y el motor en «activo», CAMBIA PRECIOS. Hasta 50 s.
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 90

export async function POST(request: NextRequest) {
  const sesion = await requireAppDeCuentas('buybox')
  if (sesion instanceof NextResponse) return sesion
  const b = (await request.json().catch(() => null)) as { cliente?: string; connectionId?: string; skus?: string[] } | null
  if (!b?.cliente || !b.connectionId) return fail(400, 'Faltan datos')
  if (!(await conexionDelCliente(createServiceClient(), b.cliente, b.connectionId))) return fail(403, 'Esa cuenta no es de este cliente')
  try {
    const r = await pasadaDeCuenta(b.connectionId, { presupuestoMs: 50_000, forzar: true, skus: b.skus?.slice(0, 200) })
    if (r.ocupada) return fail(409, 'El motor está leyendo esta cuenta ahora mismo. Espera unos segundos y vuelve a probar')
    olvidarMemo()
    return NextResponse.json({ ok: true, ...r })
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'No se ha podido leer')
  }
}

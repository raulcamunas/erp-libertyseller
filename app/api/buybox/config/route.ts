import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { createServiceClient } from '@/lib/supabase/service'
import { conexionDelCliente, guardarConfig } from '@/lib/buybox/datos'
import { sembrar, mercadosDe, leerConfig } from '@/lib/buybox/servidor'

/** BUY BOX · la configuración del motor de una cuenta. Al encender «vigilar», se siembran ya sus productos con stock */
export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const sesion = await requireAppDeCuentas('buybox')
  if (sesion instanceof NextResponse) return sesion
  const b = (await request.json().catch(() => null)) as { cliente?: string; connectionId?: string; cambios?: Record<string, unknown> } | null
  if (!b?.cliente || !b.connectionId || !b.cambios) return fail(400, 'Faltan datos')
  const s = createServiceClient()
  if (!(await conexionDelCliente(s, b.cliente, b.connectionId))) return fail(403, 'Esa cuenta no es de este cliente')
  try {
    const error = await guardarConfig(b.connectionId, b.cambios, sesion.userId)
    if (error) return fail(400, error)
    if (b.cambios.vigilar === true || 'mercados' in b.cambios) {
      const cfg = await leerConfig(b.connectionId, s)
      await sembrar(s, b.connectionId, await mercadosDe(s, b.connectionId, cfg), true)
    }
    return NextResponse.json({ ok: true })
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'No se ha podido guardar')
  }
}

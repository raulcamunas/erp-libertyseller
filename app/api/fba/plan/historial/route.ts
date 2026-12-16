import { NextResponse, type NextRequest } from 'next/server'
import { UUID, errorResponse, fail } from '@/lib/amazon/api'
import { requireFbaAccess } from '@/lib/fba/acceso'
import { tendenciaDePasadas } from '@/lib/fba/como-vamos'
import { diaEnEspana } from '@/lib/fba/fechas'
import { sumarDias } from '@/lib/fba/planificador'
import { faltaLaTabla } from '@/lib/fba/planificacion'
import type { ResumenPlan } from '@/lib/fba/plan-tipos'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * GET /api/fba/plan/historial?cliente=<uuid>&dias=60 — la foto diaria del plan de un cliente (agotados con ventas, roturas a 14 días,
 * € en riesgo), para la gráfica de «Cómo vamos». Solo el resumen de cada pasada, nunca las líneas: pesa poco. Solo la agencia.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  try {
    const p = request.nextUrl.searchParams
    const clienteId = p.get('cliente') ?? ''
    if (!UUID.test(clienteId)) return fail(400, 'Hay que decir de qué cliente')
    const sesion = await requireFbaAccess('ver', clienteId)
    if (sesion instanceof NextResponse) return sesion
    if (sesion.actor !== 'agencia') return fail(403, 'Solo la agencia')
    const dias = Math.min(120, Math.max(7, Number(p.get('dias')) || 60))
    const desde = sumarDias(diaEnEspana(), -dias)

    const { data, error } = await createServiceClient()
      .from('fba_plan_pasadas')
      .select('hoy, resumen, calculado_at')
      .eq('client_id', clienteId)
      .gte('hoy', desde)
      .order('calculado_at', { ascending: true })
      .limit(400)
    if (error && faltaLaTabla(error)) return NextResponse.json({ puntos: [] }, { headers: { 'Cache-Control': 'no-store' } })
    if (error) throw error
    const puntos = tendenciaDePasadas((data ?? []) as Array<{ hoy: string; resumen: Partial<ResumenPlan> | null }>)
    return NextResponse.json({ puntos }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return errorResponse(e, 'historial del plan')
  }
}

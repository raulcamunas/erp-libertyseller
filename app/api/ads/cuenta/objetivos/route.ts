import { NextResponse, type NextRequest } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { fail } from '@/lib/amazon/api'
import { abrirCuenta, errorDeRuta } from '@/lib/ads/ruta'

/**
 * LAS CIFRAS DE CADA KEYWORD, ASIN O CLÁUSULA DE LA AUTOMÁTICA, DÍA A DÍA (Marketing Test, diseño de baldosas). SOLO LECTURA: sale de `ads_objetivos_diario`, que el proceso
 * de cada 3 h llena con el informe spTargeting. No pregunta nada a Amazon (la puja y el estado en vivo los da /api/ads/cuenta/segmentaciones al abrir una campaña).
 *
 *   GET ?perfilId=&campaignIds=<id,id,…>&desde=AAAA-MM-DD   → { filas: [{ fecha, objetivo_id, campaign_id, ad_group_id, texto, coincidencia, tipo, impresiones, clics, gasto, ventas, pedidos, unidades }] }
 *
 * Hasta 30 campañas por llamada (las de un producto o la que se abre) y 40.000 filas.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const ID = /^\d{1,20}$/
const FECHA = /^\d{4}-\d{2}-\d{2}$/

export async function GET(request: NextRequest) {
  try {
    const p = request.nextUrl.searchParams
    const a = await abrirCuenta(p.get('perfilId'))
    if (a instanceof NextResponse) return a
    const ids = [...new Set((p.get('campaignIds') ?? '').split(',').map((s) => s.trim()).filter((s) => ID.test(s)))].slice(0, 30)
    if (!ids.length) return fail(400, 'Faltan las campañas.')
    const desde = p.get('desde') ?? ''
    if (!FECHA.test(desde)) return fail(400, 'Falta la fecha de inicio.')

    const s = createServiceClient()
    const filas: Array<Record<string, unknown>> = []
    for (let d = 0; d < 40_000; d += 1000) {
      const { data, error } = await s
        .from('ads_objetivos_diario')
        .select('fecha, objetivo_id, campaign_id, ad_group_id, texto, coincidencia, tipo, impresiones, clics, gasto, ventas, pedidos, unidades')
        .eq('perfil_id', a.cuenta.id)
        .in('campaign_id', ids)
        .gte('fecha', desde)
        .order('fecha', { ascending: true })
        .order('objetivo_id', { ascending: true })
        .range(d, d + 999)
      if (error) {
        if (isMissingSchema(error)) return NextResponse.json({ filas: [] })
        throw error
      }
      filas.push(...((data ?? []) as Array<Record<string, unknown>>))
      if (!data || data.length < 1000) break
    }
    return NextResponse.json({ filas })
  } catch (error) {
    return errorDeRuta(error, 'Ads: cifras de las segmentaciones por día')
  }
}

import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { periodosDe, periodosDelRango, rangoValido } from '@/lib/ads/rendimiento'
import { abrirCuenta, errorDeRuta } from '@/lib/ads/ruta'
import { detalleSbSd } from '@/lib/ads/sbsd-sincronizar'

/**
 * LAS PALABRAS CLAVE O SEGMENTACIONES DE UNA CAMPAÑA DE BRANDS O DISPLAY, y en Brands sus términos de búsqueda (fase 1, solo lectura).
 *
 *   GET ?perfilId=&campaignId=&producto=sb|sd&dias=7|14|30 (o &desde=&hasta=) → {periodo, objetivos, terminos, aviso}
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams
    const a = await abrirCuenta(q.get('perfilId'))
    if (a instanceof NextResponse) return a
    const campaignId = q.get('campaignId') ?? ''
    if (!/^\d{1,30}$/.test(campaignId)) return fail(400, 'Falta la campaña.')
    const producto = q.get('producto')
    if (producto !== 'sb' && producto !== 'sd') return fail(400, 'El tipo de campaña tiene que ser Brands o Display.')
    const hoy = new Date().toISOString().slice(0, 10)
    const conRango = q.has('desde') || q.has('hasta')
    const rango = conRango ? rangoValido(q.get('desde'), q.get('hasta'), hoy) : null
    if (conRango && !rango) return fail(400, 'Las fechas del periodo no son válidas.')
    const dias = Number(q.get('dias'))
    if (!rango && ![7, 14, 30].includes(dias)) return fail(400, 'El periodo tiene que ser de 7, 14 o 30 días.')
    const periodo = rango ? periodosDelRango(rango).actual : periodosDe(hoy, dias).actual
    return NextResponse.json(await detalleSbSd({ id: a.cuenta.id, conexionId: a.cuenta.conexionId, profileId: a.cuenta.profileId }, campaignId, producto, periodo))
  } catch (error) {
    return errorDeRuta(error, 'Ads: leer una campaña de Brands o Display')
  }
}

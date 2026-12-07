import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { rangoValido } from '@/lib/ads/rendimiento'
import { abrirCuenta, errorDeRuta } from '@/lib/ads/ruta'
import { avanzarSbSd, campanasSbSdEnVivo, leerGuardadoSbSd, type CampanaSbSd } from '@/lib/ads/sbsd-sincronizar'

/**
 * SPONSORED BRANDS Y SPONSORED DISPLAY DE UNA CUENTA (fase 1, solo lectura; lib/ads/sbsd-sincronizar.ts). Quien lleva cuentas (como el resto de Marketing Test).
 *
 *   GET  ?perfilId=&dias=7|14|30 (o &desde=&hasta=) [&vivo=0] → {sinMigracion, hayDatos, sincronizando, actualizadoAt, error, periodos, actual, anterior, campanas, avisos}
 *        `campanas`: la lista en vivo de Amazon (estado y presupuesto de ahora) más las que solo salen en los informes. Con vivo=0 no se pide a Amazon (el sondeo).
 *   POST {perfilId, accion:'actualizar'} → pide los informes ya, sin esperar a las 3 horas
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams
    const a = await abrirCuenta(q.get('perfilId'))
    if (a instanceof NextResponse) return a
    const conRango = q.has('desde') || q.has('hasta')
    const rango = conRango ? rangoValido(q.get('desde'), q.get('hasta'), new Date().toISOString().slice(0, 10)) : null
    if (conRango && !rango) return fail(400, 'Las fechas del periodo no son válidas (desde antes que hasta, y como tarde ayer).')
    const dias = rango ? 0 : Number(q.get('dias'))
    if (!rango && ![7, 14, 30].includes(dias)) return fail(400, 'El periodo tiene que ser de 7, 14 o 30 días.')
    const conVivo = q.get('vivo') !== '0'

    let guardado = await leerGuardadoSbSd(a.cuenta.id, dias, rango)
    if (guardado.sinMigracion) return NextResponse.json({ ...guardado, campanas: [], avisos: [] })
    // La primera vez de la cuenta: un paso de la lectura desde aquí (después la lleva el proceso de fondo)
    if (!guardado.hayDatos && !guardado.sincronizando && !guardado.error) {
      await avanzarSbSd({ id: a.cuenta.id, conexionId: a.cuenta.conexionId, profileId: a.cuenta.profileId }).catch(() => undefined)
      guardado = await leerGuardadoSbSd(a.cuenta.id, dias, rango)
    }

    const vivo = conVivo ? await campanasSbSdEnVivo(a.cuenta.conexionId, a.cuenta.profileId) : { campanas: [], avisos: [] }
    // Las que salen en los informes y no en la lista en vivo (lista fallida, o archivadas): con su último estado y presupuesto conocidos
    const porId = new Map<string, CampanaSbSd>(vivo.campanas.map((c) => [c.campaignId, c]))
    const filas = [...guardado.anterior, ...guardado.actual].sort((x, y) => x.fecha.localeCompare(y.fecha))
    const enVivo = new Set(vivo.campanas.map((c) => c.campaignId))
    // En orden de fecha: se queda la última fila de cada campaña
    for (const f of filas) if (!enVivo.has(f.campaignId)) porId.set(f.campaignId, { campaignId: f.campaignId, nombre: f.nombre, producto: f.producto, estado: f.estado, presupuesto: f.presupuesto })
    return NextResponse.json({ ...guardado, campanas: [...porId.values()], avisos: vivo.avisos })
  } catch (error) {
    return errorDeRuta(error, 'Ads: leer Brands y Display')
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { perfilId?: unknown; accion?: unknown }
    const a = await abrirCuenta(body.perfilId)
    if (a instanceof NextResponse) return a
    if (body.accion !== 'actualizar') return fail(400, 'Acción desconocida.')
    const r = await avanzarSbSd({ id: a.cuenta.id, conexionId: a.cuenta.conexionId, profileId: a.cuenta.profileId }, { forzar: true })
    return NextResponse.json({ ok: true, accion: r.accion, detalle: r.detalle ?? null })
  } catch (error) {
    return errorDeRuta(error, 'Ads: actualizar Brands y Display')
  }
}

import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { avanzarSeo, leerEstadoSeo } from '@/lib/seo/lectura'
import { cambiosAplicados, consultasDelAnterior, consultasGuardadas, evolucionDeCuenta, fichasGuardadas, periodosMostrados, preciosDeListings, productosSeguidos } from '@/lib/seo/datos'
import { abrirCuentaSeo, errorDeRutaSeo } from '@/lib/seo/ruta'
import { decisionesDeBusquedas } from '@/lib/seo/ajenas-servidor'
import { ajenasGuardadasDeLaCuenta } from '@/lib/seo/analisis-ia-servidor'

/**
 * SEO TEST · TODO LO DE UNA CUENTA Y PAÍS. Solo administradores. Solo LEE de Amazon.
 *
 *   GET  ?cuenta=connectionId~marketplaceId   → estado de la lectura (y del acceso a Brand Analytics), productos seguidos, búsquedas del último mes y semana, y fichas; con la migración 299,
 *                                              también la evolución de cada producto y las búsquedas del periodo anterior (para comparar). Además, el precio de cada producto en el catálogo
 *                                              (para descartar búsquedas que compran a otro precio), los cambios de ficha aplicados (la ventana de 30 días del SOP) y, con la migración 333, las
 *                                              búsquedas marcadas a mano como «No es nuestro producto» / «Sí es nuestro». El periodo que se enseña
 *                                              (`lectura.periodoMostrado`) es el que la lectura dio por terminado, no el más alto de la tabla: así no sale una semana a medias.
 *                                              `lectura.asinsSinBa`: los ASIN para los que Amazon no da Brand Analytics (migración 332; [] sin ella)
 *   POST {cuenta, accion: 'actualizar'}         → vuelve a leer ya (fichas e informe), sin esperar al proceso de fondo
 *
 * Cada GET da también UN paso de la lectura (como Marketing Test): la pantalla no depende de que el proceso de fondo haya pasado justo ahora.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  try {
    const a = await abrirCuentaSeo(request.nextUrl.searchParams.get('cuenta'))
    if (a instanceof NextResponse) return a
    const c = { connectionId: a.connectionId, marketplaceId: a.marketplaceId }
    await avanzarSeo(c).catch((e) => console.error('SEO: paso de lectura desde la pantalla:', e instanceof Error ? e.message : e))
    // El periodo que se enseña se calcula una vez y vale para las búsquedas y para su anterior
    const mostrados = await periodosMostrados(c.connectionId, c.marketplaceId)
    const [estado, productos, mes, semana, fichas, evolucion, mesAnterior, semanaAnterior] = await Promise.all([
      leerEstadoSeo(c),
      productosSeguidos(c.connectionId, c.marketplaceId),
      consultasGuardadas(c.connectionId, c.marketplaceId, 'MONTH', mostrados.MONTH),
      consultasGuardadas(c.connectionId, c.marketplaceId, 'WEEK', mostrados.WEEK),
      fichasGuardadas(c.connectionId, c.marketplaceId),
      evolucionDeCuenta(c.connectionId, c.marketplaceId),
      consultasDelAnterior(c.connectionId, c.marketplaceId, 'MONTH', mostrados.MONTH),
      consultasDelAnterior(c.connectionId, c.marketplaceId, 'WEEK', mostrados.WEEK),
    ])
    // Lo de apoyo no tumba la pantalla: sin precio se estima con Brand Analytics y sin cambios no hay ventana que vigilar
    const asins = productos.map((p) => p.asin)
    const [precios, cambios, decisiones, ajenasIa] = await Promise.all([
      preciosDeListings(c.connectionId, c.marketplaceId, asins).catch((e) => (console.error('SEO: precios:', e instanceof Error ? e.message : e), {})),
      cambiosAplicados(c.connectionId, c.marketplaceId).catch((e) => (console.error('SEO: cambios aplicados:', e instanceof Error ? e.message : e), [])),
      decisionesDeBusquedas(c.connectionId, c.marketplaceId).catch((e) => (console.error('SEO: búsquedas decididas:', e instanceof Error ? e.message : e), { ajenas: [], nuestras: [], disponible: false })),
      // Las ajenas del análisis con IA guardado de cada producto: la nota de las tarjetas es así la misma que la del editor
      ajenasGuardadasDeLaCuenta(c).catch((e) => (console.error('SEO: ajenas del análisis con IA:', e instanceof Error ? e.message : e), {} as Record<string, string[]>)),
    ])
    return NextResponse.json({
      lectura: {
        acceso: estado?.acceso ?? 'desconocido',
        error: estado?.error ?? null,
        sincronizando: estado?.estado === 'esperando',
        periodoEnCurso: estado?.estado === 'esperando' ? estado.periodo : null,
        fichaLeidaAt: estado?.ficha_leida_at ?? null,
        mesOk: estado?.mes_ok ?? null,
        semanaOk: estado?.semana_ok ?? null,
        mejoras: Boolean(estado?.mejoras),
        competenciaOk: estado?.top_ok ?? null,
        competenciaError: estado?.top_error ?? null,
        competenciaEnCurso: Boolean(estado?.top_report_id),
        periodosLeidos: estado?.periodos_leidos?.length ?? 0,
        periodoMostrado: { WEEK: mostrados.WEEK, MONTH: mostrados.MONTH },
        asinsSinBa: mostrados.asinsSinBa,
      },
      productos,
      consultas: { MONTH: mes, WEEK: semana },
      anteriores: { MONTH: mesAnterior, WEEK: semanaAnterior },
      evolucion,
      fichas,
      precios,
      cambios,
      decisiones,
      ajenasIa,
    })
  } catch (error) {
    return errorDeRutaSeo(error, 'SEO: leer la cuenta')
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { cuenta?: unknown; accion?: unknown }
    const a = await abrirCuentaSeo(body.cuenta)
    if (a instanceof NextResponse) return a
    if (body.accion !== 'actualizar') return fail(400, 'Acción desconocida.')
    const r = await avanzarSeo({ connectionId: a.connectionId, marketplaceId: a.marketplaceId }, { forzar: true })
    return NextResponse.json({ ok: true, paso: r })
  } catch (error) {
    return errorDeRutaSeo(error, 'SEO: actualizar la cuenta')
  }
}

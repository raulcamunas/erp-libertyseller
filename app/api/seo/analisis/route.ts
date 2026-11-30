import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { analisisGuardado, analizarProducto, FaltaMigracion370, revisarPalabras } from '@/lib/seo/analisis-ia-servidor'
import { abrirCuentaSeo, errorDeRutaSeo } from '@/lib/seo/ruta'

/**
 * EL ANÁLISIS CON IA DE UN PRODUCTO (migración 370; lib/seo/analisis-ia*.ts).
 *   GET  ?cuenta&asin → el guardado (o null) y si la migración está.
 *   POST { cuenta, asin, accion: 'analizar', forzar? } → lo hace (o devuelve el guardado si sigue valiendo).
 *   POST { cuenta, asin, accion: 'palabras', palabras: [...] } → el color de palabras nuevas escritas en el editor.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

const ASIN = /^[A-Z0-9]{10}$/

export async function GET(request: NextRequest) {
  try {
    const a = await abrirCuentaSeo(request.nextUrl.searchParams.get('cuenta'))
    if (a instanceof NextResponse) return a
    const asin = (request.nextUrl.searchParams.get('asin') ?? '').trim().toUpperCase()
    if (!ASIN.test(asin)) return fail(400, 'Falta el ASIN.')
    return NextResponse.json(await analisisGuardado({ connectionId: a.connectionId, marketplaceId: a.marketplaceId }, asin))
  } catch (error) {
    return errorDeRutaSeo(error, 'SEO: leer el análisis con IA')
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { cuenta?: unknown; asin?: unknown; accion?: unknown; forzar?: unknown; palabras?: unknown }
    const a = await abrirCuentaSeo(body.cuenta)
    if (a instanceof NextResponse) return a
    const asin = typeof body.asin === 'string' ? body.asin.trim().toUpperCase() : ''
    if (!ASIN.test(asin)) return fail(400, 'Falta el ASIN.')
    const c = { connectionId: a.connectionId, marketplaceId: a.marketplaceId }
    if (body.accion === 'analizar') return NextResponse.json(await analizarProducto(c, asin, { forzar: body.forzar === true }))
    if (body.accion === 'palabras') {
      const palabras = Array.isArray(body.palabras) ? body.palabras.filter((p): p is string => typeof p === 'string') : []
      return NextResponse.json({ palabras: await revisarPalabras(c, asin, palabras) })
    }
    return fail(400, 'Acción desconocida.')
  } catch (error) {
    if (error instanceof FaltaMigracion370) return fail(409, error.message)
    if (error instanceof Error && !('humanMessage' in error) && /IA|ficha/.test(error.message)) return fail(400, error.message)
    return errorDeRutaSeo(error, 'SEO: análisis con IA')
  }
}

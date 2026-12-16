import { APP_ENTRAIS_PCC, requireCasilla } from '@/lib/usuarios/acceso-por-casilla'
import { NextResponse, type NextRequest } from 'next/server'
import { fail, errorResponse } from '@/lib/amazon/api'
import { EntraisError } from '@/lib/entrais/api'
import { eanValido, erroresDeOferta, limpiarEan, type OfertaParaSubir } from '@/lib/pccomponentes/datos'
import { MiraklError, buscarProductosPorEan, faltaConfigurarPcc, leerErroresDeImportacion, leerImportacion, leerTodasLasOfertas, OfertasLeyendose, releerOfertas, subirOfertas } from '@/lib/pccomponentes/mirakl'
import { buscarProductos, productosDelProveedor } from '@/lib/pccomponentes/proveedor'

/**
 * ENTRAIS · PCCOMPONENTES: LAS LLAMADAS DE LA PANTALLA. SOLO ADMIN.
 *
 *   GET  ?accion=ofertas[&fresco=1]    todas las ofertas de la tienda (se guardan un minuto: PcComponentes admite muy pocas lecturas de esta lista)
 *   GET  ?accion=proveedor&q=…         busca un producto en la API del proveedor (código, EAN, referencia o texto)
 *   GET  ?accion=producto&ean=…        ¿existe ese EAN en el catálogo de PcComponentes? ¿y la tienda ya lo oferta?
 *   GET  ?accion=importacion&id=…      cómo va una subida de ofertas y, si falló alguna línea, por qué
 *   POST { ofertas, confirmacion }     sube ofertas (solo las de prueba: hasta 5). ÚNICA que escribe en la tienda
 *
 * Solo administradores: aquí se usa la clave de API de la tienda de un cliente y se pueden publicar ofertas con pedidos reales.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

const MAX_OFERTAS_POR_SUBIDA = 5

function problema(error: unknown, contexto: string): NextResponse {
  const codigo = (e: number | undefined) => (e !== undefined && e >= 400 && e < 600 ? e : 502)
  if (error instanceof MiraklError) return fail(codigo(error.estado), error.cuerpo && error.estado !== 429 ? `${error.message}: ${error.cuerpo.slice(0, 200)}` : error.message)
  if (error instanceof EntraisError) return fail(codigo(error.estado), error.message)
  return errorResponse(error, contexto)
}

export async function GET(request: NextRequest) {
  try {
    const sesion = await requireCasilla([APP_ENTRAIS_PCC])
    if (sesion instanceof NextResponse) return sesion
    const falta = faltaConfigurarPcc()
    if (falta) return fail(503, falta)
    const q = request.nextUrl.searchParams
    const accion = q.get('accion')

    if (accion === 'ofertas') {
      // Nunca lee la lista en directo (PcComponentes corta a las pocas páginas): lo guardado al momento y, si toca, se relee por detrás (lib/pccomponentes/mirakl.ts)
      try {
        const lectura = q.get('fresco') === '1' ? releerOfertas() : await leerTodasLasOfertas()
        return NextResponse.json({ ofertas: lectura.ofertas, total: lectura.total, deCache: lectura.deCache === true, edadSegundos: lectura.edadSegundos ?? 0, releyendo: lectura.releyendo === true })
      } catch (e) {
        if (e instanceof OfertasLeyendose) return NextResponse.json({ leyendo: true, mensaje: e.message }, { status: 202 })
        throw e
      }
    }

    if (accion === 'proveedor') {
      const lectura = await productosDelProveedor()
      return NextResponse.json({ resultados: buscarProductos(lectura.productos, q.get('q') ?? ''), deCache: lectura.deCache, edadMin: lectura.edadMin, llamadasQueQuedan: lectura.llamadasQueQuedan })
    }

    if (accion === 'producto') {
      const ean = limpiarEan(q.get('ean'))
      if (!ean) return fail(400, 'Ese EAN no es válido (8, 12, 13 o 14 cifras con su dígito de control)')
      const [catalogo, ofertas] = await Promise.all([buscarProductosPorEan([ean]), leerTodasLasOfertas().catch((e) => (e instanceof OfertasLeyendose ? null : Promise.reject(e)))])
      return NextResponse.json({ ean, enCatalogo: catalogo.get(ean) ?? null, nuestraOferta: ofertas?.ofertas.find((o) => o.ean === ean) ?? null, ofertasLeyendose: ofertas === null })
    }

    if (accion === 'importacion') {
      const id = q.get('id') ?? ''
      const importacion = await leerImportacion(id)
      const errores = importacion.terminada && importacion.lineasConError > 0 ? await leerErroresDeImportacion(id) : ''
      return NextResponse.json({ importacion, errores })
    }

    return fail(400, 'Esa acción no existe')
  } catch (error) {
    return problema(error, 'No se ha podido hablar con PcComponentes')
  }
}

export async function POST(request: NextRequest) {
  try {
    const sesion = await requireCasilla([APP_ENTRAIS_PCC])
    if (sesion instanceof NextResponse) return sesion
    const falta = faltaConfigurarPcc()
    if (falta) return fail(503, falta)

    const cuerpo = (await request.json().catch(() => null)) as { ofertas?: unknown; confirmacion?: unknown } | null
    if (!cuerpo || !Array.isArray(cuerpo.ofertas) || cuerpo.ofertas.length === 0) return fail(400, 'No hay ninguna oferta que subir')
    if (cuerpo.ofertas.length > MAX_OFERTAS_POR_SUBIDA) return fail(400, `Desde aquí se suben como mucho ${MAX_OFERTAS_POR_SUBIDA} ofertas de prueba de una vez`)

    const ofertas: OfertaParaSubir[] = []
    for (const crudo of cuerpo.ofertas as Array<Record<string, unknown>>) {
      const ean = limpiarEan(crudo.ean) ?? String(crudo.ean ?? '')
      const o: OfertaParaSubir = {
        sku: String(crudo.sku ?? '').trim(),
        ean,
        precio: Number(crudo.precio),
        cantidad: Number(crudo.cantidad),
        plazoEnvioDias: crudo.plazoEnvioDias === undefined ? undefined : Number(crudo.plazoEnvioDias),
        tipoIva: crudo.tipoIva === undefined ? undefined : Number(crudo.tipoIva),
        canon: crudo.canon === undefined ? undefined : Number(crudo.canon),
      }
      const errores = erroresDeOferta(o)
      if (errores.length > 0 || !eanValido(ean)) return fail(400, `${o.sku || 'Oferta'}: ${errores.join('; ')}`)
      ofertas.push(o)
    }

    const { importacionId } = await subirOfertas(ofertas, typeof cuerpo.confirmacion === 'string' ? cuerpo.confirmacion : '')
    return NextResponse.json({ ok: true, importacionId, ofertas: ofertas.length })
  } catch (error) {
    return problema(error, 'No se ha podido subir la oferta')
  }
}

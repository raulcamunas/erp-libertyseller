import { NextResponse, type NextRequest } from 'next/server'
import { UUID, fail } from '@/lib/amazon/api'
import { productoDeCuenta } from '@/lib/ads/cuenta'
import { abrirCuenta, errorDeRuta } from '@/lib/ads/ruta'
import { crearSb, crearSd, logosDeMarca, marcasDeCuenta, opcionesDelFormulario, videosDeCuenta } from '@/lib/ads/sbsd-crear'
import { asinsDeTexto, esRolSb, esRolSd, keywordsDeTexto, type CoincidenciaSb, type FormatoSb } from '@/lib/ads/sbsd-crear-calculo'

/**
 * CREAR CAMPAÑAS DE BRANDS Y DISPLAY DE UN PRODUCTO (lib/ads/sbsd-crear.ts). Quien lleva cuentas, como crear las de Products. ESCRIBE en la cuenta del cliente.
 *
 *   GET  ?perfilId&que=opciones&productoId → {sugerencias, propios, yaTiene, avisos}   (keywords y ASIN que ya venden en Products, sus otros productos, papeles que ya tiene)
 *   GET  ?perfilId&que=marcas               → {marcas}                                  (Brand Registry de la cuenta)
 *   GET  ?perfilId&que=logos&marca=<id>     → {logos}
 *   GET  ?perfilId&que=videos[&q=texto]     → {videos}                                  (biblioteca de recursos de Amazon)
 *   POST {perfilId, productoId, programa:'sb'|'sd', rol, …} → {resultado}
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

export async function GET(request: NextRequest) {
  try {
    const q = request.nextUrl.searchParams
    const a = await abrirCuenta(q.get('perfilId'))
    if (a instanceof NextResponse) return a
    const que = q.get('que')
    if (que === 'marcas') return NextResponse.json({ marcas: await marcasDeCuenta(a.cuenta) })
    if (que === 'logos') {
      const marca = q.get('marca')?.trim()
      if (!marca) return fail(400, 'Falta la marca.')
      return NextResponse.json({ logos: await logosDeMarca(a.cuenta, marca) })
    }
    if (que === 'videos') return NextResponse.json({ videos: await videosDeCuenta(a.cuenta, q.get('q')?.trim().slice(0, 100) || null) })
    if (que === 'opciones') {
      const productoId = q.get('productoId')
      if (!productoId || !UUID.test(productoId)) return fail(400, 'Falta el producto.')
      const producto = await productoDeCuenta(a.cuenta.id, productoId)
      if (!producto) return fail(404, 'Ese producto no está en esta cuenta.')
      return NextResponse.json(await opcionesDelFormulario(a.cuenta, producto))
    }
    return fail(400, 'Consulta desconocida.')
  } catch (error) {
    return errorDeRuta(error, 'Ads: opciones para crear Brands y Display')
  }
}

const numero = (v: unknown) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.')))
const cadena = (v: unknown) => (typeof v === 'string' ? v : '')

export async function POST(request: NextRequest) {
  try {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const a = await abrirCuenta(b.perfilId)
    if (a instanceof NextResponse) return a
    if (typeof b.productoId !== 'string' || !UUID.test(b.productoId)) return fail(400, 'Falta el producto.')
    const producto = await productoDeCuenta(a.cuenta.id, b.productoId)
    if (!producto) return fail(404, 'Ese producto no está en esta cuenta.')
    if (!producto.activo) return fail(400, 'Ese producto está marcado como inactivo.')
    const rol = cadena(b.rol)

    if (b.programa === 'sb') {
      if (!esRolSb(rol)) return fail(400, 'Papel de Brands desconocido.')
      const porDefecto: CoincidenciaSb = b.coincidencia === 'broad' || b.coincidencia === 'phrase' ? b.coincidencia : 'exact'
      const r = await crearSb(
        a.cuenta,
        producto,
        {
          rol,
          formato: (b.formato === 'video' ? 'video' : 'coleccion') as FormatoSb,
          presupuestoDiario: numero(b.presupuestoDiario),
          puja: numero(b.puja),
          brandEntityId: cadena(b.brandEntityId),
          marca: cadena(b.marca),
          logoAssetId: cadena(b.logoAssetId) || null,
          titular: cadena(b.titular),
          videoAssetId: cadena(b.videoAssetId) || null,
          asinsColeccion: asinsDeTexto(cadena(b.asinsColeccion)).asins,
          urlTienda: cadena(b.urlTienda) || null,
          keywords: keywordsDeTexto(cadena(b.keywords), porDefecto).keywords,
          asinsObjetivo: asinsDeTexto(cadena(b.asinsObjetivo)).asins,
        },
        a.sesion.userId
      )
      return r.ok ? NextResponse.json({ resultado: r.resultado }) : fail(400, r.error)
    }

    if (b.programa === 'sd') {
      if (!esRolSd(rol)) return fail(400, 'Papel de Display desconocido.')
      const r = await crearSd(
        a.cuenta,
        producto,
        { rol, presupuestoDiario: numero(b.presupuestoDiario), puja: numero(b.puja), asinsObjetivo: asinsDeTexto(cadena(b.asinsObjetivo)).asins, dias: numero(b.dias) },
        a.sesion.userId
      )
      return r.ok ? NextResponse.json({ resultado: r.resultado }) : fail(400, r.error)
    }
    return fail(400, 'Elige Brands o Display.')
  } catch (error) {
    return errorDeRuta(error, 'Ads: crear una campaña de Brands o Display')
  }
}

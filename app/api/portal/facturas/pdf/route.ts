import { NextResponse, type NextRequest } from 'next/server'
import { exigirPortal, pdfDelPortal } from '@/lib/portal/servidor'

/** EL PDF DE UNA FACTURA DEL CLIENTE (portal, migración 384). Antes de pedirlo a Zoho se comprueba que la factura es de uno de SUS contactos */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  try {
    const r = await exigirPortal('facturas')
    if (!r.ok) return NextResponse.json({ error: r.mensaje }, { status: r.estado })
    const id = request.nextUrl.searchParams.get('id') ?? ''
    const pdf = await pdfDelPortal(r.a, id)
    if (!pdf) return NextResponse.json({ error: 'Esa factura no existe.' }, { status: 404 })
    const numero = (request.nextUrl.searchParams.get('n') ?? 'factura').replace(/[^A-Za-z0-9._-]/g, '') || 'factura'
    return new NextResponse(pdf, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `${request.nextUrl.searchParams.get('descargar') ? 'attachment' : 'inline'}; filename="${numero}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    })
  } catch (e) {
    console.error('[portal/facturas/pdf]', e)
    return NextResponse.json({ error: 'No se ha podido abrir la factura. Prueba otra vez en un rato.' }, { status: 502 })
  }
}

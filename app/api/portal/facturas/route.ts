import { NextResponse } from 'next/server'
import { exigirPortal, facturasDelPortal } from '@/lib/portal/servidor'
import { ErrorZoho } from '@/lib/zoho/books'

/** LAS FACTURAS DE UN CLIENTE EN EL PORTAL (migración 384): las de sus contactos de Zoho Books (portal_accesos.zoho_contactos), sin borradores ni anuladas */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const sinCache = { 'Cache-Control': 'no-store' }

export async function GET() {
  try {
    const r = await exigirPortal('facturas')
    if (!r.ok) return NextResponse.json({ error: r.mensaje }, { status: r.estado, headers: sinCache })
    return NextResponse.json(await facturasDelPortal(r.a), { headers: sinCache })
  } catch (e) {
    console.error('[portal/facturas]', e)
    const msg = e instanceof ErrorZoho ? 'Ahora mismo no se pueden leer las facturas. Prueba otra vez en un rato.' : 'No se han podido leer las facturas.'
    return NextResponse.json({ error: msg }, { status: 502, headers: sinCache })
  }
}

import { NextResponse, type NextRequest } from 'next/server'
import { fail, requireAmazonAdmin } from '@/lib/amazon/api'
import { ErrorDeAlta, altaPorId, estadoDelAlta } from '@/lib/amazon/altas-servidor'

/** Cómo va un alta, para verlo en directo desde el ERP mientras el cliente la hace. Solo administradores */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireAmazonAdmin()
    if (session instanceof NextResponse) return session
    const alta = await altaPorId(params.id)
    if (!alta) return fail(404, 'Esa alta no existe.')
    const estado = await estadoDelAlta(alta)
    return NextResponse.json({ estado, vistoEn: alta.visto_en }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof ErrorDeAlta) return fail(error.status, error.message)
    console.error('[amazon/altas] estado', error)
    return fail(500, 'No se ha podido leer el alta.')
  }
}

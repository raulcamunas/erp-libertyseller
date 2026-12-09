import { NextResponse, type NextRequest } from 'next/server'
import { fail, UUID } from '@/lib/amazon/api'
import { requireFbaAccess } from '@/lib/fba/acceso'
import { estudioFbaDeCliente } from '@/lib/buybox/estudio-servidor'

/**
 * REMESAS › «MANDAR A FBA»: el estudio de Buy Box (qué productos FBM convendría mandar a FBA, por qué y cuánto se ganaría) para quien trabaja
 * en Remesas, que no tiene por qué tener la app de Buy Box. Solo la agencia, y con permiso de EDITAR ese cliente (de aquí sale una propuesta).
 *   GET ?cliente=<amazon_client_id>[&forzar=1]   (se guarda 5 minutos; «forzar» lo rehace)
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const cliente = request.nextUrl.searchParams.get('cliente') ?? ''
  if (!UUID.test(cliente)) return fail(400, 'Falta el cliente')
  const sesion = await requireFbaAccess('editar', cliente)
  if (sesion instanceof NextResponse) return sesion
  if (sesion.actor !== 'agencia') return fail(403, 'El estudio es de la agencia')
  try {
    return NextResponse.json(await estudioFbaDeCliente(cliente, request.nextUrl.searchParams.get('forzar') === '1'))
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'No se ha podido hacer el estudio')
  }
}

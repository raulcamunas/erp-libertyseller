import { NextResponse, type NextRequest } from 'next/server'
import { fail, UUID } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { leerInforme } from '@/lib/informes-cliente/servidor'
import { tareasParaElInforme } from '@/lib/informes-cliente/tareas-servidor'

/**
 * LAS TAREAS DE TAREAS CLIENTES PARA AÑADIR A UN INFORME: GET ?id=<informe>. Solo el equipo que entra en Informes Clientes (un cliente nunca: los títulos de
 * las tareas son internos). El gestor elige en el editor cuáles salen y con qué texto.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const sesion = await requireAppDeCuentas('informes-clientes')
  if (sesion instanceof NextResponse) return sesion
  try {
    const id = request.nextUrl.searchParams.get('id') ?? ''
    if (!UUID.test(id)) return fail(400, 'Falta el informe.')
    const inf = await leerInforme(id)
    if (!inf) return fail(404, 'Ese informe no existe.')
    return NextResponse.json(await tareasParaElInforme(inf))
  } catch (error) {
    console.error('Informes clientes: tareas para el informe:', error)
    return fail(500, 'No se han podido leer las tareas del cliente.')
  }
}

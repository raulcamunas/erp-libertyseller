import { NextResponse } from 'next/server'
import { requireCasilla } from '@/lib/usuarios/acceso-por-casilla'
import { clientesGrowth } from '@/lib/growth/clientes'
import { valoracionesDeClientes } from '@/lib/resenas/valoraciones'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Las valoraciones de los productos de todos los clientes (lib/resenas/valoraciones.ts). Quien abre la pantalla de Reseñas (un administrador o su casilla) */
export async function GET() {
  const sesion = await requireCasilla(['ventas-resenas'])
  if (sesion instanceof NextResponse) return sesion
  try {
    const [filas, clientes] = await Promise.all([valoracionesDeClientes(), clientesGrowth()])
    const nombre = new Map(clientes.filter((c) => c.amazonClientId).map((c) => [c.amazonClientId as string, c.nombre]))
    return NextResponse.json({ productos: filas.map((f) => ({ ...f, cliente: nombre.get(f.amazonClientId) ?? '—' })) })
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'No se han podido leer las valoraciones' }, { status: 500 })
  }
}

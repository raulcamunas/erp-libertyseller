import type { NextRequest } from 'next/server'
import { clientesEliminados, crearCliente } from '@/lib/tareas-clientes/servidor'
import { conPermiso, cuerpoDe } from '@/lib/tareas-clientes/rutas'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Los clientes eliminados (`?eliminados=1`), para recuperarlos. Solo administradores */
export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get('eliminados') !== '1') return Response.json({ error: 'Falta ?eliminados=1' }, { status: 400 })
  return conPermiso(async (p) => ({ clientes: await clientesEliminados({ userId: p.userId, nombre: p.nombre, esAdmin: p.esAdmin, clientes: p.clientes }) }))
}

/** Crea un cliente solo en el ERP (sin Notion). Solo administradores */
export async function POST(request: NextRequest) {
  const c = await cuerpoDe(request)
  return conPermiso(async (p) => ({ cliente: await crearCliente({ userId: p.userId, nombre: p.nombre, esAdmin: p.esAdmin, clientes: p.clientes }, c) }), 201)
}

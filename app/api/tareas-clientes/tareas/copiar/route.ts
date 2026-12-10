import type { NextRequest } from 'next/server'
import { actorDe, conPermiso, cuerpoDe } from '@/lib/tareas-clientes/rutas'
import { copiarTareas } from '@/lib/tareas-clientes/copiar-servidor'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

/**
 * Copia tareas con todo (pegar y «Duplicar»): `{ ids: [...], clienteId?: '…', estado?: 'En progreso' }`. Sin cliente, cada copia va al cliente de su original; sin estado, a
 * la columna de su original (si el destino la tiene). Devuelve las copias, las que fallaron y lo que no se pudo llevar tal cual.
 */
export async function POST(request: NextRequest) {
  const c = await cuerpoDe(request)
  return conPermiso(async (p) => copiarTareas(actorDe(p), c))
}

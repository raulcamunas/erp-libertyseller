import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth/api'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * TRACKER · CERRAR LA SESIÓN DE UN ORDENADOR desde el panel (un portátil perdido, alguien que se va). El token de ese
 * ordenador deja de valer: en su siguiente minuto la app para el contador y vuelve a pedir el correo y la contraseña.
 * Solo un administrador.
 */
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(req: Request) {
  const sesion = await requireAdmin('Solo un administrador puede cerrar la sesión de un ordenador')
  if (sesion instanceof NextResponse) return sesion
  let id = ''
  try {
    const datos = await req.json()
    id = typeof datos?.id === 'string' ? datos.id : ''
  } catch {
    // id vacío: 400 abajo
  }
  if (!UUID.test(id)) return NextResponse.json({ error: 'Ordenador no válido' }, { status: 400 })
  const ahora = new Date().toISOString()
  const { error } = await createServiceClient().from('tracker_equipos').update({ revocado_at: ahora, estado: 'parado', estado_desde: ahora }).eq('id', id).is('revocado_at', null)
  if (error) return NextResponse.json({ error: 'No se ha podido cerrar' }, { status: 500 })
  return NextResponse.json({ ok: true })
}

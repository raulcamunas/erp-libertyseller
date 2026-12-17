import { NextResponse } from 'next/server'
import { requireAppAccess } from '@/lib/auth/api'
import { ventanaValida } from '@/lib/actividad/dia'
import { createServiceClient } from '@/lib/supabase/service'
import { leerPersona, SinMigracion } from '@/lib/tracker/lectura'

/**
 * TRACKER · EL DÍA DE UNA PERSONA: tramos de 10 minutos con sus capturas (enlaces firmados de una hora), periodos de
 * inactividad, programas y webs, y sus ordenadores. Mismo permiso que «En directo».
 */
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(req: Request) {
  const sesion = await requireAppAccess('tracker')
  if (sesion instanceof NextResponse) return sesion
  const url = new URL(req.url)
  const id = url.searchParams.get('id') ?? ''
  if (!UUID.test(id)) return NextResponse.json({ error: 'Persona no válida' }, { status: 400 })
  const ventana = ventanaValida(url.searchParams.get('desde'), url.searchParams.get('hasta'), Date.now())
  if (!ventana) return NextResponse.json({ error: 'Día no válido' }, { status: 400 })
  try {
    const datos = await leerPersona(createServiceClient(), id, ventana.desde, ventana.hasta)
    if (!datos) return NextResponse.json({ error: 'Esa persona no existe' }, { status: 404 })
    return NextResponse.json(datos, { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    if (e instanceof SinMigracion) return NextResponse.json({ faltaMigracion: true })
    console.error('[tracker/panel/persona]', e)
    return NextResponse.json({ error: 'No se ha podido leer el día' }, { status: 500 })
  }
}

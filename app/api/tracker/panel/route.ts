import { NextResponse } from 'next/server'
import { requireAppAccess } from '@/lib/auth/api'
import { ventanaValida } from '@/lib/actividad/dia'
import { createServiceClient } from '@/lib/supabase/service'
import { leerEquipo, SinMigracion } from '@/lib/tracker/lectura'

/**
 * TRACKER · «EN DIRECTO»: cada persona con la app de Windows, cómo está ahora (trabajando, inactiva, parada o
 * desconectada) y su día. `desde` y `hasta` son los ms del día en la zona de quien mira (lib/actividad/dia.ts).
 * Lo ve un administrador y quien tenga la casilla «tracker»: las tablas están cerradas al navegador (migración 402).
 */
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const sesion = await requireAppAccess('tracker')
  if (sesion instanceof NextResponse) return sesion
  const url = new URL(req.url)
  const ventana = ventanaValida(url.searchParams.get('desde'), url.searchParams.get('hasta'), Date.now())
  if (!ventana) return NextResponse.json({ error: 'Día no válido' }, { status: 400 })
  try {
    return NextResponse.json(await leerEquipo(createServiceClient(), ventana.desde, ventana.hasta), { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    if (e instanceof SinMigracion) return NextResponse.json({ faltaMigracion: true })
    console.error('[tracker/panel]', e)
    return NextResponse.json({ error: 'No se ha podido leer el tracker' }, { status: 500 })
  }
}

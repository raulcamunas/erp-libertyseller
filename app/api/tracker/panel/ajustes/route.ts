import { NextResponse } from 'next/server'
import { requireAdmin, requireAppAccess } from '@/lib/auth/api'
import { createServiceClient } from '@/lib/supabase/service'
import { ajustesDelFormulario } from '@/lib/tracker/escritorio'
import { leerAjustes, SinMigracion } from '@/lib/tracker/lectura'
import { faltaMigracion } from '@/lib/tracker/servidor'

/**
 * TRACKER · AJUSTES: cada cuánto se hace una captura (0 = ninguna), si se desenfocan, a partir de cuántos minutos sin
 * tocar nada cuenta como inactivo y cuántos días se guardan las capturas. Una fila general y, si hace falta, una por
 * persona que pisa solo lo que no deja en blanco. La app de cada uno recibe el cambio en su siguiente minuto.
 *
 * Verlos: casilla «tracker». Cambiarlos: solo un administrador.
 */
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET() {
  const sesion = await requireAppAccess('tracker')
  if (sesion instanceof NextResponse) return sesion
  try {
    return NextResponse.json(await leerAjustes(createServiceClient()), { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    if (e instanceof SinMigracion) return NextResponse.json({ faltaMigracion: true })
    console.error('[tracker/panel/ajustes]', e)
    return NextResponse.json({ error: 'No se han podido leer los ajustes' }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  const sesion = await requireAdmin('Solo un administrador puede cambiar los ajustes del tracker')
  if (sesion instanceof NextResponse) return sesion
  let datos: Record<string, unknown>
  try {
    datos = await req.json()
  } catch {
    return NextResponse.json({ error: 'Petición mal formada' }, { status: 400 })
  }
  const clave = typeof datos.clave === 'string' ? datos.clave : ''
  const esGeneral = clave === 'general'
  if (!esGeneral && !UUID.test(clave)) return NextResponse.json({ error: 'Ajustes no válidos' }, { status: 400 })
  const cambios = ajustesDelFormulario(datos, esGeneral)
  if (!cambios) return NextResponse.json({ error: 'No hay nada que cambiar' }, { status: 400 })

  const s = createServiceClient()
  const { error } = await s.from('tracker_ajustes').upsert({ clave, ...cambios, actualizado_at: new Date().toISOString(), actualizado_por: sesion.userId }, { onConflict: 'clave' })
  if (error) return NextResponse.json({ error: faltaMigracion(error) ? 'Falta la migración 402' : 'No se han podido guardar' }, { status: faltaMigracion(error) ? 503 : 500 })

  // Una persona con todo «como el general» no necesita su fila
  if (!esGeneral) {
    const { data } = await s.from('tracker_ajustes').select('capturas_cada_min, desenfocar, inactivo_tras_min, guardar_capturas_dias').eq('clave', clave).maybeSingle()
    if (data && Object.values(data).every((v) => v === null)) await s.from('tracker_ajustes').delete().eq('clave', clave)
  }
  return NextResponse.json({ ok: true })
}

export async function DELETE(req: Request) {
  const sesion = await requireAdmin('Solo un administrador puede cambiar los ajustes del tracker')
  if (sesion instanceof NextResponse) return sesion
  const clave = new URL(req.url).searchParams.get('clave') ?? ''
  if (!UUID.test(clave)) return NextResponse.json({ error: 'Solo se pueden quitar los ajustes de una persona' }, { status: 400 })
  await createServiceClient().from('tracker_ajustes').delete().eq('clave', clave)
  return NextResponse.json({ ok: true })
}

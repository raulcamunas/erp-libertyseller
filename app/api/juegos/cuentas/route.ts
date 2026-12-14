import { NextResponse } from 'next/server'
import { cambiarCuenta, crearCuenta, ErrorDeAlta, listarCuentas } from '@/lib/juegos/altas-servidor'
import { JUGADORES, puedeDarDeAlta } from '@/lib/juegos/jugadores'
import { olvidarSesiones, quienJuega } from '@/lib/juegos/quien-juega'
import { recargarPersonas, usarAlmacen } from '@/lib/juegos/mesa-servidor'
import { ALMACEN_SUPABASE } from '@/lib/juegos/almacen-servidor'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

usarAlmacen(ALMACEN_SUPABASE)

/**
 * LAS CUENTAS DE LA SALA DE JUEGOS (migración 393). Solo Raúl y Mario.
 *   GET → las personas dadas de alta (nombre, correo, si está activa y cuándo entró por última vez)
 *   POST {accion: 'crear', nombre, email, clave} → un usuario del ERP que solo ve los Juegos
 *   POST {accion: 'cambiar', id, nombre?, clave?, activo?} → cambiar el nombre o la contraseña, o desactivar/activar
 */
async function gestor() {
  const yo = await quienJuega()
  return puedeDarDeAlta(yo) ? yo : null
}
const fallo = (e: unknown) => {
  if (e instanceof ErrorDeAlta) return NextResponse.json({ error: e.message }, { status: e.estado })
  console.error('[juegos] cuentas:', e)
  return NextResponse.json({ error: 'No se ha podido: inténtalo otra vez.' }, { status: 500 })
}

export async function GET() {
  if ((await gestor()) === null) return NextResponse.json({ error: 'Solo Raúl y Mario dan de alta en la sala.' }, { status: 403 })
  try {
    return NextResponse.json(await listarCuentas(), { headers: { 'Cache-Control': 'no-store' } })
  } catch (e) {
    return fallo(e)
  }
}

export async function POST(request: Request) {
  const yo = await gestor()
  if (yo === null) return NextResponse.json({ error: 'Solo Raúl y Mario dan de alta en la sala.' }, { status: 403 })
  const cuerpo = (await request.json().catch(() => null)) as Record<string, unknown> | null
  try {
    if (cuerpo?.accion === 'crear') await crearCuenta(cuerpo, JUGADORES[yo as 0 | 1].id)
    else if (cuerpo?.accion === 'cambiar') await cambiarCuenta(cuerpo)
    else return NextResponse.json({ error: 'Acción no válida.' }, { status: 400 })
    olvidarSesiones()
    await recargarPersonas()
    return NextResponse.json(await listarCuentas())
  } catch (e) {
    return fallo(e)
  }
}

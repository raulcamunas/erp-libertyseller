import { NextResponse, type NextRequest } from 'next/server'
import { accesoDelToken, DURACION_SESION_VENTAS_S, entrarAlPanel, firmaDeSesionVentas, nombreDeCookieVentas } from '@/lib/ventas/accesos-servidor'

/** Entrar en el panel de ventas de un cliente con su clave: `{ clave }`. Si vale, deja una cookie firmada de 30 días (migración 366) */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function POST(request: NextRequest, { params }: { params: { token: string } }) {
  try {
    const cuerpo = (await request.json().catch(() => ({}))) as { clave?: unknown }
    const r = await entrarAlPanel(params.token, cuerpo.clave)
    if (!r.ok) return NextResponse.json({ error: r.motivo }, { status: r.status })
    const res = NextResponse.json({ ok: true })
    res.cookies.set(nombreDeCookieVentas(r.acceso.id), firmaDeSesionVentas(r.acceso), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: DURACION_SESION_VENTAS_S, path: '/' })
    return res
  } catch (e) {
    console.error('[ventas-cliente] entrar', e)
    return NextResponse.json({ error: 'No se ha podido comprobar la clave. Prueba otra vez en un momento.' }, { status: 500 })
  }
}

/** Salir: borra la cookie */
export async function DELETE(_request: NextRequest, { params }: { params: { token: string } }) {
  const e = await accesoDelToken(params.token).catch(() => null)
  const res = NextResponse.json({ ok: true })
  if (e) res.cookies.set(nombreDeCookieVentas(e.id), '', { path: '/', maxAge: 0 })
  return res
}

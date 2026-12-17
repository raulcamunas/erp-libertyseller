import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { leerCuerpoConTope } from '@/lib/subidas-limite'
import { createServiceClient } from '@/lib/supabase/service'
import { texto } from '@/lib/tracker/escritorio'
import {
  ajustesDe,
  ajustesParaLaApp,
  apuntarFallo,
  demasiadosIntentos,
  equipoDeLaPeticion,
  faltaMigracion,
  hashToken,
  ipDe,
  nuevoToken,
  respuestaSinMigracion,
} from '@/lib/tracker/servidor'

/**
 * TRACKER DE ESCRITORIO · ENTRAR Y SALIR DESDE LA APP DE WINDOWS.
 *
 * POST: correo + contraseña del ERP. Se comprueban con Supabase (signInWithPassword con la clave anónima, como el login
 * del ERP) y esa sesión se cierra en el acto con `scope: 'local'` (solo ESA: la del navegador del empleado sigue
 * abierta). La app recibe un token propio de su ordenador; aquí se guarda solo su sha256. Entran employees, admins y
 * partners; un cliente o un jugador no.
 *
 * DELETE: la app cierra su sesión (botón «Cerrar sesión»): el token deja de valer.
 *
 * Sin cookie: la ruta está bajo /api/, que el middleware deja pasar, y se protege sola.
 */
export const dynamic = 'force-dynamic'

const ROLES_QUE_ENTRAN = new Set(['employee', 'admin', 'partner'])

export async function POST(req: Request) {
  const cuerpo = await leerCuerpoConTope(req, 16 * 1024)
  if (cuerpo instanceof NextResponse) return cuerpo
  let datos: Record<string, unknown>
  try {
    datos = JSON.parse(cuerpo.texto)
  } catch {
    return NextResponse.json({ error: 'Petición mal formada' }, { status: 400 })
  }

  const email = texto(datos.email, 200)?.toLowerCase() ?? ''
  const password = typeof datos.password === 'string' ? datos.password : ''
  if (!email || !password || password.length > 200) return NextResponse.json({ error: 'Escribe tu correo y tu contraseña' }, { status: 400 })

  const ip = ipDe(req) ?? 'sin-ip'
  const claves = [`ip:${ip}`, `correo:${email}`]
  if (demasiadosIntentos(claves)) return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos y vuelve a probar.' }, { status: 429 })

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonima = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonima) return NextResponse.json({ error: 'El ERP no está configurado' }, { status: 500 })

  const auth = createClient(url, anonima, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: entrada, error: errorEntrada } = await auth.auth.signInWithPassword({ email, password })
  if (errorEntrada || !entrada.user) {
    apuntarFallo(claves)
    return NextResponse.json({ error: 'El correo o la contraseña no son correctos' }, { status: 401 })
  }
  // Solo hacía falta comprobar la contraseña: esta sesión de Supabase se cierra (solo esta, no la del navegador)
  await auth.auth.signOut({ scope: 'local' }).catch(() => {})

  const s = createServiceClient()
  const { data: perfil } = await s.from('profiles').select('id, full_name, email, role').eq('id', entrada.user.id).maybeSingle()
  if (!perfil || !ROLES_QUE_ENTRAN.has(String(perfil.role))) {
    return NextResponse.json({ error: 'Esta cuenta no puede usar el tracker. Habla con tu responsable.' }, { status: 403 })
  }

  const token = nuevoToken()
  const ahora = new Date().toISOString()
  const { error } = await s.from('tracker_equipos').insert({
    user_id: perfil.id,
    token_hash: hashToken(token),
    nombre_equipo: texto(datos.equipo, 80),
    sistema: texto(datos.sistema, 120),
    version_app: texto(datos.version, 30),
    ip: ipDe(req),
    ultimo_contacto_at: ahora,
    estado: 'parado',
    estado_desde: ahora,
  })
  if (error) {
    if (faltaMigracion(error)) return respuestaSinMigracion()
    return NextResponse.json({ error: 'No se ha podido abrir la sesión' }, { status: 500 })
  }

  return NextResponse.json({
    token,
    usuario: { id: perfil.id, nombre: perfil.full_name || perfil.email || email, email: perfil.email || email },
    ajustes: ajustesParaLaApp(await ajustesDe(s, perfil.id)),
    ahora,
  })
}

export async function DELETE(req: Request) {
  const r = await equipoDeLaPeticion(req)
  // Si la sesión ya no valía, para la app es lo mismo: está fuera
  if (r instanceof NextResponse) return r.status === 401 ? NextResponse.json({ ok: true }) : r
  await r.s.from('tracker_equipos').update({ revocado_at: new Date().toISOString(), estado: 'parado', estado_desde: new Date().toISOString() }).eq('id', r.equipo.id)
  return NextResponse.json({ ok: true })
}

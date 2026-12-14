import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { auditoriaCerrando, huecosDeLaBase } from '@/lib/portal/servidor'
import { FIJOS, MAXIMO_DE_PERSONAS, ROL_JUGADOR } from './jugadores'

/**
 * LAS ALTAS DE LA SALA DE JUEGOS (14 dic 2026): Raúl o Mario dan de alta a una persona con su correo y la contraseña que escriben ellos. Se crea un
 * usuario del ERP con rol «jugador» (solo ve los Juegos: el middleware le cierra el resto y la base no le deja leer nada, migración 393) y su fila en
 * `juegos_jugadores` con el siguiente número de persona. Dar de baja es desactivar: no puede entrar, pero su nivel y su colección se quedan.
 */
export class ErrorDeAlta extends Error {
  constructor(
    message: string,
    public estado = 400,
  ) {
    super(message)
  }
}

export const FALTA_393 = 'Falta lanzar la migración 393 (jugadores de la sala) en Supabase.'

export interface CuentaDeJugador {
  id: string
  numero: number
  nombre: string
  email: string
  activo: boolean
  ultimoAcceso: string | null
}

const sinTabla = (e: { code?: string } | null) => e?.code === '42P01' || e?.code === 'PGRST205' || e?.code === 'PGRST202'

/** Si la 393 está lanzada entera: la tabla, el rol y la base cerrada también para los jugadores */
async function listo(): Promise<boolean> {
  const { data, error } = await createServiceClient().rpc('juegos_cuentas_listas')
  if (error) {
    if (sinTabla(error)) return false
    throw error
  }
  return data === true
}

export async function listarCuentas(): Promise<{ cuentas: CuentaDeJugador[]; disponible: boolean }> {
  const s = createServiceClient()
  const { data, error } = await s.from('juegos_jugadores').select('user_id, numero, nombre, activo').order('numero')
  if (error) {
    if (sinTabla(error)) return { cuentas: [], disponible: false }
    throw error
  }
  const ids = (data ?? []).map((f) => f.user_id as string)
  const correos = new Map<string, string>()
  if (ids.length) {
    const { data: perfiles } = await s.from('profiles').select('id, email').in('id', ids)
    for (const p of perfiles ?? []) correos.set(p.id as string, (p.email as string) ?? '')
  }
  const accesos = new Map<string, string | null>()
  for (const id of ids) {
    const { data: u } = await s.auth.admin.getUserById(id)
    accesos.set(id, u?.user?.last_sign_in_at ?? null)
  }
  return {
    disponible: await listo().catch(() => false),
    cuentas: (data ?? []).map((f) => ({
      id: f.user_id as string,
      numero: f.numero as number,
      nombre: (f.nombre as string) ?? '',
      email: correos.get(f.user_id as string) ?? '',
      activo: f.activo !== false,
      ultimoAcceso: accesos.get(f.user_id as string) ?? null,
    })),
  }
}

/** Alta: el usuario (con la contraseña que pone quien la da de alta), su perfil con rol «jugador» y su número. Si algo falla, no queda nada a medias */
export async function crearCuenta(o: { nombre?: unknown; email?: unknown; clave?: unknown }, quien: string): Promise<CuentaDeJugador> {
  const email = typeof o.email === 'string' ? o.email.trim().toLowerCase() : ''
  const nombre = typeof o.nombre === 'string' ? o.nombre.trim().replace(/\s+/g, ' ').slice(0, 24) : ''
  const clave = typeof o.clave === 'string' ? o.clave : ''
  if (!nombre) throw new ErrorDeAlta('Pon el nombre con el que sale en la mesa.')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ErrorDeAlta('El correo no es válido.')
  if (clave.length < 8) throw new ErrorDeAlta('La contraseña tiene que tener al menos 8 caracteres.')
  if (!(await listo())) throw new ErrorDeAlta(FALTA_393, 409)
  // La base tiene que estar cerrada a quien no es del equipo antes de crear a nadie de fuera (la misma comprobación que el portal de clientes)
  const auditoria = await auditoriaCerrando()
  if (!auditoria) throw new ErrorDeAlta('Falta la cerradura de la base (migración 384).', 409)
  const huecos = huecosDeLaBase(auditoria)
  if (huecos.length) throw new ErrorDeAlta(`La base no está cerrada a los de fuera (${huecos.slice(0, 6).join(', ')}). No se crea el usuario.`, 409)

  const s = createServiceClient()
  const { data: filas, error: e0 } = await s.from('juegos_jugadores').select('numero, nombre')
  if (e0) throw e0
  if ((filas ?? []).length + FIJOS.length >= MAXIMO_DE_PERSONAS) throw new ErrorDeAlta(`La sala ya tiene ${MAXIMO_DE_PERSONAS} personas.`)
  const nombres = [...FIJOS.map((f) => f.nombre), ...(filas ?? []).map((f) => String(f.nombre ?? ''))].map((x) => x.toLowerCase())
  if (nombres.includes(nombre.toLowerCase())) throw new ErrorDeAlta('Ya hay alguien con ese nombre en la sala: pon otro (por ejemplo, con la inicial del apellido).')
  const numero = Math.max(FIJOS.length - 1, ...(filas ?? []).map((f) => Number(f.numero) || 0)) + 1

  const { data, error } = await s.auth.admin.createUser({ email, password: clave, email_confirm: true, user_metadata: { full_name: nombre } })
  if (error || !data.user) {
    const msg = error?.message ?? ''
    throw new ErrorDeAlta(/already|registered|exists/i.test(msg) ? 'Ya hay un usuario con ese correo.' : `No se ha podido crear el usuario: ${msg || 'sin respuesta'}`)
  }
  const id = data.user.id
  try {
    // El perfil lo crea un trigger (handle_new_user) con rol employee: se espera y se pasa a jugador. Si no aparece, se crea
    let hay = false
    for (let i = 0; i < 8 && !hay; i++) {
      const { data: p } = await s.from('profiles').select('id').eq('id', id).maybeSingle()
      hay = Boolean(p)
      if (!hay) await new Promise((r) => setTimeout(r, 250))
    }
    const { error: ep } = hay
      ? await s.from('profiles').update({ role: ROL_JUGADOR, full_name: nombre, email }).eq('id', id)
      : await s.from('profiles').insert({ id, email, full_name: nombre, role: ROL_JUGADOR })
    if (ep) throw ep
    // Por si el trigger le dio casillas de apps de empleado
    await s.from('user_app_permissions').delete().eq('user_id', id)
    const { error: ej } = await s.from('juegos_jugadores').insert({ user_id: id, numero, nombre, activo: true, creado_por: quien })
    if (ej) throw ej
    return { id, numero, nombre, email, activo: true, ultimoAcceso: null }
  } catch (e) {
    await s.from('juegos_jugadores').delete().eq('user_id', id)
    await s.auth.admin.deleteUser(id).catch(() => undefined)
    await s.from('profiles').delete().eq('id', id)
    throw e
  }
}

async function cuentaDe(id: unknown): Promise<{ id: string; numero: number }> {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) throw new ErrorDeAlta('Esa cuenta no existe.', 404)
  const { data } = await createServiceClient().from('juegos_jugadores').select('user_id, numero').eq('user_id', id).maybeSingle()
  if (!data) throw new ErrorDeAlta('Esa cuenta no es de la sala de juegos.', 404)
  return { id, numero: data.numero as number }
}

/** Cambiar el nombre, la contraseña o activar/desactivar (desactivar: no puede entrar; su nivel y su colección se quedan) */
export async function cambiarCuenta(o: { id?: unknown; nombre?: unknown; clave?: unknown; activo?: unknown }): Promise<void> {
  const c = await cuentaDe(o.id)
  const s = createServiceClient()
  if (typeof o.nombre === 'string') {
    const nombre = o.nombre.trim().replace(/\s+/g, ' ').slice(0, 24)
    if (!nombre) throw new ErrorDeAlta('El nombre no puede quedar vacío.')
    const { data: filas } = await s.from('juegos_jugadores').select('user_id, nombre')
    const repetido = [...FIJOS.map((f) => ({ user_id: f.id, nombre: f.nombre })), ...(filas ?? [])].some((f) => f.user_id !== c.id && String(f.nombre ?? '').toLowerCase() === nombre.toLowerCase())
    if (repetido) throw new ErrorDeAlta('Ya hay alguien con ese nombre en la sala.')
    const { error } = await s.from('juegos_jugadores').update({ nombre }).eq('user_id', c.id)
    if (error) throw error
    await s.from('profiles').update({ full_name: nombre }).eq('id', c.id)
  }
  if (typeof o.clave === 'string' && o.clave) {
    if (o.clave.length < 8) throw new ErrorDeAlta('La contraseña tiene que tener al menos 8 caracteres.')
    const { error } = await s.auth.admin.updateUserById(c.id, { password: o.clave })
    if (error) throw new ErrorDeAlta(`No se ha podido cambiar: ${error.message}`)
  }
  if (typeof o.activo === 'boolean') {
    const { error } = await s.from('juegos_jugadores').update({ activo: o.activo }).eq('user_id', c.id)
    if (error) throw error
    // Cortada también en el inicio de sesión (la sesión que tenga abierta deja de valer al caducar, en menos de una hora; la API de juegos, al momento)
    const { error: eb } = await s.auth.admin.updateUserById(c.id, { ban_duration: o.activo ? 'none' : '876000h' })
    if (eb) throw eb
  }
}

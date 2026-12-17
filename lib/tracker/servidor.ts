import 'server-only'
import { createHash, randomBytes } from 'crypto'
import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { ajustesEfectivos, type AjustesTracker, type FilaAjustes } from '@/lib/tracker/escritorio'

/**
 * TRACKER DE ESCRITORIO · LO QUE COMPARTEN LAS RUTAS (servidor).
 *
 * La app de Windows NO usa la sesión de Supabase: al entrar con su correo y su contraseña (/api/tracker/escritorio/sesion)
 * recibe un token propio de ese ordenador, que guarda cifrado con DPAPI. Aquí solo se guarda su sha256 (tracker_equipos):
 * quien lea la base no puede hacerse pasar por nadie, y cerrar la sesión de un ordenador desde el panel es poner
 * `revocado_at`. Todas las tablas están cerradas al navegador (migración 402): se habla con la clave de servicio.
 */

export const ALMACEN_CAPTURAS = 'tracker-capturas'

export interface EquipoAutenticado {
  id: string
  user_id: string
  estado: string
}

export function nuevoToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex')
}

/** ¿El error es que aún no se ha lanzado la migración 402? (tabla o función que no existe) */
export function faltaMigracion(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false
  if (error.code === '42P01' || error.code === 'PGRST205' || error.code === 'PGRST202' || error.code === '42883') return true
  const mensaje = error.message ?? ''
  return /tracker_/.test(mensaje) && /does not exist|Could not find/i.test(mensaje)
}

export function respuestaSinMigracion(): NextResponse {
  return NextResponse.json({ error: 'El tracker aún no está preparado en el ERP (falta la migración 402)', faltaMigracion: true }, { status: 503 })
}

export function ipDe(req: Request): string | null {
  const reenviada = req.headers.get('x-forwarded-for')
  const ip = (reenviada ? reenviada.split(',')[0] : req.headers.get('x-real-ip'))?.trim()
  return ip ? ip.slice(0, 64) : null
}

/**
 * EL ORDENADOR QUE LLAMA, por su token (cabecera `Authorization: Bearer …`). 401 si no hay token, no existe o se cerró
 * su sesión (la app entonces vuelve a pedir el correo y la contraseña); 503 si falta la migración (la app guarda lo que
 * tiene y lo manda más tarde).
 */
export async function equipoDeLaPeticion(req: Request): Promise<{ equipo: EquipoAutenticado; s: SupabaseClient } | NextResponse> {
  const cabecera = req.headers.get('authorization') ?? ''
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,120})$/.exec(cabecera.trim())
  if (!m) return NextResponse.json({ error: 'Falta la sesión' }, { status: 401 })
  const s = createServiceClient()
  const { data, error } = await s.from('tracker_equipos').select('id, user_id, estado, revocado_at').eq('token_hash', hashToken(m[1])).maybeSingle()
  if (error) {
    if (faltaMigracion(error)) return respuestaSinMigracion()
    return NextResponse.json({ error: 'No se ha podido comprobar la sesión' }, { status: 500 })
  }
  if (!data || data.revocado_at) return NextResponse.json({ error: 'La sesión de este ordenador está cerrada' }, { status: 401 })
  return { equipo: { id: data.id, user_id: data.user_id, estado: data.estado }, s }
}

/** Los ajustes que valen para una persona (la fila general pisada por la suya) */
export async function ajustesDe(s: SupabaseClient, userId: string): Promise<AjustesTracker> {
  const { data } = await s.from('tracker_ajustes').select('clave, capturas_cada_min, desenfocar, inactivo_tras_min, guardar_capturas_dias').in('clave', ['general', userId])
  const filas = (data ?? []) as FilaAjustes[]
  return ajustesEfectivos(
    filas.find((f) => f.clave === 'general'),
    filas.find((f) => f.clave === userId)
  )
}

/** Lo que la app necesita de los ajustes (sin los días que se guardan las capturas: eso es cosa del servidor) */
export function ajustesParaLaApp(a: AjustesTracker) {
  return { capturasCadaMin: a.capturasCadaMin, desenfocar: a.desenfocar, inactivoTrasMin: a.inactivoTrasMin }
}

let ultimaPurga = 0
const CADA_CUANTO_SE_PURGA_MS = 6 * 3_600_000

/**
 * BORRA LAS CAPTURAS VIEJAS (fichero y fila), como mucho cada 6 h y 300 de cada vez. La llama la ruta que recibe
 * capturas: no hace falta un cron. Se mira la fila general (`guardar_capturas_dias`, 90 de partida). Los ficheros se
 * borran con la API del almacén: borrar la fila de storage.objects a mano dejaría el fichero huérfano.
 */
export async function purgarCapturasViejas(s: SupabaseClient, ahoraMs = Date.now()): Promise<number> {
  if (ahoraMs - ultimaPurga < CADA_CUANTO_SE_PURGA_MS) return 0
  ultimaPurga = ahoraMs
  try {
    const { data: general } = await s.from('tracker_ajustes').select('guardar_capturas_dias').eq('clave', 'general').maybeSingle()
    const dias = Math.max(7, Number(general?.guardar_capturas_dias) || 90)
    const limite = new Date(ahoraMs - dias * 86_400_000).toISOString()
    const { data: viejas } = await s.from('tracker_capturas').select('id, ruta, ruta_mini').lt('tomada_at', limite).order('tomada_at').limit(300)
    if (!viejas || viejas.length === 0) return 0
    const rutas = viejas.flatMap((v) => [v.ruta, v.ruta_mini]).filter(Boolean) as string[]
    const { error } = await s.storage.from(ALMACEN_CAPTURAS).remove(rutas)
    if (error) return 0
    await s.from('tracker_capturas').delete().in('id', viejas.map((v) => v.id))
    return viejas.length
  } catch {
    return 0
  }
}

/** Intentos de entrar por IP y por correo (en memoria del proceso): 8 fallos en 15 min y se espera */
const intentos = new Map<string, number[]>()
const VENTANA_INTENTOS_MS = 15 * 60_000
const MAX_FALLOS = 8

export function demasiadosIntentos(claves: string[], ahoraMs = Date.now()): boolean {
  return claves.some((c) => (intentos.get(c) ?? []).filter((t) => ahoraMs - t < VENTANA_INTENTOS_MS).length >= MAX_FALLOS)
}

export function apuntarFallo(claves: string[], ahoraMs = Date.now()): void {
  for (const c of claves) {
    const lista = (intentos.get(c) ?? []).filter((t) => ahoraMs - t < VENTANA_INTENTOS_MS)
    lista.push(ahoraMs)
    intentos.set(c, lista)
  }
  // Se limpian solo los que ya no cuentan: vaciarlo entero dejaba a quien probara 5.000 correos volver a empezar de cero
  if (intentos.size > 5000) {
    for (const [c, lista] of intentos) if (!lista.some((t) => ahoraMs - t < VENTANA_INTENTOS_MS)) intentos.delete(c)
  }
}

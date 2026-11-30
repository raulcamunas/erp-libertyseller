import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { claveCorrecta, claveNueva, hashDeClave } from '@/lib/trafico/servidor'

/**
 * EL SELLERBOARD DE CADA CLIENTE (migración 366). SOLO SERVIDOR.
 *
 * Cada cliente recibe un ENLACE (/ventas/<token>) y una CLAVE. El enlace solo no enseña nada: con la clave se deja una cookie firmada de 30 días, y la firma lleva el
 * hash de la clave: cambiarla en el ERP cierra todas las sesiones abiertas. Tras 10 claves mal seguidas, 15 minutos sin poder entrar. Igual que los enlaces de Tráfico
 * (lib/trafico/servidor.ts), de donde salen la clave y su comprobación.
 *
 * Qué abre: el tablero de ventas del ERP (baldosas, gráfico, cuenta de resultados, productos y pedidos) de LAS CUENTAS DE ESE ENLACE y nada más. Lo único que puede
 * cambiar el cliente es el coste de sus productos (si el acceso lo permite). Lo crea y lo corta un administrador en Sellerboard → Accesos de clientes.
 */

export interface AccesoVentas {
  id: string
  titulo: string
  token: string
  clave_hash: string
  cuentas: string[]
  puede_costes: boolean
  activo: boolean
  creado_por: string | null
  creado_en: string
  ultimo_acceso: string | null
  accesos: number
  fallos: number
  bloqueado_hasta: string | null
}

const MAX_FALLOS = 10
const BLOQUEO_MS = 15 * 60_000
export const DURACION_SESION_VENTAS_S = 30 * 86_400
const TOKEN = /^[A-Za-z0-9_-]{20,80}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const nombreDeCookieVentas = (id: string) => `ventas_${id.replace(/-/g, '').slice(0, 12)}`

const secreto = (): string => {
  const s = process.env.TRAFICO_SECRETO || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  if (!s) throw new Error('Falta la clave del servidor para firmar las sesiones.')
  return s
}
export const firmaDeSesionVentas = (e: Pick<AccesoVentas, 'id' | 'clave_hash'>): string => createHmac('sha256', secreto()).update(`ventas:${e.id}:${e.clave_hash}`).digest('base64url')

export function sesionVentasValida(e: Pick<AccesoVentas, 'id' | 'clave_hash'>, cookie: string | undefined | null): boolean {
  if (!cookie) return false
  const a = Buffer.from(cookie)
  const b = Buffer.from(firmaDeSesionVentas(e))
  return a.length === b.length && timingSafeEqual(a, b)
}

/** El acceso de un enlace, si existe y está activo (sin la migración 366, ninguno) */
export async function accesoDelToken(token: string): Promise<AccesoVentas | null> {
  if (!TOKEN.test(token)) return null
  const { data, error } = await createServiceClient().from('ventas_accesos').select('*').eq('token', token).maybeSingle()
  if (error) {
    if (isMissingSchema(error)) return null
    throw error
  }
  const e = data as AccesoVentas | null
  return e && e.activo ? { ...e, cuentas: e.cuentas ?? [] } : null
}

/** Probar una clave: devuelve si vale, o por qué no */
export async function entrarAlPanel(token: string, clave: unknown): Promise<{ ok: true; acceso: AccesoVentas } | { ok: false; motivo: string; status: number }> {
  const e = await accesoDelToken(token)
  if (!e) return { ok: false, motivo: 'Este enlace no existe o ya no está activo. Pide uno nuevo a Liberty Seller.', status: 404 }
  if (e.bloqueado_hasta && Date.parse(e.bloqueado_hasta) > Date.now()) return { ok: false, motivo: 'Demasiados intentos. Espera unos minutos y vuelve a probar.', status: 429 }
  const service = createServiceClient()
  if (typeof clave !== 'string' || clave.length > 100 || !claveCorrecta(clave, e.clave_hash)) {
    const fallos = e.fallos + 1
    await service.from('ventas_accesos').update({ fallos: fallos >= MAX_FALLOS ? 0 : fallos, bloqueado_hasta: fallos >= MAX_FALLOS ? new Date(Date.now() + BLOQUEO_MS).toISOString() : e.bloqueado_hasta }).eq('id', e.id)
    return { ok: false, motivo: 'La clave no es correcta.', status: 401 }
  }
  await service.from('ventas_accesos').update({ fallos: 0, bloqueado_hasta: null, accesos: e.accesos + 1, ultimo_acceso: new Date().toISOString() }).eq('id', e.id)
  return { ok: true, acceso: e }
}

/** El acceso de una petición de datos: null = el enlace no existe o está cortado; 'clave' = falta entrar con la clave. Cada petición lo vuelve a mirar */
export async function accesoConSesion(request: NextRequest, token: string): Promise<AccesoVentas | null | 'clave'> {
  const e = await accesoDelToken(token)
  if (!e) return null
  if (!sesionVentasValida(e, request.cookies.get(nombreDeCookieVentas(e.id))?.value)) return 'clave'
  // Apuntar que ha mirado (como mucho una vez cada 10 minutos, para no escribir en cada petición)
  if (!e.ultimo_acceso || Date.now() - Date.parse(e.ultimo_acceso) > 10 * 60_000) {
    await createServiceClient().from('ventas_accesos').update({ ultimo_acceso: new Date().toISOString() }).eq('id', e.id)
  }
  return e
}

/* ------------------------------------------------------------------ */
/* Para el ERP (Sellerboard → Accesos de clientes)                      */
/* ------------------------------------------------------------------ */

export interface AccesoParaAdmin {
  id: string
  titulo: string
  token: string
  cuentas: string[]
  puedeCostes: boolean
  activo: boolean
  creadoEn: string
  ultimoAcceso: string | null
  accesos: number
}

export class ErrorDeAccesos extends Error {
  constructor(mensaje: string, public status = 400) {
    super(mensaje)
  }
}

const sinMigracion = (e: { message?: string; code?: string } | null) => (e && isMissingSchema(e) ? new ErrorDeAccesos('Falta lanzar la migración 366 en Supabase.', 409) : e)

export async function listarAccesos(): Promise<{ accesos: AccesoParaAdmin[]; disponible: boolean }> {
  const { data, error } = await createServiceClient().from('ventas_accesos').select('id, titulo, token, cuentas, puede_costes, activo, creado_en, ultimo_acceso, accesos').order('creado_en', { ascending: false })
  if (error) {
    if (isMissingSchema(error)) return { accesos: [], disponible: false }
    throw error
  }
  return {
    disponible: true,
    accesos: ((data ?? []) as Array<Record<string, unknown>>).map((a) => ({
      id: String(a.id),
      titulo: String(a.titulo),
      token: String(a.token),
      cuentas: (a.cuentas as string[]) ?? [],
      puedeCostes: a.puede_costes !== false,
      activo: a.activo === true,
      creadoEn: String(a.creado_en),
      ultimoAcceso: (a.ultimo_acceso as string | null) ?? null,
      accesos: Number(a.accesos ?? 0),
    })),
  }
}

/** Solo cuentas que están en el panel de ventas */
async function cuentasValidas(cuentas: unknown): Promise<string[]> {
  const lista = Array.isArray(cuentas) ? [...new Set(cuentas.filter((c): c is string => typeof c === 'string' && UUID.test(c)))] : []
  if (lista.length === 0) throw new ErrorDeAccesos('Elige al menos una cuenta.')
  const { data, error } = await createServiceClient().from('ventas_cuentas').select('connection_id').in('connection_id', lista)
  if (error) throw error
  const hay = new Set(((data ?? []) as Array<{ connection_id: string }>).map((r) => r.connection_id))
  const buenas = lista.filter((c) => hay.has(c))
  if (buenas.length === 0) throw new ErrorDeAccesos('Esas cuentas no están en el panel de ventas.')
  return buenas
}

export async function crearAcceso(o: { titulo: unknown; cuentas: unknown; puedeCostes?: unknown; userId: string }): Promise<{ id: string; token: string; clave: string }> {
  const titulo = typeof o.titulo === 'string' ? o.titulo.trim().slice(0, 80) : ''
  if (!titulo) throw new ErrorDeAccesos('Pon el nombre del cliente.')
  const cuentas = await cuentasValidas(o.cuentas)
  const clave = claveNueva()
  const token = randomBytes(24).toString('base64url')
  const { data, error } = await createServiceClient()
    .from('ventas_accesos')
    .insert({ titulo, token, clave_hash: hashDeClave(clave), cuentas, puede_costes: o.puedeCostes !== false, activo: true, creado_por: o.userId })
    .select('id')
    .single()
  if (error) throw sinMigracion(error)
  return { id: (data as { id: string }).id, token, clave }
}

/** Clave nueva: la de antes deja de valer y se cierran las sesiones abiertas (la cookie va firmada con el hash) */
export async function cambiarClaveDeAcceso(id: string): Promise<string> {
  const clave = claveNueva()
  const { error } = await createServiceClient().from('ventas_accesos').update({ clave_hash: hashDeClave(clave), fallos: 0, bloqueado_hasta: null }).eq('id', id)
  if (error) throw sinMigracion(error)
  return clave
}

export async function cambiarAcceso(id: string, cambio: { titulo?: unknown; cuentas?: unknown; activo?: unknown; puedeCostes?: unknown }): Promise<void> {
  const fila: Record<string, unknown> = {}
  if (typeof cambio.titulo === 'string' && cambio.titulo.trim()) fila.titulo = cambio.titulo.trim().slice(0, 80)
  if (cambio.cuentas !== undefined) fila.cuentas = await cuentasValidas(cambio.cuentas)
  if (typeof cambio.activo === 'boolean') fila.activo = cambio.activo
  if (typeof cambio.puedeCostes === 'boolean') fila.puede_costes = cambio.puedeCostes
  if (Object.keys(fila).length === 0) return
  const { error } = await createServiceClient().from('ventas_accesos').update(fila).eq('id', id)
  if (error) throw sinMigracion(error)
}

import { createHmac, timingSafeEqual } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { claveCorrecta } from '@/lib/trafico/servidor'

/**
 * EL SELLERBOARD DE CADA CLIENTE (migración 366). SOLO SERVIDOR.
 *
 * Cada cliente recibe un ENLACE (/ventas/<token>) y una CLAVE. El enlace solo no enseña nada: con la clave se deja una cookie firmada de 30 días, y la firma lleva el
 * hash de la clave: cambiarla en el ERP cierra todas las sesiones abiertas. Tras 10 claves mal seguidas, 15 minutos sin poder entrar. Igual que los enlaces de Tráfico
 * (lib/trafico/servidor.ts), de donde salen la clave y su comprobación.
 *
 * Qué abre: el tablero de ventas del ERP (baldosas, gráfico, cuenta de resultados, productos y pedidos) de LAS CUENTAS DE ESE ENLACE y nada más. Lo único que puede
 * cambiar el cliente es el coste de sus productos (si el acceso lo permite).
 *
 * La pantalla para crearlos («Accesos de clientes») se quitó el 14 dic 2026: el acceso de un cliente se da ahora en Contabilidad Amazon › Portal de clientes.
 * Los enlaces que ya había siguen funcionando (el de Yo By Yolanda se usaba ese día); para cortar uno, `activo = false` en ventas_accesos.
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

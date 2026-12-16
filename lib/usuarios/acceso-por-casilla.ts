/**
 * APPS QUE SE ABREN PERSONA A PERSONA CON SU CASILLA y que hasta el 16 dic 2026 eran SOLO DE ADMINISTRADORES: Contabilidad Amazon (sus seis pantallas) y las dos
 * Herramientas Entrais.
 *
 * Ese día Raúl vio que Daniella (Gestión Administrativa) tenía marcadas en Gestión de Usuarios las casillas de Tablero de ventas, Productos, Costo de envío, Reseñas
 * y las dos de Entrais, y no le salía ninguna: la lista APPS_SOLO_ADMIN mandaba más que la casilla («daniella no tiene acceso a muchas cosas, necesito que revises que
 * se den bien los permisos»). Desde entonces van como Cuentas, SEO o Buy Box (lib/cuentas/acceso.ts): la casilla de cada una decide.
 *
 * Quién entra:
 *   · un administrador, siempre; un CEO (admin con puesto 'ceo'), solo con la casilla, como en el resto del ERP (lib/usuarios/ceo.ts);
 *   · un empleado, solo con la casilla;
 *   · un partner o un cliente, NUNCA, ni con casilla: son gente de fuera (verían las cifras y los precios de compra de los demás clientes).
 *
 * El filtro de verdad está en las rutas de API (en middleware.ts todo lo de /api/ es público), que pasan por requireCasilla(); el middleware y el redirect de cada
 * página evitan el viaje. Los datos se leen con el cliente de servicio, así que no hay RLS que abrir. Lo que SIGUE solo para administradores está en APPS_SOLO_ADMIN
 * (lib/config/apps.ts), y su casilla sale apagada en Gestión de Usuarios con el motivo.
 */
import { redirect } from 'next/navigation'
import type { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { fail, type AmazonSession } from '@/lib/amazon/api'
import { esCeo } from '@/lib/usuarios/ceo'

/** Las seis pantallas de Contabilidad Amazon (el id del grupo del menú es 'sellerboard'; estos son los de cada app, letra por letra como en lib/config/apps.ts) */
export const APPS_DE_VENTAS = ['ventas', 'ventas-productos', 'ventas-envio', 'ventas-flujo', 'ventas-configuracion', 'ventas-resenas'] as const
export const APP_ENTRAIS = 'entrais-test'
export const APP_ENTRAIS_PCC = 'entrais-pccomponentes'

/** PURO. ¿Entra? `casillas` = las apps de la lista que esa persona tiene marcadas */
export function entraPorCasilla(rol: string | null | undefined, puesto: string | null | undefined, casillas: number): boolean {
  if (rol === 'admin') return !esCeo(rol, puesto) || casillas > 0
  if (rol === 'employee') return casillas > 0
  return false
}

type Supa = Awaited<ReturnType<typeof createClient>>

async function cuantasCasillas(supabase: Supa, userId: string, apps: readonly string[]): Promise<number> {
  if (apps.length === 0) return 0
  const { data } = await supabase.from('user_app_permissions').select('app_id').eq('user_id', userId).eq('can_access', true).in('app_id', [...apps])
  return (data ?? []).length
}

/** SOLO SERVIDOR. ¿Abre alguna de estas apps quien tiene la sesión? Con la lista vacía, solo un administrador (no CEO) */
export async function entraConCasilla(supabase: Supa, userId: string, rol: string | null | undefined, puesto: string | null | undefined, apps: readonly string[]): Promise<boolean> {
  if (rol === 'admin' && !esCeo(rol, puesto)) return true
  if (rol !== 'admin' && rol !== 'employee') return false
  return entraPorCasilla(rol, puesto, await cuantasCasillas(supabase, userId, apps))
}

/** SOLO SERVIDOR. La guarda de las rutas de API: entra quien tenga alguna de las casillas (o un administrador). Misma forma que requireAmazonAdmin() */
export async function requireCasilla(apps: readonly string[]): Promise<AmazonSession | NextResponse> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return fail(401, 'Hay que iniciar sesión')
  const { data: perfil } = await supabase.from('profiles').select('role, puesto').eq('id', user.id).maybeSingle()
  const p = perfil as { role: string | null; puesto: string | null } | null
  const role = p?.role ?? 'employee'
  if (!(await entraConCasilla(supabase, user.id, role, p?.puesto ?? null, apps))) return fail(403, 'No tienes concedida esta aplicación. Pídesela a un administrador.')
  return { supabase, userId: user.id, role }
}

/** SOLO SERVIDOR. Para el principio de cada página: sin sesión, al acceso; sin la casilla, al Inicio */
export async function exigirCasillaEnPagina(apps: readonly string[]): Promise<void> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const { data: perfil } = await supabase.from('profiles').select('role, puesto').eq('id', user.id).maybeSingle()
  const p = perfil as { role: string | null; puesto: string | null } | null
  if (!(await entraConCasilla(supabase, user.id, p?.role ?? null, p?.puesto ?? null, apps))) redirect('/dashboard')
}

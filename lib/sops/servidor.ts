import 'server-only'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { APP_CRM, apps } from '@/lib/config/apps'
import { esCeo } from '@/lib/usuarios/ceo'
import { APP_SOPS, esDelEquipo } from './acceso'
import { figura } from './figuras'
import CAPTURAS from '@/recursos/sops/capturas/capturas.json'
import type { Bloque, Manual, MedidaDeCaptura } from './tipos'

/** Quién entra en SOP's: el equipo entero (administradores, CEO y empleados), sin casilla. Un partner, un cliente o un jugador, no */
export async function exigirEquipo() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const perfil = await getUserProfile()
  if (!perfil) redirect('/auth/login')
  if (!esDelEquipo(perfil.role)) redirect('/dashboard')
  return { supabase, user, perfil }
}

/** El manual con sus figuras ya dibujadas y las medidas de sus capturas: lo que viaja al lector */
export function manualListo(m: Manual): { manual: Manual; capturas: Record<string, MedidaDeCaptura> } {
  const medidas = CAPTURAS as Record<string, MedidaDeCaptura>
  const capturas: Record<string, MedidaDeCaptura> = {}
  const listo = (b: Bloque): Bloque => {
    if (b.k === 'cap' && medidas[b.id]) capturas[b.id] = medidas[b.id]
    return b.k === 'fig' ? { ...b, svg: figura(b.id) } : b
  }
  return { manual: { ...m, partes: m.partes.map((p) => ({ ...p, s: p.s.map((s) => ({ ...s, b: s.b.map(listo) })) })) }, capturas }
}

/** Las aplicaciones que esta persona tiene en su menú, para poder decir «Abrir» o «No la tienes». Es solo un rótulo: cada aplicación comprueba su acceso por su cuenta */
export async function susApps({ supabase, user, perfil }: Awaited<ReturnType<typeof exigirEquipo>>): Promise<string[]> {
  const todas = apps.map((a) => a.id)
  if (perfil.role === 'admin' && !esCeo(perfil.role, perfil.puesto)) return todas
  const { data, error } = await supabase.from('user_app_permissions').select('app_id').eq('user_id', user.id).eq('can_access', true)
  if (error) console.error('[sops] no se han podido leer las casillas', error)
  const casillas = new Set((data ?? []).map((p: { app_id: string }) => p.app_id))
  // El CRM no va por su casilla, sino por dos permisos sueltos (lib/config/apps.ts)
  if (casillas.has('equipo-comercial') || casillas.has('crm-propios')) casillas.add(APP_CRM)
  return todas.filter((id) => id === 'home' || id === APP_SOPS || casillas.has(id))
}

import 'server-only'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { jugadorDeLaSala, type Persona } from './jugadores'

/**
 * QUIÉN LLAMA A LA API DE LOS JUEGOS (su número de persona, o null si no juega), RÁPIDO.
 *
 * Cada jugada y cada espera de la mesa preguntaba a Supabase quién era (getUser, una ida y vuelta a Auth) y el middleware otras dos veces (getUser y
 * el rol en profiles). Con el móvil se notaba: la carta tardaba en salir (Raúl, 11 dic 2026: «van bastante lagueadas»). Ahora:
 *  - el middleware deja pasar /api/juegos sin consultar nada (esta ruta se protege sola: solo las personas de la sala, el resto 403);
 *  - aquí, el token de la cookie se valida con getUser UNA vez y se recuerda qué persona es hasta que caduca (como mucho 10 min). Un token que no se
 *    ha validado nunca entra sin pasar por Supabase; uno caducado o renovado vuelve a validarse.
 * Raúl y Mario son fijos (jugadores.ts); el resto se busca en `juegos_jugadores` (migración 393), solo las activas.
 */
const VALIDADOS = new Map<string, { persona: Persona | null; hasta: number }>()
const COMO_MUCHO = 10 * 60_000

/** La persona de la sala de ese usuario del ERP (las dadas de alta, si están activas) */
export async function personaDelUsuario(userId: string | null | undefined): Promise<Persona | null> {
  if (!userId) return null
  const fija = jugadorDeLaSala(userId)
  if (fija !== null) return fija
  const { data, error } = await createServiceClient().from('juegos_jugadores').select('numero, activo').eq('user_id', userId).maybeSingle()
  if (error || !data || data.activo === false || !Number.isInteger(data.numero)) return null
  return data.numero as number
}

export async function quienJuega(): Promise<Persona | null> {
  const supabase = await createClient()
  // getSession lee la cookie (y la renueva si ha caducado); no valida el token: eso lo hace getUser la primera vez
  const { data: sesion } = await supabase.auth.getSession()
  const token = sesion.session?.access_token
  const ahora = Date.now()
  if (token) {
    const visto = VALIDADOS.get(token)
    if (visto && visto.hasta > ahora) return visto.persona
  }
  const { data } = await supabase.auth.getUser()
  const persona = await personaDelUsuario(data.user?.id)
  if (token && data.user) {
    const caduca = (sesion.session?.expires_at ?? 0) * 1000
    VALIDADOS.set(token, { persona, hasta: Math.min(caduca > ahora ? caduca : ahora + COMO_MUCHO, ahora + COMO_MUCHO) })
    if (VALIDADOS.size > 60) for (const [k, v] of VALIDADOS) if (v.hasta <= ahora) VALIDADOS.delete(k)
  }
  return persona
}

/** Tras dar de baja a alguien: que su sesión deje de valer al momento en la API de los juegos */
export function olvidarSesiones() {
  VALIDADOS.clear()
}

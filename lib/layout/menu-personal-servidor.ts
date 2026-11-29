import { createServiceClient } from '@/lib/supabase/service'
import { normalizarMenuPersonal, type MenuPersonal } from './menu-personal'

/** El menú propio de una persona, o null (el de siempre). Sin la migración 363 también null: todo sigue como siempre */
export async function leerMenuPersonal(usuarioId: string): Promise<MenuPersonal | null> {
  const { data, error } = await createServiceClient().from('menu_personal').select('config').eq('usuario_id', usuarioId).maybeSingle()
  if (error || !data) return null
  return normalizarMenuPersonal((data as { config: unknown }).config)
}

/** Guarda su menú (null = volver al de siempre). Devuelve lo que ha quedado guardado */
export async function guardarMenuPersonal(usuarioId: string, config: unknown): Promise<MenuPersonal | null> {
  const s = createServiceClient()
  if (config === null) {
    const { error } = await s.from('menu_personal').delete().eq('usuario_id', usuarioId)
    if (error) throw new Error(/menu_personal/.test(error.message) ? 'Falta lanzar la migración 363 en Supabase.' : error.message)
    return null
  }
  const limpio = normalizarMenuPersonal(config)
  if (!limpio) throw new Error('El menú no tiene un formato válido.')
  const { error } = await s.from('menu_personal').upsert({ usuario_id: usuarioId, config: limpio, actualizado_en: new Date().toISOString() }, { onConflict: 'usuario_id' })
  if (error) throw new Error(/menu_personal|does not exist|schema cache/.test(error.message) ? 'Falta lanzar la migración 363 en Supabase.' : error.message)
  return limpio
}

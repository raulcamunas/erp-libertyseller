import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { esJuego } from './catalogo'
import { otro, type Jugador } from './comun'
import { JUGADORES, jugadorDeLaSala } from './jugadores'
import type { Almacen, FilaDeResultado, GuardadoDeMesa } from './mesa-servidor'

/**
 * LOS JUEGOS EN LA BASE DE DATOS. Solo el servidor (las tablas no tienen políticas):
 *   · `juegos_partidas` (migración 389): una fila por partida terminada, para la clasificación, los puntos y los logros.
 *   · `juegos_mesas` (migración 390): cada mesa a medias y la banca de fichas del póker, para que nada se pierda al reiniciar.
 *   · `notifications`: los avisos de «te toca» en la campana (tipo «juego», migración 390), que el cron también manda al móvil.
 * Si falta alguna tabla, los juegos siguen funcionando en memoria y lo dicen en el registro una vez.
 */
const falta = new Set<string>()
const avisarUnaVez = (que: string, e: { message?: string; code?: string }) => {
  if (falta.has(que)) return
  falta.add(que)
  console.error(`[juegos] ${que}: ${e.message ?? e.code} (¿falta lanzar la migración 390?)`)
}
const sinTabla = (e: { code?: string } | null) => e?.code === '42P01' || e?.code === 'PGRST205'

export const ALMACEN_SUPABASE: Almacen = {
  nombre: 'supabase',
  async leer() {
    const { data, error } = await createServiceClient().from('juegos_partidas').select('juego, ganador, empate, motivo, detalle, terminada_en').order('terminada_en', { ascending: false }).limit(5000)
    if (error) throw error
    return (data ?? []).flatMap((f): FilaDeResultado[] => {
      if (!esJuego(f.juego)) return []
      const ganador = f.empate ? null : jugadorDeLaSala(f.ganador as string | null)
      if (!f.empate && ganador === null) return []
      return [{ juego: f.juego, ganador, motivo: (f.motivo as string) ?? '', detalle: (f.detalle as Record<string, unknown>) ?? {}, cuando: f.terminada_en as string }]
    })
  },
  async apuntar(f) {
    const ganador = f.ganador === null ? null : JUGADORES[f.ganador].id
    const perdedor = f.ganador === null ? null : JUGADORES[otro(f.ganador as Jugador)].id
    const { error } = await createServiceClient()
      .from('juegos_partidas')
      .insert({ juego: f.juego, ganador, perdedor, empate: f.ganador === null, motivo: f.motivo, detalle: f.detalle, terminada_en: f.cuando })
    if (error) throw error
  },
  async leerMesas() {
    const { data, error } = await createServiceClient().from('juegos_mesas').select('clave, version, estado')
    if (error) {
      if (sinTabla(error)) {
        avisarUnaVez('sin la tabla de mesas', error)
        return []
      }
      throw error
    }
    return (data ?? []) as GuardadoDeMesa[]
  },
  async guardarMesas(filas) {
    if (falta.has('sin la tabla de mesas')) return
    const ahora = new Date().toISOString()
    const { error } = await createServiceClient()
      .from('juegos_mesas')
      .upsert(
        filas.map((f) => ({ clave: f.clave, version: f.version, estado: f.estado, actualizada_en: ahora })),
        { onConflict: 'clave' },
      )
    if (error) {
      if (sinTabla(error)) return avisarUnaVez('sin la tabla de mesas', error)
      throw error
    }
  },
  async avisar(a) {
    const { error } = await createServiceClient()
      .from('notifications')
      .insert({ user_id: JUGADORES[a.para].id, type: 'juego', title: a.titulo.slice(0, 200), message: a.mensaje.slice(0, 600), clave: a.clave, datos: { app: 'juegos', juego: a.juego } })
    // 23505: ya estaba (la misma clave); 23514: la campana aún no admite el tipo «juego» (falta la 390)
    if (error && error.code === '23514') return avisarUnaVez('la campana no admite avisos de juegos', error)
    if (error && error.code !== '23505') throw error
  },
  async leidos(para, juego) {
    const { error } = await createServiceClient().from('notifications').update({ read: true }).eq('user_id', JUGADORES[para].id).eq('type', 'juego').eq('read', false).eq('datos->>juego', juego)
    if (error) throw error
  },
}

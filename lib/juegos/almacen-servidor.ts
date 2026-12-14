import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { esDificultad, esJuego, type Dificultad } from './catalogo'
import { rutaDeLaMesa } from './claves'
import { FIJOS, type FichaDePersona, type Persona } from './jugadores'
import type { Almacen, FilaDeResultado, GuardadoDeMesa } from './mesa-servidor'
import { esPersona, sitiosConPersona, type Sitio } from './puntos'

/**
 * LOS JUEGOS EN LA BASE DE DATOS. Solo el servidor (las tablas no tienen políticas):
 *   · `juegos_jugadores` (migración 393): las personas dadas de alta además de Raúl y Mario, con su número de persona.
 *   · `juegos_partidas` (migración 389): una fila por partida terminada, para la clasificación, la experiencia y los logros. Desde el 14 dic 2026
 *     cada fila lleva en `detalle.sitios` quién se sentaba en cada sitio (el usuario de cada persona o «maquina:<dificultad>»), en
 *     `detalle.ganadorSitio` el sitio que ganó y en `detalle.mesa` la clave de la mesa. Las de antes (Raúl contra Mario, o uno contra la máquina con
 *     `detalle.maquina`) se leen como siempre.
 *   · `juegos_mesas` (migración 390): cada mesa a medias, la banca de fichas del póker y lo que lleva puesto cada uno (la fila «sala»).
 *   · `notifications`: los avisos de «te toca» en la campana (tipo «juego», migración 390), que el cron también manda al móvil.
 * Si falta alguna tabla, los juegos siguen funcionando en memoria y lo dicen en el registro una vez.
 */
const falta = new Set<string>()
const avisarUnaVez = (que: string, e: { message?: string; code?: string }) => {
  if (falta.has(que)) return
  falta.add(que)
  console.error(`[juegos] ${que}: ${e.message ?? e.code} (¿falta lanzar la migración 390 o la 393?)`)
}
const sinTabla = (e: { code?: string } | null) => e?.code === '42P01' || e?.code === 'PGRST205'

/** Un sitio como se guarda: el usuario de la persona o «maquina:<dificultad>» */
function sitioGuardado(s: Sitio, personas: readonly FichaDePersona[]): string | null {
  if (esPersona(s)) return personas.find((p) => p.n === s.persona)?.id ?? null
  return `maquina:${s.maquina}`
}
function sitioLeido(x: unknown, porId: Map<string, Persona>): Sitio | null {
  if (typeof x !== 'string') return null
  if (x.startsWith('maquina:')) {
    const d = x.slice(8)
    return esDificultad(d) ? { maquina: d as Dificultad } : null
  }
  const p = porId.get(x)
  return p === undefined ? null : { persona: p }
}

export const ALMACEN_SUPABASE: Almacen = {
  nombre: 'supabase',
  async leerPersonas() {
    const { data, error } = await createServiceClient().from('juegos_jugadores').select('user_id, numero, nombre, activo').order('numero')
    if (error) {
      if (sinTabla(error)) {
        avisarUnaVez('sin la tabla de jugadores', error)
        return []
      }
      throw error
    }
    return (data ?? []).flatMap((f): FichaDePersona[] =>
      Number.isInteger(f.numero) && f.numero >= FIJOS.length ? [{ n: f.numero as number, id: f.user_id as string, nombre: String(f.nombre ?? '').trim() || `Jugador ${f.numero + 1}`, fijo: false, activo: f.activo !== false }] : [],
    )
  },
  async leer(personas) {
    const { data, error } = await createServiceClient().from('juegos_partidas').select('juego, ganador, empate, motivo, detalle, terminada_en').order('terminada_en', { ascending: false }).limit(5000)
    if (error) throw error
    const porId = new Map(personas.map((p) => [p.id, p.n]))
    const fijo = (id: unknown): Persona | null => (typeof id === 'string' && (id === FIJOS[0].id || id === FIJOS[1].id) ? (id === FIJOS[0].id ? 0 : 1) : null)
    return (data ?? []).flatMap((f): FilaDeResultado[] => {
      if (!esJuego(f.juego)) return []
      const { maquina: m, sitios: guardados, ganadorSitio, mesa, ...detalle } = ((f.detalle as Record<string, unknown>) ?? {}) as Record<string, unknown> & {
        maquina?: { humano?: unknown; dificultad?: unknown }
        sitios?: unknown
        ganadorSitio?: unknown
        mesa?: unknown
      }
      const base = { juego: f.juego, motivo: (f.motivo as string) ?? '', detalle, cuando: f.terminada_en as string }
      // Las de ahora: cada sitio con su persona o máquina
      if (Array.isArray(guardados)) {
        const sitios = guardados.map((x) => sitioLeido(x, porId))
        if (sitios.some((x) => x === null) || sitios.length < 2) return []
        const ganador = f.empate ? null : typeof ganadorSitio === 'number' && ganadorSitio >= 0 && ganadorSitio < sitios.length ? ganadorSitio : null
        if (!f.empate && ganador === null) return []
        return [{ ...base, sitios: sitios as Sitio[], ganador, mesa: typeof mesa === 'string' ? mesa : f.juego }]
      }
      // Las de antes contra la máquina: en la base solo está la persona (de ganador si ganó, de perdedor si perdió). La máquina en el otro sitio
      if (m && (m.humano === 0 || m.humano === 1) && esDificultad(m.dificultad)) {
        const h = m.humano as 0 | 1
        const sitios: Sitio[] = h === 0 ? [{ persona: 0 }, { maquina: m.dificultad }] : [{ maquina: m.dificultad }, { persona: 1 }]
        const ganador = f.empate ? null : f.ganador === FIJOS[h].id ? h : 1 - h
        return [{ ...base, sitios, ganador, mesa: `maquina:${f.juego}:${h}` }]
      }
      // Las de antes de Raúl contra Mario
      const ganador = f.empate ? null : fijo(f.ganador)
      if (!f.empate && ganador === null) return []
      return [{ ...base, sitios: [{ persona: 0 }, { persona: 1 }], ganador, mesa: f.juego }]
    })
  },
  async apuntar(f, personas) {
    const sitios = f.sitios.map((s) => sitioGuardado(s, personas))
    const idDe = (i: number | null) => {
      if (i === null) return null
      const s = f.sitios[i]
      return esPersona(s) ? sitioGuardado(s, personas) : null
    }
    // El perdedor solo tiene sentido a dos; a más, la clasificación sale de `detalle.sitios`
    const conPersona = sitiosConPersona(f.sitios)
    const perdedor = f.ganador !== null && f.sitios.length === 2 ? idDe(1 - f.ganador) : null
    const detalle = { ...f.detalle, sitios, ganadorSitio: f.ganador, mesa: f.mesa, personas: conPersona.length }
    const { error } = await createServiceClient()
      .from('juegos_partidas')
      .insert({ juego: f.juego, ganador: idDe(f.ganador), perdedor, empate: f.ganador === null, motivo: f.motivo, detalle, terminada_en: f.cuando })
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
  async borrarMesa(clave) {
    if (falta.has('sin la tabla de mesas')) return
    const { error } = await createServiceClient().from('juegos_mesas').delete().eq('clave', clave)
    if (error && !sinTabla(error)) throw error
  },
  async avisar(a) {
    const { error } = await createServiceClient()
      .from('notifications')
      .insert({
        user_id: a.paraId,
        type: 'juego',
        title: a.titulo.slice(0, 200),
        message: a.mensaje.slice(0, 600),
        clave: a.clave.slice(0, 200),
        datos: { app: 'juegos', juego: a.juego, mesa: a.mesa, ruta: rutaDeLaMesa(a.mesa) },
      })
    // 23505: ya estaba (la misma clave); 23514: la campana aún no admite el tipo «juego» (falta la 390)
    if (error && error.code === '23514') return avisarUnaVez('la campana no admite avisos de juegos', error)
    if (error && error.code !== '23505') throw error
  },
  async leidos(paraId, juego, mesa) {
    const s = createServiceClient()
    const { error } = await s.from('notifications').update({ read: true }).eq('user_id', paraId).eq('type', 'juego').eq('read', false).eq('datos->>mesa', mesa)
    if (error) throw error
    // Los de antes (sin la mesa) eran todos de la mesa de siempre de ese juego
    if (mesa === juego) {
      const { error: e2 } = await s.from('notifications').update({ read: true }).eq('user_id', paraId).eq('type', 'juego').eq('read', false).eq('datos->>juego', juego).is('datos->>mesa', null)
      if (e2) throw e2
    }
  },
}

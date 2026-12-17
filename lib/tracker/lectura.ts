import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { fetchAll } from '@/lib/supabase/paginacion'
import type { FilaAjustes } from '@/lib/tracker/escritorio'
import {
  agruparUsos,
  periodosInactivos,
  presenciaDe,
  pctActividad,
  resumenDeMinutos,
  tramosDeDiezMinutos,
  type CapturaDelDia,
  type FilaEquipo,
  type FilaUsoResumen,
  type MinutoDelDia,
  type PeriodoInactivo,
  type Presencia,
  type ResumenDelDia,
  type TramoDeDiez,
  type UsoAgrupado,
} from '@/lib/tracker/panel'
import { ALMACEN_CAPTURAS, faltaMigracion } from '@/lib/tracker/servidor'

/**
 * TRACKER DE ESCRITORIO · LO QUE LEE EL PANEL (servidor, clave de servicio). Quién puede llamar lo deciden las rutas
 * (/api/tracker/panel/*, casilla «tracker»). Las capturas salen con enlaces firmados de una hora: el almacén es privado.
 */

const VALIDEZ_ENLACES_S = 3600
const ROLES_DEL_EQUIPO = ['employee', 'admin', 'partner']
const COLUMNAS_EQUIPO = 'id, user_id, estado, estado_desde, ultimo_contacto_at, app_ahora, titulo_ahora, dominio_ahora, version_app, nombre_equipo, revocado_at, creado_at'

export class SinMigracion extends Error {}

export interface PersonaDelEquipo {
  id: string
  nombre: string
  email: string | null
  presencia: Presencia
  resumen: Pick<ResumenDelDia, 'conectadoSeg' | 'trabajadoSeg' | 'inactivoSeg' | 'activosSeg' | 'pct' | 'primeroMs' | 'ultimoMs'>
  capturas: number
  ultimaCaptura: { id: string; ms: number; mini: string | null; actividad: number | null } | null
}

export interface RespuestaEquipo {
  ahora: number
  personas: PersonaDelEquipo[]
  sinApp: Array<{ id: string; nombre: string }>
}

export interface RespuestaPersona {
  ahora: number
  persona: { id: string; nombre: string; email: string | null }
  presencia: Presencia
  resumen: ResumenDelDia
  tramos: TramoDeDiez[]
  inactividad: PeriodoInactivo[]
  usos: UsoAgrupado[]
  capturas: CapturaDelDia[]
  equipos: Array<Pick<FilaEquipo, 'id' | 'nombre_equipo' | 'version_app' | 'creado_at' | 'ultimo_contacto_at' | 'revocado_at' | 'estado'>>
}

async function firmar(s: SupabaseClient, rutas: string[]): Promise<Map<string, string>> {
  const salida = new Map<string, string>()
  const unicas = [...new Set(rutas.filter(Boolean))]
  for (let i = 0; i < unicas.length; i += 500) {
    const { data } = await s.storage.from(ALMACEN_CAPTURAS).createSignedUrls(unicas.slice(i, i + 500), VALIDEZ_ENLACES_S)
    for (const d of data ?? []) if (d.path && d.signedUrl) salida.set(d.path, d.signedUrl)
  }
  return salida
}

const nombreDe = (p: { full_name?: string | null; email?: string | null }) => (p.full_name || p.email || 'Sin nombre').trim()

/** «En directo»: cada persona con la app, cómo está ahora y su día (la ventana [desde, hasta)) */
export async function leerEquipo(s: SupabaseClient, desdeMs: number, hastaMs: number, ahoraMs = Date.now()): Promise<RespuestaEquipo> {
  const desde = new Date(desdeMs).toISOString()
  const hasta = new Date(hastaMs).toISOString()
  const [equipos, resumen, capturas, perfiles] = await Promise.all([
    s.from('tracker_equipos').select(COLUMNAS_EQUIPO).limit(2000),
    s.rpc('tracker_resumen_equipo', { p_desde: desde, p_hasta: hasta }),
    s.from('tracker_capturas').select('id, user_id, tomada_at, ruta_mini, actividad').gte('tomada_at', desde).lt('tomada_at', hasta).order('tomada_at', { ascending: false }).limit(5000),
    s.from('profiles').select('id, full_name, email, role').in('role', ROLES_DEL_EQUIPO),
  ])
  for (const r of [equipos, resumen, capturas]) {
    if (r.error && faltaMigracion(r.error)) throw new SinMigracion()
    if (r.error) throw r.error
  }

  const equiposPorPersona = new Map<string, FilaEquipo[]>()
  for (const e of (equipos.data ?? []) as FilaEquipo[]) equiposPorPersona.set(e.user_id, [...(equiposPorPersona.get(e.user_id) ?? []), e])

  type FilaResumen = { user_id: string; segundos: number; inactivos: number; activos: number; primero: string | null; ultimo: string | null }
  const resumenPorPersona = new Map<string, FilaResumen>()
  for (const f of (resumen.data ?? []) as FilaResumen[]) resumenPorPersona.set(f.user_id, f)

  const capturasPorPersona = new Map<string, { n: number; ultima: { id: string; ms: number; ruta: string; actividad: number | null } }>()
  for (const c of (capturas.data ?? []) as Array<{ id: string; user_id: string; tomada_at: string; ruta_mini: string; actividad: number | null }>) {
    const previa = capturasPorPersona.get(c.user_id)
    if (previa) previa.n++
    else capturasPorPersona.set(c.user_id, { n: 1, ultima: { id: c.id, ms: Date.parse(c.tomada_at), ruta: c.ruta_mini, actividad: c.actividad } })
  }
  const enlaces = await firmar(s, [...capturasPorPersona.values()].map((c) => c.ultima.ruta))

  const perfilPorId = new Map((perfiles.data ?? []).map((p) => [p.id as string, p]))
  const ids = new Set<string>([...equiposPorPersona.keys(), ...resumenPorPersona.keys()])
  const personas: PersonaDelEquipo[] = [...ids].map((id) => {
    const p = perfilPorId.get(id)
    const r = resumenPorPersona.get(id)
    const conectado = Number(r?.segundos ?? 0)
    const inactivo = Math.min(conectado, Number(r?.inactivos ?? 0))
    const activos = Number(r?.activos ?? 0)
    const c = capturasPorPersona.get(id)
    return {
      id,
      nombre: p ? nombreDe(p) : 'Persona borrada',
      email: (p?.email as string | null) ?? null,
      presencia: presenciaDe(equiposPorPersona.get(id) ?? [], ahoraMs),
      resumen: {
        conectadoSeg: conectado,
        trabajadoSeg: conectado - inactivo,
        inactivoSeg: inactivo,
        activosSeg: activos,
        pct: pctActividad(activos, conectado - inactivo),
        primeroMs: r?.primero ? Date.parse(r.primero) : null,
        ultimoMs: r?.ultimo ? Date.parse(r.ultimo) + 60_000 : null,
      },
      capturas: c?.n ?? 0,
      ultimaCaptura: c ? { id: c.ultima.id, ms: c.ultima.ms, mini: enlaces.get(c.ultima.ruta) ?? null, actividad: c.ultima.actividad } : null,
    }
  })

  const sinApp = (perfiles.data ?? [])
    .filter((p) => p.role === 'employee' && !equiposPorPersona.has(p.id as string))
    .map((p) => ({ id: p.id as string, nombre: nombreDe(p) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

  return { ahora: ahoraMs, personas, sinApp }
}

/** El día de una persona: minutos, tramos de 10 min con sus capturas, inactividad, programas y webs */
export async function leerPersona(s: SupabaseClient, userId: string, desdeMs: number, hastaMs: number, ahoraMs = Date.now()): Promise<RespuestaPersona | null> {
  const desde = new Date(desdeMs).toISOString()
  const hasta = new Date(hastaMs).toISOString()
  const { data: perfil } = await s.from('profiles').select('id, full_name, email').eq('id', userId).maybeSingle()
  if (!perfil) return null

  type FilaMin = { minuto: string; segundos: number; activos: number; inactivos: number; teclado: number; raton: number; app: string | null; dominio: string | null }
  type FilaCap = { id: string; tomada_at: string; ruta: string; ruta_mini: string; actividad: number | null; app: string | null; titulo: string | null; dominio: string | null; desenfocada: boolean; pantallas: number | null }
  let minutos: FilaMin[]
  try {
    minutos = await fetchAll<FilaMin>((a, b) =>
      s.from('tracker_minutos').select('minuto, segundos, activos, inactivos, teclado, raton, app, dominio').eq('user_id', userId).gte('minuto', desde).lt('minuto', hasta).order('minuto').range(a, b)
    )
  } catch (e) {
    if (faltaMigracion(e as { code?: string; message?: string })) throw new SinMigracion()
    throw e
  }
  const [capturas, usos, equipos] = await Promise.all([
    s.from('tracker_capturas').select('id, tomada_at, ruta, ruta_mini, actividad, app, titulo, dominio, desenfocada, pantallas').eq('user_id', userId).gte('tomada_at', desde).lt('tomada_at', hasta).order('tomada_at').limit(1000),
    s.rpc('tracker_usos_resumen', { p_user: userId, p_desde: desde, p_hasta: hasta }),
    s.from('tracker_equipos').select(COLUMNAS_EQUIPO).eq('user_id', userId).order('creado_at', { ascending: false }),
  ])
  for (const r of [capturas, usos, equipos]) if (r.error) throw faltaMigracion(r.error) ? new SinMigracion() : r.error

  const filasCap = (capturas.data ?? []) as FilaCap[]
  const enlaces = await firmar(s, filasCap.flatMap((c) => [c.ruta, c.ruta_mini]))
  const listaCapturas: CapturaDelDia[] = filasCap.map((c) => ({
    id: c.id,
    ms: Date.parse(c.tomada_at),
    mini: enlaces.get(c.ruta_mini) ?? null,
    grande: enlaces.get(c.ruta) ?? null,
    actividad: c.actividad,
    app: c.app,
    titulo: c.titulo,
    dominio: c.dominio,
    desenfocada: c.desenfocada,
    pantallas: c.pantallas,
  }))
  const delDia: MinutoDelDia[] = minutos.map((m) => ({
    ms: Date.parse(m.minuto),
    segundos: m.segundos,
    activos: m.activos,
    inactivos: m.inactivos,
    teclado: m.teclado,
    raton: m.raton,
    app: m.app,
    dominio: m.dominio,
  }))
  const filasEquipo = (equipos.data ?? []) as FilaEquipo[]

  return {
    ahora: ahoraMs,
    persona: { id: perfil.id as string, nombre: nombreDe(perfil), email: (perfil.email as string | null) ?? null },
    presencia: presenciaDe(filasEquipo, ahoraMs),
    resumen: resumenDeMinutos(delDia),
    tramos: tramosDeDiezMinutos(delDia, listaCapturas),
    inactividad: periodosInactivos(delDia),
    usos: agruparUsos(((usos.data ?? []) as FilaUsoResumen[]).map((u) => ({ ...u, segundos: Number(u.segundos), veces: Number(u.veces) }))),
    capturas: listaCapturas,
    equipos: filasEquipo.map((e) => ({ id: e.id, nombre_equipo: e.nombre_equipo, version_app: e.version_app, creado_at: e.creado_at, ultimo_contacto_at: e.ultimo_contacto_at, revocado_at: e.revocado_at, estado: e.estado })),
  }
}

export interface RespuestaAjustes {
  general: FilaAjustes
  personas: Array<FilaAjustes & { nombre: string }>
  equipo: Array<{ id: string; nombre: string }>
  equipos: Array<Pick<FilaEquipo, 'id' | 'user_id' | 'nombre_equipo' | 'version_app' | 'creado_at' | 'ultimo_contacto_at' | 'estado'> & { nombre: string }>
}

/** Los ajustes (general y por persona) y los ordenadores con la sesión abierta */
export async function leerAjustes(s: SupabaseClient): Promise<RespuestaAjustes> {
  const [ajustes, perfiles, equipos] = await Promise.all([
    s.from('tracker_ajustes').select('clave, capturas_cada_min, desenfocar, inactivo_tras_min, guardar_capturas_dias'),
    s.from('profiles').select('id, full_name, email, role').in('role', ROLES_DEL_EQUIPO),
    s.from('tracker_equipos').select(COLUMNAS_EQUIPO).is('revocado_at', null).order('ultimo_contacto_at', { ascending: false }),
  ])
  for (const r of [ajustes, equipos]) if (r.error) throw faltaMigracion(r.error) ? new SinMigracion() : r.error
  const nombres = new Map((perfiles.data ?? []).map((p) => [p.id as string, nombreDe(p)]))
  const filas = (ajustes.data ?? []) as FilaAjustes[]
  const general = filas.find((f) => f.clave === 'general') ?? { clave: 'general', capturas_cada_min: 10, desenfocar: false, inactivo_tras_min: 5, guardar_capturas_dias: 90 }
  return {
    general,
    personas: filas.filter((f) => f.clave !== 'general').map((f) => ({ ...f, nombre: nombres.get(f.clave) ?? 'Persona borrada' })),
    equipo: [...nombres.entries()].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    equipos: ((equipos.data ?? []) as FilaEquipo[]).map((e) => ({
      id: e.id,
      user_id: e.user_id,
      nombre: nombres.get(e.user_id) ?? 'Persona borrada',
      nombre_equipo: e.nombre_equipo,
      version_app: e.version_app,
      creado_at: e.creado_at,
      ultimo_contacto_at: e.ultimo_contacto_at,
      estado: e.estado,
    })),
  }
}

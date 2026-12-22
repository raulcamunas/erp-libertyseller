import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { resumirIntentos, type Correccion, type Intento, type PanelDeExamenes, type Persona } from './examen'

/**
 * LOS EXÁMENES ENTREGADOS (tabla `sops_examenes_intentos`, migración 407). Solo el servidor, con la clave de servicio. Sin la tabla no se rompe
 * nada: no hay notas que enseñar y entregar contesta que falta la migración.
 */
const faltaLaTabla = (e: { message?: string; code?: string } | null): boolean => Boolean(e && (e.code === '42P01' || e.code === 'PGRST205' || /sops_examenes_intentos/.test(e.message ?? '')))

export async function guardarIntento(usuario: string, manual: string, version: string, c: Correccion, segundos: number | null): Promise<{ ok: true } | { ok: false; error: string; estado: number }> {
  const service = createServiceClient()
  const { error } = await service.from('sops_examenes_intentos').insert({
    user_id: usuario, manual, version, aciertos: c.aciertos, total: c.total, aprobado: c.aprobado, respuestas: c.respuestas, segundos,
  })
  if (error) {
    if (faltaLaTabla(error)) return { ok: false, error: 'Falta lanzar la migración 407 (sops_examenes_intentos): el examen no se ha podido guardar.', estado: 409 }
    console.error('[sops] no se ha podido guardar el examen', error)
    return { ok: false, error: 'No se ha podido guardar el examen. Vuelve a entregarlo en un momento.', estado: 500 }
  }
  return { ok: true }
}

/** Lo que lleva una persona de cada manual, para su portada y para el examen: si ya aprobó, cuántas veces lo ha hecho y su mejor nota */
export interface MiNota { intentos: number; aprobado: string | null; mejor: { aciertos: number; total: number } }

export async function misNotas(usuario: string): Promise<Record<string, MiNota>> {
  const service = createServiceClient()
  const { data, error } = await service.from('sops_examenes_intentos').select('manual, aciertos, total, aprobado, entregado_at').eq('user_id', usuario).order('entregado_at', { ascending: true })
  if (error) {
    if (!faltaLaTabla(error)) console.error('[sops] no se han podido leer tus exámenes', error)
    return {}
  }
  const notas: Record<string, MiNota> = {}
  for (const i of (data ?? []) as Array<{ manual: string; aciertos: number; total: number; aprobado: boolean; entregado_at: string }>) {
    const n = notas[i.manual] ?? { intentos: 0, aprobado: null, mejor: { aciertos: i.aciertos, total: i.total } }
    n.intentos += 1
    if (i.aprobado && !n.aprobado) n.aprobado = i.entregado_at
    if (i.aciertos / i.total > n.mejor.aciertos / n.mejor.total) n.mejor = { aciertos: i.aciertos, total: i.total }
    notas[i.manual] = n
  }
  return notas
}

/**
 * El apartado de los administradores: todos los intentos, por persona y por pregunta. Salen siempre los de gestión administrativa (los SOP's son
 * para ellos), aunque no hayan hecho ninguno; de los demás, solo quien haya hecho alguno.
 */
export async function panelDeExamenes(): Promise<{ panel: PanelDeExamenes; migracion407: boolean }> {
  const service = createServiceClient()
  const [r, p] = await Promise.all([
    service.from('sops_examenes_intentos').select('user_id, manual, aciertos, total, aprobado, respuestas, entregado_at').order('entregado_at', { ascending: true }).limit(5000),
    service.from('profiles').select('id, full_name, email, role, puesto').in('role', ['admin', 'employee']),
  ])
  if (p.error) console.error('[sops] no se ha podido leer el equipo', p.error)
  const perfiles = ((p.data ?? []) as Array<{ id: string; full_name: string | null; email: string | null; role: string; puesto: string | null }>)
  const persona = (x: (typeof perfiles)[number]): Persona => ({ id: x.id, nombre: x.full_name?.trim() || x.email?.split('@')[0] || 'Sin nombre', puesto: x.puesto })
  const equipo = perfiles.filter((x) => x.role === 'employee' && x.puesto === 'gestion_administrativa').map(persona)
  const nombres = new Map(perfiles.map((x) => [x.id, persona(x)]))
  if (r.error) {
    if (!faltaLaTabla(r.error)) console.error('[sops] no se han podido leer los exámenes', r.error)
    return { panel: resumirIntentos([], equipo, nombres), migracion407: !faltaLaTabla(r.error) }
  }
  return { panel: resumirIntentos((r.data ?? []) as Intento[], equipo, nombres), migracion407: true }
}

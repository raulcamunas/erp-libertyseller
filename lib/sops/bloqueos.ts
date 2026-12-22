import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * LOS SOP'S BLOQUEADOS (Raúl, 22 dic 2026): un administrador bloquea un manual mientras se revisa. El equipo lo ve en gris («En revisión»)
 * y no lo puede abrir; los administradores lo leen igual, con un aviso arriba. Tabla `sops_bloqueados` (migración 404): sin ella no hay
 * nada bloqueado y bloquear contesta que falta la migración.
 */
export interface Bloqueo {
  desde: string
  quien: string | null
}

export const esAdminDeSops = (rol: string | null | undefined): boolean => rol === 'admin'

const faltaLaTabla = (e: { message?: string; code?: string } | null): boolean => Boolean(e && (e.code === '42P01' || e.code === 'PGRST205' || /sops_bloqueados/.test(e.message ?? '')))

export async function leerBloqueos(): Promise<{ bloqueos: Record<string, Bloqueo>; migracion404: boolean }> {
  const service = createServiceClient()
  const { data, error } = await service.from('sops_bloqueados').select('manual, bloqueado_por, bloqueado_at')
  if (error) {
    if (!faltaLaTabla(error)) console.error('[sops] no se han podido leer los bloqueos', error)
    return { bloqueos: {}, migracion404: !faltaLaTabla(error) }
  }
  const filas = (data ?? []) as Array<{ manual: string; bloqueado_por: string | null; bloqueado_at: string }>
  const ids = [...new Set(filas.map((f) => f.bloqueado_por).filter((x): x is string => Boolean(x)))]
  const nombres = new Map<string, string>()
  if (ids.length > 0) {
    const p = await service.from('profiles').select('id, full_name').in('id', ids)
    for (const x of (p.data ?? []) as Array<{ id: string; full_name: string | null }>) if (x.full_name) nombres.set(x.id, x.full_name.split(' ')[0])
  }
  const bloqueos: Record<string, Bloqueo> = {}
  for (const f of filas) bloqueos[f.manual] = { desde: f.bloqueado_at, quien: f.bloqueado_por ? nombres.get(f.bloqueado_por) ?? null : null }
  return { bloqueos, migracion404: true }
}

export async function cambiarBloqueo(manual: string, bloquear: boolean, usuario: string): Promise<{ ok: true } | { ok: false; error: string; estado: number }> {
  const service = createServiceClient()
  const r = bloquear
    ? await service.from('sops_bloqueados').upsert({ manual, bloqueado_por: usuario, bloqueado_at: new Date().toISOString() }, { onConflict: 'manual' })
    : await service.from('sops_bloqueados').delete().eq('manual', manual)
  if (r.error) {
    if (faltaLaTabla(r.error)) return { ok: false, error: 'Falta lanzar la migración 404 (sops_bloqueados).', estado: 409 }
    console.error('[sops] no se ha podido cambiar el bloqueo', r.error)
    return { ok: false, error: 'No se ha podido guardar. Vuelve a probar en un momento.', estado: 500 }
  }
  return { ok: true }
}

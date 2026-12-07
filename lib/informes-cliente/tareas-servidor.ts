import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { dentroDelPeriodo, mismoCliente, ordenarCandidatas, type TareaCandidata } from './tareas'

/**
 * Las tareas de Tareas Clientes que se le ofrecen al gestor para el informe de un cliente (SOLO SERVIDOR, solo lectura). Solo para el equipo: la ruta
 * que lo sirve no la abre un cliente. Sin cliente de Tareas Clientes que case, `cliente` = null y ninguna tarea.
 */
export async function tareasParaElInforme(inf: { amazonClientId: string; cliente: string; desde: string; hasta: string }): Promise<{ cliente: string | null; tareas: TareaCandidata[] }> {
  const s = createServiceClient()
  const { data: clientes, error } = await s.from('tc_clientes').select('id, nombre, vinculos, opciones').eq('activo', true)
  if (error) throw error
  const lista = (clientes ?? []) as Array<{ id: string; nombre: string; vinculos: Record<string, string> | null; opciones: { estados?: Array<{ nombre: string; grupo: string }> } | null }>
  const tc = lista.find((c) => c.vinculos?.amazon_client_id === inf.amazonClientId) ?? lista.find((c) => mismoCliente(c.nombre, inf.cliente)) ?? null
  if (!tc) return { cliente: null, tareas: [] }

  const hechos = new Set((tc.opciones?.estados ?? []).filter((e) => e.grupo === 'hecho').map((e) => e.nombre))
  const [{ data: tareas }, { data: movidas }] = await Promise.all([
    s.from('tc_tareas').select('id, titulo, estado, departamento, archivada, notion_editado, actualizado_en').eq('cliente_id', tc.id).order('actualizado_en', { ascending: false }).limit(600),
    s.from('tc_actividad').select('tarea_id, datos, creado_en').eq('cliente_id', tc.id).eq('tipo', 'movida').gte('creado_en', `${inf.desde}T00:00:00Z`).lte('creado_en', `${inf.hasta}T23:59:59Z`).limit(2000),
  ])
  const cerradasEnPeriodo = new Set(
    ((movidas ?? []) as Array<{ tarea_id: string | null; datos: { a?: string } | null }>).filter((m) => m.tarea_id && m.datos?.a && hechos.has(m.datos.a)).map((m) => m.tarea_id as string),
  )
  const candidatas: TareaCandidata[] = []
  for (const t of (tareas ?? []) as Array<{ id: string; titulo: string; estado: string; departamento: string | null; archivada: boolean; notion_editado: string | null; actualizado_en: string | null }>) {
    const titulo = (t.titulo ?? '').trim()
    if (!titulo) continue
    const hecha = hechos.has(t.estado)
    const enPeriodo = hecha && (cerradasEnPeriodo.has(t.id) || dentroDelPeriodo(t.notion_editado, inf.desde, inf.hasta))
    // Las archivadas solo si se cerraron en el periodo
    if (t.archivada && !enPeriodo) continue
    candidatas.push({ id: t.id, titulo, area: t.departamento, estado: t.estado, hecha, enPeriodo, tocada: t.notion_editado ?? t.actualizado_en })
  }
  return { cliente: tc.nombre, tareas: ordenarCandidatas(candidatas).slice(0, 150) }
}

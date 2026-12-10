import { createServiceClient } from '@/lib/supabase/service'
import { rutaDeAdjunto } from './adjuntos'
import { bloqueosCopiados, entradaDeCopia, MAX_TAREAS_A_COPIAR, subtareasCopiadas, type OrigenDeCopia } from './copiar'
import { crearTarea, ErrorDeTareas, esUuid, exigirAcceso, personasConAcceso, type Actor, type TareaLigera } from './servidor'
import { contarSubtareas } from './subtareas'
import { estadosDe, type ClienteTC } from './tipos'

/**
 * COPIAR TAREAS (pegar y «Duplicar»). SOLO SERVIDOR. Qué lleva una copia, en copiar.ts.
 *
 * Cada copia se crea con crearTarea, así que pasa por lo mismo que una tarea nueva: historial («creada», con la original), cola de Notion (si el cliente está conectado, sale
 * su página con el cuerpo) y aviso a quien se le asigna. Después se le copian las subtareas, los archivos y las dependencias. Lo que falla en una no impide las demás.
 */

const BUCKET_DE_ARCHIVOS = 'tareas-archivos'

export interface ResultadoDeCopia {
  tareas: TareaLigera[]
  fallidas: Array<{ id: string; motivo: string }>
  /** Lo que no se ha podido llevar tal cual (responsables sin acceso, archivos que no se copiaron…), para decirlo */
  avisos: string[]
}

export async function copiarTareas(actor: Actor, entrada: Record<string, unknown>): Promise<ResultadoDeCopia> {
  const ids = Array.isArray(entrada.ids) ? [...new Set(entrada.ids.filter(esUuid))] : []
  if (ids.length === 0) throw new ErrorDeTareas('No hay ninguna tarea que copiar.')
  if (ids.length > MAX_TAREAS_A_COPIAR) throw new ErrorDeTareas(`Se pueden copiar como mucho ${MAX_TAREAS_A_COPIAR} tareas a la vez.`)
  const clienteDestino = entrada.clienteId == null || entrada.clienteId === '' ? null : esUuid(entrada.clienteId) ? entrada.clienteId : undefined
  if (clienteDestino === undefined) throw new ErrorDeTareas('Ese cliente no existe.', 404)
  const estadoPedido = typeof entrada.estado === 'string' && entrada.estado.trim() ? entrada.estado.trim().slice(0, 80) : null

  const service = createServiceClient()
  const { data: filas, error } = await service.from('tc_tareas').select('*').in('id', ids)
  if (error) throw new ErrorDeTareas(`No se han podido leer las tareas: ${error.message}`, 500)
  // En el orden en que llegan (el del tablero): así las copias quedan en el mismo orden que las originales
  const porId = new Map(((filas ?? []) as OrigenDeCopia[]).map((t) => [t.id, t]))
  const origenes = ids.map((id) => porId.get(id)).filter((t): t is OrigenDeCopia => Boolean(t))
  if (origenes.length === 0) throw new ErrorDeTareas('Esas tareas ya no existen.', 404)
  for (const t of origenes) exigirAcceso(actor.clientes, t.cliente_id)
  if (clienteDestino) exigirAcceso(actor.clientes, clienteDestino)

  // Los clientes de destino (uno, o el de cada original) con sus columnas y su gente
  const destinos = [...new Set(origenes.map((t) => clienteDestino ?? t.cliente_id))]
  const { data: clientes } = await service.from('tc_clientes').select('*').in('id', destinos)
  const clientePorId = new Map(((clientes ?? []) as ClienteTC[]).map((c) => [c.id, c]))
  if (clienteDestino && !clientePorId.has(clienteDestino)) throw new ErrorDeTareas('Ese cliente no existe.', 404)
  const gente = new Map<string, Set<string>>()
  for (const id of destinos) gente.set(id, new Set((await personasConAcceso(id)).map((p) => p.id)))

  const resultado: ResultadoDeCopia = { tareas: [], fallidas: [], avisos: [] }
  const copias = new Map<string, string>()
  const creadas: Array<{ origen: OrigenDeCopia; nueva: TareaLigera; mismoCliente: boolean }> = []
  let responsablesFuera = 0

  for (const origen of origenes) {
    const clienteId = clienteDestino ?? origen.cliente_id
    const cliente = clientePorId.get(clienteId)
    if (!cliente) {
      resultado.fallidas.push({ id: origen.id, motivo: 'Su cliente ya no existe.' })
      continue
    }
    const personas = gente.get(clienteId) ?? new Set<string>()
    const mismoCliente = clienteId === origen.cliente_id
    try {
      const { campos, responsablesFuera: fuera } = entradaDeCopia(origen, { clienteId, estados: estadosDe(cliente).map((e) => e.nombre), personas, estadoPedido })
      responsablesFuera += fuera
      const nueva = await crearTarea(actor, {
        ...campos,
        clienteId,
        propiedades: origen.propiedades ?? undefined,
        copiaDe: origen.id,
        // En su mismo cliente y su misma columna, justo debajo de la original (como «Duplicar» en Notion); si no, al final de la columna
        ...(mismoCliente && campos.estado === origen.estado ? { despuesDe: origen.id } : {}),
      })
      copias.set(origen.id, nueva.id)
      creadas.push({ origen, nueva, mismoCliente })

      // Subtareas
      const { data: subtareas, error: errorDeSubtareas } = await service.from('tc_subtareas').select('titulo, hecha, responsable_id, fecha, orden').eq('tarea_id', origen.id)
      if (!errorDeSubtareas && (subtareas ?? []).length > 0) {
        const nuevas = subtareasCopiadas(subtareas as Array<{ titulo: string; hecha: boolean; responsable_id: string | null; fecha: string | null; orden: number }>, personas)
        const { error: errorAlCopiar } = await service.from('tc_subtareas').insert(nuevas.map((s) => ({ ...s, tarea_id: nueva.id })))
        if (errorAlCopiar) resultado.avisos.push(`«${origen.titulo || 'Sin título'}»: no se han podido copiar sus subtareas (${errorAlCopiar.message}).`)
        else {
          const { total, hechas } = contarSubtareas(nuevas)
          await service.from('tc_tareas').update({ subtareas_total: total, subtareas_hechas: hechas }).eq('id', nueva.id)
        }
      }

      // Archivos: se copian en el almacén (cada tarea con los suyos: borrar uno en la copia no lo borra en la original)
      const { data: adjuntos, error: errorDeAdjuntos } = await service.from('tc_adjuntos').select('nombre, ruta, tipo, tamano, subido_por, subido_nombre, visible_cliente').eq('tarea_id', origen.id)
      if (!errorDeAdjuntos && (adjuntos ?? []).length > 0) {
        let copiados = 0
        for (const a of adjuntos as Array<{ nombre: string; ruta: string; tipo: string; tamano: number; subido_por: string | null; subido_nombre: string | null; visible_cliente: boolean }>) {
          const id = crypto.randomUUID()
          const ruta = rutaDeAdjunto(nueva.id, id, a.nombre)
          const { error: errorDeAlmacen } = await service.storage.from(BUCKET_DE_ARCHIVOS).copy(a.ruta, ruta)
          if (errorDeAlmacen) continue
          const { error: errorDeFila } = await service.from('tc_adjuntos').insert({ id, tarea_id: nueva.id, nombre: a.nombre, ruta, tipo: a.tipo, tamano: a.tamano, subido_por: a.subido_por, subido_nombre: a.subido_nombre, visible_cliente: a.visible_cliente })
          if (errorDeFila) await service.storage.from(BUCKET_DE_ARCHIVOS).remove([ruta])
          else copiados += 1
        }
        if (copiados > 0) await service.from('tc_tareas').update({ adjuntos_total: copiados }).eq('id', nueva.id)
        if (copiados < adjuntos.length) resultado.avisos.push(`«${origen.titulo || 'Sin título'}»: se han copiado ${copiados} de sus ${adjuntos.length} archivos.`)
      }
    } catch (e) {
      resultado.fallidas.push({ id: origen.id, motivo: e instanceof Error ? e.message : 'No se ha podido copiar' })
    }
  }

  // Dependencias, cuando ya existen todas las copias (una copia puede depender de la copia de otra)
  for (const { origen, nueva, mismoCliente } of creadas) {
    const bloqueos = bloqueosCopiados(origen.bloqueada_por, copias, mismoCliente)
    if (bloqueos.length > 0) await service.from('tc_tareas').update({ bloqueada_por: bloqueos }).eq('id', nueva.id)
  }

  if (responsablesFuera > 0) resultado.avisos.push(`${responsablesFuera === 1 ? 'Un responsable no tiene' : `${responsablesFuera} responsables no tienen`} acceso a ese cliente y no se ${responsablesFuera === 1 ? 'ha' : 'han'} puesto.`)

  // Se devuelven como quedan (con sus contadores de subtareas y archivos), en el mismo orden
  const nuevasIds = creadas.map((c) => c.nueva.id)
  if (nuevasIds.length > 0) {
    const { data: finales } = await service.from('tc_tareas').select('*').in('id', nuevasIds)
    const finalPorId = new Map(((finales ?? []) as Array<TareaLigera & { contenido?: unknown; contenido_texto?: unknown }>).map(({ contenido: _c, contenido_texto: _t, ...t }) => [t.id, t as TareaLigera]))
    resultado.tareas = creadas.map((c) => finalPorId.get(c.nueva.id) ?? c.nueva)
  }
  return resultado
}

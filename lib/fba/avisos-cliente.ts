import { publicarEnElChat } from '@/lib/chat/sistema-servidor'
import { createServiceClient } from '@/lib/supabase/service'
import { cruzarClientes } from '@/lib/tareas-clientes/automaticas'
import { elegirDestinatarios, textosDelPaso, urlDelPaso, type Destinatarios, type PasoDelCliente } from './avisos-cliente-reglas'
import { destinatariosDelGrupo } from './plan-avisos'

/**
 * EL CLIENTE HA HECHO ALGO CON SU ENVÍO: AVISO AL EQUIPO QUE LO LLEVA (17 dic 2026, Raúl). SOLO ESCRIBE AVISOS.
 * ============================================================================================================
 * Cuándo (lo llaman las rutas, solo si quien lo hace es el CLIENTE, desde su enlace o con su usuario del ERP):
 *   · propuesta_aceptada  pulsa «Acepto» en su enlace (lib/fba/portal.ts). Queda pendiente de que la agencia la apruebe.
 *   · aprobada            aprueba el envío con su usuario del ERP (ruta de estado, borrador → aprobada).
 *   · encaje_terminado    «He terminado de encajar», desde el enlace o el ERP (antes lib/fba/encaje-aviso.ts).
 *   · cajas_reabiertas    vuelve de «Lista» a «Encajando» con su usuario del ERP: que nadie cree el envío con cajas viejas.
 *
 * A quién: los managers (admins) y quien tiene ese cliente asignado en Tareas Clientes (reglas en avisos-cliente-reglas.ts). En la campana
 * (`notifications`, tipo `fba_alerta`, con `datos.paso`: la campana suena, avisa en el escritorio y asoma abajo a la derecha) y en
 * #notificaciones-erp sin repetir la campana (`avisar: false`). La clave lleva la hora del paso: repetirlo (reabrir y volver a terminar) vuelve
 * a avisar; llamarlo dos veces por el mismo paso, no.
 *
 * Nunca lanza: que no salga un aviso no puede deshacer lo que ha hecho el cliente.
 */

type Servicio = ReturnType<typeof createServiceClient>

/** Quién tiene asignado en Tareas Clientes al cliente de Amazon `clienteId`, más los admins */
export async function destinatariosDelCliente(service: Servicio, clienteId: string): Promise<Destinatarios> {
  const [perfiles, tc, amazon] = await Promise.all([
    service.from('profiles').select('id, role').in('role', ['admin', 'employee']),
    service.from('tc_clientes').select('id, nombre, vinculos, gestor_id').eq('activo', true),
    service.from('amazon_clients').select('id, name'),
  ])
  if (perfiles.error) throw perfiles.error
  // Sin la 398 no hay gestor_id: se lee sin él (y sin gestor se tira del grupo de siempre)
  let filasTc = (tc.data ?? []) as Array<{ id: string; nombre: string; vinculos: Record<string, string> | null; gestor_id?: string | null }>
  if (tc.error) {
    const sinGestor = await service.from('tc_clientes').select('id, nombre, vinculos').eq('activo', true)
    filasTc = (sinGestor.data ?? []) as typeof filasTc
  }
  const tareas = filasTc.map((c) => ({ id: c.id, nombre: c.nombre, amazonClientId: c.vinculos?.amazon_client_id ?? null }))
  const listaAmazon = ((amazon.data ?? []) as Array<{ id: string; name: string | null }>).map((a) => ({ id: a.id, nombre: a.name ?? '' }))
  const tcId = cruzarClientes(tareas, listaAmazon).porAmazon.get(clienteId) ?? null

  const fila = tcId ? filasTc.find((c) => c.id === tcId) : undefined
  let conAcceso: string[] = []
  if (tcId) {
    const { data } = await service.from('tc_acceso_clientes').select('usuario_id').eq('cliente_id', tcId)
    conAcceso = ((data ?? []) as Array<{ usuario_id: string }>).map((a) => a.usuario_id)
  }
  const entrada = { perfiles: (perfiles.data ?? []) as Array<{ id: string; role: string }>, gestorId: fila?.gestor_id ?? null, conAcceso }
  const elegidos = elegirDestinatarios({ ...entrada, grupo: [] })
  if (elegidos.origen === 'tareas') return elegidos
  // Nadie asignado: el grupo de siempre de Remesas (solo se lee si hace falta)
  return elegirDestinatarios({ ...entrada, grupo: await destinatariosDelGrupo(service, clienteId) })
}

export interface DetalleDelPaso {
  desde: 'enlace' | 'cliente'
  /** La hora del paso (aprobada_at, lista_at, cliente_acepto_at…): va en la clave */
  at: string
  firma?: string | null
  cambios?: number
  comentario?: string | null
}

export async function avisarPasoDelCliente(service: Servicio, remesaId: string, paso: PasoDelCliente, detalle: DetalleDelPaso): Promise<void> {
  try {
    const { data: r } = await service.from('fba_remesas').select('id, nombre, client_id').eq('id', remesaId).maybeSingle()
    const remesa = r as { id: string; nombre: string | null; client_id: string | null } | null
    if (!remesa?.client_id) return
    const [{ data: c }, { data: lineas }, { count: cajas }] = await Promise.all([
      service.from('amazon_clients').select('name').eq('id', remesa.client_id).maybeSingle(),
      service.from('fba_remesa_lineas').select('unidades').eq('remesa_id', remesaId).gt('unidades', 0),
      service.from('fba_cajas').select('id', { count: 'exact', head: true }).eq('remesa_id', remesaId),
    ])
    const cliente = (c as { name: string | null } | null)?.name?.trim() || 'Un cliente'
    const unidades = ((lineas ?? []) as Array<{ unidades: number }>).reduce((a, l) => a + (l.unidades || 0), 0)
    const { titulo, cuerpo } = textosDelPaso(paso, {
      cliente,
      envio: remesa.nombre,
      unidades,
      cajas: cajas ?? 0,
      desde: detalle.desde,
      firma: detalle.firma,
      cambios: detalle.cambios,
      comentario: detalle.comentario,
    })
    const url = urlDelPaso(remesa.client_id, remesaId)
    const clave = `fba_${paso}:${remesaId}:${detalle.at}`

    const { ids } = await destinatariosDelCliente(service, remesa.client_id)
    if (ids.length > 0) {
      const filas = ids.map((userId) => ({
        user_id: userId,
        type: 'fba_alerta',
        title: titulo,
        message: cuerpo,
        clave,
        datos: { app: 'remesas', paso, clienteId: remesa.client_id, remesaId, url },
      }))
      const { error } = await service.from('notifications').upsert(filas, { onConflict: 'user_id,clave', ignoreDuplicates: true })
      if (error) console.error('[fba/avisos-cliente] campana', error.message)
    }
    await publicarEnElChat({ clave, titulo, cuerpo, avisar: false })
  } catch (error) {
    console.error('[fba/avisos-cliente]', paso, remesaId, error)
  }
}

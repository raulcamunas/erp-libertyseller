/**
 * LO QUE HACE EL CLIENTE CON UN ENVÍO: QUIÉN SE ENTERA Y QUÉ SE LE DICE (17 dic 2026, Raúl). PURO: sin base ni red.
 * ==============================================================================================================
 * «Quiero que se le avise en una notificación a cada empleado asignado a ese cliente en Tareas clientes (y a los managers claro)».
 *
 *   · Los managers son los administradores: se enteran siempre.
 *   · «Asignado a ese cliente en Tareas Clientes» es quien lo GESTIONA (la cara de «Gestiona · …» de la tarjeta, `tc_clientes.gestor_id`) y
 *     quien tenga ese cliente marcado a mano en «Quién ve qué» (`tc_acceso_clientes`). Sin filas ahí «ve todos», y eso no es estar asignado.
 *   · Si el cliente no tiene a nadie asignado (no está en Tareas Clientes, o está pero sin gestor), el aviso va a quien lo recibía hasta hoy:
 *     admins y empleados con la casilla de Remesas. Mejor un aviso de más que un envío del cliente que nadie ve.
 *
 * Solo personas de la agencia (admin o empleado): nunca un cliente ni un partner, aunque estén en una de esas listas.
 */

export type PasoDelCliente = 'propuesta_aceptada' | 'aprobada' | 'encaje_terminado' | 'cajas_reabiertas'

export interface PerfilDeAgencia {
  id: string
  role: string
}

export interface EntradaDestinatarios {
  /** Perfiles de admin y empleado (cualquier otro rol se descarta aquí también) */
  perfiles: readonly PerfilDeAgencia[]
  /** `tc_clientes.gestor_id` del cliente de Tareas que casa con el de Amazon, o null */
  gestorId: string | null
  /** `tc_acceso_clientes.usuario_id` de ese cliente de Tareas */
  conAcceso: readonly string[]
  /** El grupo de siempre de Remesas (`destinatariosDelGrupo`): solo se usa si no hay nadie asignado */
  grupo: readonly string[]
}

export interface Destinatarios {
  ids: string[]
  /** Los asignados en Tareas Clientes (sin los admins), para contarlo */
  asignados: string[]
  /** De dónde salen los que no son admin */
  origen: 'tareas' | 'grupo'
}

export function elegirDestinatarios(e: EntradaDestinatarios): Destinatarios {
  const agencia = new Map(e.perfiles.filter((p) => p.role === 'admin' || p.role === 'employee').map((p) => [p.id, p.role] as const))
  const admins = e.perfiles.filter((p) => p.role === 'admin').map((p) => p.id)
  const asignados = [...new Set([e.gestorId, ...e.conAcceso].filter((x): x is string => !!x && agencia.has(x)))].filter((id) => agencia.get(id) !== 'admin')
  const gestorEsAdmin = !!e.gestorId && agencia.get(e.gestorId) === 'admin'
  // Un admin que gestiona el cliente también cuenta como asignado: no hace falta tirar del grupo
  if (asignados.length > 0 || gestorEsAdmin) return { ids: [...new Set([...admins, ...asignados])], asignados, origen: 'tareas' }
  const grupo = e.grupo.filter((id) => agencia.has(id))
  return { ids: [...new Set([...admins, ...grupo])], asignados: [], origen: 'grupo' }
}

export interface DatosDelAviso {
  cliente: string
  /** El nombre del envío; vacío = «su envío» */
  envio: string | null
  unidades: number
  cajas: number
  /** Desde dónde lo hizo: su enlace público o su usuario del ERP */
  desde: 'enlace' | 'cliente'
  /** Para la propuesta aceptada: con qué nombre firmó, cuántas líneas cambió y su comentario */
  firma?: string | null
  cambios?: number
  comentario?: string | null
}

const recortar = (t: string, max: number): string => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t)
const uds = (n: number) => `${n.toLocaleString('es-ES')} ud`
const cajasTxt = (n: number) => `${n} ${n === 1 ? 'caja' : 'cajas'}`

/** El titular y el texto de la campana (100 y 260 caracteres, como el resto de avisos de Remesas) */
export function textosDelPaso(paso: PasoDelCliente, d: DatosDelAviso): { titulo: string; cuerpo: string } {
  const nombre = `«${d.envio?.trim() || 'su envío'}»`
  const desdeEnlace = d.desde === 'enlace' ? ', desde su enlace' : ''
  let titulo: string
  let cuerpo: string
  switch (paso) {
    case 'propuesta_aceptada': {
      titulo = `${d.cliente} ha aceptado la propuesta`
      const cambios = d.cambios ?? 0
      const como = cambios > 0 ? `con ${cambios} ${cambios === 1 ? 'cambio' : 'cambios'}` : 'tal cual se la mandamos'
      const cifras = d.unidades > 0 ? ` (${uds(d.unidades)})` : ''
      const comentario = d.comentario?.trim() ? ` Comenta: «${recortar(d.comentario.trim(), 80)}».` : ''
      cuerpo = `${nombre}${cifras}, ${como}. Revísala y apruébala.${comentario}`
      break
    }
    case 'aprobada': {
      titulo = `${d.cliente} ha aprobado el envío`
      const cifras = d.unidades > 0 ? ` (${uds(d.unidades)})` : ''
      cuerpo = `${nombre}${cifras} está aprobado${desdeEnlace}. Ya se pueden imprimir las etiquetas.`
      break
    }
    case 'encaje_terminado': {
      titulo = `${d.cliente} ha terminado de encajar`
      const cifras = [d.unidades > 0 ? uds(d.unidades) : null, d.cajas > 0 ? cajasTxt(d.cajas) : null].filter(Boolean).join(' · ')
      cuerpo = `${nombre}${cifras ? ` (${cifras})` : ''} está lista para enviar${desdeEnlace}. Toca crear el envío en Amazon.`
      break
    }
    case 'cajas_reabiertas': {
      titulo = `${d.cliente} ha vuelto a abrir las cajas`
      cuerpo = `${nombre} vuelve a «Encajando»${desdeEnlace}: espera a que termine antes de crear el envío en Amazon.`
      break
    }
  }
  return { titulo: recortar(titulo, 100), cuerpo: recortar(cuerpo, 260) }
}

/** Adónde lleva el aviso: el cliente en Remesas con ese envío abierto (la página elige Pedidos o Enviados por el estado) */
export function urlDelPaso(clienteId: string, remesaId: string): string {
  return `/dashboard/remesas?vista=cliente&cliente=${encodeURIComponent(clienteId)}&remesa=${encodeURIComponent(remesaId)}`
}

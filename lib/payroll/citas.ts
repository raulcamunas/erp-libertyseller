import { madridDayKey } from '@/lib/payroll/cost'
import { cycleKeyForDate } from '@/lib/types/payroll'

/**
 * EL DESGLOSE DE LAS CITAS DE UN CICLO — PURO.
 * ============================================
 *
 * «De 10 agendadas, 7 cualificadas y 3 no presentadas» (Raúl, 15 dic 2026). Lo enseña «Mis Horas»: cada comercial el suyo en su
 * ciclo, y quien supervisa el de todos en la pestaña «Equipo». Son números, no dinero: el dinero sigue saliendo de cycleCostForUser.
 *
 *   · Cuentan las citas de la Agenda de esa persona (`comercial_id`) que no son externas, por el DÍA DE LA CITA en España dentro del
 *     ciclo del 15 al 14: el mismo criterio con el que se pagan las cualificadas, así «cualificadas» aquí y en las comisiones es lo mismo.
 *   · «Agendadas» son TODAS, salgan como salgan, y el resto de casillas las reparten sin solaparse: cualificadas + semi + no
 *     cualificadas + no presentadas + canceladas + pendientes = agendadas. Así los números cuadran a simple vista.
 *   · «Pendientes» = todavía sin resultado (agendada, confirmada o re-agendada): una cita de la semana que viene o una que nadie ha
 *     marcado aún. No es lo mismo que un «no»: por eso va aparte.
 *   · Las citas que un admin suma a mano en «Mis Horas» no están aquí: no son de la Agenda y no tienen resultado.
 */

export interface CitaParaContar {
  comercial_id: string | null
  status: string
  start_time: string
}

export interface DesgloseDeCitas {
  agendadas: number
  cualificadas: number
  semi: number
  noCualificadas: number
  noPresentadas: number
  canceladas: number
  pendientes: number
}

export type CasillaDeCita = Exclude<keyof DesgloseDeCitas, 'agendadas'>

/** En qué casilla cae cada estado de la Agenda. Uno que no se conozca cuenta como pendiente: mejor eso que perderlo */
export function casillaDeEstado(status: string): CasillaDeCita {
  switch (status) {
    case 'qualified':
      return 'cualificadas'
    case 'semi_qualified':
      return 'semi'
    case 'not_qualified':
      return 'noCualificadas'
    case 'no_show':
      return 'noPresentadas'
    case 'cancelled':
      return 'canceladas'
    default:
      return 'pendientes'
  }
}

export const DESGLOSE_VACIO: Readonly<DesgloseDeCitas> = Object.freeze({
  agendadas: 0,
  cualificadas: 0,
  semi: 0,
  noCualificadas: 0,
  noPresentadas: 0,
  canceladas: 0,
  pendientes: 0,
})

/** El desglose de cada persona en un ciclo, de una pasada. Quien no tenga ninguna no sale en el mapa (léelo con `?? DESGLOSE_VACIO`) */
export function desglosePorPersona(citas: readonly CitaParaContar[], claveCiclo: string): Map<string, DesgloseDeCitas> {
  const porPersona = new Map<string, DesgloseDeCitas>()
  for (const c of citas) {
    if (!c.comercial_id || !c.start_time) continue
    if (cycleKeyForDate(madridDayKey(c.start_time)) !== claveCiclo) continue
    let d = porPersona.get(c.comercial_id)
    if (!d) porPersona.set(c.comercial_id, (d = { ...DESGLOSE_VACIO }))
    d.agendadas += 1
    d[casillaDeEstado(c.status)] += 1
  }
  return porPersona
}

/** El de una persona */
export function desgloseDe(citas: readonly CitaParaContar[], userId: string, claveCiclo: string): DesgloseDeCitas {
  return desglosePorPersona(
    citas.filter((c) => c.comercial_id === userId),
    claveCiclo,
  ).get(userId) ?? { ...DESGLOSE_VACIO }
}

/** La suma de varios (el total del equipo) */
export function sumarDesgloses(desgloses: Iterable<DesgloseDeCitas>): DesgloseDeCitas {
  const t = { ...DESGLOSE_VACIO }
  for (const d of desgloses) for (const k of Object.keys(t) as Array<keyof DesgloseDeCitas>) t[k] += d[k]
  return t
}

/**
 * El porcentaje de cualificación: cualificadas y semi sobre las que YA TIENEN resultado y se celebraban (sin canceladas ni
 * pendientes, que todavía no dicen nada). null si no hay ninguna con resultado: un 0 % ahí sería mentira.
 */
export function tasaDeCualificacion(d: DesgloseDeCitas): number | null {
  const conResultado = d.cualificadas + d.semi + d.noCualificadas + d.noPresentadas
  return conResultado > 0 ? (d.cualificadas + d.semi) / conResultado : null
}

/** Las casillas en el orden en que se enseñan, con su nombre y su color (tonos de Insignia) */
export const CASILLAS_DE_CITA: ReadonlyArray<{ id: CasillaDeCita; nombre: string; corto: string; tono: 'verde' | 'violeta' | 'rojo' | 'gris' | 'azul' | 'ambar' }> = [
  { id: 'cualificadas', nombre: 'Cualificadas', corto: 'cualif.', tono: 'verde' },
  { id: 'semi', nombre: 'Semi-cualificadas', corto: 'semi', tono: 'violeta' },
  { id: 'noCualificadas', nombre: 'No cualificadas', corto: 'no cualif.', tono: 'rojo' },
  { id: 'noPresentadas', nombre: 'No presentadas', corto: 'no present.', tono: 'ambar' },
  { id: 'canceladas', nombre: 'Canceladas', corto: 'cancel.', tono: 'gris' },
  { id: 'pendientes', nombre: 'Pendientes', corto: 'pend.', tono: 'azul' },
]

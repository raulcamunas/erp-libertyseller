import { crmContact, type CrmClientWithDetails, type CrmStage } from '@/lib/types/crm'
import { toMadrid } from '@/lib/timezone'
import { pestanaDe } from './pestanas'

/**
 * EL CRM COMO UNA TABLA (al estilo de la base de LEADS de Notion que usaba el equipo).
 * ====================================================================================
 * Una fila por cliente con lo que se mira cada día: estado, próximo paso, fecha, propuesta, reuniones, responsable y cómo contactarle. Se ordena por cualquier columna y se
 * agrupa en «Abiertos», «Cerrados» o «Todos». Solo salen las fichas que el equipo mete (a mano o con «Mover a CRM clientes» desde la cita): las citas agendadas no entran solas
 * (migración 396). Aquí solo está la lógica pura (qué filas, en qué orden, qué va en el calendario): la pantalla es
 * components/crm/hub/TablaCrm.tsx, CalendarioCrm.tsx y TableroCrm.tsx.
 */

export type GrupoDeLaTabla = 'abiertos' | 'cerrado' | 'todos'

export const GRUPOS_DE_LA_TABLA: ReadonlyArray<{ id: GrupoDeLaTabla; nombre: string }> = [
  { id: 'abiertos', nombre: 'Abiertos' },
  { id: 'cerrado', nombre: 'Cerrados' },
  { id: 'todos', nombre: 'Todos' },
]

export function enElGrupo(stage: CrmStage, grupo: GrupoDeLaTabla): boolean {
  if (grupo === 'todos') return true
  const cerrado = pestanaDe(stage) === 'cerrado'
  return grupo === 'cerrado' ? cerrado : !cerrado
}

/** Las fases de un cliente abierto, en el orden del embudo (los chips de «Abiertos» y las columnas del tablero) */
export const FASES_ABIERTAS: readonly CrmStage[] = ['nuevo', 'seguimiento', 'propuesta_enviada', 'revision_propuesta', 'negociacion']

export function contarPorGrupo(clientes: readonly { stage: CrmStage }[]): Record<GrupoDeLaTabla, number> {
  const r: Record<GrupoDeLaTabla, number> = { abiertos: 0, cerrado: 0, todos: 0 }
  for (const c of clientes) for (const g of GRUPOS_DE_LA_TABLA) if (enElGrupo(c.stage, g.id)) r[g.id]++
  return r
}

/** El orden del embudo, para ordenar por estado y para las columnas del tablero */
export const FASES_EN_ORDEN: readonly CrmStage[] = ['nuevo', 'seguimiento', 'propuesta_enviada', 'revision_propuesta', 'negociacion', 'ganado', 'perdido']

/** El nombre de cada estado en la tabla */
export const ESTADO_EN_LA_TABLA: Record<CrmStage, string> = {
  nuevo: 'Nuevo',
  seguimiento: 'En seguimiento',
  propuesta_enviada: 'Propuesta enviada',
  revision_propuesta: 'Revisión de propuesta',
  negociacion: 'Negociación',
  ganado: 'Cliente cerrado',
  perdido: 'Perdido',
}

export type ColumnaOrdenable = 'nombre' | 'estado' | 'accion' | 'fecha' | 'documentos' | 'reuniones' | 'responsable' | 'comercial' | 'contacto' | 'alta'

export interface OrdenDeLaTabla {
  columna: ColumnaOrdenable
  sentido: 'asc' | 'desc'
}

/** Lo que la tabla sabe de cada cliente además de su ficha */
export interface DatosDeLaFila {
  documentos: ReadonlyMap<string, number>
  reuniones: ReadonlyMap<string, number>
  /** La toma de contacto más reciente (ISO) */
  ultimoContacto: ReadonlyMap<string, string>
  /** El nombre de cada persona (dirección y comerciales), para ordenar por quién lo lleva */
  nombres: ReadonlyMap<string, string>
}

/** Lo que se muestra como nombre de la fila: la empresa y, debajo, la persona */
export function nombreDeLaFila(c: CrmClientWithDetails): { titulo: string; persona: string | null } {
  const k = crmContact(c)
  const empresa = k.company?.trim() || null
  const persona = k.name?.trim() || null
  return empresa ? { titulo: empresa, persona: persona && persona.toLowerCase() !== empresa.toLowerCase() ? persona : null } : { titulo: persona || 'Sin nombre', persona: null }
}

type Valor = string | number | null

function valorDe(c: CrmClientWithDetails, columna: ColumnaOrdenable, datos: DatosDeLaFila): Valor {
  switch (columna) {
    case 'nombre':
      return nombreDeLaFila(c).titulo.toLocaleLowerCase('es')
    case 'estado':
      return FASES_EN_ORDEN.indexOf(c.stage)
    case 'accion':
      return c.next_action?.trim() ? c.next_action.trim().toLocaleLowerCase('es') : null
    case 'fecha':
      return c.next_action_date ? c.next_action_date.slice(0, 10) : null
    case 'documentos':
      return datos.documentos.get(c.id) ?? 0
    case 'reuniones':
      return datos.reuniones.get(c.id) ?? 0
    case 'responsable':
      return c.owner_id ? (datos.nombres.get(c.owner_id)?.toLocaleLowerCase('es') ?? null) : null
    case 'comercial':
      // El comercial que trajo al cliente: el de su cita (los dados de alta a mano no tienen)
      return c.appointment?.comercial?.full_name?.toLocaleLowerCase('es') ?? null
    case 'contacto':
      return datos.ultimoContacto.get(c.id) ?? null
    case 'alta':
      return c.created_at ?? null
  }
}

/**
 * Ordena por una columna. Lo vacío va SIEMPRE al final, se ordene hacia arriba o hacia abajo (una fecha que falta no es «la más antigua»). Con el mismo valor, por nombre.
 */
export function ordenarTabla(filas: readonly CrmClientWithDetails[], orden: OrdenDeLaTabla, datos: DatosDeLaFila): CrmClientWithDetails[] {
  const signo = orden.sentido === 'asc' ? 1 : -1
  const conValor = filas.map((c) => ({ c, v: valorDe(c, orden.columna, datos), n: nombreDeLaFila(c).titulo }))
  conValor.sort((a, b) => {
    if (a.v === null && b.v !== null) return 1
    if (b.v === null && a.v !== null) return -1
    if (a.v !== null && b.v !== null && a.v !== b.v) {
      const cmp = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), 'es')
      if (cmp !== 0) return cmp * signo
    }
    return a.n.localeCompare(b.n, 'es')
  })
  return conValor.map((x) => x.c)
}

/* ------------------------------------------------------------------ */
/* El orden a mano (arrastrar las filas, como en Notion)               */
/* ------------------------------------------------------------------ */

const conPosicion = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v)
/** El hueco entre dos filas al numerar de nuevo: deja sitio para muchas idas y venidas a mitad de camino antes de tener que renumerar */
const PASO = 1024

/**
 * EL ORDEN DE SIEMPRE CUANDO YA SE HA COLOCADO ALGO A MANO: primero las que aún no tienen sitio (las nuevas, por fecha de llamar, para que se vean),
 * luego las colocadas, por su posición. Si nadie ha arrastrado nada todavía, es el orden por fecha de llamar de antes.
 */
export function ordenarAMano(filas: readonly CrmClientWithDetails[], datos: DatosDeLaFila): CrmClientWithDetails[] {
  const sinSitio = ordenarTabla(filas.filter((c) => !conPosicion(c.posicion)), { columna: 'fecha', sentido: 'asc' }, datos)
  const colocadas = filas.filter((c) => conPosicion(c.posicion)).sort((a, b) => (a.posicion as number) - (b.posicion as number))
  return [...sinSitio, ...colocadas]
}

/**
 * SOLTAR UNA FILA ENCIMA O DEBAJO DE OTRA: las posiciones que hay que guardar. Lo normal es una sola (la de la fila movida, a mitad de camino entre
 * sus vecinas); si las vecinas no tienen sitio todavía o ya no cabe nada entre ellas, se renumera la lista entera (solo las que cambian).
 * `lista` es la lista COMPLETA en el orden de ahora, no solo lo que se ve con un filtro, para que lo oculto no se descoloque.
 */
export function moverFila(lista: ReadonlyArray<{ id: string; posicion?: number | null }>, id: string, destino: string, antes: boolean): Array<{ id: string; posicion: number }> {
  if (id === destino) return []
  const movida = lista.find((x) => x.id === id)
  const sin = lista.filter((x) => x.id !== id)
  const i = sin.findIndex((x) => x.id === destino)
  if (!movida || i < 0) return []
  const k = antes ? i : i + 1
  const previa = sin[k - 1]
  const siguiente = sin[k]
  // ¿Ya está ahí? (soltarla justo encima de la que tiene debajo, o debajo de la que tiene encima)
  if (lista.indexOf(movida) === k && lista[k - 1] === previa) return []
  const p = previa?.posicion
  const n = siguiente?.posicion
  if ((!previa || conPosicion(p)) && (!siguiente || conPosicion(n))) {
    if (previa && siguiente && conPosicion(p) && conPosicion(n)) {
      if (n - p > 1e-6) return [{ id, posicion: (p + n) / 2 }]
    } else if (previa && conPosicion(p)) return [{ id, posicion: p + PASO }]
    else if (siguiente && conPosicion(n)) return [{ id, posicion: n - PASO }]
    else return [{ id, posicion: PASO }]
  }
  const nueva = [...sin.slice(0, k), movida, ...sin.slice(k)]
  return nueva.map((x, j) => ({ id: x.id, posicion: (j + 1) * PASO, antes: x.posicion })).filter((x) => x.antes !== x.posicion).map(({ id: i2, posicion }) => ({ id: i2, posicion }))
}

/** Clic en una cabecera: primero hacia arriba, luego hacia abajo, luego vuelve al orden de siempre (null) */
export function siguienteOrden(actual: OrdenDeLaTabla | null, columna: ColumnaOrdenable): OrdenDeLaTabla | null {
  if (!actual || actual.columna !== columna) return { columna, sentido: columna === 'documentos' || columna === 'reuniones' || columna === 'contacto' ? 'desc' : 'asc' }
  if (actual.sentido === (columna === 'documentos' || columna === 'reuniones' || columna === 'contacto' ? 'desc' : 'asc')) return { columna, sentido: actual.sentido === 'asc' ? 'desc' : 'asc' }
  return null
}

/* ------------------------------------------------------------------ */
/* El calendario                                                       */
/* ------------------------------------------------------------------ */

export interface EventoDelCalendario {
  clientId: string
  /** yyyy-MM-dd en hora de España */
  dia: string
  titulo: string
  /** El próximo paso */
  detalle: string | null
  stage: CrmStage
}

const dosCifras = (n: number) => String(n).padStart(2, '0')

export function diaEnMadrid(iso: string): string {
  const d = toMadrid(new Date(iso))
  return `${d.getFullYear()}-${dosCifras(d.getMonth() + 1)}-${dosCifras(d.getDate())}`
}

/** Lo que va en el calendario: el próximo paso de cada cliente en su fecha (los cerrados no: ya no hay nada que hacer) */
export function eventosDelCalendario(clientes: readonly CrmClientWithDetails[]): EventoDelCalendario[] {
  const r: EventoDelCalendario[] = []
  for (const c of clientes) {
    if (!c.next_action_date || c.stage === 'ganado' || c.stage === 'perdido') continue
    r.push({ clientId: c.id, dia: c.next_action_date.slice(0, 10), titulo: nombreDeLaFila(c).titulo, detalle: c.next_action?.trim() || null, stage: c.stage })
  }
  return r.sort((a, b) => a.dia.localeCompare(b.dia) || a.titulo.localeCompare(b.titulo, 'es'))
}

/** Las semanas (de lunes a domingo) que cubren un mes: 5 o 6 filas de 7 días, con los días de los meses de al lado para completar */
export function semanasDelMes(anio: number, mes0: number): string[][] {
  const primero = new Date(Date.UTC(anio, mes0, 1))
  const desplazamiento = (primero.getUTCDay() + 6) % 7
  const inicio = new Date(Date.UTC(anio, mes0, 1 - desplazamiento))
  const semanas: string[][] = []
  for (let s = 0; s < 6; s++) {
    const semana: string[] = []
    for (let d = 0; d < 7; d++) {
      const x = new Date(inicio.getTime() + (s * 7 + d) * 86_400_000)
      semana.push(`${x.getUTCFullYear()}-${dosCifras(x.getUTCMonth() + 1)}-${dosCifras(x.getUTCDate())}`)
    }
    // La sexta semana solo si todavía tiene días del mes
    if (s === 5 && Number(semana[0].slice(5, 7)) !== mes0 + 1) break
    semanas.push(semana)
  }
  return semanas
}

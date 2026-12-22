/**
 * EL PLANIFICADOR DE UN CLIENTE, EN EUROS Y DE UN VISTAZO (pestaña «Planificador» de Remesas). PURO: se prueba con planificador-vista.prueba.ts.
 *
 * No calcula nada nuevo del plan: toma las líneas que ya calcula el planificador (lib/fba/planificador.ts) y les pone el coste de cada
 * referencia para hablar en dinero, como el planificador de Sellerboard:
 *
 *   · Hay que actuar   referencias que piden envío ya o pronto: unidades, dinero necesario (cantidad × coste) y ventas en riesgo
 *   · En Amazon        lo vendible y reservado: unidades, coste y ventas potenciales (unidades × precio)
 *   · De camino        lo enviado que aún no se puede vender
 *   · En preparación   lo que está en remesas sin enviar (borrador, aprobada, encajando, lista)
 *   · Propuesto        lo que recomienda mandar el plan
 *
 * El tramo (ya · pronto · no · aparte) es el de `tramoDeLinea`, la misma regla que el panel «Reponer» y las alertas: nunca se contradicen.
 * Un coste que no se sabe es `null` y no suma: las tarjetas dicen cuántas referencias no lo tienen.
 */
import type { LineaPlan } from './plan-tipos'
import { FUERA_SIN_ROTURA } from './rotura-linea'

export type TramoPlanificador = 'ya' | 'pronto' | 'no' | 'aparte'

type Linea = Pick<
  LineaPlan,
  | 'sku' | 'asin' | 'fnsku' | 'nombre' | 'modelo' | 'talla' | 'precio' | 'moneda'
  | 'vendibles' | 'deCamino' | 'comprometido' | 'reservadas' | 'ritmo' | 'ritmoPrevisto'
  | 'coberturaDias' | 'coberturaConLoQueViene' | 'fechaRotura' | 'decidirAntesDe' | 'salirAntesDe'
  | 'cantidad' | 'cajas' | 'caja' | 'eurosEnRiesgo' | 'prioridad' | 'fuera' | 'avisos' | 'porque' | 'ajusteIa'
>

export interface FilaPlanificador {
  sku: string; asin: string | null; fnsku: string | null; nombre: string | null; variante: string | null
  tramo: TramoPlanificador
  enAmazon: number; reservadas: number; deCamino: number; enPreparacion: number
  /** Unidades al día (la previsión del plan; si no hay, la media reciente) */
  ritmo: number | null
  /** Días que aguanta lo que hay en Amazon */
  diasQueQuedan: number | null
  /** Días hasta la fecha en la que hay que decidir el envío (negativo = ya vamos tarde). null = no hay que mandar */
  diasParaDecidir: number | null
  salirAntesDe: string | null
  cantidad: number; cajas: number | null
  /** Se manda de N en N (pestaña «Múltiplos» o la caja deducida de sus envíos): el campo «Mandar» se lleva a ese múltiplo. null = de una en una o va por modelo */
  multiplo: number | null; multiploOrigen: 'sku' | 'deducida' | 'cliente' | null
  coste: number | null; precio: number | null
  /** (en Amazon + reservadas) × coste */
  valorInventario: number | null
  /** cantidad × coste */
  dineroNecesario: number | null
  eurosEnRiesgo: number | null
  porque: string
  ia: string | null
}

export interface BloquePlanificador {
  referencias: number; unidades: number
  /** Suma del coste de las unidades (solo las que tienen coste) */
  coste: number
  /** Suma de unidades × precio */
  ventas: number
  /** Referencias con unidades y sin coste conocido */
  sinCoste: number
}

export interface ResumenPlanificador {
  actuar: BloquePlanificador & { ya: number; pronto: number; eurosEnRiesgo: number; primeraDecision: string | null }
  enAmazon: BloquePlanificador
  deCamino: BloquePlanificador
  enPreparacion: BloquePlanificador
  propuesto: BloquePlanificador
}

const DIA = 86_400_000
const diasEntre = (desde: string, hasta: string): number => Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / DIA)
const red2 = (x: number) => Math.round(x * 100) / 100

/** El mismo tramo que el panel «Reponer» y las alertas (components/remesas/reposicion/cuando-reponer.ts) */
export function tramoDe(l: Pick<Linea, 'prioridad' | 'fuera' | 'cantidad' | 'avisos'>): TramoPlanificador {
  const tardeOUrgente = l.prioridad === 'tarde' || l.prioridad === 'urgente'
  if (l.fuera === null && l.cantidad > 0) {
    if (tardeOUrgente) return 'ya'
    if (l.prioridad === 'esta_semana' || l.prioridad === 'proximas_2' || l.prioridad === 'este_mes') return 'pronto'
    return 'no'
  }
  if (l.cantidad === 0 && l.avisos.includes('recortada_capacidad') && tardeOUrgente) return 'ya'
  if (l.fuera && FUERA_SIN_ROTURA.includes(l.fuera) && l.fuera !== 'exceso') return 'aparte'
  if (l.fuera === 'parado' || l.fuera === 'antiguo') return 'aparte'
  return 'no'
}

export function filaDe(l: Linea, coste: number | null, hoy: string): FilaPlanificador {
  const ritmo = l.ritmoPrevisto ?? l.ritmo.previsto ?? l.ritmo.base ?? null
  const reservadas = l.reservadas ?? 0
  const tramo = tramoDe(l)
  const pide = l.cantidad > 0 && l.fuera === null
  const c = coste != null && Number.isFinite(coste) && coste > 0 ? coste : null
  const variante = l.modelo && l.talla ? `${l.modelo} · ${l.talla}` : l.talla ?? null
  return {
    sku: l.sku, asin: l.asin, fnsku: l.fnsku, nombre: l.nombre, variante,
    tramo,
    enAmazon: l.vendibles, reservadas, deCamino: l.deCamino, enPreparacion: l.comprometido,
    ritmo: ritmo != null && Number.isFinite(ritmo) ? Math.round(ritmo * 100) / 100 : null,
    diasQueQuedan: l.coberturaDias != null ? Math.round(l.coberturaDias) : null,
    diasParaDecidir: pide && l.decidirAntesDe ? diasEntre(hoy, l.decidirAntesDe) : null,
    salirAntesDe: pide ? l.salirAntesDe : null,
    cantidad: pide ? l.cantidad : 0,
    cajas: pide ? l.cajas : null,
    multiplo: !l.modelo && l.caja && l.caja.unidades > 1 ? l.caja.unidades : null,
    multiploOrigen: !l.modelo && l.caja && l.caja.unidades > 1 ? l.caja.origen : null,
    coste: c, precio: l.precio,
    valorInventario: c != null ? red2((l.vendibles + reservadas) * c) : null,
    dineroNecesario: c != null && pide ? red2(l.cantidad * c) : null,
    eurosEnRiesgo: l.eurosEnRiesgo,
    porque: l.porque,
    ia: l.ajusteIa?.motivo ?? null,
  }
}

const vacio = (): BloquePlanificador => ({ referencias: 0, unidades: 0, coste: 0, ventas: 0, sinCoste: 0 })

function sumar(b: BloquePlanificador, unidades: number, coste: number | null, precio: number | null) {
  if (unidades <= 0) return
  b.referencias++
  b.unidades += unidades
  if (coste != null) b.coste += unidades * coste
  else b.sinCoste++
  if (precio != null && precio > 0) b.ventas += unidades * precio
}

const redondear = (b: BloquePlanificador): BloquePlanificador => ({ ...b, coste: red2(b.coste), ventas: red2(b.ventas) })

export function resumenPlanificador(filas: readonly FilaPlanificador[]): ResumenPlanificador {
  const actuar = { ...vacio(), ya: 0, pronto: 0, eurosEnRiesgo: 0, primeraDecision: null as string | null }
  const enAmazon = vacio(), deCamino = vacio(), enPreparacion = vacio(), propuesto = vacio()
  for (const f of filas) {
    sumar(enAmazon, f.enAmazon + f.reservadas, f.coste, f.precio)
    sumar(deCamino, f.deCamino, f.coste, f.precio)
    sumar(enPreparacion, f.enPreparacion, f.coste, f.precio)
    sumar(propuesto, f.cantidad, f.coste, f.precio)
    if ((f.tramo === 'ya' || f.tramo === 'pronto') && f.cantidad > 0) {
      sumar(actuar, f.cantidad, f.coste, f.precio)
      if (f.tramo === 'ya') actuar.ya++
      else actuar.pronto++
      actuar.eurosEnRiesgo += f.eurosEnRiesgo ?? 0
      if (f.salirAntesDe && (!actuar.primeraDecision || f.salirAntesDe < actuar.primeraDecision)) actuar.primeraDecision = f.salirAntesDe
    }
  }
  return {
    actuar: { ...actuar, ...redondear(actuar), eurosEnRiesgo: red2(actuar.eurosEnRiesgo) },
    enAmazon: redondear(enAmazon), deCamino: redondear(deCamino), enPreparacion: redondear(enPreparacion), propuesto: redondear(propuesto),
  }
}

export type FiltroPlanificador = 'actuar' | 'ya' | 'pronto' | 'todo' | 'parado'

export const FILTROS_PLANIFICADOR: ReadonlyArray<{ id: FiltroPlanificador; texto: string }> = [
  { id: 'actuar', texto: 'Hay que mandar' },
  { id: 'ya', texto: 'Urgente' },
  { id: 'pronto', texto: 'Pronto' },
  { id: 'todo', texto: 'Todo el catálogo' },
  { id: 'parado', texto: 'Sin ventas o parado' },
]

export function pasaFiltroPlanificador(f: FilaPlanificador, filtro: FiltroPlanificador): boolean {
  switch (filtro) {
    case 'actuar': return (f.tramo === 'ya' || f.tramo === 'pronto') && f.cantidad > 0
    case 'ya': return f.tramo === 'ya'
    case 'pronto': return f.tramo === 'pronto'
    case 'parado': return f.tramo === 'aparte'
    default: return true
  }
}

export function buscarEnFila(f: FilaPlanificador, texto: string): boolean {
  const t = texto.trim().toLowerCase()
  if (!t) return true
  return [f.sku, f.asin, f.fnsku, f.nombre, f.variante].some((x) => x?.toLowerCase().includes(t))
}

const PESO: Record<TramoPlanificador, number> = { ya: 0, pronto: 1, no: 2, aparte: 3 }

/** Lo urgente arriba; dentro, lo que antes hay que decidir y, después, lo que más dinero arriesga */
export function ordenarFilas(filas: readonly FilaPlanificador[]): FilaPlanificador[] {
  return [...filas].sort((a, b) =>
    PESO[a.tramo] - PESO[b.tramo]
    || (a.diasParaDecidir ?? 9999) - (b.diasParaDecidir ?? 9999)
    || (b.eurosEnRiesgo ?? 0) - (a.eurosEnRiesgo ?? 0)
    || (a.diasQueQuedan ?? 9999) - (b.diasQueQuedan ?? 9999)
    || a.sku.localeCompare(b.sku))
}

/**
 * El color de los días que le quedan, medido contra el plazo del cliente (lo que tarda un envío en estar a la venta): rojo si se agota
 * antes de que pueda llegar uno nuevo, ámbar si llega justo (dentro del margen), verde si hay holgura. Sin plazo, 7 y 14 días.
 */
export function tonoDeDias(dias: number | null, plazo?: { hastaLaVenta: number; margen: number } | null): 'rojo' | 'ambar' | 'verde' | 'gris' {
  if (dias == null) return 'gris'
  const rojo = plazo ? plazo.hastaLaVenta : 7
  const ambar = plazo ? plazo.hastaLaVenta + plazo.margen : 14
  if (dias < rojo) return 'rojo'
  if (dias < ambar) return 'ambar'
  return 'verde'
}

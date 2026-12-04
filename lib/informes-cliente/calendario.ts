/**
 * EL CALENDARIO DE INFORMES, POR SEMANAS DEL AÑO. PURO (sin base de datos): lo usan la ruta, la pantalla y sus pruebas.
 *
 * Raúl, 4 dic 2026: igual para todos los clientes y semana a semana (lunes a domingo; se prepara el lunes):
 *   · la semana del primer lunes del mes → el MENSUAL del mes anterior entero (del 1 al último día, ya cerrado);
 *   · la semana del día 15 → el QUINCENAL (los 14 días que acaban el domingo anterior);
 *   · todas las demás → el SEMANAL (los 7 días que acaban el domingo anterior). Un mes con dos semanales seguidos, da igual.
 * La regla está en lib/cuentas/ciclo.ts (tipoDeInformeDeLaSemana) porque «Cuentas de clientes» la usa también para su paso del informe.
 */
import { tipoDeInformeDeLaSemana } from '@/lib/cuentas/ciclo'
import type { TipoInforme } from './tipos'

export { tipoDeInformeDeLaSemana }

export interface ClienteDelCalendario {
  amazonClientId: string
  nombre: string
}

export interface Cita {
  amazonClientId: string
  cliente: string
  /** El lunes en que toca prepararlo */
  dia: string
  tipo: TipoInforme
  /** Número de semana del año (ISO 8601: la semana 1 es la del primer jueves) */
  semana: number
  desde: string
  hasta: string
}

const DIA = 86_400_000
const masDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10)
const lunesDe = (d: string) => masDias(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7))

/** Número de semana ISO de la semana de ese día */
export function semanaDelAnio(fecha: string): number {
  const jueves = Date.parse(`${masDias(lunesDe(fecha), 3)}T12:00:00Z`)
  const anio = new Date(jueves).getUTCFullYear()
  return 1 + Math.floor((jueves - Date.UTC(anio, 0, 1, 12)) / (7 * DIA))
}

/** Los lunes de las semanas ISO de un año (52 o 53) */
export function lunesDelAnio(anio: number): string[] {
  // La semana 1 es la que tiene el 4 de enero
  const primero = lunesDe(`${anio}-01-04`)
  const out: string[] = []
  for (let l = primero; ; l = masDias(l, 7)) {
    const jueves = masDias(l, 3)
    if (Number(jueves.slice(0, 4)) !== anio) break
    out.push(l)
  }
  return out
}

/** Los días (AAAA-MM-DD) que se ven en el mes: de lunes a domingo, de la semana del día 1 a la del último */
export function diasDeLaRejilla(mes: string): string[] {
  const primero = `${mes}-01`
  const inicio = lunesDe(primero)
  const [a, m] = mes.split('-').map(Number)
  const ultimo = new Date(Date.UTC(a, m, 0, 12)).toISOString().slice(0, 10)
  const fin = masDias(lunesDe(ultimo), 6)
  const out: string[] = []
  for (let d = inicio; d <= fin; d = masDias(d, 1)) out.push(d)
  return out
}

/**
 * El periodo de un informe hecho un día: el semanal y el quincenal acaban el domingo anterior; el mensual es el mes natural cerrado (el anterior al de
 * `hoy`). Para la semana de un lunes, `periodoPropuesto(tipo, lunes)` da el periodo de su informe.
 */
export function periodoPropuesto(tipo: TipoInforme, hoy: string): { desde: string; hasta: string } {
  if (tipo === 'mensual') {
    const [a, m] = hoy.split('-').map(Number)
    const fin = new Date(Date.UTC(a, m - 1, 0, 12)).toISOString().slice(0, 10)
    return { desde: `${fin.slice(0, 7)}-01`, hasta: fin }
  }
  const hasta = masDias(lunesDe(hoy), -1)
  return { desde: masDias(hasta, -(tipo === 'quincenal' ? 13 : 6)), hasta }
}

/** Lo que toca a cada cliente en cada lunes de las semanas que se ven en el mes */
export function citasDelMes(clientes: readonly ClienteDelCalendario[], mes: string): Cita[] {
  const lunes = diasDeLaRejilla(mes).filter((_, i) => i % 7 === 0)
  const out: Cita[] = []
  for (const l of lunes) {
    const tipo = tipoDeInformeDeLaSemana(l)
    const p = periodoPropuesto(tipo, l)
    for (const c of clientes) out.push({ amazonClientId: c.amazonClientId, cliente: c.nombre, dia: l, tipo, semana: semanaDelAnio(l), desde: p.desde, hasta: p.hasta })
  }
  return out.sort((a, b) => a.dia.localeCompare(b.dia) || a.cliente.localeCompare(b.cliente, 'es'))
}

/** El plan del año: cada semana con su tipo, para la tira de 52 semanas */
export function planDelAnio(anio: number): Array<{ lunes: string; semana: number; tipo: TipoInforme }> {
  return lunesDelAnio(anio).map((l, i) => ({ lunes: l, semana: i + 1, tipo: tipoDeInformeDeLaSemana(l) }))
}

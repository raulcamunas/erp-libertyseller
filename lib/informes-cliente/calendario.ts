/**
 * EL CALENDARIO DE INFORMES. PURO (sin base de datos): lo usan la ruta y sus pruebas.
 *
 * Sigue el ciclo S1–S4 de cada cuenta (lib/cuentas/ciclo.ts), el mismo que marca los pasos en «Cuentas de clientes»: cada LUNES toca el informe de esa
 * semana del ciclo (S1 semanal, S2 quincenal, S3 semanal, S4 mensual) y mira los días que acaban el domingo anterior. Un cliente sin fecha de inicio
 * del ciclo no tiene calendario: se le puede preparar un informe a mano.
 */
import { semanaDelCiclo, ventanaDelInforme, type Semana } from '@/lib/cuentas/ciclo'
import type { TipoInforme } from './tipos'

const tipoDeSemana = (s: Semana): TipoInforme => (s === 4 ? 'mensual' : s === 2 ? 'quincenal' : 'semanal')

export interface ClienteDelCalendario {
  amazonClientId: string
  nombre: string
  cicloInicio: string | null
}

export interface Cita {
  amazonClientId: string
  cliente: string
  /** El lunes en que toca prepararlo */
  dia: string
  tipo: TipoInforme
  semana: Semana
  desde: string
  hasta: string
}

const DIA = 86_400_000
const masDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10)

/** Los días (AAAA-MM-DD) que se ven en la rejilla del mes: de lunes a domingo, de la semana del día 1 a la del último */
export function diasDeLaRejilla(mes: string): string[] {
  const primero = `${mes}-01`
  const dow = (new Date(`${primero}T12:00:00Z`).getUTCDay() + 6) % 7
  const inicio = masDias(primero, -dow)
  const fin = (() => {
    const [a, m] = mes.split('-').map(Number)
    const ultimo = new Date(Date.UTC(a, m, 0, 12)).toISOString().slice(0, 10)
    const d = (new Date(`${ultimo}T12:00:00Z`).getUTCDay() + 6) % 7
    return masDias(ultimo, 6 - d)
  })()
  const out: string[] = []
  for (let d = inicio; d <= fin; d = masDias(d, 1)) out.push(d)
  return out
}

/** Lo que toca a cada cliente en los lunes de la rejilla del mes */
export function citasDelMes(clientes: readonly ClienteDelCalendario[], mes: string): Cita[] {
  const lunes = diasDeLaRejilla(mes).filter((_, i) => i % 7 === 0)
  const out: Cita[] = []
  for (const c of clientes) {
    if (!c.cicloInicio) continue
    for (const l of lunes) {
      const s = semanaDelCiclo(c.cicloInicio, l)
      if (!s) continue
      const v = ventanaDelInforme(s)
      out.push({ amazonClientId: c.amazonClientId, cliente: c.nombre, dia: l, tipo: tipoDeSemana(s.semana), semana: s.semana, desde: v.desde, hasta: v.hasta })
    }
  }
  return out.sort((a, b) => a.dia.localeCompare(b.dia) || a.cliente.localeCompare(b.cliente, 'es'))
}

/** El periodo que se propone para un informe nuevo hecho a mano: el que acaba el domingo pasado */
export function periodoPropuesto(tipo: TipoInforme, hoy: string): { desde: string; hasta: string } {
  const dow = (new Date(`${hoy}T12:00:00Z`).getUTCDay() + 6) % 7
  const hasta = masDias(hoy, -dow - 1)
  if (tipo === 'mensual') {
    // El mes natural cerrado: del 1 al último día del mes pasado
    const [a, m] = hoy.split('-').map(Number)
    const fin = new Date(Date.UTC(a, m - 1, 0, 12)).toISOString().slice(0, 10)
    return { desde: `${fin.slice(0, 7)}-01`, hasta: fin }
  }
  return { desde: masDias(hasta, -(tipo === 'quincenal' ? 13 : 6)), hasta }
}

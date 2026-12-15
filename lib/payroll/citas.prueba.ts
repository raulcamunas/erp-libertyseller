import { casillaDeEstado, desgloseDe, desglosePorPersona, sumarDesgloses, tasaDeCualificacion, DESGLOSE_VACIO } from '@/lib/payroll/citas'
import { horaPropiaEn, resolveRate, type PayrollRate } from '@/lib/types/payroll'
import { cycleCostForUser } from '@/lib/payroll/cost'

let fallos = 0
let comprobaciones = 0
function igual(nombre: string, real: unknown, esperado: unknown) {
  comprobaciones += 1
  const a = JSON.stringify(real)
  const b = JSON.stringify(esperado)
  const bien = a === b
  if (!bien) fallos += 1
  console.log(`  ${bien ? 'OK  ' : 'MAL '}  ${nombre}${bien ? '' : ` → ${a}, esperaba ${b}`}`)
}

const ANA = 'ana'
const LUIS = 'luis'
// Ciclo del 15 nov al 14 dic de 2026
const CICLO = '2026-11-15'
const cita = (comercial_id: string | null, status: string, start_time: string) => ({ comercial_id, status, start_time })

console.log('Desglose de citas por ciclo')
const citas = [
  cita(ANA, 'qualified', '2026-11-20T10:00:00Z'),
  cita(ANA, 'qualified', '2026-12-01T10:00:00Z'),
  cita(ANA, 'semi_qualified', '2026-12-02T10:00:00Z'),
  cita(ANA, 'not_qualified', '2026-12-03T10:00:00Z'),
  cita(ANA, 'no_show', '2026-12-04T10:00:00Z'),
  cita(ANA, 'cancelled', '2026-12-05T10:00:00Z'),
  cita(ANA, 'scheduled', '2026-12-10T10:00:00Z'),
  cita(ANA, 'rescheduled', '2026-12-11T10:00:00Z'),
  // 14 dic a las 23:30 en España (22:30 UTC): sigue siendo del ciclo
  cita(ANA, 'confirmed', '2026-12-14T22:30:00Z'),
  // 14 dic a las 23:30 UTC = 15 dic a las 00:30 en España: ya es del ciclo siguiente
  cita(ANA, 'qualified', '2026-12-14T23:30:00Z'),
  // 14 nov: del ciclo anterior
  cita(ANA, 'qualified', '2026-11-14T10:00:00Z'),
  cita(LUIS, 'no_show', '2026-11-30T10:00:00Z'),
  cita(null, 'qualified', '2026-11-30T10:00:00Z'),
]
const ana = desgloseDe(citas, ANA, CICLO)
igual('Ana: 9 agendadas en el ciclo (fuera la del 14 nov y la de las 00:30 del 15 dic en España)', ana.agendadas, 9)
igual('Ana: 2 cualificadas, 1 semi, 1 no cualificada, 1 no presentada, 1 cancelada, 3 pendientes', ana, {
  agendadas: 9,
  cualificadas: 2,
  semi: 1,
  noCualificadas: 1,
  noPresentadas: 1,
  canceladas: 1,
  pendientes: 3,
})
igual('Las casillas suman las agendadas', ana.cualificadas + ana.semi + ana.noCualificadas + ana.noPresentadas + ana.canceladas + ana.pendientes, ana.agendadas)
const todos = desglosePorPersona(citas, CICLO)
igual('Luis: 1 agendada, 1 no presentada', todos.get(LUIS), { ...DESGLOSE_VACIO, agendadas: 1, noPresentadas: 1 })
igual('Una cita sin comercial no cuenta para nadie', [...todos.keys()].sort(), [ANA, LUIS])
igual('Quien no tiene citas: todo a cero', desgloseDe(citas, 'nadie', CICLO), DESGLOSE_VACIO)
igual('El total del equipo suma a todos', sumarDesgloses(todos.values()).agendadas, 10)
igual('Un estado desconocido cuenta como pendiente (no se pierde)', casillaDeEstado('inventado'), 'pendientes')
igual('Cualificación: (2+1) de 5 con resultado = 60 %', tasaDeCualificacion(ana), 0.6)
igual('Sin ninguna con resultado no hay porcentaje (no un 0 %)', tasaDeCualificacion({ ...DESGLOSE_VACIO, agendadas: 2, pendientes: 2 }), null)
igual('Siguiente ciclo: la de las 00:30 del 15 dic', desgloseDe(citas, ANA, '2026-12-15').cualificadas, 1)

console.log('\nPrecio por hora propio (migración 395)')
const fila = (period_start: string, user_id: string | null, hourly_rate: number, commission_per_appointment = 40, semi: number | null = 15): PayrollRate => ({
  id: `${period_start}-${user_id}`,
  period_start,
  user_id,
  hourly_rate,
  commission_per_appointment,
  commission_per_semi_qualified: semi,
  created_at: '',
  updated_at: '',
})
const rates = [fila('2026-12-01', null, 3.5), fila('2027-01-01', null, 3.5), fila('2026-12-15', 'jhanna', 6, 0, null), fila('2027-02-01', 'jhanna', 7, 0, null)]
igual('Sin persona: la hora general', resolveRate(rates, '2026-12-20').hourly, 3.5)
igual('Otra persona: la hora general', resolveRate(rates, '2026-12-20', 'ana').hourly, 3.5)
igual('Jhanna antes del 15 dic: la general', resolveRate(rates, '2026-12-14', 'jhanna').hourly, 3.5)
igual('Jhanna desde el 15 dic: la suya', resolveRate(rates, '2026-12-15', 'jhanna').hourly, 6)
igual('…y sigue en enero (rige hasta que otra suya la sustituya)', resolveRate(rates, '2027-01-20', 'jhanna').hourly, 6)
igual('…y en febrero, la nueva', resolveRate(rates, '2027-02-03', 'jhanna').hourly, 7)
igual('La cita y la semi siguen siendo las del mes (no las de su fila)', [resolveRate(rates, '2026-12-20', 'jhanna').commission, resolveRate(rates, '2026-12-20', 'jhanna').commissionSemi], [40, 15])
igual('Marca de hora propia', [resolveRate(rates, '2026-12-20', 'jhanna').horaPropia, resolveRate(rates, '2026-12-20', 'ana').horaPropia], [true, false])
igual('horaPropiaEn: null antes de su primera fila', horaPropiaEn(rates, 'jhanna', '2026-12-01'), null)
const horas = [
  { id: 'h1', user_id: 'jhanna', work_date: '2026-12-15', hours: 8, note: null, created_at: '', updated_at: '' },
  { id: 'h2', user_id: 'jhanna', work_date: '2027-01-10', hours: 4, note: null, created_at: '', updated_at: '' },
  { id: 'h3', user_id: 'ana', work_date: '2026-12-15', hours: 8, note: null, created_at: '', updated_at: '' },
]
const qualified = [{ comercial_id: 'jhanna', status: 'qualified', start_time: '2026-12-16T10:00:00Z' }]
const coste = cycleCostForUser('jhanna', { periodKey: '2026-12-15', hours: horas, rates, qualified, manual: [] })
igual('Ciclo 15 dic–14 ene de Jhanna: 12 h × 6 $ + 1 cita × 40 $ = 112 $', [coste.salary, coste.commissions, coste.total], [72, 40, 112])
igual('Ana en el mismo ciclo, a la general: 8 h × 3,5 $', cycleCostForUser('ana', { periodKey: '2026-12-15', hours: horas, rates, qualified, manual: [] }).salary, 28)

console.log(`\n${comprobaciones - fallos}/${comprobaciones} bien`)
if (fallos > 0) process.exit(1)

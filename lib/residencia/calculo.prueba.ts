import { esFecha, margen, resumir, semanaISO, semanasDelAnio, sumarDias, type Pais } from './calculo'

let fallos = 0
const ok = (nombre: string, cond: boolean, extra = '') => {
  if (!cond) fallos++
  console.log(`  ${cond ? 'OK   ' : 'FALLO'} ${nombre}${!cond && extra ? ` → ${extra}` : ''}`)
}

console.log('=== fechas y semanas ===')
ok('fecha buena', esFecha('2026-12-28'))
ok('fecha imposible', !esFecha('2026-02-30') && !esFecha('28/12/2026') && !esFecha(null))
ok('sumar cruza de año', sumarDias('2026-12-31', 1) === '2027-01-01' && sumarDias('2027-03-29', -1) === '2027-03-28')
ok('semana ISO del 28 dic 2026 (lunes) = 53', semanaISO('2026-12-28') === 53, String(semanaISO('2026-12-28')))
ok('semana ISO del 1 ene 2027 = 53 (es de la semana del año anterior)', semanaISO('2027-01-01') === 53, String(semanaISO('2027-01-01')))
ok('semana ISO del 4 ene 2027 = 1', semanaISO('2027-01-04') === 1)
const s27 = semanasDelAnio(2027)
ok('2027 empieza el lunes 28 dic 2026', s27[0][0] === '2026-12-28', s27[0][0])
ok('2027 acaba el domingo 2 ene 2028', s27[s27.length - 1][6] === '2028-01-02', s27[s27.length - 1][6])
ok('todas las semanas tienen 7 días seguidos', s27.every((s) => s.length === 7 && s.every((d, i) => i === 0 || d === sumarDias(s[i - 1], 1))))

console.log('\n=== recuento ===')
const dias = new Map<string, Pais>()
const poner = (desde: string, n: number, p: Pais) => {
  for (let i = 0; i < n; i++) dias.set(sumarDias(desde, i), p)
}
poner('2027-01-01', 100, 'AE') // 1 ene – 10 abr
dias.set('2027-04-11', 'ES_AE') // viaje
poner('2027-04-12', 30, 'ES') // 12 abr – 11 may
poner('2027-05-12', 5, 'OTRO')
const r = resumir(dias, 2027, '2027-03-01')
ok('Dubái: 59 reales (1 ene – 28 feb) + hoy = 60', r.ae.real === 60, JSON.stringify(r.ae))
ok('Dubái: el resto es plan, con el día de viaje', r.ae.plan === 41 && r.ae.total === 101, JSON.stringify(r.ae))
ok('España: todo plan, con el día de viaje', r.es.real === 0 && r.es.total === 31, JSON.stringify(r.es))
ok('otro país', r.otro.total === 5)
ok('sin apuntar: nada de lo pasado', r.sinApuntar === 0)
ok('2027 tiene 365 días', r.diasDelAnio === 365)
const r2 = resumir(dias, 2027, '2027-06-01')
ok('sin apuntar: del 17 may al 1 jun', r2.sinApuntar === 16, String(r2.sinApuntar))
ok('últimos 12 meses en Dubái a 1 jun', r2.aeUltimos12 === 101, String(r2.aeUltimos12))
const r3 = resumir(dias, 2028, '2028-01-05')
ok('12 meses hasta el 5 ene 2028: desde el 6 ene 2027 (96 en Dubái)', r3.aeUltimos12 === 96 && r3.ae.total === 0, JSON.stringify(r3))
ok('2028 es bisiesto', r3.diasDelAnio === 366)

console.log('\n=== los 183 ===')
ok('España 183: aún bien', margen('ES', 183).bien && margen('ES', 183).dias === 0)
ok('España 184: se pasa', !margen('ES', 184).bien && margen('ES', 184).dias === -1)
ok('Dubái 182: falta 1', !margen('AE', 182).bien && margen('AE', 182).dias === 1)
ok('Dubái 183: cumplido', margen('AE', 183).bien)

console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLOS`)
process.exit(fallos === 0 ? 0 : 1)

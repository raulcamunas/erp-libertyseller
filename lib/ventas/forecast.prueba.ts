/**
 * PRUEBAS DEL FORECAST: el pronóstico del mes, el reparto del objetivo por días y el objetivo sugerido.
 *   npx tsx lib/ventas/forecast.prueba.ts
 */
import { crecimientoInteranual, diaDeSemana, factoresDeSemana, mediaRecortada, pesoRestante, planDelMes, pronosticar, redondear, sugerirObjetivo, sumarDias, sumarMeses, type DiaFc, type MesFc } from './forecast'

let comprobaciones = 0
let fallos = 0
const igual = (n: string, a: unknown, b: unknown) => {
  comprobaciones++
  const bien = JSON.stringify(a) === JSON.stringify(b)
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien ? '' : ` -> ${JSON.stringify(a)} (esperaba ${JSON.stringify(b)})`}`)
}
const cerca = (n: string, a: number, b: number, tol = 0.01) => igual(n, Math.abs(a - b) <= tol ? b : a, b)

const dia = (d: string, ventas: number, o: Partial<DiaFc> = {}): DiaFc => ({ dia: d, ventas, unidades: ventas / 10, pedidos: ventas / 12, neto: ventas * 0.2, publicidad: ventas * 0.1, ...o })
/** n días hasta `hasta` (incluido), con ventas = valor(día) */
const serie = (hasta: string, n: number, valor: (d: string) => number) => Array.from({ length: n }, (_, i) => sumarDias(hasta, -(n - 1 - i))).map((d) => dia(d, valor(d)))

console.log('Fechas')
igual('9 dic 2026 es miércoles (2)', diaDeSemana('2026-12-09'), 2)
igual('un mes antes del 1 de enero', sumarMeses('2027-01-15', -1), '2026-12-01')
igual('12 meses antes', sumarMeses('2026-12-09', -12), '2025-12-01')

console.log('Media recortada')
igual('quita el pico (Black Friday)', mediaRecortada([100, 100, 100, 100, 100, 100, 100, 900]), 100)
igual('vacía', mediaRecortada([]), null)

console.log('Pesos de cada día de la semana')
const hoy = '2026-12-09'
// Los domingos (6) venden el doble que el resto
const conDomingos = serie(sumarDias(hoy, -1), 56, (d) => (diaDeSemana(d) === 6 ? 200 : 100))
const f = factoresDeSemana(conDomingos, hoy)
cerca('media 1', f.reduce((a, b) => a + b, 0) / 7, 1)
cerca('el domingo pesa el doble que el lunes', f[6] / f[0], 2)
igual('con menos de 3 semanas, todos 1', factoresDeSemana(serie(sumarDias(hoy, -1), 10, () => 100), hoy), [1, 1, 1, 1, 1, 1, 1])

console.log('Pronóstico (todos los días igual: 100 al día)')
const planos = serie(hoy, 60, (d) => (d === hoy ? 50 : 100))
const p = pronosticar(planos, hoy, 0.5, [1, 1, 1, 1, 1, 1, 1], 'ventas')
igual('llevas: 8 días × 100 + 50 de hoy', p.llevas, 850)
cerca('ritmo 100', p.ritmo, 100)
cerca('quedan 22,5 días', p.restantes, 22.5)
cerca('cierre 3.100', p.pronostico, 3100)
cerca('lineal: 850 ÷ 8,5 × 31 = 3.100', p.lineal, 3100)
igual('sin año pasado no hay estacional', p.estacional, null)

console.log('Pronóstico con el año pasado')
const pa = pronosticar(planos, hoy, 0.5, [1, 1, 1, 1, 1, 1, 1], 'ventas', { mes: 2000, ult28: 2800, ult28AnioPasado: 1400 })
cerca('estacional: 2.000 × (2.800 ÷ 1.400) = 4.000', pa.estacional ?? 0, 4000)
cerca('horquilla alta = 4.000', pa.alto, 4000)
cerca('horquilla baja = 3.100', pa.bajo, 3100)

console.log('El Black Friday no infla el ritmo')
const conPico = serie(hoy, 60, (d) => (d === '2026-11-27' || d === '2026-11-30' ? 1500 : d === hoy ? 50 : 100))
cerca('ritmo sigue en 100', pronosticar(conPico, hoy, 0.5, [1, 1, 1, 1, 1, 1, 1], 'ventas').ritmo, 100)

console.log('Plan con objetivo de 3.720 (120 al día)')
const plan = planDelMes(planos, hoy, 0.5, [1, 1, 1, 1, 1, 1, 1], 'ventas', 3720, p)
cerca('tocaba 8,5 × 120 = 1.020', plan.tocaba, 1020)
cerca('vas 170 por detrás', plan.diferencia, -170)
cerca('faltan 2.870', plan.falta, 2870)
cerca('hay que hacer 2.870 ÷ 22,5 = 127,56 al día', plan.necesarioPorDia ?? 0, 127.56)
cerca('un 27,6 % más que el ritmo', plan.sobreRitmo ?? 0, 0.2756, 0.001)
igual('va mal (3.100 de 3.720 = 83 %)', plan.estado, 'mal')
igual('31 días en el plan', plan.porDia.length, 31)
igual('mañana aún no tiene real', plan.porDia.find((x) => x.dia === '2026-12-10')?.real, null)
cerca('hoy entero con el plan: 50 + 127,56 × 0,5', plan.metaHoy ?? 0, 113.78)
igual('objetivo de 3.000: bien', planDelMes(planos, hoy, 0.5, [1, 1, 1, 1, 1, 1, 1], 'ventas', 3000, p).estado, 'bien')
igual('objetivo de 3.200: justo (97 %)', planDelMes(planos, hoy, 0.5, [1, 1, 1, 1, 1, 1, 1], 'ventas', 3200, p).estado, 'justo')
igual('objetivo de 800: cumplido', planDelMes(planos, hoy, 0.5, [1, 1, 1, 1, 1, 1, 1], 'ventas', 800, p).estado, 'cumplido')

console.log('Peso de lo que queda')
cerca('último día del mes a las 12: medio día', pesoRestante('2026-12-31', 0.5, [1, 1, 1, 1, 1, 1, 1]), 0.5)

console.log('Objetivo sugerido')
const mes = (m: string, ventas: number, parcial = false): MesFc => ({ mes: m, ventas, unidades: ventas / 10, pedidos: ventas / 12, neto: ventas * 0.2, publicidad: ventas * 0.1, parcial })
const meses = [mes('2025-09-01', 1000), mes('2025-10-01', 1000), mes('2025-11-01', 1000), mes('2025-12-01', 2000), mes('2026-09-01', 1200), mes('2026-10-01', 1200), mes('2026-11-01', 1200)]
cerca('se crece un 20 %', crecimientoInteranual(meses, hoy, 'ventas') ?? 0, 0.2)
igual('diciembre: 2.000 + 20 % = 2.400', sugerirObjetivo(meses, '2026-12-01', hoy, 'ventas', 0.2)?.valor, 2400)
igual('sin el año pasado: la media de los 3 últimos', sugerirObjetivo(meses, '2027-02-01', hoy, 'ventas', 0.2)?.valor, 1200)
igual('diciembre de 2027 sale del pronóstico de este (3.410 → 3.400)', sugerirObjetivo(meses, '2027-12-01', hoy, 'ventas', 0.1, 3100)?.valor, 3400)
igual('crecimiento con tope: +145 % se queda en +50 %', sugerirObjetivo(meses, '2026-12-01', hoy, 'ventas', 1.45)?.valor, 3000)
igual('mes en curso: nunca menos que el pronóstico +5 %', sugerirObjetivo(meses, '2026-12-01', hoy, 'ventas', 0.2, 3100)?.valor, 3300)
igual('mes en curso por debajo de lo sugerido: lo sugerido', sugerirObjetivo(meses, '2026-12-01', hoy, 'ventas', 0.2, 2000)?.valor, 2400)
igual('falta un mes: no hay crecimiento', crecimientoInteranual(meses.filter((m) => m.mes !== '2025-10-01'), hoy, 'ventas'), null)
igual('redondeo 48.230 → 48.000', redondear(48_230), 48_000)
igual('redondeo 4.823 → 4.800', redondear(4_823), 4_800)

console.log(`\n${comprobaciones - fallos}/${comprobaciones} bien`)
if (fallos > 0) process.exit(1)

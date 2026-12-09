/**
 * PRUEBAS DEL SELLERBOARD PARA CLAUDE (lo puro): elegir la cuenta, los periodos con nombre y su comparación, los tramos, la tabla por producto y que el
 * desglose cuadre con la ganancia neta.
 *   npx tsx lib/mcp/ventas/calculos.prueba.ts
 */
import { totalizar, type FilaPanel } from '@/lib/ventas/panel'
import { ErrorDeHerramienta } from '../protocolo'
import { casaConBusqueda, cubetas, desglose, diasDeStock, elegirCuenta, factorDeMoneda, ordenarProductos, plano, porProducto, rangoDeComparacion, resolverPeriodo, tarifasDeLaCuenta } from './calculos'

let comprobaciones = 0
let fallos = 0
const igual = (n: string, a: unknown, b: unknown) => {
  comprobaciones++
  const bien = JSON.stringify(a) === JSON.stringify(b)
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien ? '' : ` -> ${JSON.stringify(a)} (esperaba ${JSON.stringify(b)})`}`)
}
const lanza = (n: string, f: () => unknown, contiene: string) => {
  try {
    f()
    igual(n, 'no lanzó', `lanza «${contiene}»`)
  } catch (e) {
    igual(n, e instanceof ErrorDeHerramienta && e.message.includes(contiene), true)
  }
}

console.log('La cuenta')
const cuentas = [
  { id: 'beab1ba6-0feb-41c9-b04a-0cfc08164098', nombre: 'Portico Global Brands', cliente: 'Portico' },
  { id: '11111111-1111-4111-8111-111111111111', nombre: 'ShoesF EU', cliente: 'ShoesF' },
  { id: '22222222-2222-4222-8222-222222222222', nombre: 'Cobo Family Europa', cliente: 'Cobo Family' },
  { id: '33333333-3333-4333-8333-333333333333', nombre: 'Cobo Family USA', cliente: 'Cobo Family' },
  { id: '44444444-4444-4444-8444-444444444444', nombre: 'YO by Yolanda', cliente: 'YO' },
]
igual('plano quita acentos, mayúsculas y signos', plano('Pórtico Global-Brands'), 'porticoglobalbrands')
igual('por el slug del cliente', elegirCuenta(cuentas, 'shoesf').id, cuentas[1].id)
igual('por el nombre de la cuenta', elegirCuenta(cuentas, 'Portico Global Brands').id, cuentas[0].id)
igual('por parte del nombre', elegirCuenta(cuentas, 'portico').id, cuentas[0].id)
igual('«portico llc» contiene el nombre del cliente', elegirCuenta(cuentas, 'Portico LLC').id, cuentas[0].id)
igual('por el id', elegirCuenta(cuentas, '33333333-3333-4333-8333-333333333333').nombre, 'Cobo Family USA')
igual('la cuenta exacta de un cliente con dos', elegirCuenta(cuentas, 'cobo family usa').id, cuentas[3].id)
lanza('un cliente con dos cuentas no se elige por él', () => elegirCuenta(cuentas, 'Cobo Family'), 'varias cuentas')
igual('«yo» exacto sí', elegirCuenta(cuentas, 'yo').id, cuentas[4].id)
lanza('un nombre corto no casa con todo lo que lo contiene', () => elegirCuenta(cuentas, 'yolo shoes'), 'No hay ninguna cuenta')
lanza('una que no existe dice las que hay', () => elegirCuenta(cuentas, 'zapatos'), 'Las que hay')

console.log('\nLos periodos (hoy = 9 dic 2026)')
const hoy = '2026-12-09'
const r = (n: string) => {
  const p = resolverPeriodo({ periodo: n }, hoy, 0.5, 'este_mes')
  return [p.desde, p.hasta]
}
igual('por defecto', r(undefined as unknown as string), ['2026-12-01', '2026-12-09'])
igual('hoy', r('hoy'), [hoy, hoy])
igual('ayer', r('ayer'), ['2026-12-08', '2026-12-08'])
igual('últimos 7 días (hoy incluido)', r('ultimos_7_dias'), ['2026-12-03', hoy])
igual('últimos 30 días', r('ultimos_30_dias'), ['2026-11-10', hoy])
igual('mes pasado', r('mes_pasado'), ['2026-11-01', '2026-11-30'])
igual('hace 2 meses', r('hace_2_meses'), ['2026-10-01', '2026-10-31'])
igual('este trimestre', r('este_trimestre'), ['2026-10-01', hoy])
igual('trimestre pasado', r('trimestre_pasado'), ['2026-07-01', '2026-09-30'])
igual('este año', r('este_anio'), ['2026-01-01', hoy])
igual('año pasado', r('anio_pasado'), ['2025-01-01', '2025-12-31'])
igual('últimos 12 meses', r('ultimos_12_meses'), ['2025-12-10', hoy])
const pron = resolverPeriodo({ periodo: 'pronostico_del_mes' }, hoy, 0.5, 'este_mes')
igual('pronóstico: lo que va de mes', [pron.desde, pron.hasta, pron.hastaPronostico], ['2026-12-01', hoy, '2026-12-31'])
igual('pronóstico: 31 días entre 8,5 transcurridos', Math.round((pron.escala ?? 0) * 1000) / 1000, Math.round((31 / 8.5) * 1000) / 1000)
igual('desde/hasta', (() => { const p = resolverPeriodo({ desde: '2026-11-01', hasta: '2026-11-30' }, hoy, 0.5, 'este_mes'); return [p.desde, p.hasta] })(), ['2026-11-01', '2026-11-30'])
igual('desde sin hasta = hasta hoy', resolverPeriodo({ desde: '2026-12-05' }, hoy, 0.5, 'este_mes').hasta, hoy)
lanza('una fecha que no existe', () => resolverPeriodo({ desde: '2026-02-30' }, hoy, 0.5, 'este_mes'), 'AAAA-MM-DD')
lanza('al revés', () => resolverPeriodo({ desde: '2026-12-05', hasta: '2026-12-01' }, hoy, 0.5, 'este_mes'), 'después')
lanza('periodo y fechas a la vez', () => resolverPeriodo({ periodo: 'hoy', desde: '2026-12-01' }, hoy, 0.5, 'este_mes'), 'no los dos')
lanza('más de dos años', () => resolverPeriodo({ desde: '2024-01-01' }, hoy, 0.5, 'este_mes'), 'Como mucho')
lanza('un nombre que no existe', () => resolverPeriodo({ periodo: 'semana' }, hoy, 0.5, 'este_mes'), 'tiene que ser uno de')

console.log('\nCon qué se compara (las reglas de la pantalla)')
const comp = (n: string, como: 'periodo_anterior' | 'mismo_periodo_del_anio_pasado' | 'no') => rangoDeComparacion(resolverPeriodo({ periodo: n }, hoy, 0.5, 'este_mes'), como)
igual('este mes: los mismos días del mes anterior', comp('este_mes', 'periodo_anterior'), { desde: '2026-11-01', hasta: '2026-11-09' })
igual('mes pasado: el mes anterior entero', comp('mes_pasado', 'periodo_anterior'), { desde: '2026-10-01', hasta: '2026-10-31' })
igual('pronóstico: el mes anterior entero', comp('pronostico_del_mes', 'periodo_anterior'), { desde: '2026-11-01', hasta: '2026-11-30' })
igual('7 días: los 7 de antes', comp('ultimos_7_dias', 'periodo_anterior'), { desde: '2026-11-26', hasta: '2026-12-02' })
igual('este mes contra el año pasado', comp('este_mes', 'mismo_periodo_del_anio_pasado'), { desde: '2025-12-01', hasta: '2025-12-09' })
igual('sin comparación', comp('este_mes', 'no'), null)

console.log('\nLos tramos')
igual('semanas de lunes a domingo, recortadas', cubetas({ desde: '2026-12-02', hasta: '2026-12-09' }, 'semana'), [{ desde: '2026-12-02', hasta: '2026-12-06' }, { desde: '2026-12-07', hasta: '2026-12-09' }])
igual('meses recortados', cubetas({ desde: '2026-10-15', hasta: '2026-12-09' }, 'mes'), [{ desde: '2026-10-15', hasta: '2026-10-31' }, { desde: '2026-11-01', hasta: '2026-11-30' }, { desde: '2026-12-01', hasta: '2026-12-09' }])
igual('días', cubetas({ desde: '2026-12-08', hasta: '2026-12-09' }, 'dia').length, 2)
igual('13 meses = 13 tramos', cubetas({ desde: '2025-12-01', hasta: hoy }, 'mes').length, 13)

console.log('\nPor producto y el desglose')
const fila = (o: Partial<FilaPanel>): FilaPanel => ({ dia: '2026-12-01', mkt: 'A1RKKUPIHCS9HS', sku: 'A', asin: 'B0A', unidades: 0, pedidos: 0, ventas: 0, promo: 0, referral: 0, fba: 0, otras: 0, estimadas: 0, reembolsos: 0, reembolsado: 0, comisionReembolso: 0, ajustes: 0, publicidad: 0, ventasPpc: 0, unidadesPpc: 0, ...o })
const filas: FilaPanel[] = [
  fila({ sku: 'A', unidades: 3, pedidos: 3, ventas: 121, referral: -18.15, fba: -12.1, publicidad: 10 }),
  fila({ sku: 'A', mkt: 'A1PA6795UKMFR9', unidades: 5, pedidos: 4, ventas: 119, referral: -17.85, fba: -20, reembolsos: 1, reembolsado: 23.8, comisionReembolso: 0.6 }),
  fila({ sku: 'B', asin: 'B0B', unidades: 2, pedidos: 2, ventas: 60.5, promo: 6.05, referral: -9.08, fba: -8 }),
  // Una fila de la cuenta (sin SKU): suscripción y almacenamiento
  fila({ sku: '', asin: null, otras: -60.5, suscripcion: -36.3, almacenamiento: -24.2, ajustes: 5 }),
]
const iva = { pct: 21, porPais: false }
const costes = { A: 8, B: 4 }
const grupos = porProducto(filas, iva, costes, { A: { titulo: 'Juego A', asin: 'B0A' }, B: { titulo: 'Juego B', asin: 'B0B' } })
igual('dos productos (la fila de la cuenta no es de ninguno)', grupos.map((g) => g.sku).sort(), ['A', 'B'])
igual('A: una fila con sus dos países, el que más vende primero', grupos.find((g) => g.sku === 'A')?.paises, ['A1PA6795UKMFR9', 'A1RKKUPIHCS9HS'])
igual('A: sus cifras son las de totalizar', grupos.find((g) => g.sku === 'A')?.t.neto, totalizar(filas.filter((f) => f.sku === 'A'), iva, costes).neto)
const total = totalizar(filas, iva, costes)
const sumaProductos = grupos.reduce((a, g) => a + g.t.neto, 0)
const deLaCuenta = totalizar(filas.filter((f) => !f.sku), iva, costes).neto
// Cada grupo se redondea al céntimo por separado (como en la pantalla): puede bailar un céntimo por grupo
igual('la cuenta = productos + cargos sin producto (± redondeo)', Math.abs(sumaProductos + deLaCuenta - total.neto) <= 0.01 * (grupos.length + 1), true)
igual('por ganancia: el mejor primero', ordenarProductos(grupos, 'ganancia_neta')[0].sku, grupos.slice().sort((a, b) => b.t.neto - a.t.neto)[0].sku)
igual('peor ganancia: el peor primero', ordenarProductos(grupos, 'peor_ganancia_neta')[0].sku, grupos.slice().sort((a, b) => a.t.neto - b.t.neto)[0].sku)
igual('busca por título', casaConBusqueda({ sku: 'X1', asin: null, titulo: 'Juego de mesa' }, 'mesa'), true)
igual('busca por ASIN', casaConBusqueda({ sku: 'X1', asin: 'B0CN5NRDD3', titulo: null }, 'b0cn5'), true)
igual('busca por otro SKU del grupo', casaConBusqueda({ sku: 'X1', skus: ['X1', 'X2-ROJO'], asin: null, titulo: null }, 'rojo'), true)

const cuenta = tarifasDeLaCuenta(filas, iva)
igual('suscripción y almacenamiento sin su IVA', [cuenta.suscripcion, cuenta.almacenamiento], [-30, -20])
igual('con «tarifas con IVA» apagado, como llegan', tarifasDeLaCuenta(filas, { ...iva, tarifasConIva: false }).suscripcion, -36.3)
const d = desglose(total, 1, cuenta)
const suma =
  d.ventas + d.promociones + d.tarifas_de_amazon.total + d.coste_de_los_reembolsos.total + d.publicidad + d.iva + d.coste_de_los_productos + (d.inventario_perdido_o_recuperado?.efecto ?? 0) + d.envio_fbm + d.preparacion_fbm + d.ajustes_y_reembolsos_de_amazon
igual('las partidas suman la ganancia neta', Math.round(suma * 100) / 100, d.ganancia_neta)
igual('la parte de «otras» que es de la cuenta', d.tarifas_de_amazon.de_las_otras?.resto, 0)
igual('en dólares, todo por el factor', desglose(total, 1.1).ventas, Math.round(total.ventas * 1.1 * 100) / 100)
igual('margen en %', d.margen_pct, Math.round((total.margen ?? 0) * 1000) / 10)

console.log('\nLo demás')
igual('EUR = 1', factorDeMoneda('EUR', {}), 1)
igual('USD con el cambio del día', factorDeMoneda('USD', { USD: 1.08 }), 1.08)
lanza('una moneda sin cambio', () => factorDeMoneda('XXX', { USD: 1.08 }), 'No tengo el cambio')
igual('días de stock', diasDeStock(60, 2.5), 24)
igual('sin ritmo no hay días de stock', diasDeStock(60, 0), null)

console.log(`\n${comprobaciones - fallos}/${comprobaciones} bien`)
if (fallos > 0) process.exit(1)

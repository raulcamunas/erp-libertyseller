import { resumirDias, unidadesPerdidasDeAjuste, type Movimiento } from '@/lib/ventas/lectura'
import { totalizar, type FilaPanel } from '@/lib/ventas/panel'

/**
 * LO QUE AMAZON PIERDE, COMO SELLERBOARD (migración 369). Los ajustes de noviembre de 2026 de Creative Toys tal cual los guarda el ERP, y lo que Sellerboard
 * dio para ese mes: «Missing from inbound» −25,97 € y «Cost of missing returns» −29,82 € (−55,79 € en total), producto a producto.
 */
let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const casi = (a: number, b: number) => Math.abs(a - b) < 0.005

const AJUSTES: Array<[string, string, string, number, number]> = [
  ['2026-11-01', 'WAREHOUSE_LOST', 'X3-QCKG-DNZZ', 1, 5.84],
  ['2026-11-04', 'REVERSAL_REIMBURSEMENT', 'WM50074', 1, 15.53],
  ['2026-11-04', 'COMPENSATED_CLAWBACK', 'T7-0CG9-DSP7', 1, -15.21],
  ['2026-11-04', 'COMPENSATED_CLAWBACK', 'I2-TZE7-2YVZ', 1, -7.12],
  ['2026-11-04', 'COMPENSATED_CLAWBACK', 'I2-TZE7-2YVZ', 1, -7.12],
  ['2026-11-05', 'COMPENSATED_CLAWBACK', 'T7-0CG9-DSP7', 1, -11.51],
  ['2026-11-08', 'WAREHOUSE_LOST', 'WM01550', 1, 5.29],
  ['2026-11-09', 'REVERSAL_REIMBURSEMENT', 'CT93987', 1, 1.42],
  ['2026-11-12', 'REVERSAL_REIMBURSEMENT', '4O-KBRE-B8Q6', 1, 13.94],
  ['2026-11-12', 'WAREHOUSE_LOST', 'WM01550', 1, 5.29],
  ['2026-11-15', 'WAREHOUSE_LOST', 'CT93673', 2, 6.52],
  ['2026-11-15', 'REVERSAL_REIMBURSEMENT', '7Z-MSKZ-DKI2', 1, 22.65],
  ['2026-11-16', 'REVERSAL_REIMBURSEMENT', 'WM04175', 1, 11.44],
  ['2026-11-18', 'WAREHOUSE_DAMAGE', 'CTES69694', 1, 7.56],
  ['2026-11-18', 'REVERSAL_REIMBURSEMENT', 'CT93987', 1, 3.9],
  ['2026-11-19', 'REVERSAL_REIMBURSEMENT', 'T7-0CG9-DSP7', 1, 11.48],
  ['2026-11-24', 'WAREHOUSE_LOST', 'T7-0CG9-DSP7', 1, 3.2],
  ['2026-11-27', 'REVERSAL_REIMBURSEMENT', 'WM40297', 1, 17.74],
]
const COSTES: Record<string, number> = { 'X3-QCKG-DNZZ': 13.25, WM50074: 8.58, 'T7-0CG9-DSP7': 3.25, 'I2-TZE7-2YVZ': 7.99, WM01550: 9.19, CT93987: 1.36, '4O-KBRE-B8Q6': 3.61, CT93673: 3.45, '7Z-MSKZ-DKI2': 4.53, WM04175: 4.5, CTES69694: 6.67, WM40297: 2.63 }

const movimientos: Movimiento[] = AJUSTES.map(([dia, tipo, sku, unidades, importe], i) => ({
  clave: `o|AdjustmentEventList|${dia}T10:00:${String(i).padStart(2, '0')}Z|${tipo}|${sku}|${importe}EUR`,
  dia,
  marketplace_id: 'A1RKKUPIHCS9HS',
  sku,
  tipo: 'ajuste',
  unidades,
  importe,
  extra: 0,
  extra_unidades: 0,
}))

console.log('\n=== qué cuesta cada ajuste ===')
ok('perdido en el almacén: cuesta', unidadesPerdidasDeAjuste('o|AdjustmentEventList|2026-11-01T14:18:11Z|WAREHOUSE_LOST|X3|5.84EUR', 1) === 1)
ok('dañado: cuesta', unidadesPerdidasDeAjuste('o|AdjustmentEventList|x|WAREHOUSE_DAMAGE|X3|7.56EUR', 1) === 1)
ok('devolución que no volvió: cuesta', unidadesPerdidasDeAjuste('o|AdjustmentEventList|x|REVERSAL_REIMBURSEMENT|X3|15.53EUR', 1) === 1)
ok('lo que aparece (clawback): devuelve el coste, aunque Amazon mande la cantidad en negativo', unidadesPerdidasDeAjuste('o|AdjustmentEventList|x|COMPENSATED_CLAWBACK|X3|-7.12EUR', -2) === -2)
ok('otros ajustes y tarifas: nada', unidadesPerdidasDeAjuste('o|AdjustmentEventList|x|ReserveEvent|X3|1EUR', 1) === 0 && unidadesPerdidasDeAjuste('o|ServiceFeeEventList|x|WAREHOUSE_LOST|X3|1EUR', 1) === 0 && unidadesPerdidasDeAjuste('s|AdjustmentEventList|x', 1) === 0)

console.log('\n=== Creative Toys, noviembre de 2026, contra Sellerboard ===')
const dias = resumirDias([], movimientos)
const porSku = new Map<string, number>()
for (const f of dias) porSku.set(f.sku, (porSku.get(f.sku) ?? 0) + f.perdidas)
ok('Poo Fighters: 1 perdida', porSku.get('X3-QCKG-DNZZ') === 1)
ok('Marvel: 2 perdidas', porSku.get('WM01550') === 2)
ok('Dios Hitler: 2 aparecen, 1 se pierde y 1 devolución no vuelve → 0', porSku.get('T7-0CG9-DSP7') === 0, String(porSku.get('T7-0CG9-DSP7')))
ok('Pick Your Poison: 2 aparecen → −2', porSku.get('I2-TZE7-2YVZ') === -2)
ok('los ajustes siguen sumando su dinero', casi(dias.reduce((a, f) => a + f.ajustes, 0), 90.84), String(dias.reduce((a, f) => a + f.ajustes, 0)))
const filas: FilaPanel[] = dias.map((f) => ({ dia: f.dia, mkt: f.marketplace_id, sku: f.sku, asin: null, unidades: 0, pedidos: 0, ventas: 0, promo: 0, referral: 0, fba: 0, otras: 0, estimadas: 0, reembolsos: 0, reembolsado: 0, comisionReembolso: 0, ajustes: f.ajustes, publicidad: 0, ventasPpc: 0, unidadesPpc: 0, perdidasEntrada: f.perdidas }))
const t = totalizar(filas, 21, COSTES)
ok('su coste es el de Sellerboard: −25,97 − 29,82 = −55,79 €', casi(t.perdidasEntrada, 55.79), String(t.perdidasEntrada))
ok('y el neto lo resta (más lo que pagó Amazon)', casi(t.neto, 90.84 - 55.79), String(t.neto))

console.log(fallos ? `\n${fallos} FALLOS` : `\nTODO BIEN (${comprobaciones} comprobaciones)`)
process.exit(fallos ? 1 : 0)

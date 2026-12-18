import { dineroDeEnvio, vecesElCoste } from './dinero-envio'
import { tallaDe, ventaPorTalla } from './tallas'
import { tallasParadas } from './fin-de-envio'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  console.log(`  ${bien ? 'OK  ' : 'MAL '}  ${n}${bien ? '' : `  ${d}`}`)
  if (!bien) fallos++
}

console.log('\n=== tallas ===')
ok('la talla sale del final del SKU', tallaDe('FBA209065-38') === '38' && tallaDe('FBA909559-46-') === '46' && tallaDe('ABC-42-NEGRO') === '42')
ok('o de la variante', tallaDe('ZAP001', 'Talla 37,5') === '37,5')
ok('un número que no es talla no lo es', tallaDe('CLGES60002') === null && tallaDe('PACK-12') === null && tallaDe('KIT-99') === null)
const L = (sku: string, llegaron: number, vendidas: number, quedan: number, porDia: Record<string, number> = {}) => ({ sku, enviadas: llegaron, recibidas: llegaron, vendidas, devueltas: 0, quedan, porDia })
const t = ventaPorTalla([{ lineas: [L('A-35', 10, 2, 8), L('A-40', 10, 9, 1, { '2026-12-10': 3 }), L('B-40', 10, 8, 2), L('A-42', 20, 15, 5)] }], '2026-12-18')
ok('una fila por talla, de menor a mayor', t?.map((f) => f.talla).join() === '35,40,42', JSON.stringify(t))
ok('la 40 suma sus dos modelos', t?.[1].llegaron === 20 && t?.[1].vendidas === 17 && t?.[1].quedan === 3)
ok('ritmo de 30 días y días de stock', Math.abs((t?.[1].ritmo ?? 0) - 0.1) < 1e-9 && Math.round(t?.[1].diasDeStock ?? 0) === 30)
ok('sin tallas, no hay tabla', ventaPorTalla([{ lineas: [L('CLGES60002', 10, 5, 5), L('CLGES60003', 10, 5, 5), L('CLGES60004', 10, 5, 5)] }], '2026-12-18') === null)

console.log('\n=== tallas paradas de un envío ===')
const envio = { cuentaDesde: '2026-06-01', lineas: [
  { sku: 'A-35', enviadas: 10, recibidas: 10, quedan: 4, quedanVendibles: 4 },
  { sku: 'A-40', enviadas: 10, recibidas: 10, quedan: 2, quedanVendibles: 2 },
  { sku: 'A-41', enviadas: 10, recibidas: 10, quedan: 3, quedanVendibles: 3 },
  { sku: 'A-42', enviadas: 10, recibidas: 10, quedan: 1, quedanVendibles: 0 },
] }
const ultimas: Record<string, string> = { 'A-35': '2026-08-01', 'A-40': '2026-12-15' }
const p = tallasParadas(envio, (s) => (s === 'A-41' ? 5 : null), '2026-12-18', (s) => ultimas[s] ?? null)
ok('la 35 (139 días) y la 41 (nunca vendida desde junio) están paradas; la 40 no; la 42 solo tiene inservibles', p.lineas.map((l) => l.sku).join() === 'A-35,A-41' && p.unidades === 7, JSON.stringify(p))
ok('Amazon sin stock de la talla también cuenta como parada', tallasParadas(envio, (s) => (s === 'A-40' ? 0 : 5), '2026-12-18', (s) => ultimas[s] ?? null).lineas.some((l) => l.sku === 'A-40' && l.diasParada === null))
ok('un envío de hace menos de 60 días no tiene tallas paradas', tallasParadas({ ...envio, cuentaDesde: '2026-11-01' }, () => 5, '2026-12-18', () => null).unidades === 0)

console.log('\n=== dinero de un envío ===')
const porSku = { 'A-40': { precio: 60, neto: 6, coste: 30 }, 'A-41': { precio: 80, neto: null, coste: 40 }, 'A-NUEVA': { precio: null, neto: null, coste: 20 } }
ok('vende de media 2 veces su coste', vecesElCoste(porSku) === 2)
const d = dineroDeEnvio([{ sku: 'A-40', vendidas: 10, quedanVendibles: 2 }, { sku: 'A-41', vendidas: 5, quedanVendibles: 1 }, { sku: 'A-NUEVA', vendidas: 0, quedanVendibles: 3 }], porSku)
ok('ingresado = vendidas × precio', d.ingresado === 1000, JSON.stringify(d))
ok('beneficio solo de lo que tiene coste, y dice cuánto cubre', d.beneficio === 60 && Math.abs(d.cobertura - 10 / 15) < 1e-9)
ok('lo que queda a precio (la nueva, por 2 veces su coste) y a coste', d.quedaAPrecio === 120 + 80 + 120 && d.quedaACoste === 60 + 40 + 60 && d.sinPrecio === 3)

console.log(fallos ? `\n${fallos} FALLOS\n` : '\nTodo bien\n')
if (fallos) process.exit(1)

import { aLaVenta, canalDeCodigo, quienLleva, type SkuDelProducto } from './hermanos'

let fallos = 0
const ok = (n: string, bien: boolean, d: unknown = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien ? '' : ` -> ${JSON.stringify(d)}`}`)
}
const S = (sku: string, o: Partial<SkuDelProducto> = {}): SkuDelProducto => ({ sku, estado: ['DISCOVERABLE', 'BUYABLE'], canal: 'FBM', stock: 5, dinamico: true, ...o })

console.log('\nA la venta y canal')
ok('con BUYABLE: sí', aLaVenta(['BUYABLE', 'DISCOVERABLE']))
ok('solo DISCOVERABLE: no', !aLaVenta(['DISCOVERABLE']))
ok('lista vacía: no', !aLaVenta([]))
ok('sin dato: sí (no se para por no saberlo)', aLaVenta(null) && aLaVenta(undefined))
ok('texto con BUYABLE: sí', aLaVenta('DISCOVERABLE,BUYABLE'))
ok('AMAZON_EU es FBA, DEFAULT y nada son FBM', canalDeCodigo('AMAZON_EU') === 'FBA' && canalDeCodigo('DEFAULT') === 'FBM' && canalDeCodigo(null) === 'FBM')

console.log('\nQuién lleva el precio (casos de Shoplamp, 10 dic 2026)')
ok('un solo SKU: lo lleva él', quienLleva('A', [S('A')]) === null)
// IO-T8HI-1QOA (solo DISCOVERABLE) y 15-3SJT-8COP (a la venta)
const io = [S('IO-T8HI-1QOA', { estado: ['DISCOVERABLE'], stock: 1 }), S('15-3SJT-8COP', { stock: 1 })]
ok('el que no está a la venta no lo lleva: lo lleva el hermano', quienLleva('IO-T8HI-1QOA', io) === '15-3SJT-8COP')
ok('… y el que está a la venta lo lleva él', quienLleva('15-3SJT-8COP', io) === null)
// LS-7WV7-SFPF (1 ud) y 0050149599 (3 uds), los dos FBM a la venta y al mismo precio
const ls = [S('LS-7WV7-SFPF', { stock: 1 }), S('0050149599', { stock: 3 })]
ok('dos a la venta por el mismo canal: lo lleva el de más stock', quienLleva('0050149599', ls) === null && quienLleva('LS-7WV7-SFPF', ls) === '0050149599')
// E7-6ZWL-WMWK y FBAE7-6ZWL-WMWK: los dos FBM, 77 uds cada uno
const e7 = [S('FBAE7-6ZWL-WMWK', { stock: 77 }), S('E7-6ZWL-WMWK', { stock: 77 })]
ok('mismo stock: el primero por nombre (y solo uno)', quienLleva('E7-6ZWL-WMWK', e7) === null && quienLleva('FBAE7-6ZWL-WMWK', e7) === 'E7-6ZWL-WMWK')
ok('el dinámico manda sobre el stock', quienLleva('B', [S('A', { stock: 50, dinamico: false }), S('B', { stock: 2 })]) === null && quienLleva('A', [S('A', { stock: 50, dinamico: false }), S('B', { stock: 2 })]) === 'B')
const canales = [S('FBA-1', { canal: 'FBA' }), S('FBM-1', { canal: 'FBM' })]
ok('FBA y FBM son ofertas distintas: cada uno lleva la suya', quienLleva('FBA-1', canales) === null && quienLleva('FBM-1', canales) === null)
ok('FBA sin estar a la venta y FBM a la venta: lo lleva el FBM', quienLleva('FBA-1', [S('FBA-1', { canal: 'FBA', estado: ['DISCOVERABLE'] }), S('FBM-1')]) === 'FBM-1')
ok('ninguno a la venta: cada uno con lo suyo (no hay a quién pasárselo)', quienLleva('A', [S('A', { estado: ['DISCOVERABLE'] }), S('B', { estado: ['DISCOVERABLE'] })]) === null)
const tres = [S('X', { stock: 2 }), S('Y', { stock: 9 }), S('Z', { stock: 9, canal: 'FBA' })]
ok('tres SKU: el FBM de más stock lleva los FBM, el FBA el suyo', quienLleva('X', tres) === 'Y' && quienLleva('Y', tres) === null && quienLleva('Z', tres) === null)

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien')
if (fallos) process.exit(1)

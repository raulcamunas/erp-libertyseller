/** npx tsx lib/almacen-dantec/stock.prueba.ts */
import { armarStock, SKU_DE_AMAZON } from './stock'

let fallos = 0
const ok = (nombre: string, c: boolean, extra?: unknown) => { if (!c) { fallos++; console.log('  FALLA', nombre, extra ?? '') } else console.log('  ok', nombre) }

// Lo que devolvió BYA el 22 dic 2026
const catalogo = [
  { id: 'p-pato', sku: 'SOPORTE-DUCHA-PATO-KIT', name: 'Soporte Ducha Bebé Pato' },
  { id: 'p-rosa', sku: 'BYA-SKU-ELE_ROSA', name: 'Cojines elefante Rosa jarra Rosa' },
  { id: 'p-banera', sku: 'KBPV-A', name: 'Kit Bañera Plegable Verde' },
  { id: 'p-ele', sku: 'BYA-SKU-0002', name: 'Cojines elefante jarra verde' },
  { id: 'p-oso', sku: 'BYA-SKU-0000', name: 'Cojines oso durmiendo jarra verde' },
  { id: 'p-osom', sku: 'BYA-SKU-0001', name: 'Cojines oso Marron jarra amarilla' },
]
const existencias = [
  { product_id: 'p-ele', uom: 'BOX', quantity: 121 },
  { product_id: 'p-pato', uom: 'ud', quantity: 45 },
  { product_id: 'p-rosa', uom: 'BOX', quantity: 16 },
  { product_id: 'p-oso', uom: 'BOX', quantity: 68 },
  { product_id: 'p-osom', uom: 'BOX', quantity: 22 },
  { product_id: 'p-banera', uom: 'BOX', quantity: 20 },
]
const multiplos = { 'CB-01': 24, 'CB-OM': 24, 'CBO-00': 24, 'CB-ELEROSA': 24, 'SBB-VERDE': 10, 'SOPORTE-DUCHA-PATO': 3 }

console.log('=== el almacén de Abril, tal cual ===')
const s = armarStock(catalogo, existencias, multiplos)
const de = (sku: string) => s.filas.find((f) => f.skuAmazon === sku)!
ok('CB-01: 121 cajas de 24 = 2.904', de('CB-01').unidades === 2904 && de('CB-01').unidadesPorCaja === 24)
ok('SBB-VERDE: 20 cajas de 10 = 200', de('SBB-VERDE').unidades === 200)
ok('el soporte va por unidades: 45, sin multiplicar por 3', de('SOPORTE-DUCHA-PATO').unidades === 45 && de('SOPORTE-DUCHA-PATO').unidadesPorCaja === null && !de('SOPORTE-DUCHA-PATO').enCajas)
ok('cajas: 121+16+68+22+20 = 247', s.cajas === 247, s.cajas)
ok('unidades: (121+16+68+22)·24 + 200 + 45 = 5.693', s.unidades === 5693, s.unidades)
ok('todo con equivalencia y múltiplo', s.sinEquivalencia.length === 0 && s.sinMultiplo.length === 0)
ok('primero lo que más unidades tiene', s.filas[0].skuAmazon === 'CB-01')
ok('las 6 equivalencias', Object.keys(SKU_DE_AMAZON).length === 6)

console.log('=== casos raros ===')
const sin = armarStock(catalogo, existencias, { ...multiplos, 'CB-OM': null })
ok('sin múltiplo: unidades null y aviso', de('CB-OM') && sin.filas.find((f) => f.skuAmazon === 'CB-OM')!.unidades === null && sin.sinMultiplo.includes('CB-OM'))
ok('sin múltiplo: no entra en el total', sin.unidades === 5693 - 22 * 24)
const dos = armarStock(catalogo, [...existencias, { product_id: 'p-ele', uom: 'BOX', quantity: 4 }], multiplos)
ok('dos filas del mismo producto se suman', dos.filas.find((f) => f.skuAmazon === 'CB-01')!.cantidad === 125)
const nuevo = armarStock([...catalogo, { id: 'p-x', sku: 'BYA-NUEVO', name: 'Nuevo' }], [...existencias, { product_id: 'p-x', uom: 'ud', quantity: 7 }], multiplos)
ok('producto nuevo sin equivalencia: se ve y avisa', nuevo.sinEquivalencia.includes('BYA-NUEVO') && nuevo.filas.find((f) => f.skuBya === 'BYA-NUEVO')!.unidades === 7)
const huerfana = armarStock(catalogo, [...existencias, { product_id: 'p-desconocido', uom: 'BOX', quantity: 2 }], multiplos)
ok('existencia sin producto en el catálogo: sale con su id', huerfana.filas.some((f) => f.productoId === 'p-desconocido' && f.unidades === null))
const vacio = armarStock(catalogo, [], multiplos)
ok('sin existencias: los 6 con 0', vacio.filas.length === 6 && vacio.unidades === 0 && vacio.sinMultiplo.length === 0)
const box = armarStock(catalogo, [{ product_id: 'p-ele', uom: ' box ', quantity: 2 }], multiplos)
ok('«box» en minúsculas también es caja', box.filas.find((f) => f.skuAmazon === 'CB-01')!.unidades === 48)

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO BIEN')
process.exit(fallos ? 1 : 0)

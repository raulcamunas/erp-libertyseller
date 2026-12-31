/**
 * npx tsx lib/stock-sync/packs.prueba.ts
 */
import { aplicarPacks, avisoDePacks, packDeSku, stockEnPacks } from './packs'

let fallos = 0
function igual<T>(nombre: string, real: T, esperado: T) {
  const a = JSON.stringify(real)
  const b = JSON.stringify(esperado)
  if (a !== b) {
    fallos++
    console.error(`FALLA ${nombre}\n  real:     ${a}\n  esperado: ${b}`)
  }
}

// El caso del pedido: 4 bombillas sueltas son 0 lotes de 5
igual('4 sueltas, lote de 5', stockEnPacks(4, 5), 0)
igual('9 sueltas, lote de 5', stockEnPacks(9, 5), 1)
igual('1.682 tubos, pack de 25', stockEnPacks(1682, 25), 67)
igual('suelto', stockEnPacks(7, 1), 7)
igual('nunca negativo', stockEnPacks(-3, 5), 0)

// El título de un país basta: «lampadine alogene» (Italia) no dice nada, «Lote de 5 bombillas» (España) sí
const p = packDeSku(null, ['Osram - lampadine alogene in ceramica, 150 W, 230 V', 'Osram – Lote de 5 bombillas halógenas CERAM ECO 150 W'])
igual('pack del título de otro país', [p.unidades, p.origen, p.dudoso], [5, 'titulo', false])

// Lo puesto a mano manda: 1 = se vende suelto aunque el título diga «5 Stück»
igual('a mano, suelto', packDeSku(1, ['Osram Leuchtstofflampe LUMILUX HO 24W/840, 5 Stück']).unidades, 1)
igual('a mano, 10', packDeSku(10, ['Bombilla suelta']).unidades, 10)
igual('a mano fuera de rango: manda el título', packDeSku(0, ['Pack de 6 bombillas mr16 50w']).unidades, 6)

// Ni vatios ni medidas cuentan como pack
igual('vatios no', packDeSku(null, ['Bombilla LED 20 W 230 V']).unidades, 1)
igual('sin títulos', packDeSku(null, []).unidades, 1)

// Dos países con packs distintos: el mayor, y dudoso
const d = packDeSku(null, ['Pack de 5 bombillas', 'Lote de 10 bombillas'])
igual('países distintos', [d.unidades, d.dudoso], [10, true])

// Aplicar al cruce: solo cambian los packs y no se tocan las filas de entrada
const filas = [
  { sku: '1500000602', stock: 4, via: 'ref' },
  { sku: 'SUELTO-1', stock: 12, via: 'ref' },
  { sku: 'TUBOS-25', stock: 1682, via: 'ref' },
]
const titulos = new Map<string, string[]>([
  ['1500000602', ['Osram – Lote de 5 bombillas halógenas']],
  ['SUELTO-1', ['Bombilla halógena 150 W']],
  ['TUBOS-25', ['Bellight Pack 25x Tubo Fluorescente T8 18W']],
])
const r = aplicarPacks(filas, titulos, new Map())
igual('stock publicado', r.filas.map((f) => f.stock), [0, 12, 67])
igual('filas de entrada intactas', filas.map((f) => f.stock), [4, 12, 1682])
igual('conserva el resto de campos', r.filas[0].via, 'ref')
igual('cambios', r.cambios.map((c) => [c.sku, c.sueltas, c.packs]), [['1500000602', 4, 0], ['TUBOS-25', 1682, 67]])

// Lo del diccionario gana al título
const r2 = aplicarPacks([{ sku: 'TUBOS-25', stock: 100 }], titulos, new Map([['TUBOS-25', 1]]))
igual('diccionario a 1', [r2.filas[0].stock, r2.cambios.length], [100, 0])

// El aviso
const aviso = avisoDePacks(r.cambios) ?? ''
igual('aviso con el ejemplo', aviso.includes('1500000602: 4 sueltas → 0 de 5'), true)
igual('aviso del pack de 25', aviso.includes('sueltas → 67 de 25'), true)
igual('sin packs no hay aviso', avisoDePacks([]), null)

if (fallos > 0) {
  console.error(`${fallos} fallos`)
  process.exit(1)
}
console.log('Todo bien')

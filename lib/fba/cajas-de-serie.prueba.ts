import { cajasDeSerieDe, cajasPorProducto, medidasValidas, rellenarConCajasDeSerie, textoDeMedidas, unidadesDeLaCaja, type CajaArmada, type CajasDeSerie } from './cajas-de-serie'

/** LAS CAJAS DE SERIE: con la caja de cada producto guardada, el encaje sale hecho al pasar a «Encajando» */

let fallos = 0
const ok = (n: string, real: unknown, esp: unknown) => {
  const bien = JSON.stringify(real) === JSON.stringify(esp)
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK  ' : 'FALLA'} ${n}${bien ? '' : ` -> esperado ${JSON.stringify(esp)}, real ${JSON.stringify(real)}`}`)
}

const cojin = { largoCm: 50, anchoCm: 40, altoCm: 50, pesoKg: 7 }
const banera = { largoCm: 80, anchoCm: 50, altoCm: 30, pesoKg: 17 }
const vacia = (numero: number): CajaArmada => ({ numero, largoCm: null, anchoCm: null, altoCm: null, pesoKg: null, contenido: [] })

console.log('\n=== las medidas ===')
ok('números y textos con coma', medidasValidas({ largoCm: '50', anchoCm: 40, altoCm: '50,0', pesoKg: '7,25' }), { largoCm: 50, anchoCm: 40, altoCm: 50, pesoKg: 7.25 })
ok('cm a un decimal y kg a dos', medidasValidas({ largoCm: 50.04, anchoCm: 40.06, altoCm: 50, pesoKg: 7.256 }), { largoCm: 50, anchoCm: 40.1, altoCm: 50, pesoKg: 7.26 })
ok('falta una, cero o se sale: nada', [
  medidasValidas({ largoCm: 50, anchoCm: 40, altoCm: 50 }),
  medidasValidas({ largoCm: 0, anchoCm: 40, altoCm: 50, pesoKg: 7 }),
  medidasValidas({ largoCm: 301, anchoCm: 40, altoCm: 50, pesoKg: 7 }),
  medidasValidas({ largoCm: 50, anchoCm: 40, altoCm: 50, pesoKg: 1001 }),
  medidasValidas(null),
], [null, null, null, null, null])
ok('el texto', textoDeMedidas({ largoCm: 50, anchoCm: 40, altoCm: 50, pesoKg: 7.5 }), '50 × 40 × 50 cm · 7,5 kg')

console.log('\n=== unidades de la caja ===')
ok('el múltiplo del producto manda', unidadesDeLaCaja(24, 20), 24)
ok('sin el suyo, el del catálogo', unidadesDeLaCaja(null, 20), 20)
ok('sin ninguno, una por caja', unidadesDeLaCaja(null, null), 1)
ok('juntar medidas y múltiplos', cajasDeSerieDe({ 'CB-01': cojin, BANERA: banera }, { 'CB-01': 24 }, null), { 'CB-01': { ...cojin, unidades: 24 }, BANERA: { ...banera, unidades: 1 } })

const serie: CajasDeSerie = { 'CB-01': { ...cojin, unidades: 24 }, 'CB-OM': { ...cojin, unidades: 24 }, SBB: { ...banera, unidades: 10 } }

console.log('\n=== el encaje, solo (Reposición de diciembre de Abril Store) ===')
{
  const r = rellenarConCajasDeSerie([vacia(1)], [{ sku: 'CB-01', unidades: 336 }, { sku: 'CB-OM', unidades: 288 }, { sku: 'SOPORTE', unidades: 90 }], serie)
  ok('14 + 12 cajas; la «Caja 1» vacía se va', [r.nuevas, r.cajas.length], [26, 26])
  ok('numeradas 1..N', r.cajas.map((c) => c.numero).join(',') === Array.from({ length: 26 }, (_, i) => i + 1).join(','), true)
  ok('cada caja con su medida, su peso y 24 dentro', r.cajas[0], { numero: 1, ...cojin, contenido: [{ sku: 'CB-01', unidades: 24 }] })
  ok('la 15 ya es de CB-OM', r.cajas[14].contenido, [{ sku: 'CB-OM', unidades: 24 }])
  ok('lo que no tiene caja de serie queda suelto', r.sueltas, [{ sku: 'SOPORTE', unidades: 90 }])
}
{
  const r = rellenarConCajasDeSerie([], [{ sku: 'CB-01', unidades: 100 }], serie)
  ok('100 de 24 en 24: 4 cajas y 4 sueltas', [r.nuevas, r.sueltas], [4, [{ sku: 'CB-01', unidades: 4 }]])
}
{
  const r = rellenarConCajasDeSerie([], [{ sku: 'CB-01', unidades: 20 }], serie)
  ok('menos de una caja: ninguna, todo suelto', [r.nuevas, r.cajas.length, r.sueltas], [0, 0, [{ sku: 'CB-01', unidades: 20 }]])
}

console.log('\n=== lo que ya estaba encajado no se toca ===')
{
  const amano: CajaArmada = { numero: 1, largoCm: 60, anchoCm: 40, altoCm: 40, pesoKg: 12, contenido: [{ sku: 'CB-01', unidades: 48 }, { sku: 'SOPORTE', unidades: 6 }] }
  const r = rellenarConCajasDeSerie([amano, vacia(2)], [{ sku: 'CB-01', unidades: 336 }, { sku: 'SOPORTE', unidades: 6 }], serie)
  ok('la caja hecha a mano sigue la primera, igual', r.cajas[0], amano)
  ok('solo se hace lo pendiente: 288 = 12 cajas', [r.nuevas, r.cajas.length], [12, 13])
  ok('y nada suelto', r.sueltas, [])
}
{
  const conMedidas: CajaArmada = { numero: 1, largoCm: 50, anchoCm: 40, altoCm: 50, pesoKg: null, contenido: [] }
  const r = rellenarConCajasDeSerie([conMedidas], [{ sku: 'CB-01', unidades: 24 }], serie)
  ok('una caja vacía pero con medidas se queda (alguien la empezó)', [r.cajas.length, r.cajas[0].largoCm], [2, 50])
}
{
  const r = rellenarConCajasDeSerie([], [{ sku: 'CB-01', unidades: 24 }, { sku: 'CB-01', unidades: 24 }], serie)
  ok('el mismo SKU en dos líneas se suma una vez', r.nuevas, 2)
}
{
  const r = rellenarConCajasDeSerie([], [{ sku: 'CB-01', unidades: 48 }], {})
  ok('sin cajas de serie no hace nada', [r.nuevas, r.cajas.length, r.sueltas], [0, 0, [{ sku: 'CB-01', unidades: 48 }]])
}
{
  const llena: CajaArmada = { numero: 1, ...cojin, contenido: [{ sku: 'CB-01', unidades: 24 }] }
  const r = rellenarConCajasDeSerie([llena], [{ sku: 'CB-01', unidades: 24 }], serie)
  ok('si ya cuadra, nada nuevo', [r.nuevas, r.cajas.length], [0, 1])
}

console.log('\n=== junto al manifiesto ===')
ok('cuántas cajas de cada producto', cajasPorProducto([{ sku: 'CB-01', unidades: 336 }, { sku: 'SBB', unidades: 25 }, { sku: 'SOPORTE', unidades: 90 }], serie), [
  { sku: 'CB-01', cajas: 14, unidadesPorCaja: 24, sueltas: 0 },
  { sku: 'SBB', cajas: 2, unidadesPorCaja: 10, sueltas: 5 },
])

console.log(fallos === 0 ? '\nTODO BIEN\n' : `\n${fallos} FALLOS\n`)
if (fallos > 0) process.exit(1)

import { alMultiplo, esMultiplo, multiploValido, multiplosDeFilas, textoDeCajas } from './multiplos'

/** LOS MÚLTIPLOS DE ENVÍO (pestaña «Múltiplos» de Remesas): bandanas de 100 en 100, cascos de 15 en 15, ni más ni menos */

let fallos = 0
const ok = (n: string, real: unknown, esp: unknown) => {
  const bien = JSON.stringify(real) === JSON.stringify(esp)
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK  ' : 'FALLA'} ${n}${bien ? '' : ` -> esperado ${JSON.stringify(esp)}, real ${JSON.stringify(real)}`}`)
}

console.log('\n=== qué es un múltiplo ===')
ok('15 es un múltiplo', multiploValido(15), 15)
ok('1 es de una en una', multiploValido(1), null)
ok('0, negativo, null o NaN: de una en una', [multiploValido(0), multiploValido(-5), multiploValido(null), multiploValido(Number.NaN)], [null, null, null, null])
ok('un decimal se redondea', multiploValido(14.6), 15)

console.log('\n=== se puede mandar ===')
ok('45 de 15 en 15 sí', esMultiplo(45, 15), true)
ok('40 de 15 en 15 no', esMultiplo(40, 15), false)
ok('0 siempre (no mandar)', esMultiplo(0, 100), true)
ok('sin múltiplo, cualquier cosa', esMultiplo(37, null), true)

console.log('\n=== al múltiplo más cercano ===')
ok('de 15 en 15: 40 → 45', alMultiplo(40, 15), 45)
ok('22 → 15 y 23 → 30 (a mitad, hacia arriba)', [alMultiplo(22, 15), alMultiplo(23, 15)], [15, 30])
ok('lo que no es 0 nunca baja de una caja: 5 → 15', alMultiplo(5, 15), 15)
ok('0 se queda en 0', alMultiplo(0, 15), 0)
ok('bandanas de 100 en 100: 260 → 300 y 240 → 200', [alMultiplo(260, 100), alMultiplo(240, 100)], [300, 200])
ok('sin múltiplo no se toca (y se redondea a entero)', [alMultiplo(37, null), alMultiplo(12.4, 1)], [37, 12])
ok('un negativo o NaN es 0', [alMultiplo(-3, 15), alMultiplo(Number.NaN, 15)], [0, 0])
ok('lo que sale siempre es múltiplo', [1, 7, 8, 14, 16, 29, 31, 999].every((n) => alMultiplo(n, 15) % 15 === 0), true)

console.log('\n=== el texto ===')
ok('3 cajas de 15', textoDeCajas(45, 15), '3 cajas de 15')
ok('1 caja de 100', textoDeCajas(100, 100), '1 caja de 100')
ok('mil se escribe con punto', textoDeCajas(1500, 500), '3 cajas de 500')
ok('si no cuadra, de N en N', textoDeCajas(40, 15), 'de 15 en 15')
ok('sin múltiplo o sin unidades, nada', [textoDeCajas(45, null), textoDeCajas(0, 15)], [null, null])

console.log('\n=== lo guardado, para la propuesta con IA ===')
ok('solo los que obligan', multiplosDeFilas([{ sku: 'BAND', unidades_caja: 100 }, { sku: 'CASCO', unidades_caja: 15 }, { sku: 'X', unidades_caja: 1 }, { sku: 'Y', unidades_caja: null }, { sku: '', unidades_caja: 20 }]), { BAND: 100, CASCO: 15 })

console.log(fallos === 0 ? '\nTODO BIEN\n' : `\n${fallos} FALLOS\n`)
if (fallos > 0) process.exit(1)

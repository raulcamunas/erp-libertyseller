/** npx tsx lib/fba/rangos-cajas.prueba.ts */
import { numerosDeRangos, rangosDeCajas, textoDeRangos } from './rangos-cajas'

let fallos = 0
const ok = (n: string, c: boolean, d?: unknown) => { if (!c) fallos++; console.log(`  ${c ? 'ok   ' : 'FALLA'} ${n}${c ? '' : ` -> ${JSON.stringify(d)}`}`) }

ok('1..31', rangosDeCajas(Array.from({ length: 31 }, (_, i) => i + 1)) === '1-31', rangosDeCajas(Array.from({ length: 31 }, (_, i) => i + 1)))
ok('sueltas y tramos, desordenados y repetidos', rangosDeCajas([9, 1, 2, 3, 4, 7, 10, 3]) === '1-4,7,9-10', rangosDeCajas([9, 1, 2, 3, 4, 7, 10, 3]))
ok('vacío', rangosDeCajas([]) === '')
ok('ida y vuelta', numerosDeRangos('1-4,7,9-10').join() === '1,2,3,4,7,9,10', numerosDeRangos('1-4,7,9-10'))
ok('basura fuera', numerosDeRangos('a,3, 5 - 6 ,x-y').join() === '3,5,6', numerosDeRangos('a,3, 5 - 6 ,x-y'))
ok('null', numerosDeRangos(null).length === 0)
ok('texto: 32 a 41', textoDeRangos(Array.from({ length: 10 }, (_, i) => i + 32)) === '32 a 41', textoDeRangos(Array.from({ length: 10 }, (_, i) => i + 32)))
ok('texto: 1, 3 y 5 a 7', textoDeRangos([1, 3, 5, 6, 7]) === '1, 3 y 5 a 7', textoDeRangos([1, 3, 5, 6, 7]))
ok('texto: una', textoDeRangos([4]) === '4')

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO BIEN')
process.exit(fallos ? 1 : 0)

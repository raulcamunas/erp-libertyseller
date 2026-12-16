import { bsrDeFila, bsrDeFilas, ESPANA, mediasDeSerie, type FilaBsr } from './bsr'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/** EL BSR DEL TABLERO DE VENTAS. Lo que duele si falla: enseñar el puesto de la subcategoría, o el de otro país, como si fuera el BSR */

const f = (sku: string, fecha: string, rank: number, marketplace_id = ESPANA, categoria = 'Juguetes y juegos'): FilaBsr => ({ sku, marketplace_id, fecha, rank, categoria })
const ALEMANIA = 'A1PA6795UKMFR9'

console.log('\n=== el puesto y la flecha ===')
{
  // Las dos lecturas reales del Poo Fighters (X3-QCKG-DNZZ), 15 dic 2026
  const b = bsrDeFilas([f('X3', '2026-12-15T23:36:00Z', 2604), f('X3', '2026-12-15T00:45:00Z', 2634)])
  ok('el de la última lectura', b.X3?.rank === 2604, JSON.stringify(b.X3))
  ok('y la anterior, para la flecha (22 h antes es otra pasada)', b.X3?.antes === 2634)
  ok('con su categoría', b.X3?.categoria === 'Juguetes y juegos')
  const solo = bsrDeFilas([f('A', '2026-12-15T23:36:00Z', 10), f('A', '2026-12-15T22:00:00Z', 12)])
  ok('dos filas de la misma pasada no son «antes»', solo.A?.antes === null && solo.A?.rank === 10, JSON.stringify(solo.A))
  const dos = bsrDeFilas([f('A', '2026-12-15T23:36:00Z', 900, ESPANA, 'Hogar'), f('A', '2026-12-15T23:36:00Z', 300, ESPANA, 'Juguetes')])
  ok('dos grupos en la misma pasada: el mejor', dos.A?.rank === 300 && dos.A?.categoria === 'Juguetes')
  ok('un puesto 0 es un dato roto', bsrDeFilas([f('A', '2026-12-15T23:36:00Z', 0)]).A === undefined)
}

console.log('\n=== las medias de 7 y 30 días (amazon_bsr_serie) ===')
{
  const m = mediasDeSerie([2400, 2700, null, 2600, 2800, 3000], '2026-12-19', '2026-12-19')
  ok('7 días: la media de los días medidos (sin el hueco)', m.media7 === 2700 && m.dias7 === 5, JSON.stringify(m))
  ok('30 días: con 5 días aún no sale (hacen falta 10)', m.media30 === null && m.dias30 === 5)
  const dos = mediasDeSerie([100, 120], '2026-12-19', '2026-12-19')
  ok('con 2 días tampoco la de 7', dos.media7 === null && dos.dias7 === 2)
  const vieja = mediasDeSerie([10, 10, 10, 10, 10, 10, 10, 10], '2026-12-10', '2026-12-19')
  ok('se cuenta desde hoy: una serie que acabó hace 9 días no da media de 7', vieja.media7 === null && vieja.dias7 === 0, JSON.stringify(vieja))
  const larga = mediasDeSerie(Array.from({ length: 31 }, (_, i) => 1000 + i * 10), '2026-12-19', '2026-12-19')
  ok('30 días: solo los 30 primeros', larga.media30 === Math.round((Array.from({ length: 30 }, (_, i) => 1000 + i * 10).reduce((a, b) => a + b, 0)) / 30) && larga.dias30 === 30, JSON.stringify(larga))
  ok('y 7 días: los 7 primeros', larga.media7 === 1030 && larga.dias7 === 7)
  const b = bsrDeFilas([f('X3', '2026-12-19T05:00:00Z', 2400), f('X3', '2026-12-19T05:00:00Z', 500, ALEMANIA)], [
    { sku: 'X3', marketplace_id: ESPANA, ultimo_dia: '2026-12-19', ranks: [2400, 2700, 2600] },
    { sku: 'X3', marketplace_id: ALEMANIA, ultimo_dia: '2026-12-19', ranks: [500, 600, 700] },
  ], '2026-12-19')
  ok('el tablero lleva la media del país de la fila', b.X3?.media7 === 2567 && bsrDeFila(b, ALEMANIA, 'X3')?.media7 === 600, JSON.stringify(b))
  ok('sin serie, sin media (y el BSR sale igual)', bsrDeFilas([f('A', '2026-12-19T05:00:00Z', 10)]).A?.media7 === undefined && bsrDeFilas([f('A', '2026-12-19T05:00:00Z', 10)]).A?.rank === 10)
}

console.log('\n=== el país ===')
{
  const b = bsrDeFilas([f('Z', '2026-12-15T23:00:00Z', 500, ALEMANIA), f('Z', '2026-12-15T23:00:00Z', 8000, ESPANA)])
  ok('cada país el suyo', bsrDeFila(b, ALEMANIA, 'Z')?.rank === 500 && bsrDeFila(b, ESPANA, 'Z')?.rank === 8000)
  ok('el principal no se repite por país', b[`${ESPANA}|Z`] === undefined && b.Z?.rank === 8000)
  ok('el de otro país, sin repetir la categoría, la hereda al leerlo', b[`${ALEMANIA}|Z`]?.categoria === undefined && bsrDeFila(b, ALEMANIA, 'Z')?.categoria === 'Juguetes y juegos')
  ok('una fila alemana, el alemán', bsrDeFila(b, ALEMANIA, 'Z')?.rank === 500)
  ok('una fila de un país sin BSR: el de España', bsrDeFila(b, 'APJ6JRA9NG5V4', 'Z')?.rank === 8000)
  ok('sin España: el mejor de los que haya', bsrDeFila(bsrDeFilas([f('Y', '2026-12-15T23:00:00Z', 700, ALEMANIA), f('Y', '2026-12-15T23:00:00Z', 90, 'A13V1IB3VIYZZH')]), null, 'Y')?.rank === 90)
  ok('sin nada: null', bsrDeFila(b, ESPANA, 'NO') === null && bsrDeFila(undefined, ESPANA, 'Z') === null)
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)

import { finDeEnvio, ultimaVentaPorTalla, type EnvioParaFin } from './fin-de-envio'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/** ENVÍOS TERMINADOS. Lo que duele si falla: esconder un envío que se vende, o dejar en «Vivos» uno que ya no tiene nada que vender */

const HOY = '2026-12-16'
const linea = (sku: string, quedan: number, quedanVendibles = quedan, recibidas = 100) => ({ sku, enviadas: recibidas, recibidas, quedan, quedanVendibles })
const envio = (o: Partial<EnvioParaFin> & Pick<EnvioParaFin, 'lineas'>): EnvioParaFin => ({
  quedan: o.lineas.reduce((s, l) => s + l.quedan, 0),
  cuentaDesde: '2026-05-06',
  ventasPorDia: [],
  ...o,
})
const sinDato = () => null

console.log('\n=== agotado e inservibles ===')
{
  ok('sin nada: agotado', finDeEnvio(envio({ lineas: [linea('A', 0)] }), sinDato, HOY)?.motivo === 'agotado')
  // Abril: «ENVIO - BAÑERAS BEBE - 30pcs - 05/05», 1 que queda y 0 vendibles, con 153 de la referencia en Amazon
  const banera = finDeEnvio(envio({ lineas: [linea('SBB-VERDE', 1, 0, 30)], ventasPorDia: [{ fecha: '2026-06-11', vendidas: 1 }] }), () => 153, HOY)
  ok('solo inservibles: terminado aunque Amazon tenga de esa referencia', banera?.motivo === 'inservibles', JSON.stringify(banera))
  ok('y lo dice', banera?.texto === 'Solo queda 1 inservible', banera?.texto)
  ok('en plural', finDeEnvio(envio({ lineas: [linea('A', 2, 0)] }), sinDato, HOY)?.texto === 'Solo quedan 2 inservibles')
  ok('aunque sea de ayer: lo inservible no se vende', finDeEnvio(envio({ lineas: [linea('A', 3, 0)], cuentaDesde: '2026-12-15' }), sinDato, HOY)?.motivo === 'inservibles')
}

console.log('\n=== Amazon ya no tiene ===')
{
  ok('las que quedan son de una referencia con stock real 0', finDeEnvio(envio({ lineas: [linea('WM46633', 1)], cuentaDesde: '2026-12-01' }), () => 0, HOY)?.motivo === 'sin_stock')
  ok('sin saber el stock real no se da por agotado', finDeEnvio(envio({ lineas: [linea('X', 40)], cuentaDesde: '2026-12-01' }), sinDato, HOY) === null)
  ok('una referencia a 0 y otra con stock: sigue vivo', finDeEnvio(envio({ lineas: [linea('A', 40), linea('B', 30)], cuentaDesde: '2026-12-01', ventasPorDia: [{ fecha: '2026-12-14', vendidas: 2 }] }), (s) => (s === 'A' ? 0 : 50), HOY) === null)
}

console.log('\n=== restos ===')
{
  const parado = { cuentaDesde: '2026-06-29', ventasPorDia: [{ fecha: '2026-08-20', vendidas: 3 }] }
  const r = finDeEnvio(envio({ lineas: [linea('CB-01', 2, 2, 120)], ...parado }), () => 315, HOY)
  ok('2 de 120 sin venderse desde agosto: restos', r?.motivo === 'restos', JSON.stringify(r))
  ok('y lo dice', r?.texto === '2 sueltas, sin ventas en 118 días', r?.texto)
  ok('con una venta hace dos semanas: vivo (es el stock que se está vendiendo)', finDeEnvio(envio({ lineas: [linea('A', 2)], cuentaDesde: '2025-11-24', ventasPorDia: [{ fecha: '2026-12-02', vendidas: 1 }] }), () => 1, HOY) === null)
  ok('muchas paradas (más del 10 %): vivo (es stock muerto que hay que ver)', finDeEnvio(envio({ lineas: [linea('WM00087', 40, 40, 300)], ...parado }), () => 40, HOY) === null)
  ok('24 de 300 (8 %) ya son restos desde el 18 dic 2026', finDeEnvio(envio({ lineas: [linea('WM00087', 24, 24, 300)], ...parado }), () => 24, HOY)?.motivo === 'restos')
  ok('el 5 % de un envío grande también son restos', finDeEnvio(envio({ lineas: [linea('A', 15, 15, 300)], ...parado }), () => 15, HOY)?.motivo === 'restos')
  ok('y el 10 %', finDeEnvio(envio({ lineas: [linea('A', 30, 30, 300)], ...parado }), () => 30, HOY)?.motivo === 'restos')
  ok('más del 10 %: vivo', finDeEnvio(envio({ lineas: [linea('A', 31, 31, 300)], ...parado }), () => 31, HOY) === null)
  ok('recién llegado y sin ventas: vivo', finDeEnvio(envio({ lineas: [linea('A', 2, 2, 10)], cuentaDesde: '2026-11-20' }), () => 2, HOY) === null)
  ok('llegó hace mucho y nunca vendió, pocas: restos', finDeEnvio(envio({ lineas: [linea('A', 3, 3, 4)], cuentaDesde: '2026-09-30' }), () => 3, HOY)?.motivo === 'restos')
  ok('lo de una referencia a 0 no cuenta para «pocas»', finDeEnvio(envio({ lineas: [linea('A', 50), linea('B', 1)], ...parado }), (s) => (s === 'A' ? 0 : 5), HOY)?.motivo === 'restos')
  ok('las ventas en negativo (devoluciones) no cuentan como venta', finDeEnvio(envio({ lineas: [linea('A', 2)], cuentaDesde: '2026-06-01', ventasPorDia: [{ fecha: '2026-07-01', vendidas: 1 }, { fecha: '2026-12-10', vendidas: -1 }] }), () => 2, HOY)?.motivo === 'restos')
}

console.log('\n=== restos talla a talla (18 dic 2026) ===')
{
  // ShoesF, envío del 21 may 2026: 19 de 249, el envío vendió el 18 nov (hace 28 días) pero casi todo lo que queda son tallas paradas
  const vendeAlgo = { cuentaDesde: '2026-05-25', ventasPorDia: [{ fecha: '2026-11-18', vendidas: 1 }] }
  const lineas = [linea('S38', 3, 3, 30), linea('O36', 2, 2, 30), linea('O37', 2, 2, 30), linea('V41', 1, 1, 30), ...Array.from({ length: 6 }, (_, i) => linea(`P${i}`, 0, 0, 25))]
  const ultimas = new Map([['S38', '2026-07-05'], ['O36', '2026-07-04'], ['V41', '2026-11-18']])
  const r = finDeEnvio(envio({ lineas, ...vendeAlgo }), () => 3, HOY, (s) => ultimas.get(s) ?? null)
  ok('casi todo en tallas paradas: restos aunque el envío vendiera hace un mes', r?.motivo === 'restos', JSON.stringify(r))
  ok('y lo dice', r?.texto === '8 sueltas de tallas que no se venden', r?.texto)
  ok('sin la última venta por talla, como antes: vivo', finDeEnvio(envio({ lineas, ...vendeAlgo }), () => 3, HOY) === null)
  const vivas = new Map([['S38', '2026-12-10'], ['O36', '2026-12-01'], ['O37', '2026-07-04'], ['V41', '2026-11-18']])
  ok('la mayoría se vende: vivo', finDeEnvio(envio({ lineas, ...vendeAlgo }), () => 3, HOY, (s) => vivas.get(s) ?? null) === null)
  // Noviembre de 2025: 2 que quedan, una de una talla que Amazon ya no tiene y otra que se vendió hace dos semanas
  const nov = finDeEnvio(
    envio({ lineas: [linea('L42', 1, 1, 15), linea('L44', 1, 1, 15), linea('X', 0, 0, 102)], cuentaDesde: '2025-11-24', ventasPorDia: [{ fecha: '2026-12-02', vendidas: 1 }] }),
    (s) => (s === 'L44' ? 0 : 1),
    HOY,
    (s) => (s === 'L42' ? '2026-12-02' : '2026-10-14')
  )
  ok('la que Amazon ya no tiene cuenta como parada', nov?.motivo === 'restos', JSON.stringify(nov))
  ok('nunca vendida: cuenta desde que llegó', finDeEnvio(envio({ lineas: [linea('N', 2, 2, 100)], cuentaDesde: '2026-09-01', ventasPorDia: [{ fecha: '2026-12-01', vendidas: 1 }] }), () => 2, HOY, () => null)?.motivo === 'restos')
  ok('nunca vendida pero recién llegada: vivo', finDeEnvio(envio({ lineas: [linea('N', 2, 2, 100)], cuentaDesde: '2026-11-01', ventasPorDia: [{ fecha: '2026-12-01', vendidas: 1 }] }), () => 2, HOY, () => null) === null)
  const u = ultimaVentaPorTalla([
    { lineas: [{ sku: 'A', porDia: { '2026-05-01': 2, '2026-06-01': -1 } }] },
    { lineas: [{ sku: 'A', porDia: { '2026-04-01': 1 } }, { sku: 'B', porDia: { '2026-07-01': -1 } }] },
  ])
  ok('la última venta de una talla, en cualquier envío, sin contar devoluciones', u.get('A') === '2026-05-01' && !u.has('B'), JSON.stringify([...u]))
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)

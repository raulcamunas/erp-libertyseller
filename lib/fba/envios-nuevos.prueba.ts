import { corteDeImportacion, cuentanEnElAviso, destinoDeEnvio, IMPORTAR_SOLO_DESDE, ordenarNuevos, propuestaParecida, soloNuevos, unEnvioPorNumero } from './envios-nuevos'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/** ENVÍOS NUEVOS. Lo que duele si falla: importar dos veces el mismo, o traer borradores que entran vacíos */

const e = (shipmentId: string, estado = 'SHIPPED') => ({ shipmentId, estado, nombre: null, centro: null })

console.log('\n=== soloNuevos ===')
{
  const ya = new Set(['FBA15AAAAAA'])
  const r = soloNuevos([e('FBA15AAAAAA'), e('FBA15BBBBBB'), e('FBA15BBBBBB'), e('FBA15CCCCCC', 'WORKING'), e('FBA15DDDDDD', 'CANCELLED'), e('xyz'), e('fba15eeeeee', 'CLOSED')], ya)
  ok('no devuelve lo que ya está importado', !r.some((x) => x.shipmentId === 'FBA15AAAAAA'))
  ok('sin repetidos', r.filter((x) => x.shipmentId === 'FBA15BBBBBB').length === 1)
  ok('fuera los borradores y cancelados', !r.some((x) => x.shipmentId === 'FBA15CCCCCC' || x.shipmentId === 'FBA15DDDDDD'))
  ok('fuera lo que no parece un número FBA', !r.some((x) => x.shipmentId === 'xyz'))
  ok('un cerrado cuenta, aunque venga en minúsculas', r.some((x) => x.shipmentId === 'fba15eeeeee'))
  ok('quedan exactamente dos', r.length === 2, String(r.length))
}

console.log('\n=== ordenarNuevos ===')
{
  const r = ordenarNuevos([
    { shipmentId: 'FBA15A', diaCreacion: '2026-09-01' },
    { shipmentId: 'FBA15B', diaCreacion: '2026-10-30' },
    { shipmentId: 'FBA15C', diaCreacion: null },
  ])
  ok('el del día más reciente primero y el sin día, al final', r.map((x) => x.shipmentId).join() === 'FBA15B,FBA15A,FBA15C', r.map((x) => x.shipmentId).join())
}

console.log('\n=== importación automática ===')
{
  ok('con remesas: desde la más antigua', corteDeImportacion('2025-11-03') === '2025-11-03')
  ok('sin remesas: desde que se encendió', corteDeImportacion(null) === IMPORTAR_SOLO_DESDE && corteDeImportacion('') === IMPORTAR_SOLO_DESDE)
  ok('una fecha rara no cuela', corteDeImportacion('ayer') === IMPORTAR_SOLO_DESDE)
  ok('con hora, se queda con el día', corteDeImportacion('2026-03-01T10:00:00Z') === '2026-03-01')
  const corte = '2026-05-01'
  ok('del periodo que se sigue: solo', destinoDeEnvio({ diaCreacion: '2026-05-01' }, corte) === 'solo' && destinoDeEnvio({ diaCreacion: '2026-12-10' }, corte) === 'solo')
  ok('de antes: historial', destinoDeEnvio({ diaCreacion: '2026-04-30' }, corte) === 'historial')
  ok('sin fecha en el nombre: a mano', destinoDeEnvio({ diaCreacion: null }, corte) === 'a_mano')
  ok('el aviso no cuenta el historial', cuentanEnElAviso([{ destino: 'solo' }, { destino: 'historial' }, { destino: 'a_mano' }, {}]) === 3)
  const props = [{ nombre: 'Navidad', skus: new Set(['A', 'B', 'C']) }, { nombre: 'Otra', skus: new Set(['Z']) }]
  ok('la mitad de las referencias en una propuesta: se parece', propuestaParecida(['A', 'X'], props) === 'Navidad')
  ok('menos de la mitad: no', propuestaParecida(['A', 'X', 'Y'], props) === null)
  ok('sin referencias o sin propuestas: no', propuestaParecida([], props) === null && propuestaParecida(['A'], []) === null)
  ok('se queda con la que más se parece', propuestaParecida(['Z'], props) === 'Otra')
  // Abril Store (16 dic 2026): los mismos envíos en España e Italia; entraban como Italia
  const ES = 'A1RKKUPIHCS9HS', IT = 'APJ6JRA9NG5V4'
  const dobles = unEnvioPorNumero([{ shipmentId: 'FBA1', mercadoId: IT }, { shipmentId: 'FBA1', mercadoId: ES }, { shipmentId: 'FBA2', mercadoId: ES }, { shipmentId: 'FBA2', mercadoId: IT }, { shipmentId: 'FBA3', mercadoId: IT }], ES)
  ok('repetido en España e Italia → España, venga antes o después', dobles.length === 3 && dobles.find((e) => e.shipmentId === 'FBA1')?.mercadoId === ES && dobles.find((e) => e.shipmentId === 'FBA2')?.mercadoId === ES, JSON.stringify(dobles))
  ok('solo en Italia → Italia', dobles.find((e) => e.shipmentId === 'FBA3')?.mercadoId === IT)
  const us = unEnvioPorNumero([{ shipmentId: 'FBA9', mercadoId: 'ATVPDKIKX0DER' }, { shipmentId: 'FBA9', mercadoId: 'A2EUQ1WTGCTBG2' }], ES)
  ok('sin España: el primero', us.length === 1 && us[0].mercadoId === 'ATVPDKIKX0DER')
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)

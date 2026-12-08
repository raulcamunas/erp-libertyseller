/**
 * PRUEBAS DEL AGENTE EN BRANDS Y DISPLAY (lib/ads/sbsd-piloto-calculo.ts).
 *   npx tsx lib/ads/sbsd-piloto-calculo.prueba.ts
 */
import { cvrDeLaCampana, decidirPiloto, type CampanaParaPiloto, type EntradaDelPiloto, type ObjetivoParaPiloto } from './sbsd-piloto-calculo'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

const SB: CampanaParaPiloto = { campaignId: '1', nombre: 'B0FK5X28D6 | T7 | Dios | SB VÍDEO', producto: 'sb', estado: 'ENABLED', presupuesto: 10, gasto7: 0, ventas7: 0, diasConDatos: 7 }
const SD: CampanaParaPiloto = { campaignId: '2', nombre: 'B0FK5X28D6 | T7 | Dios | SD REMARKETING', producto: 'sd', estado: 'ENABLED', presupuesto: 5, gasto7: 0, ventas7: 0, diasConDatos: 7 }
const obj = (o: Partial<ObjetivoParaPiloto> & { id: string }): ObjetivoParaPiloto => ({
  producto: 'sb',
  campaignId: '1',
  adGroupId: 'g1',
  tipo: 'keyword',
  texto: 'juego de mesa adultos',
  puja: 1,
  estado: 'ENABLED',
  metricas: { impresiones: 1000, clics: 0, gasto: 0, ventas: 0, pedidos: 0 },
  ...o,
})
const base = (e: Partial<EntradaDelPiloto>): EntradaDelPiloto => ({
  campanas: [SB],
  objetivos: [],
  terminos: [],
  economia: new Map([['B0FK5X28D6', { acosObjetivoPct: 30, cpaObjetivo: 6, sinStock: false }]]),
  tocados: new Set(),
  negativasYa: new Set(),
  muestraMinimaClics: 10,
  subidaPresupuestoPct: 20,
  maxCambios: 40,
  ...e,
})

console.log('Pujas')
// 5 pedidos de 20 € con 40 clics y 8 € de gasto: ACoS 8 %, muy por debajo del 30 % → subir
const rinde = obj({ id: 'k1', puja: 0.5, metricas: { impresiones: 5000, clics: 40, gasto: 8, ventas: 100, pedidos: 5 } })
let r = decidirPiloto(base({ objetivos: [rinde] }))
ok('sube lo que rinde de sobra (0,50 → 0,58, sin pasar de la objetivo 0,75)', r.acciones.length === 1 && r.acciones[0].tipo === 'puja' && r.acciones[0].despues === 0.58, JSON.stringify(r.acciones))
ok('el motivo dice Brands', r.acciones[0]?.motivo.startsWith('Brands: '))
r = decidirPiloto(base({ objetivos: [rinde], economia: new Map([['B0FK5X28D6', { acosObjetivoPct: 30, cpaObjetivo: 6, sinStock: true }]]) }))
ok('sin stock no sube', r.acciones.length === 0, JSON.stringify(r.acciones))
r = decidirPiloto(base({ objetivos: [rinde], tocados: new Set(['k1']) }))
ok('tocada hace menos de 3 días: no se toca', r.acciones.length === 0)
const cara = obj({ id: 'k2', metricas: { impresiones: 5000, clics: 60, gasto: 40, ventas: 60, pedidos: 3 } })
r = decidirPiloto(base({ objetivos: [cara] }))
ok('baja lo que se pasa del ACoS (66 % con objetivo 30 %)', r.acciones.length === 1 && r.acciones[0].tipo === 'puja' && r.acciones[0].despues < 1, JSON.stringify(r.acciones))
ok('sin puja en vivo no se toca', decidirPiloto(base({ objetivos: [obj({ ...cara, puja: null })] })).acciones.length === 0)
ok('pausada no se toca', decidirPiloto(base({ objetivos: [obj({ ...cara, estado: 'PAUSED' })] })).acciones.length === 0)

const conFreno = new Map([['B0FK5X28D6', { acosObjetivoPct: 30, cpaObjetivo: 6, sinStock: false, noSubir: 'No subo: el producto está en «recortar»' }]])
ok('con un freno de subida (recortar, mes en recorte…) no sube la puja', decidirPiloto(base({ objetivos: [rinde], economia: conFreno })).acciones.length === 0)
ok('con un freno de subida sí baja', decidirPiloto(base({ objetivos: [cara], economia: conFreno })).acciones.length === 1)
ok('con un freno de subida no sube el presupuesto', decidirPiloto(base({ campanas: [{ ...SB, gasto7: 66.5, ventas7: 300 }], economia: conFreno })).acciones.length === 0)

console.log('Pausas')
const quema = obj({ id: 'k3', metricas: { impresiones: 5000, clics: 80, gasto: 30, ventas: 0, pedidos: 0 } })
r = decidirPiloto(base({ objetivos: [quema] }))
ok('pausa una keyword que quema sin pedidos (y no le baja además la puja)', r.acciones.length === 1 && r.acciones[0].tipo === 'pausar', JSON.stringify(r.acciones))
const audiencia = obj({ id: 't1', producto: 'sd', campaignId: '2', tipo: 'audiencia', texto: 'vistas 30 días', metricas: { impresiones: 5000, clics: 80, gasto: 30, ventas: 0, pedidos: 0 } })
r = decidirPiloto(base({ campanas: [SD], objetivos: [audiencia] }))
ok('una audiencia de Display no se pausa: se baja la puja', r.acciones.length === 1 && r.acciones[0].tipo === 'puja' && r.acciones[0].producto === 'sd' && r.acciones[0].motivo.startsWith('Display: '), JSON.stringify(r.acciones))

console.log('Campañas que no se tocan')
r = decidirPiloto(base({ campanas: [{ ...SB, nombre: 'B0FK5X28D6 | T7 | Dios | SP VÍDEO' }], objetivos: [rinde] }))
ok('fuera de la nomenclatura (SP VÍDEO en Brands)', r.acciones.length === 0 && r.saltadas.length === 1 && r.saltadas[0].includes('nomenclatura'))
r = decidirPiloto(base({ objetivos: [rinde], economia: new Map() }))
ok('producto sin ACoS objetivo', r.acciones.length === 0 && r.saltadas[0].includes('ACoS objetivo'))
r = decidirPiloto(base({ campanas: [{ ...SB, estado: 'PAUSED' }], objetivos: [rinde] }))
ok('campaña pausada', r.acciones.length === 0)

console.log('Presupuesto')
r = decidirPiloto(base({ campanas: [{ ...SB, gasto7: 66.5, ventas7: 300 }] }))
ok('se queda corta (95 %) con ACoS 22 %: +20 %', r.acciones.length === 1 && r.acciones[0].tipo === 'presupuesto' && r.acciones[0].despues === 12, JSON.stringify(r.acciones))
ok('presupuesto tocado hace poco: no', decidirPiloto(base({ campanas: [{ ...SB, gasto7: 66.5, ventas7: 300 }], tocados: new Set(['campana:1']) })).acciones.length === 0)
ok('se queda corta perdiendo dinero: no', decidirPiloto(base({ campanas: [{ ...SB, gasto7: 66.5, ventas7: 100 }] })).acciones.length === 0)

console.log('Negativas en Brands')
const terminos = [
  { campaignId: '1', adGroupId: 'g1', termino: 'Juegos  de mesa niños', clics: 20, gasto: 12, ventas: 0, pedidos: 0 },
  { campaignId: '1', adGroupId: 'g1', termino: 'juegos de mesa niños', clics: 15, gasto: 6, ventas: 0, pedidos: 0 },
  { campaignId: '1', adGroupId: 'g1', termino: 'juego de mesa adultos', clics: 50, gasto: 30, ventas: 0, pedidos: 0 },
  { campaignId: '1', adGroupId: 'g1', termino: 'regalo', clics: 40, gasto: 20, ventas: 20, pedidos: 1 },
  { campaignId: '1', adGroupId: 'g1', termino: 'poco', clics: 3, gasto: 1, ventas: 0, pedidos: 0 },
]
r = decidirPiloto(base({ objetivos: [obj({ id: 'k9', puja: 1, metricas: { impresiones: 10, clics: 0, gasto: 0, ventas: 0, pedidos: 0 } })], terminos }))
const neg = r.acciones.filter((a) => a.tipo === 'negativizar')
ok('niega el término que pasa el tope, juntando variantes', neg.length === 1 && neg[0].tipo === 'negativizar' && neg[0].termino === 'juegos de mesa niños', JSON.stringify(r.acciones))
ok('nunca el que es justo una keyword de la campaña', !neg.some((a) => a.tipo === 'negativizar' && a.termino === 'juego de mesa adultos'))
ok('ya negativo: no', decidirPiloto(base({ terminos, negativasYa: new Set(['1|juegos de mesa niños']), keywordsDeCampana: new Map([['1', new Set(['Juego de mesa adultos'])]]) })).acciones.filter((a) => a.tipo === 'negativizar').length === 0)
ok('una keyword en vivo sin datos en la ventana también protege su término', decidirPiloto(base({ terminos: terminos.slice(2, 3), keywordsDeCampana: new Map([['1', new Set(['juego de mesa adultos'])]]) })).acciones.length === 0)
ok('Brands · ataque no niega términos', decidirPiloto(base({ campanas: [{ ...SB, nombre: 'B0FK5X28D6 | T7 | Dios | SB ATAQUE' }], terminos })).acciones.length === 0)

console.log('Conversión de la campaña')
// La de vídeo de Creative Toys (8 dic 2026): convierte al ~3 % (4 pedidos en 136 clics). Con el 10 % de partida un término se juzgaba a los 10 clics; con el 3 %, a los 34
const unTermino = [{ campaignId: '1', adGroupId: 'g1', termino: 'juegos de mesa adulto', clics: 22, gasto: 9.5, ventas: 0, pedidos: 0 }]
ok('con la conversión de la campaña (3 %) no se niega a los 22 clics', decidirPiloto(base({ terminos: unTermino, cvrDeCampana: new Map([['1', 4 / 136]]) })).acciones.length === 0)
ok('con la de partida (10 %) sí', decidirPiloto(base({ terminos: unTermino })).acciones.filter((a) => a.tipo === 'negativizar').length === 1)
const m = (clics: number, pedidos: number) => ({ metricas: { impresiones: 0, clics, gasto: 0, ventas: 0, pedidos } })
ok('cvrDeLaCampana: con menos de 3 pedidos, la de partida', cvrDeLaCampana(undefined, [m(50, 2)], 0.1) === 0.1)
ok('cvrDeLaCampana: con 3 o más, la de sus objetivos', Math.abs(cvrDeLaCampana(undefined, [m(60, 1), m(40, 3)], 0.1) - 0.04) < 1e-9)
ok('cvrDeLaCampana: la que llega manda', cvrDeLaCampana(0.05, [m(40, 3)], 0.1) === 0.05)

console.log('Tope por pasada')
const muchas = Array.from({ length: 10 }, (_, i) => obj({ id: `q${i}`, metricas: { impresiones: 5000, clics: 80, gasto: 30 + i, ventas: 0, pedidos: 0 } }))
r = decidirPiloto(base({ objetivos: muchas, maxCambios: 3 }))
ok('como mucho maxCambios, lo que más gasta primero', r.acciones.length === 3 && r.totalAntesDelTope === 10 && r.acciones[0].gasto === 39, JSON.stringify(r.acciones.map((a) => a.gasto)))

console.log(fallos === 0 ? '\nTODO BIEN' : `\n${fallos} FALLO(S)`)
process.exit(fallos === 0 ? 0 : 1)

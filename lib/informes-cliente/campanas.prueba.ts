/**
 * PRUEBAS DEL DESGLOSE DE CAMPAÑAS DEL INFORME (lib/informes-cliente/campanas.ts).
 *   npx tsx lib/informes-cliente/campanas.prueba.ts
 */
import { busquedasPorClase, campanasDelPeriodo, claseDeBusqueda, marcasDeLaCuenta, porProductoDeCampanas, porTipoDeCampana, presupuestoDeLaCuenta, ubicacionesDelPeriodo, type FilaCampana, type LecturaPresupuesto } from './campanas'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

const fila = (fecha: string, campaignId: string, nombre: string, gasto: number, ventas: number, red: FilaCampana['red'] = 'sp'): FilaCampana => ({ fecha, campaignId, perfilId: 'p1', nombre, red, gasto, ventas, pedidos: ventas > 0 ? 1 : 0, clics: 10, impresiones: 100 })
const AUTO = 'B0FK5X28D6 | T7-0CG9-DSP7 | Dios Hitler y Gandhi | AUTO RADAR'
const EXACTA = 'B0FK5X28D6 | T7-0CG9-DSP7 | Dios Hitler y Gandhi | EXACTA'
const NIPPON = 'B0C64LHJT2 | 4O-KBRE-B8Q6 | Nippon | AUTO RADAR'
const SB = 'B0FK5X28D6 | T7-0CG9-DSP7 | Dios Hitler y Gandhi | SB VÍDEO'
const filas = [
  fila('2026-10-15', 'a', AUTO, 10, 30),
  fila('2026-11-02', 'a', AUTO, 20, 60),
  fila('2026-11-20', 'a', AUTO, 5, 0),
  fila('2026-11-03', 'e', EXACTA, 8, 40),
  fila('2026-10-20', 'v', NIPPON, 7, 0), // solo en el anterior: no sale en las campañas del periodo
  fila('2026-11-05', 's', SB, 3, 20, 'sb'),
]
const lecturas: LecturaPresupuesto[] = [
  ...Array.from({ length: 20 }, (_, i) => ({ campaignId: 'a', perfilId: 'p1', fecha: `2026-11-${String(i + 1).padStart(2, '0')}`, presupuesto: i < 10 ? 5 : 8, estado: 'ENABLED', agotada: i === 3 || i === 4 })),
  { campaignId: 'e', perfilId: 'p1', fecha: '2026-11-30', presupuesto: 6, estado: 'PAUSED', agotada: false },
  { campaignId: 's', perfilId: 'p1', fecha: '2026-11-05', presupuesto: 7, estado: 'ENABLED', agotada: null },
]

console.log('Campaña a campaña')
const cs = campanasDelPeriodo({ filas, lecturas, desde: '2026-11-01', hasta: '2026-11-30', nombreDeAsin: new Map([['B0FK5X28D6', 'Juegos de Mesa para Adultos Dios Hitler Gandhi']]), paisDePerfil: new Map(), nuevas: new Set(['e']) })
const a = cs.find((c) => c.id === 'a')!
ok('solo las campañas con algo en el periodo', cs.length === 3 && !cs.some((c) => c.id === 'v'), cs.map((c) => c.id).join(','))
ok('ordenadas por inversión', cs[0].id === 'a')
ok('suma el periodo y aparte el anterior', a.gasto === 25 && a.ventas === 60 && a.gastoAntes === 10 && a.ventasAntes === 30, JSON.stringify(a))
ok('el presupuesto es el último leído hasta el final', a.presupuesto === 8)
ok('días sin presupuesto (con lecturas en la mitad del periodo)', a.diasAgotada === 2, String(a.diasAgotada))
ok('nombre del producto de la ficha', a.producto === 'Juegos de Mesa para Adultos Dios Hitler Gandhi' && a.asin === 'B0FK5X28D6')
ok('estado pausada', cs.find((c) => c.id === 'e')!.estado === 'pausada')
ok('nueva en el periodo', cs.find((c) => c.id === 'e')!.nueva)
const sb = cs.find((c) => c.id === 's')!
ok('Brands: tipo y presupuesto, sin saber si se agotó', sb.tipo === 'Anuncios de marca' && sb.presupuesto === 7 && sb.diasAgotada === null, JSON.stringify(sb))

console.log('Por tipo y presupuesto')
const t = porTipoDeCampana(filas, '2026-11-01', '2026-11-30')
ok('cuenta campañas por tipo', t.find((x) => x.nombre.startsWith('Descubrimiento'))?.campanas === 1, JSON.stringify(t))
ok('el anterior tiene su propio reparto', porTipoDeCampana(filas, '2026-10-01', '2026-10-31').length === 1)
const pr = presupuestoDeLaCuenta(cs, 36, 30)!
ok('presupuesto diario = activas', pr.diario === 15 && pr.campanas === 2, JSON.stringify(pr))
ok('gasto medio al día', pr.gastoDia === 1.2)
ok('campañas al tope', pr.agotadas === 1 && pr.diasAgotada === 2, JSON.stringify(pr))
ok('por producto: dos o más', porProductoDeCampanas(cs).length === 0)
{
  // Campañas montadas por el ERP (su ASIN en ads_estructuras) y una suelta de las de antes: la suelta va a «Otras campañas», al final
  const base = { tipo: 'x', red: 'sp' as const, pais: null, pedidos: 1, clics: 1, impresiones: 1, gastoAntes: 0, ventasAntes: 0, pedidosAntes: 0, presupuesto: 5, estado: 'activa' as const, diasAgotada: null, nueva: false }
  const c3 = [
    { ...base, id: '1', producto: 'Producto Uno', asin: 'B000000001', gasto: 50, ventas: 200 },
    { ...base, id: '2', producto: 'Producto Dos', asin: 'B000000002', gasto: 30, ventas: 90 },
    { ...base, id: '3', producto: 'CBB DE', asin: null, gasto: 20, ventas: 40 },
    { ...base, id: '4', producto: 'Cb Fr', asin: null, gasto: 5, ventas: 0 },
  ]
  const pp = porProductoDeCampanas(c3)
  ok('por producto: las sueltas, juntas y al final', pp.length === 3 && pp[2].producto === 'Otras campañas' && pp[2].gasto === 25 && pp[2].campanas === 2, JSON.stringify(pp))
  ok('por producto: sin nombres de campaña', !pp.some((x) => /CBB|Cb Fr/.test(x.producto)))
  ok('por producto: con menos de la mitad del gasto identificado, no sale', porProductoDeCampanas(c3.map((c) => (c.id === '1' ? { ...c, asin: null } : c))).length === 0)
  const cAsin = campanasDelPeriodo({ filas: [{ fecha: '2026-11-03', campaignId: 'z', perfilId: 'p1', nombre: 'CBB DE', red: 'sp', gasto: 3, ventas: 9, pedidos: 1, clics: 2, impresiones: 9 }], lecturas: [], desde: '2026-11-01', hasta: '2026-11-30', nombreDeAsin: new Map([['B0FK5X28D6', 'Juego Uno']]), paisDePerfil: new Map(), nuevas: new Set(), asinDeCampana: new Map([['z', 'b0fk5x28d6']]) })
  ok('el ASIN de la campaña montada por el ERP pone el nombre del producto', cAsin[0]?.asin === 'B0FK5X28D6' && cAsin[0]?.producto === 'Juego Uno', JSON.stringify(cAsin[0]))
}

console.log('Emplazamientos')
const inf = { desde: '2026-11-24', hasta: '2026-12-07', filas: [{ ubicacion: 'PLACEMENT_TOP', gasto: 10, ventas: 50 }, { ubicacion: 'PLACEMENT_PRODUCT_PAGE', gasto: 5, ventas: 0 }, { ubicacion: 'PLACEMENT_REST_OF_SEARCH', gasto: 2, ventas: 4 }] }
const u = ubicacionesDelPeriodo([inf], '2026-11-01', '2026-11-30')
ok('se usa si se solapa 7 días', u != null && u.filas.length === 3 && u.filas[0].clave === 'arriba', JSON.stringify(u))
ok('no se usa si cae fuera', ubicacionesDelPeriodo([inf], '2026-10-01', '2026-10-31') == null)
ok('ni si se solapa poco', ubicacionesDelPeriodo([inf], '2026-11-01', '2026-11-26') == null)

console.log('Búsquedas: genéricas, de marca, de producto')
const marcas = marcasDeLaCuenta({
  cliente: 'Creative Toys',
  catalogo: ['Creative Toys'],
  titulos: ['Bad People - Juego de Mesa para Adultos', 'Juegos de Mesa para Adultos Dios Hitler Gandhi'],
  nombresCampana: ['Dios Hitler y Gandhi', 'Nippon', 'Juego De Mesa'],
  // Como en una cuenta de verdad: muchas búsquedas genéricas y pocas con el nombre del producto
  busquedas: [...Array.from({ length: 40 }, (_, i) => ['juego de mesa', 'juegos de mesa adultos', 'juego de cartas', 'juego mesa familia'][i % 4] + ` ${i}`), 'dios hitler y gandhi juego', 'juego hitler'],
})
ok('nombre del producto de la campaña', claseDeBusqueda('dios hitler y gandhi juego', marcas) === 'marca')
ok('prefijo del título', claseDeBusqueda('bad people', marcas) === 'marca')
ok('marca de catálogo escrita junta', claseDeBusqueda('creativetoys', marcas) === 'marca')
ok('el nombre de campaña genérico no es marca', claseDeBusqueda('juego de mesa', marcas) === 'generica')
ok('una sola palabra de la marca no basta', claseDeBusqueda('juego para gente bad', marcas) === 'generica')
ok('un ASIN es de producto', claseDeBusqueda('b09svk5n9s', marcas) === 'producto')
ok('con tildes', claseDeBusqueda('NIPPÓN juego', marcasDeLaCuenta({ cliente: 'X', catalogo: [], titulos: [], nombresCampana: ['Nippón'], busquedas: [] })) === 'marca')
ok('reparto con dos clases o más', busquedasPorClase([{ termino: 'nippon', gasto: 1, ventas: 2, pedidos: 1 }, { termino: 'juego', gasto: 3, ventas: 0, pedidos: 0 }], marcas).length === 2)

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien')
process.exit(fallos ? 1 : 0)

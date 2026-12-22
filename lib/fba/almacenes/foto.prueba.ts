/** npx tsx lib/fba/almacenes/foto.prueba.ts */
import { almacenesDelLibro, armarFoto, soloAlmacenesDeMexico, diaDelLibro, diasDeStock, filasDeInforme, historialAgrupado, marcaComun, nombreResumido, stockPorPais, trasladosEntrePaises, ventasPorPais, type MovimientoDeAlmacen } from './foto'
import { LIENZO_MAPA, PAISES_MAPA } from './mapa-europa'
import { ESTADOS_MAPA } from './mapa-eeuu'
import { ESTADOS_MEXICO } from './mapa-mexico'
import { codigoCorto, estadoDeMexico, estadoDelAlmacen, nombreDeRegion, regionDelMapa } from './mapas'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : `  → ${d}`}`)
}

/* El informe por país, tal y como llega */
const PAISES = [
  'seller-sku\tfulfillment-channel-sku\tasin\tcondition-type\tcountry\tquantity-for-local-fulfillment',
  'CB-01\tX0025EIOPP\tB0DJQ1XJ43\tNewItem\tIT\t108',
  'CB-01\tX0025EIOPP\tB0DJQ1XJ43\tNewItem\tES\t94',
  'CB-01\tX0025EIOPP\tB0DJQ1XJ43\tNewItem\tFR\t1',
  'CB-OM\tX00\tB0FTW5CCW1\tNewItem\tFR\t90',
  'CB-OM\tX00\tB0FTW5CCW1\tNewItem\tDE\t0',
].join('\n')
{
  const { paises, productos } = stockPorPais(PAISES)
  ok('por país: tres países con stock (el 0 no cuenta)', paises.map((p) => p.pais).join() === 'IT,ES,FR', paises.map((p) => p.pais).join())
  ok('por país: Francia suma los dos productos', paises.find((p) => p.pais === 'FR')?.unidades === 91)
  ok('por país: el producto sin stock sigue en la lista de productos', productos.some((p) => p.sku === 'CB-OM'))
}

/* El libro mayor resumido por almacén, con comillas */
const LIBRO = [
  '"Date"\t"FNSKU"\t"ASIN"\t"MSKU"\t"Title"\t"Disposition"\t"Starting Warehouse Balance"\t"In Transit Between Warehouses"\t"Ending Warehouse Balance"\t"Location"',
  '"12/20/2026"\t"X1"\t"B0DJQ1XJ43"\t"CB-01"\t"Cojín, ""grande"""\t"SELLABLE"\t"40"\t"24"\t"37"\t"MAD7"',
  '"12/20/2026"\t"X1"\t"B0DJQ1XJ43"\t"CB-01"\t"Cojín"\t"SELLABLE"\t"0"\t"0"\t"24"\t"TRN3"',
  '"12/20/2026"\t"X1"\t"B0DJQ1XJ43"\t"CB-01"\t"Cojín"\t"CUSTOMER_DAMAGED"\t"0"\t"0"\t"5"\t"TRN3"',
  '"12/20/2026"\t"X1"\t"B0DJQ1XJ43"\t"CB-01"\t"Cojín"\t"SELLABLE"\t"3"\t"0"\t"0"\t"CDG7"',
].join('\n')
{
  ok('comillas dobles dentro de un campo', filasDeInforme(LIBRO)[0]['Title'] === 'Cojín, "grande"', filasDeInforme(LIBRO)[0]['Title'])
  const { almacenes, dia } = almacenesDelLibro(LIBRO, new Map([['MAD7', 'ES'], ['TRN3', 'IT']]))
  ok('libro: el día', dia === '2026-12-20', String(dia))
  ok('libro: solo lo vendible (el dañado no suma)', almacenes.find((a) => a.centro === 'TRN3')?.unidades === 24)
  ok('libro: el almacén vacío y sin traslado no sale', !almacenes.some((a) => a.centro === 'CDG7'))
  ok('libro: lo que está en traslado', almacenes.find((a) => a.centro === 'MAD7')?.enTraslado === 24)
  ok('libro: país desconocido = null', almacenesDelLibro(LIBRO, new Map()).almacenes[0].pais === null)
  ok('fecha ISO', diaDelLibro('2026-12-20') === '2026-12-20' && diaDelLibro('1/5/2027') === '2027-01-05')
}

/* Los traslados entre países */
function mov(fecha: string, sku: string, cantidad: number, centro: string, pais: string, tipo = 'WhseTransfers'): MovimientoDeAlmacen {
  return { fecha, sku, tipo, cantidad, centro, pais, disposicion: 'SELLABLE' }
}
{
  const m = [
    // De ZAZ1 (España) salen 100: 60 a Italia, 30 a Francia y 10 se quedan en España (MAD7)
    mov('2026-12-18', 'CB-01', -100, 'ZAZ1', 'ES'),
    mov('2026-12-19', 'CB-01', 60, 'PSR2', 'IT'),
    mov('2026-12-19', 'CB-01', 30, 'ORY1', 'FR'),
    mov('2026-12-19', 'CB-01', 10, 'MAD7', 'ES'),
    // Uno viejo, fuera de la semana
    mov('2026-11-01', 'CB-01', -50, 'ZAZ1', 'ES'),
    mov('2026-11-02', 'CB-01', 50, 'TRN3', 'IT'),
  ]
  const t = trasladosEntrePaises(m, '2026-12-15', 7)
  const f = (de: string, a: string) => t.flujos.find((x) => x.de === de && x.a === a)?.unidades ?? 0
  ok('traslados: España → Italia 60', f('ES', 'IT') === 60, JSON.stringify(t.flujos))
  ok('traslados: España → Francia 30', f('ES', 'FR') === 30)
  ok('traslados: dentro de España 10', t.dentro.ES === 10, JSON.stringify(t.dentro))
  ok('traslados: el viejo no entra en la semana', t.flujos.length === 2)
  const mes = trasladosEntrePaises(m, '2026-10-25', 30)
  ok('traslados: en el mes, España → Italia 110', mes.flujos.find((x) => x.de === 'ES' && x.a === 'IT')?.unidades === 110)
  // Si solo se ve la mitad (sale y no entra), no se inventa el destino
  ok('traslados: solo la salida = nada', trasladosEntrePaises([mov('2026-12-20', 'X', -24, 'ZAZ1', 'ES')], '2026-12-15', 7).flujos.length === 0)
  // Lo dañado no cuenta
  ok('traslados: lo no vendible no cuenta', trasladosEntrePaises([{ ...mov('2026-12-20', 'X', -5, 'ZAZ1', 'ES'), disposicion: 'DEFECTIVE' }, mov('2026-12-20', 'X', 5, 'PSR2', 'IT')], '2026-12-15', 7).flujos.length === 0)
}

/* Ventas y días de stock */
{
  const v = ventasPorPais([mov('2026-12-10', 'CB-01', -3, 'MAD7', 'ES', 'Shipments'), mov('2026-12-11', 'CB-01', -2, 'MAD7', 'ES', 'Shipments'), mov('2026-12-11', 'CB-01', 1, 'MAD7', 'ES', 'CustomerReturns')], '2026-11-22')
  ok('ventas: suma las salidas a clientes (las devoluciones no)', v.ES?.['CB-01'] === 5, JSON.stringify(v))
  ok('días de stock: 94 uds vendiendo 300 al mes = 9 días', diasDeStock(94, 300) === 9)
  ok('días de stock: sin ventas = null', diasDeStock(94, 0) === null)
}

/* La foto entera */
{
  const foto = armarFoto({
    leidoEn: '2026-12-22T17:00:00Z',
    hoy: '2026-12-22',
    informePaises: PAISES,
    informeAlmacenes: LIBRO,
    movimientos: [mov('2026-12-19', 'CB-01', -24, 'MAD7', 'ES'), mov('2026-12-20', 'CB-01', 24, 'TRN3', 'IT')],
  })
  ok('foto: el país de cada almacén sale de los movimientos', foto.almacenes.find((a) => a.centro === 'TRN3')?.pais === 'IT')
  ok('foto: en traslado por país y por SKU', foto.enTraslado.unidades === 24 && foto.enTraslado.porPais.ES === 24 && foto.enTraslado.porSku['CB-01'] === 24, JSON.stringify(foto.enTraslado))
  ok('foto: el título del producto sale del libro', foto.productos.find((p) => p.sku === 'CB-01')?.nombre === 'Cojín, "grande"')
  ok('foto: el traslado de la semana', foto.traslados.semana.flujos[0]?.de === 'ES' && foto.traslados.semana.flujos[0]?.a === 'IT')
}

/* De almacén a almacén dentro del país */
{
  const m = [mov('2026-12-18', 'CB-01', -100, 'ZAZ1', 'ES'), mov('2026-12-19', 'CB-01', 60, 'PSR2', 'IT'), mov('2026-12-19', 'CB-01', 30, 'ORY1', 'FR'), mov('2026-12-19', 'CB-01', 10, 'MAD7', 'ES'), mov('2026-12-19', 'CB-01', -40, 'TRN3', 'IT'), mov('2026-12-20', 'CB-01', 40, 'BGY1', 'IT')]
  const t = trasladosEntrePaises(m, '2026-12-15', 7)
  const i = (de: string, a: string) => t.internos.find((x) => x.de === de && x.a === a)?.unidades ?? 0
  ok('internos: ZAZ1 → MAD7 10 (lo que se queda en España)', i('ZAZ1', 'MAD7') === 10, JSON.stringify(t.internos))
  // En Italia entran 100 (PSR2 60 y BGY1 40) y TRN3 saca 40: no se sabe cuáles de las 100 son suyas, se reparte en proporción (24 y 16)
  ok('internos: lo de TRN3 se reparte entre PSR2 y BGY1', i('TRN3', 'PSR2') === 24 && i('TRN3', 'BGY1') === 16 && t.internos.find((x) => x.de === 'TRN3')?.pais === 'IT', JSON.stringify(t.internos))
  ok('internos: nada que cruce la frontera', !t.internos.some((x) => x.de === 'ZAZ1' && x.a === 'PSR2'))
}

/* Nombres cortos */
{
  const titulos = [
    'BabyBebloo Cojín Bañera Bebé con Jarra de Baño, Soporte Reductor, Verde',
    'BabyBebloo Bañera Plegable para Bebé con Jarra, Bolsa y 3 Juguetes',
    'BabyBebloo Soporte Ducha Bebé de Pie con Asiento, Pato y Gorro Corona',
    'BABYBEBLOO Cojín Bañera Bebé con Jarra – Reductor Baño Recién Nacido – Almohadilla Suave',
  ]
  const marca = marcaComun(titulos)
  ok('marca común', marca === 'babybebloo', String(marca))
  ok('corto: cojín verde', nombreResumido(titulos[0], marca) === 'Cojín Bañera Bebé · Verde', String(nombreResumido(titulos[0], marca)))
  ok('corto: bañera (lo de detrás es largo, no es variante)', nombreResumido(titulos[1], marca) === 'Bañera Plegable para Bebé', String(nombreResumido(titulos[1], marca)))
  ok('corto: soporte (sin «de» colgando)', nombreResumido(titulos[2], marca) === 'Soporte Ducha Bebé', String(nombreResumido(titulos[2], marca)))
  ok('corto: marca en mayúsculas y guiones largos', nombreResumido(titulos[3], marca) === 'Cojín Bañera Bebé', String(nombreResumido(titulos[3], marca)))
  ok('corto: sin título = null', nombreResumido(null) === null)
}

/* El historial */
{
  const h = historialAgrupado([
    { ...mov('2026-12-20', 'CB-01', 24, 'ZAZ1', 'ES', 'Receipts'), referencia: 'FBA19ABC' },
    { ...mov('2026-12-20', 'CB-01', 24, 'ZAZ1', 'ES', 'Receipts'), referencia: 'FBA19ABC' },
    mov('2026-12-20', 'CB-01', -12, 'ZAZ1', 'ES'),
    mov('2026-12-20', 'CB-01', -1, 'MAD7', 'ES', 'Shipments'),
    mov('2026-12-20', 'CB-01', -2, 'MAD7', 'ES', 'Shipments'),
    mov('2026-12-21', 'CBO-00', 3, 'MAD7', 'ES', 'CustomerReturns'),
  ])
  ok('historial: del más reciente al más antiguo', h.map((d) => d.fecha).join() === '2026-12-21,2026-12-20')
  const d20 = h[1]
  ok('historial: las dos recepciones del mismo envío van juntas', d20.apuntes.find((a) => a.tipo === 'recibido')?.cantidad === 48 && d20.apuntes.find((a) => a.tipo === 'recibido')?.referencia === 'FBA19ABC')
  ok('historial: el traslado que sale', d20.apuntes.find((a) => a.tipo === 'traslado_sale')?.cantidad === -12)
  ok('historial: las ventas del día juntas', d20.vendidas['CB-01'] === 3)
  ok('historial: la devolución', h[0].apuntes[0]?.tipo === 'devolucion')
}

/* Sin el informe por país: los países salen del cierre por almacén */
{
  const foto = armarFoto({ leidoEn: '2026-12-22T17:00:00Z', hoy: '2026-12-22', informePaises: null, informeAlmacenes: LIBRO, movimientos: [], paisesConocidos: new Map([['MAD7', 'ES'], ['TRN3', 'IT']]) })
  ok('sin informe por país: se dice', foto.paisesDe === 'cierre')
  ok('sin informe por país: España 37 e Italia 24 del cierre', foto.paises.map((p) => `${p.pais}${p.unidades}`).join() === 'ES37,IT24', foto.paises.map((p) => `${p.pais}${p.unidades}`).join())
}

/* El mapa */
{
  const dentro = (k: string) => {
    const a = PAISES_MAPA[k]?.ancla
    return !!a && a[0] > 0 && a[0] < LIENZO_MAPA.ancho && a[1] > 0 && a[1] < LIENZO_MAPA.alto
  }
  ok('mapa: los países de Amazon Europa tienen ancla dentro del lienzo', ['ES', 'FR', 'IT', 'DE', 'PL', 'CZ', 'SK', 'NL', 'BE', 'GB', 'IE', 'SE', 'AT'].every(dentro))
}

/* EE. UU.: estados por el código del almacén */
{
  ok('eeuu: IAH1 está en Texas y ONT8 en California', estadoDelAlmacen('IAH1') === 'US-TX' && estadoDelAlmacen('ont8') === 'US-CA')
  ok('eeuu: PHL7 está en Delaware (no en Pensilvania, como su aeropuerto)', estadoDelAlmacen('PHL7') === 'US-DE', estadoDelAlmacen('PHL7'))
  ok('eeuu: los aeródromos pequeños (MQJ, TCY, GYR)', estadoDelAlmacen('MQJ1') === 'US-IN' && estadoDelAlmacen('TCY2') === 'US-CA' && estadoDelAlmacen('GYR3') === 'US-AZ')
  ok('eeuu: un código sin aeropuerto sale sin ubicar', estadoDelAlmacen('BNV1') === 'US' && nombreDeRegion('US') === 'Sin ubicar')
  ok('eeuu: nombres y códigos cortos', nombreDeRegion('US-NY') === 'Nueva York' && codigoCorto('US-TX') === 'TX' && codigoCorto('ES') === 'ES' && nombreDeRegion('DE') === 'Alemania' && nombreDeRegion('US-DE') === 'Delaware')
  ok('eeuu: 48 estados y Washington D. C.', Object.keys(ESTADOS_MAPA).length === 49)
  const mov = (centro: string, cantidad: number, tipo = 'WhseTransfers'): MovimientoDeAlmacen => ({ fecha: '2026-12-20', sku: 'A', tipo, cantidad, centro, pais: estadoDelAlmacen(centro), disposicion: 'SELLABLE' })
  const t = trasladosEntrePaises([mov('IAH1', -5), mov('ONT8', 5), mov('DFW7', -2), mov('SAT3', 2)], '2026-12-15', 7)
  ok('eeuu: de Texas a California entre estados; DFW7→SAT3 dentro de Texas', t.flujos.length === 1 && t.flujos[0].de === 'US-TX' && t.flujos[0].a === 'US-CA' && t.flujos[0].unidades === 5 && t.dentro['US-TX'] === 2)
  const libro = ['Date\tMSKU\tASIN\tTitle\tDisposition\tLocation\tEnding Warehouse Balance\tIn Transit Between Warehouses', '12/20/2026\tA\tB0\tCar Desk\tSELLABLE\tIAH1\t3\t0', '12/20/2026\tA\tB0\tCar Desk\tSELLABLE\tBNV1\t9\t0', '12/20/2026\tA\tB0\tCar Desk\tSELLABLE\tONT8\t2\t0'].join('\n')
  const foto = armarFoto({ zona: 'eeuu', leidoEn: '2026-12-22T17:00:00Z', hoy: '2026-12-22', informePaises: null, informeAlmacenes: libro, movimientos: [], paisesConocidos: new Map(['IAH1', 'BNV1', 'ONT8'].map((c) => [c, estadoDelAlmacen(c)])) })
  ok('eeuu: la foto dice su zona', foto.zona === 'eeuu')
  ok('eeuu: los estados del cierre, «sin ubicar» al final aunque tenga más', foto.paises.map((p) => `${p.pais}${p.unidades}`).join() === 'US-TX3,US-CA2,US9', foto.paises.map((p) => `${p.pais}${p.unidades}`).join())
}

{
  // México (22 dic 2026): sus almacenes por el aeropuerto; los de EE. UU. (que el libro de Amazon.com.mx también trae) se quedan fuera
  ok('mexico: 32 estados', Object.keys(ESTADOS_MEXICO).length === 32, String(Object.keys(ESTADOS_MEXICO).length))
  ok('mexico: MEX1 en Ciudad de México, GDL1 en Jalisco, MTY1 en Nuevo León', estadoDeMexico('MEX1') === 'MX-CMX' && estadoDeMexico('gdl1') === 'MX-JAL' && estadoDeMexico('MTY1') === 'MX-NLE', JSON.stringify([estadoDeMexico('MEX1'), estadoDeMexico('GDL1'), estadoDeMexico('MTY1')]))
  ok('mexico: QRO, PBC y TIJ', estadoDeMexico('QRO1') === 'MX-QUE' && estadoDeMexico('PBC1') === 'MX-PUE' && estadoDeMexico('TIJ1') === 'MX-BCN', JSON.stringify([estadoDeMexico('QRO1'), estadoDeMexico('PBC1'), estadoDeMexico('TIJ1')]))
  // Los de Portico en el libro de México (todos de EE. UU.) y otros conocidos de EE. UU.
  const deEeuu = ['LFT1', 'BNV1', 'IAH1', 'GYR2', 'EWR9', 'DET3', 'ONT8', 'PHL7', 'MQJ1', 'TCY2', 'SBD1', 'LAS1', 'ELP1', 'SAT1', 'AUS2', 'DFW7', 'PHX6', 'TEB9']
  const colados = deEeuu.filter((c) => estadoDeMexico(c))
  ok('mexico: ningún almacén de EE. UU. sale en México', colados.length === 0, colados.join())
  ok('mexico: nombres, códigos y siluetas', nombreDeRegion('MX-JAL') === 'Jalisco' && nombreDeRegion('MX-CMX') === 'Ciudad de México' && codigoCorto('MX-NLE') === 'NLE' && !!regionDelMapa('MX-ROO'), JSON.stringify([nombreDeRegion('MX-JAL'), nombreDeRegion('MX-CMX')]))
  const libro = ['Date\tFNSKU\tASIN\tMSKU\tTitle\tDisposition\tStarting Warehouse Balance\tIn Transit Between Warehouses\tReceipts\tCustomer Shipments\tCustomer Returns\tVendor Returns\tWarehouse Transfer In/Out\tFound\tLost\tDamaged\tDisposed\tOther Events\tEnding Warehouse Balance\tUnknown Events\tLocation', '12/21/2026\tX\tB\tA\tT\tSELLABLE\t5\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t5\t0\tGDL1', '12/21/2026\tX\tB\tA\tT\tSELLABLE\t3\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t0\t3\t0\tMEX5'].join('\n')
  const foto = armarFoto({ zona: 'mexico', leidoEn: '2026-12-22T17:00:00Z', hoy: '2026-12-22', informePaises: null, informeAlmacenes: libro, movimientos: [], paisesConocidos: new Map(['GDL1', 'MEX5'].map((c) => [c, estadoDeMexico(c)!])) })
  // El libro de Amazon.com.mx de Portico: solo almacenes de EE. UU. → México se sirve desde allí (6 vendibles; lo dañado no cuenta)
  const cab = '"Date"\t"MSKU"\t"Disposition"\t"Ending Warehouse Balance"\t"Location"'
  const soloEeuu = [cab, '"12/21/2026"\t"A"\t"SELLABLE"\t"4"\t"IAH1"', '"12/21/2026"\t"A"\t"SELLABLE"\t"2"\t"BNV1"', '"12/21/2026"\t"A"\t"DEFECTIVE"\t"3"\t"LFT1"'].join('\r\n')
  const r1 = soloAlmacenesDeMexico(soloEeuu, estadoDeMexico)
  ok('mexico: solo almacenes de EE. UU. → remoto con lo vendible', r1.texto === null && r1.fuera === 6, JSON.stringify(r1))
  const mezcla = [cab, '"12/21/2026"\t"A"\t"SELLABLE"\t"4"\t"IAH1"', '"12/21/2026"\t"A"\t"SELLABLE"\t"7"\t"GDL1"'].join('\n')
  const r2 = soloAlmacenesDeMexico(mezcla, estadoDeMexico)
  ok('mexico: con un almacén de México se queda solo esa fila', !!r2.texto && r2.texto.split('\n').length === 2 && r2.texto.includes('GDL1') && !r2.texto.includes('IAH1'), JSON.stringify(r2))
  ok('mexico: libro vacío', soloAlmacenesDeMexico(cab, estadoDeMexico).texto === null && soloAlmacenesDeMexico(cab, estadoDeMexico).fuera === 0)
  ok('mexico: la foto suma por estado', foto.zona === 'mexico' && foto.paises.find((p) => p.pais === 'MX-JAL')?.unidades === 5 && foto.paises.find((p) => p.pais === 'MX-CMX')?.unidades === 3, JSON.stringify(foto.paises.map((p) => [p.pais, p.unidades])))
}

console.log(fallos ? `\n${fallos} FALLAN\n` : '\nTodo bien\n')
process.exit(fallos ? 1 : 0)

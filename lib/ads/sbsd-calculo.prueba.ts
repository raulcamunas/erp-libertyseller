/**
 * PRUEBAS DE BRANDS Y DISPLAY (lib/ads/sbsd-calculo.ts).
 *   npx tsx lib/ads/sbsd-calculo.prueba.ts
 */
import { columnasRechazadas, filasCampanaSbSd, filasObjetivoSbSd, filasTerminoSb, INFORMES_SBSD, nombreDeTipoSbSd, rolSbSd, sumarPorClave, textoDeExpresionSd, tipoDeSegmentacion, tipoSbSd } from './sbsd-calculo'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

console.log('El papel de la campaña por su nombre')
ok('«SB VÍDEO» con tilde', rolSbSd('B0FK5X28D6 | T7-0CG9-DSP7 | Dios Hitler y Gandhi | SB VÍDEO', 'sb') === 'SB VIDEO')
ok('«vídeo» sin prefijo y en minúsculas', rolSbSd('B0FK5X28D6 | SKU | Juego | vídeo', 'sb') === 'SB VIDEO')
ok('«SB CATEGORÍA»', rolSbSd('B0FK5X28D6 | SKU | Juego | SB CATEGORÍA', 'sb') === 'SB CATEGORIA')
ok('«SP BRANDS» no es un papel', rolSbSd('B0FK5X28D6 | T7-0CG9-DSP7 | Dios Hitler y Gandhi | SP BRANDS', 'sb') === null)
ok('un nombre sin barras no tiene papel', rolSbSd('Campaña de vídeo', 'sb') === null)
ok('«RETARGETING» en Display = remarketing', rolSbSd('B0X | SKU | Juego | Retargeting', 'sd') === 'SD REMARKETING')
ok('«SD DEFENSA»', rolSbSd('B0X | SKU | Juego | SD DEFENSA', 'sd') === 'SD DEFENSA')
ok('un papel de Brands no vale en Display', rolSbSd('B0X | SKU | Juego | SB VIDEO', 'sd') === null)
ok('sin nomenclatura: «SB» a secas', tipoSbSd('Mi campaña', 'sb') === 'SB' && nombreDeTipoSbSd('SB') === 'Brands · sin nomenclatura')
ok('el nombre en pantalla', nombreDeTipoSbSd('SB VIDEO') === 'Brands · vídeo' && nombreDeTipoSbSd('SD REMARKETING') === 'Display · remarketing')
ok('un tipo de Products no tiene nombre aquí', nombreDeTipoSbSd('MANUAL AMPLIA') === null)

console.log('Campañas: Brands a 14 días, Display solo con clic')
const sb = filasCampanaSbSd(
  [
    { date: '2026-12-01', campaignId: 123, campaignName: 'B0FK5X28D6 | S | J | SB VÍDEO', campaignStatus: 'enabled', campaignBudgetAmount: 20, impressions: 1000, clicks: 30, cost: 12.5, purchases: 3, sales: 60, unitsSold: 4, newToBrandPurchases: 2, newToBrandSales: 40 },
    { date: 'mal', campaignId: 1, cost: 5 },
    { date: '2026-12-01', cost: 5 },
  ],
  'sb'
)
ok('descarta filas sin fecha o sin campaña', sb.length === 1, String(sb.length))
ok('id como texto y estado en mayúsculas', sb[0].campaignId === '123' && sb[0].estado === 'ENABLED')
ok('ventas, pedidos y unidades', sb[0].ventas === 60 && sb[0].pedidos === 3 && sb[0].unidades === 4 && sb[0].gasto === 12.5)
ok('compradores nuevos', sb[0].ventasNuevos === 40 && sb[0].pedidosNuevos === 2)
ok('presupuesto', sb[0].presupuesto === 20)
const sbViejo = filasCampanaSbSd([{ date: '2026-12-01', campaignId: '9', cost: '3', sales14d: '25', purchases14d: '1' }], 'sb')
ok('Brands con las columnas «14d» de antes', sbViejo[0].ventas === 25 && sbViejo[0].pedidos === 1 && sbViejo[0].gasto === 3)
const sd = filasCampanaSbSd([{ date: '2026-12-02', campaignId: '7', cost: 8, sales: 300, purchases: 10, salesClicks: 50, purchasesClicks: 2, unitsSoldClicks: 2, campaignBudgetAmount: 0 }], 'sd')
ok('Display: solo lo que viene de un clic', sd[0].ventas === 50 && sd[0].pedidos === 2 && sd[0].unidades === 2, `${sd[0].ventas}/${sd[0].pedidos}`)
ok('presupuesto 0 = sin dato', sd[0].presupuesto === null)
ok('Display sin columnas de clic usa las totales', filasCampanaSbSd([{ date: '2026-12-02', campaignId: '7', cost: 1, sales: 9 }], 'sd')[0].ventas === 9)

console.log('Palabras clave y segmentaciones')
const obj = filasObjetivoSbSd(
  [
    { date: '2026-12-01', campaignId: '1', adGroupId: '2', keywordId: 'k1', keywordText: 'cartas contra la humanidad español', matchType: 'broad', cost: 2.46, clicks: 16, sales: 0 },
    { date: '2026-12-01', campaignId: '1', targetingId: 't1', targetingExpression: 'asin="B0ABCDEFGH"', cost: 1 },
    { date: '2026-12-01', campaignId: '1', cost: 1 },
  ],
  'sb'
)
ok('sin id de objetivo se descarta', obj.length === 2)
ok('keyword con su coincidencia', obj[0].texto === 'cartas contra la humanidad español' && obj[0].coincidencia === 'BROAD' && obj[0].tipo === 'keyword' && obj[0].objetivoId === 'k1')
ok('un ASIN es «producto», sin coincidencia', obj[1].tipo === 'producto' && obj[1].coincidencia === null && obj[1].objetivoId === 't1')
ok('audiencia por la expresión', tipoDeSegmentacion({ expresion: 'views=(exactProduct lookback=30)' }) === 'audiencia')
ok('categoría', tipoDeSegmentacion({ texto: 'category="Juegos de cartas"' }) === 'categoria')
ok('productos similares', tipoDeSegmentacion({ expresion: 'similarProduct' }) === 'producto')

console.log('Términos de búsqueda de Brands')
const t = filasTerminoSb([
  { date: '2026-12-01', campaignId: '1', keywordId: 'k1', keywordText: 'hdp', matchType: 'PHRASE', searchTerm: '  HDP Juego de Cartas ', cost: 2.96, clicks: 11 },
  { date: '2026-12-01', campaignId: '1', searchTerm: '', cost: 1 },
])
ok('término en minúsculas y sin espacios de más', t.length === 1 && t[0].termino === 'hdp juego de cartas', t[0]?.termino)
ok('su palabra clave y coincidencia', t[0].keyword === 'hdp' && t[0].coincidencia === 'PHRASE' && t[0].gasto === 2.96)

console.log('Sumar duplicados')
const dup = sumarPorClave(
  [
    { k: 'a', impresiones: 1, clics: 1, gasto: 1, ventas: 1, pedidos: 1, unidades: 1, ventasNuevos: null as number | null, pedidosNuevos: null as number | null },
    { k: 'a', impresiones: 2, clics: 2, gasto: 2, ventas: 2, pedidos: 2, unidades: 2, ventasNuevos: 5, pedidosNuevos: 1 },
    { k: 'b', impresiones: 9, clics: 0, gasto: 0, ventas: 0, pedidos: 0, unidades: 0, ventasNuevos: null, pedidosNuevos: null },
  ],
  (f) => f.k
)
ok('dos claves', dup.length === 2)
ok('suma cifras, unidades y nuevos', dup[0].impresiones === 3 && dup[0].gasto === 3 && dup[0].unidades === 3 && dup[0].ventasNuevos === 5 && dup[0].pedidosNuevos === 1)

console.log('Columnas rechazadas por Amazon')
ok('lee la lista', JSON.stringify(columnasRechazadas('{"code":"400","detail":"configuration columns includes invalid values: (newToBrandSales, unitsSold)"}')) === '["newToBrandSales","unitsSold"]')
ok('otro error = null', columnasRechazadas('{"code":"401","detail":"Unauthorized"}') === null)
ok('cada informe pide sus imprescindibles', INFORMES_SBSD.every((c) => c.imprescindibles.every((x) => c.columns.includes(x))))
ok('las claves de informe no se repiten', new Set(INFORMES_SBSD.map((c) => c.clase)).size === INFORMES_SBSD.length)

console.log('Segmentaciones de Display en palabras')
ok('ASIN', textoDeExpresionSd([{ type: 'asinSameAs', value: 'B0ABCDEFGH' }]) === 'ASIN B0ABCDEFGH')
ok('vieron con días', textoDeExpresionSd([{ type: 'views', value: [{ type: 'exactProduct' }, { type: 'lookback', value: '30' }] }]) === 'Vieron el producto anunciado (30 días)')
ok('compraron', textoDeExpresionSd([{ type: 'purchases', value: [{ type: 'relatedProduct' }, { type: 'lookback', value: '60' }] }]) === 'Compraron productos relacionados (60 días)')
ok('categoría', textoDeExpresionSd([{ type: 'asinCategorySameAs', value: '12345' }]) === 'Categoría 12345')
ok('similares', textoDeExpresionSd({ type: 'similarProduct' }) === 'Productos similares')
ok('texto suelto', textoDeExpresionSd('asin="B0X"') === 'asin="B0X"')
ok('vacío', textoDeExpresionSd(null) === '')

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien')
if (fallos) process.exit(1)

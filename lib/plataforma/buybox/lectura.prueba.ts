/**
 * Pruebas de la lectura de ofertas (quién tiene la Buy Box).
 *   npx tsx lib/plataforma/buybox/lectura.prueba.ts
 */
import { leerLoteOfertas } from './lectura'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d: unknown = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || d === '' ? '' : ` -> ${JSON.stringify(d)}`}`)
}

const eur = (n: number) => ({ Amount: n, CurrencyCode: 'EUR' })
const oferta = (seller: string, precio: number, fba: boolean, ganadora: boolean, mia = false) =>
  ({ SellerId: seller, ListingPrice: eur(precio), Shipping: eur(0), IsFulfilledByAmazon: fba, IsBuyBoxWinner: ganadora, MyOffer: mia })
const lote = (sku: string, ofertas: unknown[]) => ({
  responses: [{ status: { statusCode: 200 }, request: { SellerSKU: sku }, body: { payload: { SKU: sku, status: 'Success', Offers: ofertas } } }],
})
const NOS = 'NOSOTROS'

console.log('\n=== B01MU834SI en España (2 dic 2026): vendedores repetidos y tres «ganadoras» ===')
{
  // Tal cual vino: cada uno dos veces (una sin marcar y otra marcada) y la de «Recíbelo más rápido» (FBA, 18,99) al final
  const r = leerLoteOfertas(lote('E7', [
    oferta('ALED', 17.95, false, false), oferta(NOS, 17.95, false, false, true),
    oferta('ALED', 17.95, false, true), oferta(NOS, 17.95, false, true, true),
    oferta('DEALS', 18.99, true, true),
  ]), ['E7'], { nuestroSellerId: NOS, maxOfertasGuardadas: 20 })
  const l = r.porSku.get('E7')!
  ok('es nuestra, compartida (empatados a 17,95 con ALED)', l.buybox === 'nuestra' && l.compartida === true, l)
  ok('al precio de la principal, no al de «Recíbelo más rápido»', l.precioBuybox === 17.95 && l.canalGanador === 'FBM' && l.vendedorGanador === NOS, l)
  ok('dos rivales, no tres', l.competidores === 2 && l.competidoresPrime === 1, l)
  const g = r.ofertasPorSku.get('E7')!
  ok('las guardadas sin repetidas y marcadas solo las principales', g.length === 3 && g.filter((o) => o.g).map((o) => o.v).sort().join() === `ALED,${NOS}`, g)
}

console.log('\n=== sin la nuestra entre las principales ===')
{
  const r = leerLoteOfertas(lote('X', [oferta('ALED', 17.95, false, true), oferta('DEALS', 18.99, true, true), oferta(NOS, 18.5, false, false, true)]), ['X'], { nuestroSellerId: NOS })
  const l = r.porSku.get('X')!
  ok('de otro: la más barata de las marcadas', l.buybox === 'de_otro' && l.vendedorGanador === 'ALED' && l.precioBuybox === 17.95 && l.canalGanador === 'FBM' && !l.compartida, l)
}

console.log('\n=== lo de siempre: una sola ganadora ===')
{
  const r = leerLoteOfertas(lote('Y', [oferta('RIVAL', 20, true, true), oferta(NOS, 21, true, false, true)]), ['Y'], { nuestroSellerId: NOS })
  const l = r.porSku.get('Y')!
  ok('de otro, con su precio y canal', l.buybox === 'de_otro' && l.precioBuybox === 20 && l.canalGanador === 'FBA' && l.vendedorGanador === 'RIVAL' && l.compartida === false, l)
  const r2 = leerLoteOfertas(lote('Z', [oferta(NOS, 19, true, true, true), oferta('RIVAL', 20, true, false)]), ['Z'], { nuestroSellerId: NOS })
  ok('nuestra', r2.porSku.get('Z')!.buybox === 'nuestra' && r2.porSku.get('Z')!.precioPropio === 19)
  const r3 = leerLoteOfertas(lote('N', [oferta(NOS, 19, true, false, true), oferta('RIVAL', 20, true, false)]), ['N'], { nuestroSellerId: NOS })
  ok('nadie marcada: nadie', r3.porSku.get('N')!.buybox === 'nadie' && r3.porSku.get('N')!.vendedorGanador === null)
}

console.log('\n=== el ASIN viene con las ofertas (ShoesF Francia, 8 dic 2026: el catálogo no lo tenía) ===')
{
  const conAsin = (sku: string, payloadExtra: Record<string, unknown>) => ({
    responses: [{ status: { statusCode: 200 }, request: { SellerSKU: sku }, body: { payload: { SKU: sku, status: 'Success', Offers: [oferta(NOS, 19, false, true, true)], ...payloadExtra } } }],
  })
  ok('ASIN del payload', leerLoteOfertas(conAsin('A', { ASIN: 'b0abc12345' }), ['A'], { nuestroSellerId: NOS }).porSku.get('A')!.asin === 'B0ABC12345')
  ok('ASIN del Identifier', leerLoteOfertas(conAsin('B', { Identifier: { SellerSKU: 'B', ASIN: 'B0XYZ98765' } }), ['B'], { nuestroSellerId: NOS }).porSku.get('B')!.asin === 'B0XYZ98765')
  ok('sin ASIN o raro: null', leerLoteOfertas(conAsin('C', { ASIN: 'nope' }), ['C'], { nuestroSellerId: NOS }).porSku.get('C')!.asin === null
    && leerLoteOfertas(lote('D', [oferta(NOS, 19, false, true, true)]), ['D'], { nuestroSellerId: NOS }).porSku.get('D')!.asin === null)
}

console.log('\n=== varias ofertas nuestras en el mismo producto (ShoesF 164374-44 / 730178-44, 8 dic 2026) ===')
{
  const dos = (sku: string) => lote(sku, [oferta(NOS, 86.78, false, true, true), oferta(NOS, 90.08, false, false, true), oferta('RIVAL', 95, true, false)])
  const conEsperado = (sku: string, canal: 'FBA' | 'FBM' | null, precios: Array<number | null>) =>
    leerLoteOfertas(dos(sku), [sku], { nuestroSellerId: NOS, esperado: new Map([[sku, { canal, precios }]]) }).porSku.get(sku)!
  const b = conEsperado('B', 'FBM', [null, 90.08])
  ok('el SKU a 90,08 se reconoce por su precio del catálogo', b.precioPropio === 90.08 && !b.propiaAmbigua, b)
  ok('… y sabe que la Buy Box es de la OTRA oferta nuestra', b.otraPropiaGana === true && b.buybox === 'nuestra' && b.precioBuybox === 86.78, b)
  const a = conEsperado('A', 'FBM', [null, 86.78])
  ok('el SKU a 86,78 es el que la tiene', a.precioPropio === 86.78 && a.otraPropiaGana === false && a.buybox === 'nuestra', a)
  const enviado = conEsperado('B2', 'FBM', [90.08, 86.78])
  ok('manda el último precio mandado por el motor sobre el del catálogo', enviado.precioPropio === 90.08, enviado)
  const sin = leerLoteOfertas(dos('C'), ['C'], { nuestroSellerId: NOS }).porSku.get('C')!
  ok('sin saber nada: ambigua y sin precio propio (antes cogía la primera)', sin.propiaAmbigua === true && sin.precioPropio === null && sin.ofertasPropias === 2, sin)
  const raro = conEsperado('D', 'FBM', [null, 77])
  ok('un precio de catálogo que no casa con ninguna: ambigua', raro.propiaAmbigua === true && raro.precioPropio === null, raro)
  const canal = leerLoteOfertas(lote('E', [oferta(NOS, 50, true, true, true), oferta(NOS, 40, false, false, true)]), ['E'], { nuestroSellerId: NOS, esperado: new Map([['E', { canal: 'FBM' as const, precios: [] }]]) }).porSku.get('E')!
  ok('una FBA y una FBM nuestras: el canal basta', canal.precioPropio === 40 && canal.canalPropio === 'FBM' && canal.otraPropiaGana === true, canal)
  const iguales = leerLoteOfertas(lote('F', [oferta(NOS, 30, false, true, true), oferta(NOS, 30, false, false, true)]), ['F'], { nuestroSellerId: NOS, esperado: new Map([['F', { canal: 'FBM' as const, precios: [null, 30] }]]) }).porSku.get('F')!
  ok('mismo canal y mismo precio: no se puede saber (ambigua)', iguales.propiaAmbigua === true || iguales.ofertasPropias === 1, iguales)
  const una = leerLoteOfertas(lote('G', [oferta(NOS, 19, false, true, true), oferta('RIVAL', 20, true, false)]), ['G'], { nuestroSellerId: NOS }).porSku.get('G')!
  ok('con una sola nuestra, como siempre', una.precioPropio === 19 && una.propiaAmbigua === false && una.otraPropiaGana === false && una.ofertasPropias === 1, una)
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)

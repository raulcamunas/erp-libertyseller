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

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)

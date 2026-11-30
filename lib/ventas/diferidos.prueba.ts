import { claseDeHoja, leerDiferidos, sinDiferidosLiberados } from '@/lib/ventas/lectura'

/**
 * LO DIFERIDO (Finances 2024-06-19): transacciones REALES de Creative Toys del 30 nov 2026 (las que Amazon aún no había liberado), con su desglose tal cual.
 * Cada una tiene que dar, con la forma de la v0, lo mismo que su total en Amazon: cobrado − promo + tarifas = total.
 */
let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const casi = (a: number, b: number) => Math.abs(a - b) < 0.005

/** De «AmazonFees>Commission>Base=-3.78» al desglose anidado de Amazon */
function desglose(hojas: Record<string, number>) {
  type N = { breakdownType: string; breakdownAmount: { currencyAmount: number; currencyCode: string }; breakdowns: N[] }
  const raiz: N[] = []
  for (const [camino, v] of Object.entries(hojas)) {
    let nivel = raiz
    for (const parte of camino.split('>')) {
      let n = nivel.find((x) => x.breakdownType === parte)
      if (!n) {
        n = { breakdownType: parte, breakdownAmount: { currencyAmount: 0, currencyCode: 'EUR' }, breakdowns: [] }
        nivel.push(n)
      }
      n.breakdownAmount.currencyAmount = Math.round((n.breakdownAmount.currencyAmount + v) * 100) / 100
      nivel = n.breakdowns
    }
  }
  return raiz
}
const tx = (tipo: string, pedido: string, fecha: string, items: Array<{ sku: string; q: number; h: Record<string, number> }>) => ({
  transactionType: tipo,
  transactionId: `${tipo}_${pedido}`,
  transactionStatus: 'DEFERRED',
  postedDate: fecha,
  marketplaceDetails: { marketplaceId: 'A1RKKUPIHCS9HS', marketplaceName: 'Amazon.es' },
  relatedIdentifiers: [{ relatedIdentifierName: 'FINANCIAL_EVENT_GROUP_ID', relatedIdentifierValue: 'x' }, { relatedIdentifierName: 'ORDER_ID', relatedIdentifierValue: pedido }],
  contexts: [{ deferralReason: 'DD7', maturityDate: '2026-12-10T19:00:00Z', contextType: 'DeferredContext' }],
  items: items.map((i) => ({ breakdowns: desglose(i.h), contexts: [{ asin: 'B0', quantityShipped: i.q, sku: i.sku, fulfillmentNetwork: 'AFN', contextType: 'ProductContext' }] })),
})
const DSF = (b: number, t: number) => ({ 'DigitalServicesFee>DigitalServicesFee>Base': b, 'DigitalServicesFee>DigitalServicesFee>Tax': t })
const FBA = (b: number, t: number) => ({ 'AmazonFees>FBAPerUnitFulfillmentFee>Base': b, 'AmazonFees>FBAPerUnitFulfillmentFee>Tax': t })
const COM = (b: number, t: number) => ({ 'AmazonFees>Commission>Base': b, 'AmazonFees>Commission>Tax': t })

const REALES = [
  { total: 14.51, t: tx('Shipment', '402-4618776-7292352', '2026-11-30T09:36:10Z', [{ sku: 'B3-POVL-HWCF', q: 1, h: { 'PromoRebates>OurPriceDiscount': -2.8, ...DSF(-0.11, -0.02), 'ProductCharges>OurPricePrincipal': 27.99, ...FBA(-4.95, -1.03), ...COM(-3.78, -0.79) } }]) },
  { total: 22.75, t: tx('Shipment', '404-3114506-4686762', '2026-11-30T08:00:00Z', [{ sku: 'T7-0CG9-DSP7', q: 1, h: { ...DSF(-0.18, -0.04), 'ProductCharges>OurPricePrincipal': 19.99, ...FBA(-4.03, -0.85), ...COM(-6, -1.26) } }, { sku: 'T7-0CG9-DSP7', q: 1, h: { 'ProductCharges>OurPricePrincipal': 19.99, ...FBA(-4.03, -0.84) } }]) },
  { total: 11.39, t: tx('Shipment', '404-3588460-8189119', '2026-11-29T08:00:00Z', [{ sku: 'T7-0CG9-DSP7', q: 1, h: { ...DSF(-0.09, -0.01), 'ProductCharges>OurPricePrincipal': 19.99, ...FBA(-4.03, -0.84), ...COM(-3, -0.63), 'AmazonFees>GiftwrapChargeback>Base': -2.47, 'AmazonFees>GiftwrapChargeback>Tax': -0.52, 'Other>GiftwrapPrincipal': 2.99 } }]) },
  { total: 17.48, t: tx('Shipment', '407-9893845-9560318', '2026-11-29T08:00:00Z', [{ sku: 'CT60187', q: 1, h: { 'PromoRebates>OurPriceDiscount': -3, ...DSF(-0.08, -0.02), 'ProductCharges>OurPricePrincipal': 29.99, ...FBA(-5.08, -1.06), ...COM(-4.05, -0.57), 'AmazonFees>Commission>Promo': 1.35 } }]) },
  { total: 11.32, t: tx('Shipment', '404-0180166-9506735', '2026-11-30T07:55:39Z', [{ sku: 'WM04175', q: 1, h: { 'PromoRebates>ShippingDiscount': -0.75, ...DSF(-0.09, -0.02), 'ProductCharges>OurPricePrincipal': 19.99, 'Shipping>ShippingPrincipal': 0.75, ...FBA(-4.07, -0.86), ...COM(-3, -0.63) } }]) },
  { total: 13.42, t: tx('Shipment', '405-4763271-7977953', '2026-11-30T02:09:00Z', [{ sku: 'CTES69687', q: 1, h: { 'PromoRebates>OurPriceDiscount': -2.5, ...DSF(-0.1, -0.02), 'ProductCharges>OurPricePrincipal': 24.99, 'Shipping>ShippingPrincipal': 0.86, ...FBA(-4.03, -0.85), ...COM(-3.37, -0.7), 'AmazonFees>ShippingChargeback>Base': -0.71, 'AmazonFees>ShippingChargeback>Tax': -0.15 } }]) },
]
const REEMBOLSO = tx('Refund', '405-2126796-1609164', '2026-11-30T03:45:28Z', [{ sku: 'WM40297', q: 1, h: { ...DSF(0.13, 0.02), 'ProductCharges>OurPricePrincipal': -28.49, ...COM(4.27, 0.89), 'AmazonFees>RefundCommission>Base': -0.85, 'AmazonFees>RefundCommission>Tax': -0.18 } }])

console.log('\n=== qué es cada hoja del desglose ===')
ok('lo cobrado', claseDeHoja(['ProductCharges', 'OurPricePrincipal']) === 'cargo' && claseDeHoja(['Shipping', 'ShippingPrincipal']) === 'cargo' && claseDeHoja(['Other', 'GiftwrapPrincipal']) === 'cargo')
ok('el IVA cobrado', claseDeHoja(['ProductCharges', 'OurPriceTax']) === 'iva' && claseDeHoja(['Tax', 'OurPriceTax']) === 'iva')
ok('la comisión (con su IVA y su ajuste de promoción) y los servicios digitales', claseDeHoja(['AmazonFees', 'Commission', 'Base']) === 'referral' && claseDeHoja(['AmazonFees', 'Commission', 'Tax']) === 'referral' && claseDeHoja(['AmazonFees', 'Commission', 'Promo']) === 'referral' && claseDeHoja(['DigitalServicesFee', 'DigitalServicesFee', 'Tax']) === 'referral')
ok('FBA', claseDeHoja(['AmazonFees', 'FBAPerUnitFulfillmentFee', 'Tax']) === 'fba')
ok('lo demás (gastos de envío y envoltorio que cobra Amazon)', claseDeHoja(['AmazonFees', 'ShippingChargeback', 'Base']) === 'otras' && claseDeHoja(['AmazonFees', 'GiftwrapChargeback', 'Tax']) === 'otras')
ok('promociones', claseDeHoja(['PromoRebates', 'ShippingDiscount']) === 'promo')

console.log('\n=== los cobros diferidos reales cuadran con su total en Amazon ===')
for (const { total, t } of REALES) {
  const { tarifas } = leerDiferidos([t], 'A1RKKUPIHCS9HS', {})
  const suma = tarifas.reduce((a, x) => a + x.cobrado - x.promo + x.referral + x.fba + x.otras, 0)
  const pedido = t.relatedIdentifiers[1].relatedIdentifierValue
  ok(`${pedido}: ${total.toFixed(2)} €`, casi(suma, total) && tarifas.every((x) => x.pedido === pedido), `${suma.toFixed(2)} ${JSON.stringify(tarifas)}`)
}
{
  const [a] = leerDiferidos([REALES[0].t], 'A1RKKUPIHCS9HS', {}).tarifas
  ok('Abuelita: cobrado 27,99, promo 2,80, comisión + servicios digitales −4,70, FBA −5,98, día 30', a.cobrado === 27.99 && a.promo === 2.8 && a.referral === -4.7 && a.fba === -5.98 && a.otras === 0 && a.unidades === 1 && a.dia === '2026-11-30' && a.iva === 0, JSON.stringify(a))
  const dos = leerDiferidos([REALES[1].t], 'A1RKKUPIHCS9HS', {}).tarifas
  ok('un pedido con dos artículos del mismo SKU da dos tramos (el servidor los junta): 2 uds, 39,98', dos.length === 2 && dos.reduce((s, x) => s + x.unidades, 0) === 2 && casi(dos.reduce((s, x) => s + x.cobrado, 0), 39.98))
  const env = leerDiferidos([REALES[5].t], 'A1RKKUPIHCS9HS', {}).tarifas[0]
  ok('los gastos de envío cobrados van en lo cobrado y lo que Amazon cobra por el envío en «otras»', env.cobrado === 25.85 && env.otras === -0.86 && env.promo === 2.5, JSON.stringify(env))
  const regalado = leerDiferidos([REALES[4].t], 'A1RKKUPIHCS9HS', {}).tarifas[0]
  ok('el envío regalado (ShippingDiscount) no es venta ni promoción, como Sellerboard: cobrado 19,99 y promo 0', regalado.cobrado === 19.99 && regalado.promo === 0, JSON.stringify(regalado))
  const real = leerDiferidos([tx('Shipment', '400-0000001-0000001', '2026-10-09T08:00:00Z', [{ sku: 'PLACA', q: 3, h: { 'PromoRebates>OurPriceDiscount': -8.65, 'PromoRebates>ShippingDiscount': -3.3, 'ProductCharges>OurPricePrincipal': 86.52, 'Tax>OurPriceTax': 18.17, 'Tax>OurPriceTaxDiscount': -1.82, 'Tax>ShippingTax': 0.69, 'Tax>ShippingTaxDiscount': -0.69, 'Shipping>ShippingPrincipal': 3.3 } }])], 'A1RKKUPIHCS9HS', {}).tarifas[0]
  ok('3 unidades con un 10 %: el descuento sí es promoción y el envío regalado se va', casi(real.cobrado, 102.87) && casi(real.promo, 8.65), JSON.stringify(real))
}

console.log('\n=== un reembolso diferido real ===')
{
  const { reembolsos, tarifas } = leerDiferidos([REEMBOLSO], 'A1RKKUPIHCS9HS', {})
  const r = reembolsos[0]
  ok('sale un reembolso y ninguna tarifa', reembolsos.length === 1 && tarifas.length === 0)
  ok('devuelto 28,49 al comprador, 1 unidad, comisiones +4,28 (Amazon devuelve la comisión y cobra la de reembolso)', r.importe === 28.49 && r.unidades === 1 && r.extra === 4.28 && r.tipo === 'reembolso' && r.sku === 'WM40297', JSON.stringify(r))
  ok('cuadra con el total de Amazon (−24,21)', casi(-r.importe + r.extra, -24.21))
  ok('el día es el de España (03:45 UTC = 30 nov)', r.dia === '2026-11-30')
  ok('clave provisional, distinta de la de la v0', r.clave.startsWith('d|r|405-2126796-1609164|WM40297|'))
}

console.log('\n=== cuando Amazon lo libera, el provisional se va ===')
{
  const prov = { clave: 'd|r|405-2126796-1609164|WM40297|Refund_x#1' }
  const otro = { clave: 'd|r|999|SKU|Refund_y#1' }
  const liberado = { clave: 'r|405-2126796-1609164|WM40297|2026-12-02T10:00:00Z|-28.49EUR#1' }
  const quedan = sinDiferidosLiberados([prov, otro, liberado]).map((m) => m.clave)
  ok('se queda el liberado y el provisional de otro pedido; el de ese pedido se va', quedan.length === 2 && quedan.includes(liberado.clave) && quedan.includes(otro.clave))
  ok('lo que no es reembolso no se toca', sinDiferidosLiberados([{ clave: 'o|AdjustmentEventList|x' }, { clave: 'p|x' }]).length === 2)
}
{
  const liberada = leerDiferidos([{ ...REALES[0].t, transactionStatus: 'RELEASED' }], 'A1RKKUPIHCS9HS', {})
  ok('una transacción ya liberada no se lee como diferida (la trae la v0)', liberada.tarifas.length === 0)
}

console.log(fallos ? `\n${fallos} FALLOS` : `\nTODO BIEN (${comprobaciones} comprobaciones)`)
process.exit(fallos ? 1 : 0)

import { ajustarPeriodo, sumarTotales, periodosDe, rangoAComparar, rangoDePreajuste, totalizar, type FilaPanel } from './panel'
import { costePickPack } from './ajustes'
import { costeDelDia, historialPorSku } from './ajustes-filas'
import { aLaLineaEntera, firmaSinFecha, leerDinero, parsearPedidosVentas, REFERRAL_POR_DEFECTO, resumirDias, tarifasConEstimacion } from './lectura'

let fallos = 0
const ok = (que: string, c: boolean, detalle = '') => {
  console.log(`  ${c ? 'OK   ' : 'FALLA'} ${que}${c ? '' : ` -> ${detalle}`}`)
  if (!c) fallos++
}
const casi = (a: number, b: number) => Math.abs(a - b) < 0.011

console.log('=== periodos ===')
{
  const p = periodosDe('clasica', '2026-11-26', 0.5)
  ok('cinco baldosas como Sellerboard', p.map((x) => x.id).join() === 'hoy,ayer,mes,pronostico,pasado')
  ok('el mes pasado es octubre entero', p[4].desde === '2026-10-01' && p[4].hasta === '2026-10-31')
  ok('el pronóstico escala 30 / 25,5 días', casi(p[3].escala as number, 30 / 25.5), String(p[3].escala))
  const anio = rangoAComparar(p[0], 'anio')
  ok('hoy se compara con el mismo día del año pasado', anio?.desde === '2025-11-26' && anio?.hasta === '2025-11-26')
  ok('el pronóstico, con el mes entero del año pasado', rangoAComparar(p[3], 'anio')?.hasta === '2025-11-30')
  ok('ayer con el periodo anterior es anteayer', rangoAComparar(p[1], 'anterior')?.desde === '2026-11-24')
  ok('el mes pasado con el anterior es septiembre entero', JSON.stringify(rangoAComparar(p[4], 'anterior')) === '{"desde":"2026-09-01","hasta":"2026-09-30"}')
  ok('este mes con el anterior: los mismos 26 días de octubre', JSON.stringify(rangoAComparar(p[2], 'anterior')) === '{"desde":"2026-10-01","hasta":"2026-10-26"}')
  const s = periodosDe('semanas', '2026-11-26', 0.5)
  ok('la semana empieza el lunes', s[0].desde === '2026-11-23' && s[1].desde === '2026-11-16' && s[1].hasta === '2026-11-22')
}

console.log('=== el beneficio (el ejemplo de Sellerboard: un jamón a 119,99 en Francia) ===')
{
  const f: FilaPanel = { dia: '2026-11-26', mkt: 'A13V1IB3VIYZZH', sku: 'MONTE 004 - FR', asin: 'B0', unidades: 1, pedidos: 1, ventas: 119.99, promo: 0, referral: -21.78, fba: 0, otras: 0, estimadas: -21.78, reembolsos: 0, reembolsado: 0, comisionReembolso: 0, ajustes: 0, publicidad: 0, ventasPpc: 0, unidadesPpc: 0 }
  const t = totalizar([f], 21, {})
  ok('la comisión que da Amazon con IVA (21,78) se descuenta sin él: 18,00, como Sellerboard', Math.abs(t.referral + 18) < 0.011, String(t.referral))
  ok('IVA 20,82 (el 21 % que va dentro del precio)', casi(t.iva, 20.82), String(t.iva))
  ok('ganancia neta 81,17, como Sellerboard', casi(t.neto, 81.17), String(t.neto))
  ok('margen 67,6 %', casi((t.margen as number) * 100, 67.65), String(t.margen))
  const conCoste = totalizar([f], 21, { 'MONTE 004 - FR': 40 })
  ok('con coste de 40 € la ganancia baja 40 y el ROI sale', casi(conCoste.neto, 41.17) && casi(conCoste.roi as number, 41.17 / 40))
  const reemb = totalizar([{ ...f, reembolsos: 1, reembolsado: 119.99, comisionReembolso: 17.424 }], 21, {})
  ok('un reembolso entero: el IVA se recupera y solo se pierde la comisión no devuelta', casi(reemb.iva, 0) && casi(reemb.neto, 119.99 - 18 - 119.99 + 14.4), String(reemb.neto))
}

console.log('=== el envío regalado en la v0 (con la forma real de Amazon) ===')
{
  const e = (n: number) => ({ CurrencyAmount: n, CurrencyCode: 'EUR' })
  const C = (pares: Record<string, number>) => Object.entries(pares).map(([ChargeType, n]) => ({ ChargeType, ChargeAmount: e(n) }))
  const P = (pares: Array<[string | undefined, number]>) => pares.map(([PromotionId, n]) => ({ PromotionType: 'PromotionMetaDataDefinitionValue', PromotionId, PromotionAmount: e(n) }))
  const linea = (pedido: string, cargos: Record<string, number>, promos: Array<[string | undefined, number]>) =>
    leerDinero({ ShipmentEventList: [{ AmazonOrderId: pedido, MarketplaceName: 'Amazon.es', PostedDate: '2026-10-10T10:00:00Z', ShipmentItemList: [{ SellerSKU: 'S', QuantityShipped: 1, ItemChargeList: C(cargos), PromotionList: P(promos), ItemFeeList: [] }] }] }, 'A1RKKUPIHCS9HS', { EUR: 1 }).tarifas[0]
  const DIEZ = 'Porcentaje 10% descuento 2 o mas unidades 2026/07/01 15-28-14-101'
  const a = linea('400-0000001-0000001', { Principal: 86.52, Tax: 18.17, ShippingCharge: 3.3, ShippingTax: 0.69 }, [[DIEZ, -8.65], [DIEZ, -1.82], [undefined, -3.3], [undefined, -0.69]])
  ok('10 % + envío regalado sin id: cobrado 104,69, promo 10,47 y el IVA sin el del envío', casi(a.cobrado, 104.69) && casi(a.promo, 10.47) && casi(a.iva ?? 0, 18.17), JSON.stringify(a))
  const b = linea('400-0000002-0000002', { Principal: 24.51, Tax: 5.39, ShippingCharge: 3.27, ShippingTax: 0.72 }, [['PAWS-V2-10000000000-91', -3.27], ['PAWS-V2-10000000000-91', -0.72]])
  ok('envío regalado con id PAWS: cobrado 29,90 y promo 0', casi(b.cobrado, 29.9) && casi(b.promo, 0), JSON.stringify(b))
  const c = linea('400-0000003-0000003', { Principal: 73.56, Tax: 15.45, ShippingCharge: 4.12, ShippingTax: 0.87 }, [[DIEZ, -7.35], [DIEZ, -1.55]])
  ok('envío PAGADO y un 10 %: el envío sigue en lo cobrado (94,00) y la promo es toda del precio (8,90)', casi(c.cobrado, 94) && casi(c.promo, 8.9), JSON.stringify(c))
  const d = linea('400-0000004-0000004', { Principal: 33.04, Tax: 6.94 }, [[DIEZ, -3.3], [DIEZ, -0.7]])
  ok('sin envío: nada cambia (cobrado 39,98, promo 4)', casi(d.cobrado, 39.98) && casi(d.promo, 4), JSON.stringify(d))
}

console.log('=== el informe de pedidos ===')
{
  const cab = ['amazon-order-id', 'purchase-date', 'order-status', 'fulfillment-channel', 'sales-channel', 'sku', 'asin', 'item-status', 'quantity', 'currency', 'item-price', 'shipping-price', 'item-promotion-discount'].join('\t')
  const filas = [
    ['403-1', '2026-11-26T13:43:00+00:00', 'Pending', 'Merchant', 'Amazon.fr', 'MONTE 004 - FR', 'B0FMZWK26K', 'Unshipped', '1', 'EUR', '119.99', '', ''],
    ['403-2', '2026-11-26T12:00:00+00:00', 'Cancelled', 'Merchant', 'Amazon.fr', 'MONTE 004 - FR', 'B0FMZWK26K', 'Cancelled', '1', 'EUR', '119.99', '', ''],
    ['403-3', '2026-11-25T23:30:00+00:00', 'Shipped', 'Merchant', 'Amazon.co.uk', 'UK1', 'B0X', 'Shipped', '2', 'GBP', '85', '5', '10'],
    ['403-4', '2026-11-26T10:00:00+00:00', 'Pending', 'Merchant', 'Amazon.es', 'ES1', 'B0Y', 'Unshipped', '1', '', '', '', ''],
  ].map((f) => f.join('\t'))
  const r = parsearPedidosVentas([cab, ...filas].join('\n'), 'A1RKKUPIHCS9HS', { EUR: 1, GBP: 0.85 })
  ok('los cancelados no cuentan', r.canceladas === 1 && r.lineas.length === 3)
  const uk = r.lineas.find((l) => l.sku === 'UK1')
  ok('libras a euros con envío y la promoción aparte', uk != null && casi(uk.ventas as number, 90 / 0.85) && casi(uk.promo, 10 / 0.85), JSON.stringify(uk))
  ok('el día es el de Londres para el Reino Unido', uk?.dia === '2026-11-25')
  ok('un pendiente sin precio llega sin precio (se estima al resumir)', r.lineas.find((l) => l.sku === 'ES1')?.ventas === null)
}
{
  // 3 unidades a 34,90 con un 10 % de descuento y el envío de Prime (3,99) cobrado y regalado
  const cab = ['amazon-order-id', 'purchase-date', 'order-status', 'fulfillment-channel', 'sales-channel', 'sku', 'asin', 'item-status', 'quantity', 'currency', 'item-price', 'shipping-price', 'item-promotion-discount', 'ship-promotion-discount'].join('\t')
  const fila = ['400-0000001-0000001', '2026-10-08T10:00:00+00:00', 'Shipped', 'Amazon', 'Amazon.es', 'PLACA', 'B0X', 'Shipped', '3', 'EUR', '104.70', '3.99', '-10.47', '-3.99'].join('\t')
  const [l] = parsearPedidosVentas([cab, fila].join('\n'), 'A1RKKUPIHCS9HS', { EUR: 1 }).lineas
  ok('el envío regalado no es venta ni promoción (como Sellerboard): ventas 104,70 y promo 10,47', l != null && casi(l.ventas as number, 104.7) && casi(l.promo, 10.47), JSON.stringify(l))
}

console.log('=== ajustes de la cuenta (Configuración) ===')
{
  const fila = (dia: string, extra: Partial<FilaPanel> = {}): FilaPanel => ({ dia, mkt: 'A1RKKUPIHCS9HS', sku: 'X', asin: null, unidades: 1, pedidos: 1, ventas: 121, promo: 0, referral: -12.1, fba: -6.05, otras: 0, estimadas: 0, reembolsos: 0, reembolsado: 0, comisionReembolso: 0, ajustes: 0, publicidad: 10, ventasPpc: 0, unidadesPpc: 0, ...extra })
  const base = totalizar([fila('2026-11-10')], { pct: 21, porPais: false }, {})
  ok('sin ajustes, como siempre: IVA 21 y tarifas sin IVA', casi(base.iva, 21) && casi(base.tarifas, -15) && casi(base.publicidad, 10), JSON.stringify(base))
  const sinIva = totalizar([fila('2026-11-10')], { pct: 21, porPais: false, ivaVentas: false }, {})
  ok('«Considerar para IVA» apagado: sin IVA en las ventas', sinIva.iva === 0)
  const desde = totalizar([fila('2026-10-10'), fila('2026-11-10')], { pct: 21, porPais: false, ivaVentasDesde: '2026-11-01' }, {})
  ok('IVA desde el 1 de noviembre: solo la segunda', casi(desde.iva, 21))
  const tarifas = totalizar([fila('2026-11-10')], { pct: 21, porPais: false, tarifasConIva: false }, {})
  ok('tarifas sin IVA recuperable: se cuentan enteras', casi(tarifas.tarifas, -18.15))
  const pub = totalizar([fila('2026-11-10')], { pct: 21, porPais: false, ivaPublicidad: true }, {})
  ok('IVA local en publicidad: 10 → 12,10', casi(pub.publicidad, 12.1) && casi(pub.neto, base.neto - 2.1))
  const pp = totalizar([fila('2026-11-10', { pickpack: 3 })], { pct: 21, porPais: false }, {})
  ok('pick & pack se resta', casi(pp.pickpack, 3) && casi(pp.neto, base.neto - 3))
  const neto = totalizar([fila('2026-11-10')], { pct: 21, porPais: false, margenSobreNeto: true }, {})
  ok('margen sobre ventas netas (100 en vez de 121)', neto.margen != null && casi(neto.margen * 100, (base.neto / 100) * 100))
  ok('pick & pack: 2 pedidos de 3 uds., 1 € paquete, 0,50 € artículo', costePickPack({ pickPaquete: 1, pickArticulo: 0.5, pickPrimeros: null, pickPrecioPrimeros: null }, 2, 6) === 5)
  ok('pick & pack: el primer artículo a 0,80 y el resto a 0,50', costePickPack({ pickPaquete: 1, pickArticulo: 0.5, pickPrimeros: 1, pickPrecioPrimeros: 0.8 }, 2, 6) === 5.6)
}

console.log('=== cuadre con Sellerboard (27 nov 2026) ===')
{
  const eur = (n: number, m = 'EUR') => ({ CurrencyAmount: n, CurrencyCode: m })
  const fila = (dia: string, extra: Partial<FilaPanel> = {}): FilaPanel => ({ dia, mkt: 'A1RKKUPIHCS9HS', sku: 'X', asin: null, unidades: 0, pedidos: 0, ventas: 0, promo: 0, referral: 0, fba: 0, otras: 0, estimadas: 0, reembolsos: 0, reembolsado: 0, comisionReembolso: 0, ajustes: 0, publicidad: 0, ventasPpc: 0, unidadesPpc: 0, ...extra })
  // IVA: venta el día 1 y reembolso entero el día 5 (filas distintas) → IVA 0
  const iv = totalizar([fila('2026-11-01', { unidades: 1, pedidos: 1, ventas: 121 }), fila('2026-11-05', { reembolsos: 1, reembolsado: 121 })], { pct: 21, porPais: false }, {})
  ok('el IVA del reembolso se recupera aunque caiga otro día', casi(iv.iva, 0), String(iv.iva))
  // Valor de lo devuelto: coste 10 por unidad, 1 reembolsada
  const vd = totalizar([fila('2026-11-05', { reembolsos: 1, reembolsado: 121 })], { pct: 21, porPais: false }, { X: 10 })
  ok('lo reembolsado devuelve su coste al coste de reembolso', casi(vd.valorDevuelto, 10) && casi(vd.costeReembolso, -111), JSON.stringify([vd.valorDevuelto, vd.costeReembolso]))
  // Pago estimado: resta la publicidad
  const pg = totalizar([fila('2026-11-01', { unidades: 1, pedidos: 1, ventas: 100, publicidad: 20 })], { pct: 21, porPais: false }, {})
  ok('el pago estimado resta la publicidad', casi(pg.pago, 80))
  // Pronóstico: la suscripción (fila sin SKU) no se multiplica
  const pr = totalizar([fila('2026-11-03', { sku: '', otras: -47.19 }), fila('2026-11-03', { unidades: 1, pedidos: 1, ventas: 121 })], { pct: 21, porPais: false }, {}, 10)
  ok('el pronóstico no multiplica la suscripción', casi(pr.otras, -39) && casi(pr.ventas, 1210), JSON.stringify([pr.otras, pr.ventas]))

  // Ajuste de Amazon con 1 unidad: AdjustmentAmount + PerUnitAmount + TotalAmount → solo el total (antes salía x3)
  const aj = leerDinero({ AdjustmentEventList: [{ AdjustmentType: 'REVERSAL_REIMBURSEMENT', PostedDate: '2026-11-10T10:00:00Z', AdjustmentAmount: eur(24.08), AdjustmentItemList: [{ SellerSKU: 'X', Quantity: '1', PerUnitAmount: eur(24.08), TotalAmount: eur(24.08) }] }] }, 'A1RKKUPIHCS9HS', { EUR: 1 })
  ok('un ajuste cuenta su total, no x3', aj.movimientos.length === 1 && casi(aj.movimientos[0].importe, 24.08) && aj.movimientos[0].tipo === 'ajuste', JSON.stringify(aj.movimientos))
  const cl = leerDinero({ AdjustmentEventList: [{ AdjustmentType: 'COMPENSATED_CLAWBACK', PostedDate: '2026-11-10T10:00:00Z', AdjustmentAmount: eur(-40.96) }] }, 'A1RKKUPIHCS9HS', { EUR: 1 })
  ok('un clawback negativo es ajuste (sin quitarle IVA), no tarifa', cl.movimientos[0]?.tipo === 'ajuste')
  const rs = leerDinero({ AdjustmentEventList: [{ AdjustmentType: 'ReserveDebit', PostedDate: '2026-11-10T10:00:00Z', AdjustmentAmount: eur(-178.34) }, { AdjustmentType: 'ReserveCredit', PostedDate: '2026-11-10T10:00:00Z', AdjustmentAmount: eur(178.34) }, { AdjustmentType: 'Debt Adjustment', PostedDate: '2026-11-10T10:00:00Z', AdjustmentAmount: eur(-50) }] }, 'A1RKKUPIHCS9HS', { EUR: 1 })
  ok('reservas y compensación de deudas no cuentan', rs.movimientos.length === 0)
  const pb = leerDinero({ AdjustmentEventList: [{ AdjustmentType: 'ReturnPostageBilling_Postage', PostedDate: '2026-11-10T10:00:00Z', AdjustmentAmount: eur(-2.64) }] }, 'A1RKKUPIHCS9HS', { EUR: 1 })
  ok('el franqueo de devoluciones es tarifa', pb.movimientos[0]?.tipo === 'tarifa_cuenta')

  // Claves estables: el mismo evento en otra posición de la página (o en otra página) da la misma clave
  const ev = { AdjustmentType: 'WAREHOUSE_DAMAGE', PostedDate: '2026-11-10T10:00:00Z', AdjustmentAmount: eur(22.68) }
  const otro = { AdjustmentType: 'WAREHOUSE_LOST', PostedDate: '2026-11-11T10:00:00Z', AdjustmentAmount: eur(5) }
  const a1 = leerDinero({ AdjustmentEventList: [ev, otro] }, 'A1RKKUPIHCS9HS', { EUR: 1 })
  const a2 = leerDinero({ AdjustmentEventList: [otro, ev] }, 'A1RKKUPIHCS9HS', { EUR: 1 })
  ok('releer con otro orden no cambia las claves', JSON.stringify(a1.movimientos.map((m) => m.clave).sort()) === JSON.stringify(a2.movimientos.map((m) => m.clave).sort()))
  const vistas = new Map<string, number>()
  const p1 = leerDinero({ ServiceFeeEventList: [{ FeeList: [{ FeeType: 'Subscription', FeeAmount: eur(-39) }] }] }, 'A1RKKUPIHCS9HS', { EUR: 1 }, { diaSinFecha: '2026-11-10', vistas })
  const p2 = leerDinero({ ServiceFeeEventList: [{ FeeList: [{ FeeType: 'Subscription', FeeAmount: eur(-39) }] }] }, 'A1RKKUPIHCS9HS', { EUR: 1 }, { diaSinFecha: '2026-11-10', vistas })
  ok('dos tarifas iguales en páginas distintas no se pisan', p1.movimientos[0].clave !== p2.movimientos[0].clave)
  // Divisa: la clave va con el importe original (el cambio del día no la cambia)
  const r1 = leerDinero({ RefundEventList: [{ AmazonOrderId: 'P', PostedDate: '2026-11-10T10:00:00Z', MarketplaceName: 'Amazon.co.uk', ShipmentItemAdjustmentList: [{ SellerSKU: 'X', QuantityShipped: 1, ItemChargeAdjustmentList: [{ ChargeType: 'Principal', ChargeAmount: eur(-50, 'GBP') }] }] }] }, 'A1RKKUPIHCS9HS', { EUR: 1, GBP: 0.85 })
  const r2 = leerDinero({ RefundEventList: [{ AmazonOrderId: 'P', PostedDate: '2026-11-10T10:00:00Z', MarketplaceName: 'Amazon.co.uk', ShipmentItemAdjustmentList: [{ SellerSKU: 'X', QuantityShipped: 1, ItemChargeAdjustmentList: [{ ChargeType: 'Principal', ChargeAmount: eur(-50, 'GBP') }] }] }] }, 'A1RKKUPIHCS9HS', { EUR: 1, GBP: 0.86 })
  ok('la clave de un reembolso en libras no cambia con el cambio del día', r1.movimientos[0].clave === r2.movimientos[0].clave)
  // Reembolso solo del envío: no es una unidad devuelta
  const re = leerDinero({ RefundEventList: [{ AmazonOrderId: 'P', PostedDate: '2026-11-10T10:00:00Z', MarketplaceName: 'Amazon.es', ShipmentItemAdjustmentList: [{ SellerSKU: 'X', QuantityShipped: 1, ItemChargeAdjustmentList: [{ ChargeType: 'ShippingCharge', ChargeAmount: eur(-3.99) }] }] }] }, 'A1RKKUPIHCS9HS', { EUR: 1 })
  ok('un reembolso del envío no cuenta como unidad reembolsada', re.movimientos[0].unidades === 0 && casi(re.movimientos[0].importe, 3.99))
  // EE. UU.: el impuesto retenido no es venta
  const us = leerDinero({ ShipmentEventList: [{ AmazonOrderId: 'U', PostedDate: '2026-11-10T18:00:00Z', MarketplaceName: 'Amazon.com', ShipmentItemList: [{ SellerSKU: 'X', QuantityShipped: 1, ItemChargeList: [{ ChargeType: 'Principal', ChargeAmount: eur(36.44, 'USD') }, { ChargeType: 'Tax', ChargeAmount: eur(2.61, 'USD') }], ItemTaxWithheldList: [{ TaxesWithheld: [{ ChargeType: 'MarketplaceFacilitatorTax-Principal', ChargeAmount: eur(-2.61, 'USD') }] }] }] }] }, 'ATVPDKIKX0DER', { EUR: 1, USD: 1 })
  ok('en EE. UU. lo cobrado no lleva el sales tax', casi(us.tarifas[0].cobrado, 36.44), String(us.tarifas[0]?.cobrado))
  // Publicidad facturada (historial): sin IVA
  const ads = leerDinero({ ProductAdsPaymentEventList: [{ postedDate: '2026-11-10T10:00:00Z', invoiceId: 'F1', baseValue: eur(100), taxValue: eur(21), transactionValue: eur(121) }] }, 'A1RKKUPIHCS9HS', { EUR: 1 }, { publicidadFacturada: true })
  ok('la publicidad facturada va sin IVA', casi(ads.movimientos[0].importe, -100))
  // Un pedido con dos SKU cuenta un pedido
  const rd = resumirDias(
    [
      { pedido: 'P1', sku: 'A', marketplace_id: 'A1RKKUPIHCS9HS', dia: '2026-11-10', asin: null, unidades: 2, ventas: 20, promo: 0, tarifa_referral: -3, tarifa_fba: -2, otras_tarifas: 0, tarifas_reales: true, fbm: true, envio: 0 },
      { pedido: 'P1', sku: 'B', marketplace_id: 'A1RKKUPIHCS9HS', dia: '2026-11-10', asin: null, unidades: 1, ventas: 10, promo: 0, tarifa_referral: -1.5, tarifa_fba: -1, otras_tarifas: 0, tarifas_reales: true, fbm: true, envio: 0 },
    ],
    [],
  )
  ok('un pedido con dos SKU es un pedido (y un paquete FBM)', rd.reduce((x, f) => x + f.pedidos, 0) === 1 && rd.reduce((x, f) => x + f.pedidos_fbm, 0) === 1)
}

console.log('=== ajustes nuevos de la Configuración ===')
{
  const f = (extra: Partial<FilaPanel> = {}): FilaPanel => ({ dia: '2026-11-10', mkt: 'A1RKKUPIHCS9HS', sku: 'X', asin: null, unidades: 1, pedidos: 1, ventas: 121, promo: 0, referral: 0, fba: 0, otras: 0, estimadas: 0, reembolsos: 0, reembolsado: 0, comisionReembolso: 0, ajustes: 0, publicidad: 0, ventasPpc: 0, unidadesPpc: 0, ...extra })
  const base = { pct: 21, porPais: false }
  const ent = totalizar([f({ sku: '', unidades: 0, pedidos: 0, ventas: 0, otras: -121, entrante: -121 })], { ...base, ignorarEntrantes: true }, {})
  ok('ignorar envíos entrantes: no cuentan como tarifa', casi(ent.otras, 0) && casi(ent.pago, -121))
  const vcs = totalizar([f({ ivaAmazon: 19 })], { ...base, vcs: true }, {})
  ok('VCS: el IVA de Amazon manda', casi(vcs.iva, 19))
  const sinDato = totalizar([f()], { ...base, vcs: true }, {})
  ok('VCS sin dato: con el %', casi(sinDato.iva, 21))
  const dev = totalizar([f({ unidades: 0, pedidos: 0, ventas: 0, reembolsos: 2, devueltasVendibles: 1, devueltasInservibles: 1 })], base, { X: 10 })
  ok('devuelto: 2 reembolsadas − 1 inservible = 10 €', casi(dev.valorDevuelto, 10))
  const pend = totalizar([f({ unidades: 0, pedidos: 0, ventas: 0, reembolsos: 2, devueltasVendibles: 0 })], { ...base, devolucionesPendientes: true }, { X: 10 })
  ok('devoluciones pendientes no a la venta: nada hasta que vuelvan', casi(pend.valorDevuelto, 0))
  const fifo = totalizar([f({ unidades: 2, cogs: 15 })], base, { X: 10 })
  ok('COGS FIFO de la fila manda sobre el de la ficha', casi(fifo.cogs, 15))
}

console.log('=== suma de todas las cuentas ===')
{
  const f = (ventas: number, pub: number): FilaPanel => ({ dia: '2026-11-10', mkt: 'A1RKKUPIHCS9HS', sku: 'X', asin: null, unidades: 1, pedidos: 1, ventas, promo: 0, referral: -10, fba: 0, otras: 0, estimadas: 0, reembolsos: 0, reembolsado: 0, comisionReembolso: 0, ajustes: 0, publicidad: pub, ventasPpc: 0, unidadesPpc: 0 })
  const a = totalizar([f(121, 10)], { pct: 21, porPais: false }, {})
  const b = totalizar([f(242, 5)], { pct: 21, porPais: false }, {})
  const t = sumarTotales([a, b])
  ok('el total suma TODAS las líneas (IVA, tarifas, pago) y no copia la primera cuenta', casi(t.iva, a.iva + b.iva) && casi(t.tarifas, a.tarifas + b.tarifas) && casi(t.pago, a.pago + b.pago) && casi(t.neto, a.neto + b.neto))
  ok('el TACOS se recalcula sobre la suma', t.tacos != null && casi(t.tacos * 1000, (15 / 363) * 1000))
}

console.log('=== baldosas a medida ===')
{
  const hoy = '2026-11-27'
  ok('último trimestre = jul–sep', JSON.stringify(rangoDePreajuste('ultimo_trimestre', hoy)) === '{"desde":"2026-07-01","hasta":"2026-09-30"}')
  ok('hace 2 meses = septiembre', rangoDePreajuste('hace2m', hoy).desde === '2026-09-01' && rangoDePreajuste('hace2m', hoy).hasta === '2026-09-30')
  ok('este año', rangoDePreajuste('este_anio', hoy).desde === '2026-01-01')
  const base = periodosDe('clasica', hoy, 0.5)[3]
  const a = ajustarPeriodo(base, { preajuste: 'este_trimestre' }, hoy)
  ok('el pronóstico cambiado a trimestre pierde la escala', a.desde === '2026-10-01' && a.hasta === hoy && !a.escala && a.ajustado === true && a.titulo === 'Este trimestre')
  const f = ajustarPeriodo(base, { desde: '2026-11-03', hasta: '2026-11-09' }, hoy)
  ok('rango propio', f.titulo === 'Rango propio' && f.desde === '2026-11-03')
  ok('sin ajuste, igual', ajustarPeriodo(base, undefined, hoy) === base)
}

console.log('=== las tarifas de servicio SIN fecha (almacenamiento, suscripción, retiradas) ===')
{
  const eur = (n: number) => ({ CurrencyAmount: n, CurrencyCode: 'EUR' })
  const eventos = {
    ServiceFeeEventList: [
      { FeeReason: 'FBA Storage Fee', FeeList: [{ FeeType: 'FBAStorageFee', FeeAmount: eur(-296.64) }] },
      { FeeList: [{ FeeType: 'Subscription', FeeAmount: eur(-39) }] },
      { AmazonOrderId: 'RET-1', SellerSKU: 'A', FeeList: [{ FeeType: 'FBARemovalFee', FeeAmount: eur(-1.2) }] },
      { AmazonOrderId: 'RET-1', SellerSKU: 'A', FeeList: [{ FeeType: 'FBARemovalFee', FeeAmount: eur(-1.2) }] },
    ],
  }
  const sin = leerDinero(eventos, 'A1RKKUPIHCS9HS', { EUR: 1 })
  ok('sin día del tramo se siguen descartando (historial)', sin.movimientos.length === 0)
  const d = leerDinero(eventos, 'A1RKKUPIHCS9HS', { EUR: 1 }, { diaSinFecha: '2026-11-10' })
  ok('con el día del tramo entran las cuatro', d.movimientos.length === 4 && d.movimientos.every((m) => m.dia === '2026-11-10' && m.tipo === 'tarifa_cuenta'), JSON.stringify(d.movimientos))
  ok('suman lo de Amazon', casi(d.movimientos.reduce((x, m) => x + m.importe, 0), -338.04))
  ok('dos retiradas iguales no se pisan', new Set(d.movimientos.map((m) => m.clave)).size === 4)
  const otra = leerDinero(eventos, 'A1RKKUPIHCS9HS', { EUR: 1 }, { diaSinFecha: '2026-11-11' })
  ok('releída otro día, misma firma (no se apunta dos veces)', otra.movimientos.every((m, i) => firmaSinFecha(m.clave) === firmaSinFecha(d.movimientos[i].clave)))
  ok('las claves con fecha no tienen firma', firmaSinFecha('o|AdjustmentEventList|2026-11-01|X|1|0') === null)
}

console.log('=== los movimientos de dinero ===')
{
  const eur = (n: number) => ({ CurrencyAmount: n, CurrencyCode: 'EUR' })
  const d = leerDinero(
    {
      ShipmentEventList: [{ AmazonOrderId: '403-1', PostedDate: '2026-11-26T15:00:00Z', MarketplaceName: 'Amazon.fr', ShipmentItemList: [{ SellerSKU: 'MONTE 004 - FR', QuantityShipped: 1, ItemChargeList: [{ ChargeType: 'Principal', ChargeAmount: eur(99.17) }, { ChargeType: 'Tax', ChargeAmount: eur(20.82) }], ItemFeeList: [{ FeeType: 'Commission', FeeAmount: eur(-18) }, { FeeType: 'ShippingHB', FeeAmount: eur(-0.55) }] }] }],
      RefundEventList: [{ AmazonOrderId: '403-9', PostedDate: '2026-11-26T09:00:00Z', MarketplaceName: 'Amazon.es', ShipmentItemAdjustmentList: [{ SellerSKU: 'X', QuantityShipped: 1, ItemChargeAdjustmentList: [{ ChargeType: 'Principal', ChargeAmount: eur(-50) }], ItemFeeAdjustmentList: [{ FeeType: 'Commission', FeeAmount: eur(7.5) }, { FeeType: 'RefundCommission', FeeAmount: eur(-1.5) }] }] }],
      ProductAdsPaymentEventList: [{ postedDate: '2026-11-26T09:00:00Z', transactionValue: eur(-300) }],
      ServiceFeeEventList: [{ FeeList: [{ FeeType: 'Subscription', FeeAmount: eur(-47.19) }], PostedDate: '2026-11-20T00:00:00Z' }],
    },
    'A1RKKUPIHCS9HS',
    { EUR: 1 },
  )
  const t = d.tarifas[0]
  ok('lo cobrado es precio + IVA', casi(t.cobrado, 119.99), JSON.stringify(t))
  ok('comisión y envío retenido por separado', casi(t.referral, -18) && casi(t.otras, -0.55))
  const r = d.movimientos.find((m) => m.tipo === 'reembolso')
  ok('el reembolso: 50 devueltos y 6 € de comisiones que vuelven', r != null && casi(r.importe, 50) && casi(r.extra, 6), JSON.stringify(r))
  ok('la publicidad que cobra Amazon NO se suma (va por el informe de Ads)', !d.movimientos.some((m) => Math.abs(m.importe) === 300))
  ok('la suscripción es una tarifa de la cuenta', d.movimientos.some((m) => m.tipo === 'tarifa_cuenta' && casi(m.importe, -47.19) && m.sku === ''))
}

console.log('=== el resumen del día ===')
{
  const filas = resumirDias(
    [
      { pedido: 'a', sku: 'S', marketplace_id: 'M', dia: '2026-11-20', asin: 'B', unidades: 1, ventas: 100, promo: 0, tarifa_referral: -15, tarifa_fba: -5, otras_tarifas: 0, tarifas_reales: true },
      { pedido: 'b', sku: 'S', marketplace_id: 'M', dia: '2026-11-26', asin: 'B', unidades: 2, ventas: null, promo: 0, tarifa_referral: null, tarifa_fba: null, otras_tarifas: null, tarifas_reales: false },
    ],
    [],
  )
  const hoy = filas.find((f) => f.dia === '2026-11-26')
  ok('un pendiente sin precio toma el precio medio del SKU', hoy != null && casi(hoy.ventas, 200), JSON.stringify(hoy))
  ok('y estima comisión y tarifa FBA con lo que Amazon le cobró antes', hoy != null && casi(hoy.tarifa_referral, -30) && casi(hoy.tarifa_fba, -10) && casi(hoy.tarifas_estimadas, -40))
}

console.log('=== tarifas estimadas con lo que dice Amazon (Entrais, 2 dic 2026) ===')
{
  const ES = 'A1RKKUPIHCS9HS'
  // Un QNAP a 627,71 € que nunca se había vendido: Amazon dice 57,22 € de comisión a ese precio (9,1 %)
  const qnap = { pedido: 'q', sku: '36936', marketplace_id: ES, dia: '2026-12-02', asin: 'B', unidades: 1, ventas: 627.71, promo: 0, tarifa_referral: null, tarifa_fba: null, otras_tarifas: null, tarifas_reales: false, fbm: true }
  const est = new Map([[`${ES}|36936`, { pct: 57.22 / 627.71, referencia: 627.71, fba: 5.64 }]])
  const [f] = resumirDias([qnap], [], [], est)
  // Con la tasa digital (3 %) y el IVA dentro, como las reales; el panel quita el IVA: 58,94 €, lo mismo que el motor de Entrais
  ok('la comisión de Amazon, no el 15 %', casi(f.tarifa_referral, -57.22 * 1.03 * 1.21) && casi(f.tarifa_referral / 1.21, -58.94), String(f.tarifa_referral))
  ok('en FBM no hay logística de Amazon', f.tarifa_fba === 0)
  ok('y cuenta como estimada', casi(f.tarifas_estimadas, f.tarifa_referral))
  const [sin] = resumirDias([qnap], [])
  ok('sin estimación de Amazon, el 15 % de siempre', casi(sin.tarifa_referral, -REFERRAL_POR_DEFECTO * 627.71))
  const [fba] = resumirDias([{ ...qnap, fbm: false, unidades: 2, ventas: 1255.42 }], [], [], est)
  ok('en FBA, la logística por unidad', casi(fba.tarifa_fba, -5.64 * 2 * 1.03 * 1.21), String(fba.tarifa_fba))
  const [lejos] = resumirDias([{ ...qnap, ventas: 400 }], [], [], est)
  ok('a un precio muy distinto del pedido no vale (mínimos y tramos): el 15 %', casi(lejos.tarifa_referral, -REFERRAL_POR_DEFECTO * 400))
  const real = { ...qnap, pedido: 'r', dia: '2026-11-20', tarifa_referral: -60, tarifas_reales: true }
  const hoy = resumirDias([real, qnap], [], [], est).find((x) => x.dia === '2026-12-02')
  ok('lo que Amazon ya le cobró a ese SKU manda sobre la estimación', hoy != null && casi(hoy.tarifa_referral, -60), JSON.stringify(hoy?.tarifa_referral))
  ok('fuera de Europa, sin IVA ni tasa digital', casi(tarifasConEstimacion({ pct: 0.15, referencia: 20, fba: 4 }, 20, 1, 'ATVPDKIKX0DER', false)?.referral ?? 0, -3) && casi(tarifasConEstimacion({ pct: 0.15, referencia: 20, fba: 4 }, 20, 1, 'ATVPDKIKX0DER', false)?.fba ?? 0, -4))
  ok('sin unidades o sin precio, nada', tarifasConEstimacion({ pct: 0.07, referencia: 20, fba: null }, 0, 1, ES, true) === null && tarifasConEstimacion({ pct: NaN, referencia: 20, fba: null }, 20, 1, ES, true) === null)
}

// IVA retenido por Amazon como facilitador (Yo by Yolanda, sep 2026): en ese pedido el IVA es lo retenido (4,95), no el 21 % (9,46)
{
  const eurE = (n: number) => ({ CurrencyAmount: n, CurrencyCode: 'EUR' })
  const d = leerDinero({
    ShipmentEventList: [
      { AmazonOrderId: 'F', PostedDate: '2026-09-30T10:00:00Z', MarketplaceName: 'Amazon.es', ShipmentItemList: [{ SellerSKU: 'DETOX', QuantityShipped: 1, ItemChargeList: [{ ChargeType: 'Principal', ChargeAmount: eurE(49.55) }, { ChargeType: 'Tax', ChargeAmount: eurE(4.95) }], ItemTaxWithheldList: [{ TaxesWithheld: [{ ChargeType: 'MarketplaceFacilitatorVAT-Principal', ChargeAmount: eurE(-4.95) }] }], ItemFeeList: [{ FeeType: 'FBAPerUnitFulfillmentFee', FeeAmount: eurE(-3.81) }] }] },
      { AmazonOrderId: 'N', PostedDate: '2026-09-30T11:00:00Z', MarketplaceName: 'Amazon.es', ShipmentItemList: [{ SellerSKU: 'DETOX', QuantityShipped: 1, ItemChargeList: [{ ChargeType: 'Principal', ChargeAmount: eurE(54.5) }] }] },
    ],
    RefundEventList: [{ AmazonOrderId: 'F', PostedDate: '2026-09-30T12:00:00Z', MarketplaceName: 'Amazon.es', ShipmentItemAdjustmentList: [{ SellerSKU: 'DETOX', QuantityShipped: 1, ItemChargeAdjustmentList: [{ ChargeType: 'Principal', ChargeAmount: eurE(-49.55) }, { ChargeType: 'Tax', ChargeAmount: eurE(-4.95) }], ItemTaxWithheldList: [{ TaxesWithheld: [{ ChargeType: 'MarketplaceFacilitatorVAT-Principal', ChargeAmount: eurE(4.95) }] }] }] }],
  }, 'A1RKKUPIHCS9HS', { EUR: 1 })
  const tF = d.tarifas.find((t) => t.pedido === 'F')
  ok('lee el IVA retenido por Amazon en España', tF != null && casi(tF.ivaRetenido ?? 0, 4.95) && casi(tF.cobrado, 54.5), JSON.stringify(tF))
  ok('un pedido sin retención no tiene IVA retenido', !d.tarifas.find((t) => t.pedido === 'N')?.ivaRetenido)
  const reemb = d.movimientos.find((m) => m.tipo === 'reembolso')
  ok('el reembolso deshace la retención', reemb != null && casi(reemb.iva_retenido ?? 0, 4.95) && casi(reemb.importe, 54.5), JSON.stringify(reemb))
  const linea = (pedido: string, retenido: number | null) => ({ pedido, sku: 'DETOX', marketplace_id: 'A1RKKUPIHCS9HS', dia: '2026-09-30', asin: null, unidades: 1, ventas: 54.5, promo: 0, tarifa_referral: 0, tarifa_fba: -3.81, otras_tarifas: 0, tarifas_reales: true, iva_retenido: retenido })
  // Sin el reembolso: IVA = 4,95 (retenido) + 9,46 (el 21 % del normal)
  const sinR = resumirDias([linea('F', 4.95), linea('N', null)], [])
  const fila = (f: (typeof sinR)[number]): FilaPanel => ({ dia: f.dia, mkt: f.marketplace_id, sku: f.sku, asin: null, unidades: f.unidades, pedidos: f.pedidos, ventas: f.ventas, promo: f.promo, referral: f.tarifa_referral, fba: f.tarifa_fba, otras: f.otras_tarifas, estimadas: 0, reembolsos: f.reembolsos, reembolsado: f.reembolsado, comisionReembolso: f.comision_reembolso, ajustes: 0, publicidad: 0, ventasPpc: 0, unidadesPpc: 0, baseRetenida: f.base_retenida, ivaRetenido: f.iva_retenido })
  const t1 = totalizar(sinR.map(fila), { pct: 21, porPais: false }, {})
  ok('IVA: lo retenido + el 21 % del resto (como Sellerboard)', casi(t1.iva, 4.95 + 9.46), String(t1.iva))
  ok('el pago no incluye lo que retiene Amazon', casi(t1.pago, 54.5 * 2 - 3.81 * 2 - 4.95), String(t1.pago))
  // Con el reembolso del pedido retenido: solo queda el IVA del normal
  const conR = resumirDias([linea('F', 4.95), linea('N', null)], d.movimientos.filter((m) => m.tipo === 'reembolso'))
  const t2 = totalizar(conR.map(fila), { pct: 21, porPais: false }, {})
  ok('reembolsado el pedido retenido, su IVA desaparece', casi(t2.iva, 9.46), String(t2.iva))
}

// Pedido de 10 unidades enviado en partes: la tanda que trae 2 no deja la línea en el precio de 2 (Portico, nov 2026)
{
  const t = { pedido: 'P', sku: 'PUMP', marketplace_id: 'ATVPDKIKX0DER', dia: '2026-11-10', referral: -1.64, fba: -16, otras: 0, cobrado: 82.12, promo: 0, unidades: 2 }
  const e = aLaLineaEntera(t, 10)
  ok('el dinero de 2 de 10 unidades se lleva a las 10', casi(e.cobrado, 410.6) && casi(e.fba, -80) && casi(e.referral, -8.2) && e.unidades === 10, JSON.stringify(e))
  ok('si la tanda trae todas las unidades no cambia nada', aLaLineaEntera({ ...t, unidades: 10 }, 10).cobrado === 82.12)
  ok('sin unidades en el dinero no se inventa nada', aLaLineaEntera({ ...t, unidades: 0 }, 10).cobrado === 82.12)
}

// Unidades que Amazon no recibió de un envío cerrado (Portico, oct 2026): su coste se pierde, aparte, y no se multiplica en el pronóstico
{
  const base = { mkt: 'ATVPDKIKX0DER', asin: null, pedidos: 0, promo: 0, referral: 0, fba: 0, otras: 0, estimadas: 0, reembolsos: 0, reembolsado: 0, comisionReembolso: 0, ajustes: 0, publicidad: 0, ventasPpc: 0, unidadesPpc: 0 }
  const venta: FilaPanel = { ...base, dia: '2026-10-05', sku: 'PUMP', unidades: 2, pedidos: 2, ventas: 90 }
  const perdida: FilaPanel = { ...base, dia: '2026-10-20', sku: 'PUMP', unidades: 0, ventas: 0, perdidasEntrada: 3 }
  const sin = totalizar([venta], 0, { PUMP: 20 })
  const con = totalizar([venta, perdida], 0, { PUMP: 20 })
  ok('lo no recibido resta su coste, aparte de lo vendido', con.perdidasEntrada === 60 && con.unidadesPerdidasEntrada === 3 && con.cogs === sin.cogs && casi(con.neto, sin.neto - 60), JSON.stringify({ c: con.perdidasEntrada, n: con.neto, s: sin.neto }))
  const doble = totalizar([venta, perdida], 0, { PUMP: 20 }, 2)
  ok('en el pronóstico no se multiplica', casi(doble.neto, sin.neto * 2 - 60), String(doble.neto))
  ok('sin coste puesto no resta (pero cuenta las unidades)', totalizar([perdida], 0, {}).perdidasEntrada === 0 && totalizar([perdida], 0, {}).unidadesPerdidasEntrada === 3)
}

// Ventanilla única (Abril Store, 14 dic 2026): lo enviado de Amazon.es a Portugal lleva el IVA de Portugal (el de Amazon); a Suiza, ninguno
{
  const linea = (pedido: string, pais: string, ventas: number, ivaAmazon: number | null) => ({ pedido, sku: 'CB', marketplace_id: 'A1RKKUPIHCS9HS', dia: '2026-11-10', asin: null, unidades: 1, ventas, promo: 0, tarifa_referral: -2, tarifa_fba: -3, otras_tarifas: 0, tarifas_reales: true, iva_amazon: ivaAmazon, pais_envio: pais })
  const filas = resumirDias([linea('E', 'ES', 121, 21), linea('P', 'PT', 123, 23), linea('Q', 'PT', 123, null), linea('C', 'CH', 50, 0)], [])
  ok('el IVA de lo enviado a la UE va aparte (el de Amazon o el tipo de allí)', casi(filas[0].iva_fuera, 46) && casi(filas[0].ventas_fuera, 296), JSON.stringify(filas[0]))
  const fila: FilaPanel = { dia: '2026-11-10', mkt: 'A1RKKUPIHCS9HS', sku: 'CB', asin: null, unidades: 4, pedidos: 4, ventas: 417, promo: 0, referral: -8, fba: -12, otras: 0, estimadas: 0, reembolsos: 0, reembolsado: 0, comisionReembolso: 0, ajustes: 0, publicidad: 0, ventasPpc: 0, unidadesPpc: 0, ventasFuera: 296, promoFuera: 0, ivaFuera: 46 }
  const solo = totalizar([fila], { pct: 21, porPais: true }, {})
  const oss = totalizar([fila], { pct: 21, porPais: true, oss: true }, {})
  ok('sin ventanilla única, solo el IVA de España', casi(solo.iva, 21) && solo.ivaOss === 0, String(solo.iva))
  ok('con ventanilla única, + el de Portugal (Suiza sin IVA)', casi(oss.iva, 67) && casi(oss.ivaOss, 46), JSON.stringify({ iva: oss.iva, oss: oss.ivaOss }))
  const vieja = totalizar([{ ...fila, ivaFuera: undefined }], { pct: 21, porPais: true, oss: true }, {})
  ok('fila de antes de la 392: lo de fuera al tipo del mercado', casi(vieja.iva, 21 + (296 * 21) / 121), String(vieja.iva))
  ok('el IVA de las tarifas que se recupera se enseña aparte', casi(oss.ivaTarifas, -20 + 20 / 1.21), String(oss.ivaTarifas))
}

// Historial de costes (como Sellerboard): cada venta con el coste de su día; antes del primer cambio, el «desde siempre»
{
  const h = historialPorSku([{ sku: 'CB', desde: '2026-11-10', coste: 2.32 }, { sku: 'CB', desde: null, coste: 1.62 }, { sku: 'CB', desde: '2026-01-19', coste: 1.91 }, { sku: 'SB', desde: '2026-08-27', coste: 7.65 }])
  ok('cada día su coste', costeDelDia(h, 'CB', '2025-12-31') === 1.62 && costeDelDia(h, 'CB', '2026-01-19') === 1.91 && costeDelDia(h, 'CB', '2026-11-09') === 1.91 && costeDelDia(h, 'CB', '2026-11-10') === 2.32)
  ok('sin «desde siempre», antes del primer cambio manda la ficha', costeDelDia(h, 'SB', '2026-08-01') === null && costeDelDia(h, 'SB', '2026-09-01') === 7.65 && costeDelDia(h, 'X', '2026-09-01') === null)
  const base = { mkt: 'A1RKKUPIHCS9HS', asin: null, pedidos: 0, promo: 0, referral: 0, fba: 0, otras: 0, estimadas: 0, reembolsado: 0, comisionReembolso: 0, ajustes: 0, publicidad: 0, ventasPpc: 0, unidadesPpc: 0 }
  const t = totalizar([{ ...base, dia: '2026-09-01', sku: 'CB', unidades: 10, reembolsos: 2, ventas: 200, cogs: 19.1, costeUnidad: 1.91 }], 0, { CB: 2.32 })
  ok('lo devuelto vuelve al coste de su día, no al de la ficha', casi(t.cogs, 19.1) && casi(t.valorDevuelto, 3.82), JSON.stringify({ c: t.cogs, v: t.valorDevuelto }))
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTODO BIEN')
if (fallos) process.exit(1)

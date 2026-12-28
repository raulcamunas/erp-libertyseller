import { adjuntoBueno, emparejar, nombreDelGasto, importeCuadra, importeDelCorreo, necesitaFactura, numeroDe, proveedorDe, type FacturaDeCorreo, type GastoZoho } from './facturas-gastos'

let fallos = 0
const ok = (nombre: string, cond: boolean, extra = '') => {
  if (!cond) fallos++
  console.log(`  ${cond ? 'OK   ' : 'FALLO'} ${nombre}${!cond && extra ? ` → ${extra}` : ''}`)
}

console.log('=== de quién es cada correo ===')
ok('Paddle = Sellerboard', proveedorDe('help@paddle.com', 'Payment confirmed')?.id === 'sellerboard')
ok('Google Workspace', proveedorDe('payments-noreply@google.com', 'Google Workspace: tu factura de libertyseller.com está disponible')?.id === 'google')
ok('Rinkel solo con «factura» en el asunto', proveedorDe('info@rinkel.com', 'Hemos podido cobrar con éxito la factura 26ES000001')?.id === 'rinkel' && proveedorDe('info@rinkel.com', 'Novedades de Rinkel') === null)
ok('Claude', proveedorDe('invoice+statements@mail.anthropic.com', 'Your receipt from Anthropic, PBC #2677-9227-7621')?.id === 'anthropic')
const instantly = proveedorDe('invoice+statements+acct_PRUEBA1@stripe.com', 'Tu recibo de Instantly, n.º 2694-3590')
ok('Stripe en español: Instantly', instantly?.nombre === 'Instantly' && instantly.banco.test('INSTANTLY.AI'), JSON.stringify(instantly))
const hub = proveedorDe('invoice+statements+acct_PRUEBA2@stripe.com', 'Your receipt from Netsoft Holdings, LLC #3402-4855')
ok('Stripe: Netsoft es Hubstaff en el banco', hub?.nombre === 'Hubstaff' && hub.banco.test('Hubstaff com'))
const tres = proveedorDe('invoice+statements+acct_PRUEBA3@stripe.com', 'Tu recibo de 3S Money Club Limited, n.º 2677-2637')
ok('Stripe: «3S» va con la palabra siguiente', Boolean(tres?.banco.test('3S MONEY CLUB')) && !tres?.banco.test('3S Logistics'), String(tres?.banco))
ok('un reembolso de Stripe no es una factura', proveedorDe('invoice+statements+acct_PRUEBA2@stripe.com', 'Your refund from Netsoft Holdings, LLC #3402-4855') === null)
ok('un cliente que manda un PDF no es un proveedor', proveedorDe('cliente@ejemplo.com', 'Descuadre de precios') === null)

console.log('\n=== qué PDF se adjunta ===')
ok('Stripe: la factura, no el recibo', adjuntoBueno('stripe-instantly', [{ nombre: 'Receipt-2694-3590.pdf' }, { nombre: 'Invoice-TQ5QPRRT-0006.pdf' }])?.nombre === 'Invoice-TQ5QPRRT-0006.pdf')
ok('Claude: Invoice-…', adjuntoBueno('anthropic', [{ nombre: 'Receipt-2677.pdf' }, { nombre: 'Invoice-HGVSQL1B-0007.pdf' }])?.nombre === 'Invoice-HGVSQL1B-0007.pdf')
ok('Sellerboard: el de sellerboard', adjuntoBueno('sellerboard', [{ nombre: 'terms.pdf' }, { nombre: 'invoice_2633-39064_sellerboard.pdf' }])?.nombre === 'invoice_2633-39064_sellerboard.pdf')
ok('Google: el número de factura', adjuntoBueno('google', [{ nombre: '5755191884.pdf' }])?.nombre === '5755191884.pdf')
ok('sin PDF: nada', adjuntoBueno('google', []) === null)

console.log('\n=== importes ===')
ok('166.95', numeroDe('166.95') === 166.95)
ok('40,00', numeroDe('40,00') === 40)
ok('1.234,56', numeroDe('1.234,56') === 1234.56)
ok('1,234.56', numeroDe('1,234.56') === 1234.56)
ok('2,500 (miles)', numeroDe('2,500') === 2500)
const paddle = importeDelCorreo('sellerboard subscription Monthly Amount paid $166.95 (inc. tax) Payment method Visa')
ok('Paddle: 166,95 USD', paddle?.importe === 166.95 && paddle.moneda === 'USD', JSON.stringify(paddle))
const claude = importeDelCorreo('Claude Max Qty 1 $100.00 Subtotal $100.00 Total excluding tax $100.00 VAT - United Arab Emirates (5%) $5.00 Total $105.00 Amount paid $105.00')
ok('Claude: lo pagado (105), no el subtotal', claude?.importe === 105 && claude.moneda === 'USD', JSON.stringify(claude))
const inst = importeDelCorreo('Account Subscription Cant.8 40,00 US$ 5,00 US$ por unidad Total 40,00 US$ Importe pagado 40,00 US$')
ok('Stripe en español: 40 USD', inst?.importe === 40 && inst.moneda === 'USD', JSON.stringify(inst))
ok('sin importe (Google): null', importeDelCorreo('Ya puedes consultar tu factura mensual de Google Workspace.') === null)
ok('importe en euros detrás', importeDelCorreo('Total: 12,10 €')?.moneda === 'EUR')

console.log('\n=== qué gastos llevan factura ===')
ok('TI sí', necesitaFactura({ cuenta: 'Gastos de TI y de Internet' }))
ok('sueldos no', !necesitaFactura({ cuenta: 'Salarios y remuneraciones a los empleados' }))
ok('comisiones del banco no', !necesitaFactura({ cuenta: 'Cargos y tasas bancarias' }))

console.log('\n=== cuadra el importe ===')
ok('166,95 USD ↔ 617,72 AED (Wio cobra un poco más)', importeCuadra({ importe: 166.95, moneda: 'USD' }, { total: 617.72, moneda: 'AED' }) === true)
ok('166,95 USD ↔ 116,94 AED no', importeCuadra({ importe: 166.95, moneda: 'USD' }, { total: 116.94, moneda: 'AED' }) === false)
ok('misma moneda exacta', importeCuadra({ importe: 40, moneda: 'USD' }, { total: 40, moneda: 'USD' }) === true)
ok('sin importe: no se sabe', importeCuadra({ importe: null, moneda: null }, { total: 17.33, moneda: 'AED' }) === null)

console.log('\n=== emparejar ===')
const gasto = (id: string, fecha: string, total: number, concepto: string, cuenta = 'Gastos de TI y de Internet', tieneFactura = false): GastoZoho => ({ id, fecha, total, moneda: 'AED', cuenta, concepto, referencia: '', pagadoDesde: 'Wio', tieneFactura, nombreFactura: null })
const factura = (gmailId: string, remitente: string, asunto: string, fecha: string, importe: number | null = null): FacturaDeCorreo => ({
  gmailId,
  fecha,
  remitente,
  asunto,
  adjunto: { nombre: 'x.pdf', parte: '1' },
  proveedor: proveedorDe(remitente, asunto)!,
  importe,
  moneda: importe ? 'USD' : null,
})
const gastos = [
  gasto('g-sb', '2026-12-24', 617.72, 'Paddle net sellerbrd'),
  gasto('g-sup', '2026-12-25', 115.88, 'Supabase'),
  gasto('g-goo', '2026-12-01', 17.33, 'Google Workspace_libert'),
  gasto('g-sb-nov', '2026-11-25', 617.4, 'Paddle net sellerbrd', 'Gastos de TI y de Internet', true),
  gasto('g-fee', '2026-12-24', 12.35, 'International payment fee Paddle', 'Cargos y tasas bancarias'),
]
const r1 = emparejar([factura('m-sb', 'help@paddle.com', 'Payment confirmed', '2026-12-24', 166.95)], gastos)
ok('Sellerboard de diciembre → su gasto', JSON.stringify(r1.get('m-sb')) === JSON.stringify({ tipo: 'adjuntar', gastoId: 'g-sb' }), JSON.stringify(r1.get('m-sb')))
const r2 = emparejar([factura('m-sb-nov', 'help@paddle.com', 'Payment confirmed', '2026-11-25', 166.95)], gastos)
ok('noviembre ya tiene factura: no se pisa ni se pide', r2.get('m-sb-nov')?.tipo === 'ya_tiene' && (r2.get('m-sb-nov') as { gastoId: string }).gastoId === 'g-sb-nov', JSON.stringify(r2.get('m-sb-nov')))
const r3 = emparejar([factura('m-g1', 'payments-noreply@google.com', 'Google Workspace: tu factura', '2026-12-02'), factura('m-g2', 'payments-noreply@google.com', 'Tus documentos de Google Workspace', '2026-12-02')], gastos)
ok('dos facturas de Google para un gasto: a revisar las dos', r3.get('m-g1')?.tipo === 'revisar' && r3.get('m-g2')?.tipo === 'revisar')
const r4 = emparejar([factura('m-g1', 'payments-noreply@google.com', 'Google Workspace: tu factura', '2026-12-02')], gastos)
ok('una factura de Google, un gasto a 1 día: se adjunta', JSON.stringify(r4.get('m-g1')) === JSON.stringify({ tipo: 'adjuntar', gastoId: 'g-goo' }))
const r5 = emparejar([factura('m-sb-lejos', 'help@paddle.com', 'Payment confirmed', '2026-12-10', 166.95)], gastos)
ok('a más de 5 días no casa', r5.get('m-sb-lejos')?.tipo === 'sin_gasto')
const r6 = emparejar([factura('m-sb-mal', 'help@paddle.com', 'Payment confirmed', '2026-12-24', 30)], gastos)
ok('importe que no cuadra no casa', r6.get('m-sb-mal')?.tipo === 'sin_gasto')
const dosGastos = [...gastos, gasto('g-sb2', '2026-12-26', 617.72, 'Paddle net sellerbrd')]
const r7 = emparejar([factura('m-sb', 'help@paddle.com', 'Payment confirmed', '2026-12-24', 166.95)], dosGastos)
ok('dos cargos de Paddle: el del mismo día', JSON.stringify(r7.get('m-sb')) === JSON.stringify({ tipo: 'adjuntar', gastoId: 'g-sb' }))
const empate = [gasto('a', '2026-12-23', 617.72, 'Paddle net sellerbrd'), gasto('b', '2026-12-25', 617.72, 'Paddle net sellerbrd')]
ok('dos cargos a la misma distancia: a revisar', emparejar([factura('m', 'help@paddle.com', 'Payment confirmed', '2026-12-24', 166.95)], empate).get('m')?.tipo === 'revisar')
ok('la comisión del banco nunca recibe la factura', [...r1.values()].every((v) => v.tipo !== 'adjuntar' || v.gastoId !== 'g-fee'))

console.log('\n=== nombres para la pantalla ===')
ok('Paddle → Sellerboard', nombreDelGasto('Paddle net sellerbrd') === 'Sellerboard')
ok('Google Workspace_libert', nombreDelGasto('Google Workspace_libert') === 'Google Workspace')
ok('Claude sin «(Anthropic)»', nombreDelGasto('Anthropic claude sub') === 'Claude')
ok('Hubstaff com', nombreDelGasto('Hubstaff com') === 'Hubstaff')
ok('Keepa price tracker', nombreDelGasto('Keepa price tracker') === 'Keepa')
ok('desconocido: limpio', nombreDelGasto('Figma com') === 'Figma', nombreDelGasto('Figma com'))
ok('con paréntesis, tal cual', nombreDelGasto('Parking (viaje de trabajo)') === 'Parking (viaje de trabajo)')
ok('vacío', nombreDelGasto('') === '—')
const r8 = emparejar([factura('m-g1', 'payments-noreply@google.com', 'Google Workspace: tu factura', '2026-12-02'), factura('m-g2', 'payments-noreply@google.com', 'Tus documentos de Google Workspace', '2026-12-02')], gastos)
ok('a revisar, pero con su gasto propuesto', (r8.get('m-g1') as { gastoId?: string }).gastoId === 'g-goo')

console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLOS`)
process.exit(fallos === 0 ? 0 : 1)

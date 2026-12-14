import { clasificar, esDelEquipo, fechaDeAviso, importeYMoneda, leerAviso, numeroPayset, type ContextoDeAviso, type FacturaCandidata } from './aviso'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/** Así viene el HTML de Payset (tabla de «Transfer details», cada dato en su celda) */
const html = (titular: string, filas: Array<[string, string]>) => `<!DOCTYPE html><html><head><title>Payset</title><style>.x{color:red}</style></head><body>
<table><tr><td><img alt="payset" src="x.png"></td><td><a href="https://app.payset.io">Log in</a></td></tr></table>
<h1 style="font-size:32px">${titular}</h1>
<p>Just wanted to let you know that your money has been successfully sent from your <b>LIBERTY SELLER MARKETING MANAGEMENT - FZCO</b> account.</p>
<h2>Transfer details</h2>
<table>${filas.map(([e, v]) => `<tr><td class="l">${e}</td><td class="dots"></td><td class="v"><span>${v}</span></td></tr>`).join('\n')}</table>
<a href="https://app.payset.io/tx">View details</a>
<p>If you have any questions or concerns, please contact our support team at operations@payset.io. We&#39;re always here to help.</p>
<p>Pay Set Limited is an authorized electronic money institution with FCA reference number 900920, incorporated under the laws of England and Wales.</p>
</body></html>`

const salidaWio = {
  asunto: 'New transaction from your account',
  texto: '',
  html: html('43462.00 AED is en route to LIBERTY SELLER MARKETING MANAGEMENT.', [
    ['Amount', '43462.00 AED'],
    ['From', 'AED account ending in ...0052'],
    ['To', 'LIBERTY SELLER MARKETING MANAGEMENT'],
    ['Date/Time', 'Dec 1, 2026 at 11:25 AM (GMT)'],
    ['Description/reference', 'November'],
    ['Transaction ID', 'TX-1795464626345497'],
  ]),
  fecha: new Date('2026-12-01T11:26:00Z'),
}

const salidaYasury = {
  asunto: 'New transaction from your account',
  texto: '',
  html: html('75.00 USD is en route to Yasury Tamayo', [
    ['Amount', '75.00 USD'],
    ['From', 'USD account ending in ...7969'],
    ['To', 'Yasury Tamayo'],
    ['Date/Time', 'Dec 1, 2026 at 10:19 AM (GMT)'],
    ['Description/reference', 'Liquidacion'],
    ['Transaction ID', 'TX-1795428090400032'],
  ]),
  fecha: new Date('2026-12-01T10:20:00Z'),
}

const entradaGfy = {
  asunto: 'New transaction to your account',
  texto: '',
  html: html('You received 523.85 EUR from GFY LOGISTIC, S.L.', [
    ['Amount', '523.85 EUR'],
    ['From', 'GFY LOGISTIC, S.L.'],
    ['To', 'EUR account ending in ...7942'],
    ['Date/Time', 'Dec 4, 2026 at 12:51 PM (GMT)'],
    ['Description/reference', 'Tapas Party . Noviembre 2026'],
    ['Transaction ID', 'TX-1795800000000001'],
  ]),
  fecha: new Date('2026-12-04T12:52:00Z'),
}

console.log('\n=== números, monedas y fechas ===')
ok('«43462.00» y «43,462.00»', numeroPayset('43462.00') === 43462 && numeroPayset('43,462.00') === 43462)
ok('«1.234,56» y «75,00» (coma decimal)', numeroPayset('1.234,56') === 1234.56 && numeroPayset('75,00') === 75)
ok('«AED 43,462.00» y «€523.85»', importeYMoneda('AED 43,462.00')?.importe === 43462 && importeYMoneda('€523.85')?.moneda === 'EUR')
ok('«Dec 1, 2026 at 11:25 AM (GMT)»', fechaDeAviso('Dec 1, 2026 at 11:25 AM (GMT)') === '2026-12-01T11:25:00.000Z', String(fechaDeAviso('Dec 1, 2026 at 11:25 AM (GMT)')))
ok('«Dec 4, 2026 at 12:51 PM (GMT)» (las 12 PM son mediodía)', fechaDeAviso('Dec 4, 2026 at 12:51 PM (GMT)') === '2026-12-04T12:51:00.000Z')
ok('«Nov 20, 2026 at 12:10 AM»: medianoche', fechaDeAviso('Nov 20, 2026 at 12:10 AM') === '2026-11-20T00:10:00.000Z')
ok('con GMT+4', fechaDeAviso('Dec 1, 2026 at 3:25 PM (GMT+4)') === '2026-12-01T11:25:00.000Z', String(fechaDeAviso('Dec 1, 2026 at 3:25 PM (GMT+4)')))

console.log('\n=== leer los avisos ===')
{
  const r = leerAviso(salidaWio)
  ok('el envío a Wio se entiende', r.ok, JSON.stringify(r))
  if (r.ok) {
    const a = r.aviso
    ok('sale, 43.462 AED', a.sentido === 'sale' && a.importe === 43462 && a.moneda === 'AED')
    ok('desde la cuenta …0052', a.cuenta === '…0052', String(a.cuenta))
    ok('hacia Liberty Seller (sin el punto final)', a.contraparte === 'LIBERTY SELLER MARKETING MANAGEMENT', a.contraparte)
    ok('concepto y TX', a.concepto === 'November' && a.tx === 'TX-1795464626345497')
    ok('la fecha de la operación, no la del correo', a.fecha === '2026-12-01T11:25:00.000Z', a.fecha)
  }
}
{
  const r = leerAviso(salidaYasury)
  ok('la liquidación de Yasury', r.ok && r.aviso.sentido === 'sale' && r.aviso.importe === 75 && r.aviso.moneda === 'USD' && r.aviso.contraparte === 'Yasury Tamayo' && r.aviso.concepto === 'Liquidacion' && r.aviso.cuenta === '…7969', JSON.stringify(r))
}
{
  const r = leerAviso(entradaGfy)
  ok('el cobro de GFY', r.ok && r.aviso.sentido === 'entra' && r.aviso.importe === 523.85 && r.aviso.moneda === 'EUR', JSON.stringify(r))
  if (r.ok) {
    ok('quién paga: GFY LOGISTIC, S.L. (con su punto)', r.aviso.contraparte === 'GFY LOGISTIC, S.L.', r.aviso.contraparte)
    ok('a la cuenta …7942', r.aviso.cuenta === '…7942')
    ok('concepto', r.aviso.concepto === 'Tapas Party . Noviembre 2026')
  }
}
{
  // Si solo viene el titular (sin «Transfer details»), se saca de ahí
  const r = leerAviso({ asunto: 'New transaction to your account', texto: 'You received 1,200.00 EUR from COBOFAMILY S.L. to the LIBERTY SELLER MARKETING MANAGEMENT - FZCO EUR account\nTransaction ID: TX-1795000000000009\nDec 10, 2026 at 9:05 AM (GMT)', html: null, fecha: new Date('2026-12-10T09:06:00Z') })
  ok('solo texto: importe, quién y TX del titular', r.ok && r.aviso.importe === 1200 && r.aviso.contraparte === 'COBOFAMILY S.L.' && r.aviso.tx === 'TX-1795000000000009', JSON.stringify(r))
  ok('solo texto: «Transaction ID: …» en la misma línea', r.ok && r.aviso.fecha === '2026-12-10T09:05:00.000Z')
}
{
  // «Amount: …» en la misma línea (la versión en texto plano)
  const r = leerAviso({ asunto: 'New transaction from your account', texto: '75.00 USD is en route to Yasury Tamayo\nAmount: 75.00 USD\nTo: Yasury Tamayo\nDescription/reference: Liquidacion\nTransaction ID: TX-1795428090400032', html: null, fecha: new Date('2026-12-01T10:20:00Z') })
  ok('texto plano con «Etiqueta: valor»', r.ok && r.aviso.concepto === 'Liquidacion' && r.aviso.contraparte === 'Yasury Tamayo', JSON.stringify(r))
}
{
  const sinTx = leerAviso({ ...entradaGfy, html: entradaGfy.html.replace('TX-1795800000000001', '—') })
  ok('sin número de operación no se apunta', !sinTx.ok && /TX/.test((sinTx as { motivo: string }).motivo))
  const otro = leerAviso({ asunto: 'Holiday Closures and Season’s Greetings', texto: 'Payset will be closed on 25 December.', html: null, fecha: new Date() })
  ok('un correo de Payset que no es de una operación no se apunta', !otro.ok)
  const vacioConcepto = leerAviso({ ...salidaYasury, html: salidaYasury.html.replace('<span>Liquidacion</span>', '<span></span>') })
  ok('un concepto vacío no se come la etiqueta siguiente', vacioConcepto.ok && vacioConcepto.aviso.concepto === '' && vacioConcepto.aviso.tx === 'TX-1795428090400032', JSON.stringify(vacioConcepto))
}

console.log('\n=== qué es ===')
const factura = (extra: Partial<FacturaCandidata>): FacturaCandidata => ({
  id: 'inv:1',
  numero: 'Tapas Party | Noviembre 2026',
  clienteId: 'c-tapas',
  cliente: 'Tapas Party',
  moneda: 'EUR',
  saldo: 523.85,
  fecha: '2026-11-30',
  zohoInvoiceId: '1',
  treasuryClientId: 'c-tapas',
  treasuryExtraId: null,
  periodo: '2026-11-01',
  ...extra,
})
const ctx = (extra: Partial<ContextoDeAviso> = {}): ContextoDeAviso => ({ facturas: [factura({})], aprendido: [], empleados: ['Daniela', 'Jose', 'Maoli', 'Yasury'], ...extra })
const aviso = (r: ReturnType<typeof leerAviso>) => {
  if (!r.ok) throw new Error(r.motivo)
  return r.aviso
}

{
  const c = clasificar(aviso(leerAviso(entradaGfy)), ctx())
  ok('el cobro de GFY casa con la factura de Tapas Party por el concepto', c.tipo === 'cobro' && c.estado === 'aplicado' && c.factura?.zohoInvoiceId === '1', JSON.stringify(c))
}
{
  const c = clasificar(aviso(leerAviso(entradaGfy)), ctx({ facturas: [factura({ saldo: 600 })] }))
  ok('si el importe no cuadra, a revisar con el porqué', c.tipo === 'cobro' && c.estado === 'revisar' && /Tapas Party/.test(c.porque), JSON.stringify(c))
}
{
  const sinPista = aviso(leerAviso({ ...entradaGfy, html: entradaGfy.html.replace('Tapas Party . Noviembre 2026', 'Factura') }))
  const c = clasificar(sinPista, ctx())
  ok('sin pista de quién es (GFY no se parece a Tapas Party), a revisar', c.estado === 'revisar', JSON.stringify(c))
  const aprendido = clasificar(sinPista, ctx({ aprendido: [{ clave: 'gfy logistic', clienteId: 'c-tapas' }] }))
  ok('…pero si ya se sabe que GFY paga lo de Tapas Party, se casa', aprendido.estado === 'aplicado' && aprendido.factura?.id === 'inv:1', JSON.stringify(aprendido))
}
{
  const dos = ctx({ facturas: [factura({ id: 'inv:2', zohoInvoiceId: '2', fecha: '2026-12-01', periodo: '2026-12-01' }), factura({})] })
  const c = clasificar(aviso(leerAviso(entradaGfy)), dos)
  ok('con dos meses abiertos del mismo importe, el más antiguo', c.factura?.id === 'inv:1', JSON.stringify(c.factura))
}
{
  const c = clasificar(aviso(leerAviso(entradaGfy)), ctx({ facturas: [factura({ moneda: 'USD' })] }))
  ok('una factura en otra moneda no vale', c.estado === 'revisar')
}
{
  const c = clasificar(aviso(leerAviso(salidaWio)), ctx())
  ok('el envío a Liberty Seller es a Wio', c.tipo === 'envio_propio' && c.estado === 'aplicado' && /Wio/.test(c.porque))
  const y = clasificar(aviso(leerAviso(salidaYasury)), ctx())
  ok('la «Liquidacion» de Yasury es un sueldo', y.tipo === 'sueldo' && y.porque === 'Liquidación de Yasury Tamayo', JSON.stringify(y))
  const otra = clasificar({ ...aviso(leerAviso(salidaYasury)), concepto: 'Diciembre', contraparte: 'Maoli Pérez' }, ctx())
  ok('a alguien del equipo sin «Liquidacion» también es sueldo', otra.tipo === 'sueldo' && otra.porque === 'Sueldo de Maoli Pérez')
  const pago = clasificar({ ...aviso(leerAviso(salidaYasury)), concepto: 'Invoice 33', contraparte: 'Helium 10' }, ctx())
  ok('lo demás que sale es un pago apuntado', pago.tipo === 'pago' && pago.estado === 'aplicado')
  const fee = clasificar({ ...aviso(leerAviso(salidaYasury)), concepto: 'Foreign exchange transaction fee', contraparte: 'Pay Set Limited' }, ctx())
  ok('lo que se queda Payset es comisión', fee.tipo === 'comision')
}
ok('el equipo por el nombre de pila', esDelEquipo('Yasury Tamayo', ['Yasury']) === 'Yasury' && esDelEquipo('Josefa Ruiz', ['Jose']) === null && esDelEquipo('GFY LOGISTIC', ['Daniela']) === null)

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien')
if (fallos) process.exit(1)

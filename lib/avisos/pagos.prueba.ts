import { avisoDePago, importeLegible, type FilaDeMovimientoEnVivo } from './pagos'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const fila = (extra: Partial<FilaDeMovimientoEnVivo> = {}): FilaDeMovimientoEnVivo => ({
  id: 'm1',
  sentido: 'entra',
  importe: '523.85',
  moneda: 'EUR',
  contraparte: 'GFY LOGISTIC, S.L.',
  firma: 'valida',
  tipo: 'cobro',
  estado: 'aplicado',
  factura_numero: 'Tapas Party | Noviembre 2026',
  cliente_nombre: 'Tapas Party',
  ...extra,
})

console.log('\n=== el aviso de un cobro ===')
{
  const a = avisoDePago(fila())!
  ok('«Cheeeequeee, pago recibido de: …»', a.titulo === 'Cheeeequeee, pago recibido de: GFY LOGISTIC, S.L.', a?.titulo)
  ok('con la cantidad en euros', a.detalle === importeLegible(523.85, 'EUR') && /523,85/.test(a.detalle ?? ''), a.detalle)
  ok('y la factura que queda cobrada', a.texto === 'Tapas Party | Noviembre 2026: cobrada.')
  ok('es de tipo cobro y su id es estable', a.tipo === 'cobro' && a.id === 'pago-m1')
}
{
  const a = avisoDePago(fila({ estado: 'revisar', factura_numero: null }))!
  ok('sin factura también avisa, y dice dónde decir cuál', !!a && /Bancos/.test(a.texto ?? ''))
}
ok('lo que sale no es noticia', avisoDePago(fila({ sentido: 'sale' })) === null)
ok('un envío entre vuestras cuentas no', avisoDePago(fila({ tipo: 'envio_propio' })) === null)
ok('sin la firma de Payset comprobada no', avisoDePago(fila({ firma: 'no_valida' })) === null)
ok('un repetido (ignorado) no', avisoDePago(fila({ estado: 'ignorado' })) === null)
ok('sin nombre del pagador, el del cliente', avisoDePago(fila({ contraparte: ' ' }))!.titulo.endsWith('Tapas Party'))
ok('dólares y dírhams', /US\$|USD/.test(importeLegible(75, 'USD')) && /AED/.test(importeLegible(43462, 'AED')))

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien')
if (fallos) process.exit(1)

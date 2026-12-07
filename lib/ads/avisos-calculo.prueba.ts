import { avisosDe, detalleDeSuspendido, suspendidosDe } from './avisos-calculo'

let fallos = 0
const ok = (n: string, bien: boolean, d = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const c = (id: string, servicio: string | null, gasto7 = 0, ventas7 = 0, estado = 'ENABLED') => ({ campaignId: id, nombre: `camp ${id}`, estado, servicio, presupuesto: 10, gasto7, ventas7 })
const r = avisosDe(
  [c('1', 'CAMPAIGN_OUT_OF_BUDGET', 50, 200), c('2', 'ADVERTISER_PAYMENT_FAILURE'), c('3', 'ADVERTISER_PAYMENT_FAILURE'), c('4', 'CAMPAIGN_STATUS_ENABLED', 20, 0), c('5', 'CAMPAIGN_INCOMPLETE'), c('6', 'CAMPAIGN_OUT_OF_BUDGET', 99, 0, 'PAUSED')],
  [{ asin: 'B0AAAAAAAA', nombre: 'A', campanasActivas: 2, stock: 0 }, { asin: 'B0BBBBBBBB', nombre: 'B', campanasActivas: 2, stock: null }, { asin: 'B0CCCCCCCC', nombre: 'C', campanasActivas: 0, stock: 0 }],
  { gastoSinVentas: 15 }
)
ok('un solo aviso de cuenta aunque lo digan dos campañas', r.filter((a) => a.tipo === 'cuenta').length === 1, JSON.stringify(r))
ok('sin presupuesto hoy', r.some((a) => a.tipo === 'sin-presupuesto' && a.campaignId === '1'))
ok('gasta sin vender (20 € y 0 ventas)', r.some((a) => a.tipo === 'gasto-sin-ventas' && a.campaignId === '4'))
ok('incompleta', r.some((a) => a.tipo === 'incompleta' && a.campaignId === '5'))
ok('pausadas no avisan', !r.some((a) => a.campaignId === '6'))
ok('sin stock con campañas activas → aviso; stock desconocido o sin campañas → no', r.filter((a) => a.tipo === 'sin-stock').length === 1 && r.some((a) => a.asin === 'B0AAAAAAAA'))
ok('lo grave primero', r[0].gravedad === 'grave')

console.log('Anuncio suspendido por Amazon')
const camps = [
  { campaignId: '10', nombre: 'B0FK5X28D6 | T7-0CG9-DSP7 | Dios Hitler y Gandhi | AUTO', estado: 'ENABLED' },
  { campaignId: '11', nombre: 'B0FK5X28D6 | T7-0CG9-DSP7 | Dios Hitler y Gandhi | MANUAL EXACTA', estado: 'ENABLED' },
  { campaignId: '12', nombre: 'B0FK5X28D6 | T7-0CG9-DSP7 | Dios Hitler y Gandhi | MANUAL AMPLIA', estado: 'PAUSED' },
  { campaignId: '20', nombre: 'B0ZZZZZZZZ | SKU | Otro | AUTO', estado: 'ENABLED' },
  { campaignId: '21', nombre: 'B0ZZZZZZZZ | SKU | Otro | MANUAL EXACTA', estado: 'ENABLED' },
  { campaignId: '30', nombre: 'Campaña sin nomenclatura', estado: 'ENABLED' },
]
const anuncios = [
  { campaignId: '10', asin: 'b0fk5x28d6', servicio: 'AD_POLICING_SUSPENDED' },
  { campaignId: '11', asin: 'B0FK5X28D6', servicio: 'AD_POLICING_SUSPENDED' },
  { campaignId: '12', asin: 'B0FK5X28D6', servicio: 'AD_POLICING_SUSPENDED' },
  { campaignId: '20', asin: 'B0ZZZZZZZZ', servicio: 'AD_STATUS_LIVE' },
  { campaignId: '21', asin: 'B0ZZZZZZZZ', servicio: 'AD_POLICING_SUSPENDED' },
  { campaignId: '30', asin: 'B0YYYYYYYY', servicio: 'AD_POLICING_PENDING_REVIEW' },
  { campaignId: '99', asin: 'B0XXXXXXXX', servicio: 'AD_POLICING_SUSPENDED' },
]
const sus = suspendidosDe(anuncios, camps, new Map([['B0ZZZZZZZZ', 'Juego Z']]))
ok('dos productos suspendidos (en revisión no cuenta; una campaña que no está, tampoco)', sus.length === 2 && sus[0].asin === 'B0FK5X28D6' && sus[1].asin === 'B0ZZZZZZZZ', JSON.stringify(sus))
ok('la campaña pausada no cuenta', sus[0].campanasConAnuncio === 2 && sus[0].campanasSuspendidas.length === 2)
ok('sin nombre en Marketing Test, el del nombre de la campaña', sus[0].nombre === 'Dios Hitler y Gandhi')
ok('con nombre en Marketing Test, ese', sus[1].nombre === 'Juego Z')
ok('todas: «en ninguna de sus 2»', detalleDeSuspendido(sus[0]).includes('no sale en ninguna de sus 2 campañas activas') && detalleDeSuspendido(sus[0]).startsWith('Dios Hitler y Gandhi (B0FK5X28D6):'), detalleDeSuspendido(sus[0]))
ok('parte: «en 1 de sus 2»', detalleDeSuspendido(sus[1]).includes('no sale en 1 de sus 2 campañas activas'), detalleDeSuspendido(sus[1]))
ok('una sola campaña', detalleDeSuspendido({ asin: 'B0Q', nombre: 'B0Q', campanasSuspendidas: ['1'], campanasConAnuncio: 1 }) === 'B0Q: Amazon ha suspendido su anuncio por sus políticas y no sale en su campaña activa. El motivo está en la consola de Amazon Ads, en la campaña → Anuncios.')
const conAnuncios = avisosDe(
  camps.map((x) => ({ ...x, servicio: 'CAMPAIGN_STATUS_ENABLED', presupuesto: 5, gasto7: 0, ventas7: 0 })),
  [],
  { gastoSinVentas: 15, anuncios }
)
const avisoSus = conAnuncios.filter((a) => a.tipo === 'anuncio-suspendido')
ok('dos avisos graves, con la campaña para «Ver» y el ASIN', avisoSus.length === 2 && avisoSus.every((a) => a.gravedad === 'grave') && avisoSus[0].campaignId === '10' && avisoSus[0].asin === 'B0FK5X28D6', JSON.stringify(avisoSus))
ok('sin anuncios leídos, no hay aviso de suspendido', !avisosDe(camps.map((x) => ({ ...x, servicio: null, presupuesto: 5, gasto7: 0, ventas7: 0 })), [], { gastoSinVentas: 15, anuncios: null }).some((a) => a.tipo === 'anuncio-suspendido'))
ok('los avisos de antes siguen igual sin anuncios', avisosDe([c('5', 'CAMPAIGN_INCOMPLETE')], [], { gastoSinVentas: 15 }).length === 1)
console.log(fallos === 0 ? '\nTODO OK' : `\n${fallos} FALLOS`)
process.exit(fallos === 0 ? 0 : 1)

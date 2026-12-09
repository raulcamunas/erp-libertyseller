/**
 * PRUEBAS DEL PRECIO AUTOMÁTICO DE AMAZON (lo que no habla con Amazon): nombres de las reglas, los pasos de un «quitando», la vigencia de una
 * lectura y lo que se manda a Amazon para quitar y poner una regla.
 *   npx tsx lib/buybox/regla-amazon.prueba.ts
 */
import { nombreRegla, pasoPendiente, QUITAR_REGLA, reglaVigente, tipoRegla } from './regla-amazon-puro'
import { patchPonerReglaAutomatica, patchQuitarReglaAutomatica, reglaDeOferta } from '@/lib/amazon/sp-api'

let comprobaciones = 0
let fallos = 0
const ok = (n: string, bien: boolean, d?: unknown) => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien ? '' : ` -> ${JSON.stringify(d)}`}`)
}
const igual = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), a)

console.log('Las reglas por su nombre')
igual('la de la Buy Box (la de Shoplamp)', nombreRegla('328182282407-COMPETITIVE_BUYBOX'), 'Precio competitivo con la Buy Box')
igual('el tipo sale del final', tipoRegla('328182282407-COMPETITIVE_BUYBOX'), 'COMPETITIVE_BUYBOX')
igual('la más baja', nombreRegla('1-LOWEST_PRICE'), 'Precio más bajo')
igual('una propia sin tipo', nombreRegla('328182282407'), 'Una regla propia de Automatizar precios')
igual('ninguna', nombreRegla(null), 'Ninguna')
igual('una desconocida dice cuál es', nombreRegla('1-ALGO_NUEVO'), 'Regla de Amazon (algo nuevo)')

console.log('La regla de una oferta, tal como la devuelve Amazon')
igual('con regla', reglaDeOferta([{ merchandising_rule: { rule_id: '328182282407-COMPETITIVE_BUYBOX' } }]), '328182282407-COMPETITIVE_BUYBOX')
igual('sin plan', reglaDeOferta(undefined), null)
igual('plan vacío', reglaDeOferta([]), null)
igual('basura', reglaDeOferta([{ merchandising_rule: { rule_id: 7 } }]), null)

console.log('Un «quitando de Amazon» pendiente')
const t0 = Date.parse('2026-12-09T10:00:00Z')
const min = 60_000
igual('Amazon ya no la tiene: confirmado', pasoPendiente({ desde: t0, intentos: 1 }, null, t0 + 2 * min).tipo, 'confirmado')
igual('la sigue teniendo a los 3 min: esperar', pasoPendiente({ desde: t0, intentos: 1 }, 'X-COMPETITIVE_BUYBOX', t0 + 3 * min).tipo, 'esperar')
igual('a los 10 min: reenviar una vez', pasoPendiente({ desde: t0, intentos: 1 }, 'X-COMPETITIVE_BUYBOX', t0 + QUITAR_REGLA.reenviarTrasMs).tipo, 'reenviar')
igual('reenviado y la sigue teniendo a los 20 min: esperar', pasoPendiente({ desde: t0, intentos: 2 }, 'X-COMPETITIVE_BUYBOX', t0 + 20 * min).tipo, 'esperar')
igual('a los 45 min: rendirse', pasoPendiente({ desde: t0, intentos: 2 }, 'X-COMPETITIVE_BUYBOX', t0 + QUITAR_REGLA.rendirseTrasMs).tipo, 'rendirse')
igual('sin poder leerla (Amazon no la devuelve): esperar', pasoPendiente({ desde: t0, intentos: 1 }, undefined, t0 + 12 * min).tipo, 'esperar')
igual('sin poder leerla a los 45 min: rendirse', pasoPendiente({ desde: t0, intentos: 1 }, undefined, t0 + 46 * min).tipo, 'rendirse')

console.log('Una lectura vale 2 días')
const ahora = Date.parse('2026-12-09T10:00:00Z')
igual('leída ayer con regla', reglaVigente('X-COMPETITIVE_BUYBOX', '2026-12-08T10:00:00Z', ahora), 'X-COMPETITIVE_BUYBOX')
igual('leída ayer sin regla', reglaVigente(null, '2026-12-08T10:00:00Z', ahora), null)
igual('de hace 3 días: no se sabe', reglaVigente('X-COMPETITIVE_BUYBOX', '2026-12-06T10:00:00Z', ahora), undefined)
igual('nunca leída: no se sabe', reglaVigente(null, null, ahora), undefined)
igual('sin la migración: no se sabe', reglaVigente(undefined, undefined, ahora), undefined)

console.log('Lo que se manda a Amazon')
const quitar = patchQuitarReglaAutomatica('A1RKKUPIHCS9HS', { currency: 'EUR', precio: 24.9 })
igual('quitar: un merge sobre purchasable_offer', [quitar.length, quitar[0].op, quitar[0].path], [1, 'merge', '/attributes/purchasable_offer'])
const vq = (quitar[0].value as Array<Record<string, unknown>>)[0]
igual('quitar: la regla a null, para todos (no B2B)', [vq.automated_pricing_merchandising_rule_plan, vq.audience, vq.marketplace_id, vq.currency], [null, 'ALL', 'A1RKKUPIHCS9HS', 'EUR'])
igual('quitar: deja el precio donde está', vq.our_price, [{ schedule: [{ value_with_tax: 24.9 }] }])
ok('quitar sin precio: no manda precio', !('our_price' in (patchQuitarReglaAutomatica('A1RKKUPIHCS9HS', { currency: 'EUR', precio: null })[0].value as Array<Record<string, unknown>>)[0]))
const poner = patchPonerReglaAutomatica('A1RKKUPIHCS9HS', { currency: 'EUR', regla: '328182282407-COMPETITIVE_BUYBOX', minimo: 19.9, maximo: 39.9 })
const vp = (poner[0].value as Array<Record<string, unknown>>)[0]
igual('poner: la regla que tenía', vp.automated_pricing_merchandising_rule_plan, [{ merchandising_rule: { rule_id: '328182282407-COMPETITIVE_BUYBOX' } }])
ok('poner: con mínimo y máximo (Amazon los exige)', JSON.stringify(vp.minimum_seller_allowed_price).includes('19.9') && JSON.stringify(vp.maximum_seller_allowed_price).includes('39.9'), vp)

console.log(`\n${comprobaciones - fallos}/${comprobaciones} bien`)
if (fallos > 0) process.exit(1)

/**
 * Pruebas de lo que ayuda a decidir (lib/buybox/decisiones.ts).
 *   npx tsx lib/buybox/decisiones.prueba.ts
 */
import {
  acciones, aEuros, conPerdidas, cuotaDia, curvaMargen, distanciaPct, enReparto, esFiltro, esGanable, esSinRemedio, huecoSubida, margenDe,
  noElegible, noEsElPrecio, pasaFiltro, porQueNoEsPrecio, porPais, porRival, tramoDe, tramosDistancia, TODOS_LOS_FILTROS, type FiltroBB,
} from './decisiones'
import { margenA } from './motor'
import type { FilaBB } from './tipos-ui'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d: unknown = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || d === '' ? '' : ` -> ${JSON.stringify(d)}`}`)
}
const cerca = (a: number | null | undefined, b: number, tol = 0.011) => a != null && Math.abs(a - b) <= tol

/** Una fila de 20 € FBA en España, coste 8, comisión 15 %, tarifa FBA 3 */
const F = (o: Partial<FilaBB> = {}): FilaBB => ({
  connectionId: 'c1', mkt: 'A1RKKUPIHCS9HS', sku: 'S1', asin: 'B000000001', titulo: 'Producto', marca: 'M', canal: 'FBA', stock: 10, moneda: 'EUR',
  precio: 20, buybox: 'nuestra', precioBuybox: 20, envioBuybox: 0, canalBuybox: 'FBA', vendedorBuybox: 'NOS', compartida: false,
  competidores: 2, competidoresPrime: 1, precioMinRival: 24, amazonVende: null, foep: null, precioGanar: 20, suelo: 15, techo: 30,
  sueloAuto: true, techoAuto: true, margenActual: 3, margenActualPct: 18, margenGanar: 3, margenGanarPct: 18, decision: null, objetivo: null,
  motivo: null, leidoAt: '2026-12-08T10:00:00Z', cambiadoAt: null, buyboxDesde: null, dinamico: false, estrategia: 'ganar', margenMinPct: null,
  margenMinEur: null, gananciaMinima: { tipo: 'pct', valor: 10, de: 'cuenta' }, coste: 8, costeOrigen: 'sellerboard', dudoso: null, dinamicoPor: null,
  feeRefPct: 0.15, feeFba: 3, feeFbaSiFba: 3, calc: { ivaPct: 21, comisionesConIva: false, envioFbm: null, envioCobrado: 0, tasaDigital: 0.03, otras: 0, costeLocal: 8 },
  prioridad: 1, precioOrigen: null, bajadasHoy: 0, precioEnviado: null, diaLecturas: 0, diaGanadas: 0, margenFba: null, margenFbm: null,
  mejorCanal: null, fbmPuedeGanar: false, canalTexto: null, error: null,
  ...o,
})

console.log('\n=== margen: las mismas cuentas que el motor ===')
{
  const f = F()
  const m = margenDe(f, 20)
  const motor = margenA(20, 8, { refPct: 0.15, fba: 3, fbaSiFba: 3, otras: 0 }, { ivaPct: 21, comisionesConIva: false, envioFbm: null, tasaDigital: 0.03 }, 'FBA', 'actual', 0)
  ok('margenDe = margenA del motor', m != null && motor != null && m.importe === motor.importe && m.pct === motor.pct, { m, motor })
  ok('sin coste: null', margenDe(F({ calc: { ...f.calc, costeLocal: null } }), 20) === null)
  ok('sin comisión: null', margenDe(F({ feeRefPct: null }), 20) === null)
}

console.log('\n=== hueco de subida ===')
{
  const h = huecoSubida(F())!
  ok('con la Buy Box y el rival a 24: hasta 23,99', h != null && h.hasta === 23.99 && h.limite === 'rival' && cerca(h.subida, 3.99), h)
  ok('gana margen al subir', h.ganancia != null && h.ganancia > 0 && h.margenNuevo! > h.margenAhora!, h)
  ok('subida en %', cerca(h.subidaPct, 20, 0.05), h.subidaPct)
  ok('sin la Buy Box: no hay hueco', huecoSubida(F({ buybox: 'de_otro' })) === null)
  ok('compartida: no hay hueco (Amazon la turna)', huecoSubida(F({ compartida: true })) === null)
  ok('sin rivales ni FOEP: no se puede medir', huecoSubida(F({ precioMinRival: null })) === null)
  ok('el techo manda', huecoSubida(F({ techo: 22 }))?.hasta === 22 && huecoSubida(F({ techo: 22 }))?.limite === 'techo')
  ok('el FOEP manda sobre el rival si está por encima del precio', huecoSubida(F({ foep: 26 }))?.hasta === 26 && huecoSubida(F({ foep: 26 }))?.limite === 'foep')
  ok('… y el techo sobre el FOEP', huecoSubida(F({ foep: 40 }))?.hasta === 30)
  ok('un FOEP por debajo del precio no cuenta (manda el rival)', huecoSubida(F({ foep: 19 }))?.limite === 'rival')
  ok('subida de menos del 1 %: no cuenta', huecoSubida(F({ precioMinRival: 20.15 })) === null)
  ok('subida de menos de 5 céntimos: no cuenta', huecoSubida(F({ precio: 2, precioMinRival: 2.05, techo: 5 })) === null)
  ok('rival por debajo de nuestro precio: no hay hueco', huecoSubida(F({ precioMinRival: 19 })) === null)
  const fbm = huecoSubida(F({ canal: 'FBM', calc: { ...F().calc, envioCobrado: 3 } }))
  ok('FBM con 3 € de envío: se resta (el comprador paga 23,99 + 3 por el nuestro)', fbm?.hasta === 20.99, fbm)
  ok('con dinámico y «Ganar y subir»: el motor ya lo sube', huecoSubida(F({ dinamico: true }))?.yaLoSube === true)
  ok('con dinámico e «Igualar»: no lo sube', huecoSubida(F({ dinamico: true, estrategia: 'igualar' }))?.yaLoSube === false)
  ok('el hasta va en céntimos, redondeado hacia abajo', huecoSubida(F({ precioMinRival: 24.005 }))?.hasta === 23.99)
  ok('sin coste: hay hueco pero no se sabe la ganancia', huecoSubida(F({ calc: { ...F().calc, costeLocal: null } }))?.ganancia === null)
}

console.log('\n=== reparto del día ===')
{
  ok('menos de 4 lecturas: no se sabe', cuotaDia(F({ diaLecturas: 3, diaGanadas: 1 })) === null)
  ok('5 de 10: 0,5', cuotaDia(F({ diaLecturas: 10, diaGanadas: 5 })) === 0.5)
  ok('5 de 10 se reparte', enReparto(F({ diaLecturas: 10, diaGanadas: 5 })))
  ok('9 de 10 no (es casi nuestra)', !enReparto(F({ diaLecturas: 10, diaGanadas: 9 })))
  ok('1 de 10 no (es casi suya)', !enReparto(F({ diaLecturas: 10, diaGanadas: 1 })))
  ok('los bordes cuentan (2 y 8 de 10)', enReparto(F({ diaLecturas: 10, diaGanadas: 2 })) && enReparto(F({ diaLecturas: 10, diaGanadas: 8 })))
  ok('más ganadas que lecturas (dato raro): se queda en 1', cuotaDia(F({ diaLecturas: 4, diaGanadas: 9 })) === 1)
}

console.log('\n=== distancia a la Buy Box (puesto en casa) ===')
{
  ok('20 contra 20: 0', distanciaPct(F()) === 0)
  ok('22 contra 20: +10 %', cerca(distanciaPct(F({ precio: 22 })), 10))
  ok('con el envío de la Buy Box: 22 contra 20 + 2 = 0', cerca(distanciaPct(F({ precio: 22, envioBuybox: 2 })), 0))
  ok('con nuestro envío: 20 + 2 contra 20 = +10 %', cerca(distanciaPct(F({ calc: { ...F().calc, envioCobrado: 2 } })), 10))
  ok('sin precio: null', distanciaPct(F({ precio: null })) === null && distanciaPct(F({ precioBuybox: null })) === null)
  ok('tramos', tramoDe(0) === 'iguales' && tramoDe(-5) === 'iguales' && tramoDe(1.5) === 'd2' && tramoDe(4) === 'd5' && tramoDe(9.9) === 'd10' && tramoDe(15) === 'd20' && tramoDe(50) === 'mas')
  const t = tramosDistancia([F({ buybox: 'de_otro', precio: 20.2 }), F({ buybox: 'de_otro', precio: 30 }), F({ buybox: 'nuestra', precio: 25 }), F({ buybox: 'de_otro', precio: null })])
  ok('solo los que no tienen la Buy Box y con precio', t.reduce((a, x) => a + x.n, 0) === 2 && t.find((x) => x.id === 'd2')?.n === 1 && t.find((x) => x.id === 'mas')?.n === 1, t)
}

console.log('\n=== filtros ===')
{
  const ganable = F({ buybox: 'de_otro', precioGanar: 18, suelo: 15, margenGanar: 2 })
  const sinRem = F({ buybox: 'de_otro', precioGanar: 14, suelo: 15, margenGanar: -1 })
  const perdida = F({ margenActual: -1.5 })
  ok('ganable', esGanable(ganable) && !esSinRemedio(ganable))
  ok('sin stock no es ganable (no hay oferta que ganar)', !esGanable({ ...ganable, stock: 0 }) && !pasaFiltro({ ...ganable, stock: 0 }, 'ganables'))
  ok('sin remedio', esSinRemedio(sinRem) && !esGanable(sinRem))
  ok('ganable apagado (sin dinámico, con stock)', pasaFiltro(ganable, 'ganables_apagados') && !pasaFiltro({ ...ganable, dinamico: true }, 'ganables_apagados') && !pasaFiltro({ ...ganable, stock: 0 }, 'ganables_apagados'))
  ok('con pérdidas: con stock y margen negativo', conPerdidas(perdida) && !conPerdidas({ ...perdida, stock: 0 }) && !conPerdidas(F()) && pasaFiltro(perdida, 'perdiendo'))
  ok('«Dato raro» incluye los parados por la barrera', pasaFiltro(F({ decision: 'revisar' }), 'revisar') && pasaFiltro(F({ dudoso: 'coste raro' }), 'revisar') && !pasaFiltro(F(), 'revisar'))
  ok('«Todos» deja pasar todo', pasaFiltro(perdida, 'todos') && pasaFiltro(sinRem, 'todos'))
  ok('esFiltro', esFiltro('hueco') && esFiltro('todos') && !esFiltro('nada') && !esFiltro(null) && TODOS_LOS_FILTROS.every(esFiltro))
  // Cada filtro casa con su predicado en una muestra variada
  // «No es el precio» (8 dic 2026): sin la Buy Box y ya más baratos que el precio de ganar. Ni ganable ni sin remedio
  const arriba = F({ buybox: 'nadie', precioGanar: 25, suelo: 15, margenGanar: 6, margenGanarPct: 30 })
  ok('nadie la tiene y «Para ganar» por encima: no es el precio', noEsElPrecio(arriba) && !esGanable(arriba) && !esSinRemedio(arriba) && pasaFiltro(arriba, 'no_es_precio'))
  ok('… sin stock no sale en el filtro', !pasaFiltro({ ...arriba, stock: 0 }, 'no_es_precio'))
  ok('«Para ganar» medio céntimo por encima: es el mismo precio (sigue siendo ganable)', esGanable(F({ buybox: 'nadie', precioGanar: 20.004 })) && !noEsElPrecio(F({ buybox: 'nadie', precioGanar: 20.004 })))
  ok('la tiene otro más caro puesto en casa y el motor no da precio: no es el precio', noEsElPrecio(F({ buybox: 'de_otro', precioGanar: null, precioBuybox: 22 })))
  ok('la tiene otro más barato: sí es el precio', !noEsElPrecio(F({ buybox: 'de_otro', precioGanar: null, precioBuybox: 18 })))
  ok('con nuestro envío FBM ya no somos más baratos', !noEsElPrecio(F({ buybox: 'de_otro', canal: 'FBM', precioGanar: null, precioBuybox: 21, calc: { ...F().calc, envioCobrado: 3 } })))
  ok('nuestra: nunca', !noEsElPrecio(F({ precioGanar: 25 })))
  ok('por qué: la oferta que Amazon no enseña, nadie, otro', porQueNoEsPrecio(F({ buybox: 'de_otro', precioOrigen: 'listing' })) === 'no_aparece' && porQueNoEsPrecio(arriba) === 'nadie' && porQueNoEsPrecio(F({ buybox: 'de_otro' })) === 'otro')
  ok('la tarjeta separa los tres', acciones([arriba, F({ buybox: 'de_otro', precioGanar: null, precioBuybox: 22 }), F({ buybox: 'de_otro', precioGanar: null, precioBuybox: 22, precioOrigen: 'listing' })]).find((x) => x.id === 'no_es_precio')?.cifra === '1 con la oferta que Amazon no enseña · 1 la tiene otro más caro · 1 sin Buy Box de nadie')
  ok('sin precio nuestro: no se sabe', !noEsElPrecio(F({ buybox: 'nadie', precio: null, precioGanar: 25 })))
  ok('la curva no los cuenta', curvaMargen([arriba], 'pct').candidatos === 0 && curvaMargen([ganable], 'pct').candidatos === 1)
  ok('por rival: cuántas nos quita sin ser más barato', porRival([F({ buybox: 'de_otro', vendedorBuybox: 'R9', precioGanar: null, precioBuybox: 22 }), F({ buybox: 'de_otro', vendedorBuybox: 'R9', precioGanar: 18 })])[0]?.noEsPrecio === 1)
  // Amazon (FOEP) dice que la oferta no puede ser la destacada (8 dic 2026): ni ganable ni sin remedio, aunque el precio diga otra cosa
  const noDest = { ...ganable, foepEstado: 'OFFER_NOT_ELIGIBLE' }
  ok('«no puede ser la destacada»: no es el precio, ni ganable ni sin remedio', noElegible(noDest) && noEsElPrecio(noDest) && !esGanable(noDest) && !esSinRemedio({ ...sinRem, foepEstado: 'OFFER_NOT_FOUND' }) && pasaFiltro(noDest, 'no_es_precio'))
  ok('… y el porqué lo dice Amazon (manda sobre «no aparece»)', porQueNoEsPrecio({ ...noDest, precioOrigen: 'listing' }) === 'no_elegible')
  ok('«disponible» o sin competencia no cambian nada', !noElegible({ foepEstado: 'disponible' }) && !noElegible({ foepEstado: 'NO_COMPETING_OFFER' }) && !noElegible({}) && esGanable({ ...ganable, foepEstado: 'disponible' }))
  ok('con la Buy Box nuestra, no aplica', !noEsElPrecio(F({ foepEstado: 'OFFER_NOT_ELIGIBLE' })))
  ok('la tarjeta lo cuenta aparte', acciones([noDest]).find((x) => x.id === 'no_es_precio')?.cifra === '1 que Amazon dice que no pueden ser la destacada')
  const muestra = [F(), ganable, sinRem, perdida, F({ coste: null }), F({ dinamico: true }), F({ diaLecturas: 10, diaGanadas: 5 }), F({ buybox: 'nadie' }), F({ buybox: null }), arriba]
  const esperado: Record<FiltroBB, number> = { todos: 10, nuestra: 5, otro: 4, ganables: 2, sin_remedio: 1, dinamicos: 1, sin_coste: 1, revisar: 0, amazon: 0, ganables_apagados: 2, hueco: 5, reparto: 1, perdiendo: 1, no_es_precio: 1, mapa_sin_stock: 0, mapa_sin_coste: 0, mapa_sin_precio: 0, sin_ofertas: 0 }
  const real = Object.fromEntries(TODOS_LOS_FILTROS.map((k) => [k, muestra.filter((f) => pasaFiltro(f, k)).length]))
  ok('los contadores de la muestra', TODOS_LOS_FILTROS.every((k) => real[k] === esperado[k]), real)
  // El precio automático de Amazon (9 dic 2026): los que Amazon mueve y los que se le están quitando
  ok('«Precio de Amazon»: con regla o quitándose', pasaFiltro(F({ reglaAmazon: '1-COMPETITIVE_BUYBOX' }), 'amazon') && pasaFiltro(F({ reglaQuitandoDesde: '2026-12-09T10:00:00Z' }), 'amazon') && !pasaFiltro(F({ reglaAmazon: null }), 'amazon') && !pasaFiltro(F(), 'amazon'))
}

console.log('\n=== euros ===')
{
  ok('EUR tal cual', aEuros(10, 'EUR', {}) === 10)
  ok('GBP a 0,85 por euro', cerca(aEuros(8.5, 'GBP', { GBP: 0.85 }), 10))
  ok('sin cambio: null', aEuros(10, 'SEK', {}) === null && aEuros(10, 'SEK', undefined) === null && aEuros(null, 'EUR', {}) === null)
}

console.log('\n=== curva de margen ===')
{
  const filas = [
    F({ sku: 'a', buybox: 'de_otro', precioGanar: 18, suelo: 15, margenGanar: 3, margenGanarPct: 20 }),
    F({ sku: 'b', buybox: 'de_otro', precioGanar: 16, suelo: 17, margenGanar: 1, margenGanarPct: 8 }),
    F({ sku: 'c', buybox: 'de_otro', precioGanar: 15, suelo: 17, margenGanar: 0.3, margenGanarPct: 2 }),
    F({ sku: 'd', buybox: 'de_otro', precioGanar: 14, suelo: 17, margenGanar: -1, margenGanarPct: -6 }),
    F({ sku: 'e', buybox: 'de_otro', precioGanar: 18, suelo: 15, margenGanar: 3, margenGanarPct: 20, stock: 0 }),
    F({ sku: 'f', buybox: 'de_otro', precioGanar: 18, suelo: 15, margenGanar: 3, margenGanarPct: 20, dudoso: 'coste raro' }),
    F({ sku: 'g', buybox: 'nuestra' }),
    F({ sku: 'h', buybox: 'de_otro', moneda: 'GBP', precioGanar: 18, suelo: 15, margenGanar: 1.7, margenGanarPct: 12 }),
  ]
  const c = curvaMargen(filas, 'pct', { GBP: 0.85 })
  const en = (u: number) => c.puntos.find((p) => p.umbral === u)!
  ok('candidatos: sin la Buy Box, con stock, sin dato raro y con margen a «Para ganar»', c.candidatos === 5, c.candidatos)
  ok('con un mínimo del 0 %: 4 (el de margen negativo no)', en(0).n === 4, en(0))
  ok('con un 10 %: 2', en(10).n === 2, en(10))
  ok('con un 15 %: 1', en(15).n === 1)
  ok('con un 30 %: 0', en(30).n === 0)
  ok('va bajando (nunca sube al subir el mínimo)', c.puntos.every((p, i) => i === 0 || p.n <= c.puntos[i - 1].n))
  ok('margen medio en euros (GBP convertido)', cerca(en(10).margenMedioEur, (3 + 2) / 2), en(10))
  ok('ganables hoy (con sus suelos)', c.ganablesHoy === 2, c.ganablesHoy)
  const e = curvaMargen(filas, 'eur', { GBP: 0.85 })
  const enE = (u: number) => e.puntos.find((p) => p.umbral === u)!
  ok('en euros: 0 → 4, 1 → 3, 2 → 2, 3 → 1', enE(0).n === 4 && enE(1).n === 3 && enE(2).n === 2 && enE(3).n === 1, e.puntos.slice(0, 7))
  ok('en euros sin cambio de la moneda: no cuenta', curvaMargen([filas[7]], 'eur', {}).puntos[0].n === 0)
}

console.log('\n=== por rival ===')
{
  const filas = [
    F({ sku: 'a', buybox: 'de_otro', vendedorBuybox: 'R1', canalBuybox: 'FBA', precioGanar: 18, suelo: 15, margenGanar: 3 }),
    F({ sku: 'b', buybox: 'de_otro', vendedorBuybox: 'R1', canalBuybox: 'FBA', precioGanar: 14, suelo: 15, margenGanar: -1, precio: 22 }),
    F({ sku: 'c', buybox: 'de_otro', vendedorBuybox: 'R2', canalBuybox: 'FBM', precioGanar: 18, suelo: 15, margenGanar: 2 }),
    F({ sku: 'd', buybox: 'de_otro', vendedorBuybox: 'R1', canalBuybox: 'FBA', mkt: 'A13V1IB3VIYZZH', precioGanar: 18, suelo: 15, margenGanar: 3 }),
    F({ sku: 'e', buybox: 'nadie', vendedorBuybox: null }),
    F({ sku: 'f', buybox: 'nuestra' }),
  ]
  const r = porRival(filas)
  const r1 = r.find((x) => x.vendedor === 'R1' && x.mkt === 'A1RKKUPIHCS9HS')!
  ok('por país y vendedor', r.length === 3, r)
  ok('R1 en España: 2 productos, 1 ganable, 1 sin remedio, FBA', r1.productos === 2 && r1.ganables === 1 && r1.sinRemedio === 1 && r1.fba === 2 && r1.fbm === 0, r1)
  ok('margen en juego de R1 = 3 €', r1.margenEnJuegoEur === 3 && r1.margenMedioEur === 3, r1)
  ok('distancia media de R1: (0 + 10) / 2', cerca(r1.distanciaMedia, 5), r1)
  ok('ordenado por productos', r[0].vendedor === 'R1' && r[0].productos === 2)
}

console.log('\n=== por país ===')
{
  const filas = [
    F({ sku: 'a' }), F({ sku: 'b', buybox: 'de_otro', precioGanar: 18, suelo: 15, margenGanar: 2 }), F({ sku: 'c', buybox: null, coste: null }),
    F({ sku: 'd', mkt: 'A13V1IB3VIYZZH', margenActual: -1, margenActualPct: -5, dinamico: true }),
  ]
  const p = porPais(filas)
  const es = p.find((x) => x.mkt === 'A1RKKUPIHCS9HS')!
  const fr = p.find((x) => x.mkt === 'A13V1IB3VIYZZH')!
  ok('España: 3 vigilados, 2 leídos, 1 nuestra (50 %), 1 ganable, 1 sin coste', es.vigilados === 3 && es.leidos === 2 && es.nuestras === 1 && es.pctBuyBox === 50 && es.ganables === 1 && es.sinCoste === 1, es)
  ok('Francia: con pérdidas y dinámico', fr.perdiendo === 1 && fr.dinamicos === 1 && fr.pctBuyBox === 100, fr)
  ok('margen medio solo de lo leído', cerca(es.margenMedioPct, 18), es)
}

console.log('\n=== qué hacer ahora ===')
{
  const filas = [
    F({ sku: 'p', margenActual: -2 }),
    F({ sku: 'r', dudoso: 'la comisión no cuadra' }),
    F({ sku: 'g', buybox: 'de_otro', precioGanar: 18, suelo: 15, margenGanar: 2.5 }),
    F({ sku: 'h' }),
    F({ sku: 's', coste: null }),
    F({ sku: 'x', buybox: 'de_otro', precioGanar: 14, suelo: 15 }),
    F({ sku: 'q', diaLecturas: 10, diaGanadas: 4, compartida: true }),
    F({ sku: 'n', buybox: 'nadie', precioGanar: 25, margenGanar: 6 }),
  ]
  const a = acciones(filas)
  const ids = a.map((x) => x.id)
  ok('lo urgente primero', ids[0] === 'perdiendo' && ids[1] === 'revisar' && ids[2] === 'ganables_apagados', ids)
  ok('están todas las que tienen algo', ['perdiendo', 'revisar', 'ganables_apagados', 'hueco', 'sin_coste', 'reparto', 'no_es_precio', 'sin_remedio'].every((x) => ids.includes(x as never)), ids)
  ok('«no es el precio» antes de «sin remedio», con su cifra', ids.indexOf('no_es_precio') < ids.indexOf('sin_remedio') && a.find((x) => x.id === 'no_es_precio')!.cifra === '1 sin Buy Box de nadie', a.find((x) => x.id === 'no_es_precio'))
  ok('los ganables no cuentan los de «no es el precio»', a.find((x) => x.id === 'ganables_apagados')!.n === 1)
  ok('cada una lleva a su filtro y cuenta lo mismo que el filtro', a.every((x) => x.n > 0 && esFiltro(x.filtro)) && a.find((x) => x.id === 'ganables_apagados')!.n === filas.filter((f) => pasaFiltro(f, 'ganables_apagados')).length)
  ok('la cifra de apoyo de los ganables', /2,50 €/.test(a.find((x) => x.id === 'ganables_apagados')!.cifra ?? ''), a.find((x) => x.id === 'ganables_apagados'))
  ok('la pérdida media en positivo', /2,00 €/.test(a.find((x) => x.id === 'perdiendo')!.cifra ?? ''), a.find((x) => x.id === 'perdiendo'))
  ok('el hueco no cuenta los que el motor ya sube', acciones([F({ dinamico: true })]).every((x) => x.id !== 'hueco') && acciones([F()]).some((x) => x.id === 'hueco'))
  ok('sin nada que hacer: lista vacía', acciones([F({ precioMinRival: null })]).length === 0, acciones([F({ precioMinRival: null })]))
}

console.log('\n=== al azar: 50.000 filas (lo que nunca puede pasar) ===')
{
  let sem = Number(process.env.SEMILLA) || 8122026
  const az = () => { sem = (sem + 0x6d2b79f5) | 0; let t = Math.imul(sem ^ (sem >>> 15), 1 | sem); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const de = <T,>(xs: readonly T[]) => xs[Math.floor(az() * xs.length)]
  const talVez = <T,>(x: T, p = 0.15): T | null => (az() < p ? null : x)
  const malos: string[] = []
  const filas: FilaBB[] = []
  for (let n = 0; n < 50_000; n++) {
    const precio = Math.round((1 + az() * 200) * 100) / 100
    const canal = de(['FBA', 'FBM'] as const)
    const bb = de(['nuestra', 'de_otro', 'nadie', null] as const)
    const lect = Math.floor(az() * 30)
    const f = F({
      sku: `S${n}`, mkt: de(['A1RKKUPIHCS9HS', 'A13V1IB3VIYZZH', 'A1F83G8C2ARO7P']), moneda: de(['EUR', 'EUR', 'GBP', 'SEK']), canal, stock: de([0, 1, 5, 40]),
      precio: talVez(precio, 0.05), buybox: bb, compartida: az() < 0.1, precioBuybox: talVez(Math.round(precio * (0.8 + az() * 0.4) * 100) / 100),
      envioBuybox: de([0, 0, 2.99, null]), precioMinRival: talVez(Math.round(precio * (0.7 + az() * 0.8) * 100) / 100, 0.3),
      foep: talVez(Math.round(precio * (0.8 + az() * 0.5) * 100) / 100, 0.7), techo: talVez(Math.round(precio * (1 + az() * 0.6) * 100) / 100, 0.1),
      suelo: talVez(Math.round(precio * (0.5 + az() * 0.6) * 100) / 100, 0.1), precioGanar: talVez(Math.round(precio * (0.7 + az() * 0.4) * 100) / 100, 0.2),
      margenGanar: talVez(Math.round((az() * 20 - 5) * 100) / 100, 0.2), margenGanarPct: talVez(Math.round((az() * 50 - 10) * 10) / 10, 0.2),
      margenActual: talVez(Math.round((az() * 20 - 5) * 100) / 100, 0.2), coste: talVez(5, 0.1), dinamico: az() < 0.4, estrategia: de(['ganar', 'igualar', 'solo_subir', 'agresiva', 'margen'] as const),
      dudoso: az() < 0.05 ? 'raro' : null, decision: az() < 0.03 ? 'revisar' : null, diaLecturas: lect, diaGanadas: Math.floor(az() * (lect + 2)),
      vendedorBuybox: de(['R1', 'R2', 'R3', null]), canalBuybox: de(['FBA', 'FBM', null] as const),
      foepEstado: de([null, null, null, 'disponible', 'OFFER_NOT_ELIGIBLE', 'NO_COMPETING_OFFER', 'ASIN_NOT_ELIGIBLE']),
      feeRefPct: talVez(de([0.07, 0.15, 0.2]), 0.05), feeFba: canal === 'FBA' ? talVez(3, 0.1) : null,
      calc: { ivaPct: de([0, 19, 20, 21]), comisionesConIva: az() < 0.3, envioFbm: canal === 'FBM' ? talVez(3.5, 0.3) : null, envioCobrado: canal === 'FBM' ? de([0, 0, 2.99, 3.5]) : 0, tasaDigital: de([0, 0.02, 0.03]), otras: de([0, 0, 0.5]), costeLocal: talVez(Math.round(precio * (0.2 + az() * 0.6) * 100) / 100, 0.1) },
    })
    filas.push(f)
    const h = huecoSubida(f)
    if (h) {
      if (f.buybox !== 'nuestra' || f.compartida) malos.push(`hueco sin la Buy Box o compartida: ${f.sku}`)
      if (!(h.hasta > (f.precio ?? 0))) malos.push(`hueco que no sube: ${f.sku} ${f.precio} → ${h.hasta}`)
      if (f.techo != null && f.techo > 0 && h.hasta > f.techo + 1e-9) malos.push(`hueco por encima del techo: ${f.sku}`)
      if (Math.round(h.hasta * 100) !== h.hasta * 100 && Math.abs(Math.round(h.hasta * 100) - h.hasta * 100) > 1e-6) malos.push(`hueco sin céntimos: ${h.hasta}`)
      if (h.limite === 'rival' && f.precioMinRival != null && h.hasta + (f.calc.envioCobrado ?? 0) >= f.precioMinRival) malos.push(`hueco que alcanza al rival: ${f.sku}`)
      if (h.ganancia != null && h.ganancia < 0) malos.push(`subir pierde margen: ${f.sku} ${h.ganancia}`)
      if (h.subidaPct < 1 || h.subida < 0.05) malos.push(`hueco demasiado pequeño: ${f.sku}`)
    }
    const c = cuotaDia(f)
    if (c != null && (c < 0 || c > 1)) malos.push(`cuota fuera de 0–1: ${c}`)
    if (esGanable(f) && esSinRemedio(f)) malos.push(`ganable y sin remedio a la vez: ${f.sku}`)
    if (noEsElPrecio(f) && (esGanable(f) || esSinRemedio(f))) malos.push(`«no es el precio» y ganable o sin remedio: ${f.sku}`)
    if (esGanable(f) && f.precio != null && f.precioGanar! > f.precio + 0.005) malos.push(`ganable subiendo el precio: ${f.sku} ${f.precio} → ${f.precioGanar}`)
    if (pasaFiltro(f, 'ganables_apagados') && (!esGanable(f) || f.dinamico)) malos.push(`ganable apagado mal: ${f.sku}`)
    if (esGanable(f) && !(f.stock > 0)) malos.push(`ganable sin stock: ${f.sku}`)
    if (noElegible(f) && (esGanable(f) || esSinRemedio(f))) malos.push(`ganable o sin remedio y Amazon dice que no puede ser la destacada: ${f.sku}`)
    if (noElegible(f) && (f.buybox === 'de_otro' || f.buybox === 'nadie') && f.precio != null && f.precio > 0 && !noEsElPrecio(f)) malos.push(`no elegible fuera de «no es el precio»: ${f.sku}`)
    const d = distanciaPct(f)
    if (d != null && !Number.isFinite(d)) malos.push(`distancia no finita: ${f.sku}`)
    if (malos.length > 15) break
  }
  for (const modo of ['pct', 'eur'] as const) {
    const cv = curvaMargen(filas, modo, { GBP: 0.85 })
    if (!cv.puntos.every((p, i) => i === 0 || p.n <= cv.puntos[i - 1].n)) malos.push(`curva ${modo} que sube`)
    if (cv.puntos.some((p) => p.n > cv.candidatos)) malos.push(`curva ${modo} con más que candidatos`)
  }
  const ac = acciones(filas, { GBP: 0.85 })
  for (const a of ac) {
    const esperado = a.id === 'hueco' ? filas.filter((f) => { const h = huecoSubida(f); return h != null && !h.yaLoSube }).length : a.id === 'sin_coste' ? filas.filter((f) => f.coste == null && f.stock > 0).length : filas.filter((f) => pasaFiltro(f, a.filtro)).length
    if (a.n !== esperado) malos.push(`la tarjeta ${a.id} dice ${a.n} y el filtro ${esperado}`)
  }
  const rp = porRival(filas)
  if (rp.reduce((x, r) => x + r.productos, 0) !== filas.filter((f) => f.buybox === 'de_otro' && f.vendedorBuybox).length) malos.push('por rival no suma lo que nos quitan')
  if (rp.reduce((x, r) => x + r.noEsPrecio, 0) !== filas.filter((f) => f.buybox === 'de_otro' && f.vendedorBuybox && noEsElPrecio(f)).length) malos.push('por rival no suma «no es el precio»')
  if (rp.some((r) => r.ganables + r.sinRemedio + r.noEsPrecio > r.productos)) malos.push('un rival con más grupos que productos')
  const pp = porPais(filas)
  if (pp.reduce((x, p) => x + p.vigilados, 0) !== filas.length) malos.push('por país no suma todo')
  if (pp.reduce((x, p) => x + p.ganables, 0) !== filas.filter(esGanable).length) malos.push('por país no suma los ganables')
  const tr = tramosDistancia(filas)
  if (tr.reduce((x, t) => x + t.n, 0) !== filas.filter((f) => (f.buybox === 'de_otro' || f.buybox === 'nadie') && distanciaPct(f) != null).length) malos.push('los tramos no suman')
  ok(`50.000 filas al azar sin romper nada (${filas.filter((f) => huecoSubida(f)).length.toLocaleString('es-ES')} con hueco, ${ac.length} tarjetas)`, malos.length === 0, malos.slice(0, 15))
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)

import { barreraEscritura, compararCanales, datoDudoso, decidir, FOEP_VIGENCIA, foepVigente, gananciaMinima, limites, margenA, precioParaGanancia, precioParaGanar, precioParaMargen, proximaLectura, REGLAS_POR_DEFECTO, type Comisiones, type Lectura, type Producto, type Reglas } from './motor'

let fallos = 0
const ok = (n: string, bien: boolean, d: unknown = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien ? '' : ` -> ${JSON.stringify(d)}`}`)
}

const R: Reglas = { ...REGLAS_POR_DEFECTO, ivaPct: 21, envioFbm: 4 }
const COM: Comisiones = { refPct: 0.15, fba: 3.5, fbaSiFba: 3.5, otras: 0 }
const P = (o: Partial<Producto> = {}): Producto => ({ sku: 'A', dinamico: true, estrategia: 'ganar', suelo: null, techo: null, sueloAuto: true, techoAuto: true, margenMinPct: null, coste: 8, ...o })
const L = (o: Partial<Lectura> = {}): Lectura => ({
  precioNuestro: 22, envioNuestro: 0, canalNuestro: 'FBA', hayOferta: true, buybox: 'de_otro', precioBuybox: 21, envioBuybox: 0, canalBuybox: 'FBA', vendedorBuybox: 'RIVAL',
  ofertas: [{ v: 'YO', p: 22, e: 0, c: 'FBA', g: false, n: true }, { v: 'RIVAL', p: 21, e: 0, c: 'FBA', g: true, n: false }], foep: null, amazonVende: 'no', buyboxMax30: null, ...o,
})
const AHORA = Date.parse('2026-11-28T12:00:00Z')
const T = { ahora: AHORA, cambiadoAt: null, subidoAt: null }

console.log('\nMargen')
{
  const m = margenA(20, 8, COM, R, 'FBA')!
  ok('20 € con IVA 21 %, coste 8, 15 % y FBA 3,50 → 2,03 €', m.importe === 2.03, m)
  ok('sin coste no hay margen', margenA(20, null, COM, R, 'FBA') === null)
  ok('sin comisión no hay margen', margenA(20, 8, { ...COM, refPct: null }, R, 'FBA') === null)
  const fbm = margenA(20, 8, COM, R, 'FBM', 'fbm')!
  ok('como FBM: sin tarifa FBA y con 4 € de envío → 1,53 €', fbm.importe === 1.53, fbm)
  const s = precioParaMargen(10, 8, COM, R, 'FBA')!
  ok('suelo al 10 % = 19,37', s === 19.37, s)
  const mS = margenA(s, 8, COM, R, 'FBA')!
  ok('al suelo el margen es ≥ 10 %', mS.pct >= 10 && mS.pct < 10.2, mS)
  ok('comisiones imposibles → sin suelo', precioParaMargen(10, 8, { ...COM, refPct: 0.9 }, R, 'FBA') === null)
}

console.log('\nLímites')
{
  const lim = limites(P(), L(), COM, R)
  ok('suelo automático 19,37', lim.suelo === 19.37, lim)
  ok('techo automático = 22 × 1,25 = 27,50', lim.techo === 27.5, lim)
  const mano = limites(P({ sueloAuto: false, suelo: 15, techoAuto: false, techo: 30 }), L(), COM, R)
  ok('a mano manda la persona', mano.suelo === 15 && mano.techo === 30, mano)
  const sinCoste = limites(P({ coste: null }), L(), COM, R)
  ok('sin coste: sin suelo y dice por qué', sinCoste.suelo === null && /coste/.test(sinCoste.sueloMotivo ?? ''), sinCoste)
}

console.log('\nA qué precio se gana')
{
  ok('con FOEP manda Amazon', precioParaGanar(L({ foep: 20.5 }), R).precio === 20.5)
  ok('sin FOEP: un céntimo por debajo de la Buy Box', precioParaGanar(L(), R).precio === 20.99)
  const conEnvio = precioParaGanar(L({ envioBuybox: 2, envioNuestro: 1 }), R)
  ok('puesto en casa: 21 + 2 − 0,01 − 1 = 21,99', conEnvio.precio === 21.99, conEnvio)
  const prime = precioParaGanar(L({ canalBuybox: 'FBM' }), { ...R, ventajaPrimePct: 3 })
  ok('Prime contra FBM con ventaja del 3 % → 21,63', prime.precio === 21.63, prime)
  ok('la tenemos', precioParaGanar(L({ buybox: 'nuestra' }), R).como === 'la_tenemos')
}

console.log('\nNo es el precio')
{
  const l = L({ precioNuestro: 37.72, canalNuestro: 'FBM', precioBuybox: 37.17, envioBuybox: 3.99, canalBuybox: 'FBA' })
  const g = precioParaGanar(l, R)
  ok('más baratos puestos en casa y sin Buy Box → no es precio', g.como === 'no_es_precio' && g.precio === null, g)
  const d = decidir(P(), l, COM, R, T)
  ok('y el motor no sube ni baja', d.accion === 'mantener' && /bajar no la traería/.test(d.motivo), d)
  const foepAlto = decidir(P(), L({ foep: 23, precioNuestro: 22 }), COM, R, T)
  ok('FOEP por encima de nuestro precio sin Buy Box: no sube', foepAlto.accion === 'mantener', foepAlto)
}

console.log('\nDecisiones')
{
  const d = decidir(P(), L(), COM, R, T)
  ok('sin la Buy Box baja a 20,99', d.accion === 'bajar' && d.precio === 20.99, d)
  ok('apagado no hace nada', decidir(P({ dinamico: false }), L(), COM, R, T).accion === 'mantener')
  const bajo = decidir(P(), L({ precioBuybox: 18, ofertas: [] }), COM, R, T)
  ok('no baja del suelo (mantener)', bajo.accion === 'mantener' && /suelo/.test(bajo.motivo), bajo)
  const alSuelo = decidir(P(), L({ precioBuybox: 18, ofertas: [] }), COM, { ...R, siNoAlcanza: 'suelo' }, T)
  ok('o se queda en el suelo si se pide', alSuelo.accion === 'bajar' && alSuelo.precio === 19.37, alSuelo)
  const espera = decidir(P(), L(), COM, R, { ...T, cambiadoAt: AHORA - 3 * 60_000 })
  ok('espera 10 min entre cambios', espera.accion === 'mantener' && /Esperando/.test(espera.motivo), espera)
  const sube = decidir(P(), L({ buybox: 'nuestra', precioNuestro: 21, ofertas: [{ v: 'RIVAL', p: 23, e: 0, c: 'FBA', g: false, n: false }] }), COM, R, T)
  ok('con la Buy Box sube un 2 % (21,42)', sube.accion === 'subir' && sube.precio === 21.42, sube)
  const pegado = decidir(P(), L({ buybox: 'nuestra', precioNuestro: 21, ofertas: [{ v: 'RIVAL', p: 21.2, e: 0, c: 'FBA', g: false, n: false }] }), COM, R, T)
  ok('no se pasa del siguiente rival (21,19)', pegado.precio === 21.19, pegado)
  const conFoep = decidir(P(), L({ buybox: 'nuestra', precioNuestro: 21, foep: 21.1, ofertas: [] }), COM, R, T)
  ok('ni del FOEP defensivo (21,10)', conFoep.precio === 21.1, conFoep)
  const recien = decidir(P(), L({ buybox: 'nuestra', precioNuestro: 21, ofertas: [] }), COM, R, { ...T, subidoAt: AHORA - 20 * 60_000 })
  ok('espera 45 min entre subidas', recien.accion === 'mantener', recien)
  const amazon = decidir(P(), L({ amazonVende: 'si' }), COM, R, T)
  ok('no compite con Amazon', amazon.accion === 'mantener' && /Amazon/.test(amazon.motivo), amazon)
  const solo = decidir(P({ estrategia: 'solo_subir' }), L(), COM, R, T)
  ok('«Solo subir» no baja', solo.accion === 'mantener', solo)
  const igualar = decidir(P({ estrategia: 'igualar' }), L(), COM, R, T)
  ok('«Igualar» se pone a 21', igualar.precio === 21, igualar)
  const agresiva = decidir(P(), L({ precioBuybox: 30, precioNuestro: 32, ofertas: [] }), COM, { ...R }, T)
  ok('bajada grande por pasos (≤ 15 %)', agresiva.precio === 29.99 || agresiva.precio! >= 32 * 0.85, agresiva)
  const grande = decidir(P({ sueloAuto: false, suelo: 10 }), L({ precioBuybox: 20, precioNuestro: 30, ofertas: [] }), COM, R, T)
  ok('de 30 a 19,99 en un paso no: 25,50', grande.precio === 25.5 && /pasos/.test(grande.motivo), grande)
  const fuera = decidir(P(), L({ precioNuestro: 15 }), COM, R, { ...T, cambiadoAt: AHORA })
  ok('por debajo del suelo se sube aunque haya espera', fuera.accion === 'subir' && fuera.precio === 19.37, fuera)
  const ignorado = decidir(P(), L(), COM, { ...R, vendedoresIgnorados: ['RIVAL'] }, T)
  ok('vendedor ignorado: no se le persigue', ignorado.accion === 'mantener', ignorado)
  const margen = decidir(P({ estrategia: 'margen' }), L(), COM, R, T)
  ok('«Proteger margen»: suelo al 20 % (22,50) y sube a él en vez de bajar a 20,99', margen.precio === 22.5 && (margen.limites.suelo ?? 0) === 22.5, margen)
}

console.log('\nBlindajes')
{
  // De partida el freno de stock está apagado (9 dic 2026): con 1 unidad también baja
  ok('de partida, con 1 unidad también baja', decidir(P(), L({ stock: 1 }), COM, R, T).accion === 'bajar')
  // Si una cuenta lo pone en Ajustes, sigue funcionando
  const RS = { ...R, stockMinimo: 2 }
  const poco = decidir(P(), L({ stock: 2 }), COM, RS, T)
  ok('con el freno a 2, con 2 unidades no baja', poco.accion === 'mantener' && /stock/.test(poco.motivo), poco)
  ok('con el freno a 2, con 3 unidades sí', decidir(P(), L({ stock: 3 }), COM, RS, T).accion === 'bajar')
  const guerra = decidir(P(), L(), COM, R, { ...T, bajadasHoy: 6 })
  ok('6 bajadas hoy: freno a la guerra', guerra.accion === 'mantener' && /guerra/.test(guerra.motivo), guerra)
  const dia = decidir(P({ sueloAuto: false, suelo: 10 }), L({ precioNuestro: 26, precioBuybox: 18, ofertas: [] }), COM, R, { ...T, precioMaxHoy: 30 })
  ok('bajada del día: de 30 como mucho a 22,50', dia.precio === 22.5 && /máxima del día/.test(dia.motivo), dia)
  const tope = decidir(P({ sueloAuto: false, suelo: 10 }), L({ precioNuestro: 22.5, precioBuybox: 18, ofertas: [] }), COM, R, { ...T, precioMaxHoy: 30 })
  ok('y si ya está ahí, espera a mañana', tope.accion === 'mantener' && /máximo del día/.test(tope.motivo), tope)
  const cero = limites(P({ coste: 0 }), L(), COM, R)
  ok('coste a cero: sin suelo y lo dice', cero.suelo === null && /cero/.test(cero.sueloMotivo ?? ''), cero)
}

console.log('\nFBA o FBM')
{
  const l = L({ canalBuybox: 'FBM', ofertas: [{ v: 'RIVAL', p: 21, e: 0, c: 'FBM', g: true, n: false }] })
  const g = precioParaGanar(l, R)
  const cmp = compararCanales(l, g, P(), COM, { ...R, envioFbm: 2 })
  ok('con rivales FBM y envío barato gana FBM', cmp.mejor === 'FBM' && cmp.fbmPuedeGanar, cmp)
  const cmp2 = compararCanales(L(), precioParaGanar(L(), R), P(), COM, R)
  ok('con rivales Prime, FBA', cmp2.mejor === 'FBA' && !cmp2.fbmPuedeGanar, cmp2)
}

{
  const cmp3 = compararCanales(L({ precioBuybox: 9 }), precioParaGanar(L({ precioBuybox: 9 }), R), P(), COM, R)
  ok('a un precio sin margen en ningún canal: sin «mejor»', cmp3.mejor === null && /no deja margen/.test(cmp3.texto), cmp3)
}

console.log('\nFrecuencia de lectura')
{
  const f = { disputadosMin: 5, ganadosMin: 15, restoMin: 60, sinStockMin: 360 }
  ok('disputado: 5 min', proximaLectura(true, { buybox: 'de_otro', hayOferta: true }, true, f, 0) === 5 * 60_000)
  ok('ganado: 15 min', proximaLectura(true, { buybox: 'nuestra', hayOferta: true }, true, f, 0) === 15 * 60_000)
  ok('no dinámico: 60 min', proximaLectura(false, { buybox: 'de_otro', hayOferta: true }, true, f, 0) === 60 * 60_000)
  ok('sin stock: 6 h', proximaLectura(true, { buybox: 'de_otro', hayOferta: true }, false, f, 0) === 360 * 60_000)
}

console.log('\nBuy Box compartida (2 dic 2026, B01MU834SI: empatados a 17,95 con ALED)')
{
  const l = L({ precioNuestro: 17.95, canalNuestro: 'FBM', buybox: 'nuestra', compartida: true, precioBuybox: 17.95, canalBuybox: 'FBM', vendedorBuybox: 'YO',
    ofertas: [{ v: 'ALED', p: 17.95, e: 0, c: 'FBM', g: true, n: false }, { v: 'YO', p: 17.95, e: 0, c: 'FBM', g: true, n: true }, { v: 'DEALS', p: 18.99, e: 0, c: 'FBA', g: false, n: false }] })
  const d = decidir(P({ suelo: 10, techo: 30, sueloAuto: false, techoAuto: false }), l, COM, R, T)
  ok('no sube (perdería el empate) ni baja', d.accion === 'mantener' && /a ratos/.test(d.motivo), d)
  ok('el precio para ganar lo dice', /a ratos/.test(precioParaGanar(l, R).texto))
  const sola = decidir(P({ suelo: 10, techo: 30, sueloAuto: false, techoAuto: false }), { ...l, compartida: false }, COM, R, T)
  ok('sin compartir, sí sube un paso', sola.accion === 'subir', sola)
}

console.log('\nTasa digital y envío propio (Shoplamp, B01MU834SI a 17,95 en España)')
{
  // Coste 3,66; comisión 8 % sin IVA (Amazon la devuelve así y Shoplamp recupera el IVA de las tarifas)
  const com: Comisiones = { refPct: 0.08022, fba: null, fbaSiFba: 3.29, otras: 0 }
  const base = { ...R, ivaPct: 21, comisionesConIva: false }
  const sin = margenA(17.95, 3.66, com, { ...base, envioFbm: null }, 'FBM')!
  ok('lo de antes: 9,73 €', sin.importe === 9.73, sin)
  const con = margenA(17.95, 3.66, com, { ...base, envioFbm: 3.6, tasaDigital: 0.03 }, 'FBM')!
  // 14,83 − 3,66 − 1,44 × 1,03 − 3,60 = 6,09
  ok('con la tasa digital y 3,60 de envío: 6,09 €', con.importe === 6.09, con)
}

console.log('\nSuelo como ganancia mínima en euros (2 dic 2026, Enrique: 7 € por producto)')
{
  const com: Comisiones = { refPct: 0.15, fba: null, fbaSiFba: 4, otras: 0 }
  const r = { ...R, ivaPct: 21, comisionesConIva: false, envioFbm: 3.6, tasaDigital: 0.03 }
  const p7 = precioParaGanancia(7, 46.8, com, r, 'FBM')!
  const m = margenA(p7, 46.8, com, r, 'FBM')!
  ok('al precio del suelo, cada unidad deja 7 € (o un céntimo más)', m.importe >= 7 && m.importe < 7.02, { p7, m })
  ok('sin coste no hay suelo', precioParaGanancia(7, null, com, r, 'FBM') === null)
  ok('el del producto en € manda', JSON.stringify(gananciaMinima({ margenMinPct: 12, margenMinEur: 5 }, { margenMinPct: 10, margenMinEur: 7 })) === '{"tipo":"eur","valor":5,"de":"producto"}')
  ok('el % del producto manda sobre los € de la cuenta', gananciaMinima({ margenMinPct: 12, margenMinEur: null }, { margenMinPct: 10, margenMinEur: 7 }).tipo === 'pct')
  ok('sin nada en el producto, los € de la cuenta', JSON.stringify(gananciaMinima({ margenMinPct: null }, { margenMinPct: 10, margenMinEur: 7 })) === '{"tipo":"eur","valor":7,"de":"cuenta"}')
  ok('sin € en ningún sitio, el % de la cuenta', gananciaMinima({ margenMinPct: null }, { margenMinPct: 10, margenMinEur: null }).tipo === 'pct')
  const lim = limites(P({ coste: 46.8 }), L({ canalNuestro: 'FBM' }), com, { ...r, margenMinEur: 7 })
  ok('el suelo automático sale de los 7 €', lim.suelo === p7, lim)
  const lim2 = limites(P({ coste: 46.8, estrategia: 'margen' }), L({ canalNuestro: 'FBM' }), com, { ...r, margenMinEur: 7 })
  ok('con la estrategia «margen», el doble (14 €)', lim2.suelo === precioParaGanancia(14, 46.8, com, r, 'FBM'), lim2)
}

console.log('\nEl envío que paga el comprador (7 dic 2026, Shoplamp RADIUM: 6,90 € + 3,50 € de envío)')
{
  const com: Comisiones = { refPct: 0.13, fba: null, fbaSiFba: 3, otras: 0 }
  const r = { ...R, ivaPct: 21, comisionesConIva: false, envioFbm: 3.6, tasaDigital: 0.03 }
  const antes = margenA(6.9, 2.07, com, r, 'FBM')!
  ok('sin el envío del comprador: −0,89 € (lo que salía)', antes.importe === -0.89, antes)
  // 10,40 / 1,21 = 8,60 − 2,07 − 0,13 × 10,40 × 1,03 − 3,60 = 1,53
  const con = margenA(6.9, 2.07, com, r, 'FBM', 'actual', 3.5)!
  ok('con los 3,50 que paga el comprador (IVA y comisión incluidos): 1,53 €', con.importe === 1.53, con)
  ok('en FBA el envío del comprador no cuenta', margenA(20, 8, COM, R, 'FBA', 'actual', 3.5)!.importe === margenA(20, 8, COM, R, 'FBA')!.importe)
  const s10 = precioParaMargen(10, 2.07, com, r, 'FBM', 3.5)!
  ok('el suelo baja lo que paga el comprador', s10 < precioParaMargen(10, 2.07, com, r, 'FBM')!, s10)
  ok('y al precio del suelo el margen es el pedido', margenA(s10, 2.07, com, r, 'FBM', 'actual', 3.5)!.pct >= 10 && margenA(s10 - 0.01, 2.07, com, r, 'FBM', 'actual', 3.5)!.pct < 10)
  const g5 = precioParaGanancia(5, 2.07, com, r, 'FBM', 3.5)!
  ok('ganancia en euros con el envío del comprador', margenA(g5, 2.07, com, r, 'FBM', 'actual', 3.5)!.importe >= 5 && margenA(g5 - 0.05, 2.07, com, r, 'FBM', 'actual', 3.5)!.importe < 5, g5)
  const lim = limites(P({ coste: 2.07 }), L({ canalNuestro: 'FBM', envioNuestro: 3.5 }), com, { ...r, margenMinPct: 10 })
  ok('limites() usa el envío de nuestra oferta', lim.suelo === s10, lim)
}

console.log('\nBlindaje: datos que no cuadran (8 dic 2026)')
{
  // COGS por pack: 48 € de coste en un producto que se vende a 22 → suelo ~60, un 170 % por encima: no se sube a lo loco
  const caro = decidir(P({ coste: 48 }), L(), COM, R, T)
  ok('suelo muy por encima del mercado → no se toca y lo dice', caro.accion === 'mantener' && caro.precio === null && /mercado/.test(caro.dudoso ?? ''), caro.motivo)
  // Por debajo del suelo pero dentro de lo razonable (coste algo más alto): sí se corrige al suelo
  const corrige = decidir(P({ coste: 10 }), L({ precioNuestro: 20, precioBuybox: 20.5 }), COM, R, T)
  ok('suelo un poco por encima → se sube al suelo como siempre', corrige.accion === 'subir' && !corrige.dudoso, corrige.motivo)
  const cent = decidir(P({ coste: 0.3 }), L(), COM, R, T)
  ok('coste de 0,30 en un producto de 22 € → dudoso (¿céntimos?)', cent.precio === null && /coste/.test(cent.dudoso ?? ''), cent.motivo)
  const com = decidir(P(), L(), { ...COM, refPct: 0.9 }, R, T)
  ok('comisión del 90 % → dudosa', com.precio === null && (/comisión/.test(com.dudoso ?? '') || /Sin suelo/.test(com.motivo)), com.motivo)
  const com2 = decidir(P(), L(), { ...COM, refPct: 0.01 }, R, T)
  ok('comisión del 1 % → dudosa', com2.precio === null && /comisión/.test(com2.dudoso ?? ''), com2.motivo)
  const fba0 = decidir(P(), L(), { ...COM, fba: 0 }, R, T)
  ok('FBA con tarifa 0 → dudoso', fba0.precio === null && /tarifa FBA/.test(fba0.dudoso ?? ''), fba0.motivo)
  ok('suelo a mano: manda la persona aunque el coste sea raro', datoDudoso(P({ coste: 0.3, sueloAuto: false, suelo: 15 }), L(), COM, R, { suelo: 15, sueloAuto: false }) === null)
  const normal = decidir(P(), L(), COM, R, T)
  ok('con datos normales sigue bajando para ganar', normal.accion === 'bajar' && !normal.dudoso, normal.motivo)
}

console.log('\n=== Con la Buy Box, tres semanas seguidas: la subida tiene fin (8 dic 2026: antes, sin rivales, de 20 a 324 € en 4 días) ===')
{
  // Simula 2.000 lecturas cada 15 min con la Buy Box nuestra y apunta el precio, el máximo de cada día y el mínimo de cada día
  const tresSemanas = (o: { rivales?: Array<{ p: number; c: 'FBA' | 'FBM' }>; foep?: number | null; techo?: number | null }) => {
    let precio = 20, cambiadoAt: number | null = null, subidoAt: number | null = null, max30 = 20
    let ahora = Date.parse('2026-12-01T00:00:00Z'), dia = '', minHoy: number | null = null, peorSubidaDia = 0
    for (let i = 0; i < 2000; i++) {
      const hoy = new Date(ahora).toISOString().slice(0, 10)
      if (hoy !== dia) { dia = hoy; minHoy = precio }
      const ofertas = [{ v: 'YO', p: precio, e: 0, c: 'FBA' as const, g: true, n: true }, ...(o.rivales ?? []).map((r, k) => ({ v: `R${k}`, p: r.p, e: 0, c: r.c, g: false, n: false }))]
      const d = decidir(P({ techoAuto: o.techo == null, techo: o.techo ?? null }), L({ precioNuestro: precio, buybox: 'nuestra', precioBuybox: precio, vendedorBuybox: 'YO', ofertas, foep: o.foep ?? null, buyboxMax30: max30, stock: 50 }), COM, R, { ahora, cambiadoAt, subidoAt, bajadasHoy: 0, precioMaxHoy: null, precioMinHoy: minHoy })
      if (d.precio != null && d.accion !== 'mantener') { precio = d.precio; cambiadoAt = ahora; if (d.accion === 'subir') subidoAt = ahora }
      max30 = Math.max(max30, precio)
      if (minHoy != null) { minHoy = Math.min(minHoy, precio); peorSubidaDia = Math.max(peorSubidaDia, precio / minHoy - 1) }
      ahora += 15 * 60_000
    }
    return { precio, peorSubidaDia }
  }
  const solo = tresSemanas({})
  ok('nadie más vende: no sube solo', solo.precio === 20, solo)
  const debajo = tresSemanas({ rivales: [{ p: 18, c: 'FBM' }] })
  ok('un rival FBM a 18 que no gana: como mucho un 25 % por encima de él (22,50)', debajo.precio <= 22.5 && debajo.precio > 20, debajo)
  const encima = tresSemanas({ rivales: [{ p: 25, c: 'FBA' }] })
  ok('un rival a 25: se queda justo por debajo', encima.precio < 25 && encima.precio >= 24.9, encima)
  const foep = tresSemanas({ foep: 23 })
  ok('sin rivales pero Amazon dice que se mantiene hasta 23: hasta ahí', foep.precio <= 23 && foep.precio > 22, foep)
  const aMano = tresSemanas({ techo: 30 })
  ok('con un techo puesto a mano: sube hasta él, nunca más', aMano.precio <= 30 && aMano.precio > 29, aMano)
  ok('… y ningún día sube más de un 10 % sobre su mínimo', aMano.peorSubidaDia <= 0.1 + 1e-9, aMano)
}

console.log('\n=== Reparto de la Buy Box (8 dic 2026: ShoesF la turnaba con un repricer un 1–2 % más barato) ===')
{
  // Sin ella: nosotros a 22, el que la tiene a 21,50 (un 2,3 % más barato). Hoy, a 22 todo el día, ha sido nuestra en 5 de 10 lecturas
  const sinElla = (o: Partial<Lectura> = {}) => L({ precioBuybox: 21.5, ofertas: [{ v: 'YO', p: 22, e: 0, c: 'FBA', g: false, n: true }, { v: 'RIVAL', p: 21.5, e: 0, c: 'FBA', g: true, n: false }], stock: 30, ...o })
  const TR = { ...T, lecturasHoy: 10, ganadasHoy: 5, precioMinHoy: 22, precioMaxHoy: 22, buyboxEstadoDesde: AHORA - 30 * 60_000 }
  const r = decidir(P(), sinElla(), COM, R, TR)
  ok('repartida (50 %) y el otro solo un 2,3 % más barato: no se baja', r.accion === 'mantener' && /se reparte/.test(r.motivo) && /5 de 10/.test(r.motivo), r.motivo)
  ok('… y sin esos datos, como siempre: baja a 21,49', decidir(P(), sinElla(), COM, R, T).precio === 21.49)
  ok('con poca cuota hoy (2 de 10): baja', decidir(P(), sinElla(), COM, R, { ...TR, ganadasHoy: 2 }).accion === 'bajar')
  ok('si el otro está claramente más barato (20,50, un 6,8 %): baja', decidir(P(), sinElla({ precioBuybox: 20.5, ofertas: [{ v: 'YO', p: 22, e: 0, c: 'FBA', g: false, n: true }, { v: 'RIVAL', p: 20.5, e: 0, c: 'FBA', g: true, n: false }] }), COM, R, TR).accion === 'bajar')
  ok('si hoy ha cambiado de precio, la cuota no vale: baja', decidir(P(), sinElla(), COM, R, { ...TR, precioMaxHoy: 23 }).accion === 'bajar')
  ok('si el otro la lleva 4 h seguidas, ya no es reparto: baja', decidir(P(), sinElla(), COM, R, { ...TR, buyboxEstadoDesde: AHORA - 4 * 3_600_000 }).accion === 'bajar')
  ok('con 3 lecturas no hay base: baja', decidir(P(), sinElla(), COM, R, { ...TR, lecturasHoy: 3, ganadasHoy: 2 }).accion === 'bajar')
  ok('«Agresiva» quiere la Buy Box entera: baja', decidir(P({ estrategia: 'agresiva' }), sinElla(), COM, R, TR).accion === 'bajar')
  ok('«Proteger margen» tampoco entra en la guerra', decidir(P({ estrategia: 'margen', coste: 6 }), sinElla(), COM, R, TR).accion === 'mantener')
  // Con ella: nosotros a 22 con la Buy Box y un rival a 21,50 por debajo. Hoy, nuestra en 5 de 10
  const conElla = (rival: number, o: Partial<Lectura> = {}) => L({ buybox: 'nuestra', precioBuybox: 22, vendedorBuybox: 'YO', ofertas: [{ v: 'YO', p: 22, e: 0, c: 'FBA', g: true, n: true }, { v: 'RIVAL', p: rival, e: 0, c: 'FBA', g: false, n: false }], stock: 30, ...o })
  const s1 = decidir(P(), conElla(21.5), COM, R, TR)
  ok('a ratos (50 %) con un rival más barato: no se sube', s1.accion === 'mantener' && /a ratos/.test(s1.motivo), s1.motivo)
  ok('… sin esos datos, como siempre: sube un paso', decidir(P(), conElla(21.5), COM, R, T).accion === 'subir')
  ok('casi siempre nuestra (9 de 10): sube', decidir(P(), conElla(21.5), COM, R, { ...TR, ganadasHoy: 9 }).accion === 'subir')
  ok('a ratos pero nadie más barato: sube', decidir(P(), conElla(23), COM, R, TR).accion === 'subir')
  ok('a ratos, pero Amazon dice (FOEP 23) que se mantiene más arriba: sube', decidir(P(), conElla(21.5, { foep: 23 }), COM, R, TR).accion === 'subir')
}

console.log('\n=== Subir, perderla y volver a subir (10 dic 2026, Shoplamp) ===')
{
  // Con la Buy Box a 22 y el siguiente rival a 23: sin más, sube un paso
  const conElla = (o: Partial<Lectura> = {}) => L({ buybox: 'nuestra', precioBuybox: 22, vendedorBuybox: 'YO', ofertas: [{ v: 'YO', p: 22, e: 0, c: 'FBA', g: true, n: true }, { v: 'RIVAL', p: 23, e: 0, c: 'FBA', g: false, n: false }], ...o })
  ok('sin nada más: sube', decidir(P(), conElla(), COM, R, T).accion === 'subir')
  const perdida = decidir(P(), conElla(), COM, R, { ...T, subidaPerdida: 22.44 })
  ok('hoy ya la perdimos al subir a 22,44: no sube hasta mañana', perdida.accion === 'mantener' && /no se vuelve a subir hasta mañana/.test(perdida.motivo), perdida.motivo)
  ok('… si la tenemos a ese precio o más (el rival ha subido), lo de antes no vale: sube', decidir(P(), conElla({ precioNuestro: 22.5, precioBuybox: 22.5 }), COM, R, { ...T, subidaPerdida: 22.44 }).accion === 'subir')
  ok('… y sin la Buy Box sigue bajando para recuperarla', decidir(P(), L(), COM, R, { ...T, subidaPerdida: 22.44 }).accion === 'bajar')
  const foepIgual = decidir(P(), conElla({ foep: 22 }), COM, R, T)
  ok('FOEP igual a nuestro precio con la Buy Box: no sube', foepIgual.accion === 'mantener' && /nos la mantiene hasta 22\.00/.test(foepIgual.motivo), foepIgual.motivo)
  ok('FOEP por debajo con la Buy Box: no sube', decidir(P(), conElla({ foep: 21.5 }), COM, R, T).accion === 'mantener')
  ok('FOEP de hace horas: no cuenta para esto', decidir(P(), conElla({ foep: 21.5, foepViejo: true }), COM, R, T).accion === 'subir')
  const foepArriba = decidir(P(), conElla({ foep: 22.3 }), COM, R, T)
  ok('FOEP por encima: sube hasta él', foepArriba.accion === 'subir' && foepArriba.precio === 22.3, foepArriba)
}

console.log('\n=== Varias ofertas nuestras en el mismo producto (8 dic 2026) ===')
{
  const amb = decidir(P(), L({ propiaAmbigua: true }), COM, R, T)
  ok('sin saber cuál es la nuestra: no se toca', amb.accion === 'mantener' && amb.precio === null && /varias ofertas nuestras/.test(amb.motivo), amb.motivo)
  const otra = decidir(P(), L({ otraPropiaGana: true, buybox: 'nuestra' }), COM, R, T)
  ok('la Buy Box es de otra oferta nuestra: ni sube ni baja', otra.accion === 'mantener' && otra.precio === null && /otra oferta nuestra/.test(otra.motivo), otra.motivo)
  const hermano = decidir(P(), L({ llevaOtroSku: 'B-123' }), COM, R, T)
  ok('lo lleva otro SKU nuestro: no se toca, y dice cuál', hermano.accion === 'mantener' && hermano.precio === null && /B-123/.test(hermano.motivo), hermano.motivo)
  ok('… ni para corregirlo al suelo', decidir(P(), L({ llevaOtroSku: 'B-123', precioNuestro: 5 }), COM, R, T).accion === 'mantener')
  // 050005188 en Alemania (10 dic 2026): precio del catálogo, 10 cent por debajo de la Buy Box, pero la oferta no está a la venta
  const noVenta = L({ hayOferta: false, precioNuestro: 69.88, precioBuybox: 69.98, canalNuestro: 'FBM', canalBuybox: 'FBM', ofertas: [{ v: 'RIVAL', p: 69.98, e: 0, c: 'FBM', g: true, n: false }], precioOrigen: 'listing' })
  const nv = decidir(P(), noVenta, COM, R, T)
  ok('oferta que no está a la venta: no se baja, y dice por qué', nv.accion === 'mantener' && /no está a la venta/.test(nv.motivo), nv.motivo)
  ok('… «para ganar» lo dice también (no «ya somos más baratos»)', precioParaGanar(noVenta, R).como === 'no_es_precio' && /no está a la venta/.test(precioParaGanar(noVenta, R).texto))
}

console.log('\n=== Barrera final antes de escribir (8 dic 2026) ===')
{
  const R2 = { maxCambioPct: 15, pasoSubidaPct: 3 }
  const lim: { suelo: number | null; techo: number | null; sueloAuto: boolean; techoAuto: boolean; sueloMotivo: string | null } = { suelo: 10, techo: 30, sueloAuto: true, techoAuto: true, sueloMotivo: null }
  const lec: { precioNuestro: number | null; envioNuestro: number | null; precioBuybox: number | null; envioBuybox: number | null } = { precioNuestro: 20, envioNuestro: 0, precioBuybox: 19, envioBuybox: 0 }
  const b = (accion: 'bajar' | 'subir' | 'mantener', precio: number | null, l = lec, li = lim, mon?: { lectura: string | null; pais: string }) => barreraEscritura({ accion, precio, limites: li }, l, R2, mon)
  ok('una bajada normal pasa', b('bajar', 18.99) === null)
  ok('una subida de un paso pasa', b('subir', 20.6) === null)
  ok('mantener no se mira', b('mantener', null) === null)
  ok('NaN, 0 o negativo: no', b('bajar', NaN) != null && b('bajar', 0) != null && b('bajar', -5) != null)
  ok('tres decimales: no', /decimales/.test(b('bajar', 18.995) ?? ''))
  ok('por debajo del suelo: no', /suelo/.test(b('bajar', 9.5, { ...lec, precioNuestro: 10.5 }) ?? ''))
  ok('por encima del techo: no', /techo/.test(b('subir', 31) ?? ''))
  ok('sin suelo: no', /suelo o el techo/.test(b('bajar', 18.99, lec, { ...lim, suelo: null }) ?? ''))
  ok('suelo por encima del techo: no', /por encima del techo/.test(b('subir', 25, lec, { ...lim, suelo: 26, techo: 24 }) ?? ''))
  ok('«bajar» que sube: no', /no baja/.test(b('bajar', 21) ?? ''))
  ok('«subir» que baja: no', /no sube/.test(b('subir', 19) ?? ''))
  ok('salto del 25 % de golpe: no', /salto/.test(b('bajar', 15) ?? ''))
  ok('corregir al suelo desde muy abajo sí (va a sitio seguro)', b('subir', 10, { ...lec, precioNuestro: 4 }) === null)
  ok('corregir al techo desde muy arriba sí', b('bajar', 30, { ...lec, precioNuestro: 99 }) === null)
  ok('bajar a menos de la mitad de la Buy Box: no', /mitad/.test(b('bajar', 17, { ...lec, precioBuybox: 40 }, { ...lim, suelo: 5, techo: 60 }) ?? ''))
  ok('la mitad se mira puesto en casa (con nuestro envío caro sí pasa)', b('bajar', 17, { ...lec, envioNuestro: 6, precioBuybox: 40 }, { ...lim, suelo: 5, techo: 60 }) === null)
  ok('moneda distinta a la del país: no', /devuelto los precios en GBP/.test(b('bajar', 18.99, lec, lim, { lectura: 'GBP', pais: 'EUR' }) ?? ''))
  ok('misma moneda: sí', b('bajar', 18.99, lec, lim, { lectura: 'EUR', pais: 'EUR' }) === null)
  ok('sin precio de ahora: no', /precio de ahora/.test(b('bajar', 18.99, { ...lec, precioNuestro: null }) ?? ''))
}

console.log('\nFOEP: vigencia, FOEP de hace horas, «no puede ser la destacada» y FBM (8 dic 2026)')
{
  const h = 3_600_000
  ok('sin FOEP o sin fecha: nada', foepVigente(null, AHORA, AHORA, true).foep === null && foepVigente(20, null, AHORA, true).foep === null)
  ok('de hace 10 min: vale para todo', JSON.stringify(foepVigente(20, AHORA - 10 * 60_000, AHORA, true)) === JSON.stringify({ foep: 20, viejo: false }))
  ok('de hace 2 h en un dinámico: no vale (no mueve precios con datos viejos)', foepVigente(20, AHORA - 2 * h, AHORA, true).foep === null)
  ok('de hace 2 h sin dinámico: vale para analizar, marcado como viejo', JSON.stringify(foepVigente(20, AHORA - 2 * h, AHORA, false)) === JSON.stringify({ foep: 20, viejo: true }))
  ok('de hace 9 h: ya no vale para nada', foepVigente(20, AHORA - 9 * h, AHORA, false).foep === null)
  ok('con fecha del futuro: no se fía', foepVigente(20, AHORA + h, AHORA, false).foep === null)
  ok('FOEP 0 o negativo: nada', foepVigente(0, AHORA, AHORA, false).foep === null && foepVigente(-3, AHORA, AHORA, false).foep === null)
  ok('la vigencia larga cubre la espera entre lecturas (6 h < 8 h) y la corta la de los dinámicos (30 < 45 min)', FOEP_VIGENCIA.pedirRestoMs < FOEP_VIGENCIA.restoMs && FOEP_VIGENCIA.pedirDinamicoMs < FOEP_VIGENCIA.dinamicoMs)

  // Rival a 21: la estimación dice 20,99
  const viejoAlto = precioParaGanar(L({ foep: 21.5, foepViejo: true }), R)
  ok('FOEP viejo más caro que lo de ahora: manda lo de ahora (20,99)', viejoAlto.precio === 20.99 && viejoAlto.como === 'estimado', viejoAlto)
  const viejoBajo = precioParaGanar(L({ foep: 20.4, foepViejo: true }), R)
  ok('FOEP viejo más barato: manda Amazon, y lo dice («hace unas horas»)', viejoBajo.precio === 20.4 && viejoBajo.como === 'foep' && /hace unas horas/.test(viejoBajo.texto), viejoBajo)
  const reciente = precioParaGanar(L({ foep: 21.5 }), R)
  ok('FOEP reciente: manda Amazon aunque sea más caro que la estimación', reciente.precio === 21.5 && reciente.como === 'foep', reciente)
  const viejoNoEsPrecio = precioParaGanar(L({ precioNuestro: 20, foep: 19.5, foepViejo: true }), R)
  ok('FOEP viejo y ya somos los más baratos: el FOEP dice cuánto bajar', viejoNoEsPrecio.precio === 19.5 && viejoNoEsPrecio.como === 'foep', viejoNoEsPrecio)

  const noEleg = precioParaGanar(L({ foepNoElegible: true }), R)
  ok('Amazon dice que no puede ser la destacada: sin precio para ganar', noEleg.precio === null && noEleg.como === 'no_es_precio' && /no puede ser la destacada/.test(noEleg.texto), noEleg)
  const dNoEleg = decidir(P(), L({ foepNoElegible: true }), COM, R, T)
  ok('… y el motor no baja', dNoEleg.accion === 'mantener', dNoEleg)
  ok('… pero con la Buy Box nuestra no cambia nada', precioParaGanar(L({ buybox: 'nuestra', foepNoElegible: true }), R).como === 'la_tenemos')

  // Todos los rivales con Prime: sin FOEP, FBM «no puede ganar»; con el FOEP de nuestra oferta FBM, sí
  const fbm = (o: Partial<Lectura> = {}) => L({ canalNuestro: 'FBM', precioNuestro: 26, envioNuestro: 0, precioBuybox: 25, canalBuybox: 'FBA', ofertas: [{ v: 'YO', p: 26, e: 0, c: 'FBM', g: false, n: true }, { v: 'RIVAL', p: 25, e: 0, c: 'FBA', g: true, n: false }], ...o })
  const rCanal = { ...R, envioFbm: 1 }
  const sinFoep = compararCanales(fbm(), precioParaGanar(fbm(), rCanal), P(), COM, rCanal)
  ok('rivales con Prime y sin FOEP: FBM no puede ganar', sinFoep.fbmPuedeGanar === false, sinFoep)
  const conFoep = compararCanales(fbm({ foep: 24.9 }), precioParaGanar(fbm({ foep: 24.9 }), rCanal), P(), COM, rCanal)
  ok('con el FOEP de nuestra oferta FBM: sí puede (lo dice Amazon)', conFoep.fbmPuedeGanar === true, conFoep)
  ok('… y si FBM deja más, lo dice con el precio de Amazon', conFoep.mejor !== 'FBM' || /Amazon dice que por FBM se gana a 24\.90/.test(conFoep.texto), conFoep)
  const foepDeFba = compararCanales(L({ foep: 20.5 }), precioParaGanar(L({ foep: 20.5 }), R), P(), COM, R)
  ok('el FOEP de una oferta FBA no dice nada de FBM', foepDeFba.fbmPuedeGanar === false, foepDeFba)
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien')
if (fallos) process.exit(1)

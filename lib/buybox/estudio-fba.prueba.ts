/**
 * Pruebas del estudio «Mándalo a FBA» (lib/buybox/estudio-fba.ts) y de la puesta en marcha (lib/buybox/puesta-en-marcha.ts).
 * `npx tsx lib/buybox/estudio-fba.prueba.ts`
 */
import { REGLAS_POR_DEFECTO, type Oferta, type Reglas } from './motor'
import { conversionDe, conversionDeCuenta, cuotaConFba, estudiarFba, precioParaGanarConFba, type EntradaEstudio } from './estudio-fba'
import { ajustesDePerfil, motivoNoApto, perfilActual, PERFILES, revisarCuenta, seEnciende } from './puesta-en-marcha'
import { filaDeKeepa, tocaPedir } from './fuentes-fba'
import type { ConfigUI, FilaBB } from './tipos-ui'

let fallos = 0
const ok = (n: string, bien: boolean, d: unknown = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien ? '' : ` -> ${JSON.stringify(d)}`}`)
}

const R: Reglas = { ...REGLAS_POR_DEFECTO, ivaPct: 21, envioFbm: 4, tasaDigital: 0.03 }
const yo = (p: number): Oferta => ({ v: 'YO', p, e: 0, c: 'FBM', g: false, n: true })
const rival = (v: string, p: number, c: 'FBA' | 'FBM' = 'FBA', g = false): Oferta => ({ v, p, e: 0, c, g, n: false })
const E = (o: Partial<EntradaEstudio> = {}): EntradaEstudio => ({
  precioNuestro: 74.34, envioNuestro: 0, stock: 20, coste: 30, com: { refPct: 0.15, fba: null, fbaSiFba: 4.8, otras: 0 }, reglas: R,
  producto: { margenMinPct: null, margenMinEur: null }, buybox: 'de_otro', precioBuybox: 69.85, envioBuybox: 0, canalBuybox: 'FBA', vendedorBuybox: 'RIVAL',
  ofertas: [yo(74.34), rival('RIVAL', 69.85, 'FBA', true)], amazonVende: 'no', vendedoresAmazon: ['A1AT7YVPFBWXBL'], cuotaLecturas: 0,
  trafico: { dias: 30, visitas: 300, sesiones: 240, buyboxPct: 0, unidades: 0 }, mercado: null, rivales: new Map(), conversionCuenta: 0.05, costeLlevar: 0, coberturaDias: 45,
  ...o,
})

console.log('\nA qué precio se gana con FBA')
{
  ok('un céntimo por debajo de la Prime más barata', precioParaGanarConFba(E()).precio === 69.84)
  const sinPrime = precioParaGanarConFba(E({ canalBuybox: 'FBM', ofertas: [yo(74.34), rival('R', 60, 'FBM', true)], precioBuybox: 60, envioBuybox: 3.5 }))
  ok('si la tiene un FBM, a su precio puesto en casa (−0,01)', sinPrime.precio === 63.49, sinPrime)
  ok('sin rivales, tu precio', precioParaGanarConFba(E({ ofertas: [yo(74.34)], precioBuybox: null, canalBuybox: null })).precio === 74.34)
}

console.log('\nQué parte de la Buy Box')
{
  ok('sin otras Prime (la tiene un FBM) → 85 %', Math.abs(cuotaConFba(E({ ofertas: [yo(74.34), rival('R', 60, 'FBM', true)] }), 63.49).cuota - 0.85) < 1e-9)
  ok('un céntimo por debajo de la única Prime → ~63 %', Math.abs(cuotaConFba(E(), 69.84).cuota - 0.85 / 1.35) < 1e-9)
  ok('con dos Prime a menos de un 2 % → la mitad', Math.abs(cuotaConFba(E({ ofertas: [yo(74.34), rival('A', 69.85), rival('B', 70.5)] }), 69.84).cuota - 0.5) < 1e-9)
  ok('una Prime lejos no cuenta', Math.abs(cuotaConFba(E({ ofertas: [yo(74.34), rival('A', 69.85), rival('B', 80)] }), 69.84).cuota - 0.85 / 1.35) < 1e-9)
  const amz = cuotaConFba(E({ ofertas: [yo(74.34), rival('A1AT7YVPFBWXBL', 69.85)] }), 69.84)
  ok('si vende Amazon, casi nada', amz.cuota < 0.1 && /Amazon/.test(amz.riesgos[0] ?? ''), amz)
  const rep = cuotaConFba(E({ ofertas: [yo(74.34), rival('RIVAL', 72)], rivales: new Map([['RIVAL', { reacciones: 5, buyboxPct: 60 }]]) }), 69.84)
  ok('un rival con repricer → como mucho la mitad', rep.cuota <= 0.5 && /repricer/.test(rep.riesgos.join()), rep)
  const poco = cuotaConFba(E({ mercado: { ventasMes: null, caidas30: 4, cuotaFba30: 20, amazonVende: false } }), 69.84)
  ok('si las FBA casi no se la llevan (Keepa 20 %) → se rebaja', poco.cuota < 0.6 && /30 días/.test(poco.riesgos.join()), poco)
}

console.log('\nConversión')
{
  ok('la propia: 10 uds en 200 visitas con la Buy Box → 5 %', conversionDe({ dias: 30, visitas: 400, sesiones: 300, buyboxPct: 50, unidades: 10 }) === 0.05)
  ok('poca muestra → null', conversionDe({ dias: 30, visitas: 400, sesiones: 300, buyboxPct: 50, unidades: 2 }) === null)
  ok('sin Buy Box → null', conversionDe({ dias: 30, visitas: 400, sesiones: 300, buyboxPct: 0, unidades: 10 }) === null)
  const t = (u: number) => ({ dias: 30, visitas: 1000, sesiones: 800, buyboxPct: 100, unidades: u })
  ok('la de la cuenta es la mediana', conversionDeCuenta([t(30), t(50), t(80)]) === 0.05)
  ok('con menos de 3, null', conversionDeCuenta([t(30), t(50)]) === null)
}

console.log('\nEl estudio entero')
{
  const a = estudiarFba(E())
  ok('rival FBA a 69,85, coste 30, 300 visitas → «manda»', a.veredicto === 'manda', a)
  ok('precio de ganar 69,84 y suelo por debajo', a.precioFba === 69.84 && a.sueloFba != null && a.sueloFba < 69.84, a)
  ok('~15 uds/mes del listing × 63 % ≈ 9,4 uds', Math.abs(a.udsMesFba - 15 * 0.85 / 1.35) < 0.01, a.udsMesFba)
  ok('ganancia = uds × margen FBA', Math.abs(a.gananciaMesFba - a.udsMesFba * (a.margenFbaUd ?? 0)) < 0.05, a)
  ok('manda lo de 45 días (15)', a.mandar === 15, a.mandar)
  ok('las razones dicen las visitas y lo que te llevarías', a.razones.some((r) => /300 visitas/.test(r)) && a.razones.some((r) => /Te llevarías/.test(r)), a.razones)
  ok('avisa de que no cuenta el transporte a Amazon', a.riesgos.some((r) => /llevarlo a Amazon/.test(r)), a.riesgos)

  const caro = estudiarFba(E({ coste: 55 }))
  ok('si el suelo con FBA queda por encima del precio de ganar → «no compensa»', caro.veredicto === 'no_compensa' && /suelo con FBA/.test(caro.razones[0]), caro.razones)
  ok('sin coste → «faltan datos»', estudiarFba(E({ coste: null })).veredicto === 'sin_datos')
  ok('sin tarifa FBA → «faltan datos»', estudiarFba(E({ com: { refPct: 0.15, fba: null, fbaSiFba: null, otras: 0 } })).veredicto === 'sin_datos')
  ok('sin stock → «faltan datos»', estudiarFba(E({ stock: 0 })).veredicto === 'sin_datos')
  const amz = estudiarFba(E({ ofertas: [yo(74.34), rival('A1AT7YVPFBWXBL', 69.85, 'FBA', true)], vendedorBuybox: 'A1AT7YVPFBWXBL' }))
  ok('con Amazon vendiendo → «no compensa»', amz.veredicto === 'no_compensa', amz)
  const poco = estudiarFba(E({ stock: 2 }))
  ok('con 2 en el almacén manda 2 y lo dice', poco.mandar === 2 && poco.riesgos.some((r) => /Solo tienes 2/.test(r)), poco)
  ok('con poco stock: lo del envío son esas 2 unidades, y lo marca', poco.limitadoPorStock && Math.abs(poco.gananciaEnvio - 2 * (poco.margenFbaUd ?? 0)) < 0.02 && poco.gananciaEnvio < poco.gananciaMesFba, poco)
  ok('dice en cuántos días se vende el envío', a.diasEnVender != null && a.diasEnVender > 0 && a.razones.some((r) => /Este envío/.test(r)), a.razones)
  ok('sin stock de sobra no se marca limitado', !a.limitadoPorStock, a)
  const keepa = estudiarFba(E({ mercado: { ventasMes: 100, caidas30: 40, cuotaFba30: 90, amazonVende: false } }))
  ok('Amazon dice 100+ comprados → la demanda es al menos eso', keepa.demandaMes === 100 && keepa.demandaFuente === 'keepa_comprados', keepa)
  ok('con visitas y Keepa la confianza es alta', keepa.confianza === 'alta', keepa.confianza)
  const sinVisitas = estudiarFba(E({ trafico: null, mercado: null }))
  ok('sin visitas ni Keepa → «faltan datos»', sinVisitas.veredicto === 'sin_datos', sinVisitas)
  const soloKeepa = estudiarFba(E({ trafico: null, mercado: { ventasMes: null, caidas30: 12, cuotaFba30: null, amazonVende: false } }))
  ok('solo con las caídas del ranking de Keepa, sale el estudio con confianza media', soloKeepa.demandaFuente === 'keepa_ranking' && soloKeepa.confianza === 'media', soloKeepa)
  const hoyGano = estudiarFba(E({ buybox: 'nuestra', trafico: { dias: 30, visitas: 300, sesiones: 240, buyboxPct: 90, unidades: 13 }, ofertas: [yo(74.34), rival('R', 80)], precioBuybox: 74.34, canalBuybox: 'FBM' }))
  ok('si ya ganas por FBM casi siempre, FBA no compensa (o solo para probar)', hoyGano.veredicto !== 'manda', hoyGano)
  const llevar = estudiarFba(E({ costeLlevar: 1.5 }))
  ok('llevarlo a Amazon resta margen por unidad', (llevar.margenFbaUd ?? 0) < (a.margenFbaUd ?? 0) && !llevar.riesgos.some((r) => /llevarlo a Amazon/.test(r)), llevar)
}

console.log('\nPuesta en marcha')
{
  const cfg = { vigilar: true, modo: 'simulacion', margenMinPct: 10, margenMinEur: null, frenadoHasta: null, frenadoMotivo: null } as unknown as ConfigUI
  const F = (o: Partial<FilaBB>): FilaBB => ({ leidoAt: '2026-12-08T10:00:00Z', stock: 3, precio: 20, coste: 8, feeRefPct: 0.15, feeFba: null, canal: 'FBM', dudoso: null, dinamico: false, buybox: 'de_otro', precioGanar: 19, suelo: 15, margenGanar: 2, calc: { envioFbm: 3.6 }, error: null, ...o } as unknown as FilaBB)
  const filas = [F({}), F({ coste: null }), F({ stock: 0 }), F({ dudoso: 'raro' }), F({ dinamico: true, buybox: 'nuestra' }), F({ canal: 'FBA', feeFba: 0 })]
  const r = revisarCuenta({ config: cfg, mercados: ['A1RKKUPIHCS9HS'] }, filas)
  ok('aptos: con coste, comisiones, stock y nada raro', r.aptos === 2, r)
  ok('por encender: los aptos sin dinámico', r.porEncender === 1, r)
  ok('ganables con margen', r.ganablesConMargen === 1, r)
  ok('dice cuántos sin coste', r.pasos.find((p) => p.id === 'costes')?.n === 1, r.pasos)
  ok('listo para activar', r.listo && r.bloqueo == null, r)
  ok('sin vigilar no está listo', !revisarCuenta({ config: { ...cfg, vigilar: false }, mercados: [] }, filas).listo)
  const frenada = revisarCuenta({ config: { ...cfg, frenadoHasta: '2099-01-01T00:00:00Z', frenadoMotivo: 'x' }, mercados: ['A1RKKUPIHCS9HS'] }, filas)
  ok('con el freno echado no está listo', !frenada.listo && frenada.pasos.some((p) => p.id === 'freno'), frenada.bloqueo)
  ok('motivoNoApto: FBA sin tarifa', motivoNoApto(F({ canal: 'FBA', feeFba: null })) === 'sin tarifa FBA')
  ok('un perfil no toca los € mínimos de la cuenta', !('margenMinPct' in ajustesDePerfil('agresivo', { margenMinEur: 7 })))
  ok('sin € mínimos, el perfil pone su %', ajustesDePerfil('prudente', { margenMinEur: null }).margenMinPct === 15)
  ok('reconoce el perfil equilibrado', perfilActual({ ...cfg, ...PERFILES.equilibrado.ajustes } as ConfigUI) === 'equilibrado')
  const conManual = revisarCuenta({ config: cfg, mercados: ['A1RKKUPIHCS9HS'] }, [...filas, F({ dinamicoPor: 'persona' })])
  ok('lo apagado a mano no cuenta para encender', conManual.porEncender === 1 && conManual.apagadosAMano === 1, conManual)
  ok('«Activar» no enciende lo apagado a mano', !seEnciende(F({ dinamicoPor: 'persona' })) && seEnciende(F({})) && seEnciende(F({ dinamicoPor: 'auto' })))
  ok('«Activar» no enciende lo que no cuadra ni lo ya encendido', !seEnciende(F({ dudoso: 'x' })) && !seEnciende(F({ dinamico: true })))
}

console.log('\nFuentes: Keepa y el informe de Ventas y tráfico')
{
  const k = filaDeKeepa('A1RKKUPIHCS9HS', {
    asin: 'b0abc12345', monthlySold: 100, availabilityAmazon: -1,
    stats: { salesRankDrops30: 37, current: [null, null, null, 15234], totalOfferCount: 6, buyBoxIsAmazon: false,
      buyBoxStats: { R1: { percentageWon: 62.5, isFBA: true, avgPrice: 6990 }, R2: { percentageWon: 30, isFBA: false, avgPrice: 6500 }, R3: { percentageWon: 7.5, isFBA: true }, R4: { percentageWon: 0, isFBA: true } } },
  })
  ok('Keepa: ASIN en mayúsculas', k.asin === 'B0ABC12345', k.asin)
  ok('Keepa: «comprados el mes pasado», caídas y ranking', k.ventas_mes === 100 && k.caidas_30 === 37 && k.rango === 15234, k)
  ok('Keepa: la parte de la Buy Box que se llevaron las ofertas FBA', k.cuota_fba_30 === 70, k.cuota_fba_30)
  ok('Keepa: los que no la tuvieron no salen; ordenados y con su precio medio', (k.buybox_30 as Array<{ v: string; precio: number | null }>).map((x) => x.v).join() === 'R1,R2,R3' && (k.buybox_30 as Array<{ precio: number | null }>)[0].precio === 69.9, k.buybox_30)
  ok('Keepa: sin oferta de Amazon → Amazon no vende', k.amazon_vende === false, k.amazon_vende)
  ok('Keepa: con oferta de Amazon → vende', filaDeKeepa('X', { asin: 'B0ABC12345', availabilityAmazon: 0, stats: {} }).amazon_vende === true)
  ok('Keepa: sin nada, nulos (no ceros)', (() => { const v = filaDeKeepa('X', { asin: 'B0ABC12345' }); return v.ventas_mes === null && v.caidas_30 === null && v.cuota_fba_30 === null && v.amazon_vende === null })())
  const ahora = Date.parse('2026-12-08T12:00:00Z')
  const h = (n: number) => new Date(ahora - n * 3_600_000).toISOString()
  ok('tráfico: nunca pedido → se pide', tocaPedir(undefined, ahora))
  ok('tráfico: pedido y esperando → no se vuelve a pedir', !tocaPedir({ estado: 'pedido', pedido_at: h(1), leido_at: null, intentos: 0 }, ahora))
  ok('tráfico: leído hace 3 h → no toca', !tocaPedir({ estado: 'reposo', pedido_at: h(4), leido_at: h(3), intentos: 0 }, ahora))
  ok('tráfico: leído hace 21 h → toca', tocaPedir({ estado: 'reposo', pedido_at: h(22), leido_at: h(21), intentos: 0 }, ahora))
  ok('tráfico: error hace 2 h → espera', !tocaPedir({ estado: 'error', pedido_at: h(2), leido_at: null, intentos: 1 }, ahora))
  ok('tráfico: error hace 7 h → reintenta', tocaPedir({ estado: 'error', pedido_at: h(7), leido_at: null, intentos: 1 }, ahora))
  ok('tráfico: 6 errores seguidos → se deja', !tocaPedir({ estado: 'error', pedido_at: h(30), leido_at: null, intentos: 6 }, ahora))
}

console.log('\nPor FBM al precio que da Amazon (FOEP, 8 dic 2026)')
{
  const base = estudiarFba(E())
  ok('sin FOEP no hay alternativa por FBM', base.fbmAmazon == null && base.veredicto !== 'sin_datos', base.veredicto)
  // FOEP de nuestra FBM a 69: margen FBM a 69 con coste 30, 15 %, 4 € de envío: positivo
  const alt = estudiarFba(E({ foepFbm: 69 }))
  ok('con FOEP: sale la alternativa con su precio y su margen', alt.fbmAmazon != null && alt.fbmAmazon.precio === 69 && alt.fbmAmazon.margenUd > 0, alt.fbmAmazon)
  ok('… y FBA se compara contra ella (el extra baja)', alt.extraMes <= base.extraMes + 1e-9, { con: alt.extraMes, sin: base.extraMes })
  ok('… y lo explica', alt.razones.some((r) => /Amazon dice que por FBM/.test(r)), alt.razones)
  // FOEP alto (FBM deja más que FBA): no compensa mandarlo
  const mejorFbm = estudiarFba(E({ foepFbm: 73.5 }))
  ok('si por FBM deja más que con FBA: no compensa, y dice que baje el precio', mejorFbm.veredicto === 'no_compensa' && mejorFbm.razones.some((r) => /Mejor bajar el precio|no más que por FBM/.test(r)), { v: mejorFbm.veredicto, r: mejorFbm.razones })
  // FOEP por debajo del suelo con FBM (margen mínimo 40 %): no cuenta
  const bajoSuelo = estudiarFba(E({ foepFbm: 40, producto: { margenMinPct: 40, margenMinEur: null } }))
  ok('FOEP por debajo del suelo con FBM: no es alternativa', bajoSuelo.fbmAmazon == null, bajoSuelo.fbmAmazon)
  const sinMargen = estudiarFba(E({ foepFbm: 33 }))
  ok('FOEP sin margen: no es alternativa', sinMargen.fbmAmazon == null, sinMargen.fbmAmazon)
  ok('FOEP 0 o negativo: se ignora', estudiarFba(E({ foepFbm: 0 })).fbmAmazon == null && estudiarFba(E({ foepFbm: -5 })).fbmAmazon == null)
  const sinCoste = estudiarFba(E({ foepFbm: 69, coste: null }))
  ok('sin coste: no hay alternativa (ni estudio)', sinCoste.fbmAmazon == null)
  // Al azar: la alternativa nunca sube el extra ni pone un margen negativo
  let malos = 0
  for (let i = 0; i < 3000; i++) {
    const foep = 30 + ((i * 7919) % 6000) / 100
    const sin = estudiarFba(E({ stock: 1 + (i % 40) }))
    const con = estudiarFba(E({ stock: 1 + (i % 40), foepFbm: foep }))
    if (con.extraMes > sin.extraMes + 1e-6) malos++
    if (con.fbmAmazon && !(con.fbmAmazon.margenUd > 0)) malos++
    if (con.veredicto === 'manda' && sin.veredicto !== 'manda') malos++
  }
  ok('3.000 FOEP al azar: nunca hace FBA más atractivo de lo que era', malos === 0, malos)
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien')
if (fallos) process.exit(1)

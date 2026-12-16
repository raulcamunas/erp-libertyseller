/**
 * Pruebas del «Hoy» de Buy Box y de la vista de todas las cuentas (lib/buybox/hoy.ts).
 *   npx tsx lib/buybox/hoy.prueba.ts
 */
import { actividad, actividadPorDia, actividadPorHora, mapaDelCatalogo, serieDeBuyBox, tendencia, tramoDelMapa } from './hoy'
import { esGanable, esSinRemedio, pasaFiltro, TEXTO_FILTRO } from './decisiones'
import type { FilaBB } from './tipos-ui'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d: unknown = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || d === '' ? '' : ` -> ${JSON.stringify(d)}`}`)
}

/** Una fila de 20 € FBA en España, coste 8 (la misma de decisiones.prueba.ts) */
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

console.log('\n=== el mapa del catálogo: cada producto en un tramo ===')
{
  const nuestra = F()
  const ganable = F({ buybox: 'de_otro', precio: 20, precioGanar: 18, suelo: 15, margenGanar: 1.5, vendedorBuybox: 'OTRO' })
  const bajoSuelo = F({ buybox: 'de_otro', precio: 20, precioGanar: 12, suelo: 15, margenGanar: -1 })
  const noPrecio = F({ buybox: 'de_otro', precio: 20, precioGanar: 22, suelo: 15, margenGanar: 4 })
  const sinCoste = F({ buybox: 'de_otro', precio: 20, precioGanar: null, suelo: null, coste: null, margenGanar: null })
  const sinStock = F({ buybox: 'de_otro', stock: 0, precio: 20, precioGanar: 18, suelo: 15, margenGanar: 1 })
  const sinLeer = F({ buybox: null, leidoAt: null })
  const desconocido = F({ buybox: 'desconocido' })
  ok('la tenemos', tramoDelMapa(nuestra) === 'nuestra')
  ok('se gana bajando = esGanable', tramoDelMapa(ganable) === 'ganable' && esGanable(ganable))
  ok('bajo el suelo = esSinRemedio', tramoDelMapa(bajoSuelo) === 'sin_remedio' && esSinRemedio(bajoSuelo))
  ok('ya vamos más baratos: no es el precio', tramoDelMapa(noPrecio) === 'no_es_precio' && pasaFiltro(noPrecio, 'no_es_precio'))
  ok('sin coste', tramoDelMapa(sinCoste) === 'sin_coste')
  ok('sin stock no es ganable: va a «sin stock»', tramoDelMapa(sinStock) === 'sin_stock' && !esGanable(sinStock))
  ok('sin leer', tramoDelMapa(sinLeer) === 'sin_leer')
  ok('leída sin ninguna oferta: «Amazon no da ofertas»', tramoDelMapa(desconocido) === 'sin_ofertas')
  const sinPrecio = F({ buybox: 'nadie', precio: 20, precioGanar: null, precioBuybox: null })
  ok('la tiene otro, con coste y stock, sin precio para ganar', tramoDelMapa(sinPrecio) === 'sin_precio', tramoDelMapa(sinPrecio))
  const sueloSinStock = F({ buybox: 'de_otro', stock: 0, precio: 20, precioGanar: 12, suelo: 15, margenGanar: -1 })
  ok('bajo el suelo y sin stock: cuenta como bajo el suelo (su filtro no mira el stock)', tramoDelMapa(sueloSinStock) === 'sin_remedio')

  const todas = [nuestra, nuestra, ganable, bajoSuelo, noPrecio, sinCoste, sinStock, sinLeer, desconocido, sinPrecio, sueloSinStock]
  const m = mapaDelCatalogo(todas)
  ok('los tramos suman todo el catálogo', m.tramos.reduce((a, t) => a + t.n, 0) === todas.length && m.total === todas.length, m.tramos)
  ok('el % es de los leídos (2 de 10)', m.leidos === 10 && m.nuestras === 2 && m.pct === 20, m)
  ok('cada tramo con su filtro de Productos (menos «sin leer»)', m.tramos.every((t) => (t.id === 'sin_leer') === (t.filtro == null)))
  ok('en orden: primero «La tenemos»', m.tramos[0].id === 'nuestra' && m.tramos[m.tramos.length - 1].id === 'sin_leer')
  ok('cada tramo cuenta EXACTAMENTE lo que enseña su filtro al pulsarlo', m.tramos.every((t) => t.filtro == null || todas.filter((f) => pasaFiltro(f, t.filtro!)).length === t.n), m.tramos.map((t) => [t.id, t.n, t.filtro && todas.filter((f) => pasaFiltro(f, t.filtro!)).length]))
  ok('los filtros nuevos tienen nombre', ['mapa_sin_stock', 'mapa_sin_coste', 'mapa_sin_precio', 'sin_ofertas'].every((k) => Boolean(TEXTO_FILTRO[k as keyof typeof TEXTO_FILTRO])))
  const solo = mapaDelCatalogo([nuestra])
  ok('los tramos vacíos no salen', solo.tramos.length === 1 && solo.pct === 100)
  const ninguna = mapaDelCatalogo([ganable])
  ok('«La tenemos» sale aunque sea 0 (es la referencia)', ninguna.tramos[0].id === 'nuestra' && ninguna.tramos[0].n === 0 && ninguna.pct === 0)
  ok('sin lecturas: sin %', mapaDelCatalogo([sinLeer]).pct === null && mapaDelCatalogo([]).pct === null)
}

console.log('\n=== lo que ha hecho el motor: hora a hora y día a día ===')
{
  const ahora = Date.parse('2026-12-16T21:30:00Z') // 22:30 en España
  const ev = [
    { tipo: 'precio', at: '2026-12-16T21:10:00Z' },
    { tipo: 'precio', at: '2026-12-16T21:29:59Z' },
    { tipo: 'gana', at: '2026-12-16T20:59:00Z' },
    { tipo: 'pierde', at: '2026-12-16T00:05:00Z' },
    { tipo: 'fallo', at: '2026-12-15T22:00:00Z' }, // justo en el borde de las 24 h
    { tipo: 'precio', at: '2026-12-15T21:59:00Z' }, // fuera
    { tipo: 'precio', at: '2026-12-16T22:10:00Z' }, // del futuro: fuera
    { tipo: 'aviso', at: '2026-12-16T21:00:00Z' }, // no cuenta
    { tipo: 'simulado', at: '2026-12-16T21:05:00Z' }, // una cuenta en simulación: aparte
  ]
  const h = actividadPorHora(ev, ahora)
  ok('24 cubetas', h.length === 24)
  ok('la última es la hora en curso (22 h en España) con sus 2 precios', h[23].texto === '22' && h[23].precio === 2, h[23])
  ok('la anterior, la Buy Box ganada a las 21:59', h[22].gana === 1 && h[22].texto === '21', h[22])
  ok('la primera empieza hace 23 h (23 h de ayer)', h[0].texto === '23' && h[0].fallo === 1, h[0])
  ok('lo de antes y lo del futuro no cuentan', h.reduce((a, c) => a + c.precio + c.gana + c.pierde + c.fallo, 0) === 5)
  const a = actividad(ev, ahora)
  ok('los totales de 24 h', a.h24.precio === 2 && a.h24.gana === 1 && a.h24.pierde === 1 && a.h24.fallo === 1, a.h24)
  ok('los precios simulados van aparte (no se mandan a Amazon)', a.h24.simulado === 1 && h[23].simulado === 1 && h[23].precio === 2, a.h24)
  const d = actividadPorDia(ev, ahora)
  ok('7 días, el último hoy', d.length === 7 && d[6].clave === '2026-12-16', d.map((x) => x.clave))
  ok('el día en hora de España: las 00:05 UTC del 16 son el 16', d[6].pierde === 1 && d[6].gana === 1, d[6])
  ok('las 22:00 UTC del 15 son las 23:00 del 15 en España (UTC+1 en invierno)', d[5].fallo === 1 && d[5].precio === 1 && d[6].fallo === 0, d[5])
  const medianoche = actividadPorDia([{ tipo: 'gana', at: '2026-12-15T23:30:00Z' }], ahora)
  ok('y las 23:30 UTC del 15 ya son el 16', medianoche[6].gana === 1 && medianoche[5].gana === 0)
}

console.log('\n=== la tendencia del % de Buy Box ===')
{
  const p = (dia: string, pct: number, lecturas = 100) => ({ dia, lecturas, ganadas: Math.round(pct * lecturas / 100), pct })
  const serie = [p('2026-12-01', 35), p('2026-12-08', 38), p('2026-12-09', 40), p('2026-12-15', 44), p('2026-12-16', 46)]
  const t = tendencia(serie)
  ok('hoy, el último día', t.hoy === 46)
  ok('hace 7 días, el 9', t.hace7 === 40 && t.delta === 6, t)
  ok('la media del periodo', t.media === 40.6, t)
  const hueco = tendencia([p('2026-12-01', 30), p('2026-12-07', 32), p('2026-12-16', 40)])
  ok('si falta el día justo, el anterior más cercano', hueco.hace7 === 32 && hueco.delta === 8, hueco)
  ok('serie corta: sin comparación', tendencia([p('2026-12-15', 40), p('2026-12-16', 42)]).delta === null)
  ok('los días sin lecturas no cuentan', tendencia([p('2026-12-16', 0, 0)]).hoy === null)
  ok('sin serie', tendencia([]).hoy === null)
  const e = serieDeBuyBox([{ dia: '2026-12-16', lecturas: 100, ganadas: 40 }, { dia: '2026-12-16', lecturas: '50', ganadas: '35' }, { dia: '2026-12-15', lecturas: 10, ganadas: 1 }], false)
  ok('por lecturas (sin la 401): un punto por día sumando países', e.length === 2 && e[1].lecturas === 150 && e[1].pct === 50 && e[0].dia === '2026-12-15' && e[1].productos === undefined, e)
}

console.log('\n=== la curva por producto (migración 401) cuadra con el anillo ===')
{
  // Un día con 4 productos: uno nuestro todo el día (se lee 240 veces), tres perdidos (24 lecturas cada uno)
  const rpc = [{ dia: '2026-12-15', marketplace_id: 'ES', productos: 3, cuota: 1 }, { dia: '2026-12-15', marketplace_id: 'FR', productos: '1', cuota: '0.5' }]
  const p = serieDeBuyBox(rpc, true)
  ok('la media por producto: (1 + 0,5) / 4 = 37,5 %', p.length === 1 && p[0].pct === 37.5 && p[0].productos === 4 && p[0].lecturas === 4, p)
  const deHoy = [{ lecturas: 240, ganadas: 240 }, { lecturas: 24, ganadas: 0 }, { lecturas: 24, ganadas: 0 }, { lecturas: 24, ganadas: 0 }, { lecturas: 0, ganadas: 0 }]
  const conHoy = serieDeBuyBox(rpc, true, '2026-12-16', deHoy)
  ok('hoy, de los contadores de cada producto: 1 de 4 = 25 % (por lecturas habría salido 77 %)', conHoy.length === 2 && conHoy[1].dia === '2026-12-16' && conHoy[1].pct === 25 && conHoy[1].productos === 4, conHoy[1])
  const viejo = serieDeBuyBox([], false, '2026-12-16', deHoy)
  ok('sin la 401, hoy por lecturas como antes (77 %)', viejo[0].pct === 76.9 && viejo[0].productos === undefined, viejo[0])
  ok('un contador con más ganadas que lecturas no pasa del 100 %', serieDeBuyBox([], true, '2026-12-16', [{ lecturas: 2, ganadas: 3 }])[0].pct === 100)
  ok('sin lecturas hoy, no hay punto de hoy', serieDeBuyBox(rpc, true, '2026-12-16', [{ lecturas: 0, ganadas: 0 }]).length === 1)
  ok('la tendencia funciona igual con la serie por producto', tendencia(conHoy).hoy === 25 && tendencia(conHoy).delta === null)
}

console.log(fallos ? `\n${fallos} FALLOS de ${comprobaciones}` : `\nTODO BIEN (${comprobaciones} comprobaciones)`)
if (fallos) process.exit(1)

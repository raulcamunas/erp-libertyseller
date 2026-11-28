import { filaDe, ordenarFilas, pasaFiltroPlanificador, resumenPlanificador, tonoDeDias, tramoDe } from './planificador-vista'
import type { LineaPlan } from './plan-tipos'

let fallos = 0
const ok = (n: string, bien: boolean, d: unknown = '') => {
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien ? '' : ` -> ${JSON.stringify(d)}`}`)
}

const HOY = '2026-11-28'
const linea = (o: Partial<LineaPlan>): LineaPlan => ({
  sku: 'A', asin: 'B0A', fnsku: 'X0A', nombre: 'Producto A', modelo: null, talla: null, precio: 20, moneda: 'EUR',
  vendibles: 100, deCamino: 0, comprometido: 0, reservadas: 4, entranteSinRemesa: 0, dudoso: 0,
  ritmo: { base: 4, previsto: 4, factorEstacional: 1, perfilSemanal: null, origenPerfil: null, picoAnoPasado: null, r14: 4, r30: 4, r60: 4, r90: 4, diasConStock90: 90, ventas90: 360, ventas30: 120, ventas180: 720, tendencia: 'estable', confianza: 'alta', origen: 'sku' } as LineaPlan['ritmo'],
  ritmoPrevisto: 4, coberturaDias: 25, coberturaConLoQueViene: 25, fechaRotura: '2026-12-23', fechaPrimerHueco: null,
  aLaVentaObjetivo: null, salirAntesDe: '2026-12-01', decidirAntesDe: '2026-11-30', vaTarde: false, diasSinStockInevitables: 0,
  coberturaEfectiva: 25, necesidad: 120, tope: 500, cantidad: 120, caja: null, cajas: 10, eurosEnRiesgo: 300, eurosSiVaTarde: null,
  prioridad: 'urgente', fuera: null, avisos: [], adelantada: false, aLaVentaUrgente: null, porque: 'se agota el 23 dic', ajusteIa: null,
  ...o,
} as LineaPlan)

console.log('\nTramos (la regla de «Reponer»)')
ok('urgente con cantidad → ya', tramoDe(linea({})) === 'ya')
ok('este mes → pronto', tramoDe(linea({ prioridad: 'este_mes' })) === 'pronto')
ok('más adelante → no', tramoDe(linea({ prioridad: 'mas_adelante' })) === 'no')
ok('sin ventas → aparte', tramoDe(linea({ fuera: 'sin_ventas', cantidad: 0 })) === 'aparte')
ok('stock de sobra → no', tramoDe(linea({ fuera: 'stock_de_sobra', cantidad: 0 })) === 'no')

console.log('\nUna fila')
{
  const f = filaDe(linea({}), 5, HOY)
  ok('días para decidir: 2', f.diasParaDecidir === 2, f.diasParaDecidir)
  ok('dinero necesario 120 × 5', f.dineroNecesario === 600, f.dineroNecesario)
  ok('valor del inventario (100 + 4) × 5', f.valorInventario === 520, f.valorInventario)
  const sin = filaDe(linea({}), null, HOY)
  ok('sin coste → sin dinero', sin.dineroNecesario === null && sin.valorInventario === null)
  const tarde = filaDe(linea({ decidirAntesDe: '2026-11-25' }), 5, HOY)
  ok('decidir ya pasado → negativo', tarde.diasParaDecidir === -3, tarde.diasParaDecidir)
  const fuera = filaDe(linea({ fuera: 'stock_de_sobra', cantidad: 0 }), 5, HOY)
  ok('fuera del plan → no manda nada', fuera.cantidad === 0 && fuera.diasParaDecidir === null && fuera.dineroNecesario === null)
  ok('coste cero cuenta como desconocido', filaDe(linea({}), 0, HOY).coste === null)
}

console.log('\nResumen')
{
  const filas = [
    filaDe(linea({ sku: 'A' }), 5, HOY),
    filaDe(linea({ sku: 'B', prioridad: 'este_mes', cantidad: 50, eurosEnRiesgo: null, salirAntesDe: '2026-12-10', deCamino: 30, comprometido: 20 }), null, HOY),
    filaDe(linea({ sku: 'C', fuera: 'stock_de_sobra', cantidad: 0, vendibles: 400, reservadas: 0 }), 2, HOY),
  ]
  const r = resumenPlanificador(filas)
  ok('actuar: 2 referencias, 1 ya y 1 pronto', r.actuar.referencias === 2 && r.actuar.ya === 1 && r.actuar.pronto === 1, r.actuar)
  ok('actuar: 170 unidades', r.actuar.unidades === 170, r.actuar.unidades)
  ok('actuar: dinero solo de lo que tiene coste (600) y 1 sin coste', r.actuar.coste === 600 && r.actuar.sinCoste === 1, r.actuar)
  ok('actuar: ventas en riesgo 300', r.actuar.eurosEnRiesgo === 300, r.actuar.eurosEnRiesgo)
  ok('primera salida: 1 dic', r.actuar.primeraDecision === '2026-12-01', r.actuar.primeraDecision)
  ok('en Amazon: 104 + 104 + 400', r.enAmazon.unidades === 608, r.enAmazon.unidades)
  ok('en Amazon: ventas potenciales 608 × 20', r.enAmazon.ventas === 12160, r.enAmazon.ventas)
  ok('de camino 30, en preparación 20', r.deCamino.unidades === 30 && r.enPreparacion.unidades === 20)
}

console.log('\nOrden, filtros y colores')
{
  const filas = ordenarFilas([
    filaDe(linea({ sku: 'Z', fuera: 'sin_ventas', cantidad: 0 }), null, HOY),
    filaDe(linea({ sku: 'P', prioridad: 'este_mes' }), null, HOY),
    filaDe(linea({ sku: 'Y' }), null, HOY),
  ])
  ok('ya → pronto → aparte', filas.map((f) => f.sku).join('') === 'YPZ', filas.map((f) => f.sku))
  ok('filtro «hay que mandar» deja 2', filas.filter((f) => pasaFiltroPlanificador(f, 'actuar')).length === 2)
  ok('filtro «sin ventas» deja 1', filas.filter((f) => pasaFiltroPlanificador(f, 'parado')).length === 1)
  ok('colores', tonoDeDias(-2) === 'rojo' && tonoDeDias(10) === 'ambar' && tonoDeDias(30) === 'verde' && tonoDeDias(null) === 'gris')
  const plazo = { hastaLaVenta: 20, margen: 7 }
  ok('con el plazo: 14 d es rojo, 22 ámbar, 30 verde', tonoDeDias(14, plazo) === 'rojo' && tonoDeDias(22, plazo) === 'ambar' && tonoDeDias(30, plazo) === 'verde')
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien')
if (fallos) process.exit(1)

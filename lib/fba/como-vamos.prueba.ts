/* Cómo vamos (lib/fba/como-vamos.ts). npx tsx --tsconfig tsconfig.json lib/fba/como-vamos.prueba.ts */
import { comoVamos, cuentaParaDisponibilidad, notaDe, rumbo, tendenciaDePasadas, type EntradaComoVamos } from '@/lib/fba/como-vamos'
import type { EnCamino, RitmoSku } from '@/lib/fba/plan-tipos'

let fallos = 0
function ok(nombre: string, cond: boolean, ver?: unknown) {
  if (!cond) fallos++
  console.log(`${cond ? '  OK   ' : '  FALLA'} ${nombre}${cond || ver === undefined ? '' : ` -> ${JSON.stringify(ver)}`}`)
}

const ritmo = (r: Partial<RitmoSku>): RitmoSku => ({ base: 2, previsto: 3, diasConStock90: 90, ventas90: 180, ventas30: 60, ventas180: 360, serieDeStockFiable: true, origen: 'sku', ...r }) as RitmoSku
const linea = (sku: string, r: Partial<RitmoSku>, extra: Record<string, unknown> = {}) =>
  ({ sku, asin: null, nombre: sku, ritmo: ritmo(r), precio: 10, vendibles: 50, coberturaDias: 25, agotadoHasta: null, cantidad: 0, ...extra }) as EntradaComoVamos['lineas'][number]

const base: EntradaComoVamos = {
  hoy: '2026-12-16',
  lineas: [],
  enCamino: [],
  medidas: { transporteMediano: 7, recepcionP75: 0, enviosMedidos: 6 },
  plazo: { transporte: 10, recepcion: 3 },
  ajustes: { coberturaMaxima: 90 },
  resumen: { agotadosConVentas: 2, roturas14: 5, eurosEnRiesgo: 1200 },
  acierto: null,
}

console.log('\n=== qué cuenta para la disponibilidad ===')
ok('un producto que ya vendía antes de los 90 días cuenta', cuentaParaDisponibilidad(linea('A', {})) === 'si')
ok('uno nuevo (todas sus ventas en los 90 días) no', cuentaParaDisponibilidad(linea('N', { ventas90: 40, ventas180: 40 })) === 'nuevo')
ok('uno sin ritmo no', cuentaParaDisponibilidad(linea('Z', { base: null, previsto: null })) === 'no')
ok('con la serie de stock poco fiable, no', cuentaParaDisponibilidad(linea('F', { serieDeStockFiable: false })) === 'no')
ok('agotado desde hace mucho (ritmo del último periodo con stock): sí', cuentaParaDisponibilidad(linea('V', { origen: 'ultimo_periodo', ventas90: 0, ventas180: 0, diasConStock90: 0 })) === 'si')
ok('pero si el plan lo aparta como «agotado hace mucho» (¿se repone?), no', cuentaParaDisponibilidad(linea('L', { origen: 'ultimo_periodo', diasConStock90: 0 }, { fuera: 'agotado_largo' })) === 'no')
ok('ni descatalogado, ni sin ventas, ni sin datos', ['descatalogada', 'sin_ventas', 'sin_datos'].every((f) => cuentaParaDisponibilidad(linea('D', {}, { fuera: f })) === 'no'))
ok('con stock de sobra sí cuenta (se gestiona)', cuentaParaDisponibilidad(linea('S', {}, { fuera: 'stock_de_sobra' })) === 'si')
{
  const r = comoVamos({ ...base, lineas: [linea('A', {}), linea('L1', { diasConStock90: 0 }, { fuera: 'agotado_largo', vendibles: 0 }), linea('L2', { diasConStock90: 0 }, { fuera: 'agotado_largo', vendibles: 0 })] })
  ok('los agotados hace mucho no hunden la nota y se cuentan aparte', r.disponibilidad.pct === 100 && r.disponibilidad.agotadosLargos === 2 && r.perdidas.unidades === 0, r.disponibilidad)
}

console.log('\n=== disponibilidad y ventas perdidas ===')
{
  const r = comoVamos({
    ...base,
    lineas: [
      linea('LLENO', {}),
      linea('MEDIO', { diasConStock90: 60 }, { precio: 20 }),
      linea('AGOTADO', { diasConStock90: 30, base: 1 }, { vendibles: 0, agotadoHasta: '2026-12-23', cantidad: 40 }),
      linea('SINPRECIO', { diasConStock90: 80 }, { precio: null }),
      linea('NUEVO', { ventas90: 40, ventas180: 40, diasConStock90: 20 }),
    ],
  })
  ok('disponibilidad = días con stock / días posibles (90+60+30+80)/(4·90) = 72,2 %', r.disponibilidad.pct === 72.2, r.disponibilidad)
  ok('el nuevo no cuenta y se dice', r.disponibilidad.productos === 4 && r.disponibilidad.nuevosFuera === 1)
  ok('nota mala por debajo del 85 %', r.nota === 'mal')
  ok('ventas perdidas: 30·2 + 60·1 + 10·2 = 140 ud', r.perdidas.unidades === 140, r.perdidas)
  ok('en euros: 60·20 + 60·10 (sin el que no tiene precio) = 1.800', r.perdidas.euros === 1800 && r.perdidas.sinPrecio === 1, r.perdidas)
  ok('los que más pierden, por euros: MEDIO y AGOTADO primero', r.peores[0].sku === 'MEDIO' && r.peores[1].sku === 'AGOTADO', r.peores.map((p) => p.sku))
  const ag = r.peores.find((p) => p.sku === 'AGOTADO')!
  ok('el agotado dice cuándo vuelve y lo que propone el plan', ag.ahora === 'agotado' && ag.vuelve === '2026-12-23' && ag.propuesta === 40, ag)
  ok('el que siempre tuvo stock no sale en la lista', !r.peores.some((p) => p.sku === 'LLENO'))
}
ok('nota: 95 bien, 90 regular, sin datos', notaDe(95) === 'bien' && notaDe(90) === 'regular' && notaDe(null) === 'sin_datos')

console.log('\n=== acierto, envíos y stock de más ===')
{
  const enCamino: EnCamino[] = [
    { remesaId: '1', nombre: 'Envío sep', referenciaEnvio: 'FBA15MH74MQB', estadoAmazon: 'SHIPPED', fechaEnvio: '2026-09-20', llegadaPrevista: null, unidades: 300, recibidas: 0, dudoso: true },
    { remesaId: '2', nombre: 'Envío dic', referenciaEnvio: 'FBA1', estadoAmazon: 'IN_TRANSIT', fechaEnvio: '2026-12-11', llegadaPrevista: '2026-12-18', unidades: 500, recibidas: 0, dudoso: false },
  ]
  const r = comoVamos({
    ...base,
    enCamino,
    acierto: { errorPct: 69, desde: '2026-11-16', previsto: 100, real: 320 },
    lineas: [linea('MUCHO', { base: 1 }, { vendibles: 400 }), linea('POCO', { base: 1 }, { vendibles: 80 })],
  })
  ok('el envío que no llega, con sus días y unidades', r.envios.dudosos.length === 1 && r.envios.dudosos[0].dias === 87 && r.envios.unidadesDudosas === 300, r.envios)
  ok('plazo medido 7 frente a los 13 del plan', r.envios.plazoMedido === 7 && r.envios.plazoDelPlan === 13)
  ok('la previsión se quedó corta (previsto < real)', r.acierto?.lado === 'corta' && r.acierto.errorPct === 69)
  ok('stock de más: 400 a 1 ud/día con 90 días de máximo = 310 de más', r.deMas.productos === 1 && r.deMas.unidades === 310, r.deMas)
  ok('sin previsto/real no se sabe el lado', comoVamos({ ...base, acierto: { errorPct: 10, desde: 'x' } }).acierto?.lado === null)
  ok('sin productos, sin datos', comoVamos(base).nota === 'sin_datos' && comoVamos(base).disponibilidad.pct === null)
}

console.log('\n=== tendencia ===')
{
  const t = tendenciaDePasadas([
    { hoy: '2026-12-16', resumen: { agotadosConVentas: 3, roturas14: 5, eurosEnRiesgo: 900, coberturaMediana: 40 } },
    { hoy: '2026-11-16', resumen: { agotadosConVentas: 9, roturas14: 12, eurosEnRiesgo: 3000, coberturaMediana: 20 } },
    { hoy: '2026-11-30', resumen: { agotadosConVentas: 6 } },
    { hoy: '2026-11-30', resumen: { agotadosConVentas: 5 } },
    { hoy: '2026-12-01', resumen: null },
  ])
  ok('ordenada, una por día y sin las vacías', t.map((p) => p.hoy).join() === '2026-11-16,2026-11-30,2026-12-16', t)
  ok('lo que falta, a cero', t[1].roturas14 === 0 && t[1].coberturaMediana === null)
  const r = rumbo(t)
  ok('de 9 a 3 agotados: mejora', r?.cambio === 'mejora' && r.antes.hoy === '2026-11-16', r)
  ok('con un solo día no hay rumbo', rumbo(t.slice(0, 1)) === null)
}

console.log(fallos === 0 ? '\nTODO BIEN\n' : `\n${fallos} FALLOS\n`)
if (fallos > 0) process.exit(1)

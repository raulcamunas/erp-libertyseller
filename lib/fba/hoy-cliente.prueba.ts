/* Pruebas de lib/fba/hoy-cliente.ts y lib/fba/notas-cliente.ts (puras) */
import { columnaDeSalida, diasDeStock, mapaDeRoturas, proximoEnvio, seAcabanPrimero, ventasPorSemana, zonaDeDias, type LineaParaHoy } from './hoy-cliente'
import { limpiarNota, ordenarNotas, puedeTocarNota } from './notas-cliente'

let fallos = 0
const ok = (t: string, c: boolean, extra?: unknown) => {
  if (c) console.log(`  ✓ ${t}`)
  else {
    fallos++
    console.log(`  ✗ ${t}`, extra ?? '')
  }
}

const linea = (sku: string, o: Partial<LineaParaHoy> = {}): LineaParaHoy => ({
  sku,
  asin: null,
  nombre: sku,
  vendibles: 10,
  deCamino: 0,
  coberturaDias: 10,
  coberturaReal: 10,
  roturaReal: null,
  agotadoHasta: null,
  fechaRotura: null,
  cantidad: 0,
  fuera: null,
  ritmoPrevisto: 1,
  ritmo: { base: 1, previsto: 1, ventas30: 30 },
  eurosEnRiesgo: null,
  ...o,
})

console.log('\nDías de stock y zona')
ok('agotada que vende = 0', diasDeStock(linea('a', { vendibles: 0, coberturaReal: 12 })) === 0)
ok('con coberturaReal manda ella', diasDeStock(linea('a', { coberturaReal: 22.4, coberturaDias: 5 })) === 22)
ok('coberturaReal null = aguanta (null)', diasDeStock(linea('a', { coberturaReal: null })) === null)
ok('sin coberturaReal (pasada vieja) usa coberturaDias', diasDeStock(linea('a', { coberturaReal: undefined, coberturaDias: 7 })) === 7)
ok('zona tarde < L', zonaDeDias(10, 18) === 'tarde')
ok('zona pedir < L+14', zonaDeDias(25, 18) === 'pedir')
ok('zona bien', zonaDeDias(40, 18) === 'bien')

console.log('\nMapa de roturas')
{
  const m = mapaDeRoturas(
    [
      linea('agot', { vendibles: 0 }),
      linea('d5', { coberturaReal: 5 }),
      linea('d5b', { coberturaReal: 5 }),
      linea('d6', { coberturaReal: 6 }),
      linea('d40', { coberturaReal: 40 }),
      linea('lejos', { coberturaReal: 200 }),
      linea('aguanta', { coberturaReal: null }),
      linea('parado', { coberturaReal: 3, fuera: 'parado' }),
      linea('novende', { coberturaReal: 3, ritmoPrevisto: 0, ritmo: { base: 0, previsto: 0, ventas30: 0 } }),
    ],
    18,
  )
  ok('agotadas aparte', m.agotadas.length === 1 && m.agotadas[0].sku === 'agot', m.agotadas)
  ok('4 puntos en el horizonte', m.puntos.length === 4, m.puntos.map((p) => p.sku))
  ok('fuera del horizonte o aguanta: 2', m.fuera === 2, m.fuera)
  ok('paradas y sin ventas no salen', !m.puntos.some((p) => p.sku === 'parado' || p.sku === 'novende'))
  const c = Object.fromEntries(m.puntos.map((p) => [p.sku, p.carril]))
  ok('dos el mismo día van en carriles distintos', c.d5 !== c.d5b, c)
  ok('el del día 6 no pisa a los del 5', c.d6 !== c.d5 && c.d6 !== c.d5b, c)
  ok('el del día 40 vuelve al primer carril', c.d40 === 0, c)
  ok('zonas', m.puntos.find((p) => p.sku === 'd5')?.zona === 'tarde' && m.puntos.find((p) => p.sku === 'd40')?.zona === 'bien')
  const lleno = mapaDeRoturas(Array.from({ length: 10 }, (_, i) => linea(`x${i}`, { coberturaReal: 9 })), 18, { carriles: 3 })
  ok('si no caben, nadie se sale de los carriles', lleno.puntos.every((p) => p.carril >= 0 && p.carril < 3), lleno.puntos.map((p) => p.carril))
}

console.log('\nSe acaban primero')
{
  const r = seAcabanPrimero([linea('d30', { coberturaReal: 30 }), linea('agot', { vendibles: 0 }), linea('d3', { coberturaReal: 3 }), linea('nunca', { coberturaReal: null })], 3)
  ok('orden agotada, 3, 30', r.map((x) => x.sku).join(',') === 'agot,d3,d30', r.map((x) => x.sku))
}

console.log('\nPróximo envío')
{
  const g = (id: string, estado: string, salir: string, unidades = 10) => ({ id, estado, salirAntesDe: salir, aLaVenta: null, unidades, cajasEstimadas: 2, eurosEnRiesgo: 5, prioridad: 'urgente', porque: [], lineas: [1, 2] })
  const c = (salir: string) => ({ salirAntesDe: salir, aLaVenta: '2027-01-10', unidades: 50, cajasEstimadas: 3, eurosEnRiesgo: null, prioridad: 'este_mes', porque: ['x'], lineas: [1] })
  const a = proximoEnvio([g('B', 'nuevo', '2026-12-30'), g('A', 'hablado', '2026-12-20'), g('Z', 'enviado', '2026-12-01')], [c('2026-12-18')])
  ok('el guardado activo que sale antes', a?.id === 'A', a)
  const b = proximoEnvio([g('Z', 'descartado', '2026-12-01')], [c('2026-12-28'), c('2026-12-18')])
  ok('sin guardados activos, el calculado (sin id)', b?.id === null && b?.salirAntesDe === '2026-12-18', b)
  ok('nada → null', proximoEnvio([], []) === null)
  ok('los de 0 unidades no cuentan', proximoEnvio([g('A', 'nuevo', '2026-12-20', 0)], []) === null)
}

console.log('\nVentas por semana')
{
  const dias = Array.from({ length: 20 }, (_, i) => ({ fecha: `2026-12-${String(i + 1).padStart(2, '0')}`, vendidas: 1 }))
  const s = ventasPorSemana(dias)
  ok('2 semanas enteras desde el final', s.length === 2 && s[1].hasta === '2026-12-20' && s[1].vendidas === 7, s)
}

console.log('\nAgenda')
// 16 dic 2026 es miércoles: domingo 20, la semana que viene hasta el 27
ok('tarde → ya', columnaDeSalida('2026-12-10', '2026-12-16') === 'ya')
ok('hoy → ya', columnaDeSalida('2026-12-16', '2026-12-16') === 'ya')
ok('domingo 20 → esta semana', columnaDeSalida('2026-12-20', '2026-12-16') === 'semana')
ok('lunes 21 → la que viene', columnaDeSalida('2026-12-21', '2026-12-16') === 'siguiente')
ok('domingo 27 → la que viene', columnaDeSalida('2026-12-27', '2026-12-16') === 'siguiente')
ok('lunes 28 → después', columnaDeSalida('2026-12-28', '2026-12-16') === 'despues')
ok('un domingo, mañana ya es la que viene', columnaDeSalida('2026-12-21', '2026-12-20') === 'siguiente')

console.log('\nNotas')
ok('limpia espacios y saltos', limpiarNota('  hola \n\n\n\nadiós  ') === 'hola\n\nadiós')
ok('vacía = null', limpiarNota('   ') === null && limpiarNota(3) === null)
ok('tope 4000', (limpiarNota('x'.repeat(5000)) ?? '').length === 4000)
{
  const o = ordenarNotas([
    { fijada: false, creadaAt: '2026-12-16T10:00:00Z', id: 'a' },
    { fijada: true, creadaAt: '2026-12-01T10:00:00Z', id: 'b' },
    { fijada: false, creadaAt: '2026-12-16T12:00:00Z', id: 'c' },
  ])
  ok('fijadas arriba y luego la más nueva', o.map((x) => x.id).join('') === 'bca', o)
}
ok('su autor puede', puedeTocarNota({ autorId: 'u1' }, 'u1', false))
ok('otro no', !puedeTocarNota({ autorId: 'u1' }, 'u2', false))
ok('un admin sí', puedeTocarNota({ autorId: 'u1' }, 'u2', true))
ok('sin autor, solo admin', !puedeTocarNota({ autorId: null }, 'u2', false))

console.log(fallos === 0 ? '\nTODO BIEN\n' : `\n${fallos} FALLOS\n`)
if (fallos) process.exit(1)

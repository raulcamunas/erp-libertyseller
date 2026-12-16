/* Pruebas de lib/fba/hoy-cliente.ts y lib/fba/notas-cliente.ts (puras) */
import {
  nombreDeEnvio, llegadaDeEnvio, hitosDelEnvio, mediaMovilDias, ventasFrenteAntes, curvaSuave, columnaDeSalida, diasDeStock, enviosQueNoLlegan, mapaDeRoturas, proximoEnvio, repartoDelPlan, seAcabanPrimero, ventasPorSemana, zonaDeDias, type LineaParaHoy } from './hoy-cliente'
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

console.log('\nEnvíos legibles y retrasos')
{
  const a = nombreDeEnvio('FBA STA (23/11/2026 18:49)-XVL1', null)
  ok('FBA STA → «Envío del 23 nov» + código', a.titulo === 'Envío del 23 nov' && a.codigo === 'XVL1', a)
  const b = nombreDeEnvio('FBA STA (20/09/2026 09:57)', null)
  ok('sin código', b.titulo === 'Envío del 20 sept' && b.codigo === null, b)
  ok('sin nombre → fecha de salida', nombreDeEnvio('Envío sin nombre', '2026-12-09T10:00:00Z').titulo === 'Envío del 9 dic')
  ok('un nombre de verdad se queda', nombreDeEnvio('Reposición botas', null).titulo === 'Reposición botas')
  const P = { transporte: 7, recepcion: 7 }
  const t = llegadaDeEnvio({ fechaEnvio: '2026-11-23', llegadaPrevista: '2026-12-16', unidades: 48, recibidas: 0 }, '2026-12-16', P)
  ok('salió hace 23 d sin recibir (lo normal 14) → va tarde, rojo', t.tono === 'rojo' && t.retraso === 9 && t.texto.includes('23'), t)
  const n = llegadaDeEnvio({ fechaEnvio: '2026-12-11', llegadaPrevista: '2026-12-18', unidades: 367, recibidas: 0 }, '2026-12-16', P)
  ok('a tiempo → «Llega en 2 d»', n.texto === 'Llega en 2 d' && n.tono === 'azul', n)
  const r = llegadaDeEnvio({ fechaEnvio: '2026-11-24', llegadaPrevista: '2026-12-16', unidades: 842, recibidas: 500 }, '2026-12-16', P)
  ok('recibiendo con retraso → ámbar/rojo con los días', r.retraso === 8 && r.texto.startsWith('Recibiendo con 8'), r)
  const casi = llegadaDeEnvio({ fechaEnvio: '2026-11-24', llegadaPrevista: '2026-12-16', unidades: 842, recibidas: 838 }, '2026-12-16', P)
  ok('838 de 842 → «Recibido · faltan 4 uds.» en ámbar, sin retraso', casi.texto === 'Recibido · faltan 4 uds.' && casi.tono === 'ambar' && casi.retraso === 0, casi)
  ok('falta 1 → singular', llegadaDeEnvio({ fechaEnvio: '2026-11-24', llegadaPrevista: null, unidades: 100, recibidas: 99 }, '2026-12-16', P).texto === 'Recibido · faltan 1 ud.')
  ok('todo recibido → verde', llegadaDeEnvio({ fechaEnvio: '2026-11-01', llegadaPrevista: null, unidades: 10, recibidas: 10 }, '2026-12-16', P).tono === 'verde')
  ok('2 días de cortesía', llegadaDeEnvio({ fechaEnvio: '2026-11-30', llegadaPrevista: '2026-12-16', unidades: 10, recibidas: 0 }, '2026-12-16', P).texto === 'Llega hoy')
}

console.log('\nHitos del envío')
{
  const h = hitosDelEnvio('2026-12-23', '2026-12-30', { preparacion: 7, transporte: 7, recepcion: 7 }, '2026-12-16')
  ok('4 hitos en orden', h.map((x) => x.clave).join(',') === 'avisar,salir,llegar,venta', h)
  ok('avisar = salir − preparación = hoy', h[0].fecha === '2026-12-16' && h[0].dias === 0, h[0])
  ok('llega = salir + transporte', h[2].fecha === '2026-12-30' && h[2].dias === 14, h[2])
  ok('a la venta: la del plan si no es antes de llegar', h[3].fecha === '2026-12-30', h[3])
  const s = hitosDelEnvio('2026-12-01', null, { preparacion: 0, transporte: 10, recepcion: 5 }, '2026-12-16')
  ok('sin preparación no hay «avisar»; ventas = llegar + recepción; pasado en negativo', s.length === 3 && s[0].dias === -15 && s[2].fecha === '2026-12-16', s)
}

console.log('\nCurva de ventas')
{
  ok('media móvil de 3', mediaMovilDias([3, 3, 6, 0], 3).map((x) => Math.round(x * 10) / 10).join(',') === '3,3,4,3')
  const dias = Array.from({ length: 60 }, (_, i) => ({ fecha: `2026-${i < 30 ? '10' : '11'}-${String((i % 30) + 1).padStart(2, '0')}`, vendidas: i < 30 ? 1 : 2 }))
  const v = ventasFrenteAntes(dias, 30)
  ok('30 frente a los 30 de antes: +100 %', v.ahora === 60 && v.antes === 30 && v.cambio === 100, v)
  ok('sin historia no compara', ventasFrenteAntes(dias.slice(0, 35), 30).cambio === null)
  const d = curvaSuave([[0, 10], [10, 0], [20, 0], [30, 10]])
  ok('curva: empieza en el primer punto y acaba en el último', d.startsWith('M0,10') && d.endsWith('30,10'), d)
  // Entre dos ceros seguidos la curva se queda plana en 0 (no baja de cero)
  ok('plana entre dos ceros', d.includes('C13.33,0 16.67,0 20,0'), d)
}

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

console.log('\n=== el reparto del plan y los envíos que no llegan (16 dic 2026) ===')
{
  const l = (...skus: string[]) => skus.map((sku) => ({ sku }))
  const r = repartoDelPlan([
    { salirAntesDe: '2026-12-30', unidades: 732, lineas: l('A', 'B', 'C') },
    { salirAntesDe: '2026-12-23', unidades: 852, lineas: l('A', 'D') },
    { salirAntesDe: '2027-01-18', unidades: 366, lineas: l('E') },
    { salirAntesDe: '2027-02-01', unidades: 0, lineas: l('F') },
  ])
  ok('suma todo lo que manda el plan: 1.950', r?.unidades === 1950, r)
  ok('cada producto una vez aunque vaya en dos envíos (A): 5', r?.productos === 5, r)
  ok('los envíos en orden de salida y sin los vacíos', r?.envios.map((e) => e.salirAntesDe).join() === '2026-12-23,2026-12-30,2027-01-18', r)
  ok('sin nada que mandar, null', repartoDelPlan([]) === null)
  const n = enviosQueNoLlegan(
    [
      { remesaId: '1', nombre: 'Dic', referenciaEnvio: 'FBA1', fechaEnvio: '2026-12-11', unidades: 500, recibidas: 0, dudoso: false },
      { remesaId: '2', nombre: 'Oct', referenciaEnvio: 'FBA2', fechaEnvio: '2026-10-20', unidades: 50, recibidas: 10, dudoso: true },
      { remesaId: '3', nombre: 'Sep', referenciaEnvio: 'FBA15MH74MQB', fechaEnvio: '2026-09-20', unidades: 300, recibidas: 0, dudoso: true },
    ],
    '2026-12-16'
  )
  ok('solo los dudosos, el más viejo primero', n.map((e) => e.remesaId).join() === '3,2', n)
  ok('con sus días y lo que falta', n[0].dias === 87 && n[0].faltan === 300 && n[1].faltan === 40, n)
}

console.log(fallos === 0 ? '\nTODO BIEN\n' : `\n${fallos} FALLOS\n`)
if (fallos) process.exit(1)

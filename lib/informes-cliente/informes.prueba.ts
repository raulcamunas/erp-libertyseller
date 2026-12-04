/** Pruebas de lo puro de Informes Clientes: calendario, periodos y ediciones. `npx tsx lib/informes-cliente/informes.prueba.ts` */
import { citasDelMes, diasDeLaRejilla, periodoPropuesto } from './calendario'
import { aplicarEdiciones, esMesNatural, limpiarEdiciones, type InformeCliente } from './tipos'

let fallos = 0
const ok = (que: string, v: boolean) => {
  if (!v) fallos++
  console.log(`${v ? '✓' : '✗'} ${que}`)
}

ok('noviembre entero es mes natural', esMesNatural('2026-11-01', '2026-11-30'))
ok('30 días que acaban en domingo no lo son', !esMesNatural('2026-11-02', '2026-12-01') && !esMesNatural('2026-11-01', '2026-11-29'))
ok('febrero de 2028 (bisiesto) acaba el 29', esMesNatural('2028-02-01', '2028-02-29') && !esMesNatural('2028-02-01', '2028-02-28'))

const rejilla = diasDeLaRejilla('2026-12')
ok('la rejilla de diciembre 2026 va del lunes 30 nov al domingo 3 ene', rejilla[0] === '2026-11-30' && rejilla[rejilla.length - 1] === '2027-01-03' && rejilla.length % 7 === 0)

const citas = citasDelMes([{ amazonClientId: 'a', nombre: 'Opinas', cicloInicio: '2026-11-04' }, { amazonClientId: 'b', nombre: 'Sin ciclo', cicloInicio: null }], '2026-12')
ok('un cliente sin ciclo no tiene citas', citas.every((c) => c.amazonClientId === 'a'))
ok('cinco lunes, cinco citas', citas.length === 5)
ok('el ciclo S1–S4 da semanal, quincenal, semanal, mensual, semanal', citas.map((c) => c.tipo).join(',') === 'semanal,quincenal,semanal,mensual,semanal')
const mensual = citas.find((c) => c.tipo === 'mensual')!
ok('el mensual del ciclo son 30 días que acaban el domingo anterior', mensual.dia === '2026-12-21' && mensual.hasta === '2026-12-20' && mensual.desde === '2026-11-21')
const quincenal = citas.find((c) => c.tipo === 'quincenal')!
ok('el quincenal son 14 días', quincenal.desde === '2026-11-23' && quincenal.hasta === '2026-12-06')

ok('mensual a mano = el mes natural cerrado', JSON.stringify(periodoPropuesto('mensual', '2026-12-04')) === JSON.stringify({ desde: '2026-11-01', hasta: '2026-11-30' }))
ok('semanal a mano = lunes a domingo de la semana pasada', JSON.stringify(periodoPropuesto('semanal', '2026-12-04')) === JSON.stringify({ desde: '2026-11-23', hasta: '2026-11-29' }))
ok('un lunes, la semana que acaba de cerrar', JSON.stringify(periodoPropuesto('semanal', '2026-12-07')) === JSON.stringify({ desde: '2026-11-30', hasta: '2026-12-06' }))

const base = {
  lectura: { titular: 'Del motor', puntos: ['a', 'b'], destacadoMes: null },
  trabajo: {
    total: 25,
    fichas: [],
    hecho: [
      { clave: 'negativizar', titulo: 'Búsquedas excluidas', singular: 'búsqueda excluida', porque: 'x', cantidad: 21, ejemplos: [], resultado: 'r', ahorro: 51 },
      { clave: 'pausar', titulo: 'Segmentaciones pausadas', singular: 'segmentación pausada', porque: 'y', cantidad: 4, ejemplos: [], resultado: null, ahorro: null },
    ],
  },
} as unknown as InformeCliente
const e = limpiarEdiciones({ titular: '  Mío  ', ocultas: ['mercado', 'inventada'], trabajo: { pausar: { oculto: true }, negativizar: { titulo: 'Excluidas', resultado: null } }, extra: [{ titulo: 'Fotos nuevas', cantidad: '3', porque: 'z' }, { titulo: '', cantidad: 1 }], nota: { titulo: '', texto: 'Hola' } })
ok('limpiar: fuera secciones que no existen y líneas vacías', JSON.stringify(e.ocultas) === '["mercado"]' && e.extra?.length === 1 && e.extra[0].cantidad === 3)
ok('limpiar: la nota sin título se llama «Nota de tu gestor»', e.nota?.titulo === 'Nota de tu gestor')
const d = aplicarEdiciones(base, e)
ok('aplicar: titular del gestor', d.lectura.titular === 'Mío')
ok('aplicar: sin editar los puntos, los del motor', d.lectura.puntos.join() === 'a,b')
ok('aplicar: la tarjeta quitada no sale y la extra sí', d.trabajo.hecho.map((h) => h.clave).join() === 'negativizar,extra-0')
ok('aplicar: título editado (también en singular) y resultado quitado', d.trabajo.hecho[0].titulo === 'Excluidas' && d.trabajo.hecho[0].singular === 'Excluidas' && d.trabajo.hecho[0].resultado === null)
ok('aplicar: el total cuenta lo que se enseña', d.trabajo.total === 24)
ok('aplicar: sin ediciones, el mismo objeto', aplicarEdiciones(base, null) === base)

if (fallos) {
  console.error(`${fallos} fallos`)
  process.exit(1)
}
console.log('Todo bien')

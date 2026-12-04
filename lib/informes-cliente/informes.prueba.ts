/** Pruebas de lo puro de Informes Clientes: calendario, periodos y ediciones. `npx tsx lib/informes-cliente/informes.prueba.ts` */
import { citasDelMes, diasDeLaRejilla, periodoPropuesto, planDelAnio, semanaDelAnio, tipoDeInformeDeLaSemana } from './calendario'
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

const citas = citasDelMes([{ amazonClientId: 'a', nombre: 'Opinas' }, { amazonClientId: 'b', nombre: 'ShoesF' }], '2026-12')
ok('cinco lunes en la rejilla de diciembre, dos clientes: diez citas', citas.length === 10)
const tipoDe = (dia: string) => citas.find((c) => c.dia === dia)?.tipo
ok('lunes 30 nov: semanal (la semana del 1 de diciembre no empieza en diciembre)', tipoDe('2026-11-30') === 'semanal')
ok('primer lunes de diciembre (7): el MENSUAL de noviembre entero', tipoDe('2026-12-07') === 'mensual' && citas.find((c) => c.dia === '2026-12-07')!.desde === '2026-11-01' && citas.find((c) => c.dia === '2026-12-07')!.hasta === '2026-11-30')
ok('lunes 14 dic (semana del 15): el QUINCENAL de 14 días', tipoDe('2026-12-14') === 'quincenal' && citas.find((c) => c.dia === '2026-12-14')!.desde === '2026-11-30' && citas.find((c) => c.dia === '2026-12-14')!.hasta === '2026-12-13')
ok('lunes 21 y 28 dic: semanales', tipoDe('2026-12-21') === 'semanal' && tipoDe('2026-12-28') === 'semanal')
ok('todos los clientes, el mismo tipo cada semana', ['2026-11-30', '2026-12-07', '2026-12-14'].every((d) => new Set(citas.filter((c) => c.dia === d).map((c) => c.tipo)).size === 1))
ok('números de semana ISO: 7 dic 2026 es la 50, 4 ene 2027 la 1, 28 dic 2026 la 53', semanaDelAnio('2026-12-07') === 50 && semanaDelAnio('2027-01-04') === 1 && semanaDelAnio('2026-12-28') === 53)
const plan = planDelAnio(2026)
ok('2026 tiene 53 semanas ISO', plan.length === 53 && plan[0].lunes === '2025-12-29')
ok('cada mes de 2026: un mensual y un quincenal', Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, '0')}`).every((m) => plan.filter((w) => w.lunes.slice(0, 7) === m && w.tipo === 'mensual').length === 1 && plan.filter((w) => w.lunes.slice(0, 7) === m && w.tipo === 'quincenal').length === 1))
ok('el quincenal siempre cae en la semana que tiene el 15', plan.filter((w) => w.tipo === 'quincenal').every((w) => { const d = Number(w.lunes.slice(8, 10)); return d <= 15 && d + 6 >= 15 }))
ok('un lunes 1 es mensual y el lunes 8 siguiente, semanal (no tiene el 15)', tipoDeInformeDeLaSemana('2027-03-01') === 'mensual' && tipoDeInformeDeLaSemana('2027-03-08') === 'semanal' && tipoDeInformeDeLaSemana('2027-03-15') === 'quincenal')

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

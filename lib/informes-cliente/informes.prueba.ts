/** Pruebas de lo puro de Informes Clientes: calendario, periodos y ediciones. `npx tsx lib/informes-cliente/informes.prueba.ts` */
import { citasDelMes, diasDeLaRejilla, periodoPropuesto, planDelAnio, semanaDelAnio, tipoDeInformeDeLaSemana } from './calendario'
import { aplicarEdiciones, esMesNatural, limpiarEdiciones, limpiarModulos, modulosPorDefecto, motorDePrecios, seccionAplica, type InformeCliente } from './tipos'
import { dentroDelPeriodo, mismoCliente, ordenarCandidatas, type TareaCandidata } from './tareas'
import { clasificarAccion, desgloseDe, motivoParaElCliente, type FilaDelRegistro } from './acciones'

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

/* ---------- módulos por cliente (378) ---------- */
ok('marca propia: sin Buy Box ni rentabilidad por defecto', !modulosPorDefecto('marca_propia').includes('buybox') && !modulosPorDefecto('marca_propia').includes('rentabilidad'))
ok('reventa: sin visibilidad, competencia ni desglose de acciones por defecto', ['mercado', 'competencia', 'acciones'].every((m) => !modulosPorDefecto('reventa').includes(m as never)))
ok('mixto: lo lleva todo', modulosPorDefecto('mixto').length === 11)
ok('la serie de 12 meses solo en el mensual', seccionAplica('serie', 'mensual', 'mixto') && !seccionAplica('serie', 'quincenal', 'mixto'))
ok('el stock de una marca propia, solo en el mensual; el de reventa también en el quincenal', !seccionAplica('stock', 'quincenal', 'marca_propia') && seccionAplica('stock', 'quincenal', 'reventa') && seccionAplica('stock', 'mensual', 'marca_propia'))
ok('el desglose de acciones va en todos los tipos', seccionAplica('acciones', 'semanal', 'marca_propia') && seccionAplica('acciones', 'mensual', 'mixto'))
ok('limpiar módulos: fuera lo que no existe y repetidos', JSON.stringify(limpiarModulos(['productos', 'inventado', 'productos', 3, 'buybox'])) === '["productos","buybox"]' && limpiarModulos('x') === null)

/* ---------- desglose de acciones de PPC ---------- */
const fila = (x: Partial<FilaDelRegistro>): FilaDelRegistro => ({ creado_at: '2026-11-10T08:00:00Z', accion: 'cambiar', entidad: 'keyword', campo: null, valor_anterior: null, valor_nuevo: null, motivo: null, nombre_campana: 'SP | EXACTA | SERRANO SCHINKEN', origen: 'agente', ...x })
const neg = clasificarAccion(fila({ accion: 'negativizar', entidad: 'negativa', valor_nuevo: 'jamon gratis', motivo: '12,40 € gastados en 9 clics sin ningún pedido' }), 'ES')
ok('negativizar una búsqueda: «búsqueda excluida» con el motivo en claro', neg?.tipo === 'negativa' && neg.objeto === '«jamon gratis»' && neg.motivo.includes('9 clics sin ninguna venta') && neg.pais === 'ES')
ok('negativizar un ASIN: producto excluido', clasificarAccion(fila({ accion: 'negativizar', entidad: 'negativa', valor_nuevo: 'B0ABCDEF12' }))?.tipo === 'negativa-producto')
ok('«para que no compita»: ordenar, no se enseña como exclusión', clasificarAccion(fila({ accion: 'negativizar', valor_nuevo: 'x', motivo: 'Para que no compita con la exacta' }))?.tipo === 'negativa-orden')
const sube = clasificarAccion(fila({ campo: 'Puja · serrano', valor_anterior: '0.63', valor_nuevo: '0.83' }))
ok('puja que sube: con antes y después en euros', sube?.tipo === 'puja-sube' && sube.antes === '0,63 €' && sube.despues === '0,83 €')
ok('puja que baja', clasificarAccion(fila({ campo: 'puja', valor_anterior: '1.2', valor_nuevo: '0.9' }))?.tipo === 'puja-baja')
ok('puja igual: no es un cambio', clasificarAccion(fila({ campo: 'puja', valor_anterior: '0.5', valor_nuevo: '0.50' })) === null)
const pres = clasificarAccion(fila({ entidad: 'campaña', campo: 'Presupuesto diario', valor_anterior: '20', valor_nuevo: '12', motivo: 'Presupuesto sobredimensionado: gasta 4 €' }))
ok('presupuesto que baja: «al día» y motivo traducido', pres?.tipo === 'presupuesto-baja' && pres.despues === '12,00 € al día' && pres.motivo.startsWith('La campaña usaba mucho menos'))
ok('ensayos, descartes, firmas y cambios del motor no salen', [fila({ origen: 'ensayo', campo: 'puja', valor_anterior: '1', valor_nuevo: '2' }), fila({ accion: 'descartar' }), fila({ accion: 'firmar' }), fila({ entidad: 'motor', campo: 'modo' }), fila({ campo: 'tacosObjetivo', valor_anterior: '1', valor_nuevo: '2' })].every((f) => clasificarAccion(f) === null))
ok('quién: el agente es «Sistema de optimización», una persona «Gestor de la cuenta»', sube?.quien === 'Sistema de optimización' && clasificarAccion(fila({ origen: 'manual', campo: 'puja', valor_anterior: '1', valor_nuevo: '2' }))?.quien === 'Gestor de la cuenta')
ok('motivo interno desconocido: nunca se enseña tal cual', motivoParaElCliente('puja-baja', 'regla R7 umbral tacos 0.31 lote 44') !== 'regla R7 umbral tacos 0.31 lote 44' && !/R7|lote/.test(motivoParaElCliente('puja-baja', 'regla R7 umbral tacos 0.31 lote 44')))
const muchas = [...Array.from({ length: 5 }, (_, i) => clasificarAccion(fila({ accion: 'negativizar', valor_nuevo: `b${i}` }))!), sube!, clasificarAccion(fila({ campo: 'puja', valor_anterior: '1.2', valor_nuevo: '0.9' }))!]
const des = desgloseDe(muchas, 3)
ok('desglose: total, por tipo ordenado y con hasta 3 ejemplos', des.total === 7 && des.porTipo[0].tipo === 'negativa' && des.porTipo[0].cantidad === 5 && des.porTipo[0].ejemplos.length <= 3)
ok('desglose: la muestra respeta el tope', des.muestra.length <= 3 && des.muestra.length > 0)

/* ---------- tareas de Tareas Clientes en el informe (7 dic 2026) ---------- */
ok('mismo cliente: igual sin tildes ni mayúsculas', mismoCliente('ShoesF', 'SHOESF') && mismoCliente('Farmacia Garrachón', 'farmacia garrachon'))
ok('mismo cliente: uno empieza por el otro', mismoCliente('YO by Yolanda', 'YO by YOLANDA HERNÁNDEZ'))
ok('mismo cliente: un nombre corto no casa con todo', !mismoCliente('Yo', 'YO by Yolanda') && !mismoCliente('', 'ShoesF'))
ok('mismo cliente: dos distintos no casan', !mismoCliente('Entrais', 'ShoesF'))
const cand = (id: string, x: Partial<TareaCandidata>): TareaCandidata => ({ id, titulo: id, area: null, estado: 'En curso', hecha: false, enPeriodo: false, tocada: null, ...x })
const orden = ordenarCandidatas([cand('a', {}), cand('b', { hecha: true, tocada: '2026-11-02' }), cand('c', { hecha: true, enPeriodo: true, tocada: '2026-11-03' }), cand('d', { hecha: true, tocada: '2026-11-20' })])
ok('candidatas: las cerradas en el periodo primero, luego las hechas recientes, y al final las abiertas', orden.map((t) => t.id).join() === 'c,d,b,a')
ok('dentro del periodo: días incluidos', dentroDelPeriodo('2026-11-30T22:00:00Z', '2026-11-01', '2026-11-30') && !dentroDelPeriodo('2026-12-01T00:00:00Z', '2026-11-01', '2026-11-30') && !dentroDelPeriodo(null, '2026-11-01', '2026-11-30'))
const et = limpiarEdiciones({ tareas: [{ id: 't1', texto: '  Títulos de 12 fichas revisados ', area: 'SEO' }, { id: 't1', texto: 'repetida' }, { id: 't2', texto: '' }, { texto: 'sin id' }] })
ok('limpiar tareas: sin repetidas ni sin id', et.tareas?.length === 2 && et.tareas[0].id === 't1')
const dt = aplicarEdiciones(base, et)
ok('aplicar tareas: las vacías no salen', dt.trabajo.tareas?.length === 1 && dt.trabajo.tareas[0].texto.trim() === 'Títulos de 12 fichas revisados')
ok('aplicar tareas: una línea en «Cómo ha ido» si no se han tocado los puntos', dt.lectura.puntos.some((p) => p.startsWith('El equipo de Liberty Seller ha completado 1 tarea en la cuenta en el periodo: títulos de 12 fichas revisados')))
ok('aplicar tareas: con los puntos editados, no se añade nada', aplicarEdiciones(base, { ...et, puntos: ['x'] }).lectura.puntos.join() === 'x')
ok('aplicar tareas: sin tareas, «Cómo ha ido» igual', aplicarEdiciones(base, { titular: 'T' }).lectura.puntos.join() === 'a,b')

/* ---------- el motor de precios: solo si es nuestro ---------- */
const bb = { ofertas: 10, nuestras: 4, pct: 0.4, ganadas: 756, perdidas: 700, cambiosPrecio: 30, subidas: 10, bajadas: 20, ejemplos: [], leidoAt: null }
ok('motor en simulación: no es nuestro aunque haya cambios de precio', !motorDePrecios({ ...bb, motorActivo: false }))
ok('motor activo: sí', motorDePrecios({ ...bb, motorActivo: true }))
ok('informes de antes (sin el dato): cuenta si hubo cambios', motorDePrecios(bb) && !motorDePrecios({ ...bb, cambiosPrecio: 0 }) && !motorDePrecios(null))

if (fallos) {
  console.error(`${fallos} fallos`)
  process.exit(1)
}
console.log('Todo bien')

/**
 * Pruebas de la guía del módulo (lib/buybox/guia.ts): que esté completa y bien ordenada.
 *   npx tsx lib/buybox/guia.prueba.ts
 */
import { casa, FUNCIONES, GLOSARIO, LIMITES, normalizar, NOVEDADES, PREGUNTAS, sinVer, TIPOS_NOVEDAD, TUTORIAL } from './guia'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d: unknown = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || d === '' ? '' : ` -> ${JSON.stringify(d)}`}`)
}

console.log('\n=== novedades ===')
{
  const ids = NOVEDADES.map((n) => n.id)
  ok('hay novedades', NOVEDADES.length >= 20, NOVEDADES.length)
  ok('ids únicos', new Set(ids).size === ids.length, ids.filter((x, i) => ids.indexOf(x) !== i))
  ok('fechas AAAA-MM-DD válidas', NOVEDADES.every((n) => /^\d{4}-\d{2}-\d{2}$/.test(n.fecha) && !Number.isNaN(Date.parse(n.fecha))), NOVEDADES.filter((n) => Number.isNaN(Date.parse(n.fecha))).map((n) => n.id))
  ok('horas HH:MM', NOVEDADES.every((n) => n.hora == null || /^\d{2}:\d{2}$/.test(n.hora)))
  const clave = (n: (typeof NOVEDADES)[number]) => `${n.fecha} ${n.hora ?? '00:00'}`
  ok('de lo más nuevo a lo más viejo', NOVEDADES.every((n, i) => i === 0 || clave(NOVEDADES[i - 1]) >= clave(n)), NOVEDADES.map(clave))
  ok('cada una con título, resumen y un tipo conocido', NOVEDADES.every((n) => n.titulo.trim().length > 5 && n.resumen.trim().length > 20 && TIPOS_NOVEDAD[n.tipo] != null))
  ok('los commits con forma de commit', NOVEDADES.every((n) => n.commit == null || /^[0-9a-f]{7,12}$/.test(n.commit)))
  ok('commits únicos', new Set(NOVEDADES.filter((n) => n.commit).map((n) => n.commit)).size === NOVEDADES.filter((n) => n.commit).length)
  ok('los puntos, sin vacíos', NOVEDADES.every((n) => (n.puntos ?? []).every((p) => p.trim().length > 5)))
}

console.log('\n=== funciones, tutorial, preguntas, glosario y límites ===')
{
  ok('áreas con id único', new Set(FUNCIONES.map((a) => a.id)).size === FUNCIONES.length)
  ok('cada área con funciones', FUNCIONES.every((a) => a.funciones.length > 0 && a.funciones.every((f) => f.titulo && f.texto.length > 15)))
  ok('las áreas de cada pestaña', ['lectura', 'motor', 'blindajes', 'puesta', 'panel', 'decisiones', 'productos', 'canales', 'competencia', 'registro', 'ajustes', 'clientes'].every((id) => FUNCIONES.some((a) => a.id === id)))
  ok('el tutorial tiene pasos con texto', TUTORIAL.length >= 6 && TUTORIAL.every((p) => p.titulo && p.texto.length > 0 && p.texto.every((t) => t.length > 10)))
  ok('preguntas con respuesta', PREGUNTAS.length >= 5 && PREGUNTAS.every((q) => q.p.endsWith('?') && q.r.length > 30))
  ok('glosario sin repetidos', new Set(GLOSARIO.map((g) => normalizar(g.termino))).size === GLOSARIO.length)
  ok('glosario con lo básico', ['buy box', 'foep', 'suelo', 'techo', 'reparto', 'dato raro'].every((t) => GLOSARIO.some((g) => normalizar(g.termino) === t)))
  ok('límites escritos', LIMITES.length > 0 && LIMITES.every((l) => l.length > 20))
}

console.log('\n=== búsqueda y «sin ver» ===')
{
  ok('sin acentos ni mayúsculas', normalizar('Comisión ÁÉ') === 'comision ae')
  ok('casa con todas las palabras', casa('comision tarifa', 'La comisión y la tarifa FBA') && !casa('comision envio', 'La comisión y la tarifa FBA'))
  ok('búsqueda vacía: todo', casa('   ', 'algo'))
  ok('casa en varios textos', casa('suelo buy', 'El suelo', 'de la Buy Box'))
  ok('última vista = la primera: 0 sin ver', sinVer(NOVEDADES[0].id) === 0)
  ok('última vista = la tercera: 2 sin ver', sinVer(NOVEDADES[2].id) === 2)
  ok('nunca vista: las de los últimos 14 días', sinVer(null, '2026-12-08') === NOVEDADES.filter((n) => n.fecha >= '2026-11-24').length)
  ok('una vista que ya no existe cuenta como nunca vista', sinVer('no-existe', '2026-12-08') === sinVer(null, '2026-12-08'))
  ok('mucho después: 0', sinVer(null, '2027-06-01') === 0)
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS de ${comprobaciones} comprobaciones\n`)
if (fallos > 0) process.exit(1)

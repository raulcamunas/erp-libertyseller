/**
 * Los exámenes de los SOP's: las preguntas se escriben a mano y nadie las valida al guardar. Esta prueba caza lo que se rompe al escribirlas
 * (secciones que no existen, respuestas repetidas, la buena siempre la más larga) y comprueba la corrección y el panel de los administradores.
 *   npx tsx lib/sops/examenes.prueba.ts      (-v enseña también lo que va bien y cuánto mide cada respuesta)
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { corregir, cuantasDe, hacenFalta, idDeOpcion, prepararExamen, resultadoDe, resumirIntentos, type Intento } from './examen'
import { EXAMENES, examenDe } from './examenes'
import { MANUALES, manualPorId } from './manuales'
import { seccionesDe } from './texto'

let fallos = 0, comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  if (!bien || process.argv.includes('-v')) console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const nada = (n: string, malos: string[]) => ok(n, malos.length === 0, malos.slice(0, 6).join(' | '))
const repetidos = (l: string[]) => [...new Set(l.filter((x, i) => l.indexOf(x) !== i))]
const norma = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, '').trim()

console.log('\nLas preguntas')
nada('un examen por manual, sin repetir', repetidos(EXAMENES.map((e) => e.manual)))
nada('cada examen es de un manual que existe', EXAMENES.filter((e) => !manualPorId(e.manual)).map((e) => e.manual))
nada('todos los manuales tienen examen', MANUALES.filter((m) => !examenDe(m.id)).map((m) => m.id))
for (const e of EXAMENES) {
  const m = manualPorId(e.manual)
  if (!m) continue
  const ids = seccionesDe(m).map((s) => s.id)
  const ps = e.preguntas
  ok(`${e.manual}: hay más preguntas de las que salen (para que repetir no sea lo mismo)`, ps.length > cuantasDe(e), `${ps.length} preguntas y salen ${cuantasDe(e)}`)
  ok(`${e.manual}: salen al menos 8`, cuantasDe(e) >= 8)
  nada(`${e.manual}: los ids no se repiten`, repetidos(ps.map((p) => p.id)))
  nada(`${e.manual}: los ids solo llevan letras, números y _`, ps.filter((p) => !/^\w+$/.test(p.id)).map((p) => p.id))
  nada(`${e.manual}: cada pregunta lleva a una sección que existe`, ps.filter((p) => !ids.includes(p.ver)).map((p) => `${p.id} → ${p.ver}`))
  nada(`${e.manual}: dos o tres respuestas malas`, ps.filter((p) => p.mal.length < 2 || p.mal.length > 3).map((p) => p.id))
  nada(`${e.manual}: ninguna respuesta repetida dentro de una pregunta`, ps.filter((p) => new Set([p.ok, ...p.mal].map(norma)).size !== p.mal.length + 1).map((p) => p.id))
  nada(`${e.manual}: ningún enunciado repetido`, repetidos(ps.map((p) => norma(p.t))))
  nada(`${e.manual}: nada de «todas/ninguna de las anteriores» (se barajan)`, ps.filter((p) => [p.ok, ...p.mal].some((t) => /(todas|ninguna) (de )?las anteriores|a y b/i.test(t))).map((p) => p.id))
  nada(`${e.manual}: los ids de las respuestas no chocan`, ps.filter((p) => new Set([p.ok, ...p.mal].map((t) => idDeOpcion(p.id, t))).size !== p.mal.length + 1).map((p) => p.id))
  nada(`${e.manual}: sin textos vacíos`, ps.filter((p) => [p.t, p.ok, ...p.mal].some((t) => !t.trim())).map((p) => p.id))
  // Truco de examen mal hecho: la buena es siempre la más larga. Que no pase en más de la mitad
  const larga = ps.filter((p) => p.mal.every((x) => p.ok.length > x.length + 3)).length
  ok(`${e.manual}: la buena no es casi siempre la más larga`, larga / ps.length <= 0.5, `${larga} de ${ps.length}`)
  if (process.argv.includes('-v')) console.log(`        (la más larga en ${larga} de ${ps.length})`)
  nada(`${e.manual}: nada para comerciales ni «coger»`, ps.flatMap((p) => [p.t, p.ok, ...p.mal, p.por ?? '']).filter((t) => /comerciales|\bleads?\b|cold calling|cualificada|objecion|\bcog(er|e|es|emos|ido|iendo)\b/i.test(t)).map((t) => t.slice(0, 60)))
}

console.log('Las respuestas no viajan al navegador')
{
  const raiz = join(__dirname, '../..')
  const cliente = ['components/sops'].flatMap((d) => readdirSync(join(raiz, d)).filter((f) => /\.tsx?$/.test(f)).map((f) => join(raiz, d, f)))
    .filter((f) => /^['"]use client['"]/.test(readFileSync(f, 'utf8').trimStart()))
  nada('ningún componente de cliente importa lib/sops/examenes', cliente.filter((f) => /from ['"][^'"]*sops\/examenes['"/]/.test(readFileSync(f, 'utf8'))).map((f) => f.replace(raiz, '')))
  nada('lib/sops/examen.ts no importa preguntas', /from ['"]\.\/examenes/.test(readFileSync(join(__dirname, 'examen.ts'), 'utf8')) ? ['examen.ts'] : [])
  const e = EXAMENES[0]
  const hecho = prepararExamen(e)
  ok('lo preparado no lleva la respuesta buena marcada', hecho.every((p) => Object.keys(p).sort().join() === 'id,opciones,t' && p.opciones.every((o) => Object.keys(o).sort().join() === 'id,t')))
  ok('salen las que tocan, sin repetir', hecho.length === cuantasDe(e) && new Set(hecho.map((p) => p.id)).size === hecho.length)
  ok('cada pregunta trae todas sus respuestas', hecho.every((p) => p.opciones.length === (e.preguntas.find((x) => x.id === p.id)?.mal.length ?? -1) + 1))
  // Barajar de verdad: en 200 tandas, la buena no cae siempre en el mismo sitio
  const sitios = new Set<number>()
  for (let i = 0; i < 200; i++) { const p = prepararExamen(e)[0]; const q = e.preguntas.find((x) => x.id === p.id)!; sitios.add(p.opciones.findIndex((o) => o.t === q.ok)) }
  ok('la buena cambia de sitio', sitios.size >= 3)
}

console.log('Corregir')
{
  const e = EXAMENES[0]
  const n = cuantasDe(e)
  const ids = e.preguntas.slice(0, n).map((p) => p.id)
  const buenas = Object.fromEntries(e.preguntas.slice(0, n).map((p) => [p.id, idDeOpcion(p.id, p.ok)]))
  const todo = corregir(e, ids, buenas)
  ok('todo bien: aprobado con todas', !('error' in todo) && todo.aprobado && todo.aciertos === n)
  const malas = { ...buenas }
  for (const p of e.preguntas.slice(0, n - hacenFalta(n) + 1)) malas[p.id] = idDeOpcion(p.id, p.mal[0])
  const justo = corregir(e, ids, malas)
  ok(`con ${hacenFalta(n) - 1} de ${n} se suspende`, !('error' in justo) && !justo.aprobado && justo.aciertos === hacenFalta(n) - 1)
  const sin = corregir(e, ids, { [ids[0]]: 'inventado', [ids[1]]: 42 })
  ok('una sin contestar o con un id inventado cuenta como fallada', !('error' in sin) && sin.aciertos === 0 && sin.respuestas[0].elegida === null)
  ok('menos preguntas de las que tocan: no se corrige', 'error' in corregir(e, ids.slice(1), buenas))
  ok('preguntas repetidas: no se corrige', 'error' in corregir(e, [...ids.slice(1), ids[1]], buenas))
  ok('una pregunta que no es de este examen: no se corrige', 'error' in corregir(e, [...ids.slice(1), 'otra'], buenas))
  ok('8 de 10 aprueba y 7 no', hacenFalta(10) === 8 && hacenFalta(8) === 7 && hacenFalta(12) === 10)
  if (!('error' in justo)) {
    const r = resultadoDe(e, justo, (s) => `Sección ${s}`)
    ok('suspendido: dice cuáles y dónde, pero no la buena', r.falladas.length === n - hacenFalta(n) + 1 && r.falladas.every((f) => !f.correcta && f.donde.startsWith('Sección')))
  }
  const casi = { ...buenas, [ids[0]]: idDeOpcion(ids[0], e.preguntas[0].mal[1]) }
  const aprobado = corregir(e, ids, casi)
  if (!('error' in aprobado)) ok('aprobado: enseña la buena de la fallada', resultadoDe(e, aprobado, () => '').falladas[0]?.correcta === e.preguntas[0].ok)
}

console.log('El panel de los administradores')
{
  const r = (id: string, ok: boolean, elegida = ok ? 'bien' : 'mal') => ({ id, pregunta: `¿${id}?`, seccion: 's1', elegida, correcta: 'bien', ok })
  const intentos: Intento[] = [
    { user_id: 'ana', manual: 'ppc', aciertos: 6, total: 10, aprobado: false, respuestas: [r('a', false, 'x'), r('b', false), r('c', true)], entregado_at: '2026-12-22T09:00:00Z' },
    { user_id: 'ana', manual: 'ppc', aciertos: 9, total: 10, aprobado: true, respuestas: [r('a', false, 'y'), r('b', true), r('c', true)], entregado_at: '2026-12-22T10:00:00Z' },
    { user_id: 'luis', manual: 'ppc', aciertos: 5, total: 10, aprobado: false, respuestas: [r('a', false, 'x'), r('b', true)], entregado_at: '2026-12-22T11:00:00Z' },
    { user_id: 'luis', manual: 'buybox', aciertos: 8, total: 10, aprobado: true, respuestas: [r('z', true)], entregado_at: '2026-12-22T12:00:00Z' },
  ]
  const equipo = [{ id: 'ana', nombre: 'Ana', puesto: 'gestion_administrativa' }, { id: 'eva', nombre: 'Eva', puesto: 'gestion_administrativa' }]
  const p = resumirIntentos(intentos, equipo, new Map([['luis', { id: 'luis', nombre: 'Luis', puesto: 'comercial' }]]))
  const ana = p.personas.find((x) => x.id === 'ana')!
  const ppc = ana.manuales.find((m) => m.manual === 'ppc')!
  ok('cuenta intentos y suspensos por persona', ana.intentos === 2 && ana.suspensos === 1 && ana.aprobados === 1)
  ok('aprobado = la fecha del primero que aprobó', ppc.aprobado === '2026-12-22T10:00:00Z' && ppc.mejor.aciertos === 9)
  ok('cuántas veces ha fallado cada pregunta y qué contestó', ppc.falladas[0].id === 'a' && ppc.falladas[0].veces === 2 && ppc.falladas[0].elegidas.join() === 'x,y')
  ok('el historial va del primero al último', ppc.historial.map((h) => h.aprobado).join() === 'false,true')
  ok('sale quien tendría que hacerlo aunque no haya hecho ninguno', p.personas.some((x) => x.id === 'eva' && x.intentos === 0 && x.ultimo === null))
  ok('sale quien ha hecho alguno aunque no sea administrativo', p.personas.some((x) => x.id === 'luis' && x.nombre === 'Luis'))
  ok('el que hizo el último examen va primero', p.personas[0].id === 'luis' && p.personas[p.personas.length - 1].id === 'eva')
  const a = p.preguntas.find((q) => q.id === 'a')!
  ok('la más fallada del equipo va primero, con a cuántos', p.preguntas[0].id === 'a' && a.falladas === 3 && a.preguntadas === 3 && a.personas === 2)
  ok('las que nadie falla no salen', !p.preguntas.some((q) => q.id === 'c' || q.id === 'z'))
  ok('los totales cuadran', p.totales.intentos === 4 && p.totales.aprobados === 2 && p.totales.suspensos === 2 && p.totales.personas === 2)
}

console.log(`\n${comprobaciones} comprobaciones, ${fallos} fallos`)
if (fallos) process.exit(1)

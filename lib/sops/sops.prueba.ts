/**
 * El contenido de los SOP's no tiene quien lo valide al guardar: se escribe aquí y se sube. Esta prueba caza lo que se rompe al escribir: enlaces a secciones que
 * no existen, capturas sin fichero o con más números que explicaciones, tablas descuadradas, palabras del glosario repetidas y apps del menú sin explicar.
 *   npx tsx lib/sops/sops.prueba.ts
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { apps, APPS_DEL_PORTAL, APPS_SOLO_ADMIN } from '@/lib/config/apps'
import { esDelEquipo } from './acceso'
import { CAMINOS } from './empezar'
import { figura, HAY_FIGURA } from './figuras'
import { GLOSARIO, TEMAS } from './glosario'
import { gruposDeHerramientas, HERRAMIENTAS, sinContar } from './herramientas'
import { AREAS, MANUALES, manualPorId } from './manuales'
import { buscadorDeTerminos, buscar, conGlosario, indiceDeBusqueda, minutosDe, normal, piezas, plano, recorte, seccionesDe, textosDe } from './texto'
import type { MedidaDeCaptura } from './tipos'

let fallos = 0, comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  if (!bien || process.argv.includes('-v')) console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const nada = (n: string, malos: string[]) => ok(n, malos.length === 0, malos.slice(0, 6).join(' | '))
const repetidos = (l: string[]) => [...new Set(l.filter((x, i) => l.indexOf(x) !== i))]

const RAIZ = join(__dirname, '../..')
const CARPETA = join(RAIZ, 'recursos/sops/capturas')
const MEDIDAS = JSON.parse(readFileSync(join(CARPETA, 'capturas.json'), 'utf8')) as Record<string, MedidaDeCaptura>
const existe = (ref: string) => { const [m, s] = ref.split('/'); const x = manualPorId(m); return !!x && seccionesDe(x).some((y) => y.id === s) }

console.log('\nManuales')
nada('los ids de los manuales no se repiten', repetidos(MANUALES.map((m) => m.id)))
nada('cada manual está en un área que existe', MANUALES.filter((m) => !AREAS.some((a) => a.id === m.area)).map((m) => m.id))
nada('la app de cada manual existe', MANUALES.filter((m) => m.app && !apps.some((a) => a.id === m.app)).map((m) => m.id))
const usadas = new Set(MANUALES.flatMap((m) => m.portada ?? []))
for (const m of MANUALES) {
  const ss = seccionesDe(m), ids = ss.map((s) => s.id)
  nada(`${m.id}: los ids de sección no se repiten`, repetidos(ids))
  nada(`${m.id}: los ids solo llevan letras y números`, ids.filter((i) => !/^\w+$/.test(i)))
  ok(`${m.id}: las secciones van numeradas seguidas`, ss.every((s, i) => Number(s.n) === i + 1))
  const textos = ss.flatMap((s) => [s.titulo, ...s.b.flatMap(textosDe)].map((t) => ({ s: s.id, t })))
  nada(`${m.id}: todos los enlaces llevan a una sección que existe`, textos.flatMap(({ s, t }) => piezas(t).filter((p) => p.a && !ids.includes(p.a)).map((p) => `${s} → ${p.a}`)))
  nada(`${m.id}: no queda ninguna marca suelta en el texto`, textos.filter(({ t }) => /\*\*|==|__|\{[sl]:/.test(plano(t))).map(({ s, t }) => `${s}: ${t.slice(0, 60)}`))
  nada(`${m.id}: ninguna sección vacía`, ss.filter((s) => s.b.length === 0).map((s) => s.id))
  for (const s of ss) for (const b of s.b) {
    if (b.k === 't') ok(`${m.id}/${s.id}: la tabla cuadra`, b.rows.every((r) => r.length === b.w.length) && (!b.head || b.head.length === b.w.length))
    if (b.k === 'fig') ok(`${m.id}/${s.id}: existe el dibujo ${b.id}`, HAY_FIGURA(b.id) && figura(b.id).startsWith('<svg'))
    if (b.k === 'cap') {
      usadas.add(b.id)
      const med = MEDIDAS[b.id]
      ok(`${m.id}/${s.id}: la captura ${b.id} está medida`, !!med)
      if (med) ok(`${m.id}/${s.id}: ${b.id} explica todos sus números`, med.marcas.length === b.marcas.length && med.marcas.every(Boolean), `${med.marcas.length} números y ${b.marcas.length} explicaciones`)
    }
  }
}

console.log('Capturas')
const ficheros = readdirSync(CARPETA).filter((f) => f.endsWith('.webp')).map((f) => f.replace('.webp', ''))
nada('cada medida tiene su fichero', Object.keys(MEDIDAS).filter((i) => !existsSync(join(CARPETA, `${i}.webp`))))
nada('cada fichero está medido y se usa en algún manual', ficheros.filter((i) => !MEDIDAS[i] || !usadas.has(i)))
nada('los números caen dentro de su captura', Object.entries(MEDIDAS).filter(([, m]) => m.marcas.some((x) => x && (x[0] < 0 || x[0] > 100 || x[1] < 0 || x[1] > 100))).map(([i]) => i))
nada('ninguna pesa más de 400 KB', ficheros.filter((i) => readFileSync(join(CARPETA, `${i}.webp`)).length > 400_000))

console.log('Glosario')
nada('ninguna palabra repetida, tampoco entre los alias', repetidos(GLOSARIO.flatMap((t) => [t.t, ...(t.alias ?? [])]).map(normal)))
nada('todos los temas existen', GLOSARIO.filter((t) => !TEMAS.some((x) => x.id === t.tema)).map((t) => t.t))
nada('«dónde se explica» lleva a una sección que existe', GLOSARIO.filter((t) => t.ver && !existe(t.ver)).map((t) => `${t.t} → ${t.ver}`))
{
  const b = buscadorDeTerminos(GLOSARIO)
  const marcar = (t: string, usados = new Set<string>()) => conGlosario(piezas(t), b, usados, 'x/x').filter((p) => p.g).map((p) => p.t)
  const usados = new Set<string>()
  ok('un término se subraya solo la primera vez', marcar('El SKU es tuyo.', usados).join() === 'SKU' && marcar('Otro SKU.', usados).length === 0)
  ok('«FBA…» es un número de envío, no el término', marcar('El número empieza por FBA… y tiene letras.').length === 0)
  ok('no se subraya dentro de otra palabra', marcar('SKUPERO').length === 0)
}

console.log('Por dónde empezar y herramientas')
nada('cada paso existe', CAMINOS.flatMap((c) => c.pasos).filter((p) => p !== 'glosario' && p !== 'herramientas' && !existe(p)))
nada('ninguna herramienta repetida', repetidos(HERRAMIENTAS.map((h) => h.id)))
nada('todas son apps del ERP', HERRAMIENTAS.filter((h) => !apps.some((a) => a.id === h.id)).map((h) => h.id))
nada('las del ERP están todas explicadas (menos el portal de clientes)', sinContar().filter((i) => !APPS_DEL_PORTAL.has(i as never)))
{
  const suyas = gruposDeHerramientas(false).flatMap((g) => g.ids)
  nada('a un empleado no se le enseñan las de solo administradores', suyas.filter((i) => APPS_SOLO_ADMIN.has(i) || i === 'users' || i === 'actividad'))
}

console.log('Buscar')
const fichas = indiceDeBusqueda(MANUALES)
ok('«métricas» se encuentra sin tilde y va primero por el título', buscar(fichas, 'metricas')[0]?.id === 'metricas')
ok('una búsqueda vacía o de una letra no devuelve nada', buscar(fichas, '').length === 0 && buscar(fichas, ' ').length === 0)
ok('lo que no existe no aparece', buscar(fichas, 'xyzzy').length === 0)
ok('el recorte enseña lo buscado', normal(recorte(fichas[4].texto, 'amazon')).includes('amazon'))
ok('los minutos son razonables', MANUALES.every((m) => minutosDe(seccionesDe(m)) > 3 && minutosDe(seccionesDe(m)) < 180))

console.log('Quién entra')
ok('administradores y empleados sí', esDelEquipo('admin') && esDelEquipo('employee'))
ok('partners, clientes, jugadores y sin rol no', !['partner', 'cliente', 'jugador', '', null, undefined].some((r) => esDelEquipo(r)))

console.log(`\n${comprobaciones} comprobaciones, ${fallos} fallos`)
if (fallos) process.exit(1)

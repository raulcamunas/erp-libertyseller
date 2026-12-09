import { aparienciaDeClientes, claveDeNombre, emojiDeGasto, posicionesTrasMover } from './apariencia'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d: unknown = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien ? '' : ` -> ${JSON.stringify(d)}`}`)
}
const igual = (n: string, a: unknown, b: unknown) => ok(n, JSON.stringify(a) === JSON.stringify(b), a)

console.log('Claves de nombre')
igual('sin tildes ni forma legal', claveDeNombre('Zapaterías Basoco, S.L.'), 'zapateriasbasoco')
igual('sin espacios', [claveDeNombre('Cobo Family'), claveDeNombre('Cobofamily')], ['cobofamily', 'cobofamily'])
igual('LLC fuera', claveDeNombre('Portico LLC'), 'portico')

console.log('Emoticono de cada cliente (los nombres reales del 9 dic 2026)')
const tesoreria = [
  { id: 'ct', name: 'Creative Toys' },
  { id: 'zb', name: 'Zapaterias Basoco S.L' },
  { id: 'gfy', name: 'GFY Logis tic S.L (Jamones Tapas Party + Pokershop)' },
  { id: 'og', name: 'Ocio Global Import S.L' },
  { id: 'sl', name: 'Shoplamp' },
  { id: 'yb', name: 'Yo By Yolanda' },
  { id: 'alp', name: 'ALP Global Ventures' },
  { id: 'pl', name: 'Portico LLC' },
  { id: 'eg', name: 'Eduardo Gómez' },
  { id: 'go', name: 'Google' },
]
const erp = [
  { name: 'ShoesF', treasury_client_id: 'zb' },
  { name: 'SHOPLAMP', treasury_client_id: 'sl' },
  { name: 'Lenobotics', treasury_client_id: 'og' },
  { name: 'Portico LLC', treasury_client_id: 'pl' },
  { name: 'Creative Toys', treasury_client_id: 'ct' },
  { name: 'Ham Master', treasury_client_id: 'gfy' },
]
const tareas = [
  { nombre: 'ALP Global', icono: '🚽', color: 'orange' },
  { nombre: 'Lenobotics', icono: '🤖', color: 'purple' },
  { nombre: 'Portico', icono: '🇺🇸', color: 'brown' },
  { nombre: 'Shoplamp', icono: '💡', color: 'yellow' },
  { nombre: 'ShoesF', icono: '👞', color: 'blue' },
  { nombre: 'Jamones Tapas Party', icono: '🐖', color: 'pink' },
  { nombre: 'Yo by Yolanda', icono: '💇🏻‍♀️', color: 'green' },
  { nombre: 'Creative Toys', icono: '🎯', color: 'red' },
  { nombre: 'Sin icono', icono: null, color: 'red' },
]
const a = aparienciaDeClientes(tesoreria, erp, tareas)
igual('por el cliente del ERP enlazado (ShoesF es Basoco)', a.zb, { emoji: '👞', tono: 'azul' })
igual('Ocio Global es Lenobotics por el enlace', a.og?.emoji, '🤖')
igual('por lo de dentro del paréntesis (Jamones Tapas Party)', a.gfy?.emoji, '🐖')
igual('por nombre con mayúsculas distintas', a.yb, { emoji: '💇🏻‍♀️', tono: 'verde' })
igual('«ALP Global Ventures» contiene «ALP Global»', a.alp?.emoji, '🚽')
igual('Portico por el enlace, en ámbar (brown)', a.pl, { emoji: '🇺🇸', tono: 'ambar' })
igual('sin ficha, nada (sale con iniciales)', [a.eg, a.go], [undefined, undefined])
igual('una ficha no se reparte a dos', Object.values(aparienciaDeClientes([{ id: 'a', name: 'Shoplamp' }, { id: 'b', name: 'Shoplamp España' }], [], tareas)).length, 1)

console.log('Emoticono de cada gasto (los de la captura)')
igual('los de software', ['Claude nuestro', 'Keepa', 'Google ONE', 'Sellerboard', 'Helium', 'Metricool', 'Rinkel', 'Hubstaff', 'Supabase', 'Google Workspace', 'Claude administrativos'].map((c) => emojiDeGasto(c, 'software')), [
  '🧠', '📈', '☁️', '📊', '🎈', '📅', '📞', '⏱️', '🗄️', '📧', '🧠',
])
igual('sin reconocer: el de su categoría', [emojiDeGasto('Nuevo gasto', 'software'), emojiDeGasto('Nuevo gasto', 'marketing'), emojiDeGasto('xyz', 'otros')], ['🧩', '📣', '🧾'])
igual('con tildes', emojiDeGasto('Formación de ventas', 'otros'), '🎓')

console.log('Arrastrar clientes')
const orden = [
  { id: 'a', position: 1 },
  { id: 'b', position: 2 },
  { id: 'c', position: 3 },
  { id: 'd', position: 4 },
]
igual('bajar el primero al tercero: solo cambian los tres de arriba', posicionesTrasMover(orden, 'a', 'c'), [
  { id: 'b', position: 1 },
  { id: 'c', position: 2 },
  { id: 'a', position: 3 },
])
igual('subir el último al primero', posicionesTrasMover(orden, 'd', 'a'), [
  { id: 'd', position: 1 },
  { id: 'a', position: 2 },
  { id: 'b', position: 3 },
  { id: 'c', position: 4 },
])
igual('soltar en su sitio no cambia nada', posicionesTrasMover(orden, 'b', 'b'), [])
igual('las posiciones repetidas o vacías se arreglan', posicionesTrasMover([{ id: 'x', position: 19 }, { id: 'y', position: 19 }, { id: 'z', position: null }], 'z', 'x'), [
  { id: 'z', position: 1 },
  { id: 'x', position: 2 },
  { id: 'y', position: 3 },
])

console.log(`\n${comprobaciones - fallos}/${comprobaciones} bien`)
if (fallos > 0) process.exit(1)

import { bloqueosCopiados, columnaDeCopia, cuerpoCopiado, entradaDeCopia, esPegadoDeTareas, leerPortapapeles, subtareasCopiadas, textoDeTareas, VIDA_DEL_PORTAPAPELES_MS, type OrigenDeCopia } from '@/lib/tareas-clientes/copiar'
import type { Bloque } from '@/lib/tareas-clientes/bloques'

let fallos = 0
let comprobaciones = 0
function igual(nombre: string, real: unknown, esperado: unknown) {
  comprobaciones += 1
  const a = JSON.stringify(real)
  const b = JSON.stringify(esperado)
  const bien = a === b
  if (!bien) fallos += 1
  console.log(`  ${bien ? 'OK  ' : 'MAL '}  ${nombre}${bien ? '' : ` → ${a}, esperaba ${b}`}`)
}

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const ESTADOS = ['Backlog', 'En progreso', 'En revisión', 'Hecho']

const cuerpo: Bloque[] = [
  { id: 'b1', tipo: 'h2', texto: [{ t: 'Pasos' }], notion_id: 'n-1' },
  { id: 'b2', tipo: 'tarea', texto: [{ t: 'Títulos' }], hecho: true, notion_id: 'n-2' },
  { id: 'b3', tipo: 'tarea', texto: [{ t: 'Bullets' }], hecho: false },
  { id: 'b4', tipo: 'tabla', texto: [], filas: [[[{ t: 'a' }], [{ t: 'b' }]]], filaIds: ['fila-n-1'], notion_id: 'n-4' },
]

const original: OrigenDeCopia = {
  id: U(1),
  cliente_id: U(100),
  titulo: 'SEO De los productos en España',
  icono: '🔎',
  color: null,
  portada: {},
  estado: 'En progreso',
  departamento: 'SEO',
  etiquetas: ['ES'],
  fecha_inicio: '2026-12-10',
  fecha_fin: null,
  fecha_con_hora: false,
  progreso: 50,
  url: null,
  responsables: [U(10), U(11)],
  visible_cliente: false,
  contenido: cuerpo,
  bloqueada_por: [U(2)],
  propiedades: { Prioridad: 'Alta' },
}

/* ---- Lo que lleva la copia ---- */
const enElMismo = entradaDeCopia(original, { clienteId: U(100), estados: ESTADOS, personas: new Set([U(10), U(11)]) })
igual('mismo cliente: título, icono, departamento, etiquetas, fecha, progreso y responsables tal cual', [enElMismo.campos.titulo, enElMismo.campos.icono, enElMismo.campos.departamento, enElMismo.campos.etiquetas, enElMismo.campos.fecha_inicio, enElMismo.campos.progreso, enElMismo.campos.responsables, enElMismo.responsablesFuera], ['SEO De los productos en España', '🔎', 'SEO', ['ES'], '2026-12-10', 50, [U(10), U(11)], 0])
igual('mismo cliente: misma columna', enElMismo.campos.estado, 'En progreso')
igual('las etiquetas son una lista nueva (no la misma de la original)', enElMismo.campos.etiquetas !== original.etiquetas, true)

const enOtro = entradaDeCopia(original, { clienteId: U(200), estados: ['Pendiente', 'En progreso', 'Hecho'], personas: new Set([U(11)]) })
igual('otro cliente: fuera el responsable sin acceso, y se cuenta', [enOtro.campos.responsables, enOtro.responsablesFuera], [[U(11)], 1])
igual('otro cliente que tiene la columna: la misma', enOtro.campos.estado, 'En progreso')

/* ---- La columna ---- */
igual('la columna pedida manda si el destino la tiene', columnaDeCopia({ estado: 'En progreso' }, { estados: ESTADOS, estadoPedido: 'En revisión' }), 'En revisión')
igual('la pedida no existe en el destino: la de la original', columnaDeCopia({ estado: 'En progreso' }, { estados: ESTADOS, estadoPedido: 'Bloqueado' }), 'En progreso')
igual('ni la pedida ni la de la original: la primera del destino', columnaDeCopia({ estado: 'Esperando' }, { estados: ['Por hacer', 'Hecho'], estadoPedido: null }), 'Por hacer')
igual('un destino sin columnas: ninguna (el servidor pone la suya)', columnaDeCopia({ estado: 'X' }, { estados: [] }), null)

/* ---- Fechas ---- */
const conHora = entradaDeCopia({ ...original, fecha_inicio: '2026-12-10T09:30:00+00:00', fecha_fin: '2026-12-10T11:00:00+00:00', fecha_con_hora: true }, { clienteId: U(100), estados: ESTADOS, personas: new Set() })
igual('fecha con hora: entera', [conHora.campos.fecha_inicio, conHora.campos.fecha_fin], ['2026-12-10T09:30:00+00:00', '2026-12-10T11:00:00+00:00'])
const soloDia = entradaDeCopia({ ...original, fecha_inicio: '2026-12-10T00:00:00+00:00', fecha_fin: '2026-12-12T00:00:00+00:00', fecha_con_hora: false }, { clienteId: U(100), estados: ESTADOS, personas: new Set() })
igual('fecha de solo día que viene como fecha-hora: se queda en el día (sin huso)', [soloDia.campos.fecha_inicio, soloDia.campos.fecha_fin], ['2026-12-10', '2026-12-12'])

/* ---- El cuerpo ---- */
const copiado = cuerpoCopiado(cuerpo)
igual('el cuerpo: mismos bloques, mismo texto y casillas como estaban', copiado.map((b) => [b.tipo, b.texto.map((s) => s.t).join(''), b.hecho ?? null]), cuerpo.map((b) => [b.tipo, b.texto.map((s) => s.t).join(''), b.hecho ?? null]))
igual('… con identificadores nuevos y distintos entre sí', copiado.every((b, i) => b.id !== cuerpo[i].id) && new Set(copiado.map((b) => b.id)).size === copiado.length, true)
igual('… y sin nada de Notion (ni bloque ni filas de tabla)', copiado.map((b) => [b.notion_id ?? null, b.filaIds ?? null]), [[null, null], [null, null], [null, null], [null, [null]]])
igual('la original no se toca', [cuerpo[0].id, cuerpo[0].notion_id, cuerpo[3].filaIds], ['b1', 'n-1', ['fila-n-1']])
igual('sin cuerpo: vacío', cuerpoCopiado(null), [])

/* ---- Subtareas ---- */
const subs = [
  { titulo: 'Segunda', hecha: true, responsable_id: U(11), fecha: null, orden: 7 },
  { titulo: 'Primera', hecha: false, responsable_id: U(10), fecha: '2026-12-12', orden: 3 },
]
igual('subtareas: en su orden, como estaban, y el responsable sin acceso se queda vacío', subtareasCopiadas(subs, new Set([U(10)])), [
  { titulo: 'Primera', hecha: false, responsable_id: U(10), fecha: '2026-12-12', orden: 1 },
  { titulo: 'Segunda', hecha: true, responsable_id: null, fecha: null, orden: 2 },
])

/* ---- Dependencias ---- */
const copias = new Map([[U(2), U(902)]])
igual('depende de una que se ha copiado a la vez: de su copia', bloqueosCopiados([U(2)], copias, true), [U(902)])
igual('depende de una que no se ha copiado, mismo cliente: de la misma', bloqueosCopiados([U(3)], copias, true), [U(3)])
igual('otro cliente: solo las copiadas a la vez', bloqueosCopiados([U(2), U(3)], copias, false), [U(902)])
igual('sin dependencias', bloqueosCopiados(null, copias, true), [])

/* ---- Portapapeles ---- */
const ahora = Date.parse('2026-12-10T12:00:00Z')
const texto = textoDeTareas(['SEO De los productos en España', '  '])
igual('el texto que va al portapapeles: un título por línea', texto, 'SEO De los productos en España\nSin título')
const guardado = JSON.stringify({ ids: [U(1), U(2), 5], texto, escrito: true, en: ahora - 1000 })
igual('lo guardado se lee (y lo que no es un id se ignora)', leerPortapapeles(guardado, ahora)?.ids, [U(1), U(2)])
igual('caduca a los 7 días', leerPortapapeles(JSON.stringify({ ids: [U(1)], texto, escrito: true, en: ahora - VIDA_DEL_PORTAPAPELES_MS - 1 }), ahora), null)
igual('basura o nada: null', [leerPortapapeles('no es json', ahora), leerPortapapeles(null, ahora), leerPortapapeles(JSON.stringify({ ids: [] , en: ahora }), ahora)], [null, null, null])
const p = leerPortapapeles(guardado, ahora)
igual('⌘V con nuestro texto en el portapapeles: pega tareas (también con saltos de Windows)', [esPegadoDeTareas(p, texto), esPegadoDeTareas(p, texto.replace(/\n/g, '\r\n'))], [true, true])
igual('⌘V después de copiar otra cosa: no pega tareas viejas', esPegadoDeTareas(p, 'https://www.amazon.es/dp/B000'), false)
const sinEscribir = leerPortapapeles(JSON.stringify({ ids: [U(1)], texto, escrito: false, en: ahora }), ahora)
igual('si no se pudo escribir en el portapapeles: pega con el portapapeles vacío, no con texto ajeno', [esPegadoDeTareas(sinEscribir, ''), esPegadoDeTareas(sinEscribir, 'otra cosa')], [true, false])
igual('sin nada copiado: nunca', esPegadoDeTareas(null, ''), false)

console.log(`\n${fallos === 0 ? 'TODO BIEN' : `HAY ${fallos} FALLOS`} (${comprobaciones} comprobaciones)`)
process.exit(fallos === 0 ? 0 : 1)

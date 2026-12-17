import { elegirDestinatarios, textosDelPaso, urlDelPaso } from './avisos-cliente-reglas'
import { esReciente, firmaDelPulso, tocaContarlo, vueltasQueSaltar, AUTOGUARDADO_CADA_MS } from './pulso'

let fallos = 0
const ok = (n: string, real: unknown, esp: unknown) => {
  const bien = JSON.stringify(real) === JSON.stringify(esp)
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK  ' : 'FALLA'} ${n}${bien ? '' : ` -> esperado ${JSON.stringify(esp)}, real ${JSON.stringify(real)}`}`)
}

const RAUL = 'raul', MARIO = 'mario', DANIELLA = 'daniella', PATRICIA = 'patricia', CARLA = 'carla', CLIENTE = 'cliente-externo', PARTNER = 'partner'
const perfiles = [
  { id: RAUL, role: 'admin' },
  { id: MARIO, role: 'admin' },
  { id: DANIELLA, role: 'employee' },
  { id: PATRICIA, role: 'employee' },
  { id: CARLA, role: 'employee' },
  { id: CLIENTE, role: 'client' },
  { id: PARTNER, role: 'partner' },
]
const grupo = [RAUL, MARIO, DANIELLA, PATRICIA]
const ids = (d: { ids: string[] }) => [...d.ids].sort()

console.log('\n=== A QUIÉN SE AVISA ===')
ok('gestora Patricia → los dos admins y Patricia (no Daniella)', ids(elegirDestinatarios({ perfiles, gestorId: PATRICIA, conAcceso: [], grupo })), [MARIO, PATRICIA, RAUL])
ok('… y sale de Tareas', elegirDestinatarios({ perfiles, gestorId: PATRICIA, conAcceso: [], grupo }).origen, 'tareas')
ok('gestora + Carla marcada en «Quién ve qué»', ids(elegirDestinatarios({ perfiles, gestorId: DANIELLA, conAcceso: [CARLA], grupo })), [CARLA, DANIELLA, MARIO, RAUL])
ok('sin gestor ni nadie marcado → el grupo de siempre', ids(elegirDestinatarios({ perfiles, gestorId: null, conAcceso: [], grupo })), [DANIELLA, MARIO, PATRICIA, RAUL])
ok('… y lo dice', elegirDestinatarios({ perfiles, gestorId: null, conAcceso: [], grupo }).origen, 'grupo')
ok('un admin que gestiona → solo admins, sin tirar del grupo', ids(elegirDestinatarios({ perfiles, gestorId: MARIO, conAcceso: [], grupo })), [MARIO, RAUL])
ok('un cliente o un partner marcados no reciben nada', ids(elegirDestinatarios({ perfiles, gestorId: CLIENTE, conAcceso: [PARTNER], grupo })), [DANIELLA, MARIO, PATRICIA, RAUL])
ok('un gestor que ya no existe → el grupo', elegirDestinatarios({ perfiles, gestorId: 'borrado', conAcceso: [], grupo }).origen, 'grupo')
ok('sin repetidos (gestora también marcada)', elegirDestinatarios({ perfiles, gestorId: PATRICIA, conAcceso: [PATRICIA], grupo }).ids.length, 3)
ok('el grupo tampoco cuela a un cliente', ids(elegirDestinatarios({ perfiles, gestorId: null, conAcceso: [], grupo: [CLIENTE, DANIELLA] })), [DANIELLA, MARIO, RAUL])

console.log('\n=== LO QUE DICE ===')
const base = { cliente: 'Solter', envio: 'Envío diciembre', unidades: 150, cajas: 3, desde: 'enlace' as const }
ok('propuesta aceptada con un cambio', textosDelPaso('propuesta_aceptada', { ...base, cambios: 1 }), { titulo: 'Solter ha aceptado la propuesta', cuerpo: '«Envío diciembre» (150 ud), con 1 cambio. Revísala y apruébala.' })
ok('propuesta aceptada tal cual, con comentario', textosDelPaso('propuesta_aceptada', { ...base, cambios: 0, comentario: '  Las del 44 no  ' }).cuerpo, '«Envío diciembre» (150 ud), tal cual se la mandamos. Revísala y apruébala. Comenta: «Las del 44 no».')
ok('aprobada desde su usuario', textosDelPaso('aprobada', { ...base, desde: 'cliente' }), { titulo: 'Solter ha aprobado el envío', cuerpo: '«Envío diciembre» (150 ud) está aprobado. Ya se pueden imprimir las etiquetas.' })
ok('encaje terminado (el texto de siempre)', textosDelPaso('encaje_terminado', base), { titulo: 'Solter ha terminado de encajar', cuerpo: '«Envío diciembre» (150 ud · 3 cajas) está lista para enviar, desde su enlace. Toca crear el envío en Amazon.' })
ok('una sola caja', textosDelPaso('encaje_terminado', { ...base, cajas: 1, desde: 'cliente' }).cuerpo, '«Envío diciembre» (150 ud · 1 caja) está lista para enviar. Toca crear el envío en Amazon.')
ok('cajas reabiertas', textosDelPaso('cajas_reabiertas', { ...base, desde: 'cliente' }).titulo, 'Solter ha vuelto a abrir las cajas')
ok('sin nombre de envío', textosDelPaso('aprobada', { ...base, envio: null, unidades: 0 }).cuerpo, '«su envío» está aprobado, desde su enlace. Ya se pueden imprimir las etiquetas.')
const largo = textosDelPaso('propuesta_aceptada', { ...base, cliente: 'X'.repeat(200), comentario: 'y'.repeat(500) })
ok('títulos y textos caben en la campana', [largo.titulo.length <= 100, largo.cuerpo.length <= 260], [true, true])
ok('la dirección del aviso', urlDelPaso('c1', 'r1'), '/dashboard/remesas?vista=cliente&cliente=c1&remesa=r1')

console.log('\n=== EL PULSO ===')
ok('firma de un apunte', firmaDelPulso({ id: 'h1', at: '2026-12-17T13:00:56Z', veces: 8 }), 'h1:2026-12-17T13:00:56Z:8')
ok('un guardado más del cliente cambia la firma', firmaDelPulso({ id: 'h1', at: '2026-12-17T13:00:56Z', veces: 8 }) !== firmaDelPulso({ id: 'h1', at: '2026-12-17T13:01:02Z', veces: 9 }), true)
ok('sin apuntes', firmaDelPulso(null), 'nada')
const vistos = new Map<string, number>()
const T = Date.parse('2026-12-17T13:00:00Z')
ok('aceptar la propuesta se cuenta siempre', [tocaContarlo({ remesaId: 'r', accion: 'propuesta_aceptada' }, vistos, T), tocaContarlo({ remesaId: 'r', accion: 'propuesta_aceptada' }, vistos, T + 1000)], [true, true])
ok('las cajas que se guardan solas: la primera sí', tocaContarlo({ remesaId: 'r', accion: 'cajas' }, vistos, T), true)
ok('… la siguiente a los 12 s, no', tocaContarlo({ remesaId: 'r', accion: 'cajas' }, vistos, T + 12_000), false)
ok('… otra remesa sí', tocaContarlo({ remesaId: 'r2', accion: 'cajas' }, vistos, T + 12_000), true)
ok('… pasados 5 minutos, otra vez', tocaContarlo({ remesaId: 'r', accion: 'cajas' }, vistos, T + AUTOGUARDADO_CADA_MS), true)
ok('descargar etiquetas no se cuenta', tocaContarlo({ remesaId: 'r', accion: 'etiquetas' }, vistos, T), false)
ok('reciente: hace 30 s sí, hace 5 min no, fecha rota no', [esReciente('2026-12-17T12:59:30Z', T), esReciente('2026-12-17T12:55:00Z', T), esReciente('nada', T)], [true, false, false])
ok('esperas tras fallos', [0, 1, 2, 3, 4, 5, 9].map(vueltasQueSaltar), [0, 1, 2, 4, 8, 10, 10])

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien')
process.exit(fallos ? 1 : 0)

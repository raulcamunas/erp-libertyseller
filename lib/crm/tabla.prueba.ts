import type { CrmClientWithDetails } from '@/lib/types/crm'
import { contarPorGrupo, enElGrupo, eventosDelCalendario, moverFila, nombreDeLaFila, ordenarAMano, ordenarTabla, semanasDelMes, siguienteOrden, type DatosDeLaFila } from './tabla'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

function cliente(id: string, o: Partial<CrmClientWithDetails> & { nombre?: string; empresa?: string; inicio?: string; status?: string } = {}): CrmClientWithDetails {
  const { nombre, empresa, inicio, status, ...resto } = o
  return {
    id,
    appointment_id: inicio ? `cita-${id}` : null,
    stage: 'nuevo',
    owner_id: null,
    lead_name: inicio ? null : (nombre ?? null),
    lead_email: null,
    lead_phone: null,
    lead_company: inicio ? null : (empresa ?? null),
    revenue_amount: null,
    amazon_link: null,
    contact_role: null,
    website: null,
    country: null,
    marketplaces: null,
    setup_budget: null,
    maintenance_budget: null,
    next_action: null,
    next_action_date: null,
    notes: null,
    closed_at: null,
    preguntas: {},
    created_at: '2026-09-01T10:00:00Z',
    updated_at: '2026-09-01T10:00:00Z',
    ...(inicio ? { appointment: { id: `cita-${id}`, start_time: inicio, lead_name: nombre ?? null, lead_email: null, lead_phone: null, lead_company: empresa ?? null, status: status ?? 'scheduled' } as unknown as CrmClientWithDetails['appointment'] } : {}),
    ...resto,
  } as CrmClientWithDetails
}

const vacios: DatosDeLaFila = { documentos: new Map(), reuniones: new Map(), ultimoContacto: new Map(), nombres: new Map() }
const ids = (cs: CrmClientWithDetails[]) => cs.map((c) => c.id).join(',')

console.log('\n=== grupos ===')
{
  ok('abiertos = todo lo que no está cerrado', enElGrupo('nuevo', 'abiertos') && enElGrupo('negociacion', 'abiertos') && !enElGrupo('ganado', 'abiertos') && !enElGrupo('perdido', 'abiertos'))
  ok('cerrados = ganado + perdido', enElGrupo('ganado', 'cerrado') && enElGrupo('perdido', 'cerrado') && !enElGrupo('nuevo', 'cerrado'))
  ok('todos = todo', enElGrupo('perdido', 'todos') && enElGrupo('nuevo', 'todos'))
  const c = contarPorGrupo([{ stage: 'nuevo' }, { stage: 'propuesta_enviada' }, { stage: 'ganado' }, { stage: 'perdido' }])
  ok('cuentas', c.abiertos === 2 && c.cerrado === 2 && c.todos === 4 && Object.keys(c).length === 3, JSON.stringify(c))
}

console.log('\n=== nombre de la fila ===')
{
  ok('empresa arriba y persona debajo', JSON.stringify(nombreDeLaFila(cliente('a', { nombre: 'Ana', empresa: 'Acme' }))) === '{"titulo":"Acme","persona":"Ana"}')
  ok('sin empresa, la persona', nombreDeLaFila(cliente('a', { nombre: 'Ana' })).titulo === 'Ana')
  ok('la persona igual que la empresa no se repite', nombreDeLaFila(cliente('a', { nombre: 'ACME', empresa: 'Acme' })).persona === null)
  ok('los de la cita ganan (crmContact)', nombreDeLaFila(cliente('a', { nombre: 'Cita', empresa: 'Empresa de la cita', inicio: '2026-12-01T10:00:00Z' })).titulo === 'Empresa de la cita')
  ok('sin nada', nombreDeLaFila(cliente('a')).titulo === 'Sin nombre')
}

console.log('\n=== ordenar ===')
{
  const cs = [
    cliente('b', { empresa: 'Beta', next_action_date: '2026-12-20' }),
    cliente('a', { empresa: 'alfa', next_action_date: null }),
    cliente('c', { empresa: 'Ceta', next_action_date: '2026-12-10' }),
  ]
  ok('fecha hacia arriba, sin fecha al final', ids(ordenarTabla(cs, { columna: 'fecha', sentido: 'asc' }, vacios)) === 'c,b,a', ids(ordenarTabla(cs, { columna: 'fecha', sentido: 'asc' }, vacios)))
  ok('fecha hacia abajo, sin fecha TAMBIÉN al final', ids(ordenarTabla(cs, { columna: 'fecha', sentido: 'desc' }, vacios)) === 'b,c,a')
  ok('nombre sin mirar mayúsculas', ids(ordenarTabla(cs, { columna: 'nombre', sentido: 'asc' }, vacios)) === 'a,b,c')
  const est = [cliente('x', { stage: 'ganado' }), cliente('y', { stage: 'nuevo' }), cliente('z', { stage: 'negociacion' })]
  ok('estado en el orden del embudo', ids(ordenarTabla(est, { columna: 'estado', sentido: 'asc' }, vacios)) === 'y,z,x')
  const d: DatosDeLaFila = { ...vacios, documentos: new Map([['b', 2], ['c', 1]]) }
  ok('documentos', ids(ordenarTabla(cs, { columna: 'documentos', sentido: 'desc' }, d)) === 'b,c,a')
  ok('no cambia la lista de entrada', ids(cs) === 'b,a,c')
  // «Comercial que lo trajo»: el de la cita; los dados de alta a mano (sin cita) van al final
  const conComercial = (id: string, nombre: string | null) => ({ ...cliente(id), appointment: nombre ? ({ comercial: { full_name: nombre } } as unknown as CrmClientWithDetails['appointment']) : null }) as CrmClientWithDetails
  const com = [conComercial('m', null), conComercial('z', 'Sharon'), conComercial('a', 'alejandro')]
  ok('comercial que lo trajo, sin mirar mayúsculas y los manuales al final', ids(ordenarTabla(com, { columna: 'comercial', sentido: 'asc' }, vacios)) === 'a,z,m', ids(ordenarTabla(com, { columna: 'comercial', sentido: 'asc' }, vacios)))
}

console.log('\n=== clic en la cabecera ===')
{
  const a = siguienteOrden(null, 'fecha')
  const b = siguienteOrden(a, 'fecha')
  const c = siguienteOrden(b, 'fecha')
  ok('fecha: arriba, abajo, nada', a?.sentido === 'asc' && b?.sentido === 'desc' && c === null)
  const d = siguienteOrden(null, 'documentos')
  ok('documentos empieza por los que más tienen', d?.sentido === 'desc' && siguienteOrden(d, 'documentos')?.sentido === 'asc' && siguienteOrden(siguienteOrden(d, 'documentos'), 'documentos') === null)
  ok('otra columna empieza de nuevo', siguienteOrden({ columna: 'fecha', sentido: 'desc' }, 'nombre')?.columna === 'nombre')
}

console.log('\n=== orden a mano (arrastrar filas) ===')
{
  const L = (...xs: Array<[string, number | null]>) => xs.map(([id, posicion]) => ({ id, posicion }))
  const aplicar = (lista: Array<{ id: string; posicion: number | null }>, cambios: Array<{ id: string; posicion: number }>) => {
    const m = new Map(cambios.map((c) => [c.id, c.posicion]))
    return lista.map((x) => ({ ...x, posicion: m.has(x.id) ? m.get(x.id)! : x.posicion })).sort((a, b) => (a.posicion ?? -Infinity) - (b.posicion ?? -Infinity)).map((x) => x.id).join('')
  }
  const todas = L(['a', 1024], ['b', 2048], ['c', 3072], ['d', 4096])
  const m1 = moverFila(todas, 'd', 'b', true)
  ok('d encima de b: una sola escritura, a mitad de camino', m1.length === 1 && m1[0].id === 'd' && m1[0].posicion === 1536, JSON.stringify(m1))
  ok('y queda a d b c', aplicar(todas, m1) === 'adbc', aplicar(todas, m1))
  const m2 = moverFila(todas, 'a', 'd', false)
  ok('a debajo de d: al final', m2.length === 1 && m2[0].posicion === 4096 + 1024 && aplicar(todas, m2) === 'bcda')
  const m3 = moverFila(todas, 'c', 'a', true)
  ok('c encima de a: al principio', m3.length === 1 && m3[0].posicion === 0 && aplicar(todas, m3) === 'cabd')
  ok('soltarla donde ya estaba no escribe nada', moverFila(todas, 'b', 'c', true).length === 0 && moverFila(todas, 'b', 'a', false).length === 0 && moverFila(todas, 'b', 'b', true).length === 0)
  const nuevas = L(['x', null], ['y', null], ['a', 1024], ['b', 2048])
  const m4 = moverFila(nuevas, 'b', 'y', true)
  ok('entre filas sin sitio: renumera la lista entera', m4.length >= 3 && aplicar(nuevas, m4) === 'xbya', JSON.stringify(m4))
  const m5 = moverFila(nuevas, 'x', 'b', false)
  ok('una nueva al final, sin tocar las demás colocadas', aplicar(nuevas, m5) === 'yabx', aplicar(nuevas, m5))
  const pegadas = L(['a', 1], ['b', 1 + 1e-9], ['c', 5])
  const m6 = moverFila(pegadas, 'c', 'b', true)
  ok('sin hueco entre vecinas: renumera', m6.length > 1 && aplicar(pegadas, m6) === 'acb', JSON.stringify(m6))
  const filas = [
    cliente('p', { empresa: 'Colocada 2', posicion: 2048, next_action_date: '2026-12-01' }),
    cliente('q', { empresa: 'Nueva tarde', next_action_date: '2026-12-30' }),
    cliente('r', { empresa: 'Colocada 1', posicion: 1024 }),
    cliente('s', { empresa: 'Nueva pronto', next_action_date: '2026-12-02' }),
  ]
  const vacio: DatosDeLaFila = { documentos: new Map(), reuniones: new Map(), ultimoContacto: new Map(), nombres: new Map() }
  ok('las nuevas arriba (por fecha de llamar) y luego las colocadas', ordenarAMano(filas, vacio).map((c) => c.id).join('') === 'sqrp', ordenarAMano(filas, vacio).map((c) => c.id).join(''))
}

console.log('\n=== calendario ===')
{
  const ev = eventosDelCalendario([
    cliente('a', { empresa: 'Acme', stage: 'propuesta_enviada', next_action: 'Llamar', next_action_date: '2026-12-17' }),
    cliente('g', { empresa: 'Ganado', stage: 'ganado', next_action_date: '2026-12-17' }),
    cliente('c', { empresa: 'Cita SL', nombre: 'Pepa', inicio: '2026-12-16T09:30:00Z' }),
    cliente('x', { empresa: 'Cancelada', inicio: '2026-12-16T09:30:00Z', status: 'cancelled' }),
  ])
  ok('solo el próximo paso del abierto (ni el ganado, ni las citas)', ev.length === 1, JSON.stringify(ev))
  ok('el próximo paso con su texto', ev[0].clientId === 'a' && ev[0].dia === '2026-12-17' && ev[0].detalle === 'Llamar')
  const dic = semanasDelMes(2026, 11)
  ok('diciembre 2026 empieza el lunes 30 nov', dic[0][0] === '2026-11-30' && dic[0][1] === '2026-12-01', dic[0].join(' '))
  ok('y tiene 5 semanas', dic.length === 5 && dic[4][6] === '2027-01-03', String(dic.length))
  const mar = semanasDelMes(2027, 2)
  ok('marzo 2027 (lunes 1): 5 semanas', mar[0][0] === '2027-03-01' && mar.length === 5)
  const ago = semanasDelMes(2026, 7)
  ok('agosto 2026 (empieza en sábado): 6 semanas', ago.length === 6 && ago[0][0] === '2026-07-27', String(ago.length))
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
if (fallos > 0) process.exit(1)

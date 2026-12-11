import { azarFijo, otro, type Jugador } from '@/lib/juegos/comun'
import {
  actuarPoo,
  combinacion,
  montonMaximo,
  nuevaPartidaDePoo,
  pasoSoloPoo,
  REGLAS_POO,
  turnoPoo,
  vistaPoo,
  type Carta,
  type Paquete,
  type Poo,
  type Tipo,
} from '@/lib/juegos/poo'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const ctx = { azar: azarFijo(11) }
const total = (p: Poo) => p.mazo.length + p.descarte.length + p.manos[0].length + p.manos[1].length + (p.fase.t === 'colocar' || p.fase.t === 'explota' ? 1 : 0) + (p.fase.t === 'eligen' && p.fase.que === 'vater' ? p.fase.puestas.length : 0)

/** Una partida a medida: manos y mazo (de arriba abajo) por tipos */
function preparada(m0: Tipo[], m1: Tipo[], mazo: Tipo[], turno: Jugador = 0, paquetes: Paquete[] = ['retortijones', 'panales', 'pedos']): Poo {
  let n = 1000
  const c = (t: Tipo): Carta => ({ id: ++n, t })
  return { ...nuevaPartidaDePoo('x', turno, azarFijo(1), paquetes), manos: [m0.map(c), m1.map(c)], mazo: mazo.map(c), descarte: [], turno, turnos: 1 }
}
const ids = (p: Poo, j: Jugador, ...ts: Tipo[]) => {
  const usados = new Set<number>()
  return ts.map((t) => {
    const x = p.manos[j].find((c) => c.t === t && !usados.has(c.id))
    if (!x) throw new Error(`${j} no tiene ${t}`)
    usados.add(x.id)
    return x.id
  })
}
const hacer = (p: Poo, j: Jugador, cuerpo: Record<string, unknown>) => {
  const r = actuarPoo(p, j, cuerpo, ctx)
  if (!r.ok) throw new Error(r.error)
  return r.partida
}
const no = (p: Poo, j: Jugador, cuerpo: Record<string, unknown>) => !actuarPoo(p, j, cuerpo, ctx).ok
const jugar = (p: Poo, j: Jugador, ...ts: Tipo[]) => hacer(p, j, { accion: 'jugar', ids: ids(p, j, ...ts) })
/** Deja pasar la ventana del ¡Ocupado! */
const pasar = (p: Poo) => {
  const s = pasoSoloPoo(p)
  if (!s) throw new Error('no hay ventana')
  return s.paso(p, ctx.azar)
}
const tipos = (cs: Carta[]) => cs.map((c) => c.t)

function main() {
  console.log('\n=== el reparto ===')
  {
    const p = nuevaPartidaDePoo('x', 1, azarFijo(3))
    ok('8 cartas cada uno con su papel', p.manos.every((m) => m.length === 8 && m.filter((c) => c.t === 'papel').length >= 1))
    ok('mazo: 32 + 2 papeles + 1 Diarrea', p.mazo.length === 35 && p.mazo.filter((c) => c.t === 'diarrea').length === 1, String(p.mazo.length))
    ok('sin cartas de los paquetes', ![...p.mazo, ...p.manos[0], ...p.manos[1]].some((c) => ['retortijon', 'panal', 'gemelos', 'salvaje'].includes(c.t)))
    ok('empieza el que toca, con un turno', turnoPoo(p) === 1 && p.turnos === 1)
    const todo = nuevaPartidaDePoo('x', 0, azarFijo(4), ['pedos', 'retortijones', 'panales'])
    const bombas = todo.mazo.filter((c) => c.t === 'diarrea').length
    ok('con los tres: 2 Diarreas, el Retortijón y 3 papeles', bombas === 2 && todo.mazo.filter((c) => c.t === 'retortijon').length === 1 && todo.mazo.filter((c) => c.t === 'papel').length === 3)
    ok(`y el montón recortado a ${montonMaximo(3)}`, todo.mazo.length === montonMaximo(3) + 6, String(todo.mazo.length))
    ok('los ids no se repiten', new Set([...todo.mazo, ...todo.manos[0], ...todo.manos[1]].map((c) => c.id)).size === total(todo))
    ok('los paquetes se piden por la pantalla', (REGLAS_POO.nueva(0, azarFijo(2), { paquetes: ['pedos', 'nada'] }) as Poo).paquetes.join() === 'pedos')
  }

  console.log('\n=== robar y la Diarrea ===')
  {
    let p = preparada(['papel', 'rockera'], ['ninja'], ['ninja', 'diarrea', 'gafas'])
    p = hacer(p, 0, { accion: 'robar' })
    ok('robar acaba el turno', p.turno === 1 && p.manos[0].length === 3)
    ok('no se roba fuera de turno', no(p, 0, { accion: 'robar' }))
    p = hacer(p, 1, { accion: 'robar' })
    ok('Mario sin papel: pierde', p.ganador === 0 && Boolean(REGLAS_POO.final(p)))
    let q = preparada(['papel', 'rockera'], ['ninja'], ['diarrea', 'gafas', 'ninja'])
    q = hacer(q, 0, { accion: 'robar' })
    ok('con papel: lo gasta y toca esconderla', q.fase.t === 'colocar' && q.manos[0].length === 1 && q.salvadas[0] === 1 && turnoPoo(q) === 0)
    ok('el otro no ve dónde (ni puede colocarla él)', no(q, 1, { accion: 'colocar', pos: 0 }) && vistaPoo(q, 1).fase.t === 'colocar')
    ok('no vale un sitio que no existe', no(q, 0, { accion: 'colocar', pos: 9 }))
    q = hacer(q, 0, { accion: 'colocar', pos: 1 })
    ok('escondida la 2.ª y pasa el turno', q.mazo[1].t === 'diarrea' && q.turno === 1)
    ok('Raúl sabe dónde está; Mario no', vistaPoo(q, 0).conocidas.some((k) => k.pos === 1 && k.t === 'diarrea') && !vistaPoo(q, 1).conocidas.length)
    ok('el registro no le dice a Mario dónde', vistaPoo(q, 1).registro.every((s) => s.pos === undefined))
    ok('las bombas que quedan se saben', vistaPoo(q, 1).bombasEnMazo === 1)
  }

  console.log('\n=== la ventana del ¡Ocupado! ===')
  {
    let p = preparada(['aguantarse', 'aguantarse'], ['ocupado', 'ocupado'], ['gafas', 'ninja'])
    p = jugar(p, 0, 'aguantarse')
    ok('Aguantarse se queda en el aire sin turno de nadie', p.fase.t === 'aire' && turnoPoo(p) === null && Boolean(pasoSoloPoo(p)))
    ok('quien la echa no puede cortarse a sí mismo', no(p, 0, { accion: 'ocupado' }))
    const sola = pasar(p)
    ok('si nadie dice nada, pasa: Mario juega sin que Raúl robe', sola.turno === 1 && sola.manos[0].length === 1 && sola.mazo.length === 2)
    p = hacer(p, 1, { accion: 'ocupado' })
    ok('Mario dice ¡Ocupado! fuera de turno: le toca contestar a Raúl', p.fase.t === 'aire' && turnoPoo(p) === 0 && !pasoSoloPoo(p))
    ok('Raúl no tiene ¡Ocupado!', !vistaPoo(p, 0).puedoOcupado && no(p, 0, { accion: 'ocupado' }))
    p = hacer(p, 0, { accion: 'vale' })
    ok('anulada: Raúl sigue y tiene que robar', p.fase.t === 'juega' && p.turno === 0 && p.registro.at(-1)?.que === 'anulada')
  }

  console.log('\n=== Laxante y respuestas ===')
  {
    let p = preparada(['laxante', 'ocupado'], ['ocupado', 'laxante', 'rockera'], ['gafas', 'ninja', 'culturista', 'princesa', 'rockera'])
    p = jugar(p, 0, 'laxante')
    ok('el Laxante espera la respuesta de Mario', p.fase.t === 'aire' && turnoPoo(p) === 1 && !pasoSoloPoo(p))
    ok('Mario lo ve venir', vistaPoo(p, 1).puedoOcupado && vistaPoo(p, 1).fase.t === 'aire')
    const aceptado = hacer(p, 1, { accion: 'vale' })
    ok('«Vale»: Mario juega dos turnos', aceptado.turno === 1 && aceptado.turnos === 2)
    const devuelto = hacer(jugar(aceptado, 1, 'laxante'), 0, { accion: 'vale' })
    ok('y si lo devuelve con otro, Raúl juega cuatro', devuelto.turno === 0 && devuelto.turnos === 4)
    p = hacer(p, 1, { accion: 'ocupado' })
    ok('¡Ocupado! de Mario: le pregunta a Raúl', turnoPoo(p) === 0)
    p = hacer(p, 0, { accion: 'ocupado' })
    ok('Raúl contesta con otro: vuelve a Mario', turnoPoo(p) === 1 && p.fase.t === 'aire' && p.fase.ocupados.length === 2)
    p = hacer(p, 1, { accion: 'vale' })
    ok('dos ¡Ocupado! se anulan: el Laxante vale', p.turno === 1 && p.turnos === 2)
    let q = preparada(['aguantarse'], ['rockera'], ['gafas', 'ninja'])
    q = hacer(q, 0, { accion: 'robar' })
    q = hacer(q, 1, { accion: 'robar' })
    ok('dos turnos tras robar', q.turno === 0 && q.turnos === 1)
    let r = preparada(['estrenimiento', 'aguantarse'], ['laxante'], ['gafas', 'ninja', 'rockera'], 1)
    r = hacer(jugar(r, 1, 'laxante'), 0, { accion: 'vale' })
    r = pasar(jugar(r, 0, 'aguantarse'))
    ok('Aguantarse con dos turnos salta solo uno', r.turno === 0 && r.turnos === 1)
    let s = preparada(['estrenimiento'], ['laxante'], ['gafas'], 1)
    s = pasar(jugar(hacer(jugar(s, 1, 'laxante'), 0, { accion: 'vale' }), 0, 'estrenimiento'))
    ok('Estreñimiento se los salta todos', s.turno === 1 && s.turnos === 1)
    let t = pasar(jugar(preparada(['atracon'], ['rockera'], ['gafas', 'ninja', 'culturista', 'princesa']), 0, 'atracon'))
    ok('Atracón: tres turnos', t.turno === 0 && t.turnos === 3)
    t = hacer(hacer(t, 0, { accion: 'robar' }), 0, { accion: 'robar' })
    ok('…y roba tres veces', t.turno === 0 && t.turnos === 1 && t.manos[0].length === 2)
  }

  console.log('\n=== parejas, tríos y cinco ===')
  {
    ok('pareja de iguales', combinacion(['ninja', 'ninja']) === 'pareja')
    ok('la salvaje hace pareja con una caca', combinacion(['salvaje', 'rockera']) === 'pareja' && combinacion(['salvaje', 'salvaje', 'rockera']) === 'trio')
    ok('pero no con una acción ni mezclando cacas', combinacion(['salvaje', 'laxante']) === null && combinacion(['ninja', 'gafas']) === null)
    ok('cinco distintas', combinacion(['ninja', 'gafas', 'laxante', 'papel', 'cadena']) === 'cinco' && combinacion(['ninja', 'ninja', 'laxante', 'papel', 'cadena']) === null)
    let p = preparada(['ninja', 'ninja', 'gafas', 'gafas', 'gafas'], ['papel'], ['rockera'])
    p = jugar(p, 0, 'ninja', 'ninja')
    ok('la pareja espera la respuesta', turnoPoo(p) === 1)
    p = hacer(p, 1, { accion: 'vale' })
    ok('y le roba su única carta: el papel', tipos(p.manos[0]).includes('papel') && !p.manos[1].length)
    ok('los dos ven qué se ha llevado', vistaPoo(p, 1).registro.at(-1)?.carta === 'papel')
    let q = preparada(['gafas', 'gafas', 'gafas'], ['ocupado', 'papel'], ['rockera'])
    ok('el trío hay que decir qué pides', no(q, 0, { accion: 'jugar', ids: ids(q, 0, 'gafas', 'gafas', 'gafas') }))
    q = hacer(hacer(q, 0, { accion: 'jugar', ids: ids(q, 0, 'gafas', 'gafas', 'gafas'), pide: 'papel' }), 1, { accion: 'vale' })
    ok('trío pidiendo papel: se lo da', tipos(q.manos[0]).join() === 'papel' && tipos(q.manos[1]).join() === 'ocupado')
    let r = preparada(['ninja', 'gafas', 'laxante', 'cadena', 'olfatear'], ['rockera'], ['princesa'])
    r.descarte = [{ id: 1, t: 'papel' }]
    r = pasar(jugar(r, 0, 'ninja', 'gafas', 'laxante', 'cadena', 'olfatear'))
    ok('cinco distintas: a rebuscar en el montón', r.fase.t === 'rebuscar' && turnoPoo(r) === 0)
    ok('no vale coger una de las cinco', no(r, 0, { accion: 'rebuscar', id: r.descarte[1].id }))
    r = hacer(r, 0, { accion: 'rebuscar', id: 1 })
    ok('se lleva el papel del montón', tipos(r.manos[0]).join() === 'papel' && r.fase.t === 'juega')
    ok('las cacas solas no se juegan', no(preparada(['ninja'], [], ['gafas']), 0, { accion: 'jugar', ids: [1001] }))
  }

  console.log('\n=== ¿Me pasas papel? ===')
  {
    let p = preparada(['pasame'], ['papel', 'rockera'], ['gafas'])
    p = hacer(jugar(p, 0, 'pasame'), 1, { accion: 'vale' })
    ok('le toca a Mario elegir', p.fase.t === 'dar' && turnoPoo(p) === 1)
    ok('Raúl no puede robar mientras', no(p, 0, { accion: 'robar' }))
    p = hacer(p, 1, { accion: 'dar', id: ids(p, 1, 'rockera')[0] })
    ok('le da la caca y se queda el papel', tipos(p.manos[0]).join() === 'rockera' && tipos(p.manos[1]).join() === 'papel' && p.turno === 0)
  }

  console.log('\n=== mirar y barajar ===')
  {
    let p = preparada(['olfatear', 'cadena'], ['rockera'], ['diarrea', 'gafas', 'ninja', 'culturista'])
    p = pasar(jugar(p, 0, 'olfatear'))
    const v = vistaPoo(p, 0)
    ok('Olfatear: Raúl ve las tres de arriba', v.conocidas.map((k) => k.t).join() === 'diarrea,gafas,ninja')
    ok('Mario no ve nada', !vistaPoo(p, 1).conocidas.length)
    p = pasar(jugar(p, 0, 'cadena'))
    ok('Tirar de la cadena: se olvida todo', !vistaPoo(p, 0).conocidas.length && p.mazo.length === 4)
    let q = preparada(['cola'], ['rockera'], ['diarrea', 'gafas', 'ninja', 'culturista'])
    q = pasar(jugar(q, 0, 'cola'))
    const f = vistaPoo(q, 0).fase
    ok('Cola del baño: le enseña las tres para ordenar', f.t === 'ordenar' && f.cartas?.length === 3 && vistaPoo(q, 1).fase.t === 'ordenar')
    ok('al otro no', (() => { const g = vistaPoo(q, 1).fase; return g.t === 'ordenar' && g.cartas === null })())
    const [a, b, c] = q.mazo
    ok('no se ordenan otras', no(q, 0, { accion: 'ordenar', ids: [a.id, b.id, q.mazo[3].id] }))
    q = hacer(q, 0, { accion: 'ordenar', ids: [b.id, c.id, a.id] })
    ok('pone la Diarrea la tercera', tipos(q.mazo).join() === 'gafas,ninja,diarrea,culturista' && q.turno === 0)
    let r = preparada(['chivatazo'], ['rockera'], ['diarrea', 'gafas', 'ninja'])
    const [x, y, z] = r.mazo
    r = hacer(pasar(jugar(r, 0, 'chivatazo')), 0, { accion: 'ordenar', ids: [y.id, x.id, z.id] })
    ok('Chivatazo: los dos saben el orden', vistaPoo(r, 1).conocidas.map((k) => k.t).join() === 'gafas,diarrea,ninja')
    let s = preparada(['rollo'], ['rockera'], ['diarrea', 'gafas', 'ninja'])
    s = pasar(jugar(s, 0, 'rollo'))
    ok('Darle la vuelta al rollo: la Diarrea al fondo', tipos(s.mazo).join() === 'ninja,gafas,diarrea')
    let t = preparada(['desatascador'], ['rockera'], ['diarrea', 'gafas', 'ninja'])
    t = pasar(jugar(t, 0, 'desatascador'))
    ok('Desatascador: roba la de abajo y acaba', tipos(t.manos[0]).join() === 'ninja' && t.turno === 1 && t.mazo[0].t === 'diarrea')
    let u = preparada(['fetida'], ['rockera'], ['gafas', 'ninja', 'diarrea', 'culturista', 'retortijon'])
    u = pasar(jugar(u, 0, 'fetida'))
    ok('Bomba fétida: las bombas arriba y acaba sin robar', u.mazo.slice(0, 2).every((c) => c.t === 'diarrea' || c.t === 'retortijon') && u.turno === 1 && !u.manos[0].length)
    ok('y los dos lo saben', vistaPoo(u, 1).conocidas.length === 2)
    let w = preparada(['tierra'], ['rockera'], ['diarrea', 'gafas', 'ninja'])
    w = pasar(jugar(w, 0, 'tierra'))
    ok('Echar tierra: toca enterrar la de arriba', w.fase.t === 'colocar' && w.fase.que === 'tierra' && w.mazo.length === 2)
    w = hacer(w, 0, { accion: 'colocar', pos: 2 })
    ok('enterrada al fondo (sin mirar) y acaba', w.mazo[2].t === 'diarrea' && w.turno === 1 && !vistaPoo(w, 0).conocidas.length)
  }

  console.log('\n=== Retortijones ===')
  {
    let p = preparada(['rockera'], ['ninja'], ['retortijon', 'gafas', 'culturista'])
    p = hacer(p, 0, { accion: 'robar' })
    ok('la primera vez avisa: toca ponerlo boca arriba', p.fase.t === 'colocar' && p.fase.que === 'retortijon' && p.ganador === null)
    p = hacer(p, 0, { accion: 'colocar', pos: 1 })
    ok('los dos ven dónde está', vistaPoo(p, 1).conocidas.some((k) => k.pos === 1 && k.t === 'retortijon') && p.bocaArriba !== null)
    p = hacer(hacer(p, 1, { accion: 'robar' }), 0, { accion: 'robar' })
    ok('la segunda vez pierde (aunque tenga papel)', p.ganador === 1)
    let q = preparada(['rockera', 'cadena'], ['ninja'], ['retortijon', 'gafas', 'culturista'])
    q = hacer(hacer(hacer(q, 0, { accion: 'robar' }), 0, { accion: 'colocar', pos: 1 }), 1, { accion: 'robar' })
    q = pasar(jugar(q, 0, 'cadena'))
    ok('barajar no esconde el Retortijón boca arriba', [0, 1].every((j) => vistaPoo(q, j as Jugador).conocidas.some((k) => k.t === 'retortijon')))
  }

  console.log('\n=== Pañales ===')
  {
    let p = preparada(['panal', 'rockera'], ['ninja', 'ninja'], ['diarrea', 'gafas'])
    p = hacer(p, 0, { accion: 'robar' })
    ok('con pañal y sin papel, se la guarda', tipos(p.manos[0]).includes('diarrea') && p.turno === 1 && p.ganador === null)
    ok('se sabe que la tiene', vistaPoo(p, 1).diarreaGuardada[0])
    // Mario le roba al azar hasta llevarse el pañal
    let q = { ...p, manos: [p.manos[0].filter((c) => c.t !== 'rockera'), p.manos[1]] as [Carta[], Carta[]] }
    q = hacer(hacer(q, 1, { accion: 'jugar', ids: ids(q, 1, 'ninja', 'ninja') }), 0, { accion: 'vale' })
    const sinPanal = !q.manos[0].some((c) => c.t === 'panal')
    ok('si le quitan el pañal con la Diarrea dentro y sin papel, pierde', !sinPanal || q.ganador === 1, `${tipos(q.manos[0])} ${q.ganador}`)
    let r = preparada(['panal', 'papel'], ['rockera'], ['diarrea', 'gafas'])
    r = hacer(r, 0, { accion: 'robar' })
    ok('con pañal y papel: elige', r.fase.t === 'explota' && turnoPoo(r) === 0)
    const guardada = hacer(r, 0, { accion: 'guardar' })
    ok('guardársela', tipos(guardada.manos[0]).includes('diarrea') && tipos(guardada.manos[0]).includes('papel') && guardada.turno === 1)
    const papel = hacer(r, 0, { accion: 'papel' })
    ok('o gastar el papel y esconderla', papel.fase.t === 'colocar' && !tipos(papel.manos[0]).includes('papel'))
    let s = preparada(['vater', 'diarrea', 'panal'], ['papel', 'rockera'], ['gafas', 'ninja'])
    s = hacer(jugar(s, 0, 'vater'), 1, { accion: 'vale' })
    ok('Todo al váter: elige primero Raúl', s.fase.t === 'eligen' && turnoPoo(s) === 0)
    s = hacer(s, 0, { accion: 'elegir', id: ids(s, 0, 'diarrea')[0] })
    ok('…y luego Mario', turnoPoo(s) === 1)
    s = hacer(s, 1, { accion: 'elegir', id: ids(s, 1, 'rockera')[0] })
    ok('las dos al mazo y barajado', s.mazo.length === 4 && s.fase.t === 'juega' && tipos(s.manos[0]).join() === 'panal' && s.turno === 0)
    let t = preparada(['manchar'], ['papel', 'rockera'], ['gafas'])
    t = hacer(jugar(t, 0, 'manchar'), 1, { accion: 'vale' })
    const vista = vistaPoo(t, 0).suMano
    ok('Manchar: una carta de Mario a la vista de Raúl', vista.filter((c) => c.t !== null).length === 1 && vista.some((c) => c.marcada))
    let u = preparada(['apagon', 'aguantarse'], ['laxante', 'rockera', 'gafas'], ['gafas', 'ninja'])
    u = pasar(jugar(hacer(jugar(u, 0, 'apagon'), 1, { accion: 'vale' }), 0, 'aguantarse'))
    const ciego = vistaPoo(u, 1)
    ok('Apagón: Mario juega a ciegas su turno', ciego.aCiegas && ciego.miMano.every((c) => c.t === null))
    const id = u.manos[1].find((c) => c.t === 'rockera')?.id
    const plof = hacer(u, 1, { accion: 'jugar', ids: [id] })
    ok('si saca una caca, se le va por el váter', plof.manos[1].length === 2 && plof.registro.at(-1)?.que === 'plof' && plof.turno === 1)
    ok('a ciegas no hay parejas', no(u, 1, { accion: 'jugar', ids: u.manos[1].slice(0, 2).map((c) => c.id) }))
    const luz = hacer(plof, 1, { accion: 'robar' })
    ok('al acabar el turno vuelve la luz', !luz.aCiegas)
  }

  console.log('\n=== Pedos ===')
  {
    let p = preparada(['gemelos'], ['gemelos', 'papel', 'rockera'], ['gafas'])
    p = hacer(jugar(p, 0, 'gemelos'), 1, { accion: 'vale' })
    ok('Pedos gemelos: Mario tenía el otro y gasta el papel', tipos(p.manos[1]).join() === 'rockera' && p.ganador === null && p.salvadas[1] === 1)
    let q = preparada(['gemelos'], ['gemelos', 'rockera'], ['gafas'])
    q = hacer(jugar(q, 0, 'gemelos'), 1, { accion: 'vale' })
    ok('sin papel, pierde', q.ganador === 0)
    let r = preparada(['melopido', 'aguantarse'], ['rockera'], ['gafas', 'diarrea'], 0)
    r = hacer(jugar(r, 0, 'melopido'), 1, { accion: 'vale' })
    r = pasar(jugar(r, 0, 'aguantarse'))
    r = hacer(r, 1, { accion: 'robar' })
    ok('Me lo pido: lo que roba Mario es para Raúl', tipos(r.manos[0]).join() === 'gafas' && tipos(r.manos[1]).join() === 'rockera' && r.turno === 0)
    ok('Mario no ve qué era', vistaPoo(r, 1).registro.at(-1)?.carta === undefined && vistaPoo(r, 0).registro.at(-1)?.carta === 'gafas')
    let s = preparada(['cena', 'diarrea', 'panal'], ['papel', 'rockera'], ['gafas'])
    s = hacer(jugar(s, 0, 'cena'), 1, { accion: 'vale' })
    s = hacer(s, 0, { accion: 'elegir', id: ids(s, 0, 'diarrea')[0] })
    s = hacer(s, 1, { accion: 'elegir', id: ids(s, 1, 'rockera')[0] })
    ok('Cena de Navidad: encima la de Mario y debajo la Diarrea de Raúl', tipos(s.mazo).join() === 'rockera,diarrea,gafas')
    ok('cada uno sabe la suya', vistaPoo(s, 0).conocidas.map((k) => k.t).join() === 'diarrea' && vistaPoo(s, 1).conocidas.map((k) => k.t).join() === 'rockera')
    let t = preparada(['rockera'], ['colaya', 'ocupado'], ['diarrea', 'gafas', 'ninja'])
    ok('la Cola ¡ya! se juega fuera de turno', vistaPoo(t, 1).puedoJugar && !vistaPoo(t, 1).puedoRobar)
    ok('pero nada más fuera de turno', no(t, 1, { accion: 'jugar', ids: ids(t, 1, 'ocupado') }))
    t = pasar(jugar(t, 1, 'colaya'))
    ok('Mario ordena en el turno de Raúl', t.fase.t === 'ordenar' && turnoPoo(t) === 1)
    const [a, b, c] = t.mazo
    t = hacer(t, 1, { accion: 'ordenar', ids: [a.id, b.id, c.id] })
    ok('y el turno sigue siendo de Raúl', t.turno === 0 && turnoPoo(t) === 0)
  }

  console.log('\n=== partidas enteras al azar ===')
  {
    const combos: Paquete[][] = [[], ['retortijones'], ['panales'], ['pedos'], ['retortijones', 'panales', 'pedos']]
    let terminadas = 0
    let errores = 0
    let atascos = 0
    let pasos = 0
    for (let k = 0; k < 400; k++) {
      const azar = azarFijo(100 + k)
      let p = nuevaPartidaDePoo('x', (k % 2) as Jugador, azar, combos[k % combos.length])
      const n = total(p)
      for (let paso = 0; paso < 3000 && p.ganador === null; paso++) {
        pasos++
        vistaPoo(p, 0)
        if (total(p) !== n) {
          errores++
          console.log('    cartas perdidas', p.fase.t, total(p), n)
          break
        }
        const t = turnoPoo(p)
        if (t === null) {
          const s = pasoSoloPoo(p)
          if (!s) {
            atascos++
            break
          }
          // A veces el otro corta en la ventana
          if (p.fase.t === 'aire' && azar() < 0.3) {
            const r = actuarPoo(p, otro(p.fase.j), { accion: 'ocupado' }, { azar })
            if (r.ok) {
              p = r.partida
              continue
            }
          }
          p = s.paso(p, azar)
          continue
        }
        const v = vistaPoo(p, t)
        const f = p.fase
        const mano = p.manos[t]
        let cuerpo: Record<string, unknown>
        const alAzar = <T,>(xs: T[]) => xs[Math.floor(azar() * xs.length)]
        if (f.t === 'aire') cuerpo = v.puedoOcupado && azar() < 0.5 ? { accion: 'ocupado' } : { accion: 'vale' }
        else if (f.t === 'explota') cuerpo = { accion: azar() < 0.5 ? 'guardar' : 'papel' }
        else if (f.t === 'colocar') cuerpo = { accion: 'colocar', pos: azar() < 0.2 ? 'azar' : Math.floor(azar() * (p.mazo.length + 1)) }
        else if (f.t === 'ordenar') cuerpo = { accion: 'ordenar', ids: [...f.ids].reverse() }
        else if (f.t === 'dar' || f.t === 'eligen') cuerpo = { accion: f.t === 'dar' ? 'dar' : 'elegir', id: alAzar(mano).id }
        else if (f.t === 'rebuscar') cuerpo = { accion: 'rebuscar', id: alAzar(p.descarte.filter((c) => !f.sin.includes(c.id))).id }
        else {
          const r = azar()
          if (r < 0.45 && mano.length) {
            const una = alAzar(mano)
            cuerpo = { accion: 'jugar', ids: [una.id] }
          } else if (r < 0.6 && mano.length >= 2) {
            const a = alAzar(mano)
            const b = mano.find((c) => c.t === a.t && c.id !== a.id)
            cuerpo = b ? { accion: 'jugar', ids: [a.id, b.id] } : { accion: 'robar' }
          } else cuerpo = { accion: 'robar' }
          if (p.turno !== t) cuerpo = { accion: 'vale' }
        }
        let r = actuarPoo(p, t, cuerpo, { azar })
        if (!r.ok && f.t === 'juega' && p.turno === t) r = actuarPoo(p, t, { accion: 'robar' }, { azar })
        if (!r.ok) {
          errores++
          console.log('    jugada rechazada', f.t, JSON.stringify(cuerpo), r.error)
          break
        }
        p = r.partida
      }
      if (p.ganador !== null) terminadas++
    }
    ok(`400 partidas al azar terminan (${terminadas}, ${pasos} pasos)`, terminadas === 400 && !errores && !atascos, `errores ${errores}, atascos ${atascos}`)
  }

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  if (fallos > 0) process.exit(1)
}

main()

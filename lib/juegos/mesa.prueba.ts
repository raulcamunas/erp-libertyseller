import {
  acelerarElTiempo,
  actuar,
  almacenEnMemoria,
  crearMesa,
  equipar,
  esperarCambio,
  estadoDeLaSala,
  guardadoTerminado,
  pedirRescate,
  quitarMesa,
  reiniciarElServidor,
  unirseAMesa,
  usarAlmacen,
  type EstadoDeMesa,
  type Opciones,
} from '@/lib/juegos/mesa-servidor'
import { RITMO } from '@/lib/juegos/maquina'
import type { JuegoId } from '@/lib/juegos/catalogo'
import type { VistaDePartida } from '@/lib/juegos/brisca'
import type { VistaAjedrez } from '@/lib/juegos/ajedrez'
import type { VistaPoker } from '@/lib/juegos/poker'
import type { VistaPumba } from '@/lib/juegos/pumba'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const casilla = (n: string) => (8 - Number(n[1])) * 8 + 'abcdefgh'.indexOf(n[0])
/** El estado de la mesa como lo pide la pantalla (o falla la prueba si no deja) */
async function ver(juego: JuegoId, p: number, version: number, ms: number, op: Opciones = {}): Promise<EstadoDeMesa> {
  const r = await esperarCambio(juego, p, version, ms, op)
  if (!r.ok) throw new Error(`esperarCambio: ${r.error}`)
  return r.estado
}

async function main() {
  // Además de Raúl (0) y Mario (1): Laura (2), Ana (3) y Bea (4, desactivada)
  const almacen = almacenEnMemoria('pruebas', [
    { n: 2, id: 'u-laura', nombre: 'Laura', fijo: false, activo: true },
    { n: 3, id: 'u-ana', nombre: 'Ana', fijo: false, activo: true },
    { n: 4, id: 'u-bea', nombre: 'Bea', fijo: false, activo: false },
  ])
  usarAlmacen(almacen)

  console.log('\n=== una partida a medias sobrevive a un reinicio ===')
  {
    let r = await actuar('ajedrez', 0, { accion: 'nueva' })
    ok('Raúl empieza una partida de ajedrez', r.ok)
    const e = r.ok ? (r.estado as EstadoDeMesa<VistaAjedrez>) : null
    const blancas = e?.partida?.soyBlancas ? 0 : 1
    ok('Mario no estaba: le llega el aviso de que le toca (si le toca a él)', blancas === 0 || almacen.avisos.some((a) => a.para === 1 && a.titulo === 'Te toca en el Ajedrez'))
    r = await actuar('ajedrez', blancas, { accion: 'mover', de: casilla('e2'), a: casilla('e4') })
    ok('las blancas juegan e4', r.ok)
    ok(
      'a las negras les llega «Te toca en el Ajedrez» con la jugada',
      almacen.avisos.some((a) => a.para === 1 - blancas && /ha jugado e4/.test(a.mensaje)),
      JSON.stringify(almacen.avisos),
    )
    const antes = almacen.avisos.length
    await guardadoTerminado()
    ok('la mesa está guardada', almacen.mesas.has('ajedrez'))
    reiniciarElServidor()
    const tras = (await ver('ajedrez', 1 - blancas, -1, 0)) as EstadoDeMesa<VistaAjedrez>
    ok('tras el reinicio la partida sigue: e4 jugado y les toca a las negras', tras.partida?.historial.join(' ') === 'e4' && tras.turno === 1 - blancas, JSON.stringify(tras.partida?.historial))
    ok('y no se ha mandado otro aviso', almacen.avisos.length === antes)
    r = await actuar('ajedrez', (1 - blancas) as 0 | 1, { accion: 'mover', de: casilla('e7'), a: casilla('e5') })
    ok('se sigue jugando', r.ok)
  }

  console.log('\n=== la banca del póker ===')
  {
    let r = await actuar('poker', 0, { accion: 'nueva', estaca: 1 })
    ok('mesa 10/20', r.ok && (r.estado as EstadoDeMesa<VistaPoker>).partida?.ciegas[1] === 20)
    r = await actuar('poker', 0, { accion: 'sentarse', cantidad: 3000 })
    ok('Raúl se sienta con 3.000: le quedan 7.000 en la banca', r.ok && r.estado.banca[0] === 7000, r.ok ? String(r.estado.banca) : r.error)
    r = await actuar('poker', 1, { accion: 'sentarse', cantidad: 20000 })
    ok('Mario no puede sentarse con más de lo que tiene', !r.ok)
    r = await actuar('poker', 1, { accion: 'sentarse', cantidad: 1000 })
    ok('Mario se sienta con 1.000 y se reparte', r.ok && (r.estado as EstadoDeMesa<VistaPoker>).partida?.mano === 1)
    await guardadoTerminado()
    reiniciarElServidor()
    const sala = await estadoDeLaSala(0)
    ok('tras reiniciar la banca sigue igual y las fichas en la mesa también', sala.banca.slice(0, 2).join() === '7000,9000' && sala.enMesa.slice(0, 2).join() === '3000,1000', `${sala.banca} / ${sala.enMesa}`)
    r = await actuar('poker', 1, { accion: 'rendirse' })
    ok('rendirse en el póker es levantarse: acaba la sesión', r.ok && Boolean(r.estado.final))
    const s2 = await estadoDeLaSala(0)
    ok('las fichas vuelven a la banca: nada se pierde', s2.banca[0] + s2.banca[1] === 20000 && s2.enMesa.slice(0, 2).join() === '0,0', `${s2.banca}`)
    ok('la sesión cuenta para la clasificación y da puntos', s2.ultimas[0]?.juego === 'poker' && s2.puntos[0] + s2.puntos[1] > 0)
    ok('el rescate no se puede con fichas de sobra', !(await pedirRescate(0)).ok)
  }

  console.log('\n=== reacciones ===')
  {
    const r = await actuar('damas', 0, { accion: 'reaccion', id: 'risa' })
    ok('una reacción llega sin partida', r.ok && r.estado.reacciones.length === 1)
    ok('una que no existe, no', !(await actuar('damas', 0, { accion: 'reaccion', id: 'insulto' })).ok)
  }

  console.log('\n=== contra la máquina ===')
  {
    acelerarElTiempo(0.02)
    RITMO.busqueda = 0.1
    const MAQ: Opciones = { maquina: true }
    /** Espera (preguntando como la pantalla) a que la mesa cumpla algo */
    const hasta = async (juego: JuegoId, yo: number, cumple: (e: EstadoDeMesa) => boolean, op: Opciones = MAQ, ms = 20_000) => {
      const fin = Date.now() + ms
      let e = await ver(juego, yo, -1, 0, op)
      while (!cumple(e) && Date.now() < fin) e = await ver(juego, yo, e.version, 500, op)
      return e
    }
    const avisosAntes = almacen.avisos.length
    const salaAntes = await estadoDeLaSala(0)
    let r = await actuar('brisca', 0, { accion: 'nueva', dificultad: 'dificil' }, MAQ)
    ok('Raúl empieza una brisca contra la máquina en Difícil', r.ok && r.estado.maquina?.dificultad === 'dificil' && r.estado.nombres[1] === 'La máquina', r.ok ? '' : r.error)
    ok('la máquina lleva su robot y siempre «está»', r.ok && r.estado.aspecto[1].avatar === 'robot' && r.estado.rival.aqui)
    const deMario = await ver('brisca', 1, -1, 0)
    ok('la mesa de brisca entre los dos no se toca', deMario.partida === null && deMario.maquina === null)
    // Raúl echa siempre su primera carta; la máquina contesta sola
    let e = await hasta('brisca', 0, (x) => Boolean(x.final) || x.turno === 0)
    let vueltas = 0
    while (!e.final && vueltas++ < 60) {
      const v = e.partida as VistaDePartida
      const c = v.miMano[0]
      r = await actuar('brisca', 0, { accion: 'jugar', carta: `${c.palo}-${c.n}` }, MAQ)
      if (!r.ok) break
      e = await hasta('brisca', 0, (x) => Boolean(x.final) || (x.turno === 0 && (x.partida as VistaDePartida).mesa.length < 2))
    }
    ok('la partida se acaba jugando la máquina sola', Boolean(e.final), `vueltas ${vueltas}`)
    const xp = e.premio?.xp ?? [0, 0]
    ok(`Raúl se lleva ${xp[0]} de experiencia (1 si pierde, 3 si empata, 5 si gana)`, [1, 3, 5].includes(xp[0]) && xp[1] === 0, JSON.stringify(e.premio))
    ok('no ha salido ningún aviso en la campana', almacen.avisos.length === avisosAntes)
    const sala = await estadoDeLaSala(0)
    ok('la sala la apunta contra la máquina, fuera del marcador entre los dos', sala.ultimas[0]?.sitios[1]?.maquina === 'dificil' && JSON.stringify(sala.total) === JSON.stringify(salaAntes.total))
    ok('y la experiencia sube', sala.xp[0] === salaAntes.xp[0] + xp[0] && sala.puntos[0] === salaAntes.puntos[0])
    ok('el marcador de la mesa es el de Raúl contra la máquina', e.marcador.ganadas[0] + e.marcador.ganadas[1] + e.marcador.empates === 1)

    // Póker: con fichas de práctica, la banca no se toca
    r = await actuar('poker', 0, { accion: 'nueva', dificultad: 'normal', estaca: 1 }, MAQ)
    r = await actuar('poker', 0, { accion: 'sentarse', cantidad: 2000 }, MAQ)
    ok('póker contra la máquina: te sientas con fichas de práctica', r.ok && r.estado.banca[0] === 8000, r.ok ? String(r.estado.banca) : r.error)
    const pk = await hasta('poker', 0, (x) => ((x.partida as VistaPoker | null)?.mano ?? 0) >= 1)
    ok('la máquina se sienta con lo mismo y se reparte', ((pk.partida as VistaPoker | null)?.mano ?? 0) >= 1)
    r = await actuar('poker', 0, { accion: 'rendirse' }, MAQ)
    ok('levantarse acaba la sesión', r.ok && Boolean(r.estado.final))
    const s3 = await estadoDeLaSala(0)
    ok('la banca de verdad sigue igual', s3.banca.join() === salaAntes.banca.join(), `${s3.banca} / ${salaAntes.banca}`)

    // Ajedrez: se queda a medias y sobrevive a un reinicio
    r = await actuar('ajedrez', 1, { accion: 'nueva', dificultad: 'normal' }, MAQ)
    ok('Mario contra la máquina, sin tablas', r.ok && !r.estado.admiteTablas && r.estado.nombres[0] === 'La máquina')
    const blancas = (r.ok && (r.estado.partida as VistaAjedrez).soyBlancas) || false
    if (blancas) await actuar('ajedrez', 1, { accion: 'mover', de: casilla('e2'), a: casilla('e4') }, MAQ)
    const ya = await hasta('ajedrez', 1, (x) => (x.partida as VistaAjedrez).historial.length === 2)
    ok('la máquina contesta sola', (ya.partida as VistaAjedrez).historial.length === 2, JSON.stringify((ya.partida as VistaAjedrez).historial))
    await guardadoTerminado()
    ok('se guarda aparte («maquina:ajedrez:1»)', almacen.mesas.has('maquina:ajedrez:1'))
    reiniciarElServidor()
    const tras2 = await ver('ajedrez', 1, -1, 0, MAQ)
    ok('tras reiniciar sigue igual, en Normal', (tras2.partida as VistaAjedrez).historial.length === 2 && tras2.maquina?.dificultad === 'normal')
    ok('pedir tablas a la máquina, no', !(await actuar('ajedrez', 1, { accion: 'tablas' }, MAQ)).ok)
    const sm = await estadoDeLaSala(1)
    ok('la sala de Mario la enseña a medias', sm.contraLaMaquina.ajedrez.enCurso && sm.contraLaMaquina.ajedrez.dificultad === 'normal')
    await actuar('ajedrez', 1, { accion: 'rendirse' }, MAQ)
  }

  console.log('\n=== la colección ===')
  {
    ok('lo que no tiene desbloqueado no se lo puede poner', !(await equipar(0, 'avatar', 'rey')).ok)
    ok('ni algo que no existe', !(await equipar(0, 'avatar', 'unicornio')).ok && !(await equipar(0, 'sombrero', 'x')).ok)
    const r = await equipar(0, 'avatar', 'dado')
    ok('el dado sí (es de serie)', r.ok && r.sala.equipo[0].avatar === 'dado')
    const e = await ver('damas', 1, -1, 0)
    ok('Mario ve a Raúl con el dado en la mesa', e.aspecto[0].avatar === 'dado')
    await guardadoTerminado()
    reiniciarElServidor()
    ok('se guarda', (await estadoDeLaSala(0)).equipo[0].avatar === 'dado')
  }

  console.log('\n=== más personas y mesas montadas ===')
  {
    const avisosAntes = almacen.avisos.length
    const prohibido = await esperarCambio('brisca', 2, -1, 0)
    ok('Laura no puede sentarse en la mesa de siempre de Raúl y Mario', !prohibido.ok && prohibido.codigo === 403)
    ok('Bea, desactivada, no entra ni a practicar', !(await esperarCambio('brisca', 4, -1, 0, { maquina: true })).ok)
    const practica = await actuar('pumba', 2, { accion: 'nueva', dificultad: 'facil' }, { maquina: true })
    ok('Laura practica sola contra la máquina (la máquina en el sitio 1)', practica.ok && practica.estado.yo === 0 && practica.estado.nombres.join() === 'Laura,La máquina')
    await actuar('pumba', 2, { accion: 'rendirse' }, { maquina: true })

    ok('no se monta una mesa sin sentarse uno', !(await crearMesa(2, 'brisca', [{ persona: 3 }, { maquina: 'normal' }])).ok)
    ok('ni con alguien repetido', !(await crearMesa(2, 'brisca', [{ persona: 2 }, { persona: 2 }])).ok)
    ok('ni con alguien desactivado', !(await crearMesa(2, 'brisca', [{ persona: 2 }, { persona: 4 }])).ok)
    ok('ni con más sitios de los que tiene el juego', !(await crearMesa(2, 'brisca', [{ persona: 2 }, { persona: 3 }, { persona: 0 }])).ok)
    const c = await crearMesa(2, 'brisca', [{ persona: 2 }, { persona: 3 }])
    ok('Laura monta una brisca con Ana', c.ok && c.clave.startsWith('mesa:brisca:'), c.ok ? '' : c.error)
    if (!c.ok) return
    const mesa: Opciones = { mesa: c.clave }
    ok('a Ana no le llega nada a la campana (las que solo juegan no tienen)', almacen.avisos.length === avisosAntes)
    const deAna = await estadoDeLaSala(3)
    ok('Ana la ve en sus mesas', deAna.mesas.some((m) => m.clave === c.clave && m.yo === 1) && !deAna.gestiona)
    ok('Raúl no la ve (no está sentado) y no puede entrar', !(await estadoDeLaSala(0)).mesas.some((m) => m.clave === c.clave) && !(await esperarCambio('brisca', 0, -1, 0, mesa)).ok)
    let r = await actuar('brisca', 2, { accion: 'nueva' }, mesa)
    ok('empiezan a jugar', r.ok && r.estado.nombres.join() === 'Laura,Ana' && r.estado.maquina === null, r.ok ? '' : r.error)
    ok('con una partida a medias no se quita', !(await quitarMesa(3, c.clave)).ok)
    r = await actuar('brisca', 3, { accion: 'rendirse' }, mesa)
    ok('Ana se rinde: gana Laura', r.ok && r.estado.final?.ganador === 0)
    const sala = await estadoDeLaSala(2)
    ok('cuenta para la clasificación de las dos', sala.puntos[2] === 10 && sala.puntos[3] === 0 && sala.total.jugadas[2] === 1, `${sala.puntos}`)
    ok('y sale en las últimas con sus nombres', sala.ultimas[0]?.sitios.map((x) => x.nombre).join() === 'Laura,Ana' && sala.ultimas[0]?.mesa === c.clave)
    await guardadoTerminado()
    reiniciarElServidor()
    const otraVez = await ver('brisca', 3, -1, 0, mesa)
    ok('la mesa montada sobrevive a un reinicio, con su marcador', otraVez.marcador.ganadas.join() === '1,0' && otraVez.nombres.join() === 'Laura,Ana')
    ok('ya acabada, se puede quitar', (await quitarMesa(3, c.clave)).ok && !almacen.mesas.has(c.clave))
    ok('y ya no existe', !(await esperarCambio('brisca', 2, -1, 0, mesa)).ok)

    // Raúl con Laura: a Raúl sí le llega el aviso (tiene campana)
    const c2 = await crearMesa(2, 'damas', [{ persona: 2 }, { persona: 0 }])
    ok('Laura sienta a Raúl en unas damas y a él le llega el aviso', c2.ok && almacen.avisos.some((a) => a.para === 0 && a.mesa === (c2.ok ? c2.clave : '') && a.paraId === '7c20b5d5-6757-42bd-b609-4157eee7999d'))
  }

  console.log('\n=== Pumba a tres (dos personas y una máquina) ===')
  {
    const c = await crearMesa(2, 'pumba', [{ persona: 2 }, { persona: 3 }, { maquina: 'facil' }])
    ok('Laura monta un Pumba con Ana y una máquina', c.ok, c.ok ? '' : c.error)
    if (!c.ok) return
    const mesa: Opciones = { mesa: c.clave }
    let r = await actuar('pumba', 2, { accion: 'nueva' }, mesa)
    const v = r.ok ? (r.estado.partida as VistaPumba) : null
    ok('tres manos de siete', v?.n === 3 && v.otros.length === 2 && v.otros.every((o) => o.cartas === 7) && v.miMano.length === 7)
    ok('se ven los nombres de los tres', r.ok && r.estado.nombres.join() === 'Laura,Ana,La máquina', r.ok ? r.estado.nombres.join() : '')
    r = await actuar('pumba', 3, { accion: 'rendirse' }, mesa)
    const tras = r.ok ? (r.estado.partida as VistaPumba) : null
    ok('Ana lo deja: se queda fuera y la partida sigue', r.ok && !r.estado.final && tras?.fuera[1] === true, r.ok ? '' : r.error)
    ok('y ya no puede volver a dejarlo', !(await actuar('pumba', 3, { accion: 'rendirse' }, mesa)).ok)
    r = await actuar('pumba', 2, { accion: 'rendirse' }, mesa)
    ok('Laura también: solo queda la máquina y gana', r.ok && r.estado.final?.ganador === 2, r.ok ? JSON.stringify(r.estado.final) : r.error)
    const sala = await estadoDeLaSala(2)
    const u = sala.ultimas[0]
    ok('se apunta «Laura se rinde» con los tres sitios', u?.mesa === c.clave && u.motivo === 'Laura se rinde' && u.sitios.length === 3)
    ok('las que lo dejan no suman por jugar', u?.xp.join() === '0,0,0', JSON.stringify(u?.xp))
  }

  console.log('\n=== salas: plazas libres, unirse, invitar y levantarse ===')
  {
    const c = await crearMesa(0, 'pumba', [{ persona: 0 }], { plazas: 4, abierta: true, invitar: [1] })
    ok('Raúl monta una sala de Pumba abierta de 4 sentándose solo e invita a Mario', c.ok, c.ok ? '' : c.error)
    if (!c.ok) return
    const mesa: Opciones = { mesa: c.clave }
    ok('a Mario le llega la invitación a la campana', almacen.avisos.some((a) => a.para === 1 && a.mesa === c.clave && /te invita/.test(a.titulo)))
    const deMario = (await estadoDeLaSala(1)).salas.find((x) => x.clave === c.clave)
    ok('Mario la ve en la sala, como invitado y con 3 libres', deMario?.invitado === true && deMario.libres === 3 && deMario.anfitrion === 'Raúl', JSON.stringify(deMario))
    ok('Laura también la ve (es abierta)', (await estadoDeLaSala(2)).salas.some((x) => x.clave === c.clave && !x.invitado))
    const fuera = await esperarCambio('pumba', 2, -1, 10, mesa)
    ok('Laura, sin sentarse, recibe lo necesario para unirse', !fuera.ok && fuera.codigo === 403 && fuera.unirse?.clave === c.clave && fuera.unirse.libres === 3)
    ok('Raúl solo no puede empezar (el Pumba es de 2 o más)', !(await actuar('pumba', 0, { accion: 'nueva' }, mesa)).ok)
    ok('Laura se une', (await unirseAMesa(2, c.clave)).ok)
    let r = await actuar('pumba', 0, { accion: 'sala', que: 'maquina', dificultad: 'facil' }, mesa)
    ok('Raúl pone una máquina: 3 sentados', r.ok && r.estado.sitios.length === 3 && r.estado.sala?.plazas === 4, r.ok ? JSON.stringify(r.estado.sitios) : r.error)
    ok('Mario se une (invitado) y deja de estar en los invitados', (await unirseAMesa(1, c.clave)).ok && (await ver('pumba', 0, -1, 10, mesa)).sala?.invitados.length === 0)
    ok('sala llena: Ana no cabe… salvo que haya máquina, que se levanta por ella', (await unirseAMesa(3, c.clave)).ok && (await ver('pumba', 3, -1, 10, mesa)).sitios.every((x) => x.persona !== null))
    r = await actuar('pumba', 3, { accion: 'sala', que: 'levantarse' }, mesa)
    ok('Ana se levanta: vuelve a ver la sala desde fuera', !r.ok && r.codigo === 403 && Boolean(r.unirse))
    r = await actuar('pumba', 0, { accion: 'nueva' }, mesa)
    ok('ya son 3: Raúl empieza', r.ok && (r.estado.partida as VistaPumba).n === 3, r.ok ? '' : r.error)
    ok('con la partida en curso nadie se une ni se levanta', !(await unirseAMesa(3, c.clave)).ok && !(await actuar('pumba', 2, { accion: 'sala', que: 'levantarse' }, mesa)).ok)
    ok('pero sí se puede invitar', (await actuar('pumba', 2, { accion: 'sala', que: 'invitar', personas: [3] }, mesa)).ok)
    const resumen = (await estadoDeLaSala(0)).mesas.find((m) => m.clave === c.clave)
    ok('en «Tus mesas» sale con sus plazas', resumen?.plazas === 4 && resumen.libres === 1 && resumen.abierta === true, JSON.stringify(resumen))

    // Una privada: solo los invitados la ven
    const p = await crearMesa(2, 'domino', [{ persona: 2 }], { plazas: 2, abierta: false })
    ok('Laura monta un dominó privado', p.ok)
    if (!p.ok) return
    ok('Ana no la ve ni se puede unir', !(await estadoDeLaSala(3)).salas.some((x) => x.clave === p.clave) && !(await unirseAMesa(3, p.clave)).ok)
    await actuar('domino', 2, { accion: 'sala', que: 'invitar', personas: [3] }, { mesa: p.clave })
    ok('invitada, ya sí', (await estadoDeLaSala(3)).salas.some((x) => x.clave === p.clave && x.invitado) && (await unirseAMesa(3, p.clave)).ok)
    r = await actuar('domino', 2, { accion: 'sala', que: 'plazas', n: 4 }, { mesa: p.clave })
    ok('se pueden abrir más plazas (hasta lo que admite el juego)', r.ok && r.estado.sala?.plazas === 4 && !(await actuar('domino', 2, { accion: 'sala', que: 'plazas', n: 5 }, { mesa: p.clave })).ok)
    await actuar('domino', 3, { accion: 'sala', que: 'levantarse' }, { mesa: p.clave })
    r = await actuar('domino', 2, { accion: 'sala', que: 'levantarse' }, { mesa: p.clave })
    ok('si se levanta la última persona, la sala se quita', !r.ok && r.codigo === 410 && !(await estadoDeLaSala(2)).mesas.some((m) => m.clave === p.clave))
  }

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  process.exit(fallos > 0 ? 1 : 0)
}

void main()

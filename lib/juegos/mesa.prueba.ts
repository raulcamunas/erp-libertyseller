import {
  acelerarElTiempo,
  actuar,
  almacenEnMemoria,
  equipar,
  esperarCambio,
  estadoDeLaSala,
  guardadoTerminado,
  pedirRescate,
  reiniciarElServidor,
  usarAlmacen,
  type EstadoDeMesa,
  type Opciones,
} from '@/lib/juegos/mesa-servidor'
import { RITMO } from '@/lib/juegos/maquina'
import type { JuegoId } from '@/lib/juegos/catalogo'
import type { VistaDePartida } from '@/lib/juegos/brisca'
import type { VistaAjedrez } from '@/lib/juegos/ajedrez'
import type { VistaPoker } from '@/lib/juegos/poker'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const casilla = (n: string) => (8 - Number(n[1])) * 8 + 'abcdefgh'.indexOf(n[0])

async function main() {
  const almacen = almacenEnMemoria('pruebas')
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
    const tras = (await esperarCambio('ajedrez', (1 - blancas) as 0 | 1, -1, 0)) as EstadoDeMesa<VistaAjedrez>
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
    ok('tras reiniciar la banca sigue igual y las fichas en la mesa también', sala.banca.join() === '7000,9000' && sala.enMesa.join() === '3000,1000', `${sala.banca} / ${sala.enMesa}`)
    r = await actuar('poker', 1, { accion: 'rendirse' })
    ok('rendirse en el póker es levantarse: acaba la sesión', r.ok && Boolean(r.estado.final))
    const s2 = await estadoDeLaSala(0)
    ok('las fichas vuelven a la banca: nada se pierde', s2.banca[0] + s2.banca[1] === 20000 && s2.enMesa.join() === '0,0', `${s2.banca}`)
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
    const hasta = async (juego: JuegoId, yo: 0 | 1, cumple: (e: EstadoDeMesa) => boolean, op: Opciones = MAQ, ms = 20_000) => {
      const fin = Date.now() + ms
      let e = await esperarCambio(juego, yo, -1, 0, op)
      while (!cumple(e) && Date.now() < fin) e = await esperarCambio(juego, yo, e.version, 500, op)
      return e
    }
    const avisosAntes = almacen.avisos.length
    const salaAntes = await estadoDeLaSala(0)
    let r = await actuar('brisca', 0, { accion: 'nueva', dificultad: 'dificil' }, MAQ)
    ok('Raúl empieza una brisca contra la máquina en Difícil', r.ok && r.estado.maquina?.dificultad === 'dificil' && r.estado.nombres[1] === 'La máquina', r.ok ? '' : r.error)
    ok('la máquina lleva su robot y siempre «está»', r.ok && r.estado.aspecto[1].avatar === 'robot' && r.estado.rival.aqui)
    const deMario = await esperarCambio('brisca', 1, -1, 0)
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
    ok('la sala la apunta contra la máquina, fuera del marcador entre los dos', sala.ultimas[0]?.maquina?.dificultad === 'dificil' && JSON.stringify(sala.total) === JSON.stringify(salaAntes.total))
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
    const tras2 = await esperarCambio('ajedrez', 1, -1, 0, MAQ)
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
    const e = await esperarCambio('damas', 1, -1, 0)
    ok('Mario ve a Raúl con el dado en la mesa', e.aspecto[0].avatar === 'dado')
    await guardadoTerminado()
    reiniciarElServidor()
    ok('se guarda', (await estadoDeLaSala(0)).equipo[0].avatar === 'dado')
  }

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  process.exit(fallos > 0 ? 1 : 0)
}

void main()

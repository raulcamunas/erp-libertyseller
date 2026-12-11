import { actuar, almacenEnMemoria, esperarCambio, estadoDeLaSala, guardadoTerminado, pedirRescate, reiniciarElServidor, usarAlmacen, type EstadoDeMesa } from '@/lib/juegos/mesa-servidor'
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

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  process.exit(fallos > 0 ? 1 : 0)
}

void main()

import { logrosNuevos, nivelDe, puntuar, type PartidaJugada } from '@/lib/juegos/puntos'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const AHORA = Date.parse('2026-12-11T12:00:00Z')
let t = AHORA - 30 * 24 * 3600 * 1000
/** Partidas en orden de juego; la sala las guarda al revés (la última primero) */
const jugadas = (...ps: Omit<PartidaJugada, 'cuando'>[]): PartidaJugada[] => ps.map((p) => ({ ...p, cuando: new Date((t += 3600_000)).toISOString() })).reverse()

console.log('\n=== puntos ===')
{
  const f = jugadas(
    { juego: 'ajedrez', ganador: 0, motivo: 'Jaque mate', detalle: { jugadas: 40 } },
    { juego: 'brisca', ganador: 1, motivo: '68 a 52', detalle: { puntos: [52, 68] } },
    { juego: 'damas', ganador: null, motivo: 'Tablas', detalle: {} },
  )
  const p = puntuar(f, AHORA)
  ok('ajedrez 30 + perder la brisca 2 + tablas 10 = 42 para Raúl', p.puntos[0] === 42, String(p.puntos))
  ok('perder el ajedrez 2 + brisca 10 + tablas 10 = 22 para Mario', p.puntos[1] === 22, String(p.puntos))
  ok('Raúl tiene «Jaque mate», «Fulminante» y «Primera sangre»', Boolean(p.logros.mate[0] && p.logros.fulminante[0] && p.logros.primera[0] && !p.logros.mate[1]))
  ok('los puntos de cada partida, en su orden', JSON.stringify(p.porPartida) === '[[10,10],[2,10],[30,2]]', JSON.stringify(p.porPartida))
  const r = puntuar(jugadas({ juego: 'pumba', ganador: 1, motivo: 'Raúl se rinde', detalle: { rendicion: true } }), AHORA)
  ok('rendirse no da puntos por jugar', r.puntos[0] === 0 && r.puntos[1] === 10)
}

console.log('\n=== rachas y logros ===')
{
  const tres = jugadas(...Array.from({ length: 5 }, () => ({ juego: 'pumba' as const, ganador: 1 as const, motivo: '', detalle: {} })))
  const p = puntuar(tres, AHORA)
  ok('5 seguidas: 10+10+15+15+15 = 65', p.puntos[1] === 65, String(p.puntos[1]))
  ok('«En racha» e «Imparable»', Boolean(p.logros.racha3[1] && p.logros.racha5[1]))
  const antes = puntuar(tres.slice(1), AHORA)
  ok('la quinta da «Imparable» como logro nuevo', JSON.stringify(logrosNuevos(antes, p)) === '[[],["racha5"]]', JSON.stringify(logrosNuevos(antes, p)))
  const poker = puntuar(jugadas({ juego: 'poker', ganador: 0, motivo: '', detalle: { neto: [2400, -2400], mejor: [7, 3] } }), AHORA)
  ok('«Tiburón» y «Mano de oro» en el póker', Boolean(poker.logros.tiburon[0] && poker.logros.manoDeOro[0] && !poker.logros.manoDeOro[1]))
  const todos = puntuar(jugadas(...(['brisca', 'pumba', 'poker', 'domino', 'damas', 'ajedrez'] as const).map((juego) => ({ juego, ganador: 0 as const, motivo: '', detalle: {} }))), AHORA)
  ok('ganar a los seis: «Todoterreno»', Boolean(todos.logros.todoterreno[0]))
}

console.log('\n=== niveles ===')
{
  ok('0 puntos: Novato, nivel 1', nivelDe(0).nombre === 'Novato' && nivelDe(0).n === 1)
  ok('70 puntos: Aprendiz, a medio camino', nivelDe(70).nombre === 'Aprendiz' && Math.abs(nivelDe(70).avance - 0.5) < 0.01)
  ok('5.000 puntos: Mito y la barra llena', nivelDe(5000).nombre === 'Mito' && nivelDe(5000).hasta === null && nivelDe(5000).avance === 1)
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
if (fallos > 0) process.exit(1)

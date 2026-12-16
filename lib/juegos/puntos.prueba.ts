import { logrosNuevos, NIVEL_MAXIMO, nivelDe, PUNTOS_POR_VICTORIA, puntosPorPuesto, puntuar, xpContraLaMaquina, xpDelNivel, type PartidaJugada } from '@/lib/juegos/puntos'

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
type Entrada = Omit<PartidaJugada, 'cuando' | 'sitios' | 'mesa'> & Partial<Pick<PartidaJugada, 'sitios' | 'mesa'>>
/** Sin sitios, Raúl (0) contra Mario (1) en la mesa de siempre */
const jugadas = (...ps: Entrada[]): PartidaJugada[] =>
  ps.map((p) => ({ sitios: [{ persona: 0 }, { persona: 1 }], mesa: p.juego, ...p, cuando: new Date((t += 3600_000)).toISOString() })).reverse()

console.log('\n=== puntos ===')
{
  const f = jugadas(
    { juego: 'ajedrez', ganador: 0, motivo: 'Jaque mate', detalle: { jugadas: 40 } },
    { juego: 'brisca', ganador: 1, motivo: '68 a 52', detalle: { puntos: [52, 68] } },
    { juego: 'damas', ganador: null, motivo: 'Tablas', detalle: {} },
  )
  const p = puntuar(f, 2, AHORA)
  ok('ajedrez 30 + perder la brisca 2 + tablas 10 = 42 para Raúl', p.puntos[0] === 42, String(p.puntos))
  ok('perder el ajedrez 2 + brisca 10 + tablas 10 = 22 para Mario', p.puntos[1] === 22, String(p.puntos))
  ok('Raúl tiene «Jaque mate», «Fulminante» y «Primera sangre»', Boolean(p.logros.mate[0] && p.logros.fulminante[0] && p.logros.primera[0] && !p.logros.mate[1]))
  ok('los puntos de cada partida, en su orden', JSON.stringify(p.porPartida) === '[[10,10],[2,10],[30,2]]', JSON.stringify(p.porPartida))
  const r = puntuar(jugadas({ juego: 'pumba', ganador: 1, motivo: 'Raúl se rinde', detalle: { rendicion: true } }), 2, AHORA)
  ok('rendirse no da puntos por jugar', r.puntos[0] === 0 && r.puntos[1] === 10)
}

console.log('\n=== rachas y logros ===')
{
  const tres = jugadas(...Array.from({ length: 5 }, () => ({ juego: 'pumba' as const, ganador: 1 as const, motivo: '', detalle: {} })))
  const p = puntuar(tres, 2, AHORA)
  ok('5 seguidas: 10+10+15+15+15 = 65', p.puntos[1] === 65, String(p.puntos[1]))
  ok('«En racha» e «Imparable»', Boolean(p.logros.racha3[1] && p.logros.racha5[1]))
  const antes = puntuar(tres.slice(1), 2, AHORA)
  ok('la quinta da «Imparable» como logro nuevo', JSON.stringify(logrosNuevos(antes, p)) === '[[],["racha5"]]', JSON.stringify(logrosNuevos(antes, p)))
  const poker = puntuar(jugadas({ juego: 'poker', ganador: 0, motivo: '', detalle: { neto: [2400, -2400], mejor: [7, 3] } }), 2, AHORA)
  ok('«Tiburón» y «Mano de oro» en el póker', Boolean(poker.logros.tiburon[0] && poker.logros.manoDeOro[0] && !poker.logros.manoDeOro[1]))
  const filasTodos = jugadas(...(['brisca', 'pumba', 'poker', 'domino', 'damas', 'ajedrez'] as const).map((juego) => ({ juego, ganador: 0 as const, motivo: '', detalle: {} })))
  const todos = puntuar(filasTodos, 2, AHORA)
  ok('ganar a los seis: «Todoterreno»', Boolean(todos.logros.todoterreno[0]))
  // Desde que llegó el Poo Fighters, hacen falta los siete (y quien ya lo tenía, lo conserva)
  t = Date.parse('2026-12-20T10:00:00Z')
  const filasSeis = jugadas(...(['brisca', 'pumba', 'poker', 'domino', 'damas', 'ajedrez'] as const).map((juego) => ({ juego, ganador: 1 as const, motivo: '', detalle: {} })))
  const seisDespues = puntuar(filasSeis, 2, AHORA)
  ok('después del Poo Fighters, seis no bastan', !seisDespues.logros.todoterreno[1])
  const siete = puntuar(jugadas(...(['brisca', 'pumba', 'poo', 'poker', 'domino', 'damas', 'ajedrez'] as const).map((juego) => ({ juego, ganador: 1 as const, motivo: '', detalle: {} }))), 2, AHORA)
  ok('con los siete, sí', Boolean(siete.logros.todoterreno[1]))
  const yaLoTenia = puntuar([...filasSeis, ...filasTodos], 2, AHORA)
  ok('el que lo ganó con seis lo conserva', Boolean(yaLoTenia.logros.todoterreno[0]))
  t = AHORA - 20 * 24 * 3600 * 1000
}

console.log('\n=== niveles ===')
{
  ok('0 de experiencia: Novato, nivel 1', nivelDe(0).nombre === 'Novato' && nivelDe(0).n === 1)
  ok('25 para el nivel 2 y 70 para el 3 (Aprendiz)', nivelDe(24).n === 1 && nivelDe(25).n === 2 && nivelDe(70).n === 3 && nivelDe(70).nombre === 'Aprendiz')
  ok('47,5: nivel 2 a medio camino', nivelDe(47.5).n === 2 && Math.abs(nivelDe(47.5).avance - 0.5) < 0.01, String(nivelDe(47.5).avance))
  ok('cada nivel cuesta lo mismo o más que el anterior', Array.from({ length: 28 }, (_, i) => xpDelNivel(i + 3) - xpDelNivel(i + 2) >= xpDelNivel(i + 2) - xpDelNivel(i + 1)).every(Boolean))
  ok('5.000: nivel 30, Mito y la barra llena', nivelDe(5000).n === NIVEL_MAXIMO && nivelDe(5000).nombre === 'Mito' && nivelDe(5000).hasta === null && nivelDe(5000).avance === 1)
  ok('el 30 se alcanza con unos 3.900', xpDelNivel(30) > 3500 && xpDelNivel(30) < 4300, String(xpDelNivel(30)))
}

console.log('\n=== contra la máquina ===')
{
  // Raúl en el sitio 0 y la máquina en el 1
  const maq = (juego: PartidaJugada['juego'], ganador: 0 | 1 | null, dificultad: 'facil' | 'normal' | 'dificil', extra: Partial<PartidaJugada> = {}): Entrada => ({
    juego,
    ganador,
    motivo: '',
    detalle: {},
    sitios: [{ persona: 0 }, { maquina: dificultad }],
    mesa: `maquina:${juego}:0`,
    ...extra,
  })
  const f = jugadas(maq('ajedrez', 0, 'dificil', { motivo: 'Jaque mate', detalle: { jugadas: 30 } }), maq('brisca', 1, 'facil'), maq('damas', 0, 'facil'))
  const p = puntuar(f, 2, AHORA)
  ok('no cuenta para la clasificación entre los dos', p.puntos[0] === 0 && p.puntos[1] === 0 && p.semana[0] === 0)
  ok('ganar el ajedrez en Difícil: 15; perder la brisca: 1; ganar las damas en Fácil: 4', p.xp[0] === 20, String(p.xp))
  ok('la máquina no suma nada al otro', p.xp[1] === 0)
  ok('mucho menos que ganar al otro (30)', xpContraLaMaquina('ajedrez', 'dificil', 'gana') < PUNTOS_POR_VICTORIA.ajedrez)
  ok('«Más listo que la máquina», «Jaque mate» y «Primera sangre»', Boolean(p.logros.robot[0] && p.logros.mate[0] && p.logros.primera[0] && !p.logros.robot[1]))
  ok('las victorias por dificultad', p.contraLaMaquina[0].dificil === 1 && p.contraLaMaquina[0].facil === 1 && p.contraLaMaquina[0].normal === 0)
  const facil = puntuar(jugadas(maq('ajedrez', 0, 'facil', { motivo: 'Jaque mate', detalle: { jugadas: 30 } })), 2, AHORA)
  ok('un mate a la Fácil no da «Jaque mate» (solo en Difícil)', !facil.logros.mate[0] && Boolean(facil.logros.primera[0]))
  const rendido = puntuar(jugadas(maq('pumba', 1, 'normal', { detalle: { rendicion: true } })), 2, AHORA)
  ok('rendirse contra la máquina no da nada', rendido.xp[0] === 0)
  const seis = puntuar(jugadas(...(['brisca', 'pumba', 'poker', 'domino', 'damas', 'ajedrez'] as const).map((j) => maq(j, 0, 'dificil'))), 2, AHORA)
  ok('ganar a la Difícil en los seis: «Sin piedad»', Boolean(seis.logros.sinPiedad[0]) && !seis.logros.todoterreno[0])
}

console.log('\n=== mesas de más gente ===')
{
  // Raúl (0), Mario (1), Laura (2) y la máquina: gana Laura
  const sitios = [{ persona: 0 }, { persona: 1 }, { persona: 2 }, { maquina: 'normal' as const }]
  const p = puntuar(jugadas({ juego: 'pumba', ganador: 2, motivo: '', detalle: {}, sitios, mesa: 'mesa:pumba:abcd1234' }), 3, AHORA)
  ok('a cuatro, ganar da 10 × 2 = 20 y jugar 2 a cada uno', p.puntos[2] === 20 && p.puntos[0] === 2 && p.puntos[1] === 2, String(p.puntos))
  ok('la experiencia por sitio: la máquina, 0', JSON.stringify(p.porPartida[0]) === '[2,2,20,0]', JSON.stringify(p.porPartida))
  ok('Laura tiene «Primera sangre»', Boolean(p.logros.primera[2] && !p.logros.primera[0]))
  // Ana sola con dos máquinas: es practicar (experiencia, sin puntos)
  const sola = puntuar(jugadas({ juego: 'pumba', ganador: 0, motivo: '', detalle: {}, sitios: [{ persona: 2 }, { maquina: 'dificil' }, { maquina: 'facil' }], mesa: 'mesa:pumba:x1y2z3' }), 3, AHORA)
  ok('sola con máquinas no da puntos', sola.puntos.every((x) => x === 0), String(sola.puntos))
  ok('pero sí experiencia (contra la más difícil)', sola.xp[2] > 0 && sola.contraLaMaquina[2].dificil === 1, `${sola.xp} ${JSON.stringify(sola.contraLaMaquina[2])}`)
  // Mario se rinde en una mesa de tres: no gana nadie y él no suma por jugar
  const rendido = puntuar(jugadas({ juego: 'pumba', ganador: null, motivo: 'Mario lo deja', detalle: { rendidos: [1] }, sitios: sitios.slice(0, 3), mesa: 'mesa:pumba:q1w2' }), 3, AHORA)
  ok('el que lo deja no suma por jugar', rendido.puntos[1] === 0 && rendido.puntos[0] > 0, String(rendido.puntos))
}

console.log('\n=== puestos (el Pumba a más de dos sigue tras el primero) ===')
{
  ok('a seis (ganar 30): 30, 15, 11, 8, 4 y 2', [1, 2, 3, 4, 5, 6].map((k) => puntosPorPuesto(30, k, 6)).join() === '30,15,11,8,4,2', [1, 2, 3, 4, 5, 6].map((k) => puntosPorPuesto(30, k, 6)).join())
  ok('a tres (ganar 15): 15, 8 y 2', [1, 2, 3].map((k) => puntosPorPuesto(15, k, 3)).join() === '15,8,2')
  // Raúl 2.º, Mario 4.º, Laura 1.ª y la máquina 3.ª
  const sitios = [{ persona: 0 }, { persona: 1 }, { persona: 2 }, { maquina: 'normal' as const }]
  const p = puntuar(jugadas({ juego: 'pumba', ganador: 2, motivo: '', detalle: { puestos: [2, 4, 1, 3] }, sitios, mesa: 'mesa:pumba:pp' }), 3, AHORA)
  ok('la que gana se lleva lo de ganar (20); el 2.º la mitad (10); el último, lo de jugar (2)', p.puntos[2] === 20 && p.puntos[0] === 10 && p.puntos[1] === 2, String(p.puntos))
  ok('quedar 2.º no es ganar: no cuenta para la racha ni da «Primera sangre»', !p.logros.primera[0])
  // Con alguien que lo deja: no tiene puesto ni suma
  const q = puntuar(jugadas({ juego: 'pumba', ganador: 0, motivo: '', detalle: { puestos: [1, null, 2], rendidos: [1] }, sitios: sitios.slice(0, 3), mesa: 'mesa:pumba:qq' }), 3, AHORA)
  ok('el que lo deja, 0; entre los otros dos, ganar y lo de jugar', q.puntos[1] === 0 && q.puntos[0] === 15 && q.puntos[2] === 2, String(q.puntos))
  // Practicando contra tres máquinas: quedar 2.º da algo más que perder
  const pr = puntuar(jugadas({ juego: 'pumba', ganador: 1, motivo: '', detalle: { puestos: [2, 1, 3, 4] }, sitios: [{ persona: 0 }, { maquina: 'dificil' }, { maquina: 'dificil' }, { maquina: 'dificil' }], mesa: 'maquina:pumba:0' }), 2, AHORA)
  const ultimo = puntuar(jugadas({ juego: 'pumba', ganador: 1, motivo: '', detalle: { puestos: [4, 1, 2, 3] }, sitios: [{ persona: 0 }, { maquina: 'dificil' }, { maquina: 'dificil' }, { maquina: 'dificil' }], mesa: 'maquina:pumba:0' }), 2, AHORA)
  ok('contra máquinas, quedar 2.º da más experiencia que quedar último', pr.xp[0] > ultimo.xp[0] && ultimo.xp[0] === 1, `${pr.xp[0]} / ${ultimo.xp[0]}`)
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
if (fallos > 0) process.exit(1)

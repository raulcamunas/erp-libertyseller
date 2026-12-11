import { azarFijo, type Jugador } from '@/lib/juegos/comun'
import { aplicar, casillaDe, desdeFen, FEN_INICIAL, legales, materialInsuficiente, moverPieza, notacion, nuevaPartidaDeAjedrez, vistaAjedrez, type Ajedrez, type Posicion } from '@/lib/juegos/ajedrez'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

function perft(s: Posicion, d: number): number {
  if (d === 0) return 1
  const ms = legales(s)
  if (d === 1) return ms.length
  let n = 0
  for (const m of ms) n += perft(aplicar(s, m), d - 1)
  return n
}

/** Juega una lista de jugadas en notación de casillas («e2e4 e7e5 …») */
function jugar(p: Ajedrez, jugadas: string): Ajedrez {
  for (const x of jugadas.split(' ')) {
    const j = (p.pos.turno === 'w' ? p.blancas : 1 - p.blancas) as Jugador
    const r = moverPieza(p, j, casillaDe(x.slice(0, 2)), casillaDe(x.slice(2, 4)), x[4])
    if (!r.ok) throw new Error(`${x}: ${r.error}`)
    p = r.partida
  }
  return p
}

function main() {
  console.log('\n=== recuentos de referencia (perft) ===')
  const casos: [string, string, number[]][] = [
    ['salida', FEN_INICIAL, [20, 400, 8902, 197281]],
    ['Kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
    ['posición 3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
    ['posición 4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['posición 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ]
  for (const [nombre, fen, esperado] of casos) {
    const s = desdeFen(fen)
    const sale = esperado.map((_, i) => perft(s, i + 1))
    ok(
      `${nombre}: ${esperado.join(', ')}`,
      sale.every((n, i) => n === esperado[i]),
      sale.join(', '),
    )
  }

  console.log('\n=== una partida ===')
  {
    let p = nuevaPartidaDeAjedrez('x', 1)
    ok('Mario lleva blancas y tiene 20 jugadas', vistaAjedrez(p, 1).misJugadas.length === 20 && vistaAjedrez(p, 0).misJugadas.length === 0)
    ok('Raúl no puede mover las blancas', !moverPieza(p, 0, casillaDe('e2'), casillaDe('e4'), null).ok)
    p = jugar(p, 'f2f3 e7e5 g2g4 d8h4')
    ok('mate del pastor al revés: jaque mate de Raúl', p.final?.ganador === 0 && p.final.motivo === 'Jaque mate', JSON.stringify(p.final))
    ok('notación: … Dh4#', p.historial.join(' ') === 'f3 e5 g4 Dh4#', p.historial.join(' '))
  }

  console.log('\n=== reglas especiales ===')
  {
    let p = nuevaPartidaDeAjedrez('x', 0)
    p = jugar(p, 'e2e4 a7a6 e4e5 d7d5 e5d6')
    ok('al paso: el peón de d5 desaparece', p.pos.tablero[casillaDe('d5')] === null && p.pos.tablero[casillaDe('d6')] === 'P' && p.historial[4] === 'exd6')
    let q = nuevaPartidaDeAjedrez('x', 0)
    q = jugar(q, 'g1f3 g8f6 g2g3 g7g6 f1g2 f8g7 e1g1')
    ok('enroque corto: rey en g1 y torre en f1', q.pos.tablero[casillaDe('g1')] === 'K' && q.pos.tablero[casillaDe('f1')] === 'R' && q.historial[6] === 'O-O' && !q.pos.enroques.includes('K'))
    const c: Ajedrez = { ...nuevaPartidaDeAjedrez('x', 0), pos: desdeFen('8/P6k/8/8/8/8/8/K7 w - - 0 1') }
    const r = moverPieza(c, 0, casillaDe('a7'), casillaDe('a8'), 'N')
    ok('corona a caballo si se pide', r.ok && r.partida.pos.tablero[casillaDe('a8')] === 'N' && r.partida.historial[0] === 'a8=C')
    const r2 = moverPieza(c, 0, casillaDe('a7'), casillaDe('a8'), null)
    ok('y a dama si no', r2.ok && r2.partida.pos.tablero[casillaDe('a8')] === 'Q')
    const ahogado: Ajedrez = { ...nuevaPartidaDeAjedrez('x', 0), pos: desdeFen('7k/8/6Q1/8/8/8/8/K7 w - - 0 1') }
    const r3 = moverPieza(ahogado, 0, casillaDe('g6'), casillaDe('f7'), null)
    ok('rey ahogado son tablas', r3.ok && r3.partida.final?.ganador === null && r3.partida.final.motivo === 'Rey ahogado', JSON.stringify(r3.ok && r3.partida.final))
    ok('rey contra rey y alfil: tablas', materialInsuficiente(desdeFen('7k/8/8/8/8/8/8/K1B5 w - - 0 1').tablero))
    ok('rey contra rey y torre: no', !materialInsuficiente(desdeFen('7k/8/8/8/8/8/8/K1R5 w - - 0 1').tablero))
    const dos = desdeFen('7k/8/8/8/8/8/8/R4RK1 w - - 0 1')
    const ms = legales(dos)
    const t = ms.find((m) => m.de === casillaDe('a1') && m.a === casillaDe('d1'))
    ok('dos torres a la misma casilla: Tad1', t !== undefined && notacion(dos, t, ms) === 'Tad1', t && notacion(dos, t, ms))
    let rep = nuevaPartidaDeAjedrez('x', 0)
    rep = jugar(rep, 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')
    ok('triple repetición: tablas', rep.final?.motivo === 'Tablas por triple repetición', JSON.stringify(rep.final))
    ok('no se mueve después del final', !moverPieza(rep, 0, casillaDe('e2'), casillaDe('e4'), null).ok)
  }

  console.log('\n=== 300 partidas al azar ===')
  {
    let bien = true
    let detalle = ''
    const finales: Record<string, number> = {}
    for (let k = 0; k < 300 && bien; k++) {
      const azar = azarFijo(31 + k)
      let p = nuevaPartidaDeAjedrez('x', (k % 2) as Jugador)
      for (let paso = 0; paso < 1500 && !p.final; paso++) {
        const yo = (p.pos.turno === 'w' ? p.blancas : 1 - p.blancas) as Jugador
        const v = vistaAjedrez(p, yo)
        const m = v.misJugadas[Math.floor(azar() * v.misJugadas.length)]
        const r = moverPieza(p, yo, m.de, m.a, 'QRBN'[Math.floor(azar() * 4)])
        if (!r.ok) {
          bien = false
          detalle = `partida ${k}: ${r.error}`
          break
        }
        p = r.partida
      }
      if (!p.final) {
        bien = false
        detalle = `partida ${k} sin acabar`
      } else finales[p.final.motivo] = (finales[p.final.motivo] ?? 0) + 1
    }
    ok('todas acaban (mate, ahogado o tablas)', bien, detalle)
    ok('ha habido algún mate', (finales['Jaque mate'] ?? 0) > 5, JSON.stringify(finales))
  }

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  if (fallos > 0) process.exit(1)
}

main()

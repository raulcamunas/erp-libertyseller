import { azarFijo, type Jugador } from '@/lib/juegos/comun'
import { mover, movimientos, nuevaPartidaDeDamas, tableroInicial, vistaDamas, type Casilla, type Damas } from '@/lib/juegos/damas'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const sq = (f: number, c: number) => f * 8 + c
/** Un tablero vacío con las piezas que se digan: «b» peón blanco, «B» dama blanca, «n» y «N» las negras */
function tablero(piezas: Record<number, 'b' | 'B' | 'n' | 'N'>): Casilla[] {
  const t: Casilla[] = Array(64).fill(null)
  for (const [i, x] of Object.entries(piezas)) t[Number(i)] = { blanca: x.toLowerCase() === 'b', dama: x === x.toUpperCase() }
  return t
}

function main() {
  console.log('\n=== la salida ===')
  {
    const t = tableroInicial()
    ok('12 y 12 en casillas oscuras', t.filter((x) => x?.blanca).length === 12 && t.filter((x) => x && !x.blanca).length === 12)
    ok('las blancas tienen 7 jugadas', movimientos(t, true).length === 7, String(movimientos(t, true).length))
    const p = nuevaPartidaDeDamas('x', 1)
    ok('Mario lleva blancas y empieza', vistaDamas(p, 1).turno === 1 && vistaDamas(p, 1).soyBlancas && vistaDamas(p, 1).misMovimientos.length === 7)
    ok('Raúl no puede mover', !mover(p, 0, [sq(2, 1), sq(3, 0)]).ok)
  }

  console.log('\n=== comer ===')
  {
    const t = tablero({ [sq(5, 2)]: 'b', [sq(4, 3)]: 'n', [sq(6, 5)]: 'b' })
    const m = movimientos(t, true)
    ok(
      'comer no es obligatorio: vale la captura y también mover otra pieza',
      m.some((x) => x.camino.join() === [sq(5, 2), sq(3, 4)].join()) && m.some((x) => x.capturas.length === 0 && x.camino[0] === sq(6, 5)),
      JSON.stringify(m.map((x) => x.camino)),
    )
    ok('la captura va primero en la lista', m[0].capturas.length === 1)
    const sinComer: Damas = { ...nuevaPartidaDeDamas('x', 0), tablero: t }
    const r0 = mover(sinComer, 0, [sq(6, 5), sq(5, 6)])
    ok('se puede mover sin comer teniendo captura', r0.ok && r0.partida.tablero[sq(4, 3)] !== null)
    const atras = tablero({ [sq(3, 2)]: 'b', [sq(4, 3)]: 'n' })
    ok(
      'el peón no come hacia atrás',
      movimientos(atras, true).every((x) => x.capturas.length === 0),
    )
    const doble = tablero({ [sq(7, 0)]: 'b', [sq(6, 1)]: 'n', [sq(4, 3)]: 'n', [sq(6, 7)]: 'b', [sq(5, 6)]: 'n' })
    const md = movimientos(doble, true)
    ok(
      'se puede comer una o dos, pero el salto se completa',
      md.some((x) => x.capturas.length === 2 && x.camino.join() === [sq(7, 0), sq(5, 2), sq(3, 4)].join()) &&
        md.some((x) => x.capturas.length === 1 && x.camino[0] === sq(6, 7)) &&
        !md.some((x) => x.camino.join() === [sq(7, 0), sq(5, 2)].join()),
      JSON.stringify(md.map((x) => x.camino)),
    )
    const vuela = tablero({ [sq(7, 0)]: 'B', [sq(3, 4)]: 'n' })
    const mv = movimientos(vuela, true)
    const comeLejos = mv.filter((x) => x.capturas.length)
    ok('la dama come de lejos y cae donde quiera detrás', comeLejos.length === 3 && comeLejos.every((x) => x.capturas[0] === sq(3, 4)), JSON.stringify(comeLejos.map((x) => x.camino)))
    const calidad = tablero({ [sq(7, 0)]: 'B', [sq(5, 2)]: 'n', [sq(7, 4)]: 'b', [sq(6, 5)]: 'n' })
    const mc = movimientos(calidad, true)
    ok('se elige con qué comer: con la dama o con el peón', mc.some((x) => x.capturas.length && x.conDama) && mc.some((x) => x.capturas.length && !x.conDama), JSON.stringify(mc.map((x) => x.camino)))
    const p: Damas = { ...nuevaPartidaDeDamas('x', 0), tablero: tablero({ [sq(1, 2)]: 'b', [sq(5, 5)]: 'n' }) }
    const r = mover(p, 0, [sq(1, 2), sq(0, 1)])
    ok('al llegar al fondo se corona', r.ok && r.partida.tablero[sq(0, 1)]?.dama === true)
    const ultima: Damas = { ...nuevaPartidaDeDamas('x', 0), tablero: tablero({ [sq(5, 2)]: 'b', [sq(4, 3)]: 'n' }) }
    const r2 = mover(ultima, 0, [sq(5, 2), sq(3, 4)])
    ok('comida la última: gana quien come', r2.ok && r2.partida.final?.ganador === 0 && r2.partida.final.motivo === 'Sin piezas')
  }

  console.log('\n=== 500 partidas al azar ===')
  {
    let bien = true
    let detalle = ''
    const finales: Record<string, number> = {}
    for (let k = 0; k < 500 && bien; k++) {
      const azar = azarFijo(77 + k)
      let p = nuevaPartidaDeDamas('x', (k % 2) as Jugador)
      for (let paso = 0; paso < 2000 && !p.final; paso++) {
        const yo = p.turnoBlancas ? p.blancas : ((1 - p.blancas) as Jugador)
        const v = vistaDamas(p, yo)
        const m = v.misMovimientos[Math.floor(azar() * v.misMovimientos.length)]
        const r = mover(p, yo, m.camino)
        if (!r.ok) {
          bien = false
          detalle = `partida ${k}: ${r.error}`
          break
        }
        p = r.partida
      }
      if (!p.final) {
        bien = false
        detalle = `partida ${k} sin acabar en 2.000 jugadas`
      } else finales[p.final.motivo] = (finales[p.final.motivo] ?? 0) + 1
    }
    ok('todas acaban', bien, detalle)
    ok('y se gana por quedarse sin piezas', (finales['Sin piezas'] ?? 0) > 100, JSON.stringify(finales))
  }

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  if (fallos > 0) process.exit(1)
}

main()

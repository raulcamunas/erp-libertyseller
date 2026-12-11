import { azarFijo, type Jugador } from '@/lib/juegos/comun'
import { actuarDomino, idFicha, juegoDeFichas, ladosPara, META, nuevaPartidaDeDomino, REGLAS_DOMINO, siguienteMano, sumaDe, vistaDomino, type Domino } from '@/lib/juegos/domino'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const cuantas = (p: Domino) => p.manos[0].length + p.manos[1].length + p.pozo.length + p.linea.length

function main() {
  console.log('\n=== las fichas ===')
  {
    const fs = juegoDeFichas()
    ok('28 fichas distintas que suman 168', fs.length === 28 && new Set(fs.map(idFicha)).size === 28 && sumaDe(fs) === 168)
  }

  console.log('\n=== una mano ===')
  {
    let p = nuevaPartidaDeDomino('x', 1, azarFijo(9))
    ok('7 y 7, y 14 en el pozo; sale Mario', p.manos[0].length === 7 && p.manos[1].length === 7 && p.pozo.length === 14 && p.turno === 1)
    ok('Raúl no puede poner fuera de turno', !actuarDomino(p, 0, { accion: 'poner', ficha: idFicha(p.manos[0][0]) }).ok)
    ok('no se roba teniendo ficha', !actuarDomino(p, 1, { accion: 'robar' }).ok)
    const f = p.manos[1][0]
    let r = actuarDomino(p, 1, { accion: 'poner', ficha: idFicha(f) })
    if (r.ok) p = r.partida
    ok('la primera ficha vale cualquiera', r.ok && p.linea.length === 1 && p.turno === 0)
    ok('casar: el 3-5 casa por los dos lados con 3|5 en la mesa', JSON.stringify(ladosPara([3, 5], [{ a: 3, b: 5 }])) === '["izq","der"]')
    ok('y el 1-2 por ninguno', ladosPara([1, 2], [{ a: 3, b: 5 }]).length === 0)
    const linea = [{ a: 3, b: 5 }]
    const q: Domino = {
      ...p,
      linea,
      manos: [
        [
          [5, 6],
          [0, 0],
        ],
        p.manos[1],
      ],
      turno: 0,
      pozo: [[1, 1]],
    }
    r = actuarDomino(q, 0, { accion: 'poner', ficha: '5-6', lado: 'der' })
    ok('el 5-6 a la derecha queda 5|6 y el extremo es el 6', r.ok && JSON.stringify(r.partida.linea) === '[{"a":3,"b":5},{"a":5,"b":6}]')
    r = actuarDomino(q, 0, { accion: 'poner', ficha: '5-6', lado: 'izq' })
    ok('por la izquierda no casa', !r.ok)
    const sinNada: Domino = { ...q, manos: [[[0, 0]], q.manos[1]] }
    ok('sin ficha que case no se puede pasar habiendo pozo', !actuarDomino(sinNada, 0, { accion: 'pasar' }).ok)
    r = actuarDomino(sinNada, 0, { accion: 'robar' })
    ok('se roba y sigue siendo su turno', r.ok && r.partida.manos[0].length === 2 && r.partida.turno === 0 && r.partida.robadas[0] === 1)
    const vista = vistaDomino(sinNada, 0)
    ok('la vista dice que puede robar y no pasar', vista.puedoRobar && !vista.puedoPasar)
  }

  console.log('\n=== dominó y cierre ===')
  {
    const base = nuevaPartidaDeDomino('x', 0, azarFijo(2))
    const p: Domino = {
      ...base,
      linea: [{ a: 4, b: 2 }],
      manos: [
        [[2, 6]],
        [
          [5, 5],
          [3, 1],
        ],
      ],
      pozo: [],
      turno: 0,
    }
    const r = actuarDomino(p, 0, { accion: 'poner', ficha: '2-6' })
    ok(
      'Raúl pone la última: dominó y se apunta 14',
      r.ok && r.partida.resultado?.como === 'domino' && r.partida.resultado.ganador === 0 && r.partida.puntos[0] === 14,
      JSON.stringify(r.ok && r.partida.resultado),
    )
    const c: Domino = {
      ...base,
      linea: [{ a: 6, b: 6 }],
      manos: [
        [
          [0, 1],
          [6, 2],
        ],
        [[2, 3]],
      ],
      pozo: [],
      turno: 0,
    }
    const r2 = actuarDomino(c, 0, { accion: 'poner', ficha: '6-2' })
    ok('Raúl pone el 6-2: 0-1 y 2-3 no casan con 6|2? el 2-3 sí', r2.ok && !r2.partida.resultado && r2.partida.turno === 1)
    const c2: Domino = {
      ...base,
      linea: [{ a: 6, b: 6 }],
      manos: [
        [
          [0, 1],
          [6, 4],
        ],
        [
          [2, 3],
          [1, 1],
        ],
      ],
      pozo: [],
      turno: 0,
    }
    const r3 = actuarDomino(c2, 0, { accion: 'poner', ficha: '6-4' })
    ok(
      'tras el 6-4 nadie puede: cierre; gana Raúl (1 contra 7) y se apunta 7',
      r3.ok && r3.partida.resultado?.como === 'cierre' && r3.partida.resultado.ganador === 0 && r3.partida.puntos[0] === 7,
      JSON.stringify(r3.ok && r3.partida.resultado),
    )
  }

  console.log('\n=== 1.000 partidas al azar ===')
  {
    let bien = true
    let detalle = ''
    let manos = 0
    let cierres = 0
    for (let k = 0; k < 1000 && bien; k++) {
      const azar = azarFijo(500 + k)
      let p = nuevaPartidaDeDomino('x', (k % 2) as Jugador, azar)
      for (let paso = 0; paso < 5000 && !p.terminada; paso++) {
        if (cuantas(p) !== 28) {
          bien = false
          detalle = `partida ${k}: ${cuantas(p)} fichas`
          break
        }
        if (p.resultado) {
          manos++
          if (p.resultado.como === 'cierre') cierres++
          p = siguienteMano(p, azar)
          continue
        }
        const v = vistaDomino(p, p.turno)
        const ids = Object.keys(v.jugables)
        const cuerpo = ids.length ? { accion: 'poner', ficha: ids[Math.floor(azar() * ids.length)], lado: v.jugables[ids[0]][0] } : v.puedoRobar ? { accion: 'robar' } : { accion: 'pasar' }
        if (cuerpo.accion === 'poner') cuerpo.lado = v.jugables[cuerpo.ficha as string][Math.floor(azar() * v.jugables[cuerpo.ficha as string].length)]
        const r = actuarDomino(p, p.turno, cuerpo)
        if (!r.ok) {
          bien = false
          detalle = `partida ${k}: ${JSON.stringify(cuerpo)} → ${r.error}`
          break
        }
        p = r.partida
      }
      const f = REGLAS_DOMINO.final(p)
      if (bien && (!p.terminada || !f || p.puntos[f.ganador as Jugador] < META)) {
        bien = false
        detalle = `partida ${k}: terminada ${p.terminada}, puntos ${p.puntos}`
      }
    }
    ok('todas acaban con alguien en 50 y nunca se pierde una ficha', bien, detalle)
    ok('ha habido cierres', cierres > 0, `${manos} manos, ${cierres} cierres`)
  }

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  if (fallos > 0) process.exit(1)
}

main()

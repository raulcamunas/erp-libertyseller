import { azarFijo, type Jugador } from '@/lib/juegos/comun'
import { actuarDomino, dejarElDomino, idFicha, juegoDeFichas, ladosPara, META, nuevaPartidaDeDomino, REGLAS_DOMINO, siguienteMano, sumaDe, vistaDomino, type Domino } from '@/lib/juegos/domino'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const cuantas = (p: Domino) => p.manos.reduce((t, m) => t + m.length, 0) + p.pozo.length + p.linea.length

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

  console.log('\n=== a tres y a cuatro ===')
  {
    const p3 = nuevaPartidaDeDomino('x', 2, azarFijo(4), 3)
    ok('a tres: 7 cada uno y 7 al pozo; sale 2', p3.manos.length === 3 && p3.manos.every((m) => m.length === 7) && p3.pozo.length === 7 && p3.turno === 2)
    const p4 = nuevaPartidaDeDomino('x', 0, azarFijo(4), 4)
    ok('a cuatro: las 28 repartidas, sin pozo', p4.manos.every((m) => m.length === 7) && p4.pozo.length === 0 && cuantas(p4) === 28)
    let r = actuarDomino(p3, 2, { accion: 'poner', ficha: idFicha(p3.manos[2][0]) })
    ok('después de 2 juega 0', r.ok && r.partida.turno === 0)
    const v = vistaDomino(p3, 1)
    ok('cada uno ve a los demás en orden', v.otros.map((o) => o.a).join() === '2,0' && v.otros.every((o) => o.fichas === 7) && v.n === 3)
    // Una mano que se gana: lo de los dos que quedan
    const q: Domino = {
      ...p3,
      linea: [{ a: 3, b: 5 }],
      manos: [[[5, 6]], [[1, 1], [2, 2]], [[0, 4]]],
      pozo: [],
      turno: 0,
    }
    r = actuarDomino(q, 0, { accion: 'poner', ficha: '5-6' })
    ok('dominó a tres: se apunta lo de los otros dos (2 + 4 + 4 = 10)', r.ok && r.partida.resultado?.ganador === 0 && r.partida.resultado.puntos === 10 && r.partida.puntos[0] === 10, r.ok ? JSON.stringify(r.partida.resultado) : r.error)
    // Cierre: gana el que menos suma
    const c: Domino = { ...p3, linea: [{ a: 6, b: 6 }], manos: [[[1, 2]], [[0, 1], [0, 3]], [[4, 4]]], pozo: [], turno: 0, puntos: [0, 0, 0] }
    const cierre = actuarDomino(c, 0, { accion: 'pasar' })
    ok('cierre a tres: gana 0 (suma 3) y se apunta 4 + 8', cierre.ok && cierre.partida.resultado?.como === 'cierre' && cierre.partida.resultado.ganador === 0 && cierre.partida.puntos[0] === 12, cierre.ok ? JSON.stringify(cierre.partida.resultado) : cierre.error)
    const sig = cierre.ok ? siguienteMano(cierre.partida, azarFijo(2)) : null
    ok('la siguiente mano sale el siguiente al que salió (2 → 0)', sig?.salio === 0 && sig.turno === 0 && sig.numero === 2)
    // Dejarlo
    const d = dejarElDomino(p3, 2)
    ok('a tres, el que lo deja (con el turno) se queda fuera, sus fichas al pozo y juega 0', d.ok && d.partida.fuera?.[2] === true && d.partida.turno === 0 && d.partida.manos[2].length === 0 && d.partida.pozo.length === 14 && cuantas(d.partida) === 28)
    ok('a dos no se deja: es rendirse', d.ok && !dejarElDomino(d.partida, 0).ok)
    if (d.ok) {
      const sig2 = siguienteMano({ ...d.partida, resultado: { ganador: null, puntos: 0, como: 'cierre', sumas: [0, 0, 0], manos: [[], [], []] } }, azarFijo(3))
      ok('en la siguiente mano no se le reparte (y va al pozo)', sig2.manos[2].length === 0 && sig2.manos[0].length === 7 && sig2.pozo.length === 14)
      ok('la mesa sabe quién sigue', REGLAS_DOMINO.vivos?.(sig2).join() === '0,1')
    }
    const f = REGLAS_DOMINO.final({ ...p4, puntos: [12, 51, 30, 8], terminada: true })
    ok('final a cuatro: gana el que pasa de 50, «51 a 12, 30 y 8»', f?.ganador === 1 && f.motivo === '51 a 12, 30 y 8', JSON.stringify(f))

    // 300 partidas al azar a 3 y a 4: no se pierde ninguna ficha y todas acaban
    let bien = true
    let detalle = ''
    for (let k = 0; k < 300 && bien; k++) {
      const azar = azarFijo(900 + k)
      const n = 3 + (k % 2)
      let p = nuevaPartidaDeDomino('x', k % n, azar, n)
      let paso = 0
      for (; paso < 20000 && !p.terminada; paso++) {
        if (cuantas(p) !== 28) {
          bien = false
          detalle = `partida ${k}: ${cuantas(p)} fichas`
          break
        }
        if (p.resultado) {
          p = siguienteMano(p, azar)
          continue
        }
        // De vez en cuando alguno lo deja (si quedan más de dos)
        if (k % 7 === 0 && paso === 3) {
          const h = dejarElDomino(p, p.turno)
          if (h.ok) {
            p = h.partida
            continue
          }
        }
        const v = vistaDomino(p, p.turno)
        const ids = Object.keys(v.jugables)
        const cuerpo: Record<string, unknown> = ids.length ? { accion: 'poner', ficha: ids[Math.floor(azar() * ids.length)] } : v.puedoRobar ? { accion: 'robar' } : { accion: 'pasar' }
        const r = actuarDomino(p, p.turno, cuerpo)
        if (!r.ok) {
          bien = false
          detalle = `partida ${k}: ${r.error}`
          break
        }
        p = r.partida
      }
      if (bien && !p.terminada) {
        bien = false
        detalle = `partida ${k} sin acabar`
      }
    }
    ok('300 partidas a 3 y a 4 sin perder fichas, y todas acaban', bien, detalle)
  }

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  if (fallos > 0) process.exit(1)
}

main()

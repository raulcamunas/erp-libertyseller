import { baraja, cambiarMuestra, cartaParaCambiar, echar, ganaLaBaza, idDe, nuevaPartida, otro, puntos, recoger, vistaPara, type Jugador, type Partida } from '@/lib/juegos/brisca'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/** Un azar fijo para que las pruebas salgan siempre igual */
function azarFijo(semilla: number): () => number {
  let s = semilla >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 2 ** 32
  }
}

function main() {
  console.log('\n=== la baraja ===')
  {
    const b = baraja()
    ok('40 cartas distintas', b.length === 40 && new Set(b.map(idDe)).size === 40)
    ok('120 puntos en total', puntos(b) === 120)
  }

  console.log('\n=== el reparto ===')
  {
    const p = nuevaPartida('a', 1, azarFijo(7))
    ok('tres a cada uno', p.manos[0].length === 3 && p.manos[1].length === 3)
    ok('34 en el mazo con la muestra la última', p.mazo.length === 34 && idDe(p.mazo[33]) === idDe(p.muestra))
    ok('el triunfo es el palo de la muestra', p.triunfo === p.muestra.palo)
    ok('sale quien empieza', p.turno === 1 && p.mano === 1)
    const todas = [...p.manos[0], ...p.manos[1], ...p.mazo].map(idDe)
    ok('ninguna carta repetida ni perdida', todas.length === 40 && new Set(todas).size === 40)
  }

  console.log('\n=== quién gana la baza ===')
  {
    ok('mismo palo: el as al tres', ganaLaBaza({ palo: 'copas', n: 3 }, { palo: 'copas', n: 1 }, 'oros') === 1)
    ok('mismo palo: el tres al rey', ganaLaBaza({ palo: 'copas', n: 3 }, { palo: 'copas', n: 12 }, 'oros') === 0)
    ok('mismo palo: el siete al dos', ganaLaBaza({ palo: 'bastos', n: 2 }, { palo: 'bastos', n: 7 }, 'oros') === 1)
    ok('mismo palo: la sota al siete', ganaLaBaza({ palo: 'bastos', n: 7 }, { palo: 'bastos', n: 10 }, 'oros') === 1)
    ok('otro palo sin triunfo: gana el que sale', ganaLaBaza({ palo: 'copas', n: 2 }, { palo: 'espadas', n: 1 }, 'oros') === 0)
    ok('el triunfo más bajo mata al as de otro palo', ganaLaBaza({ palo: 'copas', n: 1 }, { palo: 'oros', n: 2 }, 'oros') === 1)
    ok('si sale triunfo, otro palo no lo mata', ganaLaBaza({ palo: 'oros', n: 2 }, { palo: 'copas', n: 1 }, 'oros') === 0)
  }

  console.log('\n=== turnos y errores ===')
  {
    const p = nuevaPartida('b', 0, azarFijo(3))
    ok('no se puede echar fuera de turno', !echar(p, 1, idDe(p.manos[1][0])).ok)
    ok('no se puede echar una carta que no tienes', !echar(p, 0, idDe(p.manos[1][0])).ok)
    const r = echar(p, 0, idDe(p.manos[0][0]))
    ok('echar pasa el turno al otro', r.ok && r.partida.turno === 1 && r.partida.mesa.length === 1 && r.partida.manos[0].length === 2)
    ok('no cambia la partida de antes', p.mesa.length === 0 && p.manos[0].length === 3)
    if (r.ok) {
      const r2 = echar(r.partida, 1, idDe(r.partida.manos[1][0]))
      ok('con dos en la mesa no se echa más hasta recoger', r2.ok && !echar(r2.partida, 0, idDe(r2.partida.manos[0][0])).ok)
      if (r2.ok) {
        const r3 = recoger(r2.partida)
        const gana = r3.ok ? r3.partida.ultimaBaza?.gana : null
        ok('al recoger roban los dos y sale el que gana', r3.ok && r3.partida.manos[0].length === 3 && r3.partida.manos[1].length === 3 && r3.partida.mazo.length === 32 && r3.partida.turno === gana)
      }
    }
  }

  console.log('\n=== cambiar la muestra ===')
  {
    const base = nuevaPartida('c', 0, azarFijo(11))
    const alta: Partida = {
      ...base,
      muestra: { palo: 'oros', n: 1 },
      triunfo: 'oros',
      mazo: [...base.mazo.slice(0, -1), { palo: 'oros', n: 1 }],
      manos: [
        [
          { palo: 'oros', n: 7 },
          { palo: 'copas', n: 4 },
          { palo: 'bastos', n: 5 },
        ],
        base.manos[1],
      ],
    }
    ok('el 7 de triunfo cambia un as de muestra', cartaParaCambiar(alta, 0)?.n === 7)
    const r = cambiarMuestra(alta, 0)
    ok(
      'tras cambiar: el as en la mano y el 7 de muestra',
      r.ok && r.partida.manos[0].some((c) => c.palo === 'oros' && c.n === 1) && r.partida.muestra.n === 7 && r.partida.mazo[r.partida.mazo.length - 1].n === 7,
    )
    ok('el otro no puede cambiar fuera de su turno', cartaParaCambiar(alta, 1) === null)
    const baja: Partida = {
      ...alta,
      muestra: { palo: 'oros', n: 5 },
      mazo: [...base.mazo.slice(0, -1), { palo: 'oros', n: 5 }],
      manos: [
        [
          { palo: 'oros', n: 2 },
          { palo: 'oros', n: 7 },
          { palo: 'copas', n: 1 },
        ],
        base.manos[1],
      ],
    }
    ok('con muestra baja cambia el 2, no el 7', cartaParaCambiar(baja, 0)?.n === 2)
    const sinMazo: Partida = { ...alta, mazo: [] }
    ok('sin mazo no se cambia', cartaParaCambiar(sinMazo, 0) === null)
  }

  console.log('\n=== lo que ve cada uno ===')
  {
    const p = nuevaPartida('d', 0, azarFijo(5))
    const v = vistaPara(p, 1)
    ok('su mano y cuántas tiene el otro', v.miMano.length === 3 && v.cartasDelOtro === 3 && idDe(v.miMano[0]) === idDe(p.manos[1][0]))
    ok('no lleva la mano del otro ni el mazo', !JSON.stringify(v).includes('"manos"') && !JSON.stringify(v).includes('"mazo"'))
    ok('los puntos no se ven hasta el final', v.resultado === null)
  }

  console.log('\n=== 2.000 partidas enteras al azar ===')
  {
    let todasBien = true
    let detalle = ''
    let cambios = 0
    for (let k = 0; k < 2000 && todasBien; k++) {
      const azar = azarFijo(1000 + k)
      let p = nuevaPartida(`p${k}`, (k % 2) as Jugador, azar)
      let pasos = 0
      while (!p.terminada && pasos++ < 200) {
        if (p.mesa.length === 2) {
          const r = recoger(p)
          if (!r.ok) {
            todasBien = false
            detalle = r.error
            break
          }
          p = r.partida
          continue
        }
        if (cartaParaCambiar(p, p.turno) && azar() < 0.5) {
          const r = cambiarMuestra(p, p.turno)
          if (r.ok) {
            p = r.partida
            cambios++
          }
        }
        const mano = p.manos[p.turno]
        const r = echar(p, p.turno, idDe(mano[Math.floor(azar() * mano.length)]))
        if (!r.ok) {
          todasBien = false
          detalle = r.error
          break
        }
        p = r.partida
      }
      const total = puntos(p.ganadas[0]) + puntos(p.ganadas[1])
      if (!p.terminada || p.bazas !== 20 || total !== 120 || p.ganadas[0].length + p.ganadas[1].length !== 40) {
        todasBien = false
        detalle = `partida ${k}: terminada ${p.terminada}, bazas ${p.bazas}, puntos ${total}`
      }
      const v = vistaPara(p, 0)
      if (!v.resultado || v.resultado[0] + v.resultado[1] !== 120) {
        todasBien = false
        detalle = `partida ${k}: resultado ${v.resultado}`
      }
    }
    ok('todas acaban en 20 bazas, 40 cartas y 120 puntos', todasBien, detalle)
    ok('y se ha cambiado la muestra alguna vez', cambios > 50, String(cambios))
    ok('otro() da la vuelta', otro(0) === 1 && otro(1) === 0)
  }

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  if (fallos > 0) process.exit(1)
}

main()

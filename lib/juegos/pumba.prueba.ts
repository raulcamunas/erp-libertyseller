import { azarFijo, type Jugador } from '@/lib/juegos/comun'
import { actuarPumba, baraja40, nuevaPartidaDePumba, REGLAS_PUMBA, vale, vistaPumba, type Carta, type Pumba } from '@/lib/juegos/pumba'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const ctx = { azar: azarFijo(7) }
const total = (p: Pumba) => p.mazo.length + p.descarte.length + p.manos[0].length + p.manos[1].length
const c = (n: number, palo: Carta['palo']): Carta => ({ n, palo })
/** Una partida preparada: arriba `encima`, manos a medida y mazo con lo que sobra */
function preparada(encima: Carta, m0: Carta[], m1: Carta[], turno: Jugador = 0): Pumba {
  const usadas = [encima, ...m0, ...m1]
  const mazo = baraja40().filter((x) => !usadas.some((u) => u.n === x.n && u.palo === x.palo))
  return { ...nuevaPartidaDePumba('x', turno, azarFijo(1)), mazo, descarte: [encima], manos: [m0, m1], turno, palo: encima.palo, acumulado: 0, robada: null, cantado: [false, false], sinCantar: null }
}
const hacer = (p: Pumba, j: Jugador, cuerpo: Record<string, unknown>) => {
  const r = actuarPumba(p, j, cuerpo, ctx)
  if (!r.ok) throw new Error(r.error)
  return r.partida
}

function main() {
  console.log('\n=== el reparto ===')
  {
    const p = nuevaPartidaDePumba('x', 1, azarFijo(3))
    ok('40 cartas, 7 cada uno, una arriba', total(p) === 40 && p.manos[0].length === 7 && p.manos[1].length === 7 && p.descarte.length === 1)
    ok('la de arriba no es especial', ![1, 2, 10, 12].includes(p.descarte[0].n))
    ok('empieza el que toca y manda el palo de arriba', p.turno === 1 && p.palo === p.descarte[0].palo)
  }

  console.log('\n=== qué vale ===')
  {
    const p = preparada(c(5, 'oros'), [c(5, 'copas'), c(7, 'oros'), c(10, 'bastos'), c(4, 'espadas')], [c(3, 'copas'), c(6, 'copas')])
    ok('mismo número vale', vale(p, c(5, 'copas')))
    ok('mismo palo vale', vale(p, c(7, 'oros')))
    ok('la sota vale siempre', vale(p, c(10, 'bastos')))
    ok('otro palo y otro número no', !vale(p, c(4, 'espadas')))
    ok('no se echa una que no vale', !actuarPumba(p, 0, { accion: 'echar', carta: c(4, 'espadas') }, ctx).ok)
    ok('ni fuera de turno', !actuarPumba(p, 1, { accion: 'echar', carta: c(3, 'copas') }, ctx).ok)
    ok('ni una que no tienes', !actuarPumba(p, 0, { accion: 'echar', carta: c(7, 'copas') }, ctx).ok)
    const q = hacer(p, 0, { accion: 'echar', carta: c(10, 'bastos'), palo: 'espadas' })
    ok('la sota cambia el palo al pedido', q.palo === 'espadas' && q.turno === 1)
    ok('y ahora vale espadas aunque arriba haya una sota de bastos', vale(q, c(4, 'espadas')) && !vale(q, c(3, 'bastos')))
  }

  console.log('\n=== el 2, el as y el rey ===')
  {
    let p = preparada(c(5, 'oros'), [c(2, 'oros'), c(1, 'oros'), c(12, 'oros'), c(6, 'copas')], [c(2, 'copas'), c(3, 'espadas'), c(4, 'bastos')])
    p = hacer(p, 0, { accion: 'echar', carta: c(2, 'oros') })
    ok('el 2: el otro tiene que robar dos', p.acumulado === 2 && p.turno === 1)
    ok('solo le vale un 2', vistaPumba(p, 1).jugables.length === 1)
    p = hacer(p, 1, { accion: 'echar', carta: c(2, 'copas') })
    ok('contesta con otro 2: se acumulan cuatro para Raúl', p.acumulado === 4 && p.turno === 0)
    const antes = p.manos[0].length
    p = hacer(p, 0, { accion: 'robar' })
    ok('Raúl roba los cuatro y pierde el turno', p.manos[0].length === antes + 4 && p.acumulado === 0 && p.turno === 1)
    let q = preparada(c(5, 'oros'), [c(1, 'oros'), c(12, 'oros'), c(6, 'copas')], [c(3, 'espadas')])
    q = hacer(q, 0, { accion: 'echar', carta: c(1, 'oros') })
    ok('el as: vuelves a tirar', q.turno === 0)
    q = hacer(q, 0, { accion: 'echar', carta: c(12, 'oros') })
    ok('el rey: a dos, también vuelves a tirar', q.turno === 0)
  }

  console.log('\n=== robar y pasar ===')
  {
    let p = preparada(c(5, 'oros'), [c(4, 'espadas'), c(3, 'bastos')], [c(6, 'copas')])
    ok('no se pasa sin robar', !actuarPumba(p, 0, { accion: 'pasar' }, ctx).ok)
    p.mazo = [c(7, 'oros'), ...p.mazo.filter((x) => !(x.n === 7 && x.palo === 'oros'))]
    p = hacer(p, 0, { accion: 'robar' })
    ok('roba una que vale: la puede echar', p.robada?.n === 7 && p.turno === 0 && vistaPumba(p, 0).jugables.length === 1)
    ok('y no otra', !actuarPumba(p, 0, { accion: 'robar' }, ctx).ok)
    p = hacer(p, 0, { accion: 'pasar' })
    ok('o pasar', p.turno === 1 && p.robada === null)
    let q = preparada(c(5, 'oros'), [c(4, 'espadas')], [c(6, 'copas')])
    q.mazo = [c(3, 'bastos'), ...q.mazo.filter((x) => !(x.n === 3 && x.palo === 'bastos'))]
    q = hacer(q, 0, { accion: 'robar' })
    ok('roba una que no vale: pasa solo', q.turno === 1 && q.robada === null && q.manos[0].length === 2)
    let r = preparada(c(5, 'oros'), [c(4, 'espadas')], [c(6, 'copas')])
    r.mazo = []
    r.descarte = [c(7, 'copas'), c(3, 'bastos'), c(5, 'oros')]
    r = hacer(r, 0, { accion: 'robar' })
    ok('sin mazo se baraja el montón menos la de arriba', r.descarte.length === 1 && r.descarte[0].n === 5 && r.manos[0].length === 2 && total(r) === 5)
  }

  console.log('\n=== ¡Pumba! ===')
  {
    let p = preparada(c(5, 'oros'), [c(6, 'oros'), c(7, 'oros')], [c(3, 'espadas'), c(4, 'bastos')])
    p = hacer(p, 0, { accion: 'echar', carta: c(6, 'oros') })
    ok('se queda con una sin cantar: Mario le puede pillar', p.sinCantar === 0 && vistaPumba(p, 1).puedoCazar)
    const pillado = hacer(p, 1, { accion: 'cazar' })
    ok('pillado: roba dos', pillado.manos[0].length === 3 && pillado.cazadas[1] === 1 && pillado.sinCantar === null)
    const salvado = hacer(p, 0, { accion: 'pumba' })
    ok('si canta a tiempo, ya no le pillan', salvado.sinCantar === null && !actuarPumba(salvado, 1, { accion: 'cazar' }, ctx).ok)
    let q = preparada(c(5, 'oros'), [c(6, 'oros'), c(7, 'oros')], [c(3, 'espadas')])
    q = hacer(q, 0, { accion: 'pumba' })
    q = hacer(q, 0, { accion: 'echar', carta: c(6, 'oros') })
    ok('cantado antes de echar la penúltima: nadie le pilla', q.sinCantar === null)
    let r = preparada(c(5, 'oros'), [c(6, 'oros'), c(7, 'oros')], [c(3, 'espadas'), c(5, 'espadas')])
    r = hacer(r, 0, { accion: 'echar', carta: c(6, 'oros') })
    r = hacer(r, 1, { accion: 'robar' })
    ok('si Mario juega sin pillarle, se le pasa la ocasión', r.sinCantar === null)
  }

  console.log('\n=== ganar ===')
  {
    let p = preparada(c(5, 'oros'), [c(6, 'oros')], [c(3, 'espadas'), c(4, 'bastos')])
    p = hacer(p, 0, { accion: 'echar', carta: c(6, 'oros') })
    const f = REGLAS_PUMBA.final(p)
    ok('sin cartas: gana', p.ganador === 0 && f?.ganador === 0 && f.motivo === 'Al otro le quedaban 2 cartas', JSON.stringify(f))
    ok('al acabar se enseñan las del otro', vistaPumba(p, 1).manoDelOtro?.length === 0 && vistaPumba(p, 0).manoDelOtro?.length === 2)
  }

  console.log('\n=== 1.000 partidas al azar ===')
  {
    let bien = true
    let detalle = ''
    let cazas = 0
    let jugadas = 0
    for (let k = 0; k < 1000 && bien; k++) {
      const azar = azarFijo(500 + k)
      let p = nuevaPartidaDePumba('x', (k % 2) as Jugador, azar)
      let pasos = 0
      while (p.ganador === null && pasos++ < 3000) {
        if (total(p) !== 40) {
          bien = false
          detalle = `partida ${k}: ${total(p)} cartas`
          break
        }
        const j = p.turno
        const v = vistaPumba(p, j)
        const x = azar()
        let cuerpo: Record<string, unknown>
        if (vistaPumba(p, (1 - j) as Jugador).puedoCazar && x < 0.5) {
          const r = actuarPumba(p, (1 - j) as Jugador, { accion: 'cazar' }, { azar })
          if (r.ok) {
            cazas++
            p = r.partida
            continue
          }
        }
        if (v.puedoCantar && x < 0.6) cuerpo = { accion: 'pumba' }
        else if (v.jugables.length) {
          const carta = v.miMano[v.jugables[Math.floor(azar() * v.jugables.length)]]
          cuerpo = { accion: 'echar', carta, palo: ['oros', 'copas', 'espadas', 'bastos'][Math.floor(azar() * 4)] }
        } else cuerpo = { accion: v.puedoPasar ? 'pasar' : 'robar' }
        const r = actuarPumba(p, j, cuerpo, { azar })
        if (!r.ok) {
          bien = false
          detalle = `partida ${k}: ${JSON.stringify(cuerpo)} → ${r.error}`
          break
        }
        p = r.partida
        jugadas++
      }
      if (bien && (p.ganador === null || !REGLAS_PUMBA.final(p) || total(p) !== 40)) {
        bien = false
        detalle = `partida ${k}: sin acabar tras ${pasos} pasos`
      }
    }
    ok('todas acaban con un ganador y las 40 cartas', bien, detalle)
    ok('se ha pillado a alguien sin cantar', cazas > 10, `${cazas} cazas, ${jugadas} jugadas`)
  }

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  if (fallos > 0) process.exit(1)
}

main()

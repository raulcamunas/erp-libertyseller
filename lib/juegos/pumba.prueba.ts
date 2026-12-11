import { azarFijo, type Jugador } from '@/lib/juegos/comun'
import { actuarPumba, baraja, nuevaPartidaDePumba, pumbaAlDia, REGLAS_PUMBA, vale, vistaPumba, type Carta, type Color, type Pumba, type Valor } from '@/lib/juegos/pumba'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
const ctx = { azar: azarFijo(7) }
const BARAJA = baraja()
const TOTAL = BARAJA.length
const total = (p: Pumba) => p.mazo.length + p.descarte.length + p.manos[0].length + p.manos[1].length
/** La primera carta de la baraja con ese valor y color que no se haya usado ya */
const usadas = new Set<string>()
const c = (valor: Valor, color: Color | null): Carta => {
  const x = BARAJA.find((y) => y.valor === valor && y.color === color && !usadas.has(y.id))
  if (!x) throw new Error(`no queda ${valor} ${color}`)
  usadas.add(x.id)
  return x
}
/** Una partida preparada: arriba `encima`, manos a medida y mazo con lo que sobra */
function preparada(encima: Carta, m0: Carta[], m1: Carta[], turno: Jugador = 0): Pumba {
  const ids = new Set([encima, ...m0, ...m1].map((x) => x.id))
  const mazo = BARAJA.filter((x) => !ids.has(x.id))
  usadas.clear()
  return {
    ...nuevaPartidaDePumba('x', turno, azarFijo(1)),
    mazo,
    descarte: [encima],
    manos: [m0, m1],
    turno,
    color: (encima.color ?? 'rojo') as Color,
    acumulado: 0,
    robada: null,
    cantado: [false, false],
    sinCantar: null,
  }
}
const hacer = (p: Pumba, j: Jugador, cuerpo: Record<string, unknown>) => {
  const r = actuarPumba(p, j, cuerpo, ctx)
  if (!r.ok) throw new Error(r.error)
  return r.partida
}

function main() {
  console.log('\n=== la baraja y el reparto ===')
  {
    ok('108 cartas, todas con su id', TOTAL === 108 && new Set(BARAJA.map((x) => x.id)).size === 108)
    ok('25 de cada color y 8 comodines', ['rojo', 'azul', 'verde', 'amarillo'].every((k) => BARAJA.filter((x) => x.color === k).length === 25) && BARAJA.filter((x) => !x.color).length === 8)
    const p = nuevaPartidaDePumba('x', 1, azarFijo(3))
    ok('7 cada uno y una arriba', total(p) === 108 && p.manos[0].length === 7 && p.manos[1].length === 7 && p.descarte.length === 1)
    ok('la de arriba es de número', typeof p.descarte[0].valor === 'number')
    ok('empieza el que toca y manda el color de arriba', p.turno === 1 && p.color === p.descarte[0].color)
  }

  console.log('\n=== qué vale ===')
  {
    const r5 = c(5, 'rojo')
    const a5 = c(5, 'azul')
    const r7 = c(7, 'rojo')
    const col = c('color', null)
    const v4 = c(4, 'verde')
    const a3 = c(3, 'azul')
    const a6 = c(6, 'azul')
    const p = preparada(r5, [a5, r7, col, v4], [a3, a6])
    ok('mismo número vale', vale(p, a5))
    ok('mismo color vale', vale(p, r7))
    ok('el cambio de color vale siempre', vale(p, col))
    ok('otro color y otro número no', !vale(p, v4))
    ok('no se echa una que no vale', !actuarPumba(p, 0, { accion: 'echar', carta: v4.id }, ctx).ok)
    ok('ni fuera de turno', !actuarPumba(p, 1, { accion: 'echar', carta: a3.id }, ctx).ok)
    ok('ni una que no tienes', !actuarPumba(p, 0, { accion: 'echar', carta: a6.id }, ctx).ok)
    ok('el comodín sin elegir color no se echa', !actuarPumba(p, 0, { accion: 'echar', carta: col.id }, ctx).ok)
    const q = hacer(p, 0, { accion: 'echar', carta: col.id, color: 'verde' })
    ok('el comodín cambia el color al pedido', q.color === 'verde' && q.turno === 1)
    ok('y ahora vale el verde', vale(q, v4) && !vale(q, a3))
    ok('también se puede mandar la carta entera', hacer(p, 0, { accion: 'echar', carta: r7 }).descarte.length === 2)
  }

  console.log('\n=== chúpate, salta y vuelta ===')
  {
    const r5 = c(5, 'rojo')
    const r2 = c('mas2', 'rojo')
    const rs = c('salta', 'rojo')
    const rv = c('vuelta', 'rojo')
    const am6 = c(6, 'amarillo')
    const a2 = c('mas2', 'azul')
    const m4 = c('mas4', null)
    const v3 = c(3, 'verde')
    const m4b = c('mas4', null)
    let p = preparada(r5, [r2, rs, rv, am6, m4b], [a2, m4, v3])
    p = hacer(p, 0, { accion: 'echar', carta: r2.id })
    ok('Chúpate 2: el otro tiene que robar dos', p.acumulado === 2 && p.turno === 1)
    ok('solo le valen el Chúpate 2 y el 4', vistaPumba(p, 1).jugables.length === 2)
    p = hacer(p, 1, { accion: 'echar', carta: a2.id })
    ok('contesta con otro: se acumulan cuatro para Raúl', p.acumulado === 4 && p.turno === 0 && p.color === 'azul')
    ok('a Raúl solo le vale su Chúpate 4', vistaPumba(p, 0).jugables.length === 1)
    p = hacer(p, 0, { accion: 'echar', carta: m4b.id, color: 'verde' })
    ok('Chúpate 4 encima: ocho para Mario y manda el verde', p.acumulado === 8 && p.turno === 1 && p.color === 'verde')
    ok('a un Chúpate 4 solo se contesta con otro 4', vale(p, m4) && !vale(p, c('mas2', 'verde')))
    usadas.clear()
    const antes = p.manos[1].length
    p = hacer(p, 1, { accion: 'robar' })
    ok('Mario se chupa las ocho y pierde el turno', p.manos[1].length === antes + 8 && p.acumulado === 0 && p.turno === 0)
    let q = preparada(c(5, 'rojo'), [c('salta', 'rojo'), c('vuelta', 'rojo'), c(6, 'azul')], [c(3, 'verde')])
    q = hacer(q, 0, { accion: 'echar', carta: q.manos[0][0].id })
    ok('Salta: vuelves a tirar', q.turno === 0 && q.acumulado === 0)
    q = hacer(q, 0, { accion: 'echar', carta: q.manos[0][0].id })
    ok('Vuelta: a dos, también vuelves a tirar', q.turno === 0)
    ok('sobre una Vuelta vale otra Vuelta de otro color', vale({ ...q, color: 'rojo' }, { id: 'z', color: 'azul', valor: 'vuelta' }))
  }

  console.log('\n=== robar y pasar ===')
  {
    let p = preparada(c(5, 'rojo'), [c(4, 'azul'), c(3, 'verde')], [c(6, 'amarillo')])
    ok('no se pasa sin robar', !actuarPumba(p, 0, { accion: 'pasar' }, ctx).ok)
    const r7 = p.mazo.find((x) => x.valor === 7 && x.color === 'rojo') as Carta
    p.mazo = [r7, ...p.mazo.filter((x) => x.id !== r7.id)]
    p = hacer(p, 0, { accion: 'robar' })
    ok('roba una que vale: la puede echar', p.robada?.id === r7.id && p.turno === 0 && vistaPumba(p, 0).jugables.length === 1)
    ok('y no otra', !actuarPumba(p, 0, { accion: 'robar' }, ctx).ok && !actuarPumba(p, 0, { accion: 'echar', carta: p.manos[0][0].id }, ctx).ok)
    p = hacer(p, 0, { accion: 'pasar' })
    ok('o pasar', p.turno === 1 && p.robada === null)
    let q = preparada(c(5, 'rojo'), [c(4, 'azul')], [c(6, 'amarillo')])
    const v3 = q.mazo.find((x) => x.valor === 3 && x.color === 'verde') as Carta
    q.mazo = [v3, ...q.mazo.filter((x) => x.id !== v3.id)]
    q = hacer(q, 0, { accion: 'robar' })
    ok('roba una que no vale: pasa solo', q.turno === 1 && q.robada === null && q.manos[0].length === 2)
    let r = preparada(c(5, 'rojo'), [c(4, 'azul')], [c(6, 'amarillo')])
    r.mazo = []
    r.descarte = [c(7, 'amarillo'), c(3, 'verde'), r.descarte[0]]
    r = hacer(r, 0, { accion: 'robar' })
    ok('sin mazo se baraja el montón menos la de arriba', r.descarte.length === 1 && r.descarte[0].valor === 5 && r.manos[0].length === 2 && total(r) === 5)
  }

  console.log('\n=== ¡Pumba! ===')
  {
    const r6 = c(6, 'rojo')
    let p = preparada(c(5, 'rojo'), [r6, c(7, 'rojo')], [c(3, 'azul'), c(4, 'verde')])
    p = hacer(p, 0, { accion: 'echar', carta: r6.id })
    ok('se queda con una sin cantar: Mario le puede pillar', p.sinCantar === 0 && vistaPumba(p, 1).puedoCazar)
    const pillado = hacer(p, 1, { accion: 'cazar' })
    ok('pillado: roba dos', pillado.manos[0].length === 3 && pillado.cazadas[1] === 1 && pillado.sinCantar === null)
    const salvado = hacer(p, 0, { accion: 'pumba' })
    ok('si canta a tiempo, ya no le pillan', salvado.sinCantar === null && !actuarPumba(salvado, 1, { accion: 'cazar' }, ctx).ok)
    let q = preparada(c(5, 'rojo'), [c(6, 'rojo'), c(7, 'rojo')], [c(3, 'azul')])
    q = hacer(q, 0, { accion: 'pumba' })
    q = hacer(q, 0, { accion: 'echar', carta: q.manos[0][0].id })
    ok('cantado antes de echar la penúltima: nadie le pilla', q.sinCantar === null)
    let r = preparada(c(5, 'rojo'), [c(6, 'rojo'), c(7, 'rojo')], [c(3, 'azul'), c(5, 'azul')])
    r = hacer(r, 0, { accion: 'echar', carta: r.manos[0][0].id })
    r = hacer(r, 1, { accion: 'robar' })
    ok('si Mario juega sin pillarle, se le pasa la ocasión', r.sinCantar === null)
  }

  console.log('\n=== ganar ===')
  {
    const r6 = c(6, 'rojo')
    let p = preparada(c(5, 'rojo'), [r6], [c(3, 'azul'), c(4, 'verde')])
    p = hacer(p, 0, { accion: 'echar', carta: r6.id })
    const f = REGLAS_PUMBA.final(p)
    ok('sin cartas: gana', p.ganador === 0 && f?.ganador === 0 && f.motivo === 'Al otro le quedaban 2 cartas', JSON.stringify(f))
    ok('al acabar se enseñan las del otro', vistaPumba(p, 1).manoDelOtro?.length === 0 && vistaPumba(p, 0).manoDelOtro?.length === 2)
    const m2 = c('mas2', 'rojo')
    let q = preparada(c(5, 'rojo'), [m2], [c(3, 'azul')])
    q = hacer(q, 0, { accion: 'echar', carta: m2.id })
    ok('se puede ganar con un Chúpate 2', q.ganador === 0)
  }

  console.log('\n=== una partida de antes (baraja española) ===')
  {
    const vieja = {
      id: 'v',
      empezo: 0,
      mazo: [{ palo: 'oros', n: 3 }],
      descarte: [
        { palo: 'copas', n: 5 },
        { palo: 'espadas', n: 10 },
      ],
      manos: [
        [
          { palo: 'bastos', n: 7 },
          { palo: 'oros', n: 2 },
        ],
        [{ palo: 'copas', n: 12 }],
      ],
      turno: 0,
      palo: 'bastos',
      acumulado: 0,
      robada: { palo: 'oros', n: 2 },
      cantado: [false, false],
      sinCantar: null,
      cazadas: [1, 0],
      ultima: { j: 1, que: 'echa', carta: { palo: 'espadas', n: 10 }, palo: 'bastos' },
      jugadas: 12,
      ganador: null,
    }
    const p = pumbaAlDia(vieja) as Pumba
    ok('se pasa a colores', p && p.color === 'verde' && p.descarte[1].valor === 'color' && p.descarte[1].color === null && p.manos[1][0].valor === 'vuelta')
    ok('la robada sigue siendo la misma carta de la mano', p.robada?.id === p.manos[0][1].id && p.robada?.valor === 'mas2' && p.robada.color === 'amarillo')
    ok('y se sigue jugando', vistaPumba(p, 0).jugables.length === 0 && hacer(p, 0, { accion: 'pasar' }).turno === 1)
    ok('ids únicos', new Set([...p.mazo, ...p.descarte, ...p.manos[0], ...p.manos[1]].map((x) => x.id)).size === 6)
    ok('una de ahora pasa tal cual', pumbaAlDia(p) === p)
    ok('lo que no se entiende, fuera', pumbaAlDia({ hola: 1 }) === null && pumbaAlDia(null) === null)
  }

  console.log('\n=== 1.000 partidas al azar ===')
  {
    let bien = true
    let detalle = ''
    let cazas = 0
    let jugadas = 0
    let chupadas = 0
    for (let k = 0; k < 1000 && bien; k++) {
      const azar = azarFijo(500 + k)
      let p = nuevaPartidaDePumba('x', (k % 2) as Jugador, azar)
      let pasos = 0
      while (p.ganador === null && pasos++ < 5000) {
        if (total(p) !== TOTAL || new Set([...p.mazo, ...p.descarte, ...p.manos[0], ...p.manos[1]].map((x) => x.id)).size !== TOTAL) {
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
          cuerpo = { accion: 'echar', carta: carta.id, color: ['rojo', 'azul', 'verde', 'amarillo'][Math.floor(azar() * 4)] }
        } else {
          if (p.acumulado) chupadas++
          cuerpo = { accion: v.puedoPasar ? 'pasar' : 'robar' }
        }
        const r = actuarPumba(p, j, cuerpo, { azar })
        if (!r.ok) {
          bien = false
          detalle = `partida ${k}: ${JSON.stringify(cuerpo)} → ${r.error}`
          break
        }
        p = r.partida
        jugadas++
      }
      if (bien && (p.ganador === null || !REGLAS_PUMBA.final(p) || total(p) !== TOTAL)) {
        bien = false
        detalle = `partida ${k}: sin acabar tras ${pasos} pasos`
      }
    }
    ok('todas acaban con un ganador y las 108 cartas', bien, detalle)
    ok('se ha pillado a alguien sin cantar', cazas > 10, `${cazas} cazas, ${jugadas} jugadas`)
    ok('y alguien se ha chupado lo acumulado', chupadas > 100, `${chupadas}`)
  }

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  if (fallos > 0) process.exit(1)
}

main()

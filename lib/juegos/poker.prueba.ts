import { azarFijo, type Asiento, type Contexto, type Jugador } from '@/lib/juegos/comun'
import { baraja52, idCartaF, mejorJugada, nuevaSesion, opcionesDe, pokerAlDia, REGLAS_POKER, repartirBotes, siguienteMano, turnoDelPoker, vistaPoker, type CartaF, type PaloF, type Poker } from '@/lib/juegos/poker'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}

/** «Ah Kd 10c…» → cartas */
function cartas(s: string): CartaF[] {
  const P: Record<string, PaloF> = { p: 'picas', c: 'corazones', d: 'diamantes', t: 'treboles' }
  const R: Record<string, number> = { J: 11, Q: 12, K: 13, A: 14 }
  return s.split(' ').map((x) => ({ r: R[x.slice(0, -1)] ?? Number(x.slice(0, -1)), palo: P[x.slice(-1)] }))
}
const total = (p: Poker) => p.fichas.reduce((t, x) => t + x, 0) + p.apuestas.reduce((t, x) => t + x, 0) + p.bote
const suma = (xs: readonly number[]) => xs.reduce((t, x) => t + x, 0)
const R = REGLAS_POKER
const ctx = (azar = azarFijo(1), banca: number[] = [10_000, 10_000, 10_000, 10_000, 10_000, 10_000]): Contexto => ({ azar, banca })
const actuarPoker = (p: Poker, j: Jugador, c: Record<string, unknown>, azar = azarFijo(1)) => R.actuar(p, j, c, ctx(azar))
/** Una sesión 10/20 con los dos sentados con 1.000 (empieza `empieza`): ya está repartida la primera mano */
function sentados(empieza: Jugador, azar: () => number, cantidades: [number, number] = [1000, 1000]): Poker {
  let p = nuevaSesion('x', empieza, [10, 20])
  for (const j of [0, 1] as Jugador[]) {
    const r = R.actuar(p, j, { accion: 'sentarse', cantidad: cantidades[j] }, ctx(azar))
    if (!r.ok) throw new Error(r.error)
    p = r.partida
  }
  return p
}

function main() {
  console.log('\n=== la baraja ===')
  {
    const b = baraja52()
    ok('52 cartas distintas', b.length === 52 && new Set(b.map(idCartaF)).size === 52)
  }

  console.log('\n=== las jugadas ===')
  {
    const casos: [string, string][] = [
      ['Ap Kp Qp Jp 10p 2c 3d', 'Escalera real'],
      ['9c 8c 7c 6c 5c Ad Ap', 'Escalera de color al nueve'],
      ['7p 7c 7d 7t Kc 2d 3d', 'Póker de sietes'],
      ['Kp Kc Kd 4t 4c 2d 2p', 'Full de reyes y cuatros'],
      ['Ac 9c 7c 4c 2c Kd Kp', 'Color al as'],
      ['Ap 2c 3d 4t 5p Kd Kc', 'Escalera al cinco'],
      ['10p Jc Qd Kt Ap 2c 2d', 'Escalera al as'],
      ['8p 8c 8d Kt 2p 4c 9d', 'Trío de ochos'],
      ['Ap Ac 8d 8t 3p 3c Kd', 'Doble pareja de ases y ochos'],
      ['Jp Jc 2d 5t 7p 9c Kd', 'Pareja de jotas'],
      ['Ap Jc 2d 5t 7p 9c Kd', 'Carta alta: as'],
    ]
    for (const [mano, nombre] of casos) {
      const m = mejorJugada(cartas(mano))
      ok(`${mano} → ${nombre}`, m.nombre === nombre, m.nombre)
    }
    const v = (s: string) => mejorJugada(cartas(s)).valor
    const gana = (a: string, b: string) => {
      const x = v(a)
      const y = v(b)
      for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
      return false
    }
    ok('la pareja de ases con rey gana a la de ases con dama', gana('Ap Ac Kd 7t 5p', 'Ad At Qd 7c 5c'))
    ok('el full de treses y ases pierde con el de cuatros y doses', !gana('3p 3c 3d Ap Ac', '4p 4c 4d 2p 2c'))
    ok('la escalera al cinco pierde con la del seis', !gana('Ap 2c 3d 4t 5p', '2p 3c 4d 5t 6p'))
    ok('el color gana a la escalera', gana('2c 5c 7c 9c Jc', '8p 9c 10d Jt Qp'))
    ok('con 6 cartas también vale', mejorJugada(cartas('Ap Ac Ad 2c 2d 9t')).nombre === 'Full de ases y doses')
  }

  console.log('\n=== sentarse con dinero de la banca ===')
  {
    let p = R.nueva(0, azarFijo(2), { estaca: 1 })
    ok('mesa 10/20 esperando, sin turno de nadie', p.fase === 'espera' && p.ciegas[1] === 20 && R.turno(p) === null && R.final(p) === null)
    ok('no se sienta nadie con menos de 20 ciegas', !R.actuar(p, 0, { accion: 'sentarse', cantidad: 300 }, ctx()).ok)
    ok('ni con más de 300 ciegas', !R.actuar(p, 0, { accion: 'sentarse', cantidad: 6020 }, ctx()).ok)
    ok('con 300 ciegas, sí', R.actuar(p, 0, { accion: 'sentarse', cantidad: 6000 }, ctx()).ok)
    ok('ni con más de lo que tiene en la banca', !R.actuar(p, 0, { accion: 'sentarse', cantidad: 2000 }, ctx(azarFijo(1), [1500, 10_000])).ok)
    let r = R.actuar(p, 0, { accion: 'sentarse', cantidad: 1500 }, ctx())
    ok('Raúl se sienta con 1.500', r.ok)
    if (r.ok) {
      ok('salen 1.500 de su banca', JSON.stringify(R.banca?.(p, r.partida)) === '[-1500,0]', JSON.stringify(R.banca?.(p, r.partida)))
      p = r.partida
    }
    ok('ahora le toca a Mario sentarse', turnoDelPoker(p) === 1 && p.fase === 'espera')
    r = R.actuar(p, 0, { accion: 'levantarse' }, ctx())
    ok('Raúl puede levantarse antes de la primera mano y recupera lo suyo', r.ok && !r.partida.terminada && JSON.stringify(R.banca?.(p, r.partida)) === '[1500,0]')
    r = R.actuar(p, 1, { accion: 'sentarse', cantidad: 1000 }, ctx(azarFijo(9)))
    if (r.ok) p = r.partida
    ok('Mario se sienta y se reparte la primera mano: botón Raúl', r.ok && p.mano === 1 && p.fase === 'preflop' && p.boton === 0 && p.apuestas[0] === 10 && p.apuestas[1] === 20)
  }

  console.log('\n=== una mano a mano ===')
  {
    let p = sentados(0, azarFijo(3))
    ok('ciegas puestas: 10 el botón y 20 el otro', p.apuestas[0] === 10 && p.apuestas[1] === 20 && p.fichas[0] === 990 && p.fichas[1] === 980)
    ok('habla primero el botón', p.turno === 0)
    ok('dos cartas cada uno y 48 en el mazo', p.privadas[0].length === 2 && p.privadas[1].length === 2 && p.mazo.length === 48)
    const op = opcionesDe(p, 0)
    ok('el botón tiene que igualar 10 y puede subir a 40 como mínimo', op?.igualar === 10 && op.subirMin === 40 && op.subirMax === 1000, JSON.stringify(op))
    ok('no puede pasar sin igualar', !actuarPoker(p, 0, { accion: 'pasar' }).ok)
    ok('Mario no puede hablar fuera de turno', !actuarPoker(p, 1, { accion: 'igualar' }).ok)
    ok('una subida por debajo del mínimo no vale', !actuarPoker(p, 0, { accion: 'subir', hasta: 30 }).ok)
    ok('no se recompra con fichas delante', !actuarPoker(p, 0, { accion: 'recomprar', cantidad: 1000 }).ok)
    let r = actuarPoker(p, 0, { accion: 'igualar' })
    ok('el botón iguala', r.ok)
    if (r.ok) p = r.partida
    ok('la ciega grande aún puede hablar (opción)', p.turno === 1 && p.fase === 'preflop' && opcionesDe(p, 1)?.pasar === true)
    r = actuarPoker(p, 1, { accion: 'pasar' })
    if (r.ok) p = r.partida
    ok('sale el flop, bote 40 y habla el que no es botón', p.fase === 'flop' && p.comunes.length === 3 && p.bote === 40 && p.turno === 1, `${p.fase} ${p.bote} ${p.turno}`)
    r = actuarPoker(p, 1, { accion: 'subir', hasta: 100 })
    if (r.ok) p = r.partida
    ok('Mario apuesta 100', r.ok && p.apuestas[1] === 100 && p.turno === 0)
    r = actuarPoker(p, 0, { accion: 'subir', hasta: 250 })
    if (r.ok) p = r.partida
    ok('Raúl sube a 250 y la subida mínima pasa a 150', r.ok && opcionesDe(p, 1)?.subirMin === 400, JSON.stringify(opcionesDe(p, 1)))
    r = actuarPoker(p, 1, { accion: 'retirarse' })
    if (r.ok) p = r.partida
    ok('Mario se retira: Raúl se lleva 390 sin enseñar', p.fase === 'fin' && p.resultado?.ganador === 0 && p.resultado.bote === 390 && p.resultado.retirada, JSON.stringify(p.resultado))
    ok('las fichas siguen siendo 2.000', total(p) === 2000)
    ok('la vista de Mario no enseña las cartas de Raúl', vistaPoker(p, 1).susCartas === null)
    ok('la mesa reparte sola la siguiente', R.pasoSolo?.(p) !== null)
    p = siguienteMano(p, azarFijo(4))
    ok('siguiente mano: el botón pasa a Mario', p.mano === 2 && p.boton === 1 && p.turno === 1 && p.apuestas[1] === 10)
    ok('Raúl va ganando 120 (las ciegas puestas siguen siendo suyas)', vistaPoker(p, 0).neto[0] === 120 && vistaPoker(p, 1).neto[1] === -120, JSON.stringify(vistaPoker(p, 0).neto))
  }

  console.log('\n=== con todo, sin fichas y recompra ===')
  {
    let p = sentados(0, azarFijo(11))
    let r = actuarPoker(p, 0, { accion: 'todo' })
    if (r.ok) p = r.partida
    ok('el botón va con todo (1.000)', r.ok && p.apuestas[0] === 1000 && p.fichas[0] === 0)
    r = actuarPoker(p, 1, { accion: 'igualar' })
    if (r.ok) p = r.partida
    ok('Mario iguala: se sacan las cinco comunes y se enseña', p.fase === 'fin' && p.comunes.length === 5 && p.resultado?.retirada === false && p.resultado.jugadas !== null)
    ok('las fichas siguen siendo 2.000', total(p) === 2000)
    ok('la vista enseña las cartas del otro', vistaPoker(p, 1).susCartas?.length === 2)
    // Buscar una semilla en la que alguien se quede sin nada
    let s = 11
    while (p.fichas[0] > 0 && p.fichas[1] > 0 && s < 200) {
      p = sentados(0, azarFijo(++s))
      const a = actuarPoker(p, 0, { accion: 'todo' })
      if (a.ok) {
        const b = actuarPoker(a.partida, 1, { accion: 'igualar' })
        if (b.ok) p = b.partida
      }
    }
    const pobre: Jugador = p.fichas[0] === 0 ? 0 : 1
    ok('alguien se queda sin fichas: la mesa no reparte y le toca decidir a él', R.pasoSolo?.(p) === null && turnoDelPoker(p) === pobre && !p.terminada, `${p.fichas}`)
    r = actuarPoker(p, pobre, { accion: 'recomprar', cantidad: 800 }, azarFijo(5))
    ok('recompra 800 y se reparte la siguiente mano', r.ok && r.partida.mano === 2 && r.partida.compras[pobre] === 1800)
    if (r.ok) ok('salen otros 800 de su banca', R.banca?.(p, r.partida)?.[pobre] === -800)
  }

  console.log('\n=== levantarse acaba la sesión ===')
  {
    let p = sentados(1, azarFijo(21), [2000, 1000])
    let r = actuarPoker(p, 1, { accion: 'subir', hasta: 200 })
    if (r.ok) p = r.partida
    const antes = p
    r = actuarPoker(p, 1, { accion: 'levantarse' })
    ok('Mario se levanta en mitad de la mano', r.ok)
    if (r.ok) p = r.partida
    ok('deja la mano: Raúl se lleva el bote (200 + 20)', p.resultado?.ganador === 0 && p.resultado.bote === 220, JSON.stringify(p.resultado))
    ok('la sesión acaba y nadie tiene fichas delante', p.terminada && p.fichas[0] === 0 && p.fichas[1] === 0 && !p.sentado[0] && !p.sentado[1])
    ok('vuelven a la banca 2.200 y 800', JSON.stringify(R.banca?.(antes, p)) === '[2200,800]', JSON.stringify(R.banca?.(antes, p)))
    const f = R.final(p)
    ok('gana Raúl la sesión: +200 en 1 mano', f?.ganador === 0 && f.motivo === '+200 fichas en 1 mano', JSON.stringify(f))
    ok('rendirse en el póker es levantarse', R.rendirse?.(sentados(0, azarFijo(3)), 0).ok === true)
  }

  console.log('\n=== 400 sesiones al azar ===')
  {
    let bien = true
    let detalle = ''
    let manos = 0
    let ensenadas = 0
    let repartidas = 0
    let recompras = 0
    for (let k = 0; k < 400 && bien; k++) {
      const azar = azarFijo(1000 + k)
      let p = sentados((k % 2) as Jugador, azar)
      const tope = 5 + Math.floor(azar() * 60)
      for (let paso = 0; paso < 20000 && !p.terminada; paso++) {
        const dentro = p.compras[0] + p.compras[1] - p.cobrado[0] - p.cobrado[1]
        if (total(p) !== dentro) {
          bien = false
          detalle = `sesión ${k}, mano ${p.mano}: ${total(p)} fichas en la mesa y ${dentro} puestas`
          break
        }
        if (p.fase === 'fin') {
          manos++
          if (p.resultado && !p.resultado.retirada) ensenadas++
          if (p.resultado?.ganador === null) repartidas++
          if (p.mano >= tope) {
            const r = R.actuar(p, (azar() < 0.5 ? 0 : 1) as Jugador, { accion: 'levantarse' }, ctx(azar))
            if (!r.ok) {
              bien = false
              detalle = `sesión ${k}: no se puede levantar: ${r.error}`
              break
            }
            p = r.partida
            continue
          }
          const pobre = ([0, 1] as Jugador[]).find((j) => p.fichas[j] === 0)
          if (pobre !== undefined) {
            recompras++
            const r = R.actuar(p, pobre, { accion: 'recomprar', cantidad: 1000 }, ctx(azar))
            if (!r.ok) {
              bien = false
              detalle = `sesión ${k}: recompra: ${r.error}`
              break
            }
            p = r.partida
            continue
          }
          p = siguienteMano(p, azar)
          continue
        }
        const op = opcionesDe(p, p.turno)
        if (!op) {
          bien = false
          detalle = `sesión ${k}: le toca a ${p.turno} y no tiene opciones`
          break
        }
        const x = azar()
        const cuerpo =
          x < 0.08 && !op.pasar
            ? { accion: 'retirarse' }
            : x < 0.5
              ? { accion: op.pasar ? 'pasar' : 'igualar' }
              : x < 0.85 && op.puedeSubir
                ? { accion: 'subir', hasta: op.subirMin + Math.floor(azar() * (op.subirMax - op.subirMin + 1)) }
                : op.puedeSubir && x > 0.97
                  ? { accion: 'todo' }
                  : { accion: op.pasar ? 'pasar' : 'igualar' }
        const r = R.actuar(p, p.turno, cuerpo, ctx(azar))
        if (!r.ok) {
          bien = false
          detalle = `sesión ${k}: ${JSON.stringify(cuerpo)} → ${r.error} (${JSON.stringify(op)})`
          break
        }
        p = r.partida
      }
      if (bien && (!p.terminada || p.cobrado[0] + p.cobrado[1] !== p.compras[0] + p.compras[1] || !R.final(p))) {
        bien = false
        detalle = `sesión ${k}: terminada ${p.terminada}, cobrado ${p.cobrado}, compras ${p.compras}`
      }
    }
    ok('todas acaban y no se pierde ni se inventa una ficha', bien, detalle)
    ok(
      'se ha llegado a enseñar, repartir botes y recomprar',
      ensenadas > 100 && repartidas > 0 && recompras > 0,
      `${manos} manos, ${ensenadas} enseñadas, ${repartidas} repartidas, ${recompras} recompras`,
    )
  }


  console.log('\n=== a más de dos ===')
  {
    // Los botes, sueltos
    const v = (orden: number[]) => (j: Asiento) => [orden[j]]
    ok('bote secundario: el corto gana lo suyo y el resto se lo lleva el segundo', JSON.stringify(repartirBotes([100, 300, 300], [0, 1, 2], v([3, 2, 1]), 0)) === '[300,400,0]', JSON.stringify(repartirBotes([100, 300, 300], [0, 1, 2], v([3, 2, 1]), 0)))
    ok('empate en el secundario: se reparte entre los dos', JSON.stringify(repartirBotes([100, 300, 300], [0, 1, 2], v([3, 1, 1]), 0)) === '[300,200,200]')
    ok('lo del que se retiró se queda en el bote', JSON.stringify(repartirBotes([50, 200, 200], [1, 2], v([9, 2, 1]), 0)) === '[0,450,0]')
    ok('la ficha impar va al primero después del botón', JSON.stringify(repartirBotes([5, 5, 5], [0, 1], v([1, 1, 0]), 0)) === '[7,8,0]')
    ok('lo apostado por encima de todos los que siguen vuelve al último que gana', suma(repartirBotes([500, 100, 100], [1, 2], v([0, 2, 1]), 0)) === 700)

    // Tres sentados
    let p = nuevaSesion('x', 0, [10, 20], 3)
    const az = azarFijo(5)
    const hacer = (j: Asiento, c: Record<string, unknown>) => {
      const r = R.actuar(p, j, c, ctx(az))
      if (!r.ok) throw new Error(`${j} ${JSON.stringify(c)}: ${r.error}`)
      p = r.partida
    }
    ok('mesa de tres', p.sentado.length === 3 && p.fichas.length === 3)
    hacer(0, { accion: 'sentarse', cantidad: 1000 })
    hacer(1, { accion: 'sentarse', cantidad: 1000 })
    ok('con dos de tres sentados no se reparte: le toca sentarse al tercero', p.mano === 0 && turnoDelPoker(p) === 2)
    hacer(2, { accion: 'sentarse', cantidad: 1000 })
    ok('se reparte: botón el primero, pequeña el segundo y grande el tercero', p.mano === 1 && p.boton === 0 && JSON.stringify(p.apuestas) === '[0,10,20]', JSON.stringify(p.apuestas))
    ok('habla primero el de después de la grande (el botón)', p.turno === 0)
    ok('dos cartas cada uno', p.privadas.every((c) => c.length === 2) && p.mazo.length === 46)
    hacer(0, { accion: 'igualar' })
    hacer(1, { accion: 'igualar' })
    ok('la grande aún puede hablar', p.turno === 2 && p.fase === 'preflop' && opcionesDe(p, 2)?.pasar === true)
    hacer(2, { accion: 'pasar' })
    ok('flop con 60 en el bote y habla el primero tras el botón', p.fase === 'flop' && p.bote === 60 && p.turno === 1, `${p.fase} ${p.bote} ${p.turno}`)
    hacer(1, { accion: 'subir', hasta: 100 })
    ok('tras una apuesta le toca al siguiente', p.turno === 2 && opcionesDe(p, 2)?.igualar === 100)
    hacer(2, { accion: 'retirarse' })
    ok('uno se retira y la mano sigue con los otros dos', p.fase === 'flop' && p.turno === 0 && p.enMano?.[2] === false)
    hacer(0, { accion: 'igualar' })
    ok('sale el turn y se salta al que se retiró', p.fase === 'turn' && p.turno === 1 && p.bote === 260, `${p.fase} ${p.turno} ${p.bote}`)
    const v2 = vistaPoker(p, 2)
    ok('el que se retiró ve a los otros dos en la mano y sin sus cartas', v2.enMano.join() === 'true,true,false' && v2.cartas[0] === null && v2.cartas[1] === null && v2.cartas[2]?.length === 2)
    ok('los demás de cada uno, empezando por el siguiente', vistaPoker(p, 1).otros.join() === '2,0')
    hacer(1, { accion: 'pasar' })
    hacer(0, { accion: 'pasar' })
    hacer(1, { accion: 'pasar' })
    hacer(0, { accion: 'pasar' })
    ok('se enseña entre los dos que quedan y no se pierde ni una ficha', p.fase === 'fin' && p.resultado?.jugadas?.[2] === null && p.resultado.jugadas[0] !== null && total(p) === 3000)
    ok('el que se retiró ve las cartas de los que enseñan', vistaPoker(p, 2).cartas[0]?.length === 2 && vistaPoker(p, 2).cartas[1]?.length === 2)
    p = siguienteMano(p, az)
    ok('siguiente mano: botón el segundo, pequeña el tercero, grande el primero', p.mano === 2 && p.boton === 1 && p.apuestas[2] === 10 && p.apuestas[0] === 20 && p.turno === 1, `${p.boton} ${p.apuestas} ${p.turno}`)

    // Levantarse a tres
    hacer(2, { accion: 'levantarse' })
    ok('uno se levanta en mitad de la mano: cobra lo suyo y la sesión sigue', !p.terminada && p.sentado[2] === false && p.fuera?.[2] === true && p.cobrado[2] > 0)
    ok('y ya no puede volver a sentarse', !R.actuar(p, 2, { accion: 'sentarse', cantidad: 1000 }, ctx(az)).ok)
    ok('las fichas cuadran', total(p) + suma(p.cobrado) === suma(p.compras))
    while (p.fase !== 'fin') {
      const op = opcionesDe(p, p.turno)
      hacer(p.turno, { accion: op?.pasar ? 'pasar' : 'igualar' })
    }
    p = siguienteMano(p, az)
    ok('ahora a dos: el botón pone la pequeña', p.mano === 3 && p.posCiegas?.[0] === p.boton && p.sentado.filter(Boolean).length === 2)
    hacer(0, { accion: 'levantarse' })
    ok('otro se levanta: solo queda uno y se acaba; todos cobran', p.terminada && p.fichas.every((x) => x === 0) && suma(p.cobrado) === suma(p.compras))
    const f = R.final(p)
    ok('la gana el que más ha ganado', f !== null && (f.ganador === null || (f.detalle?.neto as number[])[f.ganador] === Math.max(...(f.detalle?.neto as number[]))), JSON.stringify(f))
    ok('y la banca recupera lo de cada uno', JSON.stringify(R.banca?.(nuevaSesion('x', 0, [10, 20], 3), p)) === JSON.stringify(p.cobrado.map((c, i) => c - p.compras[i])))

    // Uno sin fichas a cuatro: los demás siguen
    p = nuevaSesion('y', 0, [10, 20], 4)
    for (const j of [0, 1, 2, 3]) hacer(j, { accion: 'sentarse', cantidad: j === 3 ? 400 : 1000 })
    // El de 400 va con todo y los demás pagan hasta el river
    let guard = 0
    while (p.fase !== 'fin' && guard++ < 50) {
      const op = opcionesDe(p, p.turno)
      if (p.turno === 3 && op?.puedeSubir) hacer(3, { accion: 'todo' })
      else hacer(p.turno, { accion: op?.pasar ? 'pasar' : 'igualar' })
    }
    ok('a cuatro con uno con todo, la mano llega al final y cuadra', p.fase === 'fin' && total(p) === 3400, `${p.fase} ${total(p)}`)
    if (p.fichas[3] === 0) {
      ok('el que se ha quedado sin nada no para la mesa', R.pasoSolo?.(p) !== null && turnoDelPoker(p) === null)
      p = siguienteMano(p, az)
      ok('se reparte sin él', p.mano === 2 && p.privadas[3].length === 0 && p.enMano?.[3] === false)
      hacer(3, { accion: 'recomprar', cantidad: 1000 })
      ok('recompra en mitad de la mano y espera a la siguiente', p.fichas[3] === 1000 && p.enMano?.[3] === false && p.fase === 'preflop')
    } else ok('(el corto ha ganado: se salta la parte de quedarse sin fichas)', true)

    // Una sesión guardada antes de que hubiera más de dos
    let vieja = sentados(0, azarFijo(9)) as Poker & { aportado?: number[]; enMano?: boolean[] }
    let r = actuarPoker(vieja, 0, { accion: 'igualar' })
    if (r.ok) vieja = r.partida
    r = actuarPoker(vieja, 1, { accion: 'pasar' })
    if (r.ok) vieja = r.partida
    delete vieja.aportado
    delete vieja.enMano
    let al = pokerAlDia(JSON.parse(JSON.stringify(vieja))) as Poker
    ok('una de antes se pone al día', Array.isArray(al.aportado) && al.enMano?.join() === 'true,true' && suma(al.aportado) === al.bote + suma(al.apuestas))
    while (al.fase !== 'fin') {
      const op = opcionesDe(al, al.turno)
      const h = R.actuar(al, al.turno, { accion: op?.pasar ? 'pasar' : 'igualar' }, ctx(azarFijo(3)))
      if (!h.ok) break
      al = h.partida
    }
    ok('y se acaba bien la mano', al.fase === 'fin' && total(al) === 2000)
  }

  console.log('\n=== 500 sesiones al azar de 3 a 6 ===')
  {
    let bien = true
    let detalle = ''
    let secundarios = 0
    let seVan = 0
    let manos = 0
    for (let k = 0; k < 500 && bien; k++) {
      const azar = azarFijo(5000 + k)
      const n = 3 + (k % 4)
      let p = nuevaSesion('s', k % n, [10, 20], n)
      for (let j = 0; j < n; j++) {
        const r = R.actuar(p, j, { accion: 'sentarse', cantidad: 400 + Math.floor(azar() * 1600) }, ctx(azar))
        if (!r.ok) {
          bien = false
          detalle = `sentarse: ${r.error}`
        } else p = r.partida
      }
      const tope = 5 + Math.floor(azar() * 40)
      for (let paso = 0; paso < 30000 && !p.terminada && bien; paso++) {
        if (total(p) + suma(p.cobrado) !== suma(p.compras)) {
          bien = false
          detalle = `sesión ${k} (${n}), mano ${p.mano}: ${total(p)} en la mesa + ${suma(p.cobrado)} cobrado ≠ ${suma(p.compras)} puesto`
          break
        }
        // A veces alguien se levanta en cualquier momento
        if (azar() < 0.004) {
          const sentados = p.sentado.flatMap((s, i) => (s ? [i] : []))
          const j = sentados[Math.floor(azar() * sentados.length)]
          const r = R.actuar(p, j, { accion: 'levantarse' }, ctx(azar))
          if (!r.ok) {
            bien = false
            detalle = `sesión ${k}: levantarse: ${r.error}`
            break
          }
          seVan++
          p = r.partida
          continue
        }
        if (p.fase === 'fin' || p.fase === 'espera') {
          if (p.fase === 'fin') manos++
          if (p.resultado && (p.resultado.cobros?.filter((x) => x > 0).length ?? 0) > 1) secundarios++
          if (p.mano >= tope) {
            const j = p.sentado.findIndex(Boolean)
            const r = R.actuar(p, j, { accion: 'levantarse' }, ctx(azar))
            if (!r.ok) {
              bien = false
              detalle = `sesión ${k}: no se puede levantar: ${r.error}`
              break
            }
            p = r.partida
            continue
          }
          const pobres = p.sentado.flatMap((s, i) => (s && p.fichas[i] === 0 ? [i] : []))
          if (pobres.length) {
            const j = pobres[0]
            const r = R.actuar(p, j, azar() < 0.6 ? { accion: 'recomprar', cantidad: 400 } : { accion: 'levantarse' }, ctx(azar))
            if (!r.ok) {
              bien = false
              detalle = `sesión ${k}: sin fichas: ${r.error}`
              break
            }
            p = r.partida
            continue
          }
          const q = siguienteMano(p, azar)
          if (q === p) {
            bien = false
            detalle = `sesión ${k}: no se reparte (${p.sentado} ${p.fichas})`
            break
          }
          p = q
          continue
        }
        const op = opcionesDe(p, p.turno)
        if (!op) {
          bien = false
          detalle = `sesión ${k}: le toca a ${p.turno} y no tiene opciones (${p.fase})`
          break
        }
        const x = azar()
        const cuerpo =
          x < 0.15 && !op.pasar
            ? { accion: 'retirarse' }
            : x < 0.55
              ? { accion: op.pasar ? 'pasar' : 'igualar' }
              : x < 0.85 && op.puedeSubir
                ? { accion: 'subir', hasta: op.subirMin + Math.floor(azar() * (op.subirMax - op.subirMin + 1)) }
                : op.puedeSubir && x > 0.95
                  ? { accion: 'todo' }
                  : { accion: op.pasar ? 'pasar' : 'igualar' }
        const r = R.actuar(p, p.turno, cuerpo, ctx(azar))
        if (!r.ok) {
          bien = false
          detalle = `sesión ${k}: ${JSON.stringify(cuerpo)} → ${r.error} (${JSON.stringify(op)})`
          break
        }
        p = r.partida
      }
      if (bien && (!p.terminada || suma(p.cobrado) !== suma(p.compras) || !R.final(p))) {
        bien = false
        detalle = `sesión ${k} (${n}): terminada ${p.terminada}, cobrado ${p.cobrado}, compras ${p.compras}`
      }
    }
    ok('todas acaban y no se pierde ni se inventa una ficha', bien, detalle)
    ok('ha habido botes repartidos entre varios y gente que se levanta a mitad', secundarios > 20 && seVan > 20, `${manos} manos, ${secundarios} con varios cobrando, ${seVan} se levantan`)
  }

  console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
  if (fallos > 0) process.exit(1)
}

main()

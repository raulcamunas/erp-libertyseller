import type { Dificultad, JuegoId } from '@/lib/juegos/catalogo'
import type { Asiento, Final, Jugador } from '@/lib/juegos/comun'
import { decidir, jugadaAjedrez, jugadaBrisca, jugadaDomino, jugadaPoker, jugadaPoo, jugadaPumba, RITMO } from '@/lib/juegos/maquina'
import { REGLAS } from '@/lib/juegos/reglas'
import type { Partida as Brisca } from '@/lib/juegos/brisca'
import type { Pumba } from '@/lib/juegos/pumba'
import type { Poker } from '@/lib/juegos/poker'
import type { Domino } from '@/lib/juegos/domino'
import type { Ajedrez } from '@/lib/juegos/ajedrez'
import type { Poo } from '@/lib/juegos/poo'

let fallos = 0
let comprobaciones = 0
const ok = (n: string, bien: boolean, d = '') => {
  comprobaciones++
  if (!bien) fallos++
  console.log(`  ${bien ? 'OK   ' : 'FALLA'} ${n}${bien || !d ? '' : ` -> ${d}`}`)
}
/** Azar con semilla: las partidas se repiten igual */
function semilla(s: number) {
  return () => {
    s |= 0
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const copia = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T

interface Jugada {
  final: Final | null
  errores: string[]
  pasos: number
  /** Lo que más ha tardado una jugada en calcularse */
  maxMs: number
  partida: object
}

/** Una partida entera de la máquina contra la máquina, como la jugaría la mesa: tras cada cambio, la decisión más rápida de los dos */
function jugar(juego: JuegoId, difs: [Dificultad, Dificultad], n: number, maxPasos = 6000): Jugada {
  const azar = semilla(n * 7919 + 13)
  const r = REGLAS[juego]
  const ctx = { azar, banca: [1_000_000, 1_000_000] as [number, number] }
  const errores: string[] = []
  let p = r.nueva((n % 2) as Jugador, azar, juego === 'poker' ? { estaca: 1 } : {})
  if (juego === 'poker') {
    const h = r.actuar(p, 1, { accion: 'sentarse', cantidad: 2000 }, ctx)
    if (h.ok) p = h.partida
    else errores.push(h.error)
  }
  let pasos = 0
  let maxMs = 0
  while (pasos++ < maxPasos) {
    const f = r.final(p)
    if (f) return { final: f, errores, pasos, maxMs, partida: p }
    const paso = r.pasoSolo?.(p)
    const ds = ([0, 1] as Jugador[]).flatMap((j) => {
      const d = decidir(juego, p, j, difs[j], azar)
      return d ? [{ j, d }] : []
    })
    // Como en la mesa: el paso solo llega cuando le toca, salvo que alguien juegue antes (el ¡Ocupado! en la ventana del Poo Fighters)
    if (paso && (juego !== 'poo' || !ds.some((x) => x.d.enMs < paso.enMs))) {
      p = paso.paso(p, azar)
      continue
    }
    if (!ds.length) {
      errores.push(`atascada en el paso ${pasos}`)
      break
    }
    const { j, d } = ds.sort((a, b) => a.d.enMs - b.d.enMs)[0]
    const t0 = Date.now()
    const cuerpo = d.jugada()
    maxMs = Math.max(maxMs, Date.now() - t0)
    if (!cuerpo) {
      errores.push(`sin jugada (${j}) en el paso ${pasos}`)
      break
    }
    const h = r.actuar(p, j, cuerpo, ctx)
    if (!h.ok) {
      errores.push(`${JSON.stringify(cuerpo)}: ${h.error}`)
      break
    }
    p = h.partida
  }
  // El póker puede alargarse: se acaba levantándose
  if (juego === 'poker' && !r.final(p)) {
    const h = r.actuar(p, 1, { accion: 'levantarse' }, ctx)
    if (h.ok) return { final: r.final(h.partida), errores, pasos, maxMs, partida: h.partida }
  }
  return { final: r.final(p), errores, pasos, maxMs, partida: p }
}

/** De `n` partidas, la parte que gana el sitio 0 (los empates, medio) */
function racha(juego: JuegoId, difs: [Dificultad, Dificultad], n: number, desde = 1): { gana: number; errores: string[] } {
  let g = 0
  const errores: string[] = []
  for (let i = 0; i < n; i++) {
    const r = jugar(juego, difs, desde + i)
    errores.push(...r.errores)
    if (!r.final) errores.push(`partida ${desde + i} sin acabar`)
    else g += r.final.ganador === 0 ? 1 : r.final.ganador === null ? 0.5 : 0
  }
  return { gana: g / n, errores }
}

RITMO.busqueda = 0.25

console.log('\n=== la máquina acaba partidas enteras sin jugadas que no valgan ===')
{
  const JUEGOS: JuegoId[] = ['brisca', 'pumba', 'poo', 'domino', 'damas', 'ajedrez', 'poker']
  for (const juego of JUEGOS) {
    for (const d of ['facil', 'normal', 'dificil'] as Dificultad[]) {
      const veces = juego === 'ajedrez' || juego === 'damas' || juego === 'poker' ? 1 : 4
      const errores: string[] = []
      let acabadas = 0
      for (let i = 0; i < veces; i++) {
        const r = jugar(juego, [d, 'facil'], 100 + i)
        errores.push(...r.errores)
        if (r.final) acabadas++
      }
      ok(`${juego} ${d} contra fácil: ${acabadas}/${veces} acabadas, sin errores`, errores.length === 0 && acabadas === veces, errores.slice(0, 3).join(' | '))
    }
  }
}


/** Una partida solo de máquinas a `n` sitios, como la jugaría la mesa (la decisión más rápida de todas tras cada cambio) */
function jugarN(juego: JuegoId, n: number, semillaN: number, maxPasos = 12000): { final: Final | null; errores: string[]; pasos: number } {
  const azar = semilla(semillaN * 104729 + 7)
  const r = REGLAS[juego]
  const ctx = { azar, banca: Array.from({ length: n }, () => 1_000_000) }
  const difs: Dificultad[] = Array.from({ length: n }, (_, i) => (['facil', 'normal', 'dificil'] as Dificultad[])[(i + semillaN) % 3])
  const errores: string[] = []
  let p = r.nueva(semillaN % n, azar, { asientos: n, ...(juego === 'poker' ? { estaca: 1 } : {}) })
  if (juego === 'poker') {
    const h = r.actuar(p, 0, { accion: 'sentarse', cantidad: 1000 }, ctx)
    if (h.ok) p = h.partida
    else errores.push(h.error)
  }
  let pasos = 0
  while (pasos++ < maxPasos) {
    const f = r.final(p)
    if (f) return { final: f, errores, pasos }
    const paso = r.pasoSolo?.(p)
    const ds = Array.from({ length: n }, (_, j) => j as Asiento).flatMap((j) => {
      const d = decidir(juego, p, j, difs[j], azar)
      return d ? [{ j, d }] : []
    })
    if (paso && (juego !== 'poo' || !ds.some((x) => x.d.enMs < paso.enMs))) {
      p = paso.paso(p, azar)
      continue
    }
    if (!ds.length) {
      errores.push(`atascada en el paso ${pasos}`)
      break
    }
    const { j, d } = ds.sort((a, b) => a.d.enMs - b.d.enMs)[0]
    const cuerpo = d.jugada()
    if (!cuerpo) {
      errores.push(`sin jugada (${j}) en el paso ${pasos}`)
      break
    }
    const h = r.actuar(p, j, cuerpo, ctx)
    if (!h.ok) {
      errores.push(`${j} ${JSON.stringify(cuerpo)}: ${h.error}`)
      break
    }
    p = h.partida
  }
  // El póker puede alargarse: se levantan uno a uno
  for (let j = 0; juego === 'poker' && !r.final(p) && j < n; j++) {
    const h = r.actuar(p, j, { accion: 'levantarse' }, ctx)
    if (h.ok) p = h.partida
  }
  return { final: r.final(p), errores, pasos }
}

console.log('\n=== a más de dos: partidas enteras solo de máquinas ===')
for (const [juego, maximo, veces] of [
  ['pumba', 6, 12],
  ['domino', 4, 12],
  ['poker', 6, 4],
  ['poo', 5, 10],
] as [JuegoId, number, number][]) {
  for (let n = 3; n <= maximo; n++) {
    const errores: string[] = []
    let acabadas = 0
    const ganan = new Set<number>()
    for (let k = 0; k < veces; k++) {
      const r = jugarN(juego, n, k + n * 100, juego === 'poker' ? 2500 : 12000)
      errores.push(...r.errores)
      if (r.final) {
        acabadas++
        if (r.final.ganador !== null) ganan.add(r.final.ganador)
      }
    }
    ok(`${juego} a ${n}: ${acabadas}/${veces} acabadas sin jugadas que no valgan; ganan ${ganan.size} sitios distintos`, errores.length === 0 && acabadas === veces && ganan.size >= 2, errores.slice(0, 3).join(' | '))
  }
}

console.log('\n=== la difícil gana a la fácil ===')
{
  const b = racha('brisca', ['dificil', 'facil'], 40)
  ok(`brisca: gana ${Math.round(b.gana * 100)} % de 40`, b.gana >= 0.65 && !b.errores.length, b.errores.join(' | '))
  const bn = racha('brisca', ['dificil', 'normal'], 40, 500)
  ok(`brisca: difícil contra normal, ${Math.round(bn.gana * 100)} % de 40`, bn.gana >= 0.5 && !bn.errores.length, bn.errores.join(' | '))
  const d = racha('domino', ['dificil', 'facil'], 30)
  ok(`dominó: gana ${Math.round(d.gana * 100)} % de 30`, d.gana >= 0.55 && !d.errores.length, d.errores.join(' | '))
  const pu = racha('pumba', ['dificil', 'facil'], 40)
  ok(`pumba: gana ${Math.round(pu.gana * 100)} % de 40`, pu.gana >= 0.5 && !pu.errores.length, pu.errores.join(' | '))
  const poo = racha('poo', ['dificil', 'facil'], 80)
  ok(`poo fighters: la difícil gana ${Math.round(poo.gana * 100)} % de 80`, poo.gana >= 0.58 && !poo.errores.length, poo.errores.join(' | '))
  const pon = racha('poo', ['normal', 'facil'], 80, 300)
  ok(`poo fighters: la normal gana ${Math.round(pon.gana * 100)} % de 80`, pon.gana >= 0.52 && !pon.errores.length, pon.errores.join(' | '))
  const da = racha('damas', ['normal', 'facil'], 4)
  ok(`damas: la normal gana ${Math.round(da.gana * 100)} % de 4`, da.gana >= 0.75 && !da.errores.length, da.errores.join(' | '))
  const aj = racha('ajedrez', ['dificil', 'facil'], 2)
  ok(`ajedrez: la difícil gana ${Math.round(aj.gana * 100)} % de 2`, aj.gana >= 0.75 && !aj.errores.length, aj.errores.join(' | '))
  const po = racha('poker', ['dificil', 'facil'], 3)
  ok(`póker: la difícil gana ${Math.round(po.gana * 100)} % de 3 sesiones`, po.gana >= 0.66 && !po.errores.length, po.errores.join(' | '))
}

console.log('\n=== no hace trampas: con lo mismo a la vista, juega lo mismo ===')
{
  const azar = semilla(42)
  // Brisca: cambiar una carta del otro por una del mazo no cambia lo que juega
  const b = REGLAS.brisca.nueva(0, azar, {}) as Brisca
  const b2 = copia(b)
  ;[b2.manos[1][0], b2.mazo[0]] = [b2.mazo[0], b2.manos[1][0]]
  const igualB = (['facil', 'normal', 'dificil'] as Dificultad[]).every((d) => JSON.stringify(jugadaBrisca(b, 0, d, semilla(7))) === JSON.stringify(jugadaBrisca(b2, 0, d, semilla(7))))
  ok('brisca: no mira la mano del otro ni el mazo', igualB)
  const pu = REGLAS.pumba.nueva(0, azar, {}) as Pumba
  const pu2 = copia(pu)
  ;[pu2.manos[1][0], pu2.mazo[0]] = [pu2.mazo[0], pu2.manos[1][0]]
  ok(
    'pumba: tampoco',
    (['facil', 'normal', 'dificil'] as Dificultad[]).every((d) => JSON.stringify(jugadaPumba(pu, 0, d, semilla(7))) === JSON.stringify(jugadaPumba(pu2, 0, d, semilla(7)))),
  )
  const po = REGLAS.poo.nueva(0, azar, { paquetes: ['retortijones', 'panales', 'pedos'] }) as Poo
  const po2 = copia(po)
  const k = po2.mazo.findIndex((c) => c.t !== 'diarrea' && c.t !== 'retortijon')
  ;[po2.manos[1][0], po2.mazo[k]] = [po2.mazo[k], po2.manos[1][0]]
  ok(
    'poo fighters: tampoco',
    (['facil', 'normal', 'dificil'] as Dificultad[]).every((d) => JSON.stringify(jugadaPoo(po, 0, d, semilla(7))) === JSON.stringify(jugadaPoo(po2, 0, d, semilla(7)))),
  )
  const dm = REGLAS.domino.nueva(0, azar, {}) as Domino
  const dm2 = copia(dm)
  if (dm2.pozo.length) [dm2.manos[1][0], dm2.pozo[0]] = [dm2.pozo[0], dm2.manos[1][0]]
  ok(
    'dominó: tampoco',
    (['facil', 'normal', 'dificil'] as Dificultad[]).every((d) => JSON.stringify(jugadaDomino(dm, dm.turno, d, semilla(7))) === JSON.stringify(jugadaDomino(dm2, dm2.turno, d, semilla(7)))),
  )
  // Póker: con los dos sentados y la mano repartida
  let pk = REGLAS.poker.nueva(0, azar, { estaca: 1 }) as Poker
  const ctx = { azar, banca: [99_999, 99_999] as [number, number] }
  for (const j of [0, 1] as Jugador[]) {
    const h = REGLAS.poker.actuar(pk, j, { accion: 'sentarse', cantidad: 2000 }, ctx)
    if (h.ok) pk = h.partida as Poker
  }
  const yo = pk.turno
  const pk2 = copia(pk)
  ;[pk2.privadas[1 - yo][0], pk2.mazo[0]] = [pk2.mazo[0], pk2.privadas[1 - yo][0]]
  ok(
    'póker: no mira las cartas del otro',
    pk.mano === 1 && (['facil', 'normal', 'dificil'] as Dificultad[]).every((d) => JSON.stringify(jugadaPoker(pk, yo, d, semilla(7))) === JSON.stringify(jugadaPoker(pk2, yo, d, semilla(7)))),
  )
}

console.log('\n=== lo que tarda ===')
{
  RITMO.busqueda = 1
  const aj = REGLAS.ajedrez.nueva(0, semilla(3), {}) as Ajedrez
  let t0 = Date.now()
  jugadaAjedrez(aj, 0, 'dificil', semilla(3))
  const ms = Date.now() - t0
  ok(`ajedrez difícil piensa ${ms} ms (menos de 1,6 s)`, ms < 1600)
  t0 = Date.now()
  for (const juego of ['brisca', 'pumba', 'poo', 'poker', 'domino', 'damas', 'ajedrez'] as JuegoId[]) decidir(juego, REGLAS[juego].nueva(0, semilla(5), {}), 0, 'dificil', semilla(5))
  const d = Date.now() - t0
  ok(`decidir (sin calcular la jugada) es instantáneo: ${d} ms para los siete`, d < 50)
  const r = jugar('poker', ['dificil', 'dificil'], 9, 200)
  ok(`póker difícil: la jugada más lenta ${r.maxMs} ms`, r.maxMs < 400)
}

console.log(fallos === 0 ? `\nTODO BIEN (${comprobaciones} comprobaciones)\n` : `\n${fallos} FALLOS\n`)
if (fallos > 0) process.exit(1)

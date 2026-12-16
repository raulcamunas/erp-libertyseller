'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { siguienteDe } from '@/lib/juegos/comun'
import { TAPETES } from '@/lib/juegos/coleccion'
import { EfectoVivo } from './vivos'
import { chupa, COLORES, esComodin, type Carta, type Color, type OtroDelPumba, type VistaPumba } from '@/lib/juegos/pumba'
import { useAspecto } from './aspecto'
import { CartaPumba, FormaDeColor, TONOS } from './CartaPumba'
import { useAncho } from './efectos'
import { EtiquetaJugador, MarcoDeJuego } from './MarcoDeJuego'
import { useManoViva } from './mano'
import { Naipe } from './Naipe'
import { useApaisado, useEscenario } from './pantalla'
import { sonar } from './sonidos'
import { useMesa, type Mesa } from './useMesa'

/**
 * LA MESA DEL PUMBA (cartas de colores, de 2 a 6). Las reglas en lib/juegos/pumba.ts: se echa carta del mismo color o número; «Chúpate 2» y
 * «Chúpate 4» hacen robar (y se acumulan si se contesta), «Salta» y «Vuelta» te dejan volver a tirar, los comodines cambian el color y con la
 * penúltima hay que cantar ¡Pumba!.
 *
 * Rehecha el 16 dic 2026 (Raúl: «el pumba va muy mal cuando te queda una carta… hay lag… que se vea como los jugadores arriba, izquierda, derecha
 * o en redondel, con sus cartas giradas con sus skins y su mitad del campo con su color»):
 * - EN REDONDEL: tú abajo y los demás alrededor de la mesa en el orden en que se sientan, cada uno con su abanico boca abajo girado hacia el centro
 *   (con su reverso) y su trozo de mesa pintado con su tapete. El que tiene el turno se ilumina.
 * - LA CARRERA DEL ¡PUMBA!: cuando alguien se queda con una sin cantar sale a todos un botón grande (o la barra espaciadora). Cada pantalla mide
 *   cuánto has tardado TÚ desde que te ha salido y eso es lo que cuenta, no cuándo llega a la mesa: la conexión ya no decide quién gana. Al
 *   cerrarse se ve quién ha ganado y el tiempo de cada uno. El botón no espera a nada ni se bloquea mientras va otra jugada.
 * - A más de dos, el que acaba primero gana y los demás siguen jugando por los puestos.
 *
 * Rápido en el móvil: lo que se mueve va con transformaciones (nada de `left`, filtros ni `layoutId`); las zonas de color son fijas.
 */

/** Un tapete neutro, oscuro: las cartas de colores destacan encima */
const TAPETE_PUMBA = 'radial-gradient(120% 90% at 50% 28%, #2E2850 0%, #1D1936 52%, #0D0B1C 100%)'
/** El trozo de mesa de quien lleva el tapete de siempre: un color por sitio para que se distingan */
const PALETA_SITIOS = ['#2E2A66', '#1F6B4C', '#7A2430', '#1E4E7A', '#6B4A1F', '#5B2A6B']
const MEDALLAS = ['🥇', '🥈', '🥉']
const medalla = (puesto: number) => MEDALLAS[puesto - 1] ?? `${puesto}.º`

/** Un giro pequeño y fijo para cada carta del montón (el mismo arriba que debajo: no salta al taparla) */
const giroDe = (id: string) => {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return (Math.abs(h) % 19) - 9
}
const segundos = (ms: number) => `${(ms / 1000).toFixed(2).replace('.', ',')} s`
const rad = (g: number) => (g * Math.PI) / 180

const DE_PORTADA: Carta[] = [
  { id: 'p1', color: 'rojo', valor: 7 },
  { id: 'p2', color: 'azul', valor: 'mas2' },
  { id: 'p3', color: 'verde', valor: 'salta' },
  { id: 'p4', color: 'amarillo', valor: 'vuelta' },
  { id: 'p5', color: null, valor: 'mas4' },
]

export function MesaDePumba() {
  const mesa = useMesa<VistaPumba>('pumba')
  const v = mesa.e?.partida
  // Ya has acabado (a más de dos se sigue jugando por los puestos): no hay nada que dejar
  const yaAcabe = Boolean(v && v.ganador === null && (v.puestos ?? []).includes(v.yo))
  return (
    <MarcoDeJuego
      juego="pumba"
      mesa={mesa}
      tapete={TAPETE_PUMBA}
      alto={420}
      reglas={<ReglasDelPumba />}
      rendirse={yaAcabe ? null : (v?.n ?? 2) > 2 ? { etiqueta: 'Dejarlo', confirmar: '¿Seguro? Te quedas fuera' } : undefined}
      portada={
        <div className="flex flex-col items-center gap-3">
          <div className="flex -space-x-6">
            {DE_PORTADA.map((c, i) => (
              <motion.div
                key={c.id}
                initial={{ rotate: 0, y: 40, opacity: 0 }}
                animate={{ rotate: (i - 2) * 9, y: Math.abs(i - 2) * 7, opacity: 1 }}
                transition={{ delay: i * 0.07, type: 'spring', stiffness: 220, damping: 16 }}
              >
                <CartaPumba carta={c} ancho={70} />
              </motion.div>
            ))}
          </div>
          <motion.div
            animate={{ scale: [1, 1.08, 1], rotate: [-3, 3, -3] }}
            transition={{ repeat: Infinity, duration: 1.8 }}
            className="text-3xl font-black tracking-tight text-amber-300 drop-shadow-[0_4px_0_rgba(0,0,0,.35)]"
          >
            ¡PUMBA!
          </motion.div>
        </div>
      }
      finalExtra={(p) => <FinalDelPumba p={p} nombres={mesa.e?.nombres ?? []} />}
    >
      {(p) => <Tapete p={p} nombres={mesa.e?.nombres ?? []} mesa={mesa} />}
    </MarcoDeJuego>
  )
}

/** El final: a más de dos, el podio con todos los puestos; y lo que le quedaba a cada uno */
function FinalDelPumba({ p, nombres }: { p: VistaPumba; nombres: readonly string[] }) {
  const puestos = p.puestos ?? []
  const cartasDe = (a: number) => (a === p.yo ? p.miMano : (p.otros.find((o) => o.a === a)?.mano ?? []))
  const podio =
    p.n > 2 && puestos.length > 1 ? (
      <div className="flex flex-wrap items-end justify-center gap-2">
        {puestos.map((a, i) => (
          <motion.div
            key={a}
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.15 + i * 0.12 }}
            className={`flex min-w-[76px] flex-col items-center rounded-xl px-2.5 py-1.5 ${a === p.yo ? 'bg-[#F26212]/20 ring-1 ring-[#F26212]/50' : 'bg-white/5'}`}
          >
            <span className="text-lg leading-none">{medalla(i + 1)}</span>
            <span className="max-w-[90px] truncate text-xs font-semibold text-white">{a === p.yo ? 'Tú' : nombres[a]}</span>
            {i > 0 && cartasDe(a).length > 0 && <span className="text-[10px] text-white/50">le quedaban {cartasDe(a).length}</span>}
          </motion.div>
        ))}
      </div>
    ) : null
  // A dos, lo del otro (si ganas) o lo tuyo; a más, lo de los que se han quedado con cartas
  const montones: Array<{ quien: string; cartas: Carta[] }> =
    p.n === 2
      ? [{ quien: p.ganador === p.yo ? 'Lo que le quedaba' : 'Lo que te quedaba', cartas: p.ganador === p.yo ? (p.manoDelOtro ?? []) : p.miMano }]
      : [
          ...(p.miMano.length && !p.fuera[p.yo] ? [{ quien: 'Lo que te quedaba', cartas: p.miMano }] : []),
          ...p.otros.filter((o) => !o.fuera && (o.mano?.length ?? 0) > 0).map((o) => ({ quien: `A ${nombres[o.a] ?? ''}`, cartas: o.mano ?? [] })),
        ]
  const conCartas = montones.filter((m) => m.cartas.length).slice(0, 3)
  return (
    <div className="flex flex-col items-center gap-3">
      {podio}
      {conCartas.map((m) => (
        <div key={m.quien} className="flex flex-col items-center gap-1.5">
          <div className="text-xs text-white/60">{m.quien}</div>
          <div className="flex flex-wrap justify-center -space-x-4">
            {m.cartas.slice(0, 12).map((c) => (
              <CartaPumba key={c.id} carta={c} ancho={p.n === 2 ? 42 : 30} />
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

function ReglasDelPumba() {
  const mini = (c: Carta) => <CartaPumba carta={c} ancho={30} style={{ display: 'inline-block', verticalAlign: 'middle', margin: '0 2px' }} />
  return (
    <>
      <p>
        <b>Siete cartas para cada uno.</b> En tu turno echas una del <b>mismo color o del mismo número</b> (o del mismo dibujo) que la de arriba. Si no puedes (o no quieres), robas una: si vale,
        puedes echarla; si no, pasas. Gana quien se queda antes sin cartas.
      </p>
      <p>
        Cada color tiene su forma para no confundirlos: <b>rojo</b> círculo, <b>azul</b> rombo, <b>verde</b> triángulo y <b>amarillo</b> estrella.
      </p>
      <p>
        {mini({ id: 'r1', color: 'rojo', valor: 'mas2' })} <b>Chúpate 2</b>: el siguiente roba dos, salvo que conteste con otro Chúpate 2 o con un Chúpate 4 (y se acumulan).{' '}
        {mini({ id: 'r2', color: null, valor: 'mas4' })} <b>Chúpate 4</b>: roba cuatro y eliges el color; solo se contesta con otro Chúpate 4.
      </p>
      <p>
        {mini({ id: 'r3', color: 'azul', valor: 'salta' })} <b>Salta</b>: el siguiente se queda sin turno. {mini({ id: 'r4', color: 'verde', valor: 'vuelta' })} <b>Vuelta</b>: cambia el
        sentido. A dos jugadores, las dos hacen lo mismo: vuelves a tirar. {mini({ id: 'r5', color: null, valor: 'color' })} <b>Cambio de color</b>: se echa sobre lo que sea y eliges el color que sigue.
      </p>
      <p>
        <b>¡Pumba!</b> Con dos cartas, en tu turno, puedes cantarlo antes de echar la penúltima y no pasa nada. Si echas la penúltima sin cantarlo, empieza una <b>carrera</b>: a todos os sale el
        botón ¡PUMBA! (o pulsa la <b>barra espaciadora</b>). El más rápido gana: si eres tú, te salvas; si es otro, te pilla y robas dos. Cuenta lo que tarda cada uno desde que le sale el botón,
        así que da igual la conexión de cada uno. Si nadie pulsa en 4 segundos, te libras.
      </p>
      <p>
        <b>De 2 a 6 jugadores.</b> A más de dos, el primero que se queda sin cartas gana y los demás <b>siguen jugando</b> por el resto de puestos: cuanto mejor quedas, más puntos y experiencia. Si
        alguien lo deja a mitad, se queda fuera y los demás siguen.
      </p>
    </>
  )
}

/** Echar una carta ya, sin esperar al servidor: sale de la mano y cae en el montón (el servidor contesta lo mismo un momento después) */
function preverPumba(c: Carta, color?: Color) {
  return (v: VistaPumba): VistaPumba => {
    const resto = v.miMano.filter((x) => x.id !== c.id)
    if (resto.length === v.miMano.length) return v
    const apartados = v.apartados ?? v.fuera
    // Quién sigue: a dos, el Salta y la Vuelta te dejan volver a tirar; a más, el Salta se salta al siguiente y la Vuelta cambia el sentido
    const vivos = apartados.filter((f) => !f).length
    const sentido: 1 | -1 = c.valor === 'vuelta' && vivos > 2 ? (v.sentido === 1 ? -1 : 1) : v.sentido
    const acabo = resto.length === 0
    const nuevosApartados = acabo ? apartados.map((x, i) => x || i === v.yo) : apartados
    const sigue = !acabo && vivos <= 2 && (c.valor === 'salta' || c.valor === 'vuelta') ? v.yo : siguienteDe(v.yo, v.n, sentido, nuevosApartados, c.valor === 'salta' ? 2 : 1)
    // Me quedo con una sin haber cantado: se abre mi carrera (y me sale el botón al momento, como a los demás)
    const abre = resto.length === 1 && !v.cantado[v.yo]
    const jugadas = v.jugadas + 1
    return {
      ...v,
      miMano: resto,
      jugables: [],
      arriba: c,
      debajo: [...v.debajo, v.arriba].slice(-3),
      color: color ?? (c.color as Color),
      acumulado: v.acumulado + chupa(c),
      robada: null,
      puedoRobar: false,
      puedoPasar: false,
      puedoCantar: abre,
      puedoCazar: false,
      carrera: abre ? { n: jugadas, de: v.yo, pulsados: [] } : acabo ? null : v.carrera,
      turno: acabo && vivos <= 2 ? null : sigue,
      sentido,
      apartados: nuevosApartados,
      puestos: acabo ? [...(v.puestos ?? []), v.yo] : v.puestos,
      ultima: { j: v.yo, que: 'echa', carta: c, color },
      jugadas,
    }
  }
}

/** Cantar ¡Pumba! en tu turno con dos: el botón se va y sale el grito sin esperar al servidor */
function preverCanto(v: VistaPumba): VistaPumba {
  if (!v.puedoCantar || v.carrera) return v
  const cantado = [...v.cantado] as VistaPumba['cantado']
  cantado[v.yo] = true
  return { ...v, puedoCantar: false, cantado, ultima: { j: v.yo, que: 'canta' }, jugadas: v.jugadas + 1 }
}

/** El fondo del trozo de mesa de un sitio: su tapete o, con el de siempre, un color propio */
const fondoDelSitio = (tapete: string | undefined, sitio: number) => {
  const f = tapete ? TAPETES[tapete]?.fondo : null
  // El tapete que se mueve (aurora) va quieto aquí: solo el degradado
  if (f) return f.replace(/\s0 0 \/ 400% 400%$/, '')
  const c = PALETA_SITIOS[sitio % PALETA_SITIOS.length]
  return `radial-gradient(130% 100% at 50% 50%, ${c} 0%, ${c}CC 45%, #0B0A14 100%)`
}

/** Los gritos grandes: ¡PUMBA! al cantar en tu turno, el resultado de cada carrera (con los tiempos), quién acaba y el +N que te toca chupar */
function Gritos({ p, nombres, yo }: { p: VistaPumba; nombres: readonly string[]; yo: number }) {
  const [grito, setGrito] = useState<{ k: number; texto: string; sub: string; color?: string; tiempos?: { j: number; t: number; gana: boolean }[] } | null>(null)
  const vistos = useRef<{ jugadas: number; fin: number | null } | null>(null)
  const nombre = (j: number) => (j === yo ? 'Tú' : (nombres[j] ?? ''))
  useEffect(() => {
    const antes = vistos.current
    const fin = p.finCarrera?.n ?? null
    vistos.current = { jugadas: p.jugadas, fin }
    if (!antes) return
    const u = p.ultima
    // El resultado de una carrera nueva
    if (fin !== null && fin !== antes.fin && p.finCarrera) {
      const f = p.finCarrera
      const tiempos = [...f.pulsos].sort((a, b) => a.t - b.t).map((x) => ({ j: x.j, t: x.t, gana: x.j === f.gana }))
      if (f.gana === null) {
        sonar('carta')
        setGrito({ k: Date.now(), texto: 'Nadie pulsa', sub: f.de === yo ? 'Te libras' : `${nombres[f.de]} se libra`, color: '#C4B5FD', tiempos })
      } else if (f.gana === f.de) {
        sonar('pumba')
        setGrito({ k: Date.now(), texto: '¡SALVADO!', sub: f.de === yo ? 'Has sido el más rápido' : `${nombres[f.de]} ha sido el más rápido`, tiempos })
      } else {
        sonar('comer')
        setGrito({
          k: Date.now(),
          texto: '¡PILLADO!',
          sub: f.de === yo ? `${nombres[f.gana]} te pilla: robas 2` : f.gana === yo ? `Pillas a ${nombres[f.de]}: roba 2` : `${nombres[f.gana]} pilla a ${nombres[f.de]}: roba 2`,
          color: '#FCA5A5',
          tiempos,
        })
      }
      return
    }
    if (p.jugadas === antes.jugadas || !u) return
    const puestos = p.puestos ?? []
    if (u.que === 'canta') {
      sonar('pumba')
      setGrito({ k: Date.now(), texto: '¡PUMBA!', sub: u.j === yo ? 'Has cantado: ya no te pillan' : `Canta ${nombres[u.j]}` })
    } else if (u.que === 'echa' && p.ganador === null && puestos.includes(u.j)) {
      // A más de dos: alguien acaba y los demás siguen
      const puesto = puestos.indexOf(u.j) + 1
      sonar(u.j === yo ? 'victoria' : 'carta')
      setGrito({ k: Date.now(), texto: medalla(puesto), sub: u.j === yo ? `¡Has acabado ${puesto}.º!` : `${nombres[u.j]} acaba ${puesto}.º: seguís los demás` })
    } else if (u.que === 'echa' && u.carta && chupa(u.carta) && u.j !== yo && p.turno === yo) {
      sonar('comer')
      setGrito({ k: Date.now(), texto: `+${p.acumulado || chupa(u.carta)}`, sub: `Contesta o chúpate ${p.acumulado || chupa(u.carta)}`, color: '#FCA5A5' })
    } else if (u.que === 'echa' || u.que === 'roba') sonar('carta')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.jugadas, p.finCarrera?.n])
  useEffect(() => {
    if (!grito) return
    const t = setTimeout(() => setGrito(null), grito.tiempos ? 2600 : 1500)
    return () => clearTimeout(t)
  }, [grito])
  return (
    <AnimatePresence>
      {grito && (
        <motion.div key={grito.k} className="pointer-events-none absolute inset-0 z-40 grid place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            initial={{ scale: 0.2, rotate: -14 }}
            animate={{ scale: [0.2, 1.2, 1], rotate: [-14, 6, -3] }}
            transition={{ duration: 0.45, ease: 'easeOut' }}
            // Un velo oscuro detrás para que se lea encima de las cartas del centro
            className="flex flex-col items-center px-16 py-10"
            style={{ background: 'radial-gradient(closest-side, rgba(0,0,0,.62), rgba(0,0,0,.35) 60%, rgba(0,0,0,0))' }}
          >
            <span className="text-6xl font-black tracking-tight drop-shadow-[0_6px_0_rgba(0,0,0,.45)]" style={{ color: grito.color ?? '#FCD34D' }}>
              {grito.texto}
            </span>
            <span className="mt-1 rounded-full bg-black/65 px-3 py-1 text-sm font-semibold text-white">{grito.sub}</span>
            {grito.tiempos && grito.tiempos.length > 0 && (
              <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                {grito.tiempos.map((x) => (
                  <span key={x.j} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${x.gana ? 'bg-amber-300 text-black' : 'bg-black/60 text-white/85'}`}>
                    {nombre(x.j)} {segundos(x.t)}
                  </span>
                ))}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Tapete({ p, nombres, mesa }: { p: VistaPumba; nombres: readonly string[]; mesa: Mesa<VistaPumba> }) {
  const { enviando, hacer, pulsar: pulsarEnLaMesa } = mesa
  const caja = useRef<HTMLDivElement>(null)
  const anchoMedido = useAncho(caja)
  const ap = useApaisado()
  const esc = useEscenario()
  const aspecto = useAspecto()
  // Lo que mide la mesa: en el móvil, la zona tumbada; en el ordenador, el escenario (que se escala a la pantalla)
  const W = ap.si ? ap.ancho : esc ? esc.ancho : anchoMedido || 960
  const H = ap.si ? ap.alto : esc ? Math.max(420, esc.alto) : 600
  const yo = p.yo
  const n = p.n
  const nombre = (j: number | null | undefined) => (j === null || j === undefined ? '' : (nombres[j] ?? ''))
  const meToca = p.turno === yo
  const apartados = p.apartados ?? p.fuera
  const puestos = p.puestos ?? []
  const miPuesto = puestos.includes(yo) ? puestos.indexOf(yo) + 1 : null
  const [comodin, setComodin] = useState<Carta | null>(null)
  useEffect(() => setComodin(null), [p.turno, p.miMano.length])
  const mano = useManoViva()

  // ─── Medidas (todo sale del alto de la mesa) ───
  const w = Math.round(Math.max(50, Math.min(98, H * 0.15)))
  const altoCarta = Math.round(w * 1.5)
  const manoH = altoCarta + 34
  const centro = Math.round(w * 1.02)
  const cx = W / 2
  const wOtro = Math.round(w * (n <= 2 ? 0.62 : n <= 4 ? 0.52 : 0.46))
  // La fila de arriba (los de enfrente, con su nombre encima) y, por los lados, de ahí hasta casi abajo (tu mano solo ocupa el medio)
  const yArriba = Math.round(48 + wOtro * 0.75 + 4)
  const yAbajo = H - 60
  // El centro de la mesa, entre los de arriba y tu mano
  const cy = Math.round((yArriba + wOtro * 0.75 + (H - manoH)) / 2)
  const margenLado = Math.max(110, Math.min(150, W * 0.11))
  // Ángulo de cada sitio (grados, en sentido matemático): tú abajo y los demás en el orden en que se sientan, empezando por tu izquierda
  const anguloDe = (a: number) => -90 - ((((a - yo) % n) + n) % n) * (360 / n)
  /**
   * Dónde van las cartas de otro: a dos, arriba en medio; a más, por el borde de la mesa (un rectángulo de esquinas redondas, para que los de
   * los lados se repartan a lo alto y no se pisen aunque seáis seis)
   */
  const enAnillo = (a: number) => {
    if (n <= 2) return { x: cx, y: yArriba }
    const g = rad(anguloDe(a))
    const ux = Math.max(-1, Math.min(1, Math.cos(g) * 1.4))
    const uy = Math.max(-1, Math.min(1, Math.sin(g) * 1.4))
    return { x: cx + (W / 2 - margenLado) * ux, y: (yArriba + yAbajo) / 2 - ((yAbajo - yArriba) / 2) * uy }
  }

  // ─── La carrera del ¡Pumba!: lo que tardo yo desde que me sale el botón ───
  const carrera = p.carrera
  const carreraN = carrera?.n ?? null
  const vistaDesde = useRef<{ n: number; t: number } | null>(null)
  useLayoutEffect(() => {
    if (carreraN === null) return
    if (vistaDesde.current?.n !== carreraN) {
      vistaDesde.current = { n: carreraN, t: performance.now() }
      if (carrera && carrera.de !== yo) sonar('jaque')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carreraN])
  const [miPulso, setMiPulso] = useState<{ n: number; t: number } | null>(null)
  const enCarrera = Boolean(carrera && p.puedoCantar && miPulso?.n !== carrera.n)
  const yaPulse = Boolean(carrera && (miPulso?.n === carrera.n || carrera.pulsados.includes(yo)))
  const cantarEnMiTurno = Boolean(!carrera && p.puedoCantar)
  const pulsarPumba = useCallback(() => {
    if (carrera && p.puedoCantar) {
      if (miPulso?.n === carrera.n) return
      const desde = vistaDesde.current?.n === carrera.n ? vistaDesde.current.t : performance.now()
      const t = Math.max(0, Math.round(performance.now() - desde))
      setMiPulso({ n: carrera.n, t })
      sonar('ficha')
      void pulsarEnLaMesa({ accion: 'pumba', carrera: carrera.n, t })
    } else if (!carrera && p.puedoCantar) void hacer({ accion: 'pumba' }, preverCanto)
  }, [carrera, p.puedoCantar, miPulso, pulsarEnLaMesa, hacer])
  // La barra espaciadora es el ¡PUMBA!
  useEffect(() => {
    if (!enCarrera && !cantarEnMiTurno) return
    const tecla = (ev: KeyboardEvent) => {
      if (ev.code !== 'Space' || ev.repeat) return
      const t = ev.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return
      ev.preventDefault()
      pulsarPumba()
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [enCarrera, cantarEnMiTurno, pulsarPumba])

  const jugables = new Set(p.jugables)
  const echar = (c: Carta, color?: Color) => void hacer({ accion: 'echar', carta: c.id, ...(color ? { color } : {}) }, preverPumba(c, color))
  const tocarCarta = (c: Carta, i: number) => {
    if (!jugables.has(i) || enviando) return
    if (esComodin(c)) setComodin(c)
    else echar(c)
  }

  // ─── Lo que ha pasado y qué hacer ───
  const u = p.ultima
  const vivos = apartados.filter((f) => !f).length
  const quien = (j: number) => (j === yo ? 'Has' : `${nombre(j)} ha`)
  const textoCarta = (c: Carta, j: number, color?: Color) =>
    c.valor === 'color'
      ? `un cambio de color: pide ${color ?? p.color}`
      : c.valor === 'mas4'
        ? `un Chúpate 4 y pide ${color ?? p.color}`
        : c.valor === 'mas2'
          ? `un Chúpate 2${p.acumulado > 2 ? `: +${p.acumulado} acumuladas` : ''}`
          : c.valor === 'salta' && u?.a !== undefined
            ? `un Salta: ${u.a === yo ? 'te quedas' : `${nombre(u.a)} se queda`} sin turno`
            : c.valor === 'vuelta' && vivos > 2
              ? 'una Vuelta: cambia el sentido'
              : c.valor === 'salta' || c.valor === 'vuelta'
                ? `${c.valor === 'salta' ? 'un Salta' : 'una Vuelta'}: ${j === yo ? 'vuelves' : 'vuelve'} a tirar`
                : `el ${c.valor} ${c.color}`
  const ultimaTexto = !u
    ? null
    : u.que === 'echa' && u.carta
      ? `${quien(u.j)} echado ${textoCarta(u.carta, u.j, u.color)}`
      : u.que === 'roba'
        ? `${quien(u.j)} robado ${u.n === 1 ? 'una' : u.n}`
        : u.que === 'pasa'
          ? `${quien(u.j)} pasado`
          : u.que === 'canta'
            ? `${u.j === yo ? 'Has cantado' : `${nombre(u.j)} canta`} ¡Pumba!`
            : u.que === 'deja'
              ? `${u.j === yo ? 'Lo has dejado' : `${nombre(u.j)} lo ha dejado`}`
              : `${u.j === yo ? 'Has pillado' : `${nombre(u.j)} ha pillado`} a ${u.a === yo ? 'ti' : nombre(u.a)}: +${u.n ?? 2}`
  const queHacer =
    p.ganador !== null
      ? ''
      : miPuesto
        ? `Has acabado ${miPuesto}.º: los demás siguen por los puestos`
        : p.fuera[yo]
          ? 'Lo has dejado: miras cómo acaban'
          : !meToca
            ? `Le toca a ${nombre(p.turno)}`
            : p.acumulado
              ? jugables.size
                ? `Contesta con un Chúpate ${p.arriba.valor === 'mas4' ? '4' : '2 o 4'}, o chúpate ${p.acumulado}`
                : `Chúpate ${p.acumulado}`
              : p.robada
                ? jugables.size
                  ? 'Echa la robada o pasa'
                  : 'Pasa'
                : jugables.size
                  ? 'Echa una carta o roba'
                  : 'No tienes ninguna: roba'

  // ─── Las zonas de cada uno: su trozo de mesa con su tapete ───
  const R = 4 * Math.max(W, H)
  const mitad = 180 / n
  const zonas = Array.from({ length: n }, (_, a) => {
    const g = anguloDe(a)
    const pasos = Math.max(2, Math.ceil((2 * mitad) / 45))
    const puntos = [`${Math.round(cx)}px ${cy}px`]
    for (let k = 0; k <= pasos; k++) {
      const gg = rad(g - mitad + (2 * mitad * k) / pasos)
      puntos.push(`${Math.round(cx + R * Math.cos(gg))}px ${Math.round(cy - R * Math.sin(gg))}px`)
    }
    const toca = p.turno === a && p.ganador === null
    const suTapete = aspecto.sitios?.[a]?.tapete
    return (
      <div
        key={a}
        className="absolute inset-0 overflow-hidden"
        style={{
          background: fondoDelSitio(suTapete, a),
          clipPath: `polygon(${puntos.join(', ')})`,
          opacity: apartados[a] ? 0.3 : toca ? 1 : 0.62,
          transition: 'opacity 250ms ease',
        }}
      >
        {/* Su tapete vivo (agua, nieve, brasas…) en su trozo de mesa; en el móvil, quieto, para que vaya fino */}
        {esc && <EfectoVivo efecto={suTapete ? TAPETES[suTapete]?.efecto : undefined} />}
      </div>
    )
  })
  const rayas = n > 1 && (
    <svg className="pointer-events-none absolute inset-0" width={W} height={H} aria-hidden>
      {Array.from({ length: n }, (_, a) => {
        const g = rad(anguloDe(a) + mitad)
        return <line key={a} x1={cx} y1={cy} x2={cx + R * Math.cos(g)} y2={cy - R * Math.sin(g)} stroke="rgba(255,255,255,.16)" strokeWidth={2} strokeDasharray="6 8" />
      })}
    </svg>
  )

  // ─── Los demás, alrededor ───
  const otroDe = (a: number): OtroDelPumba | undefined => p.otros.find((o) => o.a === a)
  const ordenSitios = Array.from({ length: n - 1 }, (_, k) => (yo + k + 1) % n)
  const insignia = <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-black text-black">¡PUMBA!</span>
  const sitioDeOtro = (a: number) => {
    const o = otroDe(a)
    if (!o) return null
    const g = anguloDe(a)
    const giro = 270 - g
    const vistas = Math.min(o.cartas, 12)
    const pasoAbanico = wOtro * (vistas > 8 ? 0.3 : 0.4)
    const anchoAbanico = wOtro + pasoAbanico * Math.max(0, vistas - 1)
    const abanicoEn = enAnillo(a)
    // El nombre, siempre encima de sus cartas (lo que ocupa el abanico girado, a lo alto) y sin salirse por los lados
    const altoGirado = Math.abs(anchoAbanico * Math.sin(rad(giro))) + Math.abs(wOtro * 1.5 * Math.cos(rad(giro)))
    const etiquetaEn = { x: Math.min(W - 100, Math.max(100, abanicoEn.x)), y: Math.max(18, abanicoEn.y - altoGirado / 2 - 18) }
    const toca = p.turno === a && p.ganador === null
    const suPuesto = o.puesto ?? (puestos.includes(a) ? puestos.indexOf(a) + 1 : null)
    const suCarrera = carrera?.de === a
    const pulso = carrera?.pulsados.includes(a)
    const ancla: CSSProperties = { transform: 'translate(-50%, -50%)' }
    return (
      <div key={a}>
        <div className="pointer-events-none absolute" style={{ left: abanicoEn.x, top: abanicoEn.y, width: 0, height: 0 }}>
          <div className="absolute" style={{ left: -anchoAbanico / 2, top: -(wOtro * 1.5) / 2, width: anchoAbanico, height: wOtro * 1.5, transform: `rotate(${giro}deg)` }}>
            {!suPuesto &&
              !o.fuera &&
              Array.from({ length: vistas }, (_, i) => {
                const gi = (i - (vistas - 1) / 2) * (vistas > 8 ? 3 : 5)
                return (
                  <div key={i} className="absolute top-0" style={{ left: i * pasoAbanico, transform: `translateY(${Math.abs(gi) * 0.5}px) rotate(${gi}deg)` }}>
                    <Naipe bocaAbajo ancho={wOtro} de={a} />
                  </div>
                )
              })}
          </div>
          {suCarrera && (
            <div className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2">
              <motion.div
                className="whitespace-nowrap rounded-full bg-red-500 px-2.5 py-1 text-xs font-black text-white shadow-[0_0_24px_rgba(239,68,68,.75)]"
                animate={{ scale: [1, 1.12, 1] }}
                transition={{ repeat: Infinity, duration: 0.6 }}
              >
                ¡1 CARTA!
              </motion.div>
            </div>
          )}
          {suPuesto && (
            <div className="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-2xl bg-black/55 px-3 py-1.5 text-center ring-1 ring-amber-300/50">
              <div className="text-2xl leading-none">{medalla(suPuesto)}</div>
              <div className="text-[10px] font-semibold text-amber-200">ha acabado</div>
            </div>
          )}
        </div>
        <div className="absolute z-10" style={{ left: etiquetaEn.x, top: etiquetaEn.y, width: 'max-content', ...ancla }}>
          <div
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 ring-1 transition-colors ${
              toca ? 'bg-amber-300/20 shadow-[0_0_18px_rgba(252,211,77,.35)] ring-amber-300/80' : o.fuera ? 'bg-black/40 opacity-50 ring-white/10' : 'bg-black/45 ring-white/15'
            }`}
          >
            <EtiquetaJugador
              compacta
              sitio={a}
              nombre={nombre(a)}
              extra={o.fuera ? 'fuera' : suPuesto ? `${suPuesto}.º` : `${o.cartas} ${o.cartas === 1 ? 'carta' : 'cartas'}`}
              leToca={toca}
            />
            {o.cantado && !o.fuera && !suPuesto && insignia}
            {pulso && <span className="rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-white/85">✓ pulsado</span>}
          </div>
        </div>
      </div>
    )
  }

  // ─── El centro: el mazo, el montón y el color; la carta que llega sale de quien la echa ───
  const tono = TONOS[p.color]
  const llegaLaDeArriba = u && u.que === 'echa' && u.carta?.id === p.arriba.id
  const desdeDondeLlega = (): { x: number; y: number } => {
    if (!u) return { x: 0, y: 0 }
    if (u.j === yo) return { x: 0, y: H - manoH / 2 - cy }
    const q = enAnillo(u.j)
    return { x: q.x - cx, y: q.y - cy }
  }
  const llega = llegaLaDeArriba ? desdeDondeLlega() : null
  const mesaW = centro * 3 + 130
  const mesaH = Math.round(centro * 1.5) + 96
  const flecha = p.sentido === 1 ? '↻' : '↺'
  const centroJSX = (
    <div className="absolute" style={{ left: cx - mesaW / 2, top: cy - mesaH / 2, width: mesaW, height: mesaH }}>
      <div className="absolute inset-0 rounded-[50%] bg-black/35 ring-2 ring-white/10" style={{ boxShadow: 'inset 0 6px 30px rgba(0,0,0,.45)' }} />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5">
        {vivos > 2 && p.ganador === null && p.siguiente !== null && (
          <div className="flex items-center gap-1 text-[11px] text-white/60">
            <motion.span key={p.sentido} initial={{ rotate: -180, scale: 1.6 }} animate={{ rotate: 0, scale: 1 }} className="inline-block text-sm text-white/85">
              {flecha}
            </motion.span>
            después {p.siguiente === yo ? 'te toca a ti' : `juega ${nombre(p.siguiente)}`}
          </div>
        )}
        <div className="flex items-center justify-center gap-5">
          <button
            type="button"
            disabled={!p.puedoRobar || enviando}
            onClick={() => void hacer({ accion: 'robar' })}
            className="group relative disabled:cursor-default"
            title={p.puedoRobar ? (p.acumulado ? `Chúpate ${p.acumulado}` : 'Robar una') : 'El mazo'}
          >
            {[2, 1].map((k) => (
              <div key={k} className="absolute" style={{ top: -k * 2, left: k * 2 }}>
                <Naipe bocaAbajo ancho={centro} />
              </div>
            ))}
            <motion.div animate={p.puedoRobar ? { y: [0, -5, 0] } : { y: 0 }} transition={{ repeat: p.puedoRobar ? Infinity : 0, duration: 1.4 }} className="relative">
              <Naipe bocaAbajo ancho={centro} luz={p.puedoRobar ? (p.acumulado ? 'rgba(248,113,113,.9)' : 'rgba(252,211,77,.85)') : undefined} />
            </motion.div>
            <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">{p.enMazo}</span>
          </button>

          <div className="relative" style={{ width: centro, height: Math.round(centro * 1.5) }}>
            {p.debajo.map((c) => (
              <div key={`${c.id}-d`} className="absolute inset-0" style={{ transform: `rotate(${giroDe(c.id)}deg)` }}>
                <CartaPumba carta={c} ancho={centro} />
              </div>
            ))}
            <motion.div
              key={p.arriba.id}
              className="absolute inset-0 z-[5]"
              initial={llega ? { x: llega.x, y: llega.y, scale: u?.j === yo ? 1.1 : 0.7, rotate: giroDe(p.arriba.id) + (u?.j === yo ? -8 : 25), opacity: 0.5 } : false}
              animate={{ x: 0, y: 0, scale: 1, rotate: giroDe(p.arriba.id), opacity: 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            >
              <CartaPumba carta={p.arriba} ancho={centro} pedido={esComodin(p.arriba) ? p.color : null} />
            </motion.div>
            <AnimatePresence>
              {p.acumulado > 0 && (
                <motion.span
                  key={p.acumulado}
                  initial={{ scale: 0 }}
                  animate={{ scale: [1.4, 1] }}
                  exit={{ scale: 0 }}
                  className="absolute -right-3 -top-3 z-10 grid h-10 w-10 place-items-center rounded-full bg-red-500 text-sm font-black text-white shadow-lg ring-2 ring-white/80"
                >
                  +{p.acumulado}
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          <motion.div
            key={p.color}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 22 }}
            className="flex flex-col items-center gap-1 rounded-2xl px-2.5 py-2"
            style={{ background: `linear-gradient(160deg, ${tono.claro}, ${tono.base} 55%, ${tono.oscuro})`, boxShadow: `0 0 0 2px rgba(255,255,255,.75), 0 0 26px ${tono.base}AA` }}
            title="El color que manda"
          >
            <FormaDeColor color={p.color} tam={Math.round(centro * 0.32)} relleno="#fff" />
            <span className="text-[10px] font-black uppercase tracking-wide text-white">{tono.nombre}</span>
          </motion.div>
        </div>
        <div className="flex max-w-full flex-col items-center px-6 text-center">
          {ultimaTexto && (
            <motion.div key={ultimaTexto + p.jugadas} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="max-w-full truncate text-[11px] text-white/70">
              {ultimaTexto}
            </motion.div>
          )}
          <div className={`max-w-full truncate text-sm font-semibold ${meToca ? 'text-amber-200' : 'text-white'}`}>{queHacer}</div>
        </div>
      </div>
    </div>
  )

  // ─── Tu mano, abajo ───
  const anchoMano = Math.max(w, Math.min(W * (ap.si ? 0.56 : 0.52), 820))
  const paso = (k: number, ww: number, caben: number) => (k <= 1 ? 0 : Math.min(ww * 0.78, (caben - ww - 8) / (k - 1)))
  const pasoMio = paso(p.miMano.length, w, anchoMano)
  const margenMio = (anchoMano - (w + pasoMio * Math.max(0, p.miMano.length - 1))) / 2
  const abanico = (
    <div className="absolute isolate" {...mano.contenedor} style={{ left: cx - anchoMano / 2, top: H - manoH, height: manoH, width: anchoMano, ...mano.contenedor.style }}>
      <AnimatePresence initial={false}>
        {p.miMano.map((c, i) => {
          const vale = jugables.has(i)
          const giro = (i - (p.miMano.length - 1) / 2) * (p.miMano.length > 8 ? 2 : 4)
          const esRobada = p.robada !== null && p.robada.id === c.id
          return (
            <motion.div
              key={c.id}
              className="absolute left-0 top-[18px]"
              initial={{ x: margenMio + i * pasoMio, y: -150, rotate: giro, opacity: 0 }}
              animate={{ x: margenMio + i * pasoMio, y: (vale ? -12 : 0) + Math.abs(giro) * 0.8, rotate: giro, opacity: 1 }}
              exit={{ y: -170, opacity: 0, scale: 0.9, transition: { duration: 0.16 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              style={{ zIndex: mano.sobre === i ? 100 : i }}
            >
              <button
                type="button"
                data-mano={i}
                onClick={() => tocarCarta(c, i)}
                aria-disabled={!vale || enviando}
                className={`block rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${vale ? 'cursor-pointer' : 'cursor-default'}`}
                style={mano.levantar(i, altoCarta, vale)}
              >
                <CartaPumba carta={c} ancho={w} apagada={meToca && !vale} luz={esRobada ? 'rgba(96,165,250,.9)' : vale ? 'rgba(252,211,77,.8)' : undefined} />
              </button>
            </motion.div>
          )
        })}
      </AnimatePresence>
      {miPuesto && p.ganador === null && (
        <div className="absolute inset-0 grid place-items-center">
          <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex flex-col items-center rounded-2xl bg-black/60 px-5 py-2.5 text-center ring-1 ring-amber-300/50">
            <span className="text-3xl leading-none">{medalla(miPuesto)}</span>
            <span className="mt-1 text-sm font-bold text-amber-200">{miPuesto === 1 ? '¡Has ganado!' : `¡Has acabado ${miPuesto}.º!`}</span>
            <span className="text-xs text-white/70">Los demás siguen por los puestos</span>
          </motion.div>
        </div>
      )}
    </div>
  )
  const anchoLado = Math.max(120, cx - anchoMano / 2 - 16)
  const miEtiqueta = (
    <div className="absolute z-10 flex flex-col items-start gap-1.5" style={{ left: 8, bottom: 10, maxWidth: anchoLado }}>
      {p.cantado[yo] && !miPuesto && insignia}
      <div className={`rounded-full px-2.5 py-1 ring-1 ${meToca ? 'bg-amber-300/20 ring-amber-300/80' : 'bg-black/45 ring-white/15'}`}>
        <EtiquetaJugador compacta={ap.si} nombre={`${nombre(yo)} (tú)`} extra={`${p.miMano.length} ${p.miMano.length === 1 ? 'carta' : 'cartas'}`} leToca={meToca} soyYo />
      </div>
    </div>
  )
  const botones = (
    <div className="absolute z-10 flex flex-col items-end gap-2" style={{ right: 8, bottom: 10, maxWidth: anchoLado }}>
      <AnimatePresence>
        {cantarEnMiTurno && (
          <motion.button
            key="cantar"
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0, opacity: 0, transition: { duration: 0.12 } }}
            type="button"
            onClick={pulsarPumba}
            className="flex flex-col items-center rounded-2xl bg-amber-300 px-4 py-1.5 font-black text-black shadow-[0_0_24px_rgba(252,211,77,.7)] ring-4 ring-amber-200/40"
            title="Cántalo antes de echar la penúltima y no habrá carrera (barra espaciadora)"
          >
            <span className="text-sm">¡PUMBA!</span>
            <span className="text-[10px] font-semibold opacity-70">cántalo antes de echar</span>
          </motion.button>
        )}
      </AnimatePresence>
      <div className="flex flex-wrap justify-end gap-2">
        {p.puedoPasar && (
          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            disabled={enviando}
            onClick={() => void hacer({ accion: 'pasar' })}
            className="rounded-xl bg-white/90 px-4 py-2 text-sm font-semibold text-black shadow hover:bg-white disabled:opacity-50"
          >
            Pasar
          </motion.button>
        )}
        {p.puedoRobar && (
          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            disabled={enviando}
            onClick={() => void hacer({ accion: 'robar' })}
            className={`rounded-xl px-4 py-2 text-sm font-semibold shadow disabled:opacity-50 ${p.acumulado ? 'bg-red-500 text-white' : 'bg-white/90 text-black hover:bg-white'}`}
          >
            {p.acumulado ? `Chúpate ${p.acumulado}` : 'Robar'}
          </motion.button>
        )}
      </div>
    </div>
  )

  // ─── El botón de la carrera: grande, en el mismo sitio para todos, justo encima de tu mano ───
  const tamBoton = Math.round(Math.max(92, Math.min(150, w * 1.45)))
  const botonCarrera = (
    <AnimatePresence>
      {carrera && p.ganador === null && (enCarrera || yaPulse) && (
        <motion.div
          key={`carrera-${carrera.n}`}
          className="absolute z-30 flex flex-col items-center"
          style={{ left: cx - tamBoton / 2, top: H - manoH - tamBoton * 0.72 }}
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.6, opacity: 0, transition: { duration: 0.15 } }}
          transition={{ type: 'spring', stiffness: 600, damping: 22 }}
        >
          {enCarrera ? (
            <button
              type="button"
              onPointerDown={(ev) => {
                // Al apoyar el dedo o el ratón, no al soltar: cada milisegundo cuenta
                ev.preventDefault()
                pulsarPumba()
              }}
              className="grid place-items-center rounded-full bg-gradient-to-b from-amber-200 to-amber-400 text-black shadow-[0_0_40px_rgba(252,211,77,.85)] ring-[6px] ring-amber-100/50"
              style={{ width: tamBoton, height: tamBoton, touchAction: 'none' }}
            >
              <span className="flex flex-col items-center leading-none">
                <span className="font-black tracking-tight" style={{ fontSize: Math.round(tamBoton * 0.2) }}>
                  ¡PUMBA!
                </span>
                <span className="mt-1 max-w-[90%] text-center font-bold opacity-75" style={{ fontSize: Math.max(10, Math.round(tamBoton * 0.085)) }}>
                  {carrera.de === yo ? '¡Sálvate!' : `¡Pilla a ${nombre(carrera.de)}!`}
                </span>
              </span>
            </button>
          ) : (
            <div className="grid place-items-center rounded-full bg-black/70 text-center text-white ring-2 ring-white/25" style={{ width: tamBoton, height: tamBoton }}>
              <span className="flex flex-col items-center leading-tight">
                <span className="text-sm font-black text-amber-300">¡Pulsado!</span>
                {miPulso?.n === carrera.n && <span className="text-lg font-black tabular-nums">{segundos(Math.max(120, miPulso.t))}</span>}
                <span className="text-[10px] text-white/60">esperando a los demás…</span>
              </span>
            </div>
          )}
          {!ap.si && <span className="mt-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white/80">o la barra espaciadora</span>}
        </motion.div>
      )}
    </AnimatePresence>
  )

  const elegirColor = (
    <AnimatePresence>
      {comodin && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          className="absolute inset-0 z-50 grid place-items-center bg-black/55"
          onClick={() => setComodin(null)}
        >
          <motion.div
            initial={{ scale: 0.85, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 480, damping: 30 }}
            className="flex flex-col items-center gap-3 rounded-2xl bg-[#15132A]/95 p-5 shadow-2xl ring-1 ring-white/10"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <CartaPumba carta={comodin} ancho={44} />
              <div className="text-sm font-semibold text-white">{comodin.valor === 'mas4' ? 'Chúpate 4: ¿qué color pides?' : '¿Qué color pides?'}</div>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {COLORES.map((color) => {
                const t = TONOS[color]
                const tengo = p.miMano.filter((x) => x.color === color).length
                return (
                  <motion.button
                    key={color}
                    whileHover={{ scale: 1.07, y: -3 }}
                    whileTap={{ scale: 0.94 }}
                    type="button"
                    onClick={() => {
                      echar(comodin, color)
                      setComodin(null)
                    }}
                    className="flex w-[72px] flex-col items-center gap-1 rounded-xl px-2 py-3 text-white"
                    style={{ background: `linear-gradient(160deg, ${t.claro}, ${t.base} 55%, ${t.oscuro})`, boxShadow: `0 6px 18px ${t.base}66` }}
                  >
                    <FormaDeColor color={color} tam={30} relleno="#fff" />
                    <span className="text-[12px] font-black">{t.nombre}</span>
                    <span className="text-[10px] font-semibold opacity-85">tienes {tengo}</span>
                  </motion.button>
                )
              })}
            </div>
            <button type="button" onClick={() => setComodin(null)} className="text-xs text-white/60 hover:text-white">
              Cancelar
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )

  return (
    <div ref={caja} className="relative overflow-hidden rounded-xl" style={{ height: H, width: ap.si || esc ? W : '100%' }}>
      {zonas}
      {rayas}
      {centroJSX}
      {ordenSitios.map(sitioDeOtro)}
      {abanico}
      {miEtiqueta}
      {botones}
      {botonCarrera}
      <Gritos p={p} nombres={nombres} yo={yo} />
      {elegirColor}
    </div>
  )
}

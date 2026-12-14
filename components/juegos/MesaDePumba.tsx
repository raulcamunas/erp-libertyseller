'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { chupa, COLORES, esComodin, type Carta, type Color, type VistaPumba } from '@/lib/juegos/pumba'
import { CartaPumba, FormaDeColor, TONOS } from './CartaPumba'
import { useAncho } from './efectos'
import { EtiquetaJugador, MarcoDeJuego } from './MarcoDeJuego'
import { useManoViva } from './mano'
import { Naipe } from './Naipe'
import { useApaisado } from './pantalla'
import { sonar } from './sonidos'
import { useMesa } from './useMesa'

/**
 * LA MESA DEL PUMBA (cartas de colores, mano a mano; desde el 12 dic 2026). Las reglas en lib/juegos/pumba.ts: se echa carta del mismo color o
 * número; «Chúpate 2» y «Chúpate 4» hacen robar (y se acumulan si se contesta), «Salta» y «Vuelta» te dejan volver a tirar, los comodines cambian el
 * color y con la penúltima hay que cantar ¡Pumba! o te pillan y robas dos.
 *
 * Rápido en el móvil: la mano se mueve solo con transformaciones (nada de `left`, filtros ni `layoutId`), se levanta al pasar el dedo y la carta que
 * echas cae en el montón al momento, sin esperar al servidor.
 */

/** Un tapete neutro, oscuro: las cartas de colores destacan encima */
const TAPETE_PUMBA = 'radial-gradient(120% 90% at 50% 28%, #2E2850 0%, #1D1936 52%, #0D0B1C 100%)'

/** Un giro pequeño y fijo para cada carta del montón (el mismo arriba que debajo: no salta al taparla) */
const giroDe = (id: string) => {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return (Math.abs(h) % 19) - 9
}

const DE_PORTADA: Carta[] = [
  { id: 'p1', color: 'rojo', valor: 7 },
  { id: 'p2', color: 'azul', valor: 'mas2' },
  { id: 'p3', color: 'verde', valor: 'salta' },
  { id: 'p4', color: 'amarillo', valor: 'vuelta' },
  { id: 'p5', color: null, valor: 'mas4' },
]

export function MesaDePumba() {
  const mesa = useMesa<VistaPumba>('pumba')
  return (
    <MarcoDeJuego
      juego="pumba"
      mesa={mesa}
      tapete={TAPETE_PUMBA}
      reglas={<ReglasDelPumba />}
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
      finalExtra={(p) =>
        (p.ganador === p.yo ? (p.manoDelOtro ?? []) : p.miMano).length > 0 ? (
          <div className="flex flex-col items-center gap-2">
            <div className="text-xs text-white/60">{p.ganador === p.yo ? 'Lo que le quedaba' : 'Lo que te quedaba'}</div>
            <div className="flex flex-wrap justify-center -space-x-4">
              {(p.ganador === p.yo ? (p.manoDelOtro ?? []) : p.miMano).map((c) => (
                <CartaPumba key={c.id} carta={c} ancho={42} />
              ))}
            </div>
          </div>
        ) : null
      }
    >
      {(p) => <Tapete p={p} nombres={(mesa.e?.nombres ?? ['', '']) as [string, string]} enviando={mesa.enviando} hacer={mesa.hacer} />}
    </MarcoDeJuego>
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
        {mini({ id: 'r1', color: 'rojo', valor: 'mas2' })} <b>Chúpate 2</b>: el otro roba dos, salvo que conteste con otro Chúpate 2 o con un Chúpate 4 (y se acumulan).{' '}
        {mini({ id: 'r2', color: null, valor: 'mas4' })} <b>Chúpate 4</b>: roba cuatro y eliges el color; solo se contesta con otro Chúpate 4.
      </p>
      <p>
        {mini({ id: 'r3', color: 'azul', valor: 'salta' })} <b>Salta</b> y {mini({ id: 'r4', color: 'verde', valor: 'vuelta' })} <b>Vuelta</b>: a dos jugadores, el otro se queda sin turno y vuelves a
        tirar. {mini({ id: 'r5', color: null, valor: 'color' })} <b>Cambio de color</b>: se echa sobre lo que sea y eliges el color que sigue.
      </p>
      <p>
        Cuando te quedan dos cartas, antes de echar la penúltima pulsa <b>¡Pumba!</b>. Si te quedas con una sin cantarlo y el otro te pilla antes de jugar, robas dos. Si te acuerdas tarde, aún puedes
        cantarlo mientras no te pille.
      </p>
    </>
  )
}

/** El grito: ¡PUMBA!, ¡Pillado! o ¡+4! en grande, un momento */
function Grito({ ultima, yo, nombres, acumulado }: { ultima: VistaPumba['ultima']; yo: number; nombres: [string, string]; acumulado: number }) {
  const [grito, setGrito] = useState<{ k: number; texto: string; sub: string; color?: string } | null>(null)
  const previa = useRef<string | null>(null)
  useEffect(() => {
    const clave = ultima ? JSON.stringify(ultima) : null
    const antes = previa.current
    previa.current = clave
    if (antes === null || !ultima || antes === clave) return
    if (ultima.que === 'canta') {
      sonar('pumba')
      setGrito({ k: Date.now(), texto: '¡PUMBA!', sub: ultima.j === yo ? 'Has cantado' : `Canta ${nombres[ultima.j]}` })
    } else if (ultima.que === 'caza') {
      sonar('comer')
      setGrito({ k: Date.now(), texto: '¡PILLADO!', sub: ultima.j === yo ? `${nombres[ultima.j === 0 ? 1 : 0]} roba ${ultima.n ?? 2}` : `No has cantado: robas ${ultima.n ?? 2}` })
    } else if (ultima.que === 'echa' && ultima.carta && chupa(ultima.carta) && ultima.j !== yo) {
      sonar('comer')
      setGrito({ k: Date.now(), texto: `+${acumulado || chupa(ultima.carta)}`, sub: `Contesta o chúpate ${acumulado || chupa(ultima.carta)}`, color: '#FCA5A5' })
    } else sonar('carta')
  }, [ultima, yo, nombres, acumulado])
  useEffect(() => {
    if (!grito) return
    const t = setTimeout(() => setGrito(null), 1500)
    return () => clearTimeout(t)
  }, [grito])
  return (
    <AnimatePresence>
      {grito && (
        <motion.div key={grito.k} className="pointer-events-none absolute inset-0 z-20 grid place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            initial={{ scale: 0.2, rotate: -14 }}
            animate={{ scale: [0.2, 1.25, 1], rotate: [-14, 6, -3] }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="flex flex-col items-center"
          >
            <span className="text-5xl font-black tracking-tight drop-shadow-[0_6px_0_rgba(0,0,0,.45)] sm:text-7xl" style={{ color: grito.color ?? '#FCD34D' }}>
              {grito.texto}
            </span>
            <span className="mt-1 rounded-full bg-black/55 px-3 py-1 text-sm font-semibold text-white">{grito.sub}</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Echar una carta ya, sin esperar al servidor: sale de la mano y cae en el montón (el servidor contesta lo mismo un momento después) */
function preverPumba(c: Carta, color?: Color) {
  return (v: VistaPumba): VistaPumba => {
    const resto = v.miMano.filter((x) => x.id !== c.id)
    if (resto.length === v.miMano.length) return v
    const otraVez = c.valor === 'salta' || c.valor === 'vuelta'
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
      puedoCantar: resto.length === 1 && !v.cantado[v.yo],
      turno: resto.length === 0 ? null : otraVez ? v.yo : v.yo === 0 ? 1 : 0,
      ultima: { j: v.yo, que: 'echa', carta: c, color },
      jugadas: v.jugadas + 1,
    }
  }
}

/** Cantar ¡Pumba! ya: el botón se va y sale el grito sin esperar al servidor (que contesta lo mismo; si llega tarde porque ya te han pillado, se deshace) */
function preverCanto(v: VistaPumba): VistaPumba {
  if (!v.puedoCantar) return v
  const cantado = [...v.cantado] as VistaPumba['cantado']
  if (v.sinCantar !== v.yo) cantado[v.yo] = true
  return { ...v, puedoCantar: false, cantado, sinCantar: v.sinCantar === v.yo ? null : v.sinCantar, ultima: { j: v.yo, que: 'canta' }, jugadas: v.jugadas + 1 }
}

function Tapete({
  p,
  nombres,
  enviando,
  hacer,
}: {
  p: VistaPumba
  nombres: [string, string]
  enviando: boolean
  hacer: (c: Record<string, unknown>, prever?: (v: VistaPumba) => VistaPumba) => Promise<boolean>
}) {
  const caja = useRef<HTMLDivElement>(null)
  const anchoMedido = useAncho(caja)
  const ap = useApaisado()
  // En el móvil tumbado, a la derecha va una columna con los botones: el abanico cabe en lo que queda
  const q = (n: number) => Math.round(n * Math.min(1.2, ap.alto / 378))
  const ancho = ap.si ? ap.ancho - q(150) - 12 : anchoMedido
  const yo = p.yo
  const el = yo === 0 ? 1 : 0
  const meToca = p.turno === yo
  const [comodin, setComodin] = useState<Carta | null>(null)
  useEffect(() => setComodin(null), [p.turno, p.miMano.length])
  const mano = useManoViva()

  // Tamaños: la mano en abanico cabe en el ancho
  const w = ap.si ? q(60) : Math.max(54, Math.min(84, Math.floor(ancho * 0.15)))
  const alto = Math.round(w * 1.5)
  const centro = ap.si ? q(64) : Math.max(64, Math.min(96, Math.floor(ancho * 0.2)))
  const anchoMano = Math.max(w, Math.min(ancho, 760))
  const paso = (n: number, ww: number, caben: number) => (n <= 1 ? 0 : Math.min(ww * 0.78, (caben - ww - 8) / (n - 1)))
  const pasoMio = paso(p.miMano.length, w, anchoMano)
  const margenMio = (anchoMano - (w + pasoMio * Math.max(0, p.miMano.length - 1))) / 2
  const wSuyo = ap.si ? q(42) : Math.round(w * 0.62)
  const anchoSuyo = Math.max(wSuyo, Math.min(ancho * 0.7, 520))
  const pasoSuyo = paso(p.cartasDelOtro, wSuyo, anchoSuyo) * 0.7
  const margenSuyo = (anchoSuyo - (wSuyo + pasoSuyo * Math.max(0, p.cartasDelOtro - 1))) / 2

  const jugables = new Set(p.jugables)
  const echar = (c: Carta, color?: Color) => void hacer({ accion: 'echar', carta: c.id, ...(color ? { color } : {}) }, preverPumba(c, color))
  const pulsar = (c: Carta, i: number) => {
    if (!jugables.has(i) || enviando) return
    if (esComodin(c)) setComodin(c)
    else echar(c)
  }

  const u = p.ultima
  const quien = (j: number) => (j === yo ? 'Has' : `${nombres[j]} ha`)
  const textoCarta = (c: Carta, j: number, color?: Color) =>
    c.valor === 'color'
      ? `un cambio de color: pide ${color ?? p.color}`
      : c.valor === 'mas4'
        ? `un Chúpate 4 y pide ${color ?? p.color}`
        : c.valor === 'mas2'
          ? `un Chúpate 2${p.acumulado > 2 ? `: +${p.acumulado} acumuladas` : ''}`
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
            ? `${u.j === yo ? 'Has cantado' : `${nombres[u.j]} canta`} ¡Pumba!`
            : `${u.j === yo ? 'Has pillado' : `${nombres[u.j]} te ha pillado`}: +${u.n ?? 2}`

  const queHacer =
    p.ganador !== null
      ? ''
      : !meToca
        ? `Le toca a ${nombres[el]}`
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

  const tono = TONOS[p.color]
  const susCartas = (
    <div className="relative" style={{ height: Math.round(wSuyo * 1.5) + 8, width: anchoSuyo }}>
      <AnimatePresence initial={false}>
        {Array.from({ length: p.cartasDelOtro }, (_, i) => {
          const giro = (i - (p.cartasDelOtro - 1) / 2) * 3
          return (
            <motion.div
              key={i}
              className="absolute left-0 top-0"
              initial={{ x: margenSuyo + i * pasoSuyo, y: 60, opacity: 0 }}
              animate={{ x: margenSuyo + i * pasoSuyo, y: Math.abs(giro) * 0.6, rotate: -giro, opacity: 1 }}
              exit={{ y: 120, opacity: 0, scale: 0.8, transition: { duration: 0.2 } }}
              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            >
              <Naipe bocaAbajo ancho={wSuyo} de="suyo" />
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
  const cazar = (
    <AnimatePresence>
      {p.puedoCazar && (
        // El latido va dentro: con `repeat: Infinity` en el mismo elemento que sale, la salida no acababa nunca y el botón se quedaba ahí
        <motion.button
          key="cazar"
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.5, opacity: 0, transition: { duration: 0.15 } }}
          type="button"
          disabled={enviando}
          onClick={() => void hacer({ accion: 'cazar' })}
          className="rounded-full bg-red-500 px-5 py-2 text-sm font-black uppercase tracking-wide text-white shadow-[0_0_24px_rgba(239,68,68,.6)] disabled:opacity-60"
        >
          <motion.span className="block" animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 0.8 }}>
            ¡Pillado! No ha cantado
          </motion.span>
        </motion.button>
      )}
    </AnimatePresence>
  )
  const llegaLaDeArriba = u && u.que === 'echa' && u.carta?.id === p.arriba.id
  const centroJSX = (
    <>
      <div className="flex items-center justify-center gap-6 sm:gap-10">
        <button
          type="button"
          disabled={!p.puedoRobar || enviando}
          onClick={() => void hacer({ accion: 'robar' })}
          className="group relative disabled:cursor-default"
          title={p.puedoRobar ? (p.acumulado ? `Chúpate ${p.acumulado}` : 'Robar una') : 'El mazo'}
        >
          {[2, 1, 0].map((k) => (
            <div key={k} className="absolute" style={{ top: -k * 2, left: k * 2 }}>
              <Naipe bocaAbajo ancho={centro} />
            </div>
          ))}
          <motion.div animate={p.puedoRobar ? { y: [0, -5, 0] } : { y: 0 }} transition={{ repeat: p.puedoRobar ? Infinity : 0, duration: 1.4 }} className="relative">
            <Naipe bocaAbajo ancho={centro} luz={p.puedoRobar ? (p.acumulado ? 'rgba(248,113,113,.9)' : 'rgba(252,211,77,.85)') : undefined} />
          </motion.div>
          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">{p.enMazo}</span>
        </button>

        <div className="relative" style={{ width: centro, height: Math.round(centro * 1.5) }}>
          {p.debajo.map((c) => (
            <div key={`${c.id}-d`} className="absolute inset-0" style={{ transform: `rotate(${giroDe(c.id)}deg)` }}>
              <CartaPumba carta={c} ancho={centro} />
            </div>
          ))}
          <motion.div
            key={p.arriba.id}
            className="absolute inset-0"
            initial={
              llegaLaDeArriba ? (u.j === yo ? { y: 150, scale: 1.12, rotate: giroDe(p.arriba.id) - 8, opacity: 0.4 } : { y: -170, scale: 1.05, rotate: giroDe(p.arriba.id) + 25, opacity: 0 }) : false
            }
            animate={{ y: 0, scale: 1, rotate: giroDe(p.arriba.id), opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 30 }}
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
          className="flex flex-col items-center gap-1 rounded-2xl px-3 py-2"
          style={{ background: `linear-gradient(160deg, ${tono.claro}, ${tono.base} 55%, ${tono.oscuro})`, boxShadow: `0 0 0 2px rgba(255,255,255,.75), 0 0 26px ${tono.base}AA` }}
          title="El color que manda"
        >
          <FormaDeColor color={p.color} tam={ap.si ? q(24) : 28} relleno="#fff" />
          <span className="text-[10px] font-black uppercase tracking-wide text-white">{tono.nombre}</span>
        </motion.div>
      </div>
      <div className="flex min-h-[40px] flex-col items-center text-center">
        {ultimaTexto && (
          <motion.div key={ultimaTexto + p.jugadas} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="text-xs text-white/70">
            {ultimaTexto}
          </motion.div>
        )}
        <div className={`text-sm font-semibold ${meToca ? 'text-amber-200' : 'text-white'}`}>{queHacer}</div>
      </div>
    </>
  )
  const abanico = (
    <div className="relative isolate mx-auto" {...mano.contenedor} style={{ height: alto + 22, width: anchoMano, ...mano.contenedor.style }}>
      <AnimatePresence initial={false}>
        {p.miMano.map((c, i) => {
          const vale = jugables.has(i)
          const giro = (i - (p.miMano.length - 1) / 2) * (p.miMano.length > 8 ? 2 : 4)
          const esRobada = p.robada !== null && p.robada.id === c.id
          return (
            <motion.div
              key={c.id}
              className="absolute left-0 top-[14px]"
              initial={{ x: margenMio + i * pasoMio, y: -150, rotate: giro, opacity: 0 }}
              animate={{ x: margenMio + i * pasoMio, y: (vale ? -12 : 0) + Math.abs(giro) * 0.8, rotate: giro, opacity: 1 }}
              exit={{ y: -170, opacity: 0, scale: 0.9, transition: { duration: 0.16 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              style={{ zIndex: mano.sobre === i ? 100 : i }}
            >
              <button
                type="button"
                data-mano={i}
                onClick={() => pulsar(c, i)}
                aria-disabled={!vale || enviando}
                className={`block rounded-[10px] outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${vale ? 'cursor-pointer' : 'cursor-default'}`}
                style={mano.levantar(i, alto, vale)}
              >
                <CartaPumba carta={c} ancho={w} apagada={meToca && !vale} luz={esRobada ? 'rgba(96,165,250,.9)' : vale ? 'rgba(252,211,77,.8)' : undefined} />
              </button>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
  const botones = (
    <>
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
      <AnimatePresence>
        {p.puedoCantar && (
          // Raúl, 14 dic 2026: «el botón de pumba sale muchas veces como bugueado». El latido infinito estaba en el mismo botón que sale, así que su
          // salida no acababa nunca: se quedaba en pantalla encogiéndose sin parar, y al pulsarlo (ya cantado o pillado) daba error. Ahora late lo de
          // dentro, sale en 0,15 s y desaparece al momento al pulsarlo (sin esperar al servidor)
          <motion.button
            key="pumba"
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            exit={{ scale: 0, opacity: 0, transition: { duration: 0.15 } }}
            type="button"
            disabled={enviando}
            onClick={() => void hacer({ accion: 'pumba' }, preverCanto)}
            className="grid h-14 w-14 place-items-center rounded-full bg-amber-300 text-[13px] font-black text-black shadow-[0_0_24px_rgba(252,211,77,.7)] ring-4 ring-amber-200/40 disabled:opacity-70"
          >
            <motion.span animate={{ scale: [1, 1.1, 1] }} transition={{ repeat: Infinity, duration: 0.9 }}>
              ¡PUMBA!
            </motion.span>
          </motion.button>
        )}
      </AnimatePresence>
    </>
  )
  const elegirColor = (
    <AnimatePresence>
      {comodin && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          className="absolute inset-0 z-30 grid place-items-center bg-black/55"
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

  // EN EL MÓVIL TUMBADO: el juego a la izquierda y una columna a la derecha con quién es quién y los botones
  if (ap.si)
    return (
      <div className="relative flex h-full w-full gap-3">
        <Grito ultima={p.ultima} yo={yo} nombres={nombres} acumulado={p.acumulado} />
        <div className="flex min-w-0 flex-1 flex-col items-center justify-between">
          {susCartas}
          <div className="flex flex-col items-center gap-2">{centroJSX}</div>
          {abanico}
        </div>
        <div className="flex shrink-0 flex-col items-end justify-between gap-2 py-1 pr-1.5" style={{ width: q(150) }}>
          <div className="flex flex-col items-end gap-2">
            <div className="flex items-center gap-1.5">
              <EtiquetaJugador nombre={nombres[el]} extra={`${p.cartasDelOtro} ${p.cartasDelOtro === 1 ? 'carta' : 'cartas'}`} leToca={p.turno === el} />
              {p.cantado[el] && <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-black text-black">¡PUMBA!</span>}
            </div>
            {cazar}
          </div>
          <div className="flex flex-col items-end gap-2">
            <div className="flex flex-col items-end gap-2">{botones}</div>
            <div className="flex items-center gap-1.5">
              {p.cantado[yo] && <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-black text-black">¡PUMBA!</span>}
              <EtiquetaJugador nombre={`${nombres[yo]} (tú)`} extra={`${p.miMano.length} ${p.miMano.length === 1 ? 'carta' : 'cartas'}`} leToca={meToca} soyYo />
            </div>
          </div>
        </div>
        {elegirColor}
      </div>
    )

  return (
    <div ref={caja} className="relative flex min-h-[540px] flex-col justify-between gap-3 sm:min-h-[560px]">
      <Grito ultima={p.ultima} yo={yo} nombres={nombres} acumulado={p.acumulado} />

      {/* El otro: sus cartas boca abajo */}
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-center gap-2">
          <EtiquetaJugador nombre={nombres[el]} extra={`${p.cartasDelOtro} ${p.cartasDelOtro === 1 ? 'carta' : 'cartas'}`} leToca={p.turno === el} />
          {p.cantado[el] && <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-black text-black">¡PUMBA!</span>}
        </div>
        {susCartas}
        {cazar}
      </div>

      {/* El centro: el mazo, el montón y el color que manda */}
      <div className="flex flex-col items-center gap-3">{centroJSX}</div>

      {/* Tú: tu mano en abanico */}
      <div className="flex flex-col items-center gap-2">
        {abanico}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <EtiquetaJugador nombre={`${nombres[yo]} (tú)`} extra={`${p.miMano.length} ${p.miMano.length === 1 ? 'carta' : 'cartas'}`} leToca={meToca} soyYo />
          {p.cantado[yo] && <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-black text-black">¡PUMBA!</span>}
        </div>
        <div className="flex min-h-[48px] flex-wrap items-center justify-center gap-2">{botones}</div>
      </div>

      {/* Elegir el color con un comodín */}
      {elegirColor}
    </div>
  )
}

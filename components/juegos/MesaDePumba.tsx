'use client'

import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { PALOS_P, type Carta, type Palo, type VistaPumba } from '@/lib/juegos/pumba'
import { useAncho } from './efectos'
import { EtiquetaJugador, MarcoDeJuego, TAPETE_ROJO } from './MarcoDeJuego'
import { useApaisado } from './pantalla'
import { Naipe, SimboloDePalo } from './Naipe'
import { sonar } from './sonidos'
import { useMesa } from './useMesa'

/**
 * LA MESA DEL PUMBA (baraja española, mano a mano). Las reglas en lib/juegos/pumba.ts: se echa carta del mismo palo o número; el 2 hace robar dos
 * (y se acumula), el as y el rey te dejan volver a tirar, la sota cambia el palo y con la penúltima hay que cantar ¡Pumba! o te pillan y robas dos.
 */

const id = (c: Carta) => `${c.palo}-${c.n}`
const NOMBRE_PALO: Record<Palo, string> = { oros: 'oros', copas: 'copas', espadas: 'espadas', bastos: 'bastos' }

export function MesaDePumba() {
  const mesa = useMesa<VistaPumba>('pumba')
  return (
    <MarcoDeJuego
      juego="pumba"
      mesa={mesa}
      tapete={TAPETE_ROJO}
      reglas={<ReglasDelPumba />}
      portada={
        <div className="flex flex-col items-center gap-3">
          <div className="flex -space-x-6">
            {[{ palo: 'oros', n: 2 } as Carta, { palo: 'copas', n: 1 } as Carta, { palo: 'espadas', n: 10 } as Carta, { palo: 'bastos', n: 12 } as Carta].map((c, i) => (
              <motion.div
                key={id(c)}
                initial={{ rotate: 0, y: 40, opacity: 0 }}
                animate={{ rotate: (i - 1.5) * 10, y: Math.abs(i - 1.5) * 7, opacity: 1 }}
                transition={{ delay: i * 0.08, type: 'spring', stiffness: 200, damping: 14 }}
              >
                <Naipe carta={c} ancho={72} />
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
            <div className="flex -space-x-4">
              {(p.ganador === p.yo ? (p.manoDelOtro ?? []) : p.miMano).map((c) => (
                <Naipe key={id(c)} carta={c} ancho={42} />
              ))}
            </div>
          </div>
        ) : null
      }
    >
      {(p) => <Tapete p={p} nombres={mesa.e?.nombres ?? ['', '']} enviando={mesa.enviando} hacer={mesa.hacer} />}
    </MarcoDeJuego>
  )
}

function ReglasDelPumba() {
  return (
    <>
      <p>
        <b>Siete cartas para cada uno.</b> En tu turno echas una carta del <b>mismo palo o del mismo número</b> que la de arriba. Si no puedes (o no quieres), robas una: si vale, puedes echarla; si
        no, pasas. Gana quien se queda antes sin cartas.
      </p>
      <p>
        <b>El 2</b>: el otro roba dos, salvo que conteste con otro 2 (y entonces se acumulan). <b>El as</b> salta al otro y <b>el rey</b> cambia el sentido: a dos, en los dos casos vuelves a tirar.{' '}
        <b>La sota</b> se echa sobre cualquier carta y eliges el palo que sigue.
      </p>
      <p>
        Cuando te quedan dos cartas, antes de echar la penúltima pulsa <b>¡Pumba!</b>. Si te quedas con una sin cantarlo y el otro te pilla antes de jugar, robas dos. Si te acuerdas tarde, aún puedes
        cantarlo mientras no te pille.
      </p>
    </>
  )
}

/** El grito: ¡PUMBA! o ¡Pillado! en grande, un momento */
function Grito({ ultima, yo, nombres }: { ultima: VistaPumba['ultima']; yo: number; nombres: [string, string] }) {
  const [grito, setGrito] = useState<{ k: number; texto: string; sub: string } | null>(null)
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
    } else sonar('carta')
  }, [ultima, yo, nombres])
  useEffect(() => {
    if (!grito) return
    const t = setTimeout(() => setGrito(null), 1700)
    return () => clearTimeout(t)
  }, [grito])
  return (
    <AnimatePresence>
      {grito && (
        <motion.div key={grito.k} className="pointer-events-none absolute inset-0 z-20 grid place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            initial={{ scale: 0.2, rotate: -14 }}
            animate={{ scale: [0.2, 1.25, 1], rotate: [-14, 6, -3] }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="flex flex-col items-center"
          >
            <span className="text-5xl font-black tracking-tight text-amber-300 drop-shadow-[0_6px_0_rgba(0,0,0,.45)] sm:text-7xl">{grito.texto}</span>
            <span className="mt-1 rounded-full bg-black/50 px-3 py-1 text-sm font-semibold text-white">{grito.sub}</span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Tapete({ p, nombres, enviando, hacer }: { p: VistaPumba; nombres: [string, string]; enviando: boolean; hacer: (c: Record<string, unknown>) => Promise<boolean> }) {
  const caja = useRef<HTMLDivElement>(null)
  const anchoMedido = useAncho(caja)
  const ap = useApaisado()
  // En el móvil tumbado, a la derecha va una columna con los botones: el abanico cabe en lo que queda
  const q = (n: number) => Math.round(n * Math.min(1.2, ap.alto / 378))
  const ancho = ap.si ? ap.ancho - q(150) - 12 : anchoMedido
  const yo = p.yo
  const el = yo === 0 ? 1 : 0
  const meToca = p.turno === yo
  const [sota, setSota] = useState<Carta | null>(null)
  useEffect(() => setSota(null), [p.turno, p.miMano.length])

  // Tamaños: la mano en abanico cabe en el ancho
  const w = ap.si ? q(60) : Math.max(54, Math.min(84, Math.floor(ancho * 0.15)))
  const centro = ap.si ? q(64) : Math.max(64, Math.min(96, Math.floor(ancho * 0.2)))
  const paso = (n: number, ww: number) => (n <= 1 ? 0 : Math.min(ww * 0.78, (Math.min(ancho, 760) - ww - 8) / (n - 1)))
  const pasoMio = paso(p.miMano.length, w)
  const wSuyo = ap.si ? q(42) : Math.round(w * 0.62)
  const pasoSuyo = paso(p.cartasDelOtro, wSuyo) * 0.7

  const jugables = new Set(p.jugables)
  const echar = (c: Carta, palo?: Palo) => void hacer({ accion: 'echar', carta: c, ...(palo ? { palo } : {}) })
  const pulsar = (c: Carta, i: number) => {
    if (!jugables.has(i) || enviando) return
    if (c.n === 10) setSota(c)
    else echar(c)
  }

  const u = p.ultima
  const quien = (j: number) => (j === yo ? 'Has' : `${nombres[j]} ha`)
  const ultimaTexto = !u
    ? null
    : u.que === 'echa' && u.carta
      ? `${quien(u.j)} echado ${u.carta.n === 10 ? `la sota y pide ${u.palo}` : u.carta.n === 1 ? 'el as: vuelve a tirar' : u.carta.n === 12 ? 'el rey: vuelve a tirar' : u.carta.n === 2 ? `un 2: ${p.acumulado ? `+${p.acumulado} acumuladas` : 'roba dos'}` : `el ${u.carta.n} de ${u.carta.palo}`}`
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
          ? `Echa un 2 o roba ${p.acumulado}`
          : p.robada
            ? jugables.size
              ? 'Echa la robada o pasa'
              : 'Pasa'
            : jugables.size
              ? 'Echa una carta o roba'
              : 'No tienes ninguna: roba'

  const susCartas = (
    <div className="relative flex justify-center" style={{ height: Math.round(wSuyo * 1.5) + 8, width: Math.max(wSuyo, wSuyo + pasoSuyo * (p.cartasDelOtro - 1)) }}>
      <AnimatePresence initial={false}>
        {Array.from({ length: p.cartasDelOtro }, (_, i) => {
          const giro = (i - (p.cartasDelOtro - 1) / 2) * 3
          return (
            <motion.div
              key={i}
              className="absolute top-0"
              initial={{ y: 60, opacity: 0 }}
              animate={{ left: i * pasoSuyo, y: Math.abs(giro) * 0.6, rotate: -giro, opacity: 1 }}
              exit={{ y: 120, opacity: 0, scale: 0.8 }}
              transition={{ type: 'spring', stiffness: 260, damping: 22 }}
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
        <motion.button
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: [1, 1.08, 1], opacity: 1 }}
          exit={{ scale: 0.5, opacity: 0 }}
          transition={{ scale: { repeat: Infinity, duration: 0.8 } }}
          type="button"
          disabled={enviando}
          onClick={() => void hacer({ accion: 'cazar' })}
          className="rounded-full bg-red-500 px-5 py-2 text-sm font-black uppercase tracking-wide text-white shadow-[0_0_24px_rgba(239,68,68,.6)] disabled:opacity-60"
        >
          ¡Pillado! No ha cantado
        </motion.button>
      )}
    </AnimatePresence>
  )
  const centroJSX = (
    <>
      <div className="flex items-center justify-center gap-6 sm:gap-10">
        <button
          type="button"
          disabled={!p.puedoRobar || enviando}
          onClick={() => void hacer({ accion: 'robar' })}
          className="group relative disabled:cursor-default"
          title={p.puedoRobar ? (p.acumulado ? `Robar ${p.acumulado}` : 'Robar una') : 'El mazo'}
        >
          {[2, 1, 0].map((k) => (
            <div key={k} className="absolute" style={{ top: -k * 2, left: k * 2 }}>
              <Naipe bocaAbajo ancho={centro} />
            </div>
          ))}
          <motion.div animate={p.puedoRobar ? { y: [0, -5, 0] } : { y: 0 }} transition={{ repeat: p.puedoRobar ? Infinity : 0, duration: 1.4 }} className="relative">
            <Naipe bocaAbajo ancho={centro} luz={p.puedoRobar ? 'rgba(252,211,77,.85)' : undefined} />
          </motion.div>
          <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">{p.enMazo}</span>
        </button>

        <div className="relative" style={{ width: centro, height: Math.round(centro * 1.5) }}>
          {p.debajo.map((c, i) => (
            <div key={`${id(c)}-d`} className="absolute inset-0" style={{ transform: `rotate(${((i * 37) % 24) - 12}deg)` }}>
              <Naipe carta={c} ancho={centro} />
            </div>
          ))}
          <motion.div
            key={id(p.arriba)}
            layoutId={`pumba-${id(p.arriba)}`}
            className="absolute inset-0"
            initial={u && u.j !== yo && u.que === 'echa' ? { y: -180, rotate: 25, opacity: 0 } : false}
            animate={{ y: 0, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          >
            <Naipe carta={p.arriba} ancho={centro} />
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
          key={p.palo}
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="flex flex-col items-center gap-1 rounded-xl bg-black/25 px-2.5 py-2"
          title="El palo que manda"
        >
          <SimboloDePalo palo={p.palo} tamano={28} />
          <span className="text-[10px] font-semibold uppercase tracking-wide text-white/70">{NOMBRE_PALO[p.palo]}</span>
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
    <div className="relative mx-auto" style={{ height: Math.round(w * 1.5) + 22, width: Math.max(w, w + pasoMio * (p.miMano.length - 1)) }}>
      {p.miMano.map((c, i) => {
        const vale = jugables.has(i)
        const giro = (i - (p.miMano.length - 1) / 2) * (p.miMano.length > 8 ? 2 : 4)
        const esRobada = p.robada !== null && p.robada.palo === c.palo && p.robada.n === c.n
        return (
          <motion.button
            key={id(c)}
            layoutId={`pumba-${id(c)}`}
            type="button"
            onClick={() => pulsar(c, i)}
            disabled={!vale || enviando}
            className="absolute top-[14px] disabled:cursor-default"
            initial={{ y: -160, opacity: 0 }}
            animate={{ left: i * pasoMio, y: (vale ? -12 : 0) + Math.abs(giro) * 0.8, rotate: giro, opacity: 1, filter: meToca && !vale ? 'brightness(.6)' : 'brightness(1)' }}
            whileHover={vale ? { y: -26, scale: 1.04 } : undefined}
            transition={{ type: 'spring', stiffness: 300, damping: 24 }}
            style={{ zIndex: i }}
          >
            <Naipe carta={c} ancho={w} luz={esRobada ? 'rgba(96,165,250,.9)' : vale ? 'rgba(252,211,77,.8)' : undefined} />
          </motion.button>
        )
      })}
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
          {p.acumulado ? `Robar ${p.acumulado}` : 'Robar'}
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
          <motion.button
            initial={{ scale: 0, rotate: -20 }}
            animate={{ scale: [1, 1.1, 1], rotate: 0 }}
            exit={{ scale: 0 }}
            transition={{ scale: { repeat: Infinity, duration: 0.9 } }}
            type="button"
            disabled={enviando}
            onClick={() => void hacer({ accion: 'pumba' })}
            className="grid h-14 w-14 place-items-center rounded-full bg-amber-300 text-[13px] font-black text-black shadow-[0_0_24px_rgba(252,211,77,.7)] ring-4 ring-amber-200/40 disabled:opacity-60"
          >
            ¡PUMBA!
          </motion.button>
        )}
      </AnimatePresence>
    </>
  )
  const elegirPalo = (
    <AnimatePresence>
      {sota && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 z-30 grid place-items-center bg-black/55 backdrop-blur-[2px]"
          onClick={() => setSota(null)}
        >
          <motion.div
            initial={{ scale: 0.85, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            className="flex flex-col items-center gap-3 rounded-2xl bg-[#1A0D10]/95 p-5 shadow-2xl"
            onClick={(ev) => ev.stopPropagation()}
          >
            <div className="text-sm font-semibold text-white">¿Qué palo pides?</div>
            <div className="grid grid-cols-4 gap-2">
              {PALOS_P.map((palo) => (
                <motion.button
                  key={palo}
                  whileHover={{ scale: 1.08, y: -3 }}
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => {
                    echar(sota, palo)
                    setSota(null)
                  }}
                  className="flex flex-col items-center gap-1 rounded-xl bg-white/95 px-3 py-2.5 text-black"
                >
                  <SimboloDePalo palo={palo} tamano={34} />
                  <span className="text-[11px] font-semibold capitalize">{palo}</span>
                </motion.button>
              ))}
            </div>
            <button type="button" onClick={() => setSota(null)} className="text-xs text-white/60 hover:text-white">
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
        <Grito ultima={p.ultima} yo={yo} nombres={nombres} />
        <div className="flex min-w-0 flex-1 flex-col items-center justify-between">
          {susCartas}
          <div className="flex flex-col items-center gap-2">{centroJSX}</div>
          {abanico}
        </div>
        <div className="flex shrink-0 flex-col items-end justify-between gap-2 py-1" style={{ width: q(150) }}>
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
        {elegirPalo}
      </div>
    )

  return (
    <div ref={caja} className="relative flex min-h-[540px] flex-col justify-between gap-3 sm:min-h-[560px]">
      <Grito ultima={p.ultima} yo={yo} nombres={nombres} />

      {/* El otro: sus cartas boca abajo */}
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-center gap-2">
          <EtiquetaJugador nombre={nombres[el]} extra={`${p.cartasDelOtro} ${p.cartasDelOtro === 1 ? 'carta' : 'cartas'}`} leToca={p.turno === el} />
          {p.cantado[el] && <span className="rounded-full bg-amber-300 px-2 py-0.5 text-[10px] font-black text-black">¡PUMBA!</span>}
        </div>
        {susCartas}
        {cazar}
      </div>

      {/* El centro: el mazo y el montón */}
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

      {/* Elegir el palo con la sota */}
      {elegirPalo}
    </div>
  )
}

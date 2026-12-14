'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import type { VistaAjedrez } from '@/lib/juegos/ajedrez'
import { EtiquetaJugador, MarcoDeJuego, TAPETE_MADERA } from './MarcoDeJuego'
import { PiezaDeAjedrez } from './PiezaDeAjedrez'
import { useArrastre } from './arrastre'
import { useAncho } from './efectos'
import { useApaisado } from './pantalla'
import { useTablero } from './aspecto'
import { sonar } from './sonidos'
import { useMesa } from './useMesa'

/** EL AJEDREZ. Las reglas en lib/juegos/ajedrez.ts; aquí el tablero, que cada uno ve con sus piezas abajo */
export function MesaDeAjedrez() {
  const mesa = useMesa<VistaAjedrez>('ajedrez')
  return (
    <MarcoDeJuego
      juego="ajedrez"
      mesa={mesa}
      tapete={TAPETE_MADERA}
      reglas={<ReglasDelAjedrez />}
      portada={
        <div className="flex items-end gap-1">
          {['R', 'n', 'K', 'q', 'B', 'p'].map((x, i) => (
            <PiezaDeAjedrez key={i} p={x} tam={i === 2 ? 78 : 62} />
          ))}
        </div>
      }
    >
      {(p) => <Tablero p={p} nombres={(mesa.e?.nombres ?? ['', '']) as [string, string]} enviando={mesa.enviando} hacer={mesa.hacer} />}
    </MarcoDeJuego>
  )
}

function ReglasDelAjedrez() {
  return (
    <>
      <p>
        <b>Ajedrez sin reloj.</b> Empiezan las blancas (se alternan en cada partida). Pulsa una pieza para ver adónde puede ir y pulsa la casilla. Hay enroque, captura al paso y coronación (eliges la
        pieza).
      </p>
      <p>
        Gana quien da <b>jaque mate</b>. Son tablas el rey ahogado, la falta de material para dar mate, 50 jugadas sin comer ni mover un peón, la triple repetición de una posición, o si los dos las
        aceptáis con «Ofrecer tablas».
      </p>
    </>
  )
}

const ORDEN_COMIDAS = 'QRBNP'
/** Lo que tarda la pieza en crecer al cogerla (y en encoger al soltarla): rápido, pero sin saltar */
const LEVANTAR = { type: 'spring' as const, stiffness: 900, damping: 40 }
const NOMBRE_PIEZA: Record<string, string> = { Q: 'Dama', R: 'Torre', B: 'Alfil', N: 'Caballo' }

/** La jugada ya hecha, sin esperar al servidor (que contesta lo mismo, con la jugada escrita, un momento después). Con el enroque y al paso */
function preverAjedrez(de: number, a: number, promocion?: string) {
  return (v: VistaAjedrez): VistaAjedrez => {
    const t = [...v.tablero]
    const pz = t[de]
    if (!pz) return v
    const blanca = pz === pz.toUpperCase()
    const peon = pz.toUpperCase() === 'P'
    if (peon && de % 8 !== a % 8 && !t[a]) t[a + (blanca ? 8 : -8)] = null
    if (pz.toUpperCase() === 'K' && Math.abs((a % 8) - (de % 8)) === 2) {
      const fila = a - (a % 8)
      if (a % 8 === 6) {
        t[fila + 5] = t[fila + 7]
        t[fila + 7] = null
      } else {
        t[fila + 3] = t[fila]
        t[fila] = null
      }
    }
    t[a] = promocion ? (blanca ? promocion.toUpperCase() : promocion.toLowerCase()) : pz
    t[de] = null
    return { ...v, tablero: t, ultima: { de, a }, historial: [...v.historial, '…'], misJugadas: [], turno: v.yo === 0 ? 1 : 0, mueven: v.mueven === 'w' ? 'b' : 'w', jaque: false }
  }
}

function Tablero({
  p,
  nombres,
  enviando,
  hacer,
}: {
  p: VistaAjedrez
  nombres: [string, string]
  enviando: boolean
  hacer: (c: Record<string, unknown>, prever?: (v: VistaAjedrez) => VistaAjedrez) => Promise<boolean>
}) {
  const colores = useTablero({ clara: '#F0D9B5', oscura: '#B58863', marco: '#2A1C13' })
  const yo = p.yo
  const el = yo === 0 ? 1 : 0
  const meToca = p.turno === yo
  const [elegida, setElegida] = useState<number | null>(null)
  const [corona, setCorona] = useState<{ de: number; a: number } | null>(null)
  useEffect(() => {
    setElegida(null)
    setCorona(null)
  }, [p.historial.length])

  const destinos = useMemo(() => (elegida === null ? [] : p.misJugadas.filter((m) => m.de === elegida)), [p.misJugadas, elegida])
  const movibles = useMemo(() => new Set(p.misJugadas.map((m) => m.de)), [p.misJugadas])
  const reyEnJaque = p.jaque ? p.tablero.indexOf(p.mueven === 'w' ? 'K' : 'k') : -1

  const mover = (de: number, a: number, promocion?: string) => {
    setElegida(null)
    setCorona(null)
    void hacer({ accion: 'mover', de, a, promocion }, preverAjedrez(de, a, promocion))
  }
  /** Dónde se quedó la pieza al soltarla (respecto a su casilla nueva): la que llega sale de ahí y se asienta */
  const [aterrizaje, setAterrizaje] = useState<{ a: number; n: number; x: number; y: number } | null>(null)

  const pulsar = (i: number) => {
    if (arr.fueArrastre()) return
    if (!meToca || enviando) return
    const d = destinos.find((m) => m.a === i)
    if (elegida !== null && d) {
      if (d.corona) setCorona({ de: d.de, a: d.a })
      else mover(d.de, d.a)
      return
    }
    setCorona(null)
    setElegida(movibles.has(i) && elegida !== i ? i : null)
  }

  // El tablero a la medida de la pantalla (en el móvil, todo el ancho)
  const caja = useRef<HTMLDivElement>(null)
  const ancho = useAncho(caja)
  const ap = useApaisado()
  const libre = ancho > 760 ? ancho - 270 : ancho
  // En el móvil tumbado, el tablero ocupa todo el alto
  const tam = ap.si ? Math.floor((ap.alto - 12) / 8) : Math.max(34, Math.min(64, Math.floor((libre - 16) / 8)))
  const orden = Array.from({ length: 64 }, (_, k) => (p.soyBlancas ? k : 63 - k))
  // Dónde se pinta cada casilla (para que la pieza que se acaba de mover se deslice desde su casilla)
  const fila = (i: number) => Math.floor((p.soyBlancas ? i : 63 - i) / 8)
  const col = (i: number) => (p.soyBlancas ? i : 63 - i) % 8
  const inicioDeLaQueLlega = (i: number) => {
    if (aterrizaje && aterrizaje.a === i && aterrizaje.n === p.historial.length) return { x: aterrizaje.x, y: aterrizaje.y, scale: 1.12 }
    const de = p.ultima?.de ?? i
    return { x: (col(de) - col(i)) * tam, y: (fila(de) - fila(i)) * tam, scale: 1.1 }
  }

  // Arrastrar: se agarra una pieza que puede mover y se suelta en su destino (si es un peón que corona, se elige después a qué)
  const arr = useArrastre({
    puede: (i) => meToca && !enviando && movibles.has(i),
    alEmpezar: (i) => {
      setCorona(null)
      setElegida(i)
    },
    alSoltar: (de, a) => {
      const d = a === null ? undefined : p.misJugadas.find((m) => m.de === de && m.a === a)
      if (!d || a === null) return false
      if (d.corona) {
        setCorona({ de, a })
        return false
      }
      const donde = { x: arr.x.get(), y: arr.y.get() }
      setAterrizaje({ a, n: p.historial.length + 1, x: donde.x - (col(a) - col(de)) * tam, y: donde.y - (fila(a) - fila(de)) * tam })
      mover(de, a)
      return true
    },
  })

  // Suena cada jugada: comer, jaque o mover
  const jugadasAntes = useRef<number | null>(null)
  useEffect(() => {
    const n = p.historial.length
    const antes = jugadasAntes.current
    jugadasAntes.current = n
    if (antes === null || n <= antes) return
    const ultimaJugada = p.historial[n - 1] ?? ''
    sonar(ultimaJugada.includes('+') || ultimaJugada.includes('#') ? 'jaque' : ultimaJugada.includes('x') ? 'comer' : 'pieza')
  }, [p.historial])
  const estado = p.turno === null ? 'Partida terminada' : meToca ? (p.jaque ? '¡Jaque! Te toca' : 'Te toca mover') : p.jaque ? `Le has dado jaque a ${nombres[el]}` : `Le toca a ${nombres[el]}`

  const jugadas: [string, string | undefined][] = []
  for (let k = 0; k < p.historial.length; k += 2) jugadas.push([p.historial[k], p.historial[k + 1]])
  const ordenar = (xs: string[]) => [...xs].sort((a, b) => ORDEN_COMIDAS.indexOf(a.toUpperCase()) - ORDEN_COMIDAS.indexOf(b.toUpperCase()))
  const misColor = (x: string) => (p.soyBlancas ? x.toUpperCase() : x.toLowerCase())

  const tablero = (
    <div className="relative rounded-md p-1.5 sm:p-2" style={{ background: colores.marco, boxShadow: '0 18px 40px rgba(0,0,0,.45), inset 0 0 0 1px rgba(255,255,255,.06)' }}>
      <div className="grid" style={{ gridTemplateColumns: `repeat(8, ${tam}px)` }}>
        {orden.map((i, k) => {
          const clara = (Math.floor(i / 8) + (i % 8)) % 2 === 0
          const pieza = p.tablero[i]
          const destino = destinos.find((m) => m.a === i)
          const ultima = p.ultima && (p.ultima.de === i || p.ultima.a === i)
          const fondo = elegida === i ? (clara ? '#F5E27A' : '#D9C048') : ultima ? (clara ? '#EBDD8B' : '#C9B15A') : clara ? colores.clara : colores.oscura
          const colTexto = clara ? colores.oscura : colores.clara
          return (
            <button
              key={i}
              type="button"
              data-casilla={i}
              onClick={() => pulsar(i)}
              className="relative grid place-items-center"
              style={{
                width: tam,
                height: tam,
                background: arr.agarrada !== null && arr.sobre === i && destino ? (clara ? '#F2E58F' : '#CDB45A') : fondo,
                cursor: meToca && (movibles.has(i) || destino) ? 'pointer' : 'default',
              }}
            >
              {i === reyEnJaque && <span className="absolute inset-0" style={{ background: 'radial-gradient(circle, rgba(239,68,68,.9) 0%, rgba(239,68,68,.35) 45%, transparent 70%)' }} />}
              {pieza && (
                <motion.div
                  key={`${pieza}-${i}-${p.ultima?.a === i ? p.historial.length : 0}`}
                  initial={p.ultima?.a === i ? inicioDeLaQueLlega(i) : false}
                  animate={{ x: 0, y: 0, scale: 1 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="relative"
                  style={{ zIndex: arr.agarrada === i ? 50 : 10 }}
                >
                  <motion.div
                    onPointerDown={(ev) => arr.empezar(i, ev)}
                    className="touch-none"
                    animate={{ scale: arr.levantada === i ? 1.18 : 1 }}
                    transition={LEVANTAR}
                    style={arr.agarrada === i ? { x: arr.x, y: arr.y, pointerEvents: 'none' } : { cursor: meToca && movibles.has(i) ? 'grab' : undefined }}
                  >
                    <PiezaDeAjedrez p={pieza} tam={tam * 0.88} />
                  </motion.div>
                </motion.div>
              )}
              {destino && (pieza ? <span className="absolute inset-[3px] rounded-full border-[5px] border-black/25" /> : <span className="absolute h-5 w-5 rounded-full bg-black/25" />)}
              {k % 8 === 0 && (
                <span className="absolute left-1 top-0.5 text-[10px] font-semibold" style={{ color: colTexto }}>
                  {8 - Math.floor(i / 8)}
                </span>
              )}
              {k >= 56 && (
                <span className="absolute bottom-0.5 right-1 text-[10px] font-semibold" style={{ color: colTexto }}>
                  {'abcdefgh'[i % 8]}
                </span>
              )}
            </button>
          )
        })}
      </div>
      {corona && (
        <div className="absolute inset-0 grid place-items-center bg-black/50">
          <div className="rounded-xl bg-[#1E1611] p-3 shadow-2xl">
            <div className="mb-2 text-center text-xs text-white/80">Coronar a…</div>
            <div className="flex gap-2">
              {['Q', 'R', 'B', 'N'].map((x) => (
                <button key={x} type="button" onClick={() => mover(corona.de, corona.a, x)} className="rounded-lg bg-[#F0D9B5] p-1 hover:bg-[#F5E27A]" title={NOMBRE_PIEZA[x]}>
                  <PiezaDeAjedrez p={misColor(x)} tam={Math.max(36, tam * 0.8)} />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )

  if (ap.si)
    return (
      <div className="flex h-full w-full items-center justify-center gap-4">
        {tablero}
        <div className="flex h-full min-w-0 max-w-[300px] flex-1 flex-col justify-between gap-2 py-1 text-xs text-white/75">
          <div className="flex flex-col items-start gap-1">
            <EtiquetaJugador nombre={nombres[el]} extra={p.soyBlancas ? 'negras' : 'blancas'} leToca={p.turno === el} />
            <Comidas piezas={ordenar(p.comidas[1])} />
          </div>
          <div className={`rounded-xl p-3 text-sm font-medium ${p.jaque && meToca ? 'bg-red-500/25 text-red-100' : 'bg-black/25 text-white'}`} aria-live="polite">
            {estado}
          </div>
          <div className="min-h-0 flex-1 rounded-xl bg-black/25 p-3">
            <div className="mb-1.5 text-white">Jugadas</div>
            {jugadas.length === 0 ? (
              <div className="text-white/45">Todavía ninguna</div>
            ) : (
              <ol data-desliza className="max-h-[120px] space-y-0.5 overflow-y-auto overscroll-contain pr-1 font-mono tabular-nums">
                {[...jugadas].reverse().map(([b, n], k) => (
                  <li key={k} className="grid grid-cols-[26px_1fr_1fr] gap-1">
                    <span className="text-white/40">{jugadas.length - k}.</span>
                    <span className="text-white">{b}</span>
                    <span className="text-white">{n ?? ''}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>
          <div className="flex flex-col items-start gap-1">
            <Comidas piezas={ordenar(p.comidas[0])} />
            <EtiquetaJugador nombre={`${nombres[yo]} (tú)`} extra={p.soyBlancas ? 'blancas' : 'negras'} leToca={meToca} soyYo />
          </div>
        </div>
      </div>
    )

  return (
    <div ref={caja} className="flex w-full flex-col items-center gap-4 lg:flex-row lg:items-start lg:justify-center lg:gap-8">
      <div className="flex flex-col items-center gap-2">
        <div className="flex items-center gap-2">
          <EtiquetaJugador nombre={nombres[el]} extra={p.soyBlancas ? 'negras' : 'blancas'} leToca={p.turno === el} />
          <Comidas piezas={ordenar(p.comidas[1])} />
        </div>
        {tablero}
        <div className="flex items-center gap-2">
          <EtiquetaJugador nombre={`${nombres[yo]} (tú)`} extra={p.soyBlancas ? 'blancas' : 'negras'} leToca={meToca} soyYo />
          <Comidas piezas={ordenar(p.comidas[0])} />
        </div>
      </div>
      <div className="grid w-full grid-cols-1 gap-3 text-xs text-white/75 sm:max-w-[480px] lg:mt-8 lg:max-w-[230px]">
        <div className={`rounded-xl p-3 text-sm font-medium ${p.jaque && meToca ? 'bg-red-500/25 text-red-100' : 'bg-black/25 text-white'}`} aria-live="polite">
          {estado}
        </div>
        <div className="rounded-xl bg-black/25 p-3">
          <div className="mb-1.5 text-white">Jugadas</div>
          {jugadas.length === 0 ? (
            <div className="text-white/45">Todavía ninguna</div>
          ) : (
            <ol className="max-h-[160px] space-y-0.5 overflow-y-auto pr-1 font-mono tabular-nums lg:max-h-[360px]">
              {jugadas.map(([b, n], k) => (
                <li key={k} className="grid grid-cols-[26px_1fr_1fr] gap-1">
                  <span className="text-white/40">{k + 1}.</span>
                  <span className="text-white">{b}</span>
                  <span className="text-white">{n ?? ''}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  )
}

function Comidas({ piezas }: { piezas: string[] }) {
  if (!piezas.length) return null
  return (
    <div className="flex -space-x-1.5">
      {piezas.map((x, k) => (
        <PiezaDeAjedrez key={k} p={x} tam={20} />
      ))}
    </div>
  )
}

'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Crown } from 'lucide-react'
import type { Casilla, Movimiento, VistaDamas } from '@/lib/juegos/damas'
import { useArrastre } from './arrastre'
import { EtiquetaJugador, MarcoDeJuego, TAPETE_MADERA } from './MarcoDeJuego'
import { useAncho } from './efectos'
import { useApaisado } from './pantalla'
import { useTablero } from './aspecto'
import { sonar } from './sonidos'
import { useMesa } from './useMesa'

/** LAS DAMAS ESPAÑOLAS. Las reglas en lib/juegos/damas.ts; aquí el tablero, que cada uno ve con sus piezas abajo */
export function MesaDeDamas() {
  const mesa = useMesa<VistaDamas>('damas')
  return (
    <MarcoDeJuego
      juego="damas"
      mesa={mesa}
      tapete={TAPETE_MADERA}
      reglas={<ReglasDeLasDamas />}
      portada={
        <div className="flex gap-2">
          <Disco blanca dama={false} tam={58} />
          <Disco blanca={false} dama tam={58} />
          <Disco blanca dama tam={58} />
        </div>
      }
    >
      {(p) => <Tablero p={p} nombres={(mesa.e?.nombres ?? ['', '']) as [string, string]} enviando={mesa.enviando} hacer={mesa.hacer} />}
    </MarcoDeJuego>
  )
}

function ReglasDeLasDamas() {
  return (
    <>
      <p>
        <b>Damas españolas.</b> Se juega en las casillas oscuras y empiezan las blancas. El peón avanza en diagonal una casilla y come <b>solo hacia delante</b>, saltando la pieza contraria si detrás
        está libre; se pueden encadenar saltos. Al llegar al fondo se corona <b>dama</b>, que se mueve y come en diagonal a cualquier distancia.
      </p>
      <p>
        <b>Comer no es obligatorio</b>: si puedes comer, eliges si comes, con qué pieza y por dónde, o si mueves otra. Si comes, la pieza sigue saltando mientras pueda. Pierde quien no puede mover.
        Para saltar varias, pulsa cada casilla donde cae la pieza.
      </p>
    </>
  )
}

export function Disco({ blanca, dama, tam }: { blanca: boolean; dama: boolean; tam: number }) {
  const cara = blanca ? 'radial-gradient(circle at 35% 30%, #FFFDF6 0%, #EDE2CB 55%, #CDBE9E 100%)' : 'radial-gradient(circle at 35% 30%, #5A4A40 0%, #2B221D 60%, #15100D 100%)'
  return (
    <div
      className="relative grid place-items-center rounded-full"
      style={{ width: tam, height: tam, background: cara, boxShadow: `0 ${tam * 0.06}px 0 ${blanca ? '#A8987A' : '#0A0706'}, 0 ${tam * 0.1}px ${tam * 0.16}px rgba(0,0,0,.45)` }}
    >
      <div className="absolute rounded-full" style={{ inset: tam * 0.16, border: `2px solid ${blanca ? 'rgba(120,100,70,.35)' : 'rgba(255,255,255,.12)'}` }} />
      {dama && <Crown style={{ width: tam * 0.42, height: tam * 0.42 }} className={blanca ? 'text-[#B8860B]' : 'text-[#E8B84A]'} strokeWidth={2.4} />}
    </div>
  )
}

/** La jugada ya hecha, sin esperar al servidor (que contesta lo mismo un momento después) */
function preverDamas(m: Movimiento) {
  return (v: VistaDamas): VistaDamas => {
    const t = [...v.tablero]
    const de = m.camino[0]
    const a = m.camino[m.camino.length - 1]
    const pz = t[de]
    if (!pz) return v
    t[de] = null
    for (const c of m.capturas) t[c] = null
    const corona = !pz.dama && Math.floor(a / 8) === (pz.blanca ? 0 : 7)
    t[a] = { blanca: pz.blanca, dama: pz.dama || corona }
    return {
      ...v,
      tablero: t,
      ultima: { camino: m.camino, capturas: m.capturas },
      jugadas: v.jugadas + 1,
      misMovimientos: [],
      turno: v.yo === 0 ? 1 : 0,
      comidas: [v.comidas[0] + m.capturas.length, v.comidas[1]],
    }
  }
}

function Tablero({
  p,
  nombres,
  enviando,
  hacer,
}: {
  p: VistaDamas
  nombres: [string, string]
  enviando: boolean
  hacer: (c: Record<string, unknown>, prever?: (v: VistaDamas) => VistaDamas) => Promise<boolean>
}) {
  const colores = useTablero({ clara: '#E9D3AE', oscura: '#7A4E2D', marco: '#2A1C13' })
  const yo = p.yo
  const el = yo === 0 ? 1 : 0
  const meToca = p.turno === yo
  const [camino, setCamino] = useState<number[]>([])
  useEffect(() => setCamino([]), [p.jugadas])

  const movibles = useMemo(() => new Set(p.misMovimientos.map((m) => m.camino[0])), [p.misMovimientos])
  const posibles = useMemo(() => p.misMovimientos.filter((m) => camino.length > 0 && camino.every((c, i) => m.camino[i] === c)), [p.misMovimientos, camino])
  const destinos = useMemo(() => new Set(posibles.filter((m) => m.camino.length > camino.length).map((m) => m.camino[camino.length])), [posibles, camino])
  // Lo que se come por el camino elegido hasta ahora
  const comiendo = useMemo(() => new Set(posibles[0] ? posibles[0].capturas.slice(0, camino.length - 1) : []), [posibles, camino])
  const puedeComer = p.misMovimientos.some((m) => m.capturas.length > 0)

  /** Dónde se quedó la pieza al soltarla (respecto a su casilla nueva): la que llega sale de ahí y se asienta */
  const [aterrizaje, setAterrizaje] = useState<{ a: number; jugadas: number; x: number; y: number } | null>(null)
  const jugar = (m: Movimiento) => {
    setCamino([])
    void hacer({ accion: 'mover', camino: m.camino }, preverDamas(m))
  }

  const pulsar = (i: number) => {
    if (arr.fueArrastre()) return
    if (!meToca || enviando) return
    if (movibles.has(i) && (camino.length <= 1 || !destinos.has(i))) {
      setCamino(camino[0] === i ? [] : [i])
      return
    }
    if (!destinos.has(i)) {
      setCamino([])
      return
    }
    const nuevo = [...camino, i]
    const completo = p.misMovimientos.find((m) => m.camino.length === nuevo.length && m.camino.every((c, k) => c === nuevo[k]))
    const sigue = p.misMovimientos.some((m) => m.camino.length > nuevo.length && nuevo.every((c, k) => m.camino[k] === c))
    if (completo && !sigue) jugar(completo)
    else setCamino(nuevo)
  }

  // El tablero a la medida de la pantalla (en el móvil, todo el ancho)
  const caja = useRef<HTMLDivElement>(null)
  const ancho = useAncho(caja)
  const ap = useApaisado()
  const libre = ancho > 760 ? ancho - 260 : ancho
  // En el móvil tumbado, el tablero ocupa todo el alto
  const tam = ap.si ? Math.floor((ap.alto - 12) / 8) : Math.max(34, Math.min(62, Math.floor((libre - 16) / 8)))
  const orden = Array.from({ length: 64 }, (_, k) => (p.soyBlancas ? k : 63 - k))
  const fila = (i: number) => Math.floor((p.soyBlancas ? i : 63 - i) / 8)
  const col = (i: number) => (p.soyBlancas ? i : 63 - i) % 8
  // La última jugada se ve: la pieza se desliza desde donde estaba (o, si la he arrastrado yo, desde donde la he soltado)
  const ult = p.ultima
  const llega = ult ? ult.camino[ult.camino.length - 1] : null
  const inicioDeLaQueLlega = (i: number) => {
    if (aterrizaje && aterrizaje.a === i && aterrizaje.jugadas === p.jugadas) return { x: aterrizaje.x, y: aterrizaje.y, scale: 1.12 }
    const de = ult ? ult.camino[0] : i
    return { x: (col(de) - col(i)) * tam, y: (fila(de) - fila(i)) * tam, scale: 1.08 }
  }

  // Arrastrar: se agarra una pieza que puede mover y se suelta en su destino (o en el siguiente salto, si come varias)
  const arr = useArrastre({
    puede: (i) => meToca && !enviando && camino.length <= 1 && movibles.has(i),
    alEmpezar: (i) => setCamino([i]),
    alSoltar: (de, a, donde) => {
      if (a === null || a === de) {
        setCamino([de])
        return false
      }
      const enteras = p.misMovimientos.filter((m) => m.camino[0] === de && m.camino[m.camino.length - 1] === a).sort((x, y) => y.capturas.length - x.capturas.length)
      if (enteras[0]) {
        setAterrizaje({ a, jugadas: p.jugadas + 1, x: donde.x - (col(a) - col(de)) * tam, y: donde.y - (fila(a) - fila(de)) * tam })
        jugar(enteras[0])
        return true
      }
      // Un salto de varios: se queda en la primera casilla y sigue tocando (o arrastrando) las demás
      if (p.misMovimientos.some((m) => m.camino[0] === de && m.camino[1] === a && m.camino.length > 2)) {
        setCamino([de, a])
        return true
      }
      return false
    },
  })

  // Suena cada jugada: comer o mover
  const jugadasAntes = useRef<number | null>(null)
  useEffect(() => {
    const antes = jugadasAntes.current
    jugadasAntes.current = p.jugadas
    if (antes === null || p.jugadas <= antes) return
    sonar(p.ultima?.capturas.length ? 'comer' : 'pieza')
  }, [p.jugadas, p.ultima])
  const ultima = new Set(p.ultima?.camino ?? [])
  const estado = p.turno === null ? 'Partida terminada' : meToca ? (puedeComer ? 'Te toca: puedes comer' : 'Te toca mover') : `Le toca a ${nombres[el]}`

  const tablero = (
    <div className="rounded-lg p-1.5 sm:p-2" style={{ background: colores.marco, boxShadow: '0 18px 40px rgba(0,0,0,.45), inset 0 0 0 1px rgba(255,255,255,.06)' }}>
      <div className="grid" style={{ gridTemplateColumns: `repeat(8, ${tam}px)` }}>
        {orden.map((i) => {
          const oscura = (Math.floor(i / 8) + (i % 8)) % 2 === 1
          const pieza: Casilla = p.tablero[i]
          const elegida = camino[0] === i
          const enCamino = camino.slice(1).includes(i)
          return (
            <button
              key={i}
              type="button"
              data-casilla={oscura ? i : undefined}
              onClick={() => pulsar(i)}
              disabled={!oscura}
              className="relative grid place-items-center"
              style={{
                width: tam,
                height: tam,
                background: oscura
                  ? arr.agarrada !== null && arr.sobre === i && destinos.has(i)
                    ? `color-mix(in srgb, ${colores.oscura} 55%, #FACC15)`
                    : ultima.has(i)
                      ? `color-mix(in srgb, ${colores.oscura} 72%, #FACC15)`
                      : colores.oscura
                  : colores.clara,
                cursor: meToca && (movibles.has(i) || destinos.has(i)) ? 'pointer' : 'default',
              }}
            >
              {pieza && !(elegida && camino.length > 1) && (
                <motion.div
                  key={llega === i ? `llega-${p.jugadas}` : 'quieta'}
                  initial={llega === i ? inicioDeLaQueLlega(i) : false}
                  animate={{ x: 0, y: 0, scale: elegida && arr.agarrada !== i ? 1.08 : 1, opacity: comiendo.has(i) ? 0.35 : 1 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="relative"
                  style={{ zIndex: arr.agarrada === i ? 50 : 10 }}
                >
                  <motion.div
                    onPointerDown={(ev) => arr.empezar(i, ev)}
                    className="touch-none"
                    animate={{ scale: arr.levantada === i ? 1.14 : 1 }}
                    transition={{ type: 'spring', stiffness: 900, damping: 40 }}
                    style={arr.agarrada === i ? { x: arr.x, y: arr.y, pointerEvents: 'none' } : { cursor: meToca && movibles.has(i) ? 'grab' : undefined }}
                  >
                    <div
                      style={{
                        outline: meToca && movibles.has(i) && !camino.length ? '2px solid rgba(250,204,21,.75)' : elegida ? '3px solid #FACC15' : 'none',
                        outlineOffset: 2,
                        borderRadius: 999,
                      }}
                    >
                      <Disco blanca={pieza.blanca} dama={pieza.dama} tam={tam * 0.78} />
                    </div>
                  </motion.div>
                </motion.div>
              )}
              {enCamino &&
                camino[camino.length - 1] === i &&
                (() => {
                  const pz = p.tablero[camino[0]]
                  return pz ? <Disco blanca={pz.blanca} dama={pz.dama} tam={tam * 0.78} /> : null
                })()}
              {destinos.has(i) && <span className="absolute h-4 w-4 rounded-full bg-amber-300/90 shadow-[0_0_10px_rgba(250,204,21,.8)]" />}
              {p.ultima?.capturas.includes(i) && !pieza && <span className="absolute h-3 w-3 rounded-full border-2 border-red-300/70" />}
            </button>
          )
        })}
      </div>
    </div>
  )

  if (ap.si)
    return (
      <div className="flex h-full w-full items-center justify-center gap-4">
        {tablero}
        <div className="flex h-full min-w-0 max-w-[300px] flex-1 flex-col justify-between gap-2 py-1 text-xs text-white/75">
          <EtiquetaJugador nombre={nombres[el]} extra={`${p.soyBlancas ? 'negras' : 'blancas'} · te ha comido ${p.comidas[1]}`} leToca={p.turno === el} />
          <div className="rounded-xl bg-black/25 p-3 text-sm font-medium text-white" aria-live="polite">
            {estado}
          </div>
          <div className="rounded-xl bg-black/25 p-3">
            <div className="mb-2 text-white">Comidas</div>
            <FilaDeComidas n={p.comidas[0]} blanca={!p.soyBlancas} texto="Tú" />
            <FilaDeComidas n={p.comidas[1]} blanca={p.soyBlancas} texto={nombres[el]} />
            <div className="mt-2 tabular-nums text-white/60">
              Jugada {p.jugadas + 1}
              {p.sinAvance >= 20 && <span className="text-amber-200/90"> · {p.sinAvance} sin comer ni mover peón (a las 50, tablas)</span>}
            </div>
          </div>
          <EtiquetaJugador nombre={`${nombres[yo]} (tú)`} extra={`${p.soyBlancas ? 'blancas' : 'negras'} · has comido ${p.comidas[0]}`} leToca={meToca} soyYo />
        </div>
      </div>
    )

  return (
    <div ref={caja} className="flex w-full flex-col items-center gap-4 lg:flex-row lg:items-start lg:justify-center lg:gap-8">
      <div className="flex flex-col items-center gap-2">
        <EtiquetaJugador nombre={nombres[el]} extra={`${p.soyBlancas ? 'negras' : 'blancas'} · te ha comido ${p.comidas[1]}`} leToca={p.turno === el} />
        {tablero}
        <div className="flex items-center gap-3">
          <EtiquetaJugador nombre={`${nombres[yo]} (tú)`} extra={`${p.soyBlancas ? 'blancas' : 'negras'} · has comido ${p.comidas[0]}`} leToca={meToca} soyYo />
        </div>
      </div>
      <div className="grid w-full grid-cols-1 gap-3 text-xs text-white/75 sm:max-w-[480px] lg:mt-8 lg:max-w-[220px]">
        <div className="rounded-xl bg-black/25 p-3 text-sm font-medium text-white" aria-live="polite">
          {estado}
        </div>
        <div className="rounded-xl bg-black/25 p-3">
          <div className="mb-2 text-white">Comidas</div>
          <FilaDeComidas n={p.comidas[0]} blanca={!p.soyBlancas} texto="Tú" />
          <FilaDeComidas n={p.comidas[1]} blanca={p.soyBlancas} texto={nombres[el]} />
        </div>
        <div className="rounded-xl bg-black/25 p-3 tabular-nums">
          Jugada {p.jugadas + 1}
          {p.sinAvance >= 20 && <div className="mt-1 text-amber-200/90">{p.sinAvance} jugadas sin comer ni mover peón (a las 50, tablas)</div>}
        </div>
      </div>
    </div>
  )
}

function FilaDeComidas({ n, blanca, texto }: { n: number; blanca: boolean; texto: string }) {
  return (
    <div className="mb-1.5 flex items-center gap-2">
      <span className="w-12 truncate">{texto}</span>
      <div className="flex flex-wrap gap-0.5">
        {Array.from({ length: n }, (_, k) => (
          <Disco key={k} blanca={blanca} dama={false} tam={12} />
        ))}
        {n === 0 && <span className="text-white/40">—</span>}
      </div>
    </div>
  )
}

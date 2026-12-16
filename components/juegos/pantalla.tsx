'use client'

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import type { Efecto } from '@/lib/juegos/coleccion'
import { EfectoVivo } from './vivos'

/**
 * EN EL MÓVIL, LOS JUEGOS A PANTALLA COMPLETA Y SIEMPRE EN HORIZONTAL (lo pidió Raúl el 11 dic 2026).
 *
 * - La mesa se pinta en un portal encima de todo el ERP (cabecera, menú de abajo, chat…): no hay scroll ni nada más en pantalla.
 * - Siempre tumbada: si el móvil está en vertical (o tiene el giro bloqueado), la mesa se gira 90° y se juega con el móvil de lado. Si el móvil
 *   ya está en horizontal, se pinta tal cual. En Android además se pide pantalla completa y se bloquea en horizontal (el iPhone no lo deja).
 * - Cada mesa se diseña para un escenario de ALTO_DE_DISENO de alto y al menos ANCHO_MINIMO de ancho, y se escala a lo que mida la pantalla
 *   descontando la muesca y la barra de inicio: en todos los móviles se ve igual.
 *
 * Qué es «móvil»: pantalla táctil y el lado corto de menos de 600 (las tabletas y el ordenador siguen como siempre).
 * `localStorage['juegos:pantalla'] = 'movil' | 'normal'` lo fuerza.
 */

export const ALTO_DE_DISENO = 390
export const ANCHO_MINIMO = 720

const usarLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect

export interface Apaisado {
  si: boolean
  /** Lo que mide la zona de juego (sin la barra de botones), en píxeles del diseño */
  ancho: number
  alto: number
}
const ApaisadoCtx = createContext<Apaisado>({ si: false, ancho: 0, alto: 0 })
/** Dentro de una mesa: si se está jugando tumbado en el móvil y cuánto sitio hay */
export const useApaisado = () => useContext(ApaisadoCtx)
export function ZonaApaisada({ ancho, alto, children }: { ancho: number; alto: number; children: ReactNode }) {
  return <ApaisadoCtx.Provider value={{ si: true, ancho, alto }}>{children}</ApaisadoCtx.Provider>
}

/**
 * Mientras estás en la sala de juegos, <html> lleva la clase `zona-juegos`, que quita las transiciones que el ERP pone a todo (ver globals.css):
 * con ellas, lo que mueve framer-motion iba 200-300 ms por detrás (la pieza que arrastras, las cartas, lo que mueve la máquina). En <html> y no
 * en un envoltorio porque la mesa del móvil se pinta en un portal.
 */
export function ZonaDeJuegos() {
  usarLayout(() => {
    const html = document.documentElement
    html.classList.add('zona-juegos')
    return () => html.classList.remove('zona-juegos')
  }, [])
  return null
}

/** Cómo está puesta la pantalla del juego: girada 90° o no y a qué escala (para pasar lo que se mueve el dedo a lo que se mueve en la mesa) */
const PantallaCtx = createContext<{ girada: boolean; escala: number }>({ girada: false, escala: 1 })
/** Pasa un desplazamiento del puntero (en píxeles de la ventana) a píxeles de la mesa, esté girada o escalada */
export function useDeltaDeMesa() {
  const { girada, escala } = useContext(PantallaCtx)
  return (dx: number, dy: number): [number, number] => (girada ? [dy / escala, -dx / escala] : [dx / escala, dy / escala])
}

/**
 * EN EL ORDENADOR, LA MESA OCUPA TODA LA PANTALLA (Raúl, 16 dic 2026: «que se ajusten al tamaño de la pantalla para que ocupen el completo en pc»).
 *
 * El tapete llena el hueco que queda bajo la cabecera de la mesa y lo de dentro se diseña para un ancho fijo (entre ANCHO_ESCRITORIO_MIN y
 * ANCHO_ESCRITORIO_MAX, el que más se parezca al hueco) y se escala hasta llenarlo: en una pantalla grande todo se ve más grande, no más
 * pequeño y perdido en medio. Si lo de dentro es más alto que el hueco, se escala menos para que quepa entero (sin scroll).
 * Lo que va por encima (el final, las reglas, las reacciones) no se escala: va en `encima`.
 */
export const ANCHO_ESCRITORIO_MIN = 980
export const ANCHO_ESCRITORIO_MAX = 1280
const EscenarioCtx = createContext<{ ancho: number; alto: number } | null>(null)
/** En el ordenador: lo que mide por dentro el escenario de la mesa (en píxeles del diseño, ya sin el relleno). null fuera de él */
export const useEscenario = () => useContext(EscenarioCtx)
const RELLENO_ESCENARIO = 16

export function EscenarioDeEscritorio({ fondo, mueve, efecto, encima, children }: { fondo: string; mueve?: boolean; efecto?: Efecto; encima?: ReactNode; children: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null)
  const dentro = useRef<HTMLDivElement>(null)
  const [hueco, setHueco] = useState({ w: 0, h: 0 })
  const [natural, setNatural] = useState(0)
  usarLayout(() => {
    const c = caja.current
    const d = dentro.current
    if (!c || !d) return
    const medir = () => {
      setHueco((x) => (x.w === c.clientWidth && x.h === c.clientHeight ? x : { w: c.clientWidth, h: c.clientHeight }))
      setNatural(d.offsetHeight)
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(c)
    ro.observe(d)
    return () => ro.disconnect()
  }, [])
  const W0 = Math.min(ANCHO_ESCRITORIO_MAX, Math.max(ANCHO_ESCRITORIO_MIN, hueco.w || ANCHO_ESCRITORIO_MIN))
  const s0 = hueco.w ? hueco.w / W0 : 1
  const H0 = hueco.h ? hueco.h / s0 : 560
  // Si lo de dentro no cabe a lo alto, más pequeño (y centrado a lo ancho)
  const s = natural > H0 + 1 && hueco.h ? Math.max(0.5, hueco.h / natural) : s0
  const izquierda = Math.max(0, (hueco.w - W0 * s) / 2)
  return (
    <motion.div
      ref={caja}
      className="relative min-h-0 flex-1 overflow-hidden rounded-2xl border border-black/30"
      style={{ background: fondo, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.05), inset 0 20px 60px rgba(0,0,0,.35), var(--ls-sombra-2)' }}
      animate={mueve ? { backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'] } : undefined}
      transition={mueve ? { repeat: Infinity, duration: 24, ease: 'linear' } : undefined}
    >
      {/* El tapete vivo (agua, nieve, brasas…), debajo de todo */}
      <EfectoVivo efecto={efecto} />
      <div
        ref={dentro}
        className="absolute left-0 top-0 flex flex-col"
        style={{ width: W0, minHeight: H0, padding: RELLENO_ESCENARIO, transform: `translateX(${izquierda}px) scale(${s})`, transformOrigin: 'top left', visibility: hueco.w ? 'visible' : 'hidden' }}
      >
        <PantallaCtx.Provider value={{ girada: false, escala: s }}>
          <EscenarioCtx.Provider value={{ ancho: W0 - 2 * RELLENO_ESCENARIO, alto: H0 - 2 * RELLENO_ESCENARIO }}>{children}</EscenarioCtx.Provider>
        </PantallaCtx.Provider>
      </div>
      {encima}
    </motion.div>
  )
}

/** Cuánto se escala la mesa (en el móvil y en el ordenador): para pasar medidas de la ventana a medidas de la mesa */
export const useEscalaDeMesa = () => useContext(PantallaCtx).escala

export function useEsMovil(): boolean {
  const [si, setSi] = useState(false)
  usarLayout(() => {
    const calcular = () => {
      const forzado = localStorage.getItem('juegos:pantalla')
      if (forzado === 'movil' || forzado === 'normal') return setSi(forzado === 'movil')
      const tactil = window.matchMedia('(pointer: coarse)').matches
      setSi(tactil && Math.min(window.screen.width, window.screen.height) < 600)
    }
    calcular()
    window.addEventListener('resize', calcular)
    return () => window.removeEventListener('resize', calcular)
  }, [])
  return si
}

interface Medidas {
  vw: number
  vh: number
  seguro: { t: number; r: number; b: number; l: number }
}

/** La pantalla del juego: tapa todo, gira si hace falta y escala el escenario. `children` recibe el ancho y el alto del escenario */
export function PantallaDeJuego({ fondo, mueve, efecto, children }: { fondo: string; mueve?: boolean; efecto?: Efecto; children: (ancho: number, alto: number) => ReactNode }) {
  const [m, setM] = useState<Medidas | null>(null)

  // Lo que mide la pantalla y lo que se come la muesca (con una sonda que lleva los env(safe-area-inset-*) de relleno)
  usarLayout(() => {
    const sonda = document.createElement('div')
    sonda.style.cssText =
      'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)'
    document.body.appendChild(sonda)
    const medir = () => {
      const cs = getComputedStyle(sonda)
      const n = (x: string) => parseFloat(x) || 0
      setM({ vw: window.innerWidth, vh: window.innerHeight, seguro: { t: n(cs.paddingTop), r: n(cs.paddingRight), b: n(cs.paddingBottom), l: n(cs.paddingLeft) } })
    }
    medir()
    // Al girar el iPhone las medidas llegan un poco después
    const tarde = () => setTimeout(medir, 350)
    window.addEventListener('resize', medir)
    window.addEventListener('orientationchange', tarde)
    window.visualViewport?.addEventListener('resize', medir)
    return () => {
      window.removeEventListener('resize', medir)
      window.removeEventListener('orientationchange', tarde)
      window.visualViewport?.removeEventListener('resize', medir)
      sonda.remove()
    }
  }, [])

  // Sin scroll ni zoom: nada se mueve salvo lo que se desliza a propósito (las reglas, la lista de jugadas) y las barras de las apuestas
  useEffect(() => {
    const html = document.documentElement
    const body = document.body
    const antes = { html: html.style.overflow, body: body.style.overflow, rebote: html.style.overscrollBehavior }
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    html.style.overscrollBehavior = 'none'
    html.classList.add('juego-a-pantalla-completa')
    const quieto = (ev: TouchEvent) => {
      const t = ev.target as Element | null
      if (t?.closest?.('[data-desliza], input[type="range"]')) return
      if (ev.cancelable) ev.preventDefault()
    }
    document.addEventListener('touchmove', quieto, { passive: false })
    return () => {
      html.style.overflow = antes.html
      body.style.overflow = antes.body
      html.style.overscrollBehavior = antes.rebote
      html.classList.remove('juego-a-pantalla-completa')
      document.removeEventListener('touchmove', quieto)
    }
  }, [])

  // Android: con el primer toque, pantalla completa de verdad y bloqueada en horizontal. Al salir se deshace
  useEffect(() => {
    const pedir = async () => {
      const raiz = document.documentElement as HTMLElement & { requestFullscreen?: (o?: { navigationUI?: string }) => Promise<void> }
      try {
        if (!document.fullscreenElement && typeof raiz.requestFullscreen === 'function') await raiz.requestFullscreen({ navigationUI: 'hide' })
      } catch {}
      try {
        await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape')
      } catch {}
    }
    const primerToque = () => void pedir()
    window.addEventListener('pointerdown', primerToque, { once: true })
    return () => {
      window.removeEventListener('pointerdown', primerToque)
      try {
        screen.orientation?.unlock?.()
      } catch {}
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    }
  }, [])

  if (!m) return null
  const vertical = m.vh > m.vw
  const W = vertical ? m.vh : m.vw
  const H = vertical ? m.vw : m.vh
  // Girada 90° a la derecha: lo de arriba en vertical (la muesca) queda a la izquierda de la mesa y la barra de inicio a la derecha
  const pad = vertical ? { izq: m.seguro.t, der: m.seguro.b, arr: m.seguro.r, aba: m.seguro.l } : { izq: m.seguro.l, der: m.seguro.r, arr: m.seguro.t, aba: m.seguro.b }
  const Ws = Math.max(1, W - pad.izq - pad.der)
  const Hs = Math.max(1, H - pad.arr - pad.aba)
  const s = Math.min(Hs / ALTO_DE_DISENO, Ws / ANCHO_MINIMO)
  const ancho = Ws / s
  const alto = Hs / s

  return createPortal(
    <div className="fixed inset-0 overflow-hidden bg-black text-white" style={{ zIndex: 99990, touchAction: 'manipulation', userSelect: 'none', WebkitUserSelect: 'none' }}>
      <div style={vertical ? { position: 'absolute', top: 0, left: m.vw, width: W, height: H, transform: 'rotate(90deg)', transformOrigin: 'top left' } : { position: 'absolute', inset: 0 }}>
        <motion.div
          className="absolute inset-0"
          style={{ background: fondo }}
          animate={mueve ? { backgroundPosition: ['0% 50%', '100% 50%', '0% 50%'] } : undefined}
          transition={mueve ? { repeat: Infinity, duration: 24, ease: 'linear' } : undefined}
        />
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <EfectoVivo efecto={efecto} />
        </div>
        <div className="absolute" style={{ left: pad.izq, top: pad.arr, width: Ws, height: Hs }}>
          <div className="relative" style={{ width: ancho, height: alto, transform: `scale(${s})`, transformOrigin: 'top left' }}>
            <PantallaCtx.Provider value={{ girada: vertical, escala: s }}>{children(ancho, alto)}</PantallaCtx.Provider>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

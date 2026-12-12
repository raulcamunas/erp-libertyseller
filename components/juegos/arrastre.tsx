'use client'

import { useRef, useState, type PointerEvent as PointerDeReact } from 'react'
import { animate, useMotionValue } from 'framer-motion'
import { useDeltaDeMesa } from './pantalla'

/**
 * ARRASTRAR UNA PIEZA (damas y ajedrez; lo pidió Raúl el 11 dic 2026). Se agarra con el dedo o el ratón, sigue al puntero sin retraso (un valor de
 * framer que se pone a mano, sin pasar por React) y se suelta en la casilla. Las casillas llevan `data-casilla={i}`; la pieza agarrada, `pointer-events:
 * none`, para que debajo se vea la casilla. Si se suelta donde no vale, vuelve a su sitio con un muelle. Tocar la pieza y tocar el destino sigue igual.
 * Funciona con la mesa girada del móvil: lo que se mueve el dedo se pasa a lo que se mueve en la mesa.
 */
export function useArrastre({
  puede,
  alEmpezar,
  alSoltar,
}: {
  /** Si esa pieza se puede agarrar ahora */
  puede: (i: number) => boolean
  alEmpezar?: (i: number) => void
  /** Se suelta en `a` (o fuera, null). `donde`: cuánto se ha movido la pieza desde su casilla, en píxeles de la mesa. Devuelve si la jugada vale */
  alSoltar: (de: number, a: number | null, donde: { x: number; y: number }) => boolean
}) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const [agarrada, setAgarrada] = useState<number | null>(null)
  const [sobre, setSobre] = useState<number | null>(null)
  /** Volviendo a su sitio tras soltarla donde no vale (ya no está levantada, aunque siga siendo la agarrada hasta que llega) */
  const [vuelve, setVuelve] = useState(false)
  const acabaDeArrastrar = useRef(false)
  const aMesa = useDeltaDeMesa()
  const cb = useRef({ puede, alEmpezar, alSoltar, aMesa })
  cb.current = { puede, alEmpezar, alSoltar, aMesa }

  const empezar = (i: number, ev: PointerDeReact) => {
    if (ev.pointerType === 'mouse' && ev.button !== 0) return
    if (!cb.current.puede(i)) return
    const id = ev.pointerId
    const x0 = ev.clientX
    const y0 = ev.clientY
    let moviendo = false
    let objetivo: number | null = null

    const mover = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      const dx = e.clientX - x0
      const dy = e.clientY - y0
      if (!moviendo) {
        if (Math.hypot(dx, dy) < 6) return
        moviendo = true
        x.stop()
        y.stop()
        setVuelve(false)
        setAgarrada(i)
        cb.current.alEmpezar?.(i)
      }
      if (e.cancelable) e.preventDefault()
      const [lx, ly] = cb.current.aMesa(dx, dy)
      x.set(lx)
      y.set(ly)
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-casilla]')
      const k = el ? Number(el.getAttribute('data-casilla')) : null
      if (k !== objetivo) {
        objetivo = k
        setSobre(k)
      }
    }
    const soltar = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
      if (!moviendo) return
      // El clic que llega justo detrás de soltar no es un toque en la casilla
      acabaDeArrastrar.current = true
      window.setTimeout(() => (acabaDeArrastrar.current = false), 80)
      setSobre(null)
      const vale = e.type === 'pointerup' && cb.current.alSoltar(i, objetivo, { x: x.get(), y: y.get() })
      if (vale) {
        setAgarrada(null)
        x.set(0)
        y.set(0)
        return
      }
      // A su sitio, con un muelle (y encogiendo mientras vuelve)
      setVuelve(true)
      const muelle = { type: 'spring' as const, stiffness: 520, damping: 34 }
      animate(x, 0, muelle)
      void animate(y, 0, muelle).then(() => {
        setAgarrada((a) => (a === i ? null : a))
        setVuelve(false)
      })
    }
    window.addEventListener('pointermove', mover, { passive: false })
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
  }

  /** Para el onClick de las casillas: si ese clic es el final de un arrastre, no hay que hacer nada */
  const fueArrastre = () => {
    if (!acabaDeArrastrar.current) return false
    acabaDeArrastrar.current = false
    return true
  }

  /** La pieza que está en el aire (agarrada y sin volver): para que crezca un poco al cogerla y encoja al soltarla */
  const levantada = vuelve ? null : agarrada
  return { x, y, agarrada, levantada, sobre, empezar, fueArrastre }
}

'use client'

import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react'

/**
 * LA MANO VIVA: las cartas (o fichas) de tu mano se levantan al pasar el ratón por encima o al deslizar el dedo por ellas. La que queda debajo sube y
 * crece un poco, y las de al lado la acompañan. Tocar o clicar sigue siendo jugar; deslizar solo enseña (al levantar el dedo tras deslizar no se juega).
 *
 * Rápido de verdad (Raúl, 11 dic 2026: «van bastante lagueadas»): solo se mueve `transform` con una transición CSS, que hace la tarjeta gráfica, sin
 * muelles en JavaScript ni medir nada. Cada carta lleva `data-mano={i}` y su estilo sale de `levantar(i, alto)`.
 */
export function useManoViva({ alMantener }: { alMantener?: (i: number) => void } = {}) {
  const [sobre, setSobre] = useState<number | null>(null)
  const inicio = useRef<{ x: number; y: number } | null>(null)
  const deslizo = useRef(false)
  // Mantener pulsada una carta (sin moverse) medio segundo: `alMantener(i)` (en el Poo, «¿qué hace esta carta?») y ese toque ya no juega
  const reloj = useRef<number | null>(null)
  const mantuvo = useRef(false)
  const pararReloj = () => {
    if (reloj.current !== null) window.clearTimeout(reloj.current)
    reloj.current = null
  }

  const mirar = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest('[data-mano]')
    const i = el ? Number(el.getAttribute('data-mano')) : null
    setSobre((a) => (a === i ? a : i))
  }

  const contenedor = {
    onPointerDown: (ev: PointerEvent) => {
      inicio.current = { x: ev.clientX, y: ev.clientY }
      deslizo.current = false
      mantuvo.current = false
      mirar(ev.clientX, ev.clientY)
      pararReloj()
      if (alMantener) {
        const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-mano]')
        const i = el ? Number(el.getAttribute('data-mano')) : null
        if (i !== null)
          reloj.current = window.setTimeout(() => {
            reloj.current = null
            mantuvo.current = true
            alMantener(i)
          }, 480)
      }
    },
    onPointerMove: (ev: PointerEvent) => {
      // El ratón enseña al pasar; el dedo, solo mientras está apoyado
      if (ev.pointerType !== 'mouse' && !inicio.current) return
      if (inicio.current && Math.hypot(ev.clientX - inicio.current.x, ev.clientY - inicio.current.y) > 10) {
        deslizo.current = true
        pararReloj()
      }
      mirar(ev.clientX, ev.clientY)
    },
    onPointerUp: (ev: PointerEvent) => {
      inicio.current = null
      pararReloj()
      if (ev.pointerType !== 'mouse') window.setTimeout(() => setSobre(null), deslizo.current ? 0 : 180)
    },
    onPointerLeave: (ev: PointerEvent) => {
      if (ev.pointerType === 'mouse') setSobre(null)
    },
    onPointerCancel: () => {
      inicio.current = null
      pararReloj()
      setSobre(null)
    },
    // Al mantener pulsado, el móvil no saca su menú
    onContextMenu: (ev: MouseEvent) => {
      if (alMantener) ev.preventDefault()
    },
    // Tras deslizar no se juega la carta donde se levanta el dedo (ni la del ratón arrastrado)
    onClickCapture: (ev: MouseEvent) => {
      if (!deslizo.current && !mantuvo.current) return
      deslizo.current = false
      mantuvo.current = false
      ev.stopPropagation()
      ev.preventDefault()
    },
    style: { touchAction: 'none', WebkitTouchCallout: 'none', userSelect: 'none' } as CSSProperties,
  }

  /** El estilo de la carta i de alto `alto`: levantada si está bajo el ratón o el dedo; las vecinas, un poco. Las que no se pueden jugar suben menos */
  const levantar = (i: number, alto: number, activa = true): CSSProperties => {
    const d = sobre === null ? 99 : Math.abs(sobre - i)
    const sube = d === 0 ? (activa ? 0.2 : 0.08) : d === 1 ? (activa ? 0.06 : 0.02) : 0
    return {
      transform: `translate3d(0, ${-Math.round(alto * sube)}px, 0) scale(${d === 0 ? (activa ? 1.08 : 1.03) : 1})`,
      transition: 'transform 120ms cubic-bezier(.2,.9,.3,1)',
      willChange: 'transform',
      position: 'relative',
      zIndex: d === 0 ? 100 : undefined,
    }
  }

  return { sobre, contenedor, levantar }
}

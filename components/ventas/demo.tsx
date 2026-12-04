'use client'

import { useEffect, useSyncExternalStore } from 'react'
import { Presentation } from 'lucide-react'

/**
 * VENTAS · MODO DEMOSTRACIÓN (Raúl, 4 dic 2026: «una opción para mostrar en reuniones»).
 *
 *   · «Demostración»: los nombres de las cuentas y de los productos (y lo que los delata: SKU, ASIN, fotos, número de pedido) salen difuminados.
 *     Las cifras (ventas, márgenes, publicidad…) se ven tal cual.
 *   · «Demostración MX»: lo mismo y, además, todo el dinero en pesos mexicanos con el cambio del día del BCE y con el formato de México ($1,234.50).
 *   · «Demostración USD»: lo mismo, en dólares (es-US: $1,234.50).
 * `monedaDeDemo(modo)` dice la moneda y cómo se escriben los números; la pantalla pide el cambio del día y lo pone con ponerMonedaDelPanel.
 *
 * Se recuerda en este navegador (localStorage) y vale para «Todas las cuentas» y para el tablero de cada cuenta. El velo es CSS: con el atributo
 * `data-ventas-demo` en <html> (lo pone la pantalla mientras está abierta), todo lo que lleva la clase `VELO` y las fotos de producto se difuminan,
 * también lo que se abre en un panel lateral (va en un portal, fuera del tablero). Para los textos que no son elementos (el título de un panel, un
 * `title` al pasar el ratón) está `oculto()`.
 */

export type ModoDemo = 'no' | 'demo' | 'mx' | 'us'

/** La moneda en que se enseña el dinero en ese modo (null = euros, como siempre) */
export const monedaDeDemo = (m: ModoDemo): { codigo: string; locale: string } | null => (m === 'mx' ? { codigo: 'MXN', locale: 'es-MX' } : m === 'us' ? { codigo: 'USD', locale: 'es-US' } : null)

const CLAVE = 'ventas-demo'
const oyentes = new Set<() => void>()
let actual: ModoDemo | null = null

function leer(): ModoDemo {
  if (actual) return actual
  try {
    const v = localStorage.getItem(CLAVE)
    actual = v === 'demo' || v === 'mx' || v === 'us' ? v : 'no'
  } catch {
    actual = 'no'
  }
  return actual
}

export function ponerModoDemo(m: ModoDemo) {
  actual = m
  try {
    if (m === 'no') localStorage.removeItem(CLAVE)
    else localStorage.setItem(CLAVE, m)
  } catch {
    /* sin almacenamiento: vale para esta visita */
  }
  oyentes.forEach((f) => f())
}

/** La clase que difumina un nombre (cuenta, producto, SKU, ASIN, pedido) en modo demostración */
export const VELO = 'ls-velo'

// Para los textos sueltos: lo pone la pantalla al pintarse (igual que la moneda del panel)
let veloActivo = false
/** El texto tal cual o, en modo demostración, tapado con puntos (para títulos de paneles y `title`) */
export function oculto(t: string): string
export function oculto(t: string | null | undefined): string | undefined
export function oculto(t: string | null | undefined) {
  if (t == null) return undefined
  return veloActivo ? t.slice(0, 28).replace(/[^\s·]/g, '•') : t
}

/**
 * El modo de la pantalla. Solo lo usan las dos pantallas de arriba (Todas las cuentas y el tablero): ponen el velo en <html> mientras están abiertas y
 * lo quitan al salir, así el resto del ERP no se ve afectado.
 */
export function useModoDemo(permitido = true): ModoDemo {
  const guardado = useSyncExternalStore(
    (f) => {
      oyentes.add(f)
      return () => {
        oyentes.delete(f)
      }
    },
    leer,
    () => 'no' as ModoDemo,
  )
  // El tablero que ve un cliente desde su enlace nunca va en demostración
  const m: ModoDemo = permitido ? guardado : 'no'
  veloActivo = m !== 'no'
  useEffect(() => {
    const html = document.documentElement
    if (m === 'no') delete html.dataset.ventasDemo
    else html.dataset.ventasDemo = m
    return () => {
      delete html.dataset.ventasDemo
      veloActivo = false
    }
  }, [m])
  return m
}

/** El selector: sin demostración, «Demostración» o «Demostración MX». Naranja mientras está puesto, para no olvidarlo */
export function SelectorDemo({ modo, className = '' }: { modo: ModoDemo; className?: string }) {
  const activo = modo !== 'no'
  return (
    <label
      className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-[12px] border px-3 text-[12.5px] sm:h-11 sm:rounded-[13px] ${className}`}
      style={
        activo
          ? { borderColor: 'color-mix(in srgb, #F26212 55%, var(--ls-linea))', background: 'color-mix(in srgb, #F26212 10%, var(--ls-sup))', color: 'var(--ls-t1)' }
          : { borderColor: 'var(--ls-linea)', background: 'var(--ls-sup)', color: 'var(--ls-t2)' }
      }
      title="Para enseñar en reuniones: oculta los nombres de cuentas y productos; las cifras se ven igual"
    >
      <Presentation className="h-[14px] w-[14px] shrink-0" style={{ color: activo ? '#F26212' : 'var(--ls-t4)' }} />
      <select value={modo} onChange={(e) => ponerModoDemo(e.target.value as ModoDemo)} aria-label="Modo demostración" className="min-w-0 bg-transparent outline-none">
        <option value="no">Sin demostración</option>
        <option value="demo">Demostración</option>
        <option value="mx">Demostración MX (pesos)</option>
        <option value="us">Demostración USD (dólares)</option>
      </select>
    </label>
  )
}

'use client'
/**
 * IMÁGENES DE LISTING · UNA IMAGEN EN PANTALLA: la maqueta a tamaño real, escalada para verla, con los textos ajustados a su hueco.
 * El nodo de la maqueta (sin escalar) es el que se pinta al descargar.
 */
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef } from 'react'
import type { Diseno, IdImagen, Plan } from '@/lib/imagenes-listing/tipos'
import { ajustarTextos } from './ajuste'
import { PlantillaDeImagen, TAMANOS, type Recursos } from './Plantillas'

export interface VistaRef {
  /** La maqueta a tamaño real (lo que se exporta) */
  nodo: () => HTMLElement | null
  ajustar: () => void
}

export const Vista = forwardRef<VistaRef, { id: IdImagen; plan: Plan; d: Diseno; r: Recursos; ancho: number; diferir?: boolean; className?: string }>(function Vista(
  { id, plan, d, r, ancho, diferir, className },
  ref,
) {
  const [W, H] = TAMANOS[id]
  const esc = ancho / W
  const interior = useRef<HTMLDivElement>(null)
  const ajustar = () => ajustarTextos(interior.current)

  useImperativeHandle(ref, () => ({ nodo: () => (interior.current?.firstElementChild as HTMLElement | null) ?? null, ajustar }))

  useLayoutEffect(() => {
    if (!diferir) {
      ajustar()
      return
    }
    const t = setTimeout(ajustar, 250)
    return () => clearTimeout(t)
  }, [plan, d, r, diferir]) // eslint-disable-line react-hooks/exhaustive-deps

  // Al terminar de cargar una tipografía, se vuelve a medir (con la de respaldo los anchos son otros)
  useEffect(() => {
    const f = () => ajustar()
    document.fonts.addEventListener('loadingdone', f)
    return () => document.fonts.removeEventListener('loadingdone', f)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className={className} style={{ width: ancho, height: H * esc, overflow: 'hidden', position: 'relative' }}>
      <div ref={interior} style={{ width: W, height: H, transform: `scale(${esc})`, transformOrigin: '0 0' }}>
        <PlantillaDeImagen id={id} plan={plan} d={d} r={r} />
      </div>
    </div>
  )
})

'use client'

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { ChevronLeft, ChevronRight, ExternalLink, EyeOff, Monitor, X } from 'lucide-react'
import { horaDeMs } from '@/lib/actividad/dia'
import type { CapturaDelDia } from '@/lib/tracker/panel'
import { colorActividad } from './piezas'

/**
 * TRACKER · LA CAPTURA EN GRANDE, con la hora, lo que tenía delante y su actividad. ← y → para pasar, Esc para cerrar.
 * Los enlaces son firmados de una hora (el almacén es privado): si caducan, se recarga el día.
 */
export function VisorDeCapturas({ capturas, indice, zona, nombre, onCambio, onCerrar }: { capturas: CapturaDelDia[]; indice: number; zona: string; nombre: string; onCambio: (i: number) => void; onCerrar: () => void }) {
  const c = capturas[indice]
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
      else if (e.key === 'ArrowLeft' && indice > 0) onCambio(indice - 1)
      else if (e.key === 'ArrowRight' && indice < capturas.length - 1) onCambio(indice + 1)
    }
    window.addEventListener('keydown', tecla)
    const previo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', tecla)
      document.body.style.overflow = previo
    }
  }, [indice, capturas.length, onCambio, onCerrar])

  if (!c || typeof document === 'undefined') return null
  const lo = c.dominio ?? c.app

  return createPortal(
    <div className="fixed inset-0 z-[90] flex flex-col bg-black/90 backdrop-blur-sm" role="dialog" aria-modal="true" aria-label={`Captura de ${nombre}`} onClick={onCerrar}>
      <header className="flex min-w-0 items-center gap-3 px-4 py-3 text-white" onClick={(e) => e.stopPropagation()}>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold">
            {nombre} · {horaDeMs(c.ms, zona)}
            <span className="ml-2 font-normal text-white/60">
              {indice + 1} de {capturas.length}
            </span>
          </p>
          <p className="truncate text-[12.5px] text-white/70">
            {lo ? <b className="font-semibold text-white/90">{lo}</b> : 'Sin programa'}
            {c.titulo ? ` · ${c.titulo}` : ''}
          </p>
        </div>
        {c.actividad != null && (
          <span className="rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ color: colorActividad(c.actividad), background: 'rgba(255,255,255,0.08)' }}>
            {c.actividad} % de actividad
          </span>
        )}
        {(c.pantallas ?? 1) > 1 && (
          <span className="hidden items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[12px] sm:inline-flex">
            <Monitor className="h-3.5 w-3.5" />
            {c.pantallas} pantallas
          </span>
        )}
        {c.desenfocada && (
          <span className="hidden items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[12px] sm:inline-flex">
            <EyeOff className="h-3.5 w-3.5" />
            Desenfocada
          </span>
        )}
        {c.grande && (
          <a href={c.grande} target="_blank" rel="noreferrer" className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white" title="Abrir en otra pestaña">
            <ExternalLink className="h-4 w-4" />
          </a>
        )}
        <button type="button" onClick={onCerrar} className="rounded-full p-2 text-white/80 hover:bg-white/10 hover:text-white" aria-label="Cerrar">
          <X className="h-5 w-5" />
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1 items-center justify-center px-14 pb-6">
        {c.grande ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={c.grande} alt="" className="max-h-full max-w-full rounded-[10px] object-contain shadow-2xl" onClick={(e) => e.stopPropagation()} />
        ) : (
          <p className="text-white/70">No se ha podido abrir la imagen</p>
        )}
        {indice > 0 && (
          <button type="button" aria-label="Anterior" onClick={(e) => {
              e.stopPropagation()
              onCambio(indice - 1)
            }} className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20">
            <ChevronLeft className="h-6 w-6" />
          </button>
        )}
        {indice < capturas.length - 1 && (
          <button type="button" aria-label="Siguiente" onClick={(e) => {
              e.stopPropagation()
              onCambio(indice + 1)
            }} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20">
            <ChevronRight className="h-6 w-6" />
          </button>
        )}
      </div>
    </div>,
    document.body
  )
}

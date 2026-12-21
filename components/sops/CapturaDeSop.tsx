'use client'
/** Una captura del ERP con sus números encima y la leyenda debajo, o a su derecha si hay sitio (sops.css). Al pulsarla se abre grande; en el móvil se puede arrastrar para verla entera */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Maximize2, X } from 'lucide-react'
import { FOCO } from '@/components/ui-ls'
import { cn } from '@/lib/utils'
import type { Captura, MedidaDeCaptura } from '@/lib/sops/tipos'
import { Texto } from './Texto'

function Numeros({ medida, activo, onActivo, grande }: { medida: MedidaDeCaptura; activo: number | null; onActivo: (n: number | null) => void; grande?: boolean }) {
  return (
    <>
      {medida.marcas.map((m, i) => m && (
        <span
          key={i}
          aria-hidden
          onMouseEnter={() => onActivo(i)}
          onMouseLeave={() => onActivo(null)}
          className={cn(
            'sop-num absolute flex items-center justify-center rounded-full bg-[#FF6600] font-bold tabular-nums text-[#14161A] shadow-[0_0_0_2px_#14161A,0_3px_10px_rgba(0,0,0,0.5)] transition-transform duration-150',
            grande ? 'h-[21px] w-[21px] text-[12px] [--hueco:14px] sm:h-7 sm:w-7 sm:text-[14px] sm:[--hueco:18px]' : 'h-[18px] w-[18px] text-[10.5px] [--hueco:12px] sm:h-[21px] sm:w-[21px] sm:text-[12px] sm:[--hueco:14px]',
          )}
          // Con tercer valor, `m[0]` es donde empieza el texto señalado y el número se pone justo delante, se vea la captura al tamaño que se vea
          style={{ ['--i' as string]: i, left: m[2] ? `max(4px, calc(${m[0]}% - var(--hueco)))` : `${m[0]}%`, top: `${m[1]}%`, transform: `translate(-50%, -50%) scale(${activo === i ? 1.35 : 1})`, zIndex: activo === i ? 2 : 1 }}
        >
          {i + 1}
        </span>
      ))}
    </>
  )
}

function EnGrande({ src, alt, medida, onCerrar }: { src: string; alt: string; medida: MedidaDeCaptura; onCerrar: () => void }) {
  const cerrar = useRef<HTMLButtonElement>(null)
  const [activo, setActivo] = useState<number | null>(null)
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    const scroll = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    cerrar.current?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar()
      // El único control es la X: el foco no se va a la página de detrás
      if (e.key === 'Tab') { e.preventDefault(); cerrar.current?.focus() }
    }
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = scroll; antes?.focus() }
  }, [onCerrar])
  return createPortal(
    <div data-sop-grande role="dialog" aria-modal="true" aria-label={alt} className="sop fixed inset-0 z-[80] bg-[rgba(6,7,9,0.9)]">
      <div className="flex h-full w-full overflow-auto overscroll-contain p-4 pt-16 sm:p-10" onClick={(e) => { if (e.target === e.currentTarget) onCerrar() }}>
        <div className="relative m-auto shrink-0" style={{ width: `max(min(94vw, ${Math.round(medida.w * 1.7)}px, calc((100dvh - 5rem) * ${medida.w / medida.h})), min(${medida.w}px, 640px))` }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- sale de una ruta con sesión; next/image no la puede pedir */}
          <img src={src} alt={alt} width={medida.w} height={medida.h} className="block h-auto w-full rounded-[12px]" />
          <Numeros medida={medida} activo={activo} onActivo={setActivo} grande />
        </div>
      </div>
      <button ref={cerrar} type="button" onClick={onCerrar} aria-label="Cerrar la captura" className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-[#14161A] text-[#F4F5F7] outline-none hover:bg-[#262A31] focus-visible:ring-2 focus-visible:ring-[#FF6600]">
        <X className="h-5 w-5" aria-hidden />
      </button>
    </div>,
    document.body,
  )
}

export function CapturaDeSop({ b, medida }: { b: Captura; medida: MedidaDeCaptura | undefined }) {
  const [activo, setActivo] = useState<number | null>(null)
  const [grande, setGrande] = useState(false)
  const [falla, setFalla] = useState(false)
  if (!medida) return null
  const src = `/api/sops/captura/${b.id}`
  // Una captura pequeña (un trozo de pantalla) va al lado de su leyenda, no estirada
  const pequena = medida.w <= 560
  return (
    <figure className={cn('my-9', pequena ? 'sm:flex sm:items-center sm:gap-8' : 'sop-captura')}>
      <div className="relative" style={pequena ? { width: medida.w, maxWidth: '100%', flexShrink: 1 } : undefined}>
        <button type="button" onClick={() => !falla && setGrande(true)} aria-label={`Ver en grande: ${b.pie}`} className={cn('sop-foto group relative block w-full cursor-zoom-in overflow-hidden rounded-[14px] border border-[var(--ls-linea2)] bg-[#101215] shadow-[var(--ls-sombra-2)]', FOCO)}>
          {falla
            ? <span className="flex min-h-[9rem] items-center justify-center p-6 text-[13.5px] text-[#CBD0D8]">No se ha podido cargar la captura. Recarga la página.</span>
            // eslint-disable-next-line @next/next/no-img-element -- sale de una ruta con sesión; next/image no la puede pedir
            : <img src={src} alt={b.pie} width={medida.w} height={medida.h} loading="lazy" decoding="async" onError={() => setFalla(true)} className="block h-auto w-full" />}
          {!pequena && !falla && (
            <span aria-hidden className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-[rgba(10,11,13,0.82)] px-3 py-1.5 text-[12px] font-medium text-[#F4F5F7] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <Maximize2 className="h-3.5 w-3.5" /> Ampliar
            </span>
          )}
        </button>
        {!falla && <Numeros medida={medida} activo={activo} onActivo={setActivo} />}
      </div>
      <figcaption className={cn('min-w-0 flex-1', pequena ? 'mt-4 sm:mt-0' : 'mt-4')}>
        <p className="text-[14px] font-semibold text-[var(--ls-t1)]"><Texto t={b.pie} /></p>
        <ol className={cn('mt-3 grid gap-x-8 gap-y-2.5', !pequena && 'sop-leyenda sm:grid-cols-2')}>
          {b.marcas.map((m, i) => (
            <li key={i} onMouseEnter={() => setActivo(i)} onMouseLeave={() => setActivo(null)} className="flex gap-3 text-[14px] leading-[1.55] text-[var(--ls-t2)]">
              <span className="mt-[1px] flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#FF6600] text-[11.5px] font-bold tabular-nums text-[#14161A]">{i + 1}</span>
              <span className="sop-texto !text-[14px] !leading-[1.55]"><Texto t={m} /></span>
            </li>
          ))}
        </ol>
      </figcaption>
      {grande && <EnGrande src={src} alt={b.pie} medida={medida} onCerrar={() => setGrande(false)} />}
    </figure>
  )
}

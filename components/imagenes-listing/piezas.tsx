'use client'
/** IMÁGENES DE LISTING · piezas pequeñas de la interfaz del editor (secciones, chips, interruptores, campos), con los tokens del kit visual */
import type { ReactNode } from 'react'
import { FOCO } from '@/components/ui-ls'

export function Seccion({ titulo, ayuda, children, acciones }: { titulo: string; ayuda?: ReactNode; children: ReactNode; acciones?: ReactNode }) {
  return (
    <section className="border-b border-[var(--ls-linea)] px-4 py-4 last:border-b-0">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--ls-t3)]">{titulo}</h3>
        {acciones}
      </div>
      {ayuda && <p className="-mt-1 mb-2.5 text-[12px] leading-snug text-[var(--ls-t4)]">{ayuda}</p>}
      {children}
    </section>
  )
}

export function Chips<T extends string>({ opciones, valor, onCambio, etiqueta }: { opciones: ReadonlyArray<{ id: T; nombre: string; detalle?: string }>; valor: T; onCambio: (v: T) => void; etiqueta: string }) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className="flex flex-wrap gap-1.5">
      {opciones.map((o) => {
        const activo = o.id === valor
        return (
          <button key={o.id} type="button" role="radio" aria-checked={activo} title={o.detalle} onClick={() => onCambio(o.id)}
            className={`${FOCO} rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition ${activo ? 'border-[var(--ls-acc-borde)] bg-[var(--ls-sel)] text-[var(--ls-t1)]' : 'border-[var(--ls-linea2)] bg-[var(--ls-sup2)] text-[var(--ls-t2)] hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)]'}`}>
            {o.nombre}
          </button>
        )
      })}
    </div>
  )
}

export function Interruptor({ activo, onCambio, texto, detalle }: { activo: boolean; onCambio: (v: boolean) => void; texto: string; detalle?: string }) {
  return (
    <button type="button" role="switch" aria-checked={activo} onClick={() => onCambio(!activo)} className={`${FOCO} flex w-full items-center justify-between gap-3 rounded-[10px] px-1 py-1.5 text-left`}>
      <span className="min-w-0">
        <span className="block text-[13px] text-[var(--ls-t1)]">{texto}</span>
        {detalle && <span className="block text-[11.5px] leading-snug text-[var(--ls-t4)]">{detalle}</span>}
      </span>
      <span className={`relative h-[22px] w-[38px] flex-none rounded-full transition ${activo ? 'bg-[var(--ls-acc-relleno)]' : 'bg-[var(--ls-linea2)]'}`}>
        <span className={`absolute top-[3px] h-4 w-4 rounded-full bg-white shadow transition-all ${activo ? 'left-[19px]' : 'left-[3px]'}`} />
      </span>
    </button>
  )
}

export function Deslizador({ valor, min, max, paso = 1, onCambio, texto, formato }: { valor: number; min: number; max: number; paso?: number; onCambio: (v: number) => void; texto: string; formato?: (v: number) => string }) {
  return (
    <label className="block py-1.5">
      <span className="mb-1 flex items-center justify-between text-[13px] text-[var(--ls-t1)]">
        {texto}
        <span className="tabular-nums text-[12px] text-[var(--ls-t3)]">{formato ? formato(valor) : valor}</span>
      </span>
      <input type="range" min={min} max={max} step={paso} value={valor} onChange={(e) => onCambio(Number(e.target.value))} className="w-full accent-[var(--ls-acc-relleno)]" />
    </label>
  )
}

export const CLASE_CAMPO =
  `${FOCO} w-full rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-3 py-2 text-[13.5px] text-[var(--ls-t1)] placeholder:text-[var(--ls-t4)]`

export function Campo({ etiqueta, children, ayuda }: { etiqueta: string; children: ReactNode; ayuda?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-medium text-[var(--ls-t3)]">{etiqueta}</span>
      {children}
      {ayuda && <span className="mt-1 block text-[11.5px] text-[var(--ls-t4)]">{ayuda}</span>}
    </label>
  )
}

export const dolares = (n: number) => `${n < 0.1 ? n.toFixed(3) : n.toFixed(2)} $`.replace('.', ',')

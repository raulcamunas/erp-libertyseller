'use client'

import type { ReactNode } from 'react'
import { Check, type LucideIcon } from 'lucide-react'
import { COLOR_ESTADO, type TonoEstado } from '@/lib/estilo/denso'
import { velo } from '@/components/contabilidad/ui'

/**
 * LAS PIEZAS PEQUEÑAS DE TESORERÍA, con los colores del ERP (`--ls-*`): se leen igual en claro y en oscuro.
 */

/** «9.845,00 €» con punto de miles también en cuatro cifras (es-ES no lo pone) y el signo menos de verdad */
export function dinero(n: number, opciones: { decimales?: number; moneda?: string | null } = {}): string {
  const dec = opciones.decimales ?? 2
  const simbolo = opciones.moneda === 'USD' ? '$' : '€'
  const [ent, fr] = Math.abs(n).toFixed(dec).split('.')
  const miles = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${n < -0.0049 ? '−' : ''}${miles}${fr ? `,${fr}` : ''} ${simbolo}`
}

/** El campo en línea de la tabla: se lee como texto y se edita al pulsar */
export const campoEnLinea =
  'bg-transparent hover:bg-[var(--ls-sup3)] focus:bg-[var(--ls-sup2)] border border-transparent focus:border-[var(--ls-acc)] rounded-lg px-1.5 py-1 text-[13px] text-[var(--ls-t1)] outline-none transition-colors placeholder:text-[var(--ls-t4)]'

export const campoNumero = `${campoEnLinea} text-right tabular-nums`

/**
 * Un interruptor con nombre: «Enviada», «Cobrada». Apagado, gris claro y legible (no un contorno que no se ve); encendido, relleno de su
 * color con su icono. `icono`: el de encendido (por defecto, la marca).
 */
export function BotonEstado({
  activo,
  tono,
  children,
  onClick,
  title,
  icono: Icono = Check,
}: {
  activo: boolean
  tono: TonoEstado
  children: ReactNode
  onClick: () => void
  title?: string
  icono?: LucideIcon
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={activo}
      className="inline-flex h-[26px] items-center gap-1.5 rounded-full border px-2.5 text-[11.5px] font-semibold transition-all hover:brightness-110 active:scale-95"
      style={
        activo
          ? { background: velo(tono, 22), borderColor: velo(tono, 55), color: COLOR_ESTADO[tono], boxShadow: `0 0 0 3px ${velo(tono, 7)}` }
          : { background: 'var(--ls-sup2)', borderColor: 'var(--ls-linea2)', color: 'var(--ls-t3)' }
      }
    >
      {activo ? <Icono className="h-3.5 w-3.5" /> : <span className="h-2 w-2 rounded-full border-[1.5px]" style={{ borderColor: 'var(--ls-t4)' }} />}
      {children}
    </button>
  )
}

/** «▲ 12 %» frente al mes anterior. `bueno` dice hacia dónde es buena noticia (los gastos al revés que los ingresos) */
export function Variacion({ actual, anterior, bueno = 'sube', etiqueta }: { actual: number; anterior: number; bueno?: 'sube' | 'baja'; etiqueta: string }) {
  if (!(anterior > 0) || !Number.isFinite(actual)) return null
  const pct = ((actual - anterior) / anterior) * 100
  if (Math.abs(pct) < 0.5) return <span className="text-[var(--ls-t4)]">igual que {etiqueta}</span>
  const sube = pct > 0
  const tono: TonoEstado = sube === (bueno === 'sube') ? 'verde' : 'rojo'
  return (
    <span className="font-semibold tabular-nums" style={{ color: COLOR_ESTADO[tono] }}>
      {sube ? '▲' : '▼'} {Math.abs(pct).toFixed(0)} %<span className="font-normal text-[var(--ls-t4)]"> vs {etiqueta}</span>
    </span>
  )
}

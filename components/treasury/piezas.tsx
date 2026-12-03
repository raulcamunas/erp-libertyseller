'use client'

import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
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
  'bg-transparent hover:bg-[var(--ls-sup3)] focus:bg-[var(--ls-sup2)] border border-transparent focus:border-[var(--ls-acc)] rounded-md px-1.5 py-1 text-[12.5px] text-[var(--ls-t1)] outline-none transition-colors placeholder:text-[var(--ls-t4)]'

export const campoNumero = `${campoEnLinea} text-right tabular-nums`

/** Un interruptor con nombre: «Enviada», «Cobrada». Apagado se ve como un contorno; encendido, relleno de su color */
export function BotonEstado({
  activo,
  tono,
  children,
  onClick,
  title,
}: {
  activo: boolean
  tono: TonoEstado
  children: ReactNode
  onClick: () => void
  title?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={activo}
      className="inline-flex h-[22px] items-center gap-1 rounded-full border px-2 text-[11px] font-semibold transition-colors"
      style={
        activo
          ? { background: velo(tono, 16), borderColor: velo(tono, 40), color: COLOR_ESTADO[tono] }
          : { borderColor: 'var(--ls-linea2)', color: 'var(--ls-t4)' }
      }
    >
      <Check className={`h-3 w-3 ${activo ? '' : 'opacity-40'}`} />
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

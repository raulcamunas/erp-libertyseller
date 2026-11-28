'use client'

import { useState, type MouseEvent } from 'react'
import { Check } from 'lucide-react'
import { toast } from 'sonner'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import { cx } from './ui'

/**
 * EL PRODUCTO, IGUAL EN TODO REMESAS: la foto, el nombre y debajo «ASIN · SKU» (y la variante si la hay).
 *
 * Pulsar el ASIN o el SKU lo copia (sin abrir la fila: el clic no sube). La foto sale del almacén de España salvo que se pase `mkt`
 * (MercadoDeImagenes lo pone la carcasa de Remesas). Sin ASIN no hay foto: el hueco del paquete.
 *
 *   <Producto asin sku nombre variante? lado? compacto? sinCopiar? className? />
 *   compacto  una sola línea: foto + SKU + nombre (listas estrechas)
 */
export function Producto({
  asin,
  sku,
  nombre,
  variante,
  lado = 40,
  compacto = false,
  sinCopiar = false,
  mkt,
  className,
  extra,
}: {
  asin: string | null | undefined
  sku: string | null | undefined
  nombre?: string | null
  variante?: string | null
  lado?: number
  compacto?: boolean
  sinCopiar?: boolean
  mkt?: string | null
  className?: string
  /** Algo más bajo los códigos (un porqué, un aviso) */
  extra?: React.ReactNode
}) {
  const titulo = nombre?.trim() || sku || asin || '—'
  if (compacto) {
    return (
      <span className={cx('flex min-w-0 items-center gap-2', className)}>
        <ImagenDeProducto asin={asin} mkt={mkt} lado={lado} redondeo={Math.round(lado / 5)} titulo={titulo} />
        <span className="min-w-0 truncate">
          {sku && <Codigo valor={sku} sinCopiar={sinCopiar} className="mr-2 font-mono text-[12px] text-[var(--ls-t3)]" />}
          <span className="text-[var(--ls-t1)]" title={nombre ?? undefined}>{nombre ?? (sku ? '' : '—')}</span>
        </span>
      </span>
    )
  }
  return (
    <span className={cx('flex min-w-0 items-center gap-3', className)}>
      <ImagenDeProducto asin={asin} mkt={mkt} lado={lado} redondeo={Math.round(lado / 5)} titulo={titulo} />
      <span className="flex min-w-0 flex-col gap-[3px]">
        <span className="block truncate text-[13px] font-medium leading-tight text-[var(--ls-t1)]" title={nombre ?? undefined}>
          {titulo}
          {variante && <span className="ml-2 font-normal text-[var(--ls-t3)]">{variante}</span>}
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-[2px] font-mono text-[11.5px] leading-tight text-[var(--ls-t4)]">
          {asin && <Codigo valor={asin} sinCopiar={sinCopiar} />}
          {asin && sku && <span aria-hidden>·</span>}
          {sku && <Codigo valor={sku} sinCopiar={sinCopiar} />}
        </span>
        {extra}
      </span>
    </span>
  )
}

/** Un código que se copia al pulsarlo */
function Codigo({ valor, sinCopiar, className }: { valor: string; sinCopiar: boolean; className?: string }) {
  const [copiado, setCopiado] = useState(false)
  if (sinCopiar) return <span className={cx('truncate', className)}>{valor}</span>
  const copiar = async (e: MouseEvent) => {
    e.stopPropagation()
    e.preventDefault()
    try {
      await navigator.clipboard.writeText(valor)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 1200)
    } catch {
      toast.error('No se ha podido copiar')
    }
  }
  return (
    <button
      type="button"
      onClick={copiar}
      title={`Copiar ${valor}`}
      className={cx(
        'inline-flex max-w-full items-center gap-1 truncate rounded-[5px] px-[3px] -mx-[3px] transition-colors hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ls-mod-remesas)]',
        className,
      )}
    >
      <span className="truncate">{valor}</span>
      {copiado && <Check className="h-3 w-3 shrink-0 text-[var(--ls-e-verde)]" aria-label="Copiado" />}
    </button>
  )
}

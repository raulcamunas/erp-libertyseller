'use client'

/* Marketing Test · baldosas · piezas comunes: cifra que cuenta, anillo, foto del producto, variación y el color del ACoS */
import { useContext, useEffect, useRef, type CSSProperties, type ReactNode } from 'react'
import { animate } from 'framer-motion'
import { MercadoDeImagenes, useImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import { imagenEnTamano } from '@/lib/productos/imagenes'

export const cx = (...c: Array<string | false | null | undefined>) => c.filter(Boolean).join(' ')

/* ---------------------------------------------------------------- cifra que cuenta hasta su valor */
export function Cifra({ valor, formato, className, style }: { valor: number; formato: (n: number) => string; className?: string; style?: CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null)
  const previo = useRef(0)
  useEffect(() => {
    const desde = previo.current
    previo.current = valor
    const c = animate(desde, valor, { duration: 0.9, ease: [0.22, 1, 0.36, 1], onUpdate: (n) => { if (ref.current) ref.current.textContent = formato(n) } })
    return () => c.stop()
  }, [valor, formato])
  return <span ref={ref} className={className} style={style}>{formato(valor)}</span>
}

/* ---------------------------------------------------------------- anillo (progreso) */
export function Anillo({ valor, max = 100, lado = 64, grosor = 7, color = 'var(--ls-acc-graf)', fondo = 'var(--ls-sup3)', children }: { valor: number; max?: number; lado?: number; grosor?: number; color?: string; fondo?: string; children?: ReactNode }) {
  const r = (lado - grosor) / 2
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(1, valor / max))
  return (
    <div className="relative inline-grid place-items-center" style={{ width: lado, height: lado }}>
      <svg width={lado} height={lado} className="-rotate-90">
        <circle cx={lado / 2} cy={lado / 2} r={r} fill="none" stroke={fondo} strokeWidth={grosor} />
        <circle cx={lado / 2} cy={lado / 2} r={r} fill="none" stroke={color} strokeWidth={grosor} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - p)} style={{ transition: 'stroke-dashoffset 1s cubic-bezier(.22,1,.36,1)' }} />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  )
}

/* ---------------------------------------------------------------- foto de producto (la del país de la cuenta, pedida en tandas como en el resto del ERP) */
export function Foto({ asin, lado = 40, className, redondo = 10 }: { asin: string; lado?: number; className?: string; redondo?: number }) {
  const mkt = useContext(MercadoDeImagenes)
  const { url, listo } = useImagenDeProducto(mkt, /^[A-Z0-9]{10}$/i.test(asin) ? asin : null)
  const src = url ? (imagenEnTamano(url, lado * 2) ?? url) : null
  return (
    <div className={cx('grid shrink-0 place-items-center overflow-hidden bg-white', className)} style={{ width: lado, height: lado, borderRadius: redondo }}>
      {src ? <img src={src} alt="" className="h-full w-full object-contain p-[3px]" loading="lazy" /> : listo ? <span className="text-[10px] font-semibold text-neutral-400">{asin.slice(-4)}</span> : <span className="h-full w-full animate-pulse bg-neutral-100" />}
    </div>
  )
}

/* ---------------------------------------------------------------- variación */
export function Delta({ v, invertir = false, className, unidad = ' %' }: { v: number | null; invertir?: boolean; className?: string; unidad?: string }) {
  if (v == null || !Number.isFinite(v)) return <span className={cx('text-[var(--ls-t4)]', className)}>—</span>
  const bueno = invertir ? v < 0 : v > 0
  const color = Math.abs(v) < 0.5 ? 'var(--ls-t4)' : bueno ? 'var(--ls-e-verde)' : 'var(--ls-e-rojo)'
  return (
    <span className={cx('inline-flex items-center gap-[2px] tabular-nums', className)} style={{ color }}>
      {v > 0 ? '▲' : v < 0 ? '▼' : '•'} {Math.abs(v).toLocaleString('es-ES', { maximumFractionDigits: 1 })}{unidad}
    </span>
  )
}

/* ---------------------------------------------------------------- color del ACoS frente al objetivo */
export function colorAcos(acos: number | null, objetivo = 25) {
  if (acos == null) return 'var(--ls-t4)'
  if (acos <= objetivo * 0.8) return 'var(--ls-e-verde)'
  if (acos <= objetivo) return 'var(--ls-e-cian)'
  if (acos <= objetivo * 1.3) return 'var(--ls-e-ambar)'
  return 'var(--ls-e-rojo)'
}

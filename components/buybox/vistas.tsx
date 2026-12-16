'use client'

import { useRef, type ReactNode } from 'react'
import { ArrowRight, type LucideIcon } from 'lucide-react'
import { mezcla } from '@/components/ui-ls/utilidades'
import type { PuntoEvolucion } from '@/lib/buybox/tipos-ui'
import { useAncho } from './piezas'

/**
 * BUY BOX · LAS PIEZAS VISUALES DEL REDISEÑO (16 dic 2026): las cajas, los títulos, el anillo del % con brillo, la curva de 30 días y la barra
 * apilada. Las usan «Hoy» (PestanaHoy.tsx) y la vista de todas las cuentas (TodasLasCuentas.tsx). El mismo lenguaje que el «Hoy» de Remesas.
 */

export const ACENTO = 'var(--ls-mod-marketing)'
export const SUAVE = [0.22, 1, 0.36, 1] as const
export const CAJA = 'relative min-w-0 overflow-hidden rounded-[22px] border border-[var(--ls-linea)] shadow-[var(--ls-sombra-1)]'
export const FONDO_CAJA = { background: 'var(--ls-velo), var(--ls-sup)' }

export const entra = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay: Math.min(i, 10) * 0.05, ease: SUAVE },
})

/** El color de un % de Buy Box: verde desde el 70, ámbar desde el 40, rojo por debajo */
export const colorPct = (p: number | null | undefined) => (p == null ? 'var(--ls-t4)' : p >= 70 ? 'var(--ls-e-verde)' : p >= 40 ? 'var(--ls-e-ambar)' : 'var(--ls-e-rojo)')

export function Titulo({ icono: Icono, color = ACENTO, children, sub, derecha }: { icono: LucideIcon; color?: string; children: ReactNode; sub?: ReactNode; derecha?: ReactNode }) {
  return (
    <header className="flex min-w-0 items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px]" style={{ background: mezcla(color, 14), color, boxShadow: `inset 0 0 0 1px ${mezcla(color, 22)}` }}>
          <Icono className="h-[17px] w-[17px]" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="truncate text-[15.5px] font-semibold tracking-[-0.01em] text-[var(--ls-t1)]">{children}</h3>
          {sub && <p className="truncate text-[12.5px] text-[var(--ls-t3)]">{sub}</p>}
        </div>
      </div>
      {derecha}
    </header>
  )
}

export function Enlace({ children, onClick, href }: { children: ReactNode; onClick?: () => void; href?: string }) {
  const clase = 'group inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--ls-linea)] px-3 py-1.5 text-[12px] font-medium text-[var(--ls-t2)] transition-colors hover:border-[var(--ls-linea2)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]'
  const dentro = <>{children}<ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden /></>
  return href ? <a href={href} className={clase}>{dentro}</a> : <button type="button" onClick={onClick} className={clase}>{dentro}</button>
}

export function Chip({ color, icono: Icono, children, title }: { color: string; icono?: LucideIcon; children: ReactNode; title?: string }) {
  return (
    <span title={title} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-medium" style={{ color, background: mezcla(color, 12), boxShadow: `inset 0 0 0 1px ${mezcla(color, 20)}` }}>
      {Icono && <Icono className="h-3.5 w-3.5" aria-hidden />}
      {children}
    </span>
  )
}

let siguienteId = 0
/** Un id estable para los degradados de cada SVG (useId de React trae «:» y no vale dentro de url(#…)) */
export function useIdSvg(prefijo: string): string {
  const id = useRef<string | null>(null)
  if (id.current === null) id.current = `${prefijo}-${++siguienteId}`
  return id.current
}

/** El anillo grande del % de Buy Box, con halo del color del % */
export function AnilloPct({ pct, lado = 150, grosor = 11, etiqueta = 'Buy Box', pequeno = false }: { pct: number | null; lado?: number; grosor?: number; etiqueta?: string; pequeno?: boolean }) {
  const color = colorPct(pct)
  const id = useIdSvg('anillo-bb')
  const r = (lado - grosor) / 2 - 2
  const largo = 2 * Math.PI * r
  const lleno = pct == null ? 0 : Math.max(0, Math.min(100, pct)) / 100
  return (
    <div className="relative grid shrink-0 place-items-center" style={{ width: lado, height: lado }}>
      <span aria-hidden className="absolute rounded-full" style={{ inset: lado * 0.1, background: `radial-gradient(circle, ${mezcla(color, 24)}, transparent 70%)` }} />
      <svg width={lado} height={lado} className="absolute inset-0 -rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} />
            <stop offset="100%" stopColor={color} stopOpacity="0.5" />
          </linearGradient>
        </defs>
        <circle cx={lado / 2} cy={lado / 2} r={r} fill="none" stroke="var(--ls-linea)" strokeWidth={grosor} />
        <circle
          cx={lado / 2} cy={lado / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth={grosor} strokeLinecap="round"
          strokeDasharray={`${lleno * largo} ${largo}`}
          style={{ filter: `drop-shadow(0 0 8px ${mezcla(color, 50)})`, transition: 'stroke-dasharray 1s cubic-bezier(.22,1,.36,1)' }}
        />
      </svg>
      <span className="relative text-center">
        <span className={pequeno ? 'block text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums' : 'block text-[40px] font-semibold leading-none tracking-[-0.04em] tabular-nums'} style={{ color }}>
          {pct == null ? '—' : Math.round(pct)}
          <span className={pequeno ? 'text-[12px]' : 'text-[18px]'}> %</span>
        </span>
        {!pequeno && <span className="mt-1.5 block text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">{etiqueta}</span>}
      </span>
    </div>
  )
}

/**
 * La curva del % de Buy Box (bb_evolucion), al ancho real de su caja. Sin ejes: la escala es 0–100 y la línea de puntos marca la media.
 * Con `etiquetas`, el primer y el último día debajo.
 */
export function CurvaPct({ puntos, alto = 110, etiquetas = false, color = ACENTO }: { puntos: readonly PuntoEvolucion[]; alto?: number; etiquetas?: boolean; color?: string }) {
  const [ref, W] = useAncho()
  const id = useIdSvg('curva-bb')
  const validos = puntos.filter((p) => p.lecturas > 0)
  if (validos.length < 2) {
    return <div ref={ref} className="grid place-items-center text-[12px] text-[var(--ls-t4)]" style={{ height: alto }}>La curva sale a partir del segundo día de lecturas</div>
  }
  const P = 6
  const H = alto - (etiquetas ? 18 : 0)
  // La escala, la de los datos con al menos 12 puntos de alto: de 0 a 100 una bajada de 35 a 31 % salía plana (16 dic 2026)
  const valores = validos.map((p) => p.pct)
  const falta = Math.max(0, 12 - (Math.max(...valores) - Math.min(...valores))) / 2
  const lo = Math.max(0, Math.floor(Math.min(...valores) - falta - 2))
  const hi = Math.min(100, Math.ceil(Math.max(...valores) + falta + 2))
  const x = (i: number) => P + (i * Math.max(1, W - 2 * P)) / Math.max(1, validos.length - 1)
  const y = (v: number) => P + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - 2 * P)
  const linea = validos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' ')
  const area = `${linea} L${x(validos.length - 1).toFixed(1)},${H} L${x(0).toFixed(1)},${H} Z`
  const media = validos.reduce((a, p) => a + p.pct, 0) / validos.length
  const ultimo = validos[validos.length - 1]
  const fecha = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '')
  return (
    <div ref={ref} style={{ height: alto }} className="min-w-0">
      {W > 0 && (
        <svg width={W} height={alto} viewBox={`0 0 ${W} ${alto}`} className="block overflow-visible" role="img" aria-label={`% de Buy Box por día: hoy ${ultimo.pct} %, media ${Math.round(media)} %`}>
          <defs>
            <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.38" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <line x1={P} x2={W - P} y1={y(media)} y2={y(media)} stroke="var(--ls-linea2)" strokeDasharray="3 5" />
          <path d={area} fill={`url(#${id})`} />
          <path d={linea} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
          {validos.map((p, i) => (
            <circle key={p.dia} cx={x(i)} cy={y(p.pct)} r={i === validos.length - 1 ? 4 : 7} fill={i === validos.length - 1 ? color : 'transparent'} stroke={i === validos.length - 1 ? 'var(--ls-sup)' : 'none'} strokeWidth="2">
              <title>{p.productos != null ? `${fecha(p.dia)}: ${p.pct.toLocaleString('es-ES')} % de media en ${p.productos.toLocaleString('es-ES')} productos` : `${fecha(p.dia)}: ${p.pct.toLocaleString('es-ES')} % (${p.ganadas.toLocaleString('es-ES')} de ${p.lecturas.toLocaleString('es-ES')} lecturas)`}</title>
            </circle>
          ))}
          {etiquetas && (
            <>
              <text x={P} y={P + 9} fontSize="10" fill="var(--ls-t4)">{hi} %</text>
              <text x={P} y={H - 3} fontSize="10" fill="var(--ls-t4)">{lo} %</text>
              <text x={P} y={alto - 3} fontSize="11" fill="var(--ls-t4)">{fecha(validos[0].dia)}</text>
              <text x={W - P} y={alto - 3} fontSize="11" fill="var(--ls-t4)" textAnchor="end">hoy</text>
            </>
          )}
        </svg>
      )}
    </div>
  )
}

/** Una barra apilada de tramos (cada uno con su color); al pulsar un tramo, `onTramo` */
export function BarraApilada<T extends { id: string; n: number; color: string; texto: string }>({ tramos, alto = 16, onTramo }: { tramos: readonly T[]; alto?: number; onTramo?: (t: T) => void }) {
  const total = tramos.reduce((a, t) => a + t.n, 0)
  if (total === 0) return <div className="rounded-full bg-[var(--ls-sup3)]" style={{ height: alto }} />
  return (
    <div className="flex w-full min-w-0 gap-[3px] overflow-hidden rounded-full" style={{ height: alto }}>
      {tramos.filter((t) => t.n > 0).map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={onTramo ? () => onTramo(t) : undefined}
          title={`${t.texto}: ${t.n.toLocaleString('es-ES')} (${Math.round((t.n / total) * 100)} %)`}
          className="h-full min-w-[4px] transition-[filter] first:rounded-l-full last:rounded-r-full hover:brightness-125"
          style={{ flexGrow: t.n, flexBasis: 0, background: `linear-gradient(180deg, ${t.color}, ${mezcla(t.color, 72)})`, cursor: onTramo ? 'pointer' : 'default' }}
        />
      ))}
    </div>
  )
}

/** Ganadas frente a perdidas en una barra que parte del centro */
export function BalanceGanaPierde({ gana, pierde, alto = 8 }: { gana: number; pierde: number; alto?: number }) {
  const max = Math.max(gana, pierde, 1)
  return (
    <div className="grid grid-cols-2 gap-[2px]" style={{ height: alto }} aria-hidden>
      <div className="flex justify-end overflow-hidden rounded-l-full bg-[var(--ls-sup3)]">
        <span className="h-full rounded-l-full" style={{ width: `${(pierde / max) * 100}%`, background: 'var(--ls-e-rojo)' }} />
      </div>
      <div className="overflow-hidden rounded-r-full bg-[var(--ls-sup3)]">
        <span className="block h-full rounded-r-full" style={{ width: `${(gana / max) * 100}%`, background: 'var(--ls-e-verde)' }} />
      </div>
    </div>
  )
}

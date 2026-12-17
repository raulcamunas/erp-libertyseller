'use client'

import { useState, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Boton } from '@/components/ui-ls'
import { mezcla } from '@/components/ui-ls/utilidades'
import { duracion } from '@/lib/actividad/dia'
import type { EstadoDePersona } from '@/lib/tracker/panel'

/**
 * TRACKER · LAS PIEZAS VISUALES: la caja, el título de cada bloque, el color de la actividad, la píldora del estado y
 * el anillo del %. El mismo lenguaje que Buy Box y Remesas (cajas de 22 px con velo, acento del módulo de personas).
 */

export const ACENTO = 'var(--ls-mod-personas)'
export const CAJA = 'relative min-w-0 overflow-hidden rounded-[22px] border border-[var(--ls-linea)] shadow-[var(--ls-sombra-1)]'
export const FONDO_CAJA = { background: 'var(--ls-velo), var(--ls-sup)' }

/** «5 h 12 min» a partir de segundos */
export const dur = (segundos: number) => duracion(segundos / 60)

/** El color de un % de actividad: verde desde el 50, ámbar desde el 25, rojo por debajo (lo normal en una oficina es 40–70 %) */
export const colorActividad = (p: number | null | undefined) => (p == null ? 'var(--ls-t4)' : p >= 50 ? 'var(--ls-e-verde)' : p >= 25 ? 'var(--ls-e-ambar)' : 'var(--ls-e-rojo)')

export const ESTADO: Record<EstadoDePersona, { texto: string; color: string }> = {
  trabajando: { texto: 'Trabajando', color: 'var(--ls-e-verde)' },
  inactivo: { texto: 'Inactivo', color: 'var(--ls-e-ambar)' },
  parado: { texto: 'Parado', color: 'var(--ls-t3)' },
  desconectado: { texto: 'Desconectado', color: 'var(--ls-t4)' },
  sin_app: { texto: 'Sin sesión', color: 'var(--ls-t4)' },
}

export function PildoraEstado({ estado, pequena = false }: { estado: EstadoDePersona; pequena?: boolean }) {
  const e = ESTADO[estado]
  const vivo = estado === 'trabajando'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold ${pequena ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-1 text-[11.5px]'}`}
      style={{ color: e.color, background: mezcla(e.color, 14), boxShadow: `inset 0 0 0 1px ${mezcla(e.color, 28)}` }}
    >
      <span className="relative flex h-2 w-2">
        {vivo && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: e.color }} />}
        <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: e.color }} />
      </span>
      {e.texto}
    </span>
  )
}

export function Titulo({ icono: Icono, children, sub, derecha }: { icono: LucideIcon; children: ReactNode; sub?: ReactNode; derecha?: ReactNode }) {
  return (
    <header className="flex min-w-0 flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px]" style={{ background: mezcla(ACENTO, 14), color: ACENTO }}>
          <Icono className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-[var(--ls-t1)]">{children}</h2>
          {sub && <p className="truncate text-[12px] text-[var(--ls-t3)]">{sub}</p>}
        </div>
      </div>
      {derecha}
    </header>
  )
}

/** El anillo del % de actividad */
export function AnilloActividad({ pct, lado = 64, grosor = 6, etiqueta }: { pct: number | null; lado?: number; grosor?: number; etiqueta?: string }) {
  const r = (lado - grosor) / 2
  const c = 2 * Math.PI * r
  const color = colorActividad(pct)
  const lleno = pct == null ? 0 : Math.max(0, Math.min(100, pct)) / 100
  return (
    <div className="relative shrink-0" style={{ width: lado, height: lado }}>
      <svg width={lado} height={lado} className="-rotate-90">
        <circle cx={lado / 2} cy={lado / 2} r={r} fill="none" stroke="var(--ls-sup3)" strokeWidth={grosor} />
        <circle
          cx={lado / 2}
          cy={lado / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={grosor}
          strokeLinecap="round"
          strokeDasharray={`${c * lleno} ${c}`}
          style={{ transition: 'stroke-dasharray 0.8s cubic-bezier(0.22,1,0.36,1)', filter: `drop-shadow(0 0 6px ${mezcla(color, 45)})` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span className="font-semibold tabular-nums text-[var(--ls-t1)]" style={{ fontSize: Math.round(lado * 0.24) }}>
          {pct == null ? '—' : `${pct}%`}
        </span>
        {etiqueta && <span className="mt-0.5 text-[9.5px] uppercase tracking-[0.06em] text-[var(--ls-t4)]">{etiqueta}</span>}
      </div>
    </div>
  )
}

/** Una barra fina del % (para los tramos de 10 minutos) */
export function BarraActividad({ pct, alto = 4 }: { pct: number | null; alto?: number }) {
  return (
    <div className="w-full overflow-hidden rounded-full bg-[var(--ls-sup3)]" style={{ height: alto }}>
      <div className="h-full rounded-full" style={{ width: `${pct ?? 0}%`, background: colorActividad(pct), transition: 'width 0.6s' }} />
    </div>
  )
}

export function Dato({ etiqueta, valor, nota, color }: { etiqueta: string; valor: ReactNode; nota?: ReactNode; color?: string }) {
  return (
    <div className="min-w-0 rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-2.5">
      <p className="truncate text-[11.5px] text-[var(--ls-t3)]">{etiqueta}</p>
      <p className="mt-0.5 truncate text-[19px] font-semibold tabular-nums tracking-[-0.02em]" style={{ color: color ?? 'var(--ls-t1)' }}>
        {valor}
      </p>
      {nota && <p className="mt-0.5 truncate text-[11px] text-[var(--ls-t4)]">{nota}</p>}
    </div>
  )
}

/** «Cerrar sesión» de un ordenador en dos pasos (el segundo pulsa «¿Seguro?»): la app para el contador y pide entrar de nuevo */
export function BotonCerrarSesion({ onCerrar }: { onCerrar: () => Promise<void> }) {
  const [seguro, setSeguro] = useState(false)
  const [cerrando, setCerrando] = useState(false)
  if (!seguro)
    return (
      <Boton tamano="sm" variante="fantasma" onClick={() => setSeguro(true)}>
        Cerrar sesión
      </Boton>
    )
  return (
    <span className="inline-flex items-center gap-1">
      <Boton tamano="sm" variante="fantasma" onClick={() => setSeguro(false)} disabled={cerrando}>
        No
      </Boton>
      <Boton
        tamano="sm"
        variante="peligro"
        cargando={cerrando}
        onClick={async () => {
          setCerrando(true)
          try {
            await onCerrar()
          } finally {
            setCerrando(false)
            setSeguro(false)
          }
        }}
      >
        Sí, cerrarla
      </Boton>
    </span>
  )
}

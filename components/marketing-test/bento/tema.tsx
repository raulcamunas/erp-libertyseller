'use client'

/* Marketing Test · baldosas · piezas comunes: el tema (cristal sobre el fondo, el naranja de la marca), avisos, el control +/− de pujas y presupuestos, interruptores y pestañas */
import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Ban, Blocks, Bot, Check, CircleAlert, Clock3, Hand, Loader2, MapPin, Minus, Plus, Power, RotateCcw, Scissors, Sprout, Target, Wallet, type LucideIcon } from 'lucide-react'
import { toast } from 'sonner'
import { cx } from './comun'
import type { ClaseCambio } from './datos'

export const T = {
  tarjeta: 'rounded-[24px] border border-white/[0.07] cristal',
  suave: 'bg-white/[0.04]',
  titulo: 'text-[26px] font-black tracking-tight text-[var(--ls-t1)]',
  rotulo: 'text-[12px] font-semibold text-[var(--ls-t3)]',
  boton: 'inline-flex items-center rounded-full bg-gradient-to-b from-[#FF7A2E] to-[#EA580C] px-4 py-2 text-[13px] font-bold text-[#FFFFFF] shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_10px_28px_-12px_rgba(242,98,18,.8)] transition hover:brightness-110',
  botonSec: 'inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[12.5px] font-semibold text-[var(--ls-t2)] transition hover:bg-white/[0.08] hover:text-[var(--ls-t1)]',
  chip: 'rounded-[6px] border border-white/[0.07] bg-white/[0.03] px-1.5 py-px text-[11px] font-medium text-[var(--ls-t3)]',
  fila: 'transition-colors hover:bg-white/[0.04]',
  acento: '#F26212',
  input: 'rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[13px] text-[var(--ls-t1)] outline-none focus:border-[#F26212]',
  radio: 18,
}
/** El naranja de Liberty Seller, con un poco de luz arriba (nada de degradados de dos colores) */
export const DEGRADADO = 'bg-gradient-to-b from-[#FF7A2E] to-[#EA580C] shadow-[inset_0_1px_0_rgba(255,255,255,.22)]'
export const NARANJA = '#F26212'
export const BRILLO = 'rgba(242,98,18,.55)'
export const C_VENTAS = '#FF8A3D'
/** El color de cada tipo de campaña (el mismo de sus etiquetas), en hex para gráficos y curvas */
export const ACENTO_ROL = { 'AUTO RADAR': '#3AC8DE', 'MANUAL AMPLIA': '#7DB1FF', 'MANUAL EXACTA / DOMINIO': '#FF7A1A', 'MANUAL EXACTA / ESTABILIDAD': '#E0B341', 'ATAQUE ASIN': '#C4A6FF' } as const
export const C_GASTO = '#3AC8DE'
export const TOOLTIP = { background: 'rgba(21,23,27,.96)', border: '1px solid rgba(255,255,255,.1)', borderRadius: 14, fontSize: 12, padding: '8px 12px' }

export function Tile({ className, children, delay = 0, onClick }: { className?: string; children: ReactNode; delay?: number; onClick?: () => void }) {
  return (
    <motion.div onClick={onClick} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(delay, 0.5) * 0.3, duration: 0.4, ease: [0.16, 1, 0.3, 1] }} whileHover={onClick ? { y: -3 } : undefined} className={cx(T.tarjeta, 'relative overflow-hidden p-5', onClick && 'cursor-pointer', className)}>
      {children}
    </motion.div>
  )
}

/* ---------------------------------------------------------------- avisos: los del ERP (sonner) */
/** Un aviso corto: lo que se ha hecho (o lo que ha fallado, con `error`) */
export function avisar(texto: string, sub?: string, error = false) {
  ;(error ? toast.error : toast.success)(texto, sub ? { description: sub } : undefined)
}

/* ---------------------------------------------------------------- control +/− con guardar (pujas, presupuestos, ajustes) */
export function Paso({ valor, paso = 0.1, min = 0.02, max = 999, formato, guardar, pequeno = false, sufijo, relativo = true, deshabilitado = false }: {
  valor: number; paso?: number; min?: number; max?: number; formato: (n: number) => string; guardar: (n: number) => void | Promise<unknown>; pequeno?: boolean; sufijo?: string; relativo?: boolean; deshabilitado?: boolean
}) {
  const [v, setV] = useState(valor)
  const [base, setBase] = useState(valor)
  const [guardando, setGuardando] = useState(false)
  useEffect(() => { setV(valor); setBase(valor) }, [valor])
  // Guarda en Amazon; si dice que no, vuelve al valor de antes (el aviso de error lo da quien guarda)
  const confirmar = async () => {
    // Como en la ficha de campaña de antes: un cambio de más del doble o de menos de la mitad se confirma (una puja mal puesta sale cara)
    if (base > 0 && (v > base * 2 || v < base / 2) && !window.confirm(`¿Seguro? Pasa de ${formato(base)} a ${formato(v)}.`)) return
    setGuardando(true)
    try { await guardar(v); setBase(v) } catch { setV(base) } finally { setGuardando(false) }
  }
  const cambiado = Math.abs(v - base) > 1e-9
  const mover = (dir: 1 | -1) => setV((x) => {
    const n = relativo ? x * (1 + dir * paso) : x + dir * paso
    return Math.min(max, Math.max(min, Math.round(n * 100) / 100))
  })
  const h = pequeno ? 'h-7' : 'h-9'
  return (
    <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <div className={cx('inline-flex items-center rounded-full border bg-white/[0.04] transition', h, cambiado ? 'border-[#F26212]/70 shadow-[0_0_0_3px_rgba(242,98,18,.15)]' : 'border-white/10')}>
        <button disabled={deshabilitado || guardando} onClick={() => mover(-1)} className={cx('grid disabled:opacity-40 place-items-center rounded-full text-[var(--ls-t3)] transition hover:bg-white/[0.08] hover:text-[var(--ls-t1)]', pequeno ? 'h-7 w-7' : 'h-9 w-9')} title={relativo ? `−${Math.round(paso * 100)} %` : undefined}><Minus size={pequeno ? 12 : 14} /></button>
        <span className={cx('min-w-[52px] text-center font-bold tabular-nums', pequeno ? 'text-[12.5px]' : 'text-[15px]', cambiado ? 'text-[#FFB27A]' : 'text-[var(--ls-t1)]')}>{formato(v)}{sufijo && <span className="ml-0.5 text-[11px] font-medium text-[var(--ls-t4)]">{sufijo}</span>}</span>
        <button disabled={deshabilitado || guardando} onClick={() => mover(1)} className={cx('grid disabled:opacity-40 place-items-center rounded-full text-[var(--ls-t3)] transition hover:bg-white/[0.08] hover:text-[var(--ls-t1)]', pequeno ? 'h-7 w-7' : 'h-9 w-9')} title={relativo ? `+${Math.round(paso * 100)} %` : undefined}><Plus size={pequeno ? 12 : 14} /></button>
      </div>
      <AnimatePresence>
        {cambiado && (
          <motion.div initial={{ opacity: 0, scale: 0.8, width: 0 }} animate={{ opacity: 1, scale: 1, width: 'auto' }} exit={{ opacity: 0, scale: 0.8, width: 0 }} className="flex items-center gap-1 overflow-hidden">
            <button disabled={guardando} onClick={() => void confirmar()} className={cx('grid place-items-center rounded-full text-[#FFFFFF]', DEGRADADO, pequeno ? 'h-7 w-7' : 'h-9 w-9')} title="Guardar en Amazon">{guardando ? <Loader2 size={pequeno ? 13 : 15} className="animate-spin" /> : <Check size={pequeno ? 13 : 15} strokeWidth={3} />}</button>
            <button disabled={guardando} onClick={() => setV(base)} className={cx('grid place-items-center rounded-full text-[var(--ls-t4)] hover:text-[var(--ls-t1)]', pequeno ? 'h-7 w-7' : 'h-9 w-9')} title="Deshacer"><RotateCcw size={pequeno ? 12 : 14} /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function Interruptor({ encendido, cambiar, pequeno = false, titulo, deshabilitado = false }: { encendido: boolean; cambiar: (v: boolean) => void | Promise<unknown>; pequeno?: boolean; titulo?: string; deshabilitado?: boolean }) {
  const w = pequeno ? 30 : 38, h = pequeno ? 17 : 21, k = h - 6
  const [ocupado, setOcupado] = useState(false)
  return (
    <button type="button" role="switch" aria-checked={encendido} aria-label={titulo ?? (encendido ? "Encendida" : "Pausada")} disabled={deshabilitado || ocupado} title={titulo} onClick={async (e) => { e.stopPropagation(); setOcupado(true); try { await cambiar(!encendido) } catch { /* el aviso lo da quien cambia */ } finally { setOcupado(false) } }} className={cx('relative shrink-0 rounded-full transition-colors disabled:cursor-not-allowed', ocupado && 'animate-pulse', deshabilitado && 'opacity-40')} style={{ width: w, height: h, background: encendido ? '#F26212' : 'rgba(255,255,255,.1)' }}>
      <motion.span className="absolute top-[3px] block rounded-full bg-[#FFFFFF] shadow" style={{ width: k, height: k }} animate={{ left: encendido ? w - k - 3 : 3 }} transition={{ type: 'spring', stiffness: 500, damping: 32 }} />
    </button>
  )
}

export function Pestanas<K extends string>({ valor, opciones, cambiar, id }: { valor: K; opciones: Array<{ id: K; n: ReactNode; cuenta?: number }>; cambiar: (k: K) => void; id: string }) {
  return (
    <div className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-white/[0.04] p-1">
      {opciones.map((o) => (
        <button key={o.id} onClick={() => cambiar(o.id)} className={cx('relative whitespace-nowrap rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition', valor === o.id ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:text-[var(--ls-t1)]')}>
          {valor === o.id && <motion.span layoutId={`pest-${id}`} className="absolute inset-0 rounded-full bg-white/[0.1] ring-1 ring-white/10" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <span className="relative flex items-center gap-1.5">{o.n}{o.cuenta != null && <span className="rounded-full bg-white/[0.08] px-1.5 text-[10.5px] tabular-nums text-[var(--ls-t3)]">{o.cuenta}</span>}</span>
        </button>
      ))}
    </div>
  )
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-px font-mono text-[10.5px] text-[var(--ls-t4)]">{children}</kbd>
}

/* ---------------------------------------------------------------- fichas, etiquetas y estados (sin pastillas teñidas ni emojis) */

/** Una búsqueda (keyword o ASIN) como ficha: esquinas de 7 px, fondo neutro y el signo dice qué le pasó (+ entró, − se excluyó) */
export function Termino({ texto, signo, dato, title }: { texto: string; signo?: '+' | '−'; dato?: string; title?: string }) {
  return (
    <span title={title} className="inline-flex h-[26px] max-w-full items-center gap-1.5 rounded-[7px] border border-white/[0.08] bg-[linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.018))] pl-1.5 pr-2 text-[12px] shadow-[inset_0_1px_0_rgba(255,255,255,.045)] transition-colors hover:border-white/[0.18] hover:bg-white/[0.07]">
      {signo && <span className={cx('w-2.5 shrink-0 text-center font-mono text-[13px] font-semibold leading-none', signo === '+' ? 'text-[#4ADE80]' : 'text-[#F87171]')}>{signo}</span>}
      <span className={cx('truncate', signo === '−' ? 'text-[var(--ls-t2)]' : 'text-[var(--ls-t1)]')}>{texto}</span>
      {dato && <span className="shrink-0 border-l border-white/[0.08] pl-1.5 text-[11px] tabular-nums text-[var(--ls-t4)]">{dato}</span>}
    </span>
  )
}

/** Etiqueta neutra: el color va en un cuadradito (o un icono), el texto siempre en tinta normal */
export function Etiqueta({ color, icono: Icono, children, className, title }: { color?: string; icono?: LucideIcon; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cx('inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[6px] border border-white/[0.08] bg-white/[0.03] px-1.5 py-px text-[10.5px] font-semibold text-[var(--ls-t2)]', className)}>
      {color && <i className="h-[7px] w-[7px] rounded-[2px]" style={{ background: color }} />}
      {Icono && <Icono size={11} strokeWidth={2.2} className="text-[var(--ls-t3)]" />}
      {children}
    </span>
  )
}

/** Un estado (agotado, días de stock): icono + texto en el color del estado, sin fondo */
export function Estado({ tono, children, className }: { tono: 'rojo' | 'ambar'; children: ReactNode; className?: string }) {
  const Icono = tono === 'rojo' ? CircleAlert : Clock3
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-semibold', tono === 'rojo' ? 'text-[#F87171]' : 'text-[#E0B341]', className)}>
      <Icono size={12} strokeWidth={2.4} />{children}
    </span>
  )
}

/** El icono de cada clase de cambio (en lugar del emoji) */
export const ICONO_CAMBIO: Record<ClaseCambio, LucideIcon> = { puja: Target, presupuesto: Wallet, negativa: Scissors, cosecha: Sprout, ubicacion: MapPin, estado: Power, alta: Blocks, propuesta: Ban }
export function IconoCambio({ clase, color, size = 13 }: { clase: ClaseCambio; color?: string; size?: number }) {
  const Icono = ICONO_CAMBIO[clase]
  return <Icono size={size} strokeWidth={2.1} className="shrink-0" style={{ color: color ?? 'var(--ls-t3)' }} />
}
/** Quién hizo un cambio: el agente, alguien a mano o la creación de la campaña */
export function IconoQuien({ origen, size = 12 }: { origen: string; size?: number }) {
  const Icono = origen === 'agente' || origen === 'Agente PPC' ? Bot : origen === 'manual' || origen === 'A mano' ? Hand : Blocks
  return <Icono size={size} strokeWidth={2.1} className="inline shrink-0 align-[-2px] text-[var(--ls-t3)]" />
}

/** Un aviso en una ficha, con la raya de color a la izquierda */
export function Aviso({ tono, children }: { tono: 'rojo' | 'ambar' | 'verde'; children: ReactNode }) {
  const color = tono === 'rojo' ? 'var(--ls-e-rojo)' : tono === 'ambar' ? 'var(--ls-e-ambar)' : 'var(--ls-e-verde)'
  return (
    <div className={cx(T.tarjeta, 'flex items-start gap-3 px-4 py-3 text-[13px] text-[var(--ls-t2)]')} style={{ boxShadow: `inset 3px 0 0 ${color}` }}>
      {tono === 'verde' ? <Check size={16} className="mt-px shrink-0" style={{ color }} /> : <CircleAlert size={16} className="mt-px shrink-0" style={{ color }} />}
      <div className="min-w-0">{children}</div>
    </div>
  )
}

'use client'

/*
 * PPC · «TODOS LOS CLIENTES» EN BALDOSAS (la pantalla de inicio del módulo, sin cliente en la URL). Lo mismo que el panel de antes (avisos primero, buscar, ordenar, «Mis cuentas»,
 * tarjetas o tabla, pulsar para entrar) con el estilo del módulo: el fondo elegido, cristal y, de cada cliente, más de sus campañas a vista de pájaro: la serie de 14 días, el TACoS,
 * lo gastado HOY frente a sus presupuestos (y las campañas sin presupuesto), en qué tipo de campaña se va el gasto, sus productos que más gastan y lo que ha hecho el agente.
 * Solo pinta: las cifras llegan hechas del servidor (lib/ads/panel-clientes.ts), en euros.
 */
import { useEffect, useId, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { ArrowRight, ArrowUpDown, Bot, CircleAlert, LayoutGrid, Rows3, Search, Wallet } from 'lucide-react'
import { MercadoDeImagenes } from '@/components/productos/ImagenDeProducto'
import { mktDePais } from '@/lib/productos/imagenes'
import type { ClientePpc, DiaPpc, PanelPpc, SumaPpc } from '@/lib/ads/panel-ppc-tipos'
import { bandera } from '../piezas'
import { Cifra, Foto, colorAcos, cx } from './comun'
import { ChipDelta, ElegirFondo, Fondo } from './fondo'
import { ACENTO_ROL, C_GASTO, C_VENTAS, DEGRADADO, Pestanas, T } from './tema'

/* ---------------------------------------------------------------- formatos */
const eur = (n: number) => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2, maximumFractionDigits: Math.abs(n) >= 1000 ? 0 : 2 })
const eur0 = (n: number) => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const pct = (f: number | null, dec = 1) => (f == null ? '—' : `${(f * 100).toLocaleString('es-ES', { maximumFractionDigits: dec })} %`)
const num = (n: number) => n.toLocaleString('es-ES')
const acosDe = (s: SumaPpc) => (s.ventas > 0 ? s.gasto / s.ventas : null)
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const fechaCorta = (f: string) => { const d = new Date(`${f}T12:00:00Z`); return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}` }
const ROJO = '#F87171', AMBAR = '#F5B942', VERDE = '#34D399', GRIS_ROL = '#8A919C'
/** El tipo de campaña, con su color de siempre (el de sus etiquetas en Campañas) */
const ROL: Record<string, { n: string; color: string }> = {
  'AUTO RADAR': { n: 'Auto', color: ACENTO_ROL['AUTO RADAR'] },
  'MANUAL AMPLIA': { n: 'Amplia', color: ACENTO_ROL['MANUAL AMPLIA'] },
  'MANUAL EXACTA / DOMINIO': { n: 'Exacta dominio', color: ACENTO_ROL['MANUAL EXACTA / DOMINIO'] },
  'MANUAL EXACTA / ESTABILIDAD': { n: 'Exacta estabilidad', color: ACENTO_ROL['MANUAL EXACTA / ESTABILIDAD'] },
  'ATAQUE ASIN': { n: 'Ataque ASIN', color: ACENTO_ROL['ATAQUE ASIN'] },
  OTRAS: { n: 'Otras', color: GRIS_ROL },
}
const iniciales = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join('') || '·'
/** Con publicidad ESTA semana (o hoy): los demás van al final, en pequeño */
const activo = (c: ClientePpc) => c.ahora.gasto + c.ahora.ventas > 0 || (c.hoy?.gasto ?? 0) > 0

type Orden = 'aviso' | 'ventas' | 'gasto' | 'acos' | 'tacos' | 'hoy' | 'nombre'
const ORDENES: Array<{ id: Orden; n: string }> = [
  { id: 'aviso', n: 'Lo urgente primero' },
  { id: 'ventas', n: 'Más ventas' },
  { id: 'gasto', n: 'Más gasto' },
  { id: 'acos', n: 'Más ACoS' },
  { id: 'tacos', n: 'Más TACoS' },
  { id: 'hoy', n: 'Más presupuesto gastado hoy' },
  { id: 'nombre', n: 'Por nombre' },
]

export function PanelTodos({ datos, yoId = null }: { datos: PanelPpc; yoId?: string | null }) {
  const { clientes, total } = datos
  const mias = yoId ? clientes.filter((c) => c.responsable?.id === yoId).length : 0
  // «Mis cuentas» por defecto si quien mira lleva alguna (como en el panel de antes)
  const [soloMias, setSoloMias] = useState(mias > 0)
  const [q, setQ] = useState('')
  const [orden, setOrden] = useState<Orden>('aviso')
  const [vista, setVista] = useState<'tarjetas' | 'tabla'>('tarjetas')
  const base = soloMias && mias > 0 ? clientes.filter((c) => c.responsable?.id === yoId) : clientes
  const conAviso = base.filter((c) => c.aviso).length

  const lista = useMemo(() => {
    const t = q.trim().toLowerCase()
    const valor = (c: ClientePpc): number => {
      if (orden === 'ventas') return c.ahora.ventas
      if (orden === 'gasto') return c.ahora.gasto
      if (orden === 'acos') return acosDe(c.ahora) ?? -1
      if (orden === 'tacos') return c.tacos ?? -1
      if (orden === 'hoy') return c.hoy && c.hoy.presupuesto > 0 ? c.hoy.gasto / c.hoy.presupuesto : -1
      return 0
    }
    return base
      .filter((c) => !t || c.nombre.toLowerCase().includes(t) || c.paises.some((p) => p.pais.toLowerCase() === t) || (c.responsable?.nombre ?? '').toLowerCase().includes(t))
      .sort((a, b) => {
        if (orden === 'nombre') return a.nombre.localeCompare(b.nombre, 'es')
        if (orden === 'aviso')
          return (
            Number(Boolean(b.aviso)) - Number(Boolean(a.aviso)) ||
            (b.aviso?.tono === 'rojo' ? 1 : 0) - (a.aviso?.tono === 'rojo' ? 1 : 0) ||
            b.masAvisos.length - a.masAvisos.length ||
            Number(activo(b)) - Number(activo(a)) ||
            b.ahora.ventas - a.ahora.ventas ||
            a.nombre.localeCompare(b.nombre, 'es')
          )
        return valor(b) - valor(a) || a.nombre.localeCompare(b.nombre, 'es')
      })
  }, [base, q, orden])
  const conDatos = lista.filter(activo)
  const quietos = lista.filter((c) => !activo(c))

  return (
    <div className="ppc-bento sin-transiciones relative isolate -m-4 min-h-[calc(100dvh-var(--cab-hueco,0px)-var(--barra-hueco,0px))] text-[var(--ls-t1)] sm:-m-6 lg:-m-8">
      <Fondo />
      <div className="relative mx-auto w-full max-w-[1720px] px-3 pb-10 pt-4 sm:px-6 sm:pt-6 lg:px-8">
        {/* cabecera */}
        <div className="flex flex-wrap items-center gap-3">
          <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-[14px] text-[12px] font-black text-[#FFFFFF]', DEGRADADO)}>PPC</span>
          <div className="min-w-0 flex-1">
            <h1 className={cx(T.titulo, 'leading-tight')}>PPC · Amazon Ads</h1>
            <p className="text-[12.5px] text-[var(--ls-t3)]">Todos los clientes con publicidad: los últimos 7 días frente a los 7 anteriores, en euros. Pulsa uno para entrar.</p>
          </div>
          <div className="hidden w-[220px] sm:block"><ElegirFondo /></div>
        </div>

        <Resumen total={total} n={clientes.length} />

        {/* buscar, ordenar y vista */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {mias > 0 && <Pestanas id="todos-mias" valor={soloMias ? 'mias' : 'todas'} cambiar={(v) => setSoloMias(v === 'mias')} opciones={[{ id: 'mias', n: 'Mis cuentas', cuenta: mias }, { id: 'todas', n: 'Todas', cuenta: clientes.length }]} />}
          <label className="relative flex h-10 min-w-0 flex-1 items-center rounded-full border border-white/10 bg-[rgba(23,25,28,.55)] backdrop-blur-xl sm:max-w-[320px]">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[var(--ls-t4)]" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Buscar entre ${clientes.length} clientes`} aria-label="Buscar cliente" className="h-full w-full bg-transparent pl-10 pr-4 text-[16px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)] sm:text-[13px]" />
          </label>
          <label className="relative inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-white/10 bg-[rgba(23,25,28,.55)] px-3.5 text-[12.5px] text-[var(--ls-t2)] backdrop-blur-xl">
            <ArrowUpDown className="h-[14px] w-[14px] text-[var(--ls-t4)]" aria-hidden />
            <select value={orden} onChange={(e) => setOrden(e.target.value as Orden)} aria-label="Ordenar" className="max-w-[150px] cursor-pointer bg-transparent text-[16px] outline-none sm:max-w-none sm:text-[12.5px] [&>option]:bg-[#17191C]">
              {ORDENES.map((o) => <option key={o.id} value={o.id}>{o.n}</option>)}
            </select>
          </label>
          <div className="ml-auto hidden md:block">
            <Pestanas id="todos-vista" valor={vista} cambiar={setVista} opciones={[{ id: 'tarjetas', n: <><LayoutGrid size={14} />Tarjetas</> }, { id: 'tabla', n: <><Rows3 size={14} />Tabla</> }]} />
          </div>
        </div>
        {conAviso > 0 && orden === 'aviso' && !q && (
          <p className="mt-2.5 flex items-center gap-1.5 px-1 text-[12px] text-[var(--ls-t3)]">
            <CircleAlert className="h-3.5 w-3.5 text-[#F5B942]" aria-hidden /> {conAviso} {conAviso === 1 ? 'cliente necesita' : 'clientes necesitan'} que les mires algo: van primero.
          </p>
        )}

        {lista.length === 0 ? (
          <p className="py-16 text-center text-[13px] text-[var(--ls-t4)]">{clientes.length ? 'Ningún cliente se llama así.' : 'Ningún cliente tiene datos de publicidad todavía.'}</p>
        ) : vista === 'tabla' ? (
          <Tabla lista={lista} />
        ) : (
          <>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 2xl:grid-cols-3">
              {conDatos.map((c, i) => <Baldosa key={c.id} c={c} i={i} />)}
            </div>
            {quietos.length > 0 && (
              <>
                <div className="mb-2 mt-6 px-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--ls-t4)]">Sin publicidad esta semana</div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                  {quietos.map((c, i) => <Quieto key={c.id} c={c} i={i} />)}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  )
}

/* ================================================================ LAS CIFRAS DE TODOS */
function Resumen({ total, n }: { total: PanelPpc['total']; n: number }) {
  const a = total.ahora, b = total.antes
  const acos = acosDe(a), acosAntes = acosDe(b)
  const hoy = total.hoy
  const usoHoy = hoy && hoy.presupuesto > 0 ? hoy.gasto / hoy.presupuesto : null
  return (
    <div className="mt-5 grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
      <Cristal i={0} className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ls-t4)]">Ventas por publicidad · 7 días · {n} clientes</div>
            <Cifra valor={a.ventas} formato={eur0} className="mt-1 block text-[38px] font-semibold leading-none tracking-[-0.04em] tabular-nums" />
            <div className="mt-2 flex items-center gap-2 text-[12px] text-[var(--ls-t4)]"><ChipDelta actual={a.ventas} anterior={b.ventas} /><span className="tabular-nums">semana anterior {eur0(b.ventas)}</span></div>
          </div>
          <Leyenda />
        </div>
        <Grafico serie={total.serie} alto={150} className="-mx-1 mt-3" />
      </Cristal>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Mini i={1} rotulo="Gasto · 7 días" valor={eur0(a.gasto)} pie={<ChipDelta actual={a.gasto} anterior={b.gasto} inverso />} sub={`antes ${eur0(b.gasto)}`} />
        <Mini i={2} rotulo="ACoS" valor={pct(acos)} color={acos == null ? undefined : acos > 0.35 ? ROJO : acos > 0.25 ? AMBAR : VERDE} pie={acos != null && acosAntes != null ? <ChipDelta actual={acos} anterior={acosAntes} inverso /> : null} sub={`antes ${pct(acosAntes)}`} />
        <Mini i={3} rotulo="TACoS" valor={pct(total.tacos)} sub="publicidad / ventas totales" title="Lo gastado en publicidad (Products, Brands y Display) entre TODAS las ventas (también las orgánicas) de los productos anunciados, 7 días" />
        <Mini i={4} rotulo="Pedidos" valor={num(a.pedidos)} pie={<ChipDelta actual={a.pedidos} anterior={b.pedidos} />} sub={`${num(a.clics)} clics`} />
        <Mini i={5} rotulo="Hoy" valor={hoy ? eur0(hoy.gasto) : '—'} sub={hoy ? `de ${eur0(hoy.presupuesto)} de presupuesto` : 'sin leer hoy'} barra={usoHoy}
          title={hoy ? `Lo gastado hoy (hora de cada país) frente a la suma de los presupuestos diarios de las campañas activas.${hoy.sinPresupuesto ? ` ${hoy.sinPresupuesto} campañas ya se han quedado sin presupuesto.` : ''}` : undefined} />
        <Mini i={6} rotulo="Cambios del agente" valor={num(total.cambiosAgente)} sub="aplicados en 7 días" icono={<Bot size={14} className="text-[#FF8A3D]" />} title="Pujas, presupuestos, negativas, cosechas y estados que el agente PPC ha cambiado en Amazon en los últimos 7 días, en todas las cuentas" />
      </div>
    </div>
  )
}

function Cristal({ children, className, i = 0, acento = '#F26212' }: { children: ReactNode; className?: string; i?: number; acento?: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.04, 0.3), duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className={cx('relative min-w-0 overflow-hidden rounded-[22px] border border-white/[0.07] backdrop-blur-xl', className)}
      style={{ background: `radial-gradient(140% 90% at 100% 0%, color-mix(in srgb, ${acento} 10%, transparent) 0%, transparent 58%), linear-gradient(180deg, rgba(255,255,255,0.045), rgba(255,255,255,0) 42%), rgba(23,25,28,.58)`, boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 14px 34px -20px rgba(0,0,0,0.75)' }}
    >
      {children}
    </motion.div>
  )
}

function Mini({ rotulo, valor, sub, pie, color, barra, icono, title, i }: { rotulo: string; valor: string; sub?: string; pie?: ReactNode; color?: string; barra?: number | null; icono?: ReactNode; title?: string; i: number }) {
  return (
    <Cristal i={i} className="flex flex-col justify-between p-4">
      <div title={title}>
        <div className="flex items-center justify-between gap-2 text-[10.5px] font-semibold uppercase tracking-[0.13em] text-[var(--ls-t4)]"><span className="truncate">{rotulo}</span>{icono}</div>
        <div className="mt-1.5 truncate text-[24px] font-semibold leading-none tracking-[-0.03em] tabular-nums" style={{ color: color ?? 'var(--ls-t1)', textShadow: color ? `0 0 18px color-mix(in srgb, ${color} 35%, transparent)` : undefined }}>{valor}</div>
      </div>
      <div className="mt-2.5">
        {barra != null && <Barra uso={barra} className="mb-2" />}
        <div className="flex min-h-[16px] flex-wrap items-center gap-x-2 text-[11px] text-[var(--ls-t4)]">{pie}{sub && <span className="truncate">{sub}</span>}</div>
      </div>
    </Cristal>
  )
}

/** Lo gastado frente al presupuesto: naranja hasta el 85 %, ámbar después */
function Barra({ uso, className }: { uso: number; className?: string }) {
  const p = Math.max(0, Math.min(1, uso))
  return (
    <div className={cx('h-[6px] overflow-hidden rounded-full bg-white/[0.07]', className)}>
      <motion.div className="h-full rounded-full" initial={{ width: 0 }} animate={{ width: `${p * 100}%` }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} style={{ background: uso >= 0.85 ? AMBAR : 'linear-gradient(90deg, #EA580C, #FF8A3D)' }} />
    </div>
  )
}

function Leyenda() {
  return (
    <div className="flex items-center gap-3 text-[11px] text-[var(--ls-t3)]">
      <span className="flex items-center gap-1.5"><span className="h-[3px] w-3 rounded-full" style={{ background: C_VENTAS }} />Ventas</span>
      <span className="flex items-center gap-1.5"><span className="h-[3px] w-3 rounded-full" style={{ background: C_GASTO }} />Gasto</span>
    </div>
  )
}

/* ================================================================ LA GRÁFICA DE 14 DÍAS (ventas en área, gasto en línea; la semana anterior, más apagada) */
function Grafico({ serie, alto = 92, className, rotulos = true }: { serie: DiaPpc[]; alto?: number; className?: string; rotulos?: boolean }) {
  const caja = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(0)
  const [sobre, setSobre] = useState<number | null>(null)
  useEffect(() => {
    const el = caja.current
    if (!el) return
    const medir = () => setW(Math.round(el.getBoundingClientRect().width))
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const H = alto, PAD = 6, ARR = rotulos ? 8 : 4, ABA = rotulos ? 16 : 3
  const n = serie.length
  const max = Math.max(...serie.map((d) => Math.max(d.ventas, d.gasto)), 1)
  const x = (k: number) => PAD + (k / Math.max(1, n - 1)) * Math.max(1, W - PAD * 2)
  const y = (v: number) => ARR + (1 - Math.max(0, v) / max) * (H - ARR - ABA)
  const camino = (vals: number[]) => {
    const pts = vals.map((v, k) => [x(k), y(v)] as const)
    if (pts.length < 2) return ''
    const dentro = (v: number) => Math.min(H - ABA, Math.max(ARR, v))
    let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
    for (let k = 0; k < pts.length - 1; k++) {
      const p0 = pts[k - 1] ?? pts[k], p1 = pts[k], p2 = pts[k + 1], p3 = pts[k + 2] ?? p2, t = 0.18
      d += ` C ${(p1[0] + (p2[0] - p0[0]) * t).toFixed(1)} ${dentro(p1[1] + (p2[1] - p0[1]) * t).toFixed(1)}, ${(p2[0] - (p3[0] - p1[0]) * t).toFixed(1)} ${dentro(p2[1] - (p3[1] - p1[1]) * t).toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
    }
    return d
  }
  const id = `g${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const dv = camino(serie.map((d) => d.ventas))
  const dg = camino(serie.map((d) => d.gasto))
  const mitad = n > 7 ? (x(n - 8) + x(n - 7)) / 2 : 0
  const s = sobre != null ? serie[sobre] : null
  const mover = (e: MouseEvent) => {
    const r = caja.current?.getBoundingClientRect()
    if (!r || n < 2) return
    const k = Math.round(((e.clientX - r.left - PAD) / Math.max(1, r.width - PAD * 2)) * (n - 1))
    setSobre(Math.max(0, Math.min(n - 1, k)))
  }
  return (
    <div ref={caja} className={cx('relative', className)} style={{ height: H }} onMouseMove={mover} onMouseLeave={() => setSobre(null)}>
      {W > 0 && n > 1 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block overflow-visible" aria-label="Ventas y gasto de los últimos 14 días">
          <defs>
            <linearGradient id={`${id}-v`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C_VENTAS} stopOpacity={0.32} /><stop offset="100%" stopColor={C_VENTAS} stopOpacity={0} /></linearGradient>
            <clipPath id={`${id}-c`}><motion.rect x={0} y={-10} height={H + 20} initial={{ width: 0 }} animate={{ width: W }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} /></clipPath>
            {/* la semana anterior, apagada */}
            <linearGradient id={`${id}-m`} x1="0" y1="0" x2={W} y2="0" gradientUnits="userSpaceOnUse"><stop offset={mitad / W} stopColor="#fff" stopOpacity={0.45} /><stop offset={mitad / W} stopColor="#fff" stopOpacity={1} /></linearGradient>
            <mask id={`${id}-k`}><rect x={0} y={-10} width={W} height={H + 20} fill={`url(#${id}-m)`} /></mask>
          </defs>
          {n > 7 && <rect x={mitad} y={0} width={W - mitad} height={H - ABA + 2} rx={10} fill="rgba(255,255,255,.025)" />}
          <g clipPath={`url(#${id}-c)`} mask={`url(#${id}-k)`}>
            <path d={`${dv} L ${x(n - 1).toFixed(1)} ${H - ABA} L ${x(0).toFixed(1)} ${H - ABA} Z`} fill={`url(#${id}-v)`} />
            <path d={dv} fill="none" stroke={C_VENTAS} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            <path d={dg} fill="none" stroke={C_GASTO} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
          </g>
          {n > 7 && rotulos && (
            <>
              <text x={mitad - 6} y={H - 3} textAnchor="end" fontSize={10} fill="var(--ls-t4)">semana anterior</text>
              <text x={mitad + 6} y={H - 3} fontSize={10} fill="var(--ls-t3)">últimos 7 días</text>
            </>
          )}
          {s && sobre != null && (
            <g>
              <line x1={x(sobre)} x2={x(sobre)} y1={ARR - 4} y2={H - ABA} stroke="rgba(255,255,255,.22)" strokeDasharray="3 3" />
              <circle cx={x(sobre)} cy={y(s.ventas)} r={3.6} fill={C_VENTAS} stroke="#17191C" strokeWidth={1.5} />
              <circle cx={x(sobre)} cy={y(s.gasto)} r={3.2} fill={C_GASTO} stroke="#17191C" strokeWidth={1.5} />
            </g>
          )}
        </svg>
      )}
      {s && sobre != null && W > 0 && rotulos && (
        <div className="pointer-events-none absolute top-0 z-10 w-[148px] rounded-[12px] border border-white/10 bg-[rgba(21,23,27,.96)] px-3 py-2 text-[11.5px] shadow-xl" style={{ left: Math.min(Math.max(0, x(sobre) - 74), W - 148) }}>
          <div className="font-semibold text-[var(--ls-t2)]">{fechaCorta(s.fecha)}</div>
          <div className="mt-1 flex justify-between gap-2"><span className="text-[var(--ls-t4)]">Ventas</span><span className="font-semibold tabular-nums" style={{ color: C_VENTAS }}>{eur(s.ventas)}</span></div>
          <div className="flex justify-between gap-2"><span className="text-[var(--ls-t4)]">Gasto</span><span className="font-semibold tabular-nums" style={{ color: C_GASTO }}>{eur(s.gasto)}</span></div>
          <div className="flex justify-between gap-2"><span className="text-[var(--ls-t4)]">ACoS</span><span className="tabular-nums text-[var(--ls-t2)]">{pct(s.ventas > 0 ? s.gasto / s.ventas : null)}</span></div>
        </div>
      )}
    </div>
  )
}

/* ================================================================ LA BALDOSA DE UN CLIENTE */
function Insignia({ c, lado = 44 }: { c: ClientePpc; lado?: number }) {
  return c.emoji ? (
    <span className="grid shrink-0 place-items-center rounded-[14px] border border-white/[0.08] bg-white/[0.05]" style={{ width: lado, height: lado, fontSize: lado * 0.5 }} aria-hidden>{c.emoji}</span>
  ) : (
    <span className="grid shrink-0 place-items-center rounded-[14px] border border-white/[0.08] bg-white/[0.05] font-black text-[#FF8A3D]" style={{ width: lado, height: lado, fontSize: lado * 0.3 }} aria-hidden>{iniciales(c.nombre)}</span>
  )
}

function Banderas({ c }: { c: ClientePpc }) {
  const max = 6
  return (
    <span className="flex shrink-0 items-center gap-[3px] text-[14px] leading-none">
      {c.paises.slice(0, max).map((p) => <span key={p.pais} title={`${p.pais}: ${eur(p.gasto)} de gasto · ${eur(p.ventas)} en ventas · ACoS ${pct(p.ventas > 0 ? p.gasto / p.ventas : null)} (7 días)`}>{bandera(p.pais)}</span>)}
      {c.paises.length > max && <span className="ml-0.5 text-[11px] font-semibold text-[var(--ls-t4)]">+{c.paises.length - max}</span>}
    </span>
  )
}

function Rotulo({ children, derecha }: { children: ReactNode; derecha?: ReactNode }) {
  return <div className="mb-1.5 flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ls-t4)]"><span>{children}</span>{derecha && <span className="normal-case tracking-normal">{derecha}</span>}</div>
}

function Baldosa({ c, i }: { c: ClientePpc; i: number }) {
  const a = c.ahora, b = c.antes
  const acos = acosDe(a), acosAntes = acosDe(b)
  const acento = c.aviso ? (c.aviso.tono === 'rojo' ? ROJO : AMBAR) : '#F26212'
  const sub = [c.responsable ? `Lleva ${c.responsable.nombre}` : null, c.otraMoneda.length ? `${c.otraMoneda.join(', ')} pasado a €` : null].filter(Boolean).join(' · ')
  const gastoRoles = c.roles.reduce((x, r) => x + r.gasto, 0)
  const uso = c.hoy && c.hoy.presupuesto > 0 ? c.hoy.gasto / c.hoy.presupuesto : null
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.05, 0.4), duration: 0.5, ease: [0.16, 1, 0.3, 1] }} whileHover={{ y: -3 }} className="min-w-0">
      <Link
        href={c.href}
        className="group relative flex h-full flex-col overflow-hidden rounded-[24px] border p-5 backdrop-blur-xl transition-[border-color,box-shadow] duration-300"
        style={{
          borderColor: c.aviso ? `color-mix(in srgb, ${acento} 38%, transparent)` : 'rgba(255,255,255,.07)',
          background: `radial-gradient(130% 80% at 100% 0%, color-mix(in srgb, ${acento} 13%, transparent) 0%, transparent 55%), linear-gradient(180deg, rgba(255,255,255,0.045), rgba(255,255,255,0) 40%), rgba(23,25,28,.6)`,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 18px 40px -24px rgba(0,0,0,0.8)',
        }}
      >
        <div className="absolute inset-x-6 top-0 h-[2px] rounded-full opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ background: `linear-gradient(90deg, transparent, ${acento}, transparent)` }} />
        {/* quién */}
        <div className="flex items-center gap-3">
          <Insignia c={c} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-[17px] font-black tracking-tight group-hover:text-[#FFB27A]">{c.nombre}</div>
            <div className="truncate text-[11.5px] text-[var(--ls-t4)]">{sub || `${c.paises.length} ${c.paises.length === 1 ? 'país' : 'países'}`}</div>
          </div>
          <Banderas c={c} />
          <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ls-t4)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ls-t1)]" aria-hidden />
        </div>

        {/* avisos: una franja con su color a la izquierda, sin pastilla */}
        {c.aviso && (
          <div className="-mx-5 mt-3 border-y border-white/[0.05] bg-white/[0.02] px-5 py-2 text-[12px]" style={{ boxShadow: `inset 3px 0 0 ${acento}` }}>
            <div className="flex items-start gap-1.5 font-medium" style={{ color: acento }}><CircleAlert className="mt-[1px] h-3.5 w-3.5 shrink-0" aria-hidden /><span className="line-clamp-2">{c.aviso.texto}</span></div>
            {c.masAvisos.slice(0, 2).map((x) => <div key={x.texto} className="mt-0.5 line-clamp-1 pl-5 text-[11.5px]" style={{ color: x.tono === 'rojo' ? ROJO : 'color-mix(in srgb, #F5B942 80%, var(--ls-t3))' }}>{x.texto}</div>)}
            {c.masAvisos.length > 2 && <div className="pl-5 text-[11px] text-[var(--ls-t4)]">y {c.masAvisos.length - 2} más</div>}
          </div>
        )}

        {/* ventas y su gráfica */}
        <div className="mt-4 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--ls-t4)]">Ventas por publicidad · 7 d</div>
            <Cifra valor={a.ventas} formato={eur} className="mt-1 block text-[30px] font-semibold leading-none tracking-[-0.035em] tabular-nums" />
          </div>
          <div className="mb-0.5 flex shrink-0 flex-col items-end gap-0.5 text-[11px] text-[var(--ls-t4)]"><ChipDelta actual={a.ventas} anterior={b.ventas} /><span className="tabular-nums">antes {eur(b.ventas)}</span></div>
        </div>
        <Grafico serie={c.serie} className="-mx-1 mt-2" />

        {/* las cifras */}
        <div className="mt-1 grid grid-cols-2 gap-y-2 rounded-[14px] border border-white/[0.06] bg-white/[0.035] py-2 sm:grid-cols-4 sm:gap-y-0 sm:divide-x sm:divide-white/[0.07]">
          <Dato texto="Gasto" valor={eur(a.gasto)} pie={<ChipDelta actual={a.gasto} anterior={b.gasto} inverso />} />
          <Dato texto={`ACoS · obj ${c.acosObjetivo}`} valor={pct(acos)} color={acos == null ? undefined : colorAcos(acos * 100, c.acosObjetivo)} pie={acos != null && acosAntes != null ? <ChipDelta actual={acos} anterior={acosAntes} inverso /> : null} title={`Semana anterior: ${pct(acosAntes)}. Objetivo: la media de sus productos, ${c.acosObjetivo} %`} />
          <Dato texto="TACoS" valor={pct(c.tacos)} color={c.tacos != null && c.tacosObjetivo != null ? (c.tacos * 100 > c.tacosObjetivo ? AMBAR : undefined) : undefined} pie={c.tacosObjetivo != null && c.tacos != null ? <span className="text-[10.5px] text-[var(--ls-t4)]">obj {c.tacosObjetivo} %</span> : null} title="Publicidad entre las ventas totales (con las orgánicas) de sus productos anunciados, 7 días" />
          <Dato texto="Pedidos" valor={num(a.pedidos)} pie={<ChipDelta actual={a.pedidos} anterior={b.pedidos} />} title={`${num(a.clics)} clics · CPC ${a.clics ? eur(a.gasto / a.clics) : '—'}`} />
        </div>

        {/* hoy */}
        {c.hoy && (
          <div className="mt-4" title="Lo gastado hoy (hora de su país) frente a la suma de los presupuestos diarios de sus campañas activas">
            <Rotulo derecha={<span className="text-[11.5px] tabular-nums text-[var(--ls-t3)]"><b className="font-semibold text-[var(--ls-t1)]">{eur(c.hoy.gasto)}</b> de {eur(c.hoy.presupuesto)}</span>}><span className="inline-flex items-center gap-1.5"><Wallet size={11} />Hoy</span></Rotulo>
            <Barra uso={uso ?? 0} />
            <div className="mt-1.5 flex flex-wrap gap-x-3 text-[11.5px] text-[var(--ls-t4)]">
              <span><b className="font-semibold text-[var(--ls-t2)]">{num(c.hoy.activas)}</b> campañas activas{c.hoy.pausadas ? ` · ${num(c.hoy.pausadas)} en pausa` : ''}</span>
              {c.hoy.sinPresupuesto > 0 && <span style={{ color: AMBAR }}>{num(c.hoy.sinPresupuesto)} sin presupuesto ya</span>}
              {c.sbsd && <span>Brands y Display: {c.sbsd.campanas} · {eur(c.sbsd.gasto)}</span>}
            </div>
          </div>
        )}

        {/* en qué se va el gasto */}
        {gastoRoles > 0 && (
          <div className="mt-4">
            <Rotulo>En qué se va el gasto</Rotulo>
            <div className="flex h-[8px] gap-[2px] overflow-hidden rounded-full">
              {c.roles.map((r) => (
                <motion.div key={r.rol} className="h-full first:rounded-l-full last:rounded-r-full" initial={{ flexGrow: 0 }} animate={{ flexGrow: r.gasto }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} style={{ flexBasis: 0, background: (ROL[r.rol] ?? ROL.OTRAS).color }}
                  title={`${(ROL[r.rol] ?? ROL.OTRAS).n}: ${eur(r.gasto)} de gasto · ${eur(r.ventas)} en ventas · ACoS ${pct(r.ventas > 0 ? r.gasto / r.ventas : null)}`} />
              ))}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--ls-t3)]">
              {c.roles.slice(0, 5).map((r) => (
                <span key={r.rol} className="inline-flex items-center gap-1.5 whitespace-nowrap"><span className="h-[7px] w-[7px] rounded-full" style={{ background: (ROL[r.rol] ?? ROL.OTRAS).color }} />{(ROL[r.rol] ?? ROL.OTRAS).n}<span className="tabular-nums text-[var(--ls-t4)]">{Math.round((r.gasto / gastoRoles) * 100)} %</span></span>
              ))}
            </div>
          </div>
        )}

        {/* los productos que más gastan */}
        {c.top.length > 0 && (
          <div className="mt-4">
            <Rotulo derecha={<span className="text-[10.5px] text-[var(--ls-t4)]">gasto · ACoS</span>}>Lo que más gasta</Rotulo>
            <div className="space-y-1">
              {c.top.map((p) => {
                const ac = p.ventas > 0 ? p.gasto / p.ventas : null
                return (
                  <div key={p.asin} className="flex items-center gap-2.5 rounded-[12px] px-1 py-1 transition-colors group-hover:bg-white/[0.02]">
                    <MercadoDeImagenes.Provider value={mktDePais(p.pais)}><Foto asin={p.asin} lado={30} redondo={8} /></MercadoDeImagenes.Provider>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] capitalize text-[var(--ls-t2)]" title={`${p.nombre} · ${p.asin}`}>{p.nombre.toLowerCase()}</span>
                    <span className="shrink-0 text-[12px] font-semibold tabular-nums">{eur(p.gasto)}</span>
                    <span className="w-[54px] shrink-0 text-right text-[12px] font-semibold tabular-nums" style={{ color: ac == null ? (p.gasto > 0 ? ROJO : 'var(--ls-t4)') : colorAcos(ac * 100, c.acosObjetivo) }}>{ac == null ? 'sin venta' : pct(ac, 0)}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* el agente */}
        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between gap-3 border-t border-white/[0.06] pt-3 text-[11.5px]">
            <Agente c={c} />
            <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[var(--ls-t4)] transition-colors group-hover:text-[#FF8A3D]">Entrar<ArrowRight size={12} /></span>
          </div>
        </div>
      </Link>
    </motion.div>
  )
}

function Dato({ texto, valor, pie, color, title }: { texto: string; valor: string; pie?: ReactNode; color?: string; title?: string }) {
  return (
    <div className="min-w-0 px-2.5" title={title}>
      <div className="truncate text-[9.5px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">{texto}</div>
      <div className="truncate text-[14.5px] font-semibold tabular-nums" style={{ color: color ?? 'var(--ls-t1)' }}>{valor}</div>
      <div className="h-[15px] whitespace-nowrap [&_*]:!text-[10.5px]">{pie}</div>
    </div>
  )
}

const ESTADO_AGENTE: Record<string, { n: string; color: string }> = {
  activo: { n: 'Agente activo', color: VERDE },
  ensayo: { n: 'Agente en ensayo', color: '#7DB1FF' },
  frenado: { n: 'Agente frenado', color: ROJO },
  apagado: { n: 'Agente apagado', color: 'var(--ls-t4)' },
}
function Agente({ c }: { c: ClientePpc }) {
  if (!c.agente) return <span className="flex items-center gap-1.5 text-[var(--ls-t4)]"><Bot size={13} />Sin agente</span>
  const e = ESTADO_AGENTE[c.agente.estado] ?? { n: `Agente: ${c.agente.estado}`, color: 'var(--ls-t3)' }
  return (
    <span className="flex min-w-0 items-center gap-2 text-[var(--ls-t3)]">
      <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: e.color, boxShadow: `0 0 8px ${e.color}` }} />
      <span className="truncate"><b className="font-semibold text-[var(--ls-t2)]">{e.n}</b>{c.agente.cambios7 > 0 && ` · ${num(c.agente.cambios7)} ${c.agente.cambios7 === 1 ? 'cambio' : 'cambios'} en 7 días`}</span>
    </span>
  )
}

/** Un cliente sin publicidad en las dos semanas: pequeño, al final */
function Quieto({ c, i }: { c: ClientePpc; i: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.04, 0.3), duration: 0.4 }}>
      <Link href={c.href} className="group flex items-center gap-3 rounded-[18px] border border-white/[0.06] bg-[rgba(23,25,28,.5)] px-4 py-3 backdrop-blur-xl transition hover:border-white/[0.12] hover:bg-[rgba(30,32,36,.6)]">
        <Insignia c={c} lado={34} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13.5px] font-bold text-[var(--ls-t2)] group-hover:text-[var(--ls-t1)]">{c.nombre}</div>
          <div className="truncate text-[11px] text-[var(--ls-t4)]">{c.aviso?.texto ?? c.sinDatos ?? (c.antes.gasto + c.antes.ventas > 0 ? `0 € esta semana · la anterior, ${eur(c.antes.gasto)} de gasto y ${eur(c.antes.ventas)} en ventas` : '0 € de gasto en 14 días')}</div>
        </div>
        <Banderas c={c} />
        <ArrowRight className="h-4 w-4 shrink-0 text-[var(--ls-t4)] transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
    </motion.div>
  )
}

/* ================================================================ LA TABLA */
function Tabla({ lista }: { lista: ClientePpc[] }) {
  const th = 'px-3 py-3 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)] whitespace-nowrap'
  return (
    <div className={cx(T.tarjeta, 'mt-3 overflow-x-auto')}>
      <table className="w-full min-w-[1100px] text-[13px]">
        <thead className="border-b border-white/[0.07]">
          <tr>
            <th className={cx(th, 'pl-5 text-left')}>Cliente</th>
            <th className={cx(th, 'text-right')}>Ventas 7 d</th>
            <th className={cx(th, 'text-left')}>14 días</th>
            <th className={cx(th, 'text-right')}>Gasto</th>
            <th className={cx(th, 'text-right')}>ACoS</th>
            <th className={cx(th, 'text-right')}>TACoS</th>
            <th className={cx(th, 'text-right')}>Pedidos</th>
            <th className={cx(th, 'text-left')}>Hoy</th>
            <th className={cx(th, 'text-right')}>Campañas</th>
            <th className={cx(th, 'text-right')}>Agente</th>
            <th className={cx(th, 'pr-5 text-left')}>Aviso</th>
          </tr>
        </thead>
        <tbody>
          {lista.map((c) => {
            const acos = acosDe(c.ahora)
            const uso = c.hoy && c.hoy.presupuesto > 0 ? c.hoy.gasto / c.hoy.presupuesto : null
            const quieto = !activo(c)
            return (
              <tr key={c.id} className={cx('border-b border-white/[0.05] last:border-0', T.fila, quieto && 'opacity-55')}>
                <td className="py-2.5 pl-5 pr-3">
                  <Link href={c.href} className="flex items-center gap-2.5">
                    <Insignia c={c} lado={32} />
                    <span className="min-w-0">
                      <span className="block truncate font-bold text-[var(--ls-t1)] hover:text-[#FFB27A]">{c.nombre}</span>
                      <span className="block truncate text-[11px] text-[var(--ls-t4)]">{c.paises.map((p) => bandera(p.pais)).join(' ')}{c.responsable ? ` · ${c.responsable.nombre}` : ''}</span>
                    </span>
                  </Link>
                </td>
                <td className="px-3 text-right"><div className="font-semibold tabular-nums">{eur(c.ahora.ventas)}</div><ChipDelta actual={c.ahora.ventas} anterior={c.antes.ventas} /></td>
                <td className="w-[150px] px-3">{!quieto && <Grafico serie={c.serie} alto={36} rotulos={false} />}</td>
                <td className="px-3 text-right"><div className="tabular-nums">{eur(c.ahora.gasto)}</div><ChipDelta actual={c.ahora.gasto} anterior={c.antes.gasto} inverso /></td>
                <td className="px-3 text-right font-semibold tabular-nums" style={{ color: acos == null ? 'var(--ls-t4)' : colorAcos(acos * 100, c.acosObjetivo) }}>{pct(acos)}</td>
                <td className="px-3 text-right tabular-nums text-[var(--ls-t2)]">{pct(c.tacos)}</td>
                <td className="px-3 text-right tabular-nums">{num(c.ahora.pedidos)}</td>
                <td className="w-[150px] px-3">{c.hoy ? <><div className="mb-1 text-[11.5px] tabular-nums text-[var(--ls-t3)]">{eur(c.hoy.gasto)} <span className="text-[var(--ls-t4)]">de {eur0(c.hoy.presupuesto)}</span></div><Barra uso={uso ?? 0} /></> : <span className="text-[var(--ls-t4)]">—</span>}</td>
                <td className="px-3 text-right text-[12px] tabular-nums text-[var(--ls-t3)]">{c.hoy ? <>{num(c.hoy.activas)} activas{c.hoy.sinPresupuesto ? <div style={{ color: AMBAR }}>{c.hoy.sinPresupuesto} sin presupuesto</div> : null}</> : '—'}</td>
                <td className="px-3 text-right text-[12px] tabular-nums text-[var(--ls-t3)]">{c.agente ? <span style={{ color: (ESTADO_AGENTE[c.agente.estado] ?? { color: undefined }).color }}>{c.agente.estado === 'activo' ? `${num(c.agente.cambios7)} cambios` : (ESTADO_AGENTE[c.agente.estado]?.n ?? c.agente.estado)}</span> : '—'}</td>
                <td className="max-w-[280px] truncate py-2.5 pl-3 pr-5 text-[12px]" style={{ color: c.aviso ? (c.aviso.tono === 'rojo' ? ROJO : AMBAR) : 'var(--ls-t4)' }} title={[c.aviso, ...c.masAvisos].filter(Boolean).map((x) => x!.texto).join('\n')}>
                  {c.aviso ? `${c.aviso.texto}${c.masAvisos.length ? ` (+${c.masAvisos.length})` : ''}` : (c.sinDatos ?? '')}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

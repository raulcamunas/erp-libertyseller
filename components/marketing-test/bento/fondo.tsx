'use client'

/* Marketing Test · baldosas · FONDOS DE PÁGINA (los 5 propios del PPC + TODOS los de Tareas Clientes: animados, degradados, patrones, colores e imagen) y la BALDOSA del tablero del Sellerboard */
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { createPortal } from 'react-dom'
import { ArrowDownRight, ArrowRight, ArrowUpRight, Check, ImagePlus, X } from 'lucide-react'
import { Cifra, cx } from './comun'
// Las listas de Tareas Clientes. Los animados se pintan con su CSS (`tc-fa` de app/globals.css)
import { COLORES_DE_PORTADA, DEGRADADOS as DEGRADADOS_TC, FONDOS_ANIMADOS, PATRONES_DE_FONDO } from '@/lib/tareas-clientes/colores'

/* ---------------------------------------------------------------- qué fondo está puesto (se recuerda en este navegador) */
export type TipoFondo = 'aurora' | 'brasas' | 'rejilla' | 'grano' | 'liso'
export type EleccionFondo = { tipo: 'propio'; valor: TipoFondo } | { tipo: 'animado' | 'degradado' | 'color' | 'imagen'; valor: string }
type Opcion = { id: string; nombre: string }
const ANIMADOS = FONDOS_ANIMADOS as ReadonlyArray<Opcion>
const DEGRADADOS = DEGRADADOS_TC as ReadonlyArray<Opcion & { css: string }>
const PATRONES = PATRONES_DE_FONDO as ReadonlyArray<Opcion & { css: string }>
const COLORES = COLORES_DE_PORTADA as ReadonlyArray<Opcion & { valor: string }>
const CSS_DEGRADADO = new Map([...DEGRADADOS, ...PATRONES].map((d) => [d.id, d.css]))

const GRANO = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`
/** Los 5 hechos para el PPC (naranja de la marca) */
export const FONDOS: Array<{ id: TipoFondo; n: string; muestra: string }> = [
  { id: 'aurora', n: 'Liberty', muestra: 'radial-gradient(circle at 28% 30%, rgba(242,98,18,.95), transparent 58%), radial-gradient(circle at 78% 75%, rgba(38,120,132,.95), transparent 60%), #101113' },
  { id: 'brasas', n: 'Resplandor', muestra: 'radial-gradient(120% 80% at 50% 115%, rgba(242,98,18,1), rgba(160,50,10,.5) 45%, transparent 70%), #0b0b0c' },
  { id: 'rejilla', n: 'Rejilla', muestra: 'radial-gradient(circle at 20% 15%, rgba(242,98,18,.7), transparent 55%), linear-gradient(rgba(255,255,255,.16) 1px, transparent 1px) 0 0/6px 6px, linear-gradient(90deg, rgba(255,255,255,.16) 1px, transparent 1px) 0 0/6px 6px, #111214' },
  { id: 'grano', n: 'Grano', muestra: `${GRANO}, radial-gradient(circle at 25% 20%, rgba(242,98,18,.6), transparent 60%), #16120F` },
  { id: 'liso', n: 'Liso', muestra: '#16181b' },
]

const CLAVE = 'ppc-fondo'
const DEFECTO: EleccionFondo = { tipo: 'propio', valor: 'aurora' }
function leerGuardado(): EleccionFondo {
  try {
    const j = JSON.parse(localStorage.getItem(CLAVE) ?? 'null')
    if (j && typeof j.tipo === 'string' && typeof j.valor === 'string') return j
  } catch { /* nada guardado */ }
  return { tipo: 'propio', valor: 'aurora' }
}
let actual: EleccionFondo = typeof localStorage !== 'undefined' ? leerGuardado() : DEFECTO
const oyentes = new Set<() => void>()
export function ponerFondo(e: EleccionFondo) {
  actual = e
  // Una imagen elegida del ordenador (blob:) solo vive mientras la pestaña está abierta: no se guarda. En el ERP se sube al almacén, como en Tareas Clientes
  try { if (!(e.tipo === 'imagen' && e.valor.startsWith('blob:'))) localStorage.setItem(CLAVE, JSON.stringify(e)) } catch { /* sin almacenamiento */ }
  oyentes.forEach((f) => f())
}
export const useFondo = () => useSyncExternalStore((f) => { oyentes.add(f); return () => { oyentes.delete(f) } }, () => actual, () => DEFECTO)
const igual = (a: EleccionFondo, b: EleccionFondo) => a.tipo === b.tipo && a.valor === b.valor

export function nombreDeFondo(e: EleccionFondo): string {
  if (e.tipo === 'propio') return FONDOS.find((f) => f.id === e.valor)?.n ?? 'Liberty'
  if (e.tipo === 'imagen') return 'Imagen'
  const l: ReadonlyArray<Opcion> = e.tipo === 'animado' ? ANIMADOS : e.tipo === 'color' ? COLORES : [...DEGRADADOS, ...PATRONES]
  return l.find((x) => (e.tipo === 'color' ? (x as Opcion & { valor: string }).valor === e.valor : x.id === e.valor))?.nombre ?? '—'
}

/** Lo mismo que `estiloDePortada(p, true)` de Tareas Clientes: un color liso se pinta como una luz arriba a la izquierda sobre su versión oscura */
function estiloDeTareas(e: EleccionFondo): CSSProperties | null {
  if (e.tipo === 'degradado') { const css = CSS_DEGRADADO.get(e.valor); return css ? { background: css } : null }
  if (e.tipo === 'color') {
    if (!/^#[0-9a-fA-F]{3,8}$/.test(e.valor)) return null
    const c = e.valor
    return { background: `radial-gradient(1100px 560px at 8% -14%, color-mix(in srgb, ${c} 62%, transparent), transparent 72%), linear-gradient(165deg, color-mix(in srgb, ${c} 40%, var(--tc-base)), color-mix(in srgb, ${c} 14%, var(--tc-base)))` }
  }
  if (e.tipo === 'imagen' && /^(https:\/\/[^\s"'()]+|blob:[^\s"'()]+)$/.test(e.valor)) return { backgroundImage: `url("${e.valor}")`, backgroundSize: 'cover', backgroundPosition: 'center' }
  return null
}
const LucesDeTareas = ({ id }: { id: string }) => <div className="tc-fa" data-fa={id}><i /><i /><i /></div>

/* ---------------------------------------------------------------- el fondo: manchas de luz que se mueven despacio (solo transform: no cuesta) */
const Mancha = ({ c, x, y, t, anim, dur }: { c: string; x: string; y: string; t: number; anim: string; dur: number }) => (
  <div className="fondo-mancha absolute rounded-full" style={{ left: x, top: y, width: t, height: t, background: `radial-gradient(circle, ${c}, transparent 64%)`, animation: `${anim} ${dur}s ease-in-out infinite alternate` }} />
)
function Propio({ tipo }: { tipo: TipoFondo }) {
  return (
    <>
      {tipo === 'aurora' && (
        <>
          <Mancha c="rgba(242,98,18,.55)" x="-14%" y="-34%" t={1150} anim="deriva-a" dur={34} />
          <Mancha c="rgba(24,150,160,.50)" x="52%" y="30%" t={1250} anim="deriva-b" dur={42} />
          <Mancha c="rgba(245,185,66,.22)" x="32%" y="-24%" t={820} anim="deriva-c" dur={28} />
          <Mancha c="rgba(60,80,150,.30)" x="-18%" y="52%" t={950} anim="deriva-b" dur={50} />
        </>
      )}
      {tipo === 'brasas' && (
        <>
          <div className="absolute inset-0 bg-[#0B0B0C]" />
          <div className="fondo-mancha absolute inset-x-[-20%] bottom-[-45%] h-[95%]" style={{ background: 'radial-gradient(65% 60% at 50% 100%, rgba(255,110,30,.85), rgba(190,55,8,.42) 42%, transparent 74%)', animation: 'respira 9s ease-in-out infinite alternate' }} />
          <Mancha c="rgba(255,138,61,.40)" x="4%" y="50%" t={760} anim="deriva-c" dur={26} />
          <Mancha c="rgba(255,90,20,.35)" x="60%" y="58%" t={860} anim="deriva-a" dur={32} />
        </>
      )}
      {tipo === 'rejilla' && (
        <>
          <div className="absolute inset-0" style={{ backgroundImage: 'linear-gradient(rgba(255,255,255,.09) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.09) 1px, transparent 1px)', backgroundSize: '34px 34px', maskImage: 'radial-gradient(ellipse 90% 80% at 45% 30%, #000 35%, transparent 85%)', WebkitMaskImage: 'radial-gradient(ellipse 90% 80% at 45% 30%, #000 35%, transparent 85%)' }} />
          <Mancha c="rgba(242,98,18,.48)" x="-8%" y="-38%" t={1050} anim="deriva-a" dur={36} />
          <Mancha c="rgba(24,150,160,.30)" x="68%" y="40%" t={950} anim="deriva-b" dur={44} />
        </>
      )}
      {tipo === 'grano' && (
        <>
          <div className="absolute inset-0 bg-[#16120F]" />
          <Mancha c="rgba(242,98,18,.40)" x="-10%" y="-32%" t={1050} anim="deriva-a" dur={40} />
          <Mancha c="rgba(170,130,90,.38)" x="52%" y="42%" t={1150} anim="deriva-b" dur={48} />
          <div className="absolute inset-0 opacity-[0.22] mix-blend-overlay" style={{ backgroundImage: GRANO }} />
        </>
      )}
      {tipo === 'liso' && <div className="absolute inset-0" style={{ background: 'radial-gradient(120% 80% at 50% -10%, rgba(255,255,255,.035), transparent 60%), #141518' }} />}
    </>
  )
}
export function Fondo() {
  const e = useFondo()
  const estilo = e.tipo !== 'propio' && e.tipo !== 'animado' ? estiloDeTareas(e) : null
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-[#0F1012]">
      <AnimatePresence initial={false}>
        <motion.div key={`${e.tipo}:${e.valor}`} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.7 }}>
          {e.tipo === 'propio' && <Propio tipo={e.valor} />}
          {e.tipo === 'animado' && <LucesDeTareas id={e.valor} />}
          {estilo && <div className="absolute inset-0" style={estilo} />}
          {/* La cortina de Tareas Clientes: oscurece degradados, patrones e imágenes para que el texto se lea (el color liso ya se pinta oscurecido) */}
          {estilo && e.tipo !== 'color' && <div className="absolute inset-0" style={{ background: 'var(--tc-cortina)' }} />}
          {/* viñeta: las esquinas más oscuras, todo más profundo */}
          <div className="absolute inset-0" style={{ background: 'radial-gradient(130% 100% at 50% 40%, transparent 55%, rgba(0,0,0,.45))' }} />
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

/* ---------------------------------------------------------------- el selector (las pestañas de Tareas Clientes, más los 5 del PPC) */
const PESTANAS = [
  { id: 'animado', n: 'Animados' },
  { id: 'degradado', n: 'Degradados' },
  { id: 'patron', n: 'Patrones' },
  { id: 'color', n: 'Colores' },
  { id: 'imagen', n: 'Imagen' },
] as const
type Pestana = (typeof PESTANAS)[number]['id']

function Muestra({ e, nombre, elegido }: { e: EleccionFondo; nombre: string; elegido: boolean }) {
  const estilo: CSSProperties | undefined = e.tipo === 'propio' ? { background: FONDOS.find((f) => f.id === e.valor)?.muestra } : e.tipo === 'degradado' ? { background: CSS_DEGRADADO.get(e.valor) } : e.tipo === 'color' ? { background: e.valor } : undefined
  return (
    <button type="button" title={nombre} aria-pressed={elegido} onClick={() => ponerFondo(e)} className="tc-muestra-portada" style={estilo}>
      {e.tipo === 'animado' && <LucesDeTareas id={e.valor} />}
      <span className="z-[1]">{nombre}</span>
      {elegido && <Check size={12} strokeWidth={3} className="absolute right-1.5 top-1.5 z-[1] rounded-full bg-[#F26212] p-[2px] text-[#FFFFFF]" />}
    </button>
  )
}

function PanelDeFondos({ cerrar, pos }: { cerrar: () => void; pos: { left: number; bottom: number } }) {
  const e = useFondo()
  const [p, setP] = useState<Pestana>(e.tipo === 'propio' || e.tipo === 'animado' ? 'animado' : e.tipo === 'degradado' && e.valor.startsWith('p-') ? 'patron' : (e.tipo as Pestana))
  const [enlace, setEnlace] = useState('')
  const fichero = useRef<HTMLInputElement>(null)
  useEffect(() => { const k = (ev: KeyboardEvent) => ev.key === 'Escape' && cerrar(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k) }, [cerrar])
  const rejilla = 'grid max-h-[360px] grid-cols-3 gap-1.5 overflow-y-auto pr-1'
  return (
    <>
      <div className="fixed inset-0 z-[74]" onClick={cerrar} />
      <motion.div initial={{ opacity: 0, y: 10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} transition={{ duration: 0.18 }} style={{ left: pos.left, bottom: pos.bottom }} className="cristal-fuerte fixed z-[75] w-[410px] max-w-[calc(100vw-24px)] rounded-[20px] border border-white/10 p-3 text-[var(--ls-t1)]">
        <div className="mb-2 flex items-center justify-between px-1">
          <div><div className="text-[13px] font-bold">Fondo de la pantalla</div><div className="text-[11px] text-[var(--ls-t4)]">Los mismos que en Tareas Clientes · ahora: {nombreDeFondo(e)}</div></div>
          <button onClick={cerrar} className="grid h-7 w-7 place-items-center rounded-full text-[var(--ls-t4)] hover:bg-white/[0.08] hover:text-[var(--ls-t1)]"><X size={14} /></button>
        </div>
        <div className="mb-2 flex gap-1 rounded-[10px] bg-white/[0.05] p-0.5">
          {PESTANAS.map((x) => <button key={x.id} onClick={() => setP(x.id)} className={cx('flex-1 whitespace-nowrap rounded-[8px] px-1.5 py-1 text-[11.5px] font-semibold transition', p === x.id ? 'bg-white/[0.1] text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:text-[var(--ls-t1)]')}>{x.n}</button>)}
        </div>
        {p === 'animado' && (
          <div className={rejilla}>
            <div className="col-span-3 px-1 pt-0.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[var(--ls-t4)]">Del PPC</div>
            {FONDOS.map((f) => <Muestra key={f.id} e={{ tipo: 'propio', valor: f.id }} nombre={f.n} elegido={igual(e, { tipo: 'propio', valor: f.id })} />)}
            <div className="col-span-3 px-1 pt-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[var(--ls-t4)]">De Tareas Clientes · {ANIMADOS.length}</div>
            {ANIMADOS.map((f) => <Muestra key={f.id} e={{ tipo: 'animado', valor: f.id }} nombre={f.nombre} elegido={igual(e, { tipo: 'animado', valor: f.id })} />)}
          </div>
        )}
        {p === 'degradado' && <div className={rejilla}>{DEGRADADOS.map((d) => <Muestra key={d.id} e={{ tipo: 'degradado', valor: d.id }} nombre={d.nombre} elegido={igual(e, { tipo: 'degradado', valor: d.id })} />)}</div>}
        {p === 'patron' && <div className={rejilla}>{PATRONES.map((d) => <Muestra key={d.id} e={{ tipo: 'degradado', valor: d.id }} nombre={d.nombre} elegido={igual(e, { tipo: 'degradado', valor: d.id })} />)}</div>}
        {p === 'color' && <div className="grid max-h-[360px] grid-cols-4 gap-1.5 overflow-y-auto pr-1">{COLORES.map((c) => <Muestra key={c.id} e={{ tipo: 'color', valor: c.valor }} nombre={c.nombre} elegido={igual(e, { tipo: 'color', valor: c.valor })} />)}</div>}
        {p === 'imagen' && (
          <div className="space-y-2.5 p-1">
            <input ref={fichero} type="file" accept="image/*" className="hidden" onChange={(ev) => { const f = ev.target.files?.[0]; if (f) ponerFondo({ tipo: 'imagen', valor: URL.createObjectURL(f) }) }} />
            <button onClick={() => fichero.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 py-5 text-[12.5px] font-semibold text-[var(--ls-t2)] hover:bg-white/[0.04]"><ImagePlus size={16} />Elegir una imagen del ordenador</button>
            <div className="flex gap-1.5">
              <input value={enlace} onChange={(ev) => setEnlace(ev.target.value)} placeholder="o pega una dirección https://…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12.5px] outline-none focus:border-[#F26212]" />
              <button disabled={!/^https:\/\/[^\s"'()]+$/.test(enlace.trim())} onClick={() => ponerFondo({ tipo: 'imagen', valor: enlace.trim() })} className="rounded-xl bg-[#F26212] px-3 text-[12px] font-bold text-[#FFFFFF] disabled:opacity-40">Poner</button>
            </div>
            <p className="text-[11px] leading-snug text-[var(--ls-t4)]">Se oscurece con la misma cortina que en Tareas Clientes para que todo se lea. Una imagen del ordenador dura mientras la pestaña esté abierta; una dirección https se queda guardada en este navegador.</p>
          </div>
        )}
      </motion.div>
    </>
  )
}

/** El botón de la barra: enseña el fondo puesto y abre el selector */
export function ElegirFondo() {
  const e = useFondo()
  const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const estilo: CSSProperties | undefined = e.tipo === 'propio' ? { background: FONDOS.find((f) => f.id === e.valor)?.muestra } : e.tipo === 'animado' ? undefined : (estiloDeTareas(e) ?? undefined)
  // El panel sale al lado del botón (la barra del ERP de la izquierda cambia de ancho: se mide el botón al abrir)
  const alternar = () => setPos((x) => { if (x) return null; const r = boton.current?.getBoundingClientRect(); return r ? { left: Math.min(r.right + 12, window.innerWidth - 422), bottom: Math.max(12, window.innerHeight - r.bottom) } : { left: 280, bottom: 16 } })
  return (
    <>
      <button ref={boton} onClick={alternar} className="flex w-full items-center gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-left transition hover:bg-white/[0.05]">
        <span className="relative h-6 w-9 shrink-0 overflow-hidden rounded-md border border-white/15" style={estilo}>{e.tipo === 'animado' && <LucesDeTareas id={e.valor} />}</span>
        <span className="min-w-0 flex-1"><span className="block text-[11.5px] font-semibold text-[var(--ls-t2)]">Fondo</span><span className="block truncate text-[11px] text-[var(--ls-t4)]">{nombreDeFondo(e)}</span></span>
        <span className="text-[11px] font-semibold text-[#FF8A3D]">Cambiar</span>
      </button>
      {/* En un portal: la barra lleva desenfoque y eso atrapa y recorta lo «fixed» que hay dentro */}
      {typeof document !== 'undefined' && createPortal(<div className="ppc-bento sin-transiciones"><AnimatePresence>{pos && <PanelDeFondos pos={pos} cerrar={() => setPos(null)} />}</AnimatePresence></div>, document.body)}
    </>
  )
}

/* ---------------------------------------------------------------- la baldosa del tablero del Sellerboard */
const VERDE = '#34D399', ROJO = '#F87171'
export function ChipDelta({ actual, anterior, inverso = false }: { actual: number; anterior: number | null | undefined; inverso?: boolean }) {
  if (anterior == null || anterior === 0) return null
  const v = (actual - anterior) / Math.abs(anterior)
  if (!Number.isFinite(v) || Math.abs(v) < 0.005) return null
  const bueno = inverso ? v <= 0 : v >= 0
  const F = v >= 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className="inline-flex items-center gap-[1px] text-[11.5px] font-medium tabular-nums" style={{ color: bueno ? VERDE : ROJO }}>
      <F className="h-[13px] w-[13px]" strokeWidth={2.4} />
      {Math.abs(v * 100).toLocaleString('es-ES', { maximumFractionDigits: Math.abs(v) < 0.1 ? 1 : 0 })} %
    </span>
  )
}

/** La curva de la baldosa, dibujada al ancho real (sin estirar), suave y con el punto del último día */
export function MiniCurva({ valores, color, id, viva, alto = 46 }: { valores: number[]; color: string; id: string; viva: boolean; alto?: number }) {
  const caja = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(0)
  useEffect(() => {
    const el = caja.current
    if (!el) return
    const medir = () => setW(Math.round(el.getBoundingClientRect().width))
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const H = alto, PAD = 10, ARR = 6, ABA = 4
  if (valores.length < 2) return <div ref={caja} style={{ height: H }} />
  const max = Math.max(...valores, 1)
  const ancho = Math.max(1, W - PAD * 2)
  const y = (v: number) => ARR + (1 - Math.max(0, v) / max) * (H - ARR - ABA)
  const pts = valores.map((v, k) => [PAD + (k / (valores.length - 1)) * ancho, y(v)] as const)
  const dentro = (v: number) => Math.min(H - ABA, Math.max(ARR, v))
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  for (let k = 0; k < pts.length - 1; k++) {
    const p0 = pts[k - 1] ?? pts[k], p1 = pts[k], p2 = pts[k + 1], p3 = pts[k + 2] ?? p2, t = 0.18
    d += ` C ${(p1[0] + (p2[0] - p0[0]) * t).toFixed(1)} ${dentro(p1[1] + (p2[1] - p0[1]) * t).toFixed(1)}, ${(p2[0] - (p3[0] - p1[0]) * t).toFixed(1)} ${dentro(p2[1] - (p3[1] - p1[1]) * t).toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
  }
  const u = pts[pts.length - 1]
  const area = `${d} L ${u[0].toFixed(1)} ${H} L ${pts[0][0].toFixed(1)} ${H} Z`
  return (
    <div ref={caja} style={{ height: H }}>
      {W > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={`${id}-f`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity={viva ? 0.3 : 0.18} /><stop offset="100%" stopColor={color} stopOpacity={0} /></linearGradient>
            <clipPath id={`${id}-c`}><motion.rect x={0} y={-10} height={H + 20} initial={{ width: 0 }} animate={{ width: W }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }} /></clipPath>
          </defs>
          <g clipPath={`url(#${id}-c)`}>
            <path d={area} fill={`url(#${id}-f)`} />
            <path d={d} fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" opacity={viva ? 1 : 0.85} />
          </g>
          <circle cx={u[0]} cy={u[1]} r={6} fill={color} opacity={0.18} />
          <circle cx={u[0]} cy={u[1]} r={2.8} fill={color} stroke="#17191C" strokeWidth={1.2} />
        </svg>
      )}
    </div>
  )
}

export type DatoBaldosa = { texto: string; valor: string; color?: string; delta?: ReactNode }
export function BaldosaSB({ id, acento, titulo, etiqueta, rotulo, valor, formato, actual, anterior, inverso, vs, serie, datos, pie, onClick, i = 0, elegida = false, grande = 30 }: {
  id: string; acento: string; titulo: string; etiqueta?: string; rotulo: string; valor: number; formato: (n: number) => string; actual?: number; anterior?: number | null; inverso?: boolean; vs?: string
  serie?: number[]; datos: DatoBaldosa[]; pie?: string; onClick?: () => void; i?: number; elegida?: boolean; grande?: number
}) {
  const a = acento
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i * 0.035, 0.14), duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -3 }} onClick={onClick} role={onClick ? 'button' : undefined}
      className={cx('group relative overflow-hidden rounded-[22px] border p-5 backdrop-blur-xl transition-[border-color,box-shadow] duration-300', onClick && 'cursor-pointer')}
      style={{
        borderColor: elegida ? `color-mix(in srgb, ${a} 55%, transparent)` : 'rgba(255,255,255,.07)',
        background: `radial-gradient(140% 90% at 100% 0%, color-mix(in srgb, ${a} ${elegida ? 20 : 12}%, transparent) 0%, transparent 58%), linear-gradient(180deg, rgba(255,255,255,0.045), rgba(255,255,255,0) 42%), rgba(23,25,28,.58)`,
        boxShadow: elegida ? `0 24px 50px -28px ${a}, inset 0 1px 0 rgba(255,255,255,0.07)` : 'inset 0 1px 0 rgba(255,255,255,0.05), 0 14px 34px -20px rgba(0,0,0,0.75)',
      }}
    >
      <div className="absolute inset-x-5 top-0 h-[2px] rounded-full opacity-30 transition-opacity duration-300 group-hover:opacity-100" style={{ background: `linear-gradient(90deg, transparent, ${a}, color-mix(in srgb, ${a} 45%, #fff), transparent)`, opacity: elegida ? 1 : undefined }} />
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <span className="relative h-[8px] w-[8px] shrink-0 rounded-full" style={{ background: a, boxShadow: `0 0 10px ${a}` }} />
          <span className="truncate text-[13px] font-semibold text-[var(--ls-t2)] group-hover:text-[var(--ls-t1)]">{titulo}</span>
        </span>
        {etiqueta && <span className="shrink-0 whitespace-nowrap rounded-full px-[7px] py-[2px] text-[10px] font-medium tabular-nums text-[var(--ls-t3)]" style={{ background: `color-mix(in srgb, ${a} 12%, rgba(255,255,255,.05))` }}>{etiqueta}</span>}
      </div>
      <div className="mt-4 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--ls-t4)]">{rotulo}</div>
      <Cifra valor={valor} formato={formato} className="mt-1 block font-semibold leading-none tracking-[-0.035em] tabular-nums text-[var(--ls-t1)]" style={{ fontSize: grande }} />
      <div className="mt-[7px] flex h-[16px] items-center gap-2 text-[11.5px] text-[var(--ls-t4)]">
        {actual != null && <ChipDelta actual={actual} anterior={anterior} inverso={inverso} />}
        {vs && <span className="tabular-nums">{vs}</span>}
      </div>
      {serie ? <div className="-mx-5 mt-2"><MiniCurva valores={serie} color={a} id={id} viva={elegida} /></div> : <div className="h-3" />}
      <div className={cx('-mt-1 grid divide-x divide-white/[0.07] rounded-[13px] border border-white/[0.06] bg-white/[0.035] py-[8px]', datos.length === 2 ? 'grid-cols-2' : 'grid-cols-3')}>
        {datos.map((x) => (
          <div key={x.texto} className="min-w-0 px-[10px]">
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[var(--ls-t4)]">{x.texto}</div>
            <div className="whitespace-nowrap text-[14.5px] font-semibold tabular-nums" style={{ color: x.color ?? 'var(--ls-t1)', textShadow: x.color ? `0 0 14px color-mix(in srgb, ${x.color} 40%, transparent)` : undefined }}>{x.valor}</div>
            <div className="h-[15px] whitespace-nowrap [&_*]:!text-[10.5px]">{x.delta}</div>
          </div>
        ))}
      </div>
      {pie && <div className="mt-3 inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--ls-t4)] transition-colors group-hover:text-[var(--ls-t2)]">{pie} <ArrowRight className="h-[12px] w-[12px] transition-transform group-hover:translate-x-[2px]" /></div>}
    </motion.div>
  )
}

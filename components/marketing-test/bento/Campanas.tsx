'use client'

/* MARKETING TEST · BALDOSAS · CAMPAÑAS: agrupadas por producto (o todas en una lista); cada una se despliega con su presupuesto, sus pujas, las ubicaciones, las keywords y
   los ASIN con su puja y sus cifras, las negativas, su historial y el día a día. Lo que se toca aquí (presupuesto, encender o pausar, pujas, pausar una keyword) se ESCRIBE en
   Amazon al momento por /api/ads/cuenta/segmentaciones y queda en el log con el nombre de quien lo hizo, como en la ficha de campaña de antes. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Bar, CartesianGrid, ComposedChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDown, ArrowUp, Blocks, Bot, ChevronRight, CircleAlert, FileUp, Hand, Info, Layers, List, Loader2, Megaphone, Plus, Search, Sprout } from 'lucide-react'
import { asinDeCampana } from '@/lib/ads/productos-agrupar'
import { nombreDeTipoSbSd, tipoSbSd, type FilaSbSd } from '@/lib/ads/sbsd-calculo'
import { pujaBaseSugerida } from '@/lib/ads/margen'
import { DetalleSbSd } from '../DetalleSbSd'
import { QUE_HACE as QUE_HACE_SBSD } from '../CrearBrandsDisplay'
import type { Periodo } from '../piezas'
import { useSbSd } from '../useSbSd'
import {
  CAMPANAS6, CLASE_CAMBIO, CUENTA, FIN, OBJETIVO, PERFIL_ID, PRODUCTOS6, QUIEN, ROLES, fechasDe, ROL_COLOR, ROL_CORTO, ROL_QUE_HACE, anteriorDe, claseDe, derivadas, eur, eur2, fraseDe, haceCuanto, hora, hoyMadrid, num, pct, serieDe, suma, sumarDias,
  type Campana6, type ClaseCambio, type Metricas, type Producto6, type Rol, type Ubicaciones, type Ventana,
} from './datos'
import { Delta, Foto, colorAcos, cx } from './comun'
import { ACENTO_ROL, C_GASTO, C_VENTAS, Estado, Etiqueta, IconoCambio, IconoQuien, Interruptor, Paso, Pestanas, T, TOOLTIP, Termino, avisar } from './tema'
import { escribir, useSegmentaciones, type Seg } from './vivo'
import { IconoHelium, abrirHelium, soltarHelium, type PedidoHelium } from './Helium'
import { useSoltar } from './Semillas'
import { NombreProducto } from './NombreProducto'

/* ---------------------------------------------------------------- lo cambiado a mano en esta visita (lo que Amazon ya ha aceptado), para que se vea sin volver a leer la cuenta */
type Ajustes = { activa: Record<string, boolean>; presupuesto: Record<string, number>; defecto: Record<string, number>; puja: Record<string, number>; seg: Record<string, boolean> }
const VACIOS: Ajustes = { activa: {}, presupuesto: {}, defecto: {}, puja: {}, seg: {} }
let AJ: Ajustes = VACIOS
const subs = new Set<() => void>()
export function ajustar(f: (a: Ajustes) => Ajustes) { AJ = f(AJ); subs.forEach((s) => s()) }
export const reiniciarAjustes = () => ajustar(() => VACIOS)
export const useAjustes = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb) } }, () => AJ, () => VACIOS)
export const activaDe = (c: Campana6, a: Ajustes) => a.activa[c.campaignId] ?? !c.pausada
export const presupuestoDe = (c: Campana6, a: Ajustes) => a.presupuesto[c.campaignId] ?? c.presupuesto ?? 0

const corto = (c: Campana6) => (c.rol ? ROL_CORTO[c.rol] : c.resumen)
export const nombreCorto = (c: Campana6) => `${PRODUCTOS6.find((p) => p.asin === c.asin)?.nombre ?? c.resumen} · ${corto(c)}`
const fallo = (e: unknown) => (e instanceof Error ? e.message : 'Amazon no ha aceptado el cambio')

/** Encender o pausar una campaña en Amazon (lo usan la lista y la página del producto) */
export async function cambiarCampana(c: Campana6, activar: boolean) {
  try {
    await escribir(c, { accion: 'estado_campana', activar })
    ajustar((a) => ({ ...a, activa: { ...a.activa, [c.campaignId]: activar } }))
    avisar(`${nombreCorto(c)}: ${activar ? 'encendida' : 'pausada'} en Amazon`, 'Queda en el log con tu nombre')
  } catch (e) {
    avisar(`No se ha podido ${activar ? 'encender' : 'pausar'} ${nombreCorto(c)}`, fallo(e), true)
    throw e
  }
}

export function useMetricas(v: Ventana) {
  return useMemo(() => new Map(CAMPANAS6.map((c) => { const s = serieDe([c.campaignId], v); return [c.campaignId, { m: suma(s), ant: anteriorDe([c.campaignId], v), ventas: s.map((d) => d.ventas), gasto: s.map((d) => d.gasto) }] })), [v])
}
type Met = ReturnType<typeof useMetricas> extends Map<string, infer X> ? X : never

/* ================================================================ PANTALLA */
type Orden = 'gasto' | 'ventas' | 'acos' | 'pedidos' | 'uso'
export function Campanas({ v, abierta, abrir, irProducto, irCrear, irClasica }: { v: Ventana; abierta: string; abrir: (id: string) => void; irProducto: (asin: string) => void; irCrear: (inicio?: { asin: string; brands?: boolean }) => void; irClasica: () => void }) {
  const aj = useAjustes()
  const met = useMetricas(v)
  const marcas = useMarcas(v)
  const [vista, setVista] = useState<'producto' | 'todas'>('producto')
  const [rol, setRol] = useState<Rol | 'todas'>('todas')
  const [estado, setEstado] = useState<'todas' | 'activas' | 'pausadas' | 'cortas'>('todas')
  const [q, setQ] = useState('')
  const [orden, setOrden] = useState<{ por: Orden; desc: boolean }>({ por: 'gasto', desc: true })

  // Las archivadas solo se enseñan si gastaron en el periodo (para que las cifras cuadren)
  const visibles = CAMPANAS6.filter((c) => !c.archivada || (met.get(c.campaignId)?.m.gasto ?? 0) > 0)
  const pasa = (c: Campana6) => {
    if (c.archivada && (met.get(c.campaignId)?.m.gasto ?? 0) === 0) return false
    if (rol !== 'todas' && c.rol !== rol) return false
    const act = activaDe(c, aj)
    if (estado === 'activas' && !act) return false
    if (estado === 'pausadas' && act) return false
    if (estado === 'cortas' && (c.usoPct ?? 0) < 95) return false
    if (q && !`${c.nombre} ${nombreCorto(c)}`.toLowerCase().includes(q.toLowerCase())) return false
    return true
  }
  const valor = (c: Campana6) => { const m = met.get(c.campaignId)!.m; return orden.por === 'acos' ? (derivadas(m).acos ?? 999) : orden.por === 'uso' ? (c.usoPct ?? 0) : m[orden.por] }
  const ordenar = (l: Campana6[]) => l.slice().sort((a, b) => (valor(a) - valor(b)) * (orden.desc ? -1 : 1))
  const lista = ordenar(visibles.filter(pasa))
  const total = suma([...met.values()].map((x) => x.m))
  const totalAnt = anteriorDe(CAMPANAS6.map((c) => c.campaignId), v)
  const d = derivadas(total)
  const cortas = visibles.filter((c) => (c.usoPct ?? 0) >= 95)
  const pausadas = visibles.filter((c) => !activaDe(c, aj)).length
  // Brands y Display: solo con «Todas» (no tienen los 5 papeles), y con el mismo filtro de encendidas o pausadas y la misma búsqueda
  const pasaMarca = (f: FilaMarca) => {
    if (f.estado === 'ARCHIVED' && f.m.gasto === 0) return false
    if (rol !== 'todas' || estado === 'cortas') return false
    if (estado === 'activas' && f.estado !== 'ENABLED') return false
    if (estado === 'pausadas' && f.estado === 'ENABLED') return false
    if (q && !f.nombre.toLowerCase().includes(q.toLowerCase())) return false
    return true
  }
  const marcasVisibles = marcas.filas.filter(pasaMarca)
  const marcasDe = (asin: string) => marcasVisibles.filter((f) => f.asin === asin)
  const marcasSueltas = marcasVisibles.filter((f) => !f.asin || !PRODUCTOS6.some((p) => p.asin === f.asin))
  const nMarcas = marcas.filas.filter((f) => f.estado !== 'ARCHIVED' || f.m.gasto > 0).length
  const conProductos = PRODUCTOS6.filter((p) => p.campanas6.length > 0 || marcasDe(p.asin).length > 0 || (rol === 'todas' && estado === 'todas' && !q))
  const sueltas = visibles.filter((c) => !PRODUCTOS6.some((p) => p.asin === c.asin)).filter(pasa)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className={T.titulo}>Campañas</h2>
          <p className="mt-1 text-[13px] text-[var(--ls-t3)]">{visibles.length} campañas de Sponsored Products · {visibles.length - pausadas} activas · {pausadas} pausadas{nMarcas > 0 ? ` · ${nMarcas} de Brands y Display` : ''} · cifras de los últimos {v} días. Pulsa una para ver y tocar su presupuesto, sus pujas y sus keywords.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={irClasica} className={T.botonSec} title="La lista de siempre, con sus filtros y su exportación">Vista clásica</button>
          <Pestanas id="vista" valor={vista} cambiar={setVista} opciones={[{ id: 'producto', n: <><Layers size={13} />Por producto</> }, { id: 'todas', n: <><List size={13} />Todas</> }]} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <MiniKpi titulo="Gasto" valor={eur(total.gasto)} delta={totalAnt ? <Delta v={((total.gasto - totalAnt.gasto) / (totalAnt.gasto || 1)) * 100} invertir /> : null} serie={sumaSeries(met, 'gasto')} color={C_GASTO} />
        <MiniKpi titulo="Ventas con anuncios" valor={eur(total.ventas)} delta={totalAnt ? <Delta v={((total.ventas - totalAnt.ventas) / (totalAnt.ventas || 1)) * 100} /> : null} serie={sumaSeries(met, 'ventas')} color={C_VENTAS} />
        <MiniKpi titulo="ACoS" valor={pct(d.acos)} color={colorAcos(d.acos, OBJETIVO)} delta={<span className="text-[var(--ls-t4)]">objetivo {OBJETIVO} %</span>} />
        <button onClick={() => setEstado(estado === 'cortas' ? 'todas' : 'cortas')} className={cx(T.tarjeta, 'p-4 text-left transition', estado === 'cortas' && 'ring-2 ring-[#E0B341]/60')}>
          <div className={T.rotulo}>Se quedan sin presupuesto hoy</div>
          <div className="mt-1 flex items-baseline gap-2"><span className="text-[26px] font-black text-[#E0B341]">{cortas.length}</span><span className="text-[12px] text-[var(--ls-t3)]">{estado === 'cortas' ? 'enseñando solo esas · quitar' : 'pulsa para verlas'}</span></div>
          <div className="mt-1 flex -space-x-1.5">{cortas.slice(0, 8).map((c) => <Foto key={c.campaignId} asin={c.asin} lado={22} redondo={11} className="border-2 border-[#1A1D22]" />)}</div>
        </button>
      </div>

      <div className={cx(T.tarjeta, 'flex flex-wrap items-center gap-2 p-2 pl-3')}>
        <div className="relative"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ls-t4)]" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" className={cx(T.input, 'w-[170px] rounded-full pl-8')} /></div>
        <div className="mx-1 h-6 w-px bg-white/10" />
        {(['todas', ...ROLES] as const).map((r) => {
          const n = r === 'todas' ? visibles.length : visibles.filter((c) => c.rol === r).length
          const sel = rol === r
          return (
            <button key={r} onClick={() => setRol(r)} className={cx('flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold transition', sel ? 'bg-white/[0.1] text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:text-[var(--ls-t1)]')}>
              {r !== 'todas' && <i className="h-2 w-2 rounded-[2px]" style={{ background: ROL_COLOR[r] }} />}{r === 'todas' ? 'Todas' : ROL_CORTO[r]}<span className="text-[10.5px] opacity-60">{n}</span>
            </button>
          )
        })}
        <div className="ml-auto flex items-center gap-0.5 rounded-full bg-white/[0.04] p-0.5">
          {(['todas', 'activas', 'pausadas'] as const).map((e) => <button key={e} onClick={() => setEstado(e)} className={cx('rounded-full px-2.5 py-1 text-[12px] font-semibold', estado === e ? 'bg-white/[0.1] text-[var(--ls-t1)]' : 'text-[var(--ls-t4)] hover:text-[var(--ls-t2)]')}>{e === 'todas' ? 'Encendidas y pausadas' : e === 'activas' ? 'Encendidas' : 'Pausadas'}</button>)}
        </div>
      </div>

      {vista === 'todas' ? (
        <div className={cx(T.tarjeta, 'overflow-x-auto')}>
          <div className="min-w-[1100px]">
            <CabeceraFilas orden={orden} setOrden={setOrden} conProducto />
            {lista.map((c) => <FilaCampana key={c.campaignId} c={c} met={met.get(c.campaignId)!} v={v} conProducto abierta={abierta === c.campaignId} alternar={() => abrir(abierta === c.campaignId ? '' : c.campaignId)} irProducto={irProducto} />)}
            {marcasVisibles.length > 0 && <TituloMarcas filas={marcasVisibles} />}
            {marcasVisibles.map((f) => <FilaMarca key={f.campaignId} f={f} periodo={marcas.periodo} conProducto abierta={abierta === f.campaignId} alternar={() => abrir(abierta === f.campaignId ? '' : f.campaignId)} irProducto={irProducto} />)}
            {lista.length === 0 && marcasVisibles.length === 0 && <Vacio />}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {conProductos.map((p) => ({ p, cs: ordenarPorRol(p.campanas6.filter(pasa)), ms: marcasDe(p.asin) })).filter((x) => x.cs.length > 0 || x.ms.length > 0 || (rol === 'todas' && estado === 'todas' && !q))
            .sort((a, b) => suma(b.cs.map((c) => met.get(c.campaignId)!.m)).gasto - suma(a.cs.map((c) => met.get(c.campaignId)!.m)).gasto)
            .map(({ p, cs, ms }, i) => <GrupoProducto key={p.asin} p={p} cs={cs} ms={ms} marcasListas={marcas.listo} periodo={marcas.periodo} met={met} v={v} abierta={abierta} abrir={abrir} irProducto={irProducto} irCrear={irCrear} mostrarFaltan={rol === 'todas' && estado === 'todas' && !q} delay={i * 0.04} orden={orden} setOrden={setOrden} />)}
          {sueltas.length > 0 && (
            <div className={cx(T.tarjeta, 'overflow-x-auto')}>
              <div className="min-w-[1100px]">
                <div className="border-b border-white/[0.06] px-5 py-3"><div className="text-[15px] font-black">Otras campañas</div><div className="text-[11.5px] text-[var(--ls-t4)]">De productos que no están dados de alta en Productos</div></div>
                <CabeceraFilas orden={orden} setOrden={setOrden} />
                {ordenar(sueltas).map((c) => <FilaCampana key={c.campaignId} c={c} met={met.get(c.campaignId)!} v={v} abierta={abierta === c.campaignId} alternar={() => abrir(abierta === c.campaignId ? '' : c.campaignId)} irProducto={irProducto} />)}
              </div>
            </div>
          )}
          {marcasSueltas.length > 0 && (
            <div className={cx(T.tarjeta, 'overflow-x-auto')}>
              <div className="min-w-[1100px]">
                <div className="border-b border-white/[0.06] px-5 py-3"><div className="text-[15px] font-black">Brands y Display sin un producto</div><div className="text-[11.5px] text-[var(--ls-t4)]">Las de la marca, o de productos que no están dados de alta en Productos</div></div>
                <CabeceraFilas orden={orden} setOrden={setOrden} />
                {marcasSueltas.map((f) => <FilaMarca key={f.campaignId} f={f} periodo={marcas.periodo} abierta={abierta === f.campaignId} alternar={() => abrir(abierta === f.campaignId ? '' : f.campaignId)} irProducto={irProducto} />)}
              </div>
            </div>
          )}
          {CAMPANAS6.length === 0 && marcas.filas.length === 0 && <div className={cx(T.tarjeta)}><Vacio texto="Esta cuenta todavía no tiene campañas con datos." /></div>}
        </div>
      )}
    </div>
  )
}
const ordenarPorRol = (cs: Campana6[]) => cs.slice().sort((a, b) => (a.rol ? ROLES.indexOf(a.rol) : 9) - (b.rol ? ROLES.indexOf(b.rol) : 9) || b.gasto - a.gasto)
const sumaSeries = (met: Map<string, Met>, k: 'gasto' | 'ventas') => { const l = [...met.values()]; if (!l.length) return undefined; return l[0][k].map((_, i) => l.reduce((s, x) => s + x[k][i], 0)) }
const Vacio = ({ texto = 'Ninguna campaña con esos filtros.' }: { texto?: string }) => <div className="p-10 text-center text-[13px] text-[var(--ls-t4)]">{texto}</div>

function MiniKpi({ titulo, valor, delta, serie, color }: { titulo: string; valor: string; delta?: ReactNode; serie?: number[]; color: string }) {
  return (
    <div className={cx(T.tarjeta, 'relative overflow-hidden p-4')}>
      <div className={T.rotulo}>{titulo}</div>
      <div className="mt-1 text-[26px] font-black tabular-nums" style={!serie ? { color } : undefined}>{valor}</div>
      <div className="text-[12px] font-semibold">{delta}</div>
      {serie && <div className="absolute bottom-3 right-3 opacity-90"><Linea valores={serie} color={color} ancho={110} alto={40} /></div>}
    </div>
  )
}

/** La puja con la que se proponen las semillas de un producto que ya tiene campañas: la de su Amplia, si no la de cualquiera, si no la que sale de su precio y su ACoS objetivo */
export function pujaBaseDe(p: Producto6): number {
  const amplia = p.campanas6.find((c) => c.rol === 'MANUAL AMPLIA' && c.pujaDefecto != null)?.pujaDefecto
  return amplia ?? p.campanas6.find((c) => c.pujaDefecto != null)?.pujaDefecto ?? pujaBaseSugerida(p.precio, p.acosObjetivo) ?? 0.4
}
export const pedidoHelium = (p: Producto6): Omit<PedidoHelium, 'inicial'> => ({ productoId: p.id, asin: p.asin, nombre: p.nombre, pujaBase: pujaBaseDe(p) })

/** Solo gasta la automática: las manuales (Amplia, Exactas y Ataque ASIN) no han tenido ni una impresión en el periodo. Casi siempre nacieron vacías, sin palabras ni ASIN que pujar */
export function soloGastaLaAuto(p: Producto6, impresiones: (id: string) => number, gasto: (id: string) => number): boolean {
  const manuales = p.campanas6.filter((c) => c.rol && c.rol !== 'AUTO RADAR' && !c.archivada)
  return manuales.length > 0 && manuales.every((c) => impresiones(c.campaignId) === 0) && p.campanas6.some((c) => c.rol === 'AUTO RADAR' && gasto(c.campaignId) > 0)
}

/** El aviso de «solo gasta la automática», con el botón para cargar Helium 10 */
export function AvisoSoloAuto({ p, v, className }: { p: Producto6; v: number; className?: string }) {
  return (
    <div className={cx('flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-2.5 text-[12.5px]', className)} style={{ boxShadow: 'inset 3px 0 0 var(--ls-e-ambar)' }}>
      <CircleAlert size={15} className="shrink-0" style={{ color: 'var(--ls-e-ambar)' }} />
      <span className="min-w-0 max-w-[820px] text-[var(--ls-t2)]"><b>Solo gasta la automática.</b> Las manuales no han tenido ni una impresión en {v} días: casi siempre es que nacieron vacías, sin palabras ni productos que pujar. Cárgales el Cerebro y el ASIN Grabber.</span>
      <button onClick={() => abrirHelium(pedidoHelium(p))} className="flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold text-[#FF8A3D] hover:bg-white/[0.05]"><FileUp size={13} />Cargar Helium 10</button>
    </div>
  )
}

/* ---------------------------------------------------------------- grupo de un producto (se le puede soltar encima el Cerebro o el ASIN Grabber) */
function GrupoProducto({ p, cs, ms, marcasListas, periodo, met, v, abierta, abrir, irProducto, irCrear, mostrarFaltan, delay, orden, setOrden }: {
  p: Producto6; cs: Campana6[]; ms: FilaMarca[]; marcasListas: boolean; periodo: Periodo; met: Map<string, Met>; v: Ventana; abierta: string; abrir: (id: string) => void; irProducto: (a: string) => void
  irCrear: (inicio?: { asin: string; brands?: boolean }) => void; mostrarFaltan: boolean; delay: number
  orden: { por: Orden; desc: boolean }; setOrden: (o: { por: Orden; desc: boolean }) => void
}) {
  const m = suma(cs.map((c) => met.get(c.campaignId)!.m))
  const d = derivadas(m)
  const faltan = ROLES.filter((r) => !p.campanas6.some((c) => c.rol === r))
  const pedido = pedidoHelium(p)
  const { encima, props } = useSoltar((fs) => void soltarHelium(fs, pedido))
  const vacias = soloGastaLaAuto(p, (id) => met.get(id)?.m.impresiones ?? 0, (id) => met.get(id)?.m.gasto ?? 0)
  // Mientras se cambia el nombre, el cuadro se queda con la fila entera (las cifras vuelven al terminar)
  const [editandoNombre, setEditandoNombre] = useState(false)
  return (
    <motion.div {...props} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(delay, 0.3), duration: 0.4 }} className={cx(T.tarjeta, 'relative overflow-x-auto')}>
      <div className="min-w-[1100px]">
        <div className="relative flex items-center gap-4 border-b border-white/[0.06] px-5 py-4">
          <div className="pointer-events-none absolute -left-10 -top-16 h-40 w-64 rounded-full bg-[radial-gradient(circle,rgba(255,122,26,.18),transparent_70%)] blur-xl" />
          <button onClick={() => irProducto(p.asin)} className="relative grid h-[60px] w-[60px] shrink-0 place-items-center rounded-2xl bg-white p-1 transition hover:scale-105"><Foto asin={p.asin} lado={52} redondo={10} /></button>
          <div className={cx('relative min-w-0', editandoNombre && 'flex-1')}>
            <NombreProducto p={p} alPulsar={() => irProducto(p.asin)} alEditar={setEditandoNombre} className="text-[18px] font-black tracking-tight" />
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-[var(--ls-t4)]">
              <span>{p.asin} · {p.sku}</span>
              {p.stock === 0 ? <Estado tono="rojo">sin stock{p.enCamino ? ` · ${num(p.enCamino)} de camino` : ''}</Estado> : p.stock != null && <span className={T.chip}>{num(p.stock)} uds{p.cobertura != null ? ` · ${num(p.cobertura, 0)} días` : ''}</span>}
            </div>
          </div>
          <div className={cx('relative ml-2 flex shrink-0 items-center gap-1', editandoNombre && 'hidden')} title="Sus 5 campañas">
            {ROLES.map((r) => { const tiene = p.campanas6.some((c) => c.rol === r); return <span key={r} title={`${ROL_CORTO[r]}${tiene ? '' : ' · falta'}`} className="h-2.5 w-6 rounded-full" style={tiene ? { background: ROL_COLOR[r] } : { border: `1.5px dashed ${ROL_COLOR[r]}`, opacity: 0.6 }} /> })}
          </div>
          <div className={cx('relative ml-auto flex shrink-0 items-center gap-5 whitespace-nowrap', editandoNombre && 'hidden')}>
            {[['Gasto', eur(m.gasto)], ['Ventas', eur(m.ventas)], ['Pedidos', num(m.pedidos)]].map(([k, x]) => <div key={k} className="text-right"><div className="text-[10.5px] text-[var(--ls-t4)]">{k}</div><div className="text-[15px] font-bold tabular-nums">{x}</div></div>)}
            <div className="text-right"><div className="text-[10.5px] text-[var(--ls-t4)]">ACoS · obj. {p.acosObjetivo} %</div><div className="text-[15px] font-black tabular-nums" style={{ color: colorAcos(d.acos, p.acosObjetivo) }}>{d.acos == null ? '—' : pct(d.acos)}</div></div>
            <IconoHelium pedido={pedido} compacto />
            <button onClick={() => irProducto(p.asin)} className={cx(T.botonSec, 'gap-1.5 whitespace-nowrap')}>Ver producto<ChevronRight size={14} /></button>
          </div>
        </div>
        {vacias && <AvisoSoloAuto p={p} v={v} className="border-b border-white/[0.06]" />}
        {cs.length > 0 && <CabeceraFilas orden={orden} setOrden={setOrden} />}
        {cs.map((c) => <FilaCampana key={c.campaignId} c={c} met={met.get(c.campaignId)!} v={v} abierta={abierta === c.campaignId} alternar={() => abrir(abierta === c.campaignId ? '' : c.campaignId)} irProducto={irProducto} />)}
        {mostrarFaltan && faltan.map((r) => (
          <div key={r} className="flex items-center gap-3 border-t border-dashed border-white/[0.07] px-5 py-2.5 text-[12.5px]">
            <span className="h-5 w-1 rounded-full opacity-50" style={{ background: ROL_COLOR[r] }} />
            <span className="font-bold" style={{ color: ROL_COLOR[r] }}>{ROL_CORTO[r]}</span><span className="text-[var(--ls-t4)]">falta · {ROL_QUE_HACE[r].toLowerCase()}</span>
            <button onClick={() => irCrear({ asin: p.asin })} className="ml-auto flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-bold text-[#FF8A3D] hover:bg-white/[0.05]"><Plus size={13} />Crearla</button>
          </div>
        ))}
        {ms.length > 0 && <TituloMarcas filas={ms} />}
        {ms.map((f) => <FilaMarca key={f.campaignId} f={f} periodo={periodo} abierta={abierta === f.campaignId} alternar={() => abrir(abierta === f.campaignId ? '' : f.campaignId)} irProducto={irProducto} />)}
        {mostrarFaltan && marcasListas && ms.length === 0 && (
          <div className="flex items-center gap-3 border-t border-dashed border-white/[0.07] px-5 py-2.5 text-[12.5px]">
            <span className="h-5 w-1 rounded-full bg-[var(--ls-t3)] opacity-40" />
            <span className="font-bold text-[var(--ls-t2)]">Brands y Display</span><span className="text-[var(--ls-t4)]">ninguna · el anuncio de marca arriba de la búsqueda, y volver a enseñarlo a quien lo vio y no compró</span>
            <button onClick={() => irCrear({ asin: p.asin, brands: true })} className="ml-auto flex items-center gap-1 rounded-full px-3 py-1 text-[12px] font-bold text-[#FF8A3D] hover:bg-white/[0.05]"><Plus size={13} />Crear</button>
          </div>
        )}
      </div>
      <AnimatePresence>
        {encima && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-[inherit] border-2 border-dashed border-[#F26212] bg-[rgba(16,18,21,.82)] backdrop-blur-[3px]">
            <div className="flex items-center gap-3 text-left">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[#F26212]/15 text-[#FF8A3D]"><FileUp size={24} /></span>
              <div><div className="text-[16px] font-black">Suelta el Cerebro o el ASIN Grabber</div><div className="text-[12.5px] text-[var(--ls-t3)]">para las campañas de {p.nombre}: se revisa antes de aplicar nada</div></div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/* ---------------------------------------------------------------- Brands y Display (solo se ven: encender, pausar y el presupuesto se cambian en la consola de Amazon) */
export interface FilaMarca { campaignId: string; nombre: string; producto: 'sb' | 'sd'; tipo: string; estado: 'ENABLED' | 'PAUSED' | 'ARCHIVED' | null; presupuesto: number | null; asin: string | null; m: Metricas; gasto: number[]; ventas: number[] }

/** Las campañas de Brands y Display de la cuenta con sus cifras del periodo, por la misma lectura que la vista clásica (useSbSd: caché de la lista en vivo y espera mientras se leen) */
function useMarcas(v: Ventana): { filas: FilaMarca[]; periodo: Periodo; listo: boolean } {
  const periodo: Periodo = v === 90 ? { desde: sumarDias(FIN, -89), hasta: FIN } : v
  const { sbsd } = useSbSd(PERFIL_ID, periodo)
  const filas = useMemo(() => {
    if (sbsd.fase !== 'listo') return []
    const fechas = fechasDe(v)
    const por = new Map<string, FilaSbSd[]>()
    for (const f of sbsd.datos.actual) { const l = por.get(f.campaignId); if (l) l.push(f); else por.set(f.campaignId, [f]) }
    return sbsd.datos.campanas.map((c): FilaMarca => {
      const dias = por.get(c.campaignId) ?? []
      const nombre = c.nombre || dias[dias.length - 1]?.nombre || ''
      const m = suma(dias)
      const dia = new Map<string, Metricas>()
      for (const f of dias) dia.set(f.fecha, suma([dia.get(f.fecha) ?? suma([]), f]))
      return { campaignId: c.campaignId, nombre, producto: c.producto, tipo: tipoSbSd(nombre, c.producto), estado: c.estado, presupuesto: c.presupuesto, asin: asinDeCampana(nombre), m, gasto: fechas.map((x) => dia.get(x)?.gasto ?? 0), ventas: fechas.map((x) => dia.get(x)?.ventas ?? 0) }
    }).sort((a, b) => b.m.gasto - a.m.gasto)
  }, [sbsd, v])
  return { filas, periodo, listo: sbsd.fase !== 'cargando' }
}

function TituloMarcas({ filas }: { filas: FilaMarca[] }) {
  const m = suma(filas.map((f) => f.m))
  return (
    <div className="flex items-center gap-2 border-t border-white/[0.06] bg-white/[0.015] px-5 py-2 text-[11px] font-semibold text-[var(--ls-t4)]">
      <Megaphone size={12} /><span className="text-[var(--ls-t3)]">Brands y Display</span><span>· {eur(m.gasto)} de gasto · {eur(m.ventas)} en ventas · atribución a 14 días</span>
    </div>
  )
}

function FilaMarca({ f, periodo, conProducto = false, abierta, alternar, irProducto }: { f: FilaMarca; periodo: Periodo; conProducto?: boolean; abierta: boolean; alternar: () => void; irProducto: (a: string) => void }) {
  const d = derivadas(f.m)
  const activa = f.estado === 'ENABLED'
  const prod = f.asin ? PRODUCTOS6.find((p) => p.asin === f.asin) : null
  const titulo = nombreDeTipoSbSd(f.tipo) ?? (f.producto === 'sb' ? 'Brands' : 'Display')
  const queHace = (QUE_HACE_SBSD as Record<string, string>)[f.tipo] ?? f.nombre
  return (
    <div className={cx('relative scroll-mt-[90px] border-t border-white/[0.05]', abierta && 'bg-white/[0.025]')}>
      <span className="absolute bottom-0 left-0 top-0 w-[3px] bg-[var(--ls-t3)]" style={{ opacity: activa ? 0.8 : 0.25 }} />
      <div onClick={alternar} className={cx(COLS, 'cursor-pointer px-5 py-3 transition-colors hover:bg-white/[0.03]', !activa && 'opacity-55')}>
        <motion.span animate={{ rotate: abierta ? 90 : 0 }} className="grid h-6 w-6 place-items-center rounded-full bg-white/[0.05] text-[var(--ls-t3)]"><ChevronRight size={14} /></motion.span>
        <div className="flex min-w-0 items-center gap-3">
          {conProducto && f.asin && <button onClick={(e) => { e.stopPropagation(); irProducto(f.asin!) }} className="shrink-0"><Foto asin={f.asin} lado={36} redondo={10} /></button>}
          <div className="min-w-0">
            {conProducto && <div className="truncate text-[13.5px] font-bold">{prod?.nombre ?? f.nombre}</div>}
            <div className={cx('truncate font-black text-[var(--ls-t1)]', conProducto ? 'text-[12px]' : 'text-[14px]')} title={f.nombre}>{titulo}{f.estado === 'ARCHIVED' ? <span className="ml-2 text-[10.5px] font-bold text-[var(--ls-t4)]">archivada</span> : !activa && <span className="ml-2 text-[10.5px] font-bold text-[var(--ls-t3)]">· pausada</span>}</div>
            {!conProducto && <div className="truncate text-[11.5px] text-[var(--ls-t4)]" title={f.nombre}>{queHace}</div>}
          </div>
        </div>
        <span className="flex items-center" title={`${activa ? 'Encendida' : f.estado === 'ARCHIVED' ? 'Archivada' : 'Pausada'} en Amazon. Brands y Display se ven aquí; encender, pausar y el presupuesto se cambian en la consola de Amazon Ads`}>
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: activa ? '#F26212' : 'rgba(255,255,255,.18)', boxShadow: activa ? '0 0 8px rgba(242,98,18,.6)' : undefined }} />
        </span>
        <div className="min-w-0 text-[12.5px]">{f.presupuesto != null ? <span className="whitespace-nowrap font-bold tabular-nums">{eur2(f.presupuesto)}<span className="text-[10.5px] font-medium text-[var(--ls-t4)]"> /día</span></span> : <span className="text-[var(--ls-t4)]">—</span>}</div>
        <span className="text-right text-[13px] font-semibold tabular-nums">{eur(f.m.gasto)}</span>
        <span className="text-right text-[13px] font-semibold tabular-nums">{eur(f.m.ventas)}</span>
        <span className="text-right text-[13px] font-black tabular-nums" style={{ color: colorAcos(d.acos, prod?.acosObjetivo ?? OBJETIVO) }}>{d.acos == null ? '—' : pct(d.acos, 0)}</span>
        <span className="text-right text-[13px] font-semibold tabular-nums">{num(f.m.pedidos)}</span>
        <DosLineas gasto={f.gasto} ventas={f.ventas} />
        <div className="min-w-0 truncate text-[11.5px] text-[var(--ls-t4)]">{f.producto === 'sb' ? 'Sponsored Brands' : 'Sponsored Display'}{conProducto ? ` · ${titulo.split(' · ')[1] ?? ''}` : ''}</div>
      </div>
      <AnimatePresence initial={false}>
        {abierta && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
            <div className="bento-real px-5 pb-5 pl-[52px] pt-1"><DetalleSbSd perfilId={PERFIL_ID} campaignId={f.campaignId} producto={f.producto} dias={periodo} moneda={CUENTA.moneda} /></div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ---------------------------------------------------------------- fila */
const COLS = 'grid grid-cols-[26px_minmax(190px,1.3fr)_44px_minmax(165px,1fr)_repeat(4,minmax(56px,.42fr))_118px_minmax(190px,1.2fr)] items-center gap-x-3'
function CabeceraFilas({ orden, setOrden, conProducto = false }: { orden: { por: Orden; desc: boolean }; setOrden: (o: { por: Orden; desc: boolean }) => void; conProducto?: boolean }) {
  const h = (por: Orden, n: string, cl = 'text-right') => (
    <button onClick={() => setOrden({ por, desc: orden.por === por ? !orden.desc : true })} className={cx('flex items-center gap-0.5 hover:text-[var(--ls-t1)]', cl === 'text-right' && 'justify-end', orden.por === por && 'text-[var(--ls-t1)]')}>
      {n}{orden.por === por && (orden.desc ? <ArrowDown size={11} /> : <ArrowUp size={11} />)}
    </button>
  )
  return (
    <div className={cx(COLS, 'px-5 py-2 text-[11px] font-semibold text-[var(--ls-t4)]')}>
      <span /><span>{conProducto ? 'Producto y campaña' : 'Campaña'}</span><span>Activa</span>{h('uso', 'Presupuesto hoy', 'text-left')}{h('gasto', 'Gasto')}{h('ventas', 'Ventas')}{h('acos', 'ACoS')}{h('pedidos', 'Pedidos')}<span>Gasto y ventas</span><span>Último del agente</span>
    </div>
  )
}

export function FilaCampana({ c, met, v, conProducto = false, abierta, alternar, irProducto }: { c: Campana6; met: Met; v: Ventana; conProducto?: boolean; abierta: boolean; alternar: () => void; irProducto?: (a: string) => void }) {
  const aj = useAjustes()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => { if (abierta) setTimeout(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const activa = activaDe(c, aj)
  const presu = presupuestoDe(c, aj)
  const d = derivadas(met.m)
  const corta = (c.usoPct ?? 0) >= 95
  const ag = c.ultimoAgente
  const color = c.rol ? ROL_COLOR[c.rol] : '#9AA2AE'
  return (
    <div ref={ref} className={cx('relative scroll-mt-[90px] border-t border-white/[0.05]', abierta && 'bg-white/[0.025]')}>
      <span className="absolute bottom-0 left-0 top-0 w-[3px]" style={{ background: color, opacity: activa ? 1 : 0.3 }} />
      <div onClick={alternar} className={cx(COLS, 'cursor-pointer px-5 py-3 transition-colors hover:bg-white/[0.03]', !activa && 'opacity-55')}>
        <motion.span animate={{ rotate: abierta ? 90 : 0 }} className="grid h-6 w-6 place-items-center rounded-full bg-white/[0.05] text-[var(--ls-t3)]"><ChevronRight size={14} /></motion.span>
        <div className="flex min-w-0 items-center gap-3">
          {conProducto && <button onClick={(e) => { e.stopPropagation(); irProducto?.(c.asin) }} className="shrink-0"><Foto asin={c.asin} lado={36} redondo={10} /></button>}
          <div className="min-w-0">
            {conProducto && <div className="truncate text-[13.5px] font-bold">{PRODUCTOS6.find((p) => p.asin === c.asin)?.nombre ?? c.resumen}</div>}
            <div className={cx('truncate font-black', conProducto ? 'text-[12px]' : 'text-[14px]')} style={{ color }} title={c.nombre}>{corto(c)}{c.archivada ? <span className="ml-2 text-[10.5px] font-bold text-[var(--ls-t4)]">archivada</span> : !activa && <span className="ml-2 text-[10.5px] font-bold text-[var(--ls-t3)]">· pausada</span>}</div>
            {!conProducto && <div className="truncate text-[11.5px] text-[var(--ls-t4)]">{c.rol ? ROL_QUE_HACE[c.rol] : c.nombre}</div>}
          </div>
        </div>
        <Interruptor encendido={activa} deshabilitado={c.archivada} cambiar={(x) => cambiarCampana(c, x)} titulo={c.archivada ? 'Archivada en Amazon' : activa ? 'Pausar la campaña en Amazon' : 'Encender la campaña en Amazon'} />
        <div className="min-w-0">
          <div className="flex items-baseline justify-between gap-2 text-[12.5px]"><span className="whitespace-nowrap font-bold tabular-nums">{eur2(presu)}<span className="text-[10.5px] font-medium text-[var(--ls-t4)]"> /día</span></span>{c.usoPct != null && <span className={cx('whitespace-nowrap text-[11px] font-semibold tabular-nums', corta ? 'text-[#E0B341]' : 'text-[var(--ls-t4)]')} title={corta && c.agotadaA ? `Se quedó sin presupuesto a las ${c.agotadaA}` : 'Gastado hoy'}>{num(c.usoPct, 0)} %{corta && c.agotadaA ? ` · ${c.agotadaA}` : ''}</span>}</div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><motion.div className="h-full rounded-full" style={{ background: corta ? '#E0B341' : color }} initial={{ width: 0 }} animate={{ width: `${Math.min(100, c.usoPct ?? 0)}%` }} transition={{ duration: 0.8 }} /></div>
        </div>
        <span className="text-right text-[13px] font-semibold tabular-nums">{eur(met.m.gasto)}</span>
        <span className="text-right text-[13px] font-semibold tabular-nums">{eur(met.m.ventas)}</span>
        <span className="text-right text-[13px] font-black tabular-nums" style={{ color: colorAcos(d.acos, OBJETIVO) }}>{d.acos == null ? '—' : pct(d.acos, 0)}</span>
        <span className="text-right text-[13px] font-semibold tabular-nums">{num(met.m.pedidos)}</span>
        <DosLineas gasto={met.gasto} ventas={met.ventas} />
        <div className="min-w-0 text-[11.5px]">
          {ag ? (
            <div className="flex items-center gap-2" title={`${fraseDe(ag)}\n${ag.motivo ?? ''}`}>
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-[7px] border border-white/[0.08] bg-white/[0.04]"><IconoCambio clase={claseDe(ag)} color={CLASE_CAMBIO[claseDe(ag)].color} size={12} /></span>
              <div className="min-w-0"><div className="truncate font-semibold text-[var(--ls-t2)]">{fraseDe(ag)}</div><div className="truncate text-[var(--ls-t4)]">{haceCuanto(ag.creadoAt)} · {c.cambiosAgente30} cambios en 30 días</div></div>
            </div>
          ) : <span className="text-[var(--ls-t4)]">Sin cambios del agente</span>}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {abierta && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
            <FichaCampana c={c} v={v} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* Gasto y ventas del periodo en la misma escala (dos líneas, un eje) */
export function DosLineas({ gasto, ventas, ancho = 118, alto = 30, fluido = false }: { gasto: number[]; ventas: number[]; ancho?: number; alto?: number; fluido?: boolean }) {
  const max = Math.max(...gasto, ...ventas, 0.01)
  const camino = (l: number[]) => l.map((x, i) => `${i ? 'L' : 'M'}${((i / Math.max(1, l.length - 1)) * ancho).toFixed(1)},${(alto - 2 - (x / max) * (alto - 4)).toFixed(1)}`).join(' ')
  if (!gasto.length) return <span />
  return (
    <svg width={fluido ? '100%' : ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} preserveAspectRatio="none" aria-label="Gasto y ventas por día" className="block">
      <path d={`${camino(ventas)} L${ancho},${alto} L0,${alto} Z`} fill={C_VENTAS} opacity={0.12} />
      <path d={camino(ventas)} fill="none" stroke={C_VENTAS} strokeWidth={1.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <path d={camino(gasto)} fill="none" stroke={C_GASTO} strokeWidth={1.4} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
export function Linea({ valores, color, ancho = 96, alto = 28 }: { valores: number[]; color: string; ancho?: number; alto?: number }) {
  const max = Math.max(...valores, 0.01)
  const d = valores.map((x, i) => `${i ? 'L' : 'M'}${((i / Math.max(1, valores.length - 1)) * ancho).toFixed(1)},${(alto - 2 - (x / max) * (alto - 4)).toFixed(1)}`).join(' ')
  if (!valores.length) return null
  return <svg width={ancho} height={alto}><path d={`${d} L${ancho},${alto} L0,${alto} Z`} fill={color} opacity={0.14} /><path d={d} fill="none" stroke={color} strokeWidth={1.6} /></svg>
}

/* ================================================================ LA CAMPAÑA ABIERTA */
export function FichaCampana({ c, v }: { c: Campana6; v: Ventana }) {
  const vivo = useSegmentaciones(c, v)
  const negativas = c.cambios.filter((e) => e.entidad === 'negativa')
  const historial = c.cambios.filter((e) => e.entidad !== 'negativa')
  const [pest, setPest] = useState<'segs' | 'neg' | 'hist' | 'dia'>('segs')
  const color = c.rol ? ROL_COLOR[c.rol] : '#9AA2AE'
  const grupo = vivo.grupos.length === 1 ? vivo.grupos[0] : null
  return (
    <div className="space-y-4 px-5 pb-5 pl-[52px] pt-1">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.1fr_1fr_0.9fr] [&>*]:min-w-0">
        <Presupuesto c={c} />
        <PujasYUbicaciones c={c} ubic={c.ubicaciones} grupo={grupo} cargando={vivo.cargandoVivo} />
        <div className="relative overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.03] p-4">
          <div className="absolute -right-8 -top-8 h-28 w-28 rounded-full bg-[radial-gradient(circle,rgba(242,98,18,.28),transparent_70%)]" />
          <div className="relative flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-xl bg-[#F26212]/15 ring-1 ring-[#F26212]/35"><Bot size={18} className="text-[#FF8A3D]" /></span><div><div className="text-[13.5px] font-black">La lleva el agente PPC</div><div className="text-[11.5px] text-[var(--ls-t3)]">{c.cambiosAgente30} cambios en 30 días{c.ultimoAgente ? ` · último ${haceCuanto(c.ultimoAgente.creadoAt)}` : ''}</div></div></div>
          <div className="relative mt-3 space-y-1.5">
            {c.cambios.filter((e) => e.origen === 'agente' && e.entidad !== 'negativa').slice(0, 3).map((e) => (
              <div key={e.id} className="flex items-start gap-2 text-[11.5px]" title={e.motivo ?? ''}><span className="mt-[2px]"><IconoCambio clase={claseDe(e)} color={CLASE_CAMBIO[claseDe(e)].color} size={12} /></span><span className="min-w-0 flex-1 truncate text-[var(--ls-t2)]">{fraseDe(e)}</span><span className="shrink-0 text-[var(--ls-t4)]">{haceCuanto(e.creadoAt)}</span></div>
            ))}
            {negativas.length > 0 && <div className="flex items-start gap-2 text-[11.5px]"><span className="mt-[2px]"><IconoCambio clase="negativa" color={CLASE_CAMBIO.negativa.color} size={12} /></span><span className="text-[var(--ls-t2)]">{num(negativas.length)} búsquedas excluidas</span></div>}
          </div>
          <p className="relative mt-3 flex gap-1.5 text-[11px] leading-snug text-[var(--ls-t4)]"><Info size={13} className="mt-px shrink-0" />Lo que cambies aquí se escribe en Amazon al momento y queda en el log con tu nombre.</p>
        </div>
      </div>

      <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02]">
        <div className="flex flex-wrap items-center gap-3 border-b border-white/[0.05] px-3 py-2">
          <Pestanas id={`p${c.campaignId}`} valor={pest} cambiar={setPest} opciones={[
            { id: 'segs', n: c.rol === 'AUTO RADAR' ? 'Segmentación automática' : c.rol === 'ATAQUE ASIN' ? 'ASIN de la competencia' : 'Keywords', cuenta: vivo.segs.length },
            { id: 'neg', n: 'Negativas', cuenta: negativas.filter((e) => e.ok !== false && e.valorNuevo).length },
            { id: 'hist', n: 'Historial', cuenta: historial.length },
            { id: 'dia', n: 'Día a día' },
          ]} />
          <span className="ml-auto truncate text-[11.5px] text-[var(--ls-t4)]"><i className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: color }} />{c.nombre}</span>
        </div>
        <div className="p-3">
          {pest === 'segs' && <Segmentaciones c={c} v={v} vivo={vivo} />}
          {pest === 'neg' && <Negativas lista={negativas} />}
          {pest === 'hist' && <Historial lista={historial} />}
          {pest === 'dia' && <DiaADia c={c} v={v} />}
        </div>
      </div>
    </div>
  )
}

function Caja({ titulo, children, derecha }: { titulo: string; children: ReactNode; derecha?: ReactNode }) {
  return <div className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-4"><div className="mb-3 flex items-center justify-between gap-2"><span className={T.rotulo}>{titulo}</span>{derecha}</div>{children}</div>
}

function Presupuesto({ c }: { c: Campana6 }) {
  const aj = useAjustes()
  const presu = presupuestoDe(c, aj)
  const ultimo = c.historialPresupuesto[c.historialPresupuesto.length - 1]
  const guardar = async (n: number) => {
    try {
      const r = await escribir(c, { accion: 'presupuesto', anterior: presu || null, presupuesto: n })
      ajustar((a) => ({ ...a, presupuesto: { ...a.presupuesto, [c.campaignId]: r.presupuesto ?? n } }))
      avisar(`Presupuesto de ${nombreCorto(c)}: ${eur2(presu)} → ${eur2(r.presupuesto ?? n)}`, 'Cambiado en Amazon · queda en el log con tu nombre')
    } catch (e) {
      avisar(`No se ha cambiado el presupuesto de ${nombreCorto(c)}`, fallo(e), true)
      throw e
    }
  }
  return (
    <Caja titulo="Presupuesto diario" derecha={<span className="text-[11px] text-[var(--ls-t4)]">≈ {eur(presu * 30.4)} al mes</span>}>
      <div className="flex flex-wrap items-center gap-4">
        <Paso valor={presu} paso={0.1} min={1} formato={eur2} sufijo="/día" deshabilitado={c.archivada || !presu} guardar={guardar} />
        <div className="text-[12px] leading-tight"><div className={cx('font-bold', (c.usoPct ?? 0) >= 95 ? 'text-[#E0B341]' : 'text-[var(--ls-t2)]')}>{c.usoPct == null ? 'Sin lectura de hoy' : `${num(c.usoPct, 0)} % gastado hoy`}</div><div className="text-[var(--ls-t4)]">{c.agotadaA ? `se agotó a las ${c.agotadaA}` : 'le queda presupuesto'}</div></div>
      </div>
      <div className="mt-4">
        <div className="mb-1 flex justify-between text-[10.5px] text-[var(--ls-t4)]"><span>Cuánto gastó de su presupuesto, cada día</span><span>14 días</span></div>
        <div className="relative flex h-14 items-end gap-[3px]">
          <span className="absolute inset-x-0 border-t border-dashed border-white/20" style={{ bottom: `${(100 / 130) * 100}%` }} />
          {c.usoDias.map((x) => (
            <motion.div key={x.fecha} title={`${x.dia}: ${eur2(x.gasto)} de ${eur2(x.presupuesto)} (${num(x.uso, 0)} %)`} className="flex-1 rounded-t-[4px]" style={{ background: x.uso >= 95 ? '#E0B341' : '#FF8A3D', opacity: x.uso >= 95 ? 1 : 0.75 }} initial={{ height: 0 }} animate={{ height: `${Math.max(3, (Math.min(130, x.uso) / 130) * 100)}%` }} transition={{ duration: 0.6 }} />
          ))}
        </div>
        <div className="mt-1 flex justify-between text-[10px] text-[var(--ls-t4)]"><span>{c.usoDias[0]?.dia}</span><span>la raya = 100 %</span><span>{c.usoDias[c.usoDias.length - 1]?.dia}</span></div>
      </div>
      {ultimo && <div className="mt-3 truncate text-[11.5px] text-[var(--ls-t3)]" title={ultimo.motivo ?? ''}><IconoQuien origen={ultimo.quien} /> {new Date(ultimo.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} · {eur2(ultimo.de)} → {eur2(ultimo.a)} · <span className="text-[var(--ls-t4)]">{ultimo.motivo}</span></div>}
    </Caja>
  )
}

const UBIC: Array<{ k: keyof Ubicaciones; n: string }> = [{ k: 'arriba', n: 'Arriba de la búsqueda' }, { k: 'resto', n: 'Resto de la búsqueda' }, { k: 'producto', n: 'Páginas de producto' }]
function PujasYUbicaciones({ c, ubic, grupo, cargando }: { c: Campana6; ubic: Ubicaciones; grupo: { adGroupId: string; nombre: string; pujaPorDefecto: number | null } | null; cargando: boolean }) {
  const aj = useAjustes()
  const ultima = c.historialUbicacion[c.historialUbicacion.length - 1]
  const defecto = grupo ? (aj.defecto[grupo.adGroupId] ?? grupo.pujaPorDefecto) : null
  const guardar = async (n: number) => {
    if (!grupo) return
    try {
      const r = await escribir(c, { accion: 'puja', tipo: 'grupo', id: grupo.adGroupId, texto: grupo.nombre, pujaAnterior: defecto, puja: n })
      ajustar((a) => ({ ...a, defecto: { ...a.defecto, [grupo.adGroupId]: r.puja ?? n } }))
      avisar(`Puja por defecto de ${nombreCorto(c)}: ${eur2(defecto)} → ${eur2(r.puja ?? n)}`, 'Cambiada en Amazon · queda en el log con tu nombre')
    } catch (e) {
      avisar('No se ha cambiado la puja por defecto', fallo(e), true)
      throw e
    }
  }
  return (
    <Caja titulo="Pujas y ubicaciones" derecha={<span className={T.chip} title="Cómo puja Amazon con lo que le damos">{c.estrategia}</span>}>
      <div className="flex items-center justify-between gap-3">
        <div className="text-[12px] text-[var(--ls-t3)]">Puja por defecto<div className="text-[10.5px] text-[var(--ls-t4)]">la de lo que no tiene una propia</div></div>
        {defecto != null && grupo ? <Paso pequeno valor={defecto} formato={eur2} min={0.02} deshabilitado={c.archivada} guardar={guardar} /> : cargando ? <Loader2 size={14} className="animate-spin text-[var(--ls-t4)]" /> : <span className="text-[12px] text-[var(--ls-t4)]" title="Sin un único grupo de anuncios leído de Amazon">{c.pujaDefecto != null ? `≈ ${eur2(c.pujaDefecto)}` : '—'}</span>}
      </div>
      <div className="mt-3 space-y-2.5">
        {UBIC.map((x) => (
          <div key={x.k}>
            <div className="flex justify-between text-[12px]"><span className="text-[var(--ls-t3)]">{x.n}</span><span className={cx('font-bold tabular-nums', ubic[x.k] > 0 ? 'text-[#C4A6FF]' : 'text-[var(--ls-t4)]')}>+{ubic[x.k]} %</span></div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full bg-[#C4A6FF]" style={{ width: `${Math.min(100, (ubic[x.k] / 300) * 100)}%` }} /></div>
          </div>
        ))}
      </div>
      {ultima ? <div className="mt-3 truncate text-[11.5px] text-[var(--ls-t3)]" title={ultima.motivo ?? ''}><IconoQuien origen={ultima.quien} /> {num(ultima.de)} % → {num(ultima.a)} % · <span className="text-[var(--ls-t4)]">{ultima.motivo}</span></div> : <div className="mt-3 text-[11.5px] text-[var(--ls-t4)]">Las ubicaciones las ajusta el agente: sube «Arriba de la búsqueda» cuando ahí vende barato.</div>}
    </Caja>
  )
}

/* ---------------------------------------------------------------- keywords, ASIN y cláusulas */
const C_COINC: Record<string, string> = { Exacta: '#FF7A1A', Frase: '#7DB1FF', Amplia: '#3AC8DE', ASIN: '#C4A6FF', Automática: '#4ADE80' }
type OrdenSeg = 'texto' | 'puja' | 'impresiones' | 'clics' | 'cpc' | 'gasto' | 'pedidos' | 'ventas' | 'acos'
function Segmentaciones({ c, v, vivo }: { c: Campana6; v: Ventana; vivo: ReturnType<typeof useSegmentaciones> }) {
  const aj = useAjustes()
  const [filtro, setFiltro] = useState<'todas' | 'venden' | 'sin'>('todas')
  const [q, setQ] = useState('')
  const [todas, setTodas] = useState(false)
  const [orden, setOrden] = useState<{ por: OrdenSeg; desc: boolean }>({ por: 'gasto', desc: true })
  const segs = vivo.segs
  if (vivo.cargandoCifras && segs.length === 0) return <div className="flex items-center justify-center gap-2 py-8 text-[12.5px] text-[var(--ls-t4)]"><Loader2 size={14} className="animate-spin" />Leyendo las keywords de la campaña…</div>
  if (segs.length === 0) return <div className="py-8 text-center text-[12.5px] text-[var(--ls-t4)]">{vivo.errorVivo ? `Amazon no ha contestado (${vivo.errorVivo}). ` : ''}Ninguna keyword ni ASIN con actividad en los últimos {v} días.{c.pujaDefecto != null && ` Usa la puja por defecto (${eur2(c.pujaDefecto)}).`}</div>
  const pujaDe = (s: Seg) => aj.puja[s.id] ?? s.puja
  const val = (s: Seg): number | string => { const d = derivadas(s.m); return orden.por === 'texto' ? s.texto : orden.por === 'puja' ? pujaDe(s) : orden.por === 'cpc' ? (d.cpc ?? -1) : orden.por === 'acos' ? (d.acos ?? 9999) : s.m[orden.por] }
  const lista = segs
    .filter((s) => (filtro === 'venden' ? s.m.ventas > 0 : filtro === 'sin' ? s.m.gasto > 0 && s.m.ventas === 0 : true))
    .filter((s) => !q || s.texto.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * (orden.desc ? -1 : 1) })
  const vista = todas ? lista : lista.slice(0, 10)
  const h = (por: OrdenSeg, n: string, cl = 'text-right') => <th className={cx('cursor-pointer select-none whitespace-nowrap px-2 py-2 font-semibold hover:text-[var(--ls-t1)]', cl, orden.por === por && 'text-[var(--ls-t1)]')} onClick={() => setOrden({ por, desc: orden.por === por ? !orden.desc : por !== 'texto' })}>{n}{orden.por === por && (orden.desc ? ' ↓' : ' ↑')}</th>
  const sinVenta = segs.filter((s) => s.m.gasto > 0 && s.m.ventas === 0)
  const tocable = (s: Seg) => !vivo.cargandoVivo && !s.pujaEstimada && !c.archivada
  const ponerPuja = async (s: Seg, n: number) => {
    const antes = pujaDe(s)
    try {
      const r = await escribir(c, { accion: 'puja', tipo: s.tipo, id: s.id, texto: s.texto, pujaAnterior: antes, puja: n })
      ajustar((a) => ({ ...a, puja: { ...a.puja, [s.id]: r.puja ?? n } }))
      avisar(`Puja de «${s.texto.slice(0, 40)}»: ${eur2(antes)} → ${eur2(r.puja ?? n)}`, 'Cambiada en Amazon · queda en el log con tu nombre')
    } catch (e) {
      avisar(`No se ha cambiado la puja de «${s.texto.slice(0, 40)}»`, fallo(e), true)
      throw e
    }
  }
  const ponerEstado = async (s: Seg, activar: boolean) => {
    try {
      await escribir(c, { accion: 'estado', tipo: s.tipo, id: s.id, texto: s.texto, activar })
      ajustar((a) => ({ ...a, seg: { ...a.seg, [s.id]: activar } }))
      avisar(`«${s.texto.slice(0, 40)}» ${activar ? 'activada' : 'pausada'} en Amazon`, 'Queda en el log con tu nombre')
    } catch (e) {
      avisar(`No se ha ${activar ? 'activado' : 'pausado'} «${s.texto.slice(0, 40)}»`, fallo(e), true)
      throw e
    }
  }
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Pestanas id={`f${c.campaignId}`} valor={filtro} cambiar={setFiltro} opciones={[{ id: 'todas', n: 'Todas', cuenta: segs.length }, { id: 'venden', n: 'Venden', cuenta: segs.filter((s) => s.m.ventas > 0).length }, { id: 'sin', n: 'Gastan sin vender', cuenta: sinVenta.length }]} />
        {filtro === 'sin' && sinVenta.length > 0 && <span className="text-[11.5px] text-[#FCA5A5]">{eur2(sinVenta.reduce((s, x) => s + x.m.gasto, 0))} sin un pedido</span>}
        {vivo.cargandoVivo && <span className="flex items-center gap-1.5 text-[11.5px] text-[var(--ls-t4)]"><Loader2 size={12} className="animate-spin" />leyendo las pujas en Amazon…</span>}
        {vivo.errorVivo && !vivo.cargandoVivo && <span className="text-[11.5px] text-[#FCA5A5]" title={vivo.errorVivo}>Amazon no ha contestado: pujas del log, sin poder tocarlas</span>}
        <div className="relative ml-auto"><Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--ls-t4)]" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" className={cx(T.input, 'h-8 w-[180px] rounded-full py-1 pl-7 text-[12px]')} /></div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-separate border-spacing-0 text-[12.5px]">
          <thead><tr className="text-[11px] text-[var(--ls-t4)]">{h('texto', 'Segmentación', 'text-left')}{h('puja', 'Puja', 'text-left')}{h('impresiones', 'Impr.')}{h('clics', 'Clics')}{h('cpc', 'CPC')}{h('gasto', 'Gasto')}{h('pedidos', 'Pedidos')}{h('ventas', 'Ventas')}{h('acos', 'ACoS')}<th className="px-2 py-2 text-left font-semibold">Gasto/día</th><th className="px-2 py-2 font-semibold">Activa</th></tr></thead>
          <tbody>
            {vista.map((s) => {
              const d = derivadas(s.m)
              const ult = s.historialPuja[s.historialPuja.length - 1]
              const activa = aj.seg[s.id] ?? !s.pausada
              const puja = pujaDe(s)
              return (
                <tr key={s.id} className={cx('group', !activa && 'opacity-50')}>
                  <td className="max-w-[300px] border-t border-white/[0.05] px-2 py-1.5">
                    <div className="flex items-center gap-2">
                      <Etiqueta color={C_COINC[s.coincidencia] ?? '#9AA2AE'}>{s.coincidencia || '—'}</Etiqueta>
                      <span className={cx('truncate font-semibold', s.tipo === 'producto' && 'font-mono text-[12px]')}>{s.texto}</span>
                      {s.cosechada && <span title="Cosechada: el agente la llevó a Exacta Dominio" className="text-[#4ADE80]"><Sprout size={13} /></span>}
                      {ult && <span title={`${ult.quien}: ${eur2(ult.de)} → ${eur2(ult.a)}\n${ult.motivo ?? ''}`} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[10.5px] text-[var(--ls-t4)]"><IconoQuien origen={ult.quien} size={11} />{(ult.a ?? 0) < (ult.de ?? 0) ? <ArrowDown size={11} strokeWidth={2.6} className="text-[#3AC8DE]" /> : <ArrowUp size={11} strokeWidth={2.6} className="text-[#FF8A3D]" />}{haceCuanto(ult.fecha).replace('hace ', '')}</span>}
                    </div>
                  </td>
                  <td className="whitespace-nowrap border-t border-white/[0.05] px-2 py-1">
                    <span className="inline-flex items-center gap-1" title={s.pujaEstimada ? 'Puja aproximada (la última del log): se lee de Amazon al abrir la campaña' : s.pujaPropia ? undefined : 'Usa la puja por defecto del grupo'}>{s.pujaEstimada && <span className="text-[11px] text-[var(--ls-t4)]">≈</span>}<Paso pequeno valor={puja} formato={eur2} min={0.02} deshabilitado={!tocable(s)} guardar={(n) => ponerPuja(s, n)} /></span>
                  </td>
                  <td className="border-t border-white/[0.05] px-2 text-right tabular-nums text-[var(--ls-t3)]">{num(s.m.impresiones)}</td>
                  <td className="border-t border-white/[0.05] px-2 text-right tabular-nums">{num(s.m.clics)}</td>
                  <td className="border-t border-white/[0.05] px-2 text-right tabular-nums text-[var(--ls-t3)]">{d.cpc == null ? '—' : eur2(d.cpc)}</td>
                  <td className="border-t border-white/[0.05] px-2 text-right font-semibold tabular-nums">{eur2(s.m.gasto)}</td>
                  <td className="border-t border-white/[0.05] px-2 text-right tabular-nums">{num(s.m.pedidos)}</td>
                  <td className="border-t border-white/[0.05] px-2 text-right font-semibold tabular-nums">{eur2(s.m.ventas)}</td>
                  <td className="border-t border-white/[0.05] px-2 text-right font-black tabular-nums" style={{ color: s.m.gasto > 0 && s.m.ventas === 0 ? 'var(--ls-e-rojo)' : colorAcos(d.acos, OBJETIVO) }}>{d.acos == null ? (s.m.gasto > 0 ? 'sin venta' : '—') : pct(d.acos, 0)}</td>
                  <td className="border-t border-white/[0.05] px-2"><Linea valores={s.serie} color={c.rol ? ACENTO_ROL[c.rol] : '#9AA2AE'} ancho={74} alto={22} /></td>
                  <td className="border-t border-white/[0.05] px-2 text-center"><Interruptor pequeno encendido={activa} deshabilitado={!tocable(s)} cambiar={(x) => ponerEstado(s, x)} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[var(--ls-t4)]">
        <span><IconoQuien origen="agente" size={11} /> = la tocó el agente · <IconoQuien origen="manual" size={11} /> = a mano · <Sprout size={11} className="inline text-[#4ADE80]" /> = cosechada a Exacta{segs.some((s) => s.pujaEstimada) ? ' · ≈ puja del log hasta que contesta Amazon' : ''}</span>
        {lista.length > 10 && <button onClick={() => setTodas(!todas)} className="font-bold text-[#FF8A3D]">{todas ? 'Ver menos' : `Ver las ${lista.length}`}</button>}
      </div>
    </div>
  )
}

function Negativas({ lista: todasLas }: { lista: Campana6['cambios'] }) {
  const [todas, setTodas] = useState(false)
  const lista = todasLas.filter((e) => e.ok !== false && e.valorNuevo)
  if (!lista.length) return <div className="py-8 text-center text-[12.5px] text-[var(--ls-t4)]">Esta campaña no tiene búsquedas excluidas.</div>
  const porQuien = lista.reduce((m, e) => ({ ...m, [e.origen]: (m[e.origen] ?? 0) + 1 }), {} as Record<string, number>)
  return (
    <div>
      <div className="mb-3 text-[12.5px] text-[var(--ls-t3)]"><b className="text-[var(--ls-t1)]">{num(lista.length)}</b> búsquedas excluidas en concordancia exacta · {Object.entries(porQuien).map(([k, n]) => `${n} ${k === 'agente' ? 'del agente' : k === 'manual' ? 'a mano' : 'al crear'}`).join(' · ')}</div>
      <div className="flex flex-wrap gap-1.5">
        {(todas ? lista : lista.slice(0, 70)).map((e) => <Termino key={e.id} signo="−" texto={e.valorNuevo ?? ''} title={`${new Date(e.creadoAt).toLocaleDateString('es-ES')} · ${QUIEN[e.origen] ?? e.origen}\n${e.motivo ?? ''}`} />)}
      </div>
      {lista.length > 70 && <button onClick={() => setTodas(!todas)} className="mt-3 text-[12px] font-bold text-[#FF8A3D]">{todas ? 'Ver menos' : `Ver las ${num(lista.length)}`}</button>}
    </div>
  )
}

export function Historial({ lista, conCampana = false, limite = 40 }: { lista: Campana6['cambios']; conCampana?: boolean; limite?: number }) {
  const [clase, setClase] = useState<ClaseCambio | 'todas'>('todas')
  const [quien, setQuien] = useState<'todos' | 'agente' | 'manual'>('todos')
  const [n, setN] = useState(limite)
  const [abierto, setAbierto] = useState<string | null>(null)
  if (!lista.length) return <div className="py-8 text-center text-[12.5px] text-[var(--ls-t4)]">Sin cambios todavía.</div>
  const cuentas = lista.reduce((m, e) => { const k = claseDe(e); m[k] = (m[k] ?? 0) + 1; return m }, {} as Record<string, number>)
  const filtrada = lista.filter((e) => (clase === 'todas' || claseDe(e) === clase) && (quien === 'todos' || e.origen === quien))
  const porDia = new Map<string, typeof lista>()
  for (const e of filtrada.slice(0, n)) { const k = new Date(e.creadoAt).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }); (porDia.get(k) ?? (porDia.set(k, []), porDia.get(k)!)).push(e) }
  const hoy = hoyMadrid()
  const etiqueta = (iso: string) => (iso === hoy ? 'Hoy' : iso === sumarDias(hoy, -1) ? 'Ayer' : new Date(`${iso}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }))
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <button onClick={() => setClase('todas')} className={cx('rounded-full px-2.5 py-1 text-[12px] font-semibold', clase === 'todas' ? 'bg-white/[0.1] text-[var(--ls-t1)]' : 'text-[var(--ls-t3)]')}>Todo {lista.length}</button>
        {(Object.keys(cuentas) as ClaseCambio[]).map((k) => <button key={k} onClick={() => setClase(k)} className={cx('flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold', clase === k ? 'bg-white/[0.1] text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:text-[var(--ls-t1)]')}><IconoCambio clase={k} color={clase === k ? CLASE_CAMBIO[k].color : undefined} size={12} />{CLASE_CAMBIO[k].nombre}<span className="opacity-60">{cuentas[k]}</span></button>)}
        <div className="ml-auto flex gap-1">{(['todos', 'agente', 'manual'] as const).map((x) => <button key={x} onClick={() => setQuien(x)} className={cx('flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold', quien === x ? 'bg-white/[0.1] text-[var(--ls-t1)]' : 'text-[var(--ls-t4)]')}>{x !== 'todos' && <IconoQuien origen={x} />}{x === 'todos' ? 'Todos' : x === 'agente' ? 'Agente' : 'A mano'}</button>)}</div>
      </div>
      <div className="space-y-4">
        {[...porDia].map(([dia, es]) => (
          <div key={dia}>
            <div className="mb-1.5 text-[11.5px] font-bold capitalize text-[var(--ls-t3)]">{etiqueta(dia)} <span className="font-medium text-[var(--ls-t4)]">· {es.length}</span></div>
            <div className="relative space-y-1 border-l border-white/[0.08] pl-4">
              {es.map((e) => {
                const k = claseDe(e)
                const cam = conCampana && e.campaignId ? CAMPANAS6.find((x) => x.campaignId === e.campaignId) : null
                return (
                  <div key={e.id} onClick={() => setAbierto(abierto === e.id ? null : e.id)} className="relative cursor-pointer rounded-xl px-2.5 py-1.5 hover:bg-white/[0.03]">
                    <span className="absolute -left-[22px] top-2.5 grid h-[11px] w-[11px] place-items-center rounded-full ring-4 ring-[#17191D]" style={{ background: CLASE_CAMBIO[k].color }} />
                    <div className="flex items-center gap-2 text-[12.5px]">
                      <IconoCambio clase={k} color={CLASE_CAMBIO[k].color} size={13} />
                      <span className="min-w-0 flex-1 truncate font-semibold text-[var(--ls-t1)]">{fraseDe(e)}</span>
                      {e.ok === false && <Estado tono="rojo" className="text-[11px]">Amazon dijo que no</Estado>}
                      {cam?.rol && <Etiqueta color={ACENTO_ROL[cam.rol]}>{ROL_CORTO[cam.rol]}</Etiqueta>}
                      <Etiqueta icono={e.origen === 'agente' ? Bot : e.origen === 'manual' ? Hand : Blocks}>{e.origen === 'agente' ? 'Agente' : e.origen === 'manual' ? (e.usuario?.split(' ')[0] ?? 'A mano') : 'Al crear'}</Etiqueta>
                      <span className="w-10 shrink-0 text-right text-[11px] tabular-nums text-[var(--ls-t4)]">{hora(e.creadoAt)}</span>
                    </div>
                    {(e.motivo || (e.ok === false && e.error)) && <div className={cx('mt-0.5 pl-6 text-[11.5px] text-[var(--ls-t4)]', abierto === e.id ? '' : 'line-clamp-1')}>{e.ok === false && e.error ? `${e.error}${e.motivo ? ` · ${e.motivo}` : ''}` : e.motivo}</div>}
                  </div>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      {filtrada.length > n && <button onClick={() => setN(n + 60)} className="mt-3 text-[12px] font-bold text-[#FF8A3D]">Ver {Math.min(60, filtrada.length - n)} más de {num(filtrada.length - n)}</button>}
    </div>
  )
}

function DiaADia({ c, v }: { c: Campana6; v: Ventana }) {
  const datos = useMemo(() => serieDe([c.campaignId], v), [c.campaignId, v])
  const m: Metricas = suma(datos)
  const d = derivadas(m)
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_200px]">
      <div className="h-[230px]">
        <ResponsiveContainer>
          <ComposedChart data={datos} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,.05)" />
            <XAxis dataKey="dia" tick={{ fill: 'var(--ls-t4)', fontSize: 10.5 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
            <YAxis width={44} tick={{ fill: 'var(--ls-t4)', fontSize: 10.5 }} axisLine={false} tickLine={false} tickFormatter={(x) => eur(x)} />
            <Tooltip contentStyle={TOOLTIP} cursor={{ fill: 'rgba(255,255,255,.04)' }} formatter={(x: number, n) => [eur2(x), n]} labelFormatter={(_, p) => p?.[0]?.payload?.dia} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11.5, color: 'var(--ls-t3)' }} />
            <Bar animationDuration={600} animationEasing="ease-out" dataKey="gasto" name="Gasto" fill={C_GASTO} radius={[4, 4, 0, 0]} maxBarSize={14} />
            <Bar animationDuration={600} animationEasing="ease-out" dataKey="ventas" name="Ventas" fill={C_VENTAS} radius={[4, 4, 0, 0]} maxBarSize={14} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="space-y-2">
        {[['Impresiones', num(m.impresiones)], ['Clics', num(m.clics)], ['CTR', pct(d.ctr, 2)], ['CPC', eur2(d.cpc)], ['Conversión', pct(d.cvr)], ['Coste por pedido', eur2(d.cpa)], ['ROAS', d.roas == null ? '—' : `${num(d.roas, 2)}×`]].map(([k, x]) => (
          <div key={k} className="flex justify-between rounded-xl bg-white/[0.03] px-3 py-1.5 text-[12.5px]"><span className="text-[var(--ls-t3)]">{k}</span><span className="font-bold tabular-nums">{x}</span></div>
        ))}
      </div>
    </div>
  )
}

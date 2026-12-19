'use client'

/* Marketing Test · baldosas · LA PÁGINA DE UN PRODUCTO: su ficha y sus cifras, la trayectoria (ventas, gasto, ACoS y los cambios del agente encima, sincronizados),
   sus 5 campañas desplegables, a dónde va el dinero, antes y después del agente, las búsquedas que venden, las cosechas, lo cortado y todo el historial */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useSpring, useTransform } from 'framer-motion'
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowLeft, ArrowRight, Bot, ChevronLeft, ChevronRight, Plus, Scissors, Sprout, Target, TrendingUp, X } from 'lucide-react'
import {
  AGENTE, AGENTE_DESDE, CLASE_CAMBIO, PRODUCTOS6, ROLES, ROL_COLOR, ROL_CORTO, ROL_QUE_HACE, anteriorDe, cambiosDeProducto, claseDe, cosechasDeProducto, derivadas, eur, eur2, fraseDe, gastoPorRol, marcasDeProducto, mejorasDeProducto,
  negativasDeProducto, nodoDeFlujo, num, pct, producto6, rolesDe, serieDe, simbolo, suma, type Campana6, type ClaseCambio, type Metricas, type Producto6, type Rol, type Ventana,
} from './datos'
import { Anillo, Delta, Foto, colorAcos, cx } from './comun'
import { ACENTO_ROL, C_GASTO, C_VENTAS, DEGRADADO, Etiqueta, IconoCambio, Termino, Interruptor, Pestanas, T, TOOLTIP, Tile } from './tema'
import { AvisoSoloAuto, DosLineas, FichaCampana, Historial, activaDe, cambiarCampana, pedidoHelium, presupuestoDe, soloGastaLaAuto, useAjustes } from './Campanas'
import { IconoHelium } from './Helium'
import { useTerminosDeProducto } from './vivo'
import { NombreProducto } from './NombreProducto'

type PropsProducto = { asin: string; v: Ventana; volver: () => void; irProducto: (a: string) => void; irCrear: () => void; irProductos: () => void }
export function PaginaProducto(props: PropsProducto) {
  const p = producto6(props.asin) ?? PRODUCTOS6[0]
  if (!p) return <div className={cx(T.tarjeta, 'p-10 text-center text-[13px] text-[var(--ls-t4)]')}>Este producto no está dado de alta en Productos.</div>
  return <ProductoDe key={p.asin} p={p} {...props} />
}

function ProductoDe({ p, v, volver, irProducto, irCrear, irProductos }: PropsProducto & { p: Producto6 }) {
  const [abierta, setAbierta] = useState<string | null>(null)
  const i = PRODUCTOS6.indexOf(p)
  const serie = useMemo(() => serieDe(p.ids, v), [p, v])
  const m = suma(serie)
  const ant = anteriorDe(p.ids, v)
  const d = derivadas(m)
  const campanaAbierta = abierta ? p.campanas6.find((c) => c.campaignId === abierta) ?? null : null
  const vacias = useMemo(() => { const de = (id: string) => suma(serieDe([id], v)); return soloGastaLaAuto(p, (id) => de(id).impresiones, (id) => de(id).gasto) }, [p, v])
  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={volver} className={cx(T.botonSec, 'gap-1.5')}><ArrowLeft size={14} />Volver</button>
        <div className="flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full bg-white/[0.04] p-1 sin-barra">
          <button onClick={() => irProducto(PRODUCTOS6[(i - 1 + PRODUCTOS6.length) % PRODUCTOS6.length].asin)} className="grid h-8 w-8 place-items-center rounded-full text-[var(--ls-t3)] hover:bg-white/[0.08]" title="Anterior"><ChevronLeft size={16} /></button>
          {PRODUCTOS6.map((x) => (
            <button key={x.asin} onClick={() => irProducto(x.asin)} title={x.nombre} className={cx('rounded-full p-0.5 transition', x.asin === p.asin ? 'ring-2 ring-[#FF7A1A]' : 'opacity-50 hover:opacity-100')}><Foto asin={x.asin} lado={30} redondo={15} /></button>
          ))}
          <button onClick={() => irProducto(PRODUCTOS6[(i + 1) % PRODUCTOS6.length].asin)} className="grid h-8 w-8 place-items-center rounded-full text-[var(--ls-t3)] hover:bg-white/[0.08]" title="Siguiente"><ChevronRight size={16} /></button>
        </div>
        <span className="ml-auto text-[12px] text-[var(--ls-t4)]">Cifras de los últimos {v} días · cambia el periodo arriba</span>
      </div>

      <div className="grid grid-cols-12 gap-4">
        <Ficha p={p} acos={d.acos} irProductos={irProductos} />
        <div className="col-span-12 grid grid-cols-2 gap-4 md:grid-cols-3 xl:col-span-8">
          <Kpi titulo="Vendido con anuncios" valor={eur(m.ventas)} delta={ant && <Delta v={pctCambio(m.ventas, ant.ventas)} />} grande />
          <Kpi titulo="Gastado en anuncios" valor={eur(m.gasto)} delta={ant && <Delta v={pctCambio(m.gasto, ant.gasto)} invertir />} grande />
          <Tile className="flex items-center gap-4 !p-4">
            <Anillo valor={Math.min(d.acos ?? 0, p.acosObjetivo * 2)} max={p.acosObjetivo * 2} lado={78} grosor={9} color={colorAcos(d.acos, p.acosObjetivo)} fondo="rgba(255,255,255,.07)"><span className="text-[15px] font-black">{d.acos == null ? '—' : pct(d.acos, 0)}</span></Anillo>
            <div><div className={T.rotulo}>ACoS</div><div className="text-[12px] text-[var(--ls-t3)]">objetivo {p.acosObjetivo} %</div>{ant && <div className="mt-1 text-[12px] font-semibold"><Delta v={d.acos != null && derivadas(ant).acos != null ? d.acos - derivadas(ant).acos! : null} invertir unidad=" pts" /></div>}</div>
          </Tile>
          <Kpi titulo="Pedidos con anuncios" valor={num(m.pedidos)} delta={ant && <Delta v={pctCambio(m.pedidos, ant.pedidos)} />} />
          <Kpi titulo="TACoS · 30 días" valor={p.tacos == null ? '—' : pct(p.tacos, 1)} delta={<span className="text-[var(--ls-t4)]">{p.ventasTotales == null ? 'sin las ventas totales de Amazon' : `de ${eur(p.ventasTotales)} vendidos en total`}</span>} />
          <Kpi titulo="Stock en Amazon" valor={p.stock == null ? '—' : `${num(p.stock)} uds`} color={p.stock === 0 ? 'var(--ls-e-rojo)' : (p.cobertura ?? 99) < 7 ? '#E0B341' : undefined} delta={<span className="text-[var(--ls-t4)]">{p.stock == null ? 'sin lectura del inventario' : p.stock === 0 ? `${num(p.enCamino ?? 0)} de camino` : `${p.cobertura == null ? '—' : num(p.cobertura, 1)} días de venta${p.enCamino ? ` · ${num(p.enCamino)} de camino` : ''}`}</span>} />
        </div>
        <Trayectoria p={p} v={v} serie={serie} />
      </div>

      <Tile className="!p-5" delay={0.1}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><div className="text-[17px] font-black">Sus campañas</div><div className="text-[12px] text-[var(--ls-t3)]">Las 5 de la estructura. Abre una para ver y tocar su presupuesto, sus pujas y sus keywords.</div></div><div className="flex items-center gap-3"><span className="text-[12px] text-[var(--ls-t4)]">{p.campanas6.length} campañas</span><IconoHelium pedido={pedidoHelium(p)} /></div></div>
        {vacias && <AvisoSoloAuto p={p} v={v} className="-mx-5 mb-4 border-y border-white/[0.06]" />}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          {rolesDe(p).map(({ rol, campanas }) => <TarjetaRol key={rol} p={p} rol={rol} campanas={campanas} v={v} abierta={abierta} abrir={(id) => setAbierta(abierta === id ? null : id)} irCrear={irCrear} />)}
        </div>
        <AnimatePresence mode="wait">
          {campanaAbierta && (
            <motion.div key={campanaAbierta.campaignId} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <div className="mt-4 rounded-[20px] border border-white/[0.07] bg-white/[0.02] pt-4">
                <div className="flex items-center gap-2 px-5 pb-2"><i className="h-2.5 w-2.5 rounded-full" style={{ background: campanaAbierta.rol ? ROL_COLOR[campanaAbierta.rol] : '#999' }} /><span className="text-[15px] font-black">{campanaAbierta.rol ? ROL_CORTO[campanaAbierta.rol] : campanaAbierta.resumen}</span><span className="text-[12px] text-[var(--ls-t4)]">{campanaAbierta.nombre}</span><button onClick={() => setAbierta(null)} className="ml-auto grid h-8 w-8 place-items-center rounded-full text-[var(--ls-t3)] hover:bg-white/[0.08]"><X size={15} /></button></div>
                <FichaCampana c={campanaAbierta} v={v} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Tile>

      <div className="grid grid-cols-12 gap-4">
        <Tile className="col-span-12 xl:col-span-7" delay={0.15}><DineroPorDia p={p} v={v} /></Tile>
        <Tile className="col-span-12 xl:col-span-5" delay={0.2}><RepartoPorRol p={p} v={v} /></Tile>
      </div>

      <div className="grid grid-cols-12 gap-4">
        <Tile className="col-span-12 xl:col-span-5" delay={0.2}><AntesYDespues p={p} /></Tile>
        <Tile className="col-span-12 xl:col-span-7" delay={0.25}><Busquedas p={p} v={v} /></Tile>
      </div>

      <div className="grid grid-cols-12 gap-4">
        <Tile className="col-span-12 xl:col-span-4" delay={0.25}><Cortado p={p} /></Tile>
        <Tile className="col-span-12 xl:col-span-8" delay={0.3}>
          <div className="mb-3 flex items-baseline justify-between"><div><div className="text-[17px] font-black">Trayectoria de cambios</div><div className="text-[12px] text-[var(--ls-t3)]">Todo lo que se ha hecho en sus campañas, del agente, a mano o al crearlas. Pulsa uno para leer por qué.</div></div></div>
          <Historial lista={cambiosDeProducto(p).filter((e) => e.entidad !== 'negativa')} conCampana limite={30} />
        </Tile>
      </div>
    </div>
  )
}
const pctCambio = (a: number, b: number) => (b > 0 ? ((a - b) / b) * 100 : null)

function Kpi({ titulo, valor, delta, grande = false, color }: { titulo: string; valor: string; delta?: ReactNode; grande?: boolean; color?: string }) {
  return (
    <Tile className="!p-4">
      <div className={T.rotulo}>{titulo}</div>
      <div className={cx('mt-1 font-black tabular-nums', grande ? 'text-[34px] leading-tight' : 'text-[24px]')} style={color ? { color } : undefined}>{valor}</div>
      <div className="mt-0.5 text-[12px] font-semibold">{delta}</div>
    </Tile>
  )
}

/* ---------------------------------------------------------------- medidor del ACoS (semicírculo con aguja) */
const VERDE = '#34D399', AMBAR = '#E0B341', ROJO = '#F87171'
function MedidorAcos({ acos, objetivo, equilibrio }: { acos: number | null; objetivo: number; equilibrio: number | null }) {
  const eq = equilibrio ?? objetivo * 1.6
  const escala = Math.min(150, Math.max(60, Math.ceil((eq * 1.45) / 10) * 10, Math.ceil(((acos ?? 0) * 1.12) / 10) * 10))
  const CX = 160, CY = 150, R = 118
  const ang = (x: number) => Math.PI - (Math.min(escala, Math.max(0, x)) / escala) * Math.PI
  const pt = (x: number, r = R) => [CX + r * Math.cos(ang(x)), CY - r * Math.sin(ang(x))] as const
  const arco = (a: number, b: number, r = R) => { if (b - a <= 0.05) return ''; const [x1, y1] = pt(a, r), [x2, y2] = pt(b, r); return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}` }
  const hueco = escala * 0.006 // 1° de aire entre zonas
  // Si el objetivo ya está por encima del punto de pérdida, no hay zona ámbar: de verde se pasa a rojo
  const finVerde = Math.min(objetivo, eq)
  const zonas = [
    { a: 0, b: finVerde, color: VERDE, nombre: 'Gana' },
    { a: finVerde, b: eq, color: AMBAR, nombre: 'Margen' },
    { a: eq, b: escala, color: ROJO, nombre: 'Pierde' },
  ]
  const valor = acos ?? 0
  const mv = useSpring(0, { stiffness: 60, damping: 16, mass: 0.9 })
  useEffect(() => { mv.set(valor) }, [valor, mv])
  const dVerde = useTransform(mv, (x) => arco(0, Math.min(x, finVerde - hueco)))
  const dAmbar = useTransform(mv, (x) => arco(finVerde + hueco, Math.min(x, eq - hueco)))
  const dRojo = useTransform(mv, (x) => arco(eq + hueco, Math.min(x, escala)))
  // La aguja se dibuja entera en cada fotograma (rotar un grupo SVG con framer no respeta el centro)
  const dAguja = useTransform(mv, (x) => {
    const a = ang(x), dx = Math.cos(a), dy = -Math.sin(a), px = Math.sin(a), py = Math.cos(a)
    const L = R - 26, cola = 14, w = 3.4
    return `M ${CX + px * w} ${CY + py * w} L ${CX + dx * L} ${CY + dy * L} L ${CX - px * w} ${CY - py * w} L ${CX - dx * cola} ${CY - dy * cola} Z`
  })
  const puntaX = useTransform(mv, (x) => pt(x)[0])
  const puntaY = useTransform(mv, (x) => pt(x)[1])
  const zona = acos == null ? null : acos >= eq ? 2 : acos <= objetivo ? 0 : 1
  const colorZona = zona == null ? 'var(--ls-t4)' : zonas[zona].color
  const marcas = Array.from({ length: escala / 10 + 1 }, (_, i) => i * 10)
  // El objetivo pone su texto a la izquierda de la rayita y la pérdida a la derecha: aunque caigan juntas, no se pisan
  const Marca = ({ x, color, texto, lado }: { x: number; color: string; texto: string; lado: 'izq' | 'der' }) => {
    const [x1, y1] = pt(x, R - 13), [x2, y2] = pt(x, R + 13), [lx, ly] = pt(x, R + 22)
    return (
      <g>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={2.5} strokeLinecap="round" />
        <text x={lx + (lado === 'izq' ? -3 : 3)} y={ly - 3} fill={color} fontSize={11} fontWeight={700} textAnchor={lado === 'izq' ? 'end' : 'start'} dominantBaseline="middle">{texto}</text>
      </g>
    )
  }
  return (
    <div>
      <svg viewBox="0 0 320 172" className="w-full overflow-visible">
        <defs>
          <filter id="brillo-acos" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" /></filter>
        </defs>
        {/* las tres zonas apagadas */}
        {zonas.map((z, i) => <path key={i} d={arco(z.a + (i ? hueco : 0), z.b - (i < 2 ? hueco : 0))} stroke={z.color} strokeOpacity={0.2} strokeWidth={13} fill="none" strokeLinecap="butt" />)}
        {/* lo recorrido, encendido y con brillo */}
        <g filter="url(#brillo-acos)" opacity={0.55}>
          <motion.path d={dVerde} stroke={VERDE} strokeWidth={13} fill="none" />
          <motion.path d={dAmbar} stroke={AMBAR} strokeWidth={13} fill="none" />
          <motion.path d={dRojo} stroke={ROJO} strokeWidth={13} fill="none" />
        </g>
        <motion.path d={dVerde} stroke={VERDE} strokeWidth={13} fill="none" />
        <motion.path d={dAmbar} stroke={AMBAR} strokeWidth={13} fill="none" />
        <motion.path d={dRojo} stroke={ROJO} strokeWidth={13} fill="none" />
        {/* rayitas cada 10 puntos */}
        {marcas.map((m) => { const [x1, y1] = pt(m, R - 22), [x2, y2] = pt(m, R - 17); return <line key={m} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,.22)" strokeWidth={1.2} /> })}
        {[0, escala].map((m) => { const [x, y] = pt(m, R - 34); return <text key={m} x={x} y={y + 8} fill="var(--ls-t4)" fontSize={10} textAnchor={m ? 'end' : 'start'}>{m} %</text> })}
        <Marca x={objetivo} color="#FFFFFF" texto={`objetivo ${objetivo} %`} lado="izq" />
        {equilibrio != null && <Marca x={equilibrio} color={ROJO} texto={`pierde desde ${Math.round(equilibrio)} %`} lado="der" />}
        {/* la aguja */}
        {acos != null && (
          <>
            <motion.path d={dAguja} fill="#F4F1EC" style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,.6))' }} />
            <circle cx={CX} cy={CY} r={9} fill="#1A1C20" stroke="#F4F1EC" strokeWidth={2.5} />
            <motion.circle cx={puntaX} cy={puntaY} r={7.5} fill={colorZona} stroke="#121417" strokeWidth={3} style={{ filter: `drop-shadow(0 0 8px ${colorZona})` }} />
          </>
        )}
      </svg>
      <div className="-mt-1 text-center">
        <div className="text-[40px] font-semibold leading-none tracking-[-0.04em] tabular-nums">{acos == null ? '—' : pct(acos, 0)}</div>
        <div className="mt-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--ls-t4)]">ACoS del periodo</div>
        <div className="mx-auto mt-2.5 flex max-w-[330px] items-baseline justify-center gap-1.5 text-[12.5px] font-medium leading-snug text-[var(--ls-t2)]">
          <i className="h-2 w-2 shrink-0 translate-y-[-1px] rounded-full" style={{ background: colorZona, boxShadow: `0 0 10px ${colorZona}` }} />
          <span>
          {acos == null ? 'Sin ventas con anuncios en estos días'
            : zona === 0 ? <>Dentro del objetivo · <b className="text-[var(--ls-t1)]">{num(objetivo - acos, 0)} puntos</b> de margen</>
            : zona === 1 ? <>Por encima del objetivo, pero aún gana · <b className="text-[var(--ls-t1)]">{num(eq - acos, 0)} puntos</b> hasta perder</>
            : <>Pierde dinero con los anuncios · <b className="text-[var(--ls-t1)]">{num(acos - eq, 0)} puntos</b> por encima</>}
        </span>
        </div>
        {equilibrio != null && equilibrio <= objetivo && <div className="mx-auto mt-2 max-w-[300px] text-[11.5px] leading-snug text-[var(--ls-t4)]">Con este coste, el objetivo del {objetivo} % ya no deja beneficio: se pierde dinero desde el {Math.round(equilibrio)} %.</div>}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- ficha del producto */
function Ficha({ p, acos, irProductos }: { p: Producto6; acos: number | null; irProductos: () => void }) {
  return (
    <Tile className="col-span-12 !p-5 xl:col-span-4 xl:row-span-2">
      <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,122,26,.28),transparent_70%)] blur-xl" />
      <div className="relative grid h-[230px] place-items-center rounded-[22px] bg-white"><Foto asin={p.asin} lado={210} redondo={0} /></div>
      <div className="relative mt-4"><NombreProducto p={p} className="text-[26px] font-black leading-tight tracking-tight" /></div>
      <div className="relative mt-1 line-clamp-2 text-[12.5px] text-[var(--ls-t3)]">{p.titulo}</div>
      <div className="relative mt-3 flex flex-wrap gap-1.5">
        {[p.asin, p.sku, `PVP ${eur2(p.precio)}`, p.coste != null ? `coste ${eur2(p.coste)}` : null, p.tarifaFba != null ? `FBA ${eur2(p.tarifaFba)}` : null, p.comisionPct != null ? `comisión ${num(p.comisionPct, 1)} %` : null].filter((x): x is string => Boolean(x)).map((x) => <span key={x} className={T.chip}>{x}</span>)}
        {p.coste == null && <button onClick={irProductos} className={cx(T.chip, 'text-[#FFB27A] hover:text-[#FFD2B0]')}>falta el coste · ponerlo</button>}
      </div>
      <div className="relative mt-5"><MedidorAcos acos={acos} objetivo={p.acosObjetivo} equilibrio={p.equilibrio} /></div>
      {p.postura && (
        <div className="relative mt-5 flex gap-3 rounded-2xl bg-white/[0.04] p-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#F26212]/15 ring-1 ring-[#F26212]/35"><Bot size={18} className="text-[#FF8A3D]" /></span>
          <div className="text-[12.5px]"><div className="font-bold">El agente está en modo «{p.postura}»</div><div className="text-[var(--ls-t3)]">{p.motivoPostura}</div></div>
        </div>
      )}
    </Tile>
  )
}

/* ---------------------------------------------------------------- trayectoria: tres gráficos sincronizados (ventas y gasto · ACoS · cambios del agente) */
function Trayectoria({ p, v, serie }: { p: Producto6; v: Ventana; serie: ReturnType<typeof serieDe> }) {
  const marcas = useMemo(() => marcasDeProducto(p, v), [p, v])
  const datos = serie.map((x) => {
    const es = marcas.get(x.fecha) ?? []
    const porClase = es.reduce((m, e) => { const k = claseDe(e); m[k] = (m[k] ?? 0) + 1; return m }, {} as Record<string, number>)
    const top = Object.entries(porClase).sort((a, b) => b[1] - a[1])[0]?.[0]
    return { ...x, cambios: es.length, claseTop: top, frases: es.slice(0, 6).map((e) => ({ clase: claseDe(e), texto: fraseDe(e) })), mas: Math.max(0, es.length - 6), acosG: x.acos == null ? null : Math.min(x.acos, 150) }
  })
  const agenteIdx = AGENTE_DESDE ? datos.findIndex((x) => x.fecha >= AGENTE_DESDE!) : -1
  const totalCambios = datos.reduce((s, x) => s + x.cambios, 0)
  const totalSerie = datos.reduce((s, x) => s + x.gasto + x.ventas, 0)
  const tick = { fill: 'var(--ls-t4)', fontSize: 10.5 }
  const Punta = ({ active, payload }: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!active || !payload?.length) return null
    const x = payload[0].payload
    return (
      <div style={TOOLTIP} className="max-w-[300px] space-y-1">
        <div className="font-bold text-[var(--ls-t1)]">{x.dia}</div>
        <div className="flex justify-between gap-6"><span style={{ color: C_VENTAS }}>● Ventas</span><b>{eur2(x.ventas)}</b></div>
        <div className="flex justify-between gap-6"><span style={{ color: C_GASTO }}>● Gasto</span><b>{eur2(x.gasto)}</b></div>
        <div className="flex justify-between gap-6"><span className="text-[var(--ls-t3)]">ACoS</span><b>{x.acos == null ? '—' : pct(x.acos, 0)}</b></div>
        {x.cambios > 0 && <div className="mt-1 border-t border-white/10 pt-1 text-[11.5px] text-[var(--ls-t2)]">{x.frases.map((f: { clase: ClaseCambio; texto: string }, i: number) => <div key={i} className="flex items-center gap-1.5 truncate"><IconoCambio clase={f.clase} color={CLASE_CAMBIO[f.clase].color} size={12} /><span className="truncate">{f.texto}</span></div>)}{x.mas > 0 && <div className="text-[var(--ls-t4)]">y {x.mas} más</div>}</div>}
      </div>
    )
  }
  return (
    <Tile className="col-span-12 !p-5 xl:col-span-8" delay={0.05}>
      <div className="flex items-start justify-between">
        <div><div className="text-[17px] font-black">Trayectoria</div><div className="text-[12px] text-[var(--ls-t3)]">Pasa el ratón: verás el día y lo que cambió el agente ese día</div></div>
        <div className="flex items-center gap-4 text-[12px] text-[var(--ls-t3)]"><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: C_VENTAS }} />Ventas</span><span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full" style={{ background: C_GASTO }} />Gasto</span><span className="flex items-center gap-1.5"><i className="h-2 w-4 rounded-sm bg-white/50" />Cambios del agente · {totalCambios}</span></div>
      </div>
      {totalSerie === 0 && <div className="mt-3 rounded-xl bg-[color-mix(in_srgb,var(--ls-e-rojo)_10%,transparent)] px-3 py-2 text-[12px] text-[#FCA5A5]">Sin gasto ni ventas en estos {v} días{p.stock === 0 ? ': está agotado y el agente ha bajado sus campañas al mínimo hasta que vuelva el stock.' : '.'} Prueba con un periodo más largo arriba.</div>}
      <div className="mt-3 h-[190px]">
        <ResponsiveContainer>
          <ComposedChart data={datos} syncId="tray" margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
            <defs><linearGradient id="v6v" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={C_VENTAS} stopOpacity={0.5} /><stop offset="100%" stopColor={C_VENTAS} stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,.05)" />
            <XAxis dataKey="dia" hide />
            <YAxis width={48} tick={tick} axisLine={false} tickLine={false} tickFormatter={(x) => `${x} ${simbolo()}`} />
            <Tooltip content={<Punta />} cursor={{ stroke: 'rgba(255,255,255,.25)', strokeDasharray: '3 3' }} />
            {agenteIdx > 0 && AGENTE_DESDE && <ReferenceLine x={datos[agenteIdx].dia} stroke="rgba(255,255,255,.45)" strokeDasharray="4 4" label={{ value: 'entra el agente', fill: '#C9C3BB', fontSize: 11, position: 'insideTopLeft' }} />}
            <Area animationDuration={600} animationEasing="ease-out" type="monotone" dataKey="ventas" name="Ventas" stroke={C_VENTAS} strokeWidth={2} fill="url(#v6v)" />
            <Line animationDuration={600} animationEasing="ease-out" type="monotone" dataKey="gasto" name="Gasto" stroke={C_GASTO} strokeWidth={2} dot={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex items-center gap-2 text-[10.5px] font-semibold text-[var(--ls-t4)]">ACoS del día<span className="font-normal">· la raya es el objetivo ({p.acosObjetivo} %)</span></div>
      <div className="h-[78px]">
        <ResponsiveContainer>
          <LineChart data={datos} syncId="tray" margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <XAxis dataKey="dia" hide />
            <YAxis width={48} tick={tick} axisLine={false} tickLine={false} tickFormatter={(x) => `${x} %`} domain={[0, (max: number) => Math.max(p.acosObjetivo * 2, Math.min(150, max))]} ticks={[0, p.acosObjetivo]} />
            <ReferenceArea y1={p.acosObjetivo} y2={500} fill="#F87171" fillOpacity={0.05} />
            <ReferenceLine y={p.acosObjetivo} stroke="rgba(255,255,255,.35)" strokeDasharray="4 4" />
            <Tooltip content={() => null} cursor={{ stroke: 'rgba(255,255,255,.25)', strokeDasharray: '3 3' }} />
            <Line animationDuration={600} animationEasing="ease-out" type="monotone" dataKey="acosG" name="ACoS" stroke="#FFD2B0" strokeWidth={2} dot={false} connectNulls />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="h-[58px]">
        <ResponsiveContainer>
          <BarChart data={datos} syncId="tray" margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <XAxis dataKey="dia" tick={tick} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={30} />
            <YAxis width={48} tick={tick} axisLine={false} tickLine={false} ticks={[0]} />
            <Tooltip content={() => null} cursor={{ fill: 'rgba(255,255,255,.05)' }} />
            <Bar animationDuration={600} animationEasing="ease-out" dataKey="cambios" name="Cambios" radius={[3, 3, 0, 0]} maxBarSize={12} shape={(crudo: unknown) => { const props = crudo as { x: number; y: number; width: number; height: number; payload: { claseTop?: string } }; return <rect x={props.x} y={props.y} width={props.width} height={Math.max(0, props.height)} rx={3} fill={props.payload.claseTop ? CLASE_CAMBIO[props.payload.claseTop as keyof typeof CLASE_CAMBIO].color : '#8E8780'} opacity={0.75} /> }} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-1 flex flex-wrap gap-3 pl-12 text-[10.5px] text-[var(--ls-t4)]">{(['negativa', 'puja', 'presupuesto', 'cosecha', 'ubicacion'] as const).map((k) => <span key={k} className="flex items-center gap-1"><i className="h-2 w-2 rounded-sm" style={{ background: CLASE_CAMBIO[k].color }} />{CLASE_CAMBIO[k].nombre}</span>)}</div>
    </Tile>
  )
}

/* ---------------------------------------------------------------- tarjeta de cada tipo de campaña */
function TarjetaRol({ p, rol, campanas, v, abierta, abrir, irCrear }: { p: Producto6; rol: Rol; campanas: Campana6[]; v: Ventana; abierta: string | null; abrir: (id: string) => void; irCrear: () => void }) {
  const aj = useAjustes()
  const color = ROL_COLOR[rol]
  if (!campanas.length) {
    return (
      <button onClick={irCrear} className="flex min-h-[250px] flex-col items-center justify-center gap-2 rounded-[20px] border-2 border-dashed p-4 text-center transition hover:bg-white/[0.03]" style={{ borderColor: `color-mix(in srgb, ${color} 40%, transparent)` }}>
        <span className="grid h-10 w-10 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}><Plus size={18} /></span>
        <div className="text-[14px] font-black" style={{ color }}>{ROL_CORTO[rol]}</div>
        <div className="text-[11.5px] text-[var(--ls-t4)]">{ROL_QUE_HACE[rol]}</div>
        <div className="mt-1 text-[12px] font-bold text-[#FF8A3D]">Crearla</div>
      </button>
    )
  }
  return (
    <div className="relative flex flex-col overflow-hidden rounded-[20px] border border-white/[0.07] bg-white/[0.03] p-4">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-20 opacity-25" style={{ background: `linear-gradient(180deg, ${color}, transparent)` }} />
      <div className="relative text-[14px] font-black" style={{ color }}>{ROL_CORTO[rol]}</div>
      <div className="relative text-[11px] text-[var(--ls-t4)]">{ROL_QUE_HACE[rol]}</div>
      <div className="relative mt-3 flex-1 space-y-3">
        {campanas.map((c) => {
          const s = serieDe([c.campaignId], v)
          const m: Metricas = suma(s)
          const dd = derivadas(m)
          const activa = activaDe(c, aj)
          const nodo = nodoDeFlujo(p.asin, c.campaignId)
          return (
            <div key={c.campaignId} className={cx(campanas.length > 1 && 'rounded-xl bg-white/[0.03] p-2.5')}>
              {campanas.length > 1 && <div className="mb-1 truncate text-[10.5px] text-[var(--ls-t4)]">{c.nombre.split('|').pop()?.trim()}</div>}
              <div className="flex items-center justify-between">
                <span className="text-[12px] font-bold tabular-nums">{eur2(presupuestoDe(c, aj))}<span className="text-[10.5px] font-normal text-[var(--ls-t4)]"> /día</span></span>
                <Interruptor pequeno encendido={activa} deshabilitado={c.archivada} cambiar={(x) => cambiarCampana(c, x)} titulo={activa ? 'Pausar la campaña en Amazon' : 'Encender la campaña en Amazon'} />
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><div className="h-full rounded-full" style={{ width: `${Math.min(100, c.usoPct ?? 0)}%`, background: (c.usoPct ?? 0) >= 95 ? '#E0B341' : color }} /></div>
              <div className="mt-0.5 text-[10.5px] text-[var(--ls-t4)]">{c.usoPct == null ? 'sin lectura de hoy' : `${num(c.usoPct, 0)} % gastado hoy`}{c.agotadaA ? ` · agotado ${c.agotadaA}` : ''}</div>
              <div className="mt-2 grid grid-cols-3 gap-1 text-center">
                {[['gasto', eur(m.gasto)], ['ventas', eur(m.ventas)], ['ACoS', dd.acos == null ? '—' : pct(dd.acos, 0)]].map(([k, x], i) => <div key={k} className="rounded-lg bg-white/[0.04] py-1"><div className="text-[12.5px] font-bold tabular-nums" style={i === 2 ? { color: colorAcos(dd.acos, p.acosObjetivo) } : undefined}>{x}</div><div className="text-[9.5px] text-[var(--ls-t4)]">{k}</div></div>)}
              </div>
              <div className="mt-2"><DosLineas gasto={s.map((x) => x.gasto)} ventas={s.map((x) => x.ventas)} ancho={200} alto={30} fluido /></div>
              {nodo && <div className="mt-1 flex flex-wrap gap-x-2 text-[10.5px] text-[var(--ls-t4)]">{nodo.entran > 0 && <span className="inline-flex items-center gap-0.5"><Sprout size={11} className="text-[#4ADE80]" />{nodo.entran} entran</span>}{nodo.salen > 0 && <span>↗ {nodo.salen} salen</span>}{nodo.negativas > 0 && <span className="inline-flex items-center gap-0.5"><Scissors size={11} className="text-[#F87171]" />{nodo.negativas}</span>}{(nodo.pujas.suben + nodo.pujas.bajan) > 0 && <span className="inline-flex items-center gap-0.5"><Target size={11} className="text-[#7DB1FF]" />{nodo.pujas.suben}▲ {nodo.pujas.bajan}▼</span>}</div>}
              <button onClick={() => abrir(c.campaignId)} className={cx('mt-2 w-full rounded-full py-1.5 text-[12px] font-bold transition', abierta === c.campaignId ? cx(DEGRADADO, 'text-[#FFFFFF]') : 'bg-white/[0.06] text-[var(--ls-t2)] hover:bg-white/[0.1]')}>{abierta === c.campaignId ? 'Abierta ↓' : 'Abrir y tocar'}</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- a dónde va el dinero */
/** Un trozo de la barra apilada: 2 px de aire encima (así se separan los tipos) y las esquinas redondeadas */
function Trozo(props: { x?: number; y?: number; width?: number; height?: number; fill?: string }) {
  const { x = 0, y = 0, width = 0, height = 0, fill } = props
  if (!height || height < 0.6) return null
  const h = Math.max(0.8, height - 2)
  return <rect x={x} y={y + (height - h)} width={width} height={h} rx={Math.min(3, width / 2, h / 2)} fill={fill} />
}
const fechaLarga = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })

function BurbujaDinero({ active, payload, roles }: { active?: boolean; payload?: Array<{ payload: Record<string, number | string> }>; roles: Rol[] }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  const n = (k: string) => Number(d[k] ?? 0)
  const filas = roles.filter((r) => n(r) > 0 || n(`v:${r}`) > 0)
  const g = roles.reduce((s, r) => s + n(r), 0)
  const vt = roles.reduce((s, r) => s + n(`v:${r}`), 0)
  return (
    <div className="min-w-[250px] rounded-[14px] border border-white/10 bg-[#121417] px-3 py-2.5 text-[12px] shadow-[0_18px_40px_-16px_rgba(0,0,0,.9)]">
      <div className="mb-2 text-[11.5px] font-semibold first-letter:uppercase text-[var(--ls-t2)]">{fechaLarga(String(d.fecha))}</div>
      <div className="mb-1 grid grid-cols-[1fr_62px_62px] text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]"><span /><span className="text-right">Gasto</span><span className="text-right">Ventas</span></div>
      {filas.length === 0 && <div className="text-[var(--ls-t4)]">Ese día no gastó nada</div>}
      {filas.map((r) => (
        <div key={r} className="grid grid-cols-[1fr_62px_62px] items-center py-[2px]">
          <span className="flex items-center gap-1.5 text-[var(--ls-t2)]"><i className="h-2 w-2 rounded-full" style={{ background: ACENTO_ROL[r] }} />{ROL_CORTO[r]}</span>
          <span className="text-right tabular-nums text-[var(--ls-t1)]">{eur2(n(r))}</span>
          <span className="text-right tabular-nums text-[var(--ls-t2)]">{n(`v:${r}`) ? eur(n(`v:${r}`)) : '—'}</span>
        </div>
      ))}
      <div className="mt-1.5 grid grid-cols-[1fr_62px_62px] border-t border-white/10 pt-1.5 font-semibold">
        <span>Total {g > 0 && vt > 0 && <span className="ml-1 font-normal text-[var(--ls-t4)]">ACoS <b style={{ color: colorAcos((g / vt) * 100) }}>{pct((g / vt) * 100, 0)}</b></span>}</span>
        <span className="text-right tabular-nums">{eur2(g)}</span>
        <span className="text-right tabular-nums" style={{ color: C_VENTAS }}>{eur(vt)}</span>
      </div>
    </div>
  )
}

function DineroPorDia({ p, v }: { p: Producto6; v: Ventana }) {
  const datos = useMemo(() => gastoPorRol(p, v), [p, v])
  const [ocultos, setOcultos] = useState<ReadonlySet<Rol>>(new Set())
  const totales = ROLES.map((r) => ({ r, g: datos.reduce((s, d) => s + Number(d[r] ?? 0), 0) }))
  const conGasto = totales.filter((x) => x.g > 0)
  const sinGasto = ROLES.filter((r) => p.campanas6.some((c) => c.rol === r) && !conGasto.some((x) => x.r === r))
  const visibles = conGasto.map((x) => x.r).filter((r) => !ocultos.has(r))
  const total = visibles.reduce((s, r) => s + totales.find((x) => x.r === r)!.g, 0)
  const media = total / Math.max(1, datos.length)
  const alternar = (r: Rol) => setOcultos((o) => { const n = new Set(o); if (n.has(r)) n.delete(r); else n.add(r); return n })
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="text-[17px] font-black">A dónde va el dinero, día a día</div>
          <div className="flex items-center gap-1.5 text-[12px] text-[var(--ls-t3)]">{eur(total)} en {v} días · <svg width="16" height="2" aria-hidden><line x1="0" y1="1" x2="16" y2="1" stroke="rgba(255,255,255,.5)" strokeDasharray="3 3" /></svg>{eur2(media)} al día de media</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {conGasto.map(({ r, g }) => {
          const off = ocultos.has(r)
          return (
            <button key={r} onClick={() => alternar(r)} title={off ? 'Volver a enseñarlo' : 'Quitarlo del gráfico'} className={cx('flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] transition', off ? 'border-white/[0.05] text-[var(--ls-t4)] line-through opacity-60' : 'border-white/10 bg-white/[0.04] text-[var(--ls-t2)] hover:bg-white/[0.07]')}>
              <i className="h-2 w-2 rounded-full" style={{ background: off ? 'rgba(255,255,255,.25)' : ACENTO_ROL[r] }} />{ROL_CORTO[r]}<b className="tabular-nums text-[var(--ls-t1)]">{eur(g)}</b>
            </button>
          )
        })}
        {sinGasto.length > 0 && <span className="ml-1 text-[11px] text-[var(--ls-t4)]">Sin gasto: {sinGasto.map((r) => ROL_CORTO[r]).join(' y ')}</span>}
      </div>
      <div className="mt-3 min-h-[214px] flex-1">
        <ResponsiveContainer>
          <BarChart data={datos} barCategoryGap="30%" margin={{ top: 14, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="rgba(255,255,255,.045)" />
            <XAxis dataKey="dia" tick={{ fill: 'var(--ls-t4)', fontSize: 10.5 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={28} />
            <YAxis width={40} tick={{ fill: 'var(--ls-t4)', fontSize: 10.5 }} axisLine={false} tickLine={false} tickFormatter={(x) => `${x} ${simbolo()}`} />
            <Tooltip isAnimationActive={false} wrapperStyle={{ outline: 'none', zIndex: 20 }} cursor={{ fill: 'rgba(255,255,255,.04)', radius: 6 } as object} content={<BurbujaDinero roles={visibles} />} />
            {media > 0 && <ReferenceLine y={media} stroke="rgba(255,255,255,.32)" strokeDasharray="3 4" />}
            {visibles.map((r) => <Bar key={r} dataKey={r} stackId="a" fill={ACENTO_ROL[r]} shape={<Trozo />} maxBarSize={14} animationDuration={600} animationEasing="ease-out" />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

/** Una barra fina del reparto: el largo es su parte del total (la más grande llena la fila) */
const BarraFina = ({ texto, valor, max, color, detalle, i }: { texto: string; valor: number; max: number; color: string; detalle: string; i: number }) => (
  <div className="grid grid-cols-[46px_1fr_96px] items-center gap-2">
    <span className="text-[10.5px] text-[var(--ls-t4)]">{texto}</span>
    <div className="h-[7px] rounded-full bg-white/[0.05]">
      <motion.div className="h-full rounded-full" style={{ background: color, boxShadow: `0 0 12px -2px ${color}` }} initial={{ width: 0 }} animate={{ width: `${Math.max(1.5, (valor / max) * 100)}%` }} transition={{ duration: 0.6, delay: i * 0.05, ease: [0.16, 1, 0.3, 1] }} />
    </div>
    <span className="whitespace-nowrap text-right text-[11.5px] tabular-nums text-[var(--ls-t2)]"><b className="text-[var(--ls-t1)]">{pct(valor, 0)}</b> · {detalle}</span>
  </div>
)

function RepartoPorRol({ p, v }: { p: Producto6; v: Ventana }) {
  const filas = ROLES.filter((rol) => p.campanas6.some((c) => c.rol === rol)).map((rol) => { const m = suma(serieDe(p.campanas6.filter((c) => c.rol === rol).map((c) => c.campaignId), v)); return { rol, ...m, acos: derivadas(m).acos } })
  const activas = filas.filter((x) => x.gasto > 0 || x.ventas > 0).sort((a, b) => b.gasto - a.gasto)
  const quietas = filas.filter((x) => !(x.gasto > 0 || x.ventas > 0))
  const g = activas.reduce((s, x) => s + x.gasto, 0) || 1
  const vt = activas.reduce((s, x) => s + x.ventas, 0) || 1
  const partes = activas.map((x) => ({ ...x, pg: (x.gasto / g) * 100, pv: (x.ventas / vt) * 100 }))
  const max = Math.max(1, ...partes.flatMap((x) => [x.pg, x.pv]))
  const mejor = partes.filter((x) => x.ventas > 0).sort((a, b) => b.pv - b.pg - (a.pv - a.pg))[0]
  const peor = partes.filter((x) => x.gasto > 0).sort((a, b) => a.pv - a.pg - (b.pv - b.pg))[0]
  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-[17px] font-black">Gasto frente a ventas por tipo</div>
          <div className="text-[12px] text-[var(--ls-t3)]">Qué parte del gasto se lleva cada tipo y qué parte de las ventas trae</div>
        </div>
        <div className="flex shrink-0 items-center gap-3 pt-1 text-[11px] text-[var(--ls-t3)]">
          <span className="flex items-center gap-1.5"><i className="h-[7px] w-3 rounded-full" style={{ background: C_GASTO }} />Gasto</span>
          <span className="flex items-center gap-1.5"><i className="h-[7px] w-3 rounded-full" style={{ background: C_VENTAS }} />Ventas</span>
        </div>
      </div>
      {partes.length === 0 ? (
        <div className="mt-6 text-[12.5px] text-[var(--ls-t4)]">Sin gasto ni ventas en estos {v} días.</div>
      ) : (
        <div className="mt-4 space-y-3.5">
          {partes.map((x, i) => (
            <div key={x.rol}>
              <div className="mb-1.5 flex items-center gap-2 text-[12.5px]">
                <i className="h-2 w-2 rounded-full" style={{ background: ACENTO_ROL[x.rol] }} />
                <span className="flex-1 font-semibold">{ROL_CORTO[x.rol]}</span>
                <span className="text-[11px] text-[var(--ls-t4)]">ACoS</span>
                <span className="w-10 text-right font-bold tabular-nums" style={{ color: colorAcos(x.acos, p.acosObjetivo) }}>{x.acos == null ? '—' : pct(x.acos, 0)}</span>
              </div>
              <div className="space-y-1">
                <BarraFina texto="Gasto" valor={x.pg} max={max} color={C_GASTO} detalle={eur(x.gasto)} i={i} />
                <BarraFina texto="Ventas" valor={x.pv} max={max} color={C_VENTAS} detalle={eur(x.ventas)} i={i} />
              </div>
            </div>
          ))}
        </div>
      )}
      {mejor && partes.length > 1 && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-white/[0.06] bg-white/[0.03] px-3 py-2 text-[12px] leading-snug text-[var(--ls-t2)]">
          <TrendingUp size={14} className="mt-[1px] shrink-0 text-[var(--ls-e-verde)]" />
          <span><b className="text-[var(--ls-t1)]">{ROL_CORTO[mejor.rol]}</b> es el que mejor rinde: trae el {pct(mejor.pv, 0)} de las ventas con el {pct(mejor.pg, 0)} del gasto.{peor && peor.rol !== mejor.rol && peor.pg - peor.pv > 3 ? <> {ROL_CORTO[peor.rol]} se lleva el {pct(peor.pg, 0)} del gasto y trae el {pct(peor.pv, 0)} de las ventas.</> : null}</span>
        </div>
      )}
      {quietas.length > 0 && <div className="mt-2 text-[11px] text-[var(--ls-t4)]">Sin gasto ni ventas en estos {v} días: {quietas.map((x) => ROL_CORTO[x.rol]).join(' y ')}</div>}
    </>
  )
}

/* ---------------------------------------------------------------- antes y después */
function AntesYDespues({ p }: { p: Producto6 }) {
  const mj = useMemo(() => mejorasDeProducto(p), [p])
  const hayAgente = mj.antesAgente != null && AGENTE_DESDE != null
  const [modoElegido, setModo] = useState<'agente' | 'mes'>('agente')
  const modo = hayAgente ? modoElegido : 'mes'
  const desde = AGENTE_DESDE ? new Date(`${AGENTE_DESDE}T12:00:00Z`) : null
  const corta = (d: Date) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', '')
  const etAntes = desde ? `${corta(new Date(desde.getTime() - 14 * 864e5))} – ${corta(new Date(desde.getTime() - 864e5))}` : ''
  const [a, b, da, db, etA, etB] = modo === 'agente' && mj.antesAgente ? [mj.antesAgente, mj.ultimos14, 14, 14, etAntes, 'últimos 14 días'] as const : [mj.prev30, mj.ult30, 30, 30, '30 días anteriores', 'últimos 30 días'] as const
  const A = derivadas(a), B = derivadas(b)
  const filas: Array<{ k: string; x: number | null; y: number | null; f: (n: number | null) => string; invertir?: boolean; puntos?: boolean }> = [
    { k: 'Ventas al día', x: a.ventas / da, y: b.ventas / db, f: (n) => eur(n) },
    { k: 'Gasto al día', x: a.gasto / da, y: b.gasto / db, f: (n) => eur2(n), invertir: true },
    { k: 'ACoS', x: A.acos, y: B.acos, f: (n) => (n == null ? '—' : pct(n, 0)), invertir: true, puntos: true },
    { k: 'Coste por clic', x: A.cpc, y: B.cpc, f: (n) => eur2(n), invertir: true },
    { k: 'Conversión', x: A.cvr, y: B.cvr, f: (n) => (n == null ? '—' : pct(n, 1)), puntos: true },
  ]
  // La temporada: noviembre y diciembre venden más (Black Friday y Navidad), o el agente está en un evento
  const mes = new Date().getMonth()
  const temporada = AGENTE?.evento?.nombre ?? (mes === 10 ? 'Black Friday' : mes === 11 ? 'Navidad' : null)
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div><div className="text-[17px] font-black">Antes y después</div><div className="text-[12px] text-[var(--ls-t3)]">{modo === 'agente' && desde ? `Las dos semanas antes de encender el agente (${corta(desde)}) y las dos últimas` : 'Los últimos 30 días frente a los 30 anteriores'}</div></div>
        {hayAgente && <Pestanas id="ayd" valor={modo} cambiar={setModo} opciones={[{ id: 'agente', n: 'Con el agente' }, { id: 'mes', n: '30 días' }]} />}
      </div>
      <div className="mt-4 grid grid-cols-[1fr_auto_1fr_auto] items-center gap-x-3 gap-y-2.5">
        <span /><span className="text-right text-[11px] text-[var(--ls-t4)]">{etA}</span><span /><span className="text-right text-[11px] font-semibold text-[var(--ls-t2)]">{etB}</span>
        {filas.map((f) => {
          const dlt = f.x == null || f.y == null ? null : f.puntos ? f.y - f.x : f.x > 0 ? ((f.y - f.x) / f.x) * 100 : null
          return [
            <span key={f.k + 'k'} className="text-[12.5px] text-[var(--ls-t3)]">{f.k}</span>,
            <span key={f.k + 'a'} className="text-right text-[13px] tabular-nums text-[var(--ls-t3)]">{f.f(f.x)}</span>,
            <span key={f.k + 'f'} className="text-center text-[var(--ls-t4)]"><ArrowRight size={13} className="inline" /> <Delta v={dlt} invertir={f.invertir} unidad={f.puntos ? ' pts' : ' %'} className="text-[11.5px] font-bold" /></span>,
            <span key={f.k + 'b'} className="text-right text-[15px] font-black tabular-nums">{f.f(f.y)}</span>,
          ]
        })}
      </div>
      {(modo === 'agente' || temporada) && <div className="mt-4 rounded-xl bg-white/[0.04] px-3 py-2 text-[11.5px] text-[var(--ls-t3)]">{temporada ? `Ojo: estas semanas venden más por ${temporada}, así que la subida de ventas no es toda del agente. Lo que sí depende de él es el ACoS y el coste por clic.` : 'Lo que depende del agente es sobre todo el ACoS y el coste por clic: las ventas también se mueven con la temporada.'}</div>}
      {b.gasto === 0 && <div className="mt-3 rounded-xl bg-[color-mix(in_srgb,var(--ls-e-rojo)_12%,transparent)] px-3 py-2 text-[12px] text-[#FCA5A5]">Sin gasto en estos días{p.stock === 0 ? ': el producto está sin stock y el agente ha recortado su publicidad.' : '.'}</div>}
    </>
  )
}

/* ---------------------------------------------------------------- búsquedas */
function Busquedas({ p, v }: { p: Producto6; v: Ventana }) {
  const { terminos, cargando } = useTerminosDeProducto(p, v)
  const venden = terminos.filter((t) => t.tipo !== 'auto' && t.m.ventas > 0).sort((a, b) => b.m.ventas - a.m.ventas).slice(0, 8)
  const cosechas = cosechasDeProducto(p)
  const max = venden[0]?.m.ventas ?? 1
  return (
    <>
      <div className="flex items-baseline justify-between"><div className="text-[17px] font-black">Las búsquedas que venden</div><span className="text-[12px] text-[var(--ls-t4)]">keywords y ASIN · {v} días</span></div>
      <div className="mt-3 space-y-1.5">
        {cargando && <div className="py-6 text-center text-[12.5px] text-[var(--ls-t4)]">Leyendo las keywords…</div>}
        {!cargando && venden.length === 0 && <div className="py-6 text-center text-[12.5px] text-[var(--ls-t4)]">Ninguna keyword ni ASIN ha vendido en estos días.</div>}
        {venden.map((t, i) => {
          const d = derivadas(t.m)
          return (
            <div key={t.id + t.campana.campaignId} className="grid grid-cols-[18px_1fr_auto_64px_52px] items-center gap-3">
              <span className="text-[12px] font-black text-[var(--ls-t4)]">{i + 1}</span>
              <div className="min-w-0">
                <div className="flex items-center gap-2"><span className="truncate text-[13px] font-semibold">{t.texto}</span>{t.campana.rol && <Etiqueta color={ACENTO_ROL[t.campana.rol]}>{ROL_CORTO[t.campana.rol]}</Etiqueta>}</div>
                <div className="mt-1 h-1.5 rounded-full bg-white/[0.06]"><motion.div className="h-full rounded-full bg-[#FF8A3D]" initial={{ width: 0 }} animate={{ width: `${(t.m.ventas / max) * 100}%` }} transition={{ delay: i * 0.05 }} /></div>
              </div>
              <span className="text-[11.5px] tabular-nums text-[var(--ls-t4)]">{num(t.m.pedidos)} ped. · puja {t.pujaEstimada ? '≈ ' : ''}{eur2(t.puja)}</span>
              <span className="text-right text-[13px] font-bold tabular-nums">{eur(t.m.ventas)}</span>
              <span className="text-right text-[12.5px] font-black tabular-nums" style={{ color: colorAcos(d.acos, p.acosObjetivo) }}>{d.acos == null ? '—' : pct(d.acos, 0)}</span>
            </div>
          )
        })}
      </div>
      {cosechas.length > 0 && (
        <div className="mt-5">
          <div className="mb-2 flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ls-t2)]"><Sprout size={14} className="text-[#4ADE80]" />Cosechadas a Exacta<span className="text-[var(--ls-t4)]">· {cosechas.length}</span></div>
          <div className="flex flex-wrap gap-1.5">{cosechas.slice(0, 14).map((c) => <Termino key={c.termino + c.fecha} signo="+" texto={c.termino} title={`${new Date(c.fecha).toLocaleDateString('es-ES')} · ${c.quien}${c.desde ? ` · desde ${ROL_CORTO[c.desde as Rol] ?? c.desde}` : ''}${c.hacia ? ` → ${ROL_CORTO[c.hacia as Rol] ?? c.hacia}` : ''}\n${c.motivo}`} />)}</div>
        </div>
      )}
    </>
  )
}

function Cortado({ p }: { p: Producto6 }) {
  const lista = useMemo(() => negativasDeProducto(p).sort((a, b) => b.gasto - a.gasto), [p])
  const [todas, setTodas] = useState(false)
  const gasto = lista.reduce((s, x) => s + x.gasto, 0)
  const agente = lista.filter((x) => x.quien === 'Agente PPC').length
  return (
    <>
      <div className="text-[17px] font-black">Lo que el agente ha cortado</div>
      <div className="text-[12px] text-[var(--ls-t3)]">Búsquedas que gastaban sin vender o no eran de este producto</div>
      <div className="mt-3 flex items-end gap-3"><span className="text-[40px] font-black leading-none">{num(lista.length)}</span><span className="pb-1 text-[12.5px] text-[var(--ls-t3)]">excluidas · {agente} por el agente{gasto > 0 ? ` · ${eur2(gasto)} que gastaban` : ''}</span></div>
      <div className={cx('mt-3 flex flex-wrap gap-1.5', todas && 'max-h-[420px] overflow-y-auto pr-1')}>
        {(todas ? lista : lista.slice(0, 36)).map((x, i) => <Termino key={x.termino + i} signo="−" texto={x.termino} dato={x.gasto > 0 ? eur2(x.gasto) : undefined} title={`${new Date(x.fecha).toLocaleDateString('es-ES')} · ${x.quien}\n${x.motivo}`} />)}
      </div>
      {lista.length > 36 && <button onClick={() => setTodas(!todas)} className="mt-3 text-[12px] font-bold text-[#FF8A3D]">{todas ? 'Ver menos' : `Ver las ${num(lista.length)}`}</button>}
    </>
  )
}


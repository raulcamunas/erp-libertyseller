'use client'

/* MARKETING TEST · BALDOSAS — el módulo entero: la barra de cuentas a la izquierda (clientes, países, apartados y productos), un periodo para todo arriba, un mosaico de inicio,
   campañas que se despliegan con su presupuesto, sus pujas y sus keywords (que se tocan de verdad en Amazon), una página por producto y el flujo como árbol.
   Lo que ya funcionaba en el ERP (próximos cambios, agente, resultados, ficha, log, crear campañas, alta de productos y la vista clásica de campañas con Brands y Display)
   son las pantallas de siempre, metidas en el mismo marco: se conservan sus candados (la ficha firmada, las campañas que nacen en pausa, las negativas cruzadas…). */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts'
import {
  ArrowLeft, ArrowRight, BookOpenCheck, Bot, ChevronRight, FileClock, Flame, GitBranch, Inbox, LayoutGrid, Loader2, Megaphone, Package, PanelLeftClose, PanelLeftOpen, RefreshCw, Rocket, Search, Star, TrendingDown, TrendingUp, Trophy, Users,
} from 'lucide-react'
import { MercadoDeImagenes } from '@/components/productos/ImagenDeProducto'
import { mktDePais } from '@/lib/productos/imagenes'
import { nombreDePais } from '@/lib/ads/paises'
import { EstadoVacio } from '@/components/ui-ls'
import type { ClienteDeBarra } from '../BarraDeClientes'
import { bandera } from '../piezas'
import { PestanaAgente } from '../PestanaAgente'
import { PestanaCampanas } from '../PestanaCampanas'
import { PestanaFicha } from '../PestanaFicha'
import { PestanaLog } from '../PestanaLog'
import { PestanaPropuestas } from '../PestanaPropuestas'
import { PestanaResultados } from '../PestanaResultados'
import { AvisosDeCuenta } from '../AvisosDeCuenta'
import {
  AGENTE, AHORRO_NEGATIVAS, CAMPANAS6, CLASE_CAMBIO, HECHOS_HOY, LINEA, OBJETIVO, PENDIENTES, PRODUCTOS6, RITMO, ROLES, ROL_COLOR, ROL_CORTO, SALUD, TERMINOS_QUE_VENDEN, TERMINOS_SIN_VENTA, TOPES, VENTANAS,
  anteriorDe, derivadas, eur, eur2, haceCuanto, num, pct, producto6, serieDe, suma, type ClaseCambio, type Ventana,
} from './datos'
import { Anillo, Cifra, Foto, colorAcos, cx } from './comun'
import { ACENTO_ROL, C_GASTO, DEGRADADO, Estado, IconoCambio, Kbd, T, TOOLTIP, Termino, Tile } from './tema'
import { BaldosaSB, ChipDelta, ElegirFondo, Fondo } from './fondo'
import { Campanas, DosLineas, reiniciarAjustes } from './Campanas'
import { PaginaProducto } from './Producto'
import { Flujo } from './Flujo'
import { olvidarFlujos, useCuenta } from './vivo'
import { Lanzar, type InicioLanzar } from './Lanzar'
import { RECARGAR_PPC } from './NombreProducto'
import { PanelHelium } from './Helium'
import { AltaProductos } from './AltaProductos'

const NAV: Array<{ id: string; n: string; i: ReactNode; k: string }> = [
  { id: 'resumen', n: 'Inicio', i: <LayoutGrid size={16} />, k: '1' },
  { id: 'campanas', n: 'Campañas', i: <Megaphone size={16} />, k: '2' },
  { id: 'propuestas', n: 'Próximos cambios', i: <Inbox size={16} />, k: '3' },
  { id: 'agente', n: 'Agente', i: <Bot size={16} />, k: '4' },
  { id: 'resultados', n: 'Resultados', i: <Trophy size={16} />, k: '5' },
  { id: 'flujo', n: 'Flujo', i: <GitBranch size={16} />, k: '6' },
  { id: 'productos', n: 'Productos', i: <Package size={16} />, k: '7' },
  { id: 'ficha', n: 'Ficha de cuenta', i: <BookOpenCheck size={16} />, k: '8' },
  { id: 'log', n: 'Log de cambios', i: <FileClock size={16} />, k: '9' },
]
/** Pantallas que no están en la barra: crear campañas, la página de un producto, el alta de productos y la vista clásica de campañas */
const OTRAS: Record<string, string> = { crear: 'Lanzar un producto', producto: 'Producto', 'alta-productos': 'Costes y alta de productos', 'campanas-clasica': 'Campañas · vista clásica' }
const valida = (t: string) => NAV.some((x) => x.id === t) || t in OTRAS
/** Las pantallas que leen los datos de la cuenta (las demás son las de siempre y cargan solas) */
const CON_DATOS = new Set(['resumen', 'campanas', 'producto', 'flujo', 'productos'])

interface Props { clientes: ClienteDeBarra[]; clienteInicial: string; cuentaInicial: string | null; pestana: string }

export function Bento({ clientes, clienteInicial, cuentaInicial, pestana }: Props) {
  const [clienteSlug, setClienteSlug] = useState(clienteInicial)
  const [cuentaId, setCuentaId] = useState<string | null>(cuentaInicial)
  const [tab, setTabRaw] = useState(valida(pestana) ? pestana : 'resumen')
  const [asin, setAsin] = useState('')
  const [abierta, setAbierta] = useState('')
  const [v, setV] = useState<Ventana>(30)
  const [paleta, setPaleta] = useState(false)
  const desde = useRef('campanas')
  const scroller = useRef<HTMLDivElement>(null)
  // La barra de cuentas se puede plegar (con la barra del ERP abierta, la tabla de campañas gana 264 px); se recuerda en este navegador
  const [plegada, setPlegadaRaw] = useState(false)
  useEffect(() => { try { setPlegadaRaw(localStorage.getItem('ppc-barra-plegada') === '1') } catch { /* sin almacenamiento */ } }, [])
  const setPlegada = (x: boolean) => { setPlegadaRaw(x); try { localStorage.setItem('ppc-barra-plegada', x ? '1' : '0') } catch { /* sin almacenamiento */ } }

  const cliente = clientes.find((c) => c.slug === clienteSlug) ?? clientes[0]
  const cuenta = cliente?.cuentas.find((c) => c.id === cuentaId) ?? cliente?.cuentas[0] ?? null
  const info = cuenta && cliente ? { cliente: cliente.nombre, pais: cuenta.pais, moneda: cuenta.moneda ?? 'EUR', nombre: cuenta.nombre ?? '' } : null
  const datos = useCuenta(cuenta?.id ?? null, info)

  // Lo que no viene del servidor (producto, campaña abierta, periodo) se lee de la dirección al llegar
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    const a = q.get('a'), k = q.get('k'), d = Number(q.get('d'))
    if (a && /^[A-Z0-9]{10}$/i.test(a)) setAsin(a.toUpperCase())
    if (k && /^\d{1,20}$/.test(k)) setAbierta(k)
    if (VENTANAS.includes(d as Ventana)) setV(d as Ventana)
  }, [])
  // …y todo lo elegido vive en la dirección (sin pasar por el servidor): se puede recargar o compartir
  useEffect(() => {
    if (!cliente) return
    const q = new URLSearchParams(window.location.search)
    q.set('c', cliente.slug)
    if (cuenta) q.set('p', cuenta.id); else q.delete('p')
    q.set('t', tab)
    if (tab === 'producto' && asin) q.set('a', asin); else q.delete('a')
    if (tab === 'campanas' && abierta) q.set('k', abierta); else q.delete('k')
    if (v !== 30) q.set('d', String(v)); else q.delete('d')
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${q.toString()}`)
  }, [cliente, cuenta, tab, asin, abierta, v])

  const subir = () => { if (window.matchMedia('(min-width: 1024px)').matches) scroller.current?.scrollTo({ top: 0 }); else window.scrollTo({ top: 0 }) }
  const setTab = (t: string) => { setTabRaw(t); subir() }
  const irProducto = (a: string) => { if (tab !== 'producto') desde.current = tab; setAsin(a); setTab('producto') }
  const abrirCampana = (id: string) => { setAbierta(id); setTabRaw('campanas') }
  const elegirCuenta = (slug: string, id: string | null) => {
    reiniciarAjustes(); olvidarFlujos()
    setClienteSlug(slug); setCuentaId(id); setAsin(''); setAbierta('')
    if (tab === 'producto' || tab === 'alta-productos' || tab === 'campanas-clasica') setTabRaw('resumen')
    subir()
  }
  const recargar = () => { reiniciarAjustes(); olvidarFlujos(); void datos.recargar() }
  // Lo que cambia algo desde dentro de una pantalla (p. ej. el nombre de un producto) pide volver a leer los datos con este evento
  const recargarRef = useRef(recargar)
  recargarRef.current = recargar
  useEffect(() => {
    const f = () => recargarRef.current()
    window.addEventListener(RECARGAR_PPC, f)
    return () => window.removeEventListener(RECARGAR_PPC, f)
  }, [])
  // «Crearla» o «Crear Brands o Display» desde un producto: Lanzar se abre con él elegido (al salir de Lanzar se olvida)
  const [inicioLanzar, setInicioLanzar] = useState<InicioLanzar>(null)
  const irLanzar = (inicio?: InicioLanzar) => { setInicioLanzar(inicio ?? null); setTab('crear') }
  useEffect(() => { if (tab !== 'crear') setInicioLanzar(null) }, [tab])

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPaleta((x) => !x); return }
      const el = e.target as HTMLElement
      if (paleta || e.metaKey || e.ctrlKey || e.altKey || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable) return
      const n = NAV.find((x) => x.k === e.key)
      if (n) setTab(n.id)
      if (e.key === 'n') setTab('crear')
      if (e.key === 'Escape' && tab === 'producto') setTab(desde.current)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  if (!cliente) return <EstadoVacio icono={Megaphone} acento="marketing" titulo="Ningún cliente con cuenta de anunciante" descripcion="Se conectan en Amazon API · Publicidad." />

  const titulo = tab === 'producto' ? (producto6(asin)?.nombre ?? 'Producto') : (NAV.find((x) => x.id === tab)?.n ?? OTRAS[tab] ?? '')
  const listo = datos.fase === 'listo'
  const necesitaDatos = CON_DATOS.has(tab)
  const pais = cuenta?.pais ?? ''
  const moneda = cuenta?.moneda ?? null
  const irA = (t: string) => setTab(valida(t) ? t : 'resumen')
  const real = (n: ReactNode) => <PanelReal>{n}</PanelReal>

  return (
    <MercadoDeImagenes.Provider value={mktDePais(pais)}>
      <div className="ppc-bento sin-transiciones relative isolate -m-4 flex min-h-[calc(100dvh-var(--cab-hueco,0px)-var(--barra-hueco,0px))] text-[var(--ls-t1)] sm:-m-6 lg:-m-8 lg:h-[100dvh] lg:min-h-[520px] lg:overflow-hidden">
        <Fondo />
        <Barra
          clientes={clientes} cliente={cliente} cuentaId={cuenta?.id ?? null} elegir={elegirCuenta} tab={tab} setTab={setTab} asin={asin} irProducto={irProducto}
          abrirPaleta={() => setPaleta(true)} listo={listo} version={datos.version} plegada={plegada} plegar={() => setPlegada(true)}
        />
        {/* En el escritorio el contenido tiene su propio scroll (la barra se queda quieta); en el móvil corre la página entera, como en el resto del ERP */}
        <div ref={scroller} className="sin-barra relative min-w-0 flex-1 overflow-x-hidden lg:overflow-y-auto">
          <Cabecera
            clientes={clientes} cliente={cliente} cuentaId={cuenta?.id ?? null} elegir={elegirCuenta} titulo={titulo} tab={tab} setTab={setTab}
            v={v} setV={setV} listo={listo} version={datos.version} actualizando={datos.actualizando} recargar={recargar} conDatos={necesitaDatos}
            plegada={plegada} desplegar={() => setPlegada(false)}
          />
          <main className="relative mx-auto max-w-[1480px] px-3 pb-10 pt-4 sm:px-6 sm:pt-5">
            {!cuenta ? (
              <div className={cx(T.tarjeta, 'p-6')}><EstadoVacio icono={Megaphone} acento="marketing" titulo="Este cliente no tiene ninguna cuenta de anunciante en uso" descripcion="Se encienden («Se usa») en Amazon API · Publicidad." /></div>
            ) : necesitaDatos && datos.fase === 'cargando' ? (
              <Cargando />
            ) : necesitaDatos && datos.fase === 'error' ? (
              <div className={cx(T.tarjeta, 'p-8 text-center')}>
                <div className="text-[15px] font-black">No se ha podido leer la cuenta</div>
                <div className="mt-1 text-[12.5px] text-[var(--ls-t3)]">{datos.error}</div>
                <button onClick={recargar} className={cx(T.boton, 'mt-4')}><RefreshCw size={14} className="mr-2" />Volver a intentarlo</button>
              </div>
            ) : (
              /* Sin esperas: la pantalla nueva entra a la vez que la vieja se va (popLayout) */
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div
                  key={`${cuenta.id}·${necesitaDatos ? datos.version : 0}·${tab === 'producto' ? `p-${asin}` : tab}`}
                  className="w-full" initial={{ opacity: 0, y: 12, scale: 0.995 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.14, ease: 'easeIn' } }} transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
                >
                  {tab === 'resumen' && <Inicio perfilId={cuenta.id} v={v} ir={setTab} irProducto={irProducto} abrirCampana={abrirCampana} />}
                  {tab === 'campanas' && <Campanas v={v} abierta={abierta} abrir={setAbierta} irProducto={irProducto} irCrear={irLanzar} irClasica={() => setTab('campanas-clasica')} />}
                  {tab === 'producto' && <PaginaProducto asin={asin} v={v} volver={() => setTab(desde.current)} irProducto={irProducto} irCrear={() => irLanzar({ asin })} irProductos={() => setTab('alta-productos')} />}
                  {tab === 'flujo' && <Flujo v={v} abrirCampana={abrirCampana} />}
                  {tab === 'productos' && <Productos v={v} irProducto={irProducto} irAlta={() => setTab('alta-productos')} />}
                  {tab === 'propuestas' && real(<PestanaPropuestas key={cuenta.id} perfilId={cuenta.id} amazonClientId={cliente.amazonClientId ?? null} moneda={moneda} irA={irA} />)}
                  {tab === 'agente' && real(<PestanaAgente key={cuenta.id} perfilId={cuenta.id} moneda={moneda} irA={irA} />)}
                  {tab === 'resultados' && real(<PestanaResultados key={cuenta.id} perfilId={cuenta.id} moneda={moneda} />)}
                  {tab === 'ficha' && real(<PestanaFicha key={cuenta.id} perfilId={cuenta.id} />)}
                  {tab === 'log' && real(<PestanaLog key={cuenta.id} perfilId={cuenta.id} irA={irA} />)}
                  {tab === 'crear' && <Lanzar key={`${cuenta.id}·${inicioLanzar?.asin ?? ''}·${inicioLanzar?.brands ? 'b' : ''}`} perfilId={cuenta.id} moneda={moneda} irA={irA} irAlta={() => setTab('alta-productos')} alCambiar={recargar} inicio={inicioLanzar} />}
                  {tab === 'alta-productos' && <AltaProductos key={cuenta.id} perfilId={cuenta.id} pais={pais} moneda={moneda} volver={() => setTab('productos')} alCambiar={recargar} />}
                  {tab === 'campanas-clasica' && real(<><Volver onClick={() => setTab('campanas')}>Campañas</Volver><PestanaCampanas key={cuenta.id} perfilId={cuenta.id} moneda={moneda} irA={irA} pais={pais} /></>)}
                </motion.div>
              </AnimatePresence>
            )}
          </main>
        </div>
        {cuenta && <PanelHelium perfilId={cuenta.id} moneda={moneda} alCambiar={recargar} />}
        {typeof document !== 'undefined' && createPortal(
          <div className="ppc-bento sin-transiciones"><AnimatePresence>{paleta && listo && <Paleta cerrar={() => setPaleta(false)} setTab={setTab} irProducto={irProducto} abrirCampana={abrirCampana} />}</AnimatePresence></div>,
          document.body,
        )}
      </div>
    </MercadoDeImagenes.Provider>
  )
}

/** Las pantallas de siempre, sobre un cristal para que se lean encima del fondo */
function PanelReal({ children }: { children: ReactNode }) {
  return <div className={cx(T.tarjeta, 'bento-real min-w-0 p-3 sm:p-5')}>{children}</div>
}
function Volver({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <button onClick={onClick} className={cx(T.botonSec, 'mb-4 gap-1.5')}><ArrowLeft size={14} />{children}</button>
}

function Cargando() {
  return (
    <div className="grid grid-cols-12 gap-4">
      {[5, 3, 4, 12, 3, 3, 3, 3].map((n, i) => (
        <div key={i} className={cx(T.tarjeta, 'h-[180px] animate-pulse', n === 12 ? 'col-span-12' : n === 5 ? 'col-span-12 xl:col-span-5' : n === 4 ? 'col-span-12 sm:col-span-6 xl:col-span-4' : 'col-span-6 xl:col-span-3')} style={{ animationDelay: `${i * 80}ms` }} />
      ))}
      <div className="col-span-12 flex items-center justify-center gap-2 text-[12.5px] text-[var(--ls-t4)]"><Loader2 size={14} className="animate-spin" />Leyendo la cuenta: campañas, productos, el agente y el log…</div>
    </div>
  )
}

/* ================================================================ BARRA DE LA IZQUIERDA */
function Barra({ clientes, cliente, cuentaId, elegir, tab, setTab, asin, irProducto, abrirPaleta, listo, version, plegada, plegar }: {
  clientes: ClienteDeBarra[]; cliente: ClienteDeBarra; cuentaId: string | null; elegir: (slug: string, id: string | null) => void; tab: string; setTab: (t: string) => void
  asin: string; irProducto: (a: string) => void; abrirPaleta: () => void; listo: boolean; version: number; plegada: boolean; plegar: () => void
}) {
  const [abiertos, setAbiertos] = useState<Set<string>>(() => new Set([cliente.slug]))
  const [filtro, setFiltro] = useState('')
  const met30 = useMemo(() => new Map(PRODUCTOS6.map((p) => [p.asin, derivadas(suma(serieDe(p.ids, 30))).acos])), [version]) // eslint-disable-line react-hooks/exhaustive-deps
  const lista = clientes.filter((c) => !filtro || c.nombre.toLowerCase().includes(filtro.toLowerCase()))
  const cuenta = cliente.cuentas.find((c) => c.id === cuentaId)
  const estado = String(AGENTE?.config?.estado ?? 'apagado')
  const parado = Boolean(AGENTE?.paradaGeneral?.parado)
  const mes = RITMO.mes
  const pMes = mes && mes.techo > 0 ? (mes.gastoMes / mes.techo) * 100 : null
  const textoEstado = parado ? 'Parada general' : estado === 'activo' ? 'Agente activo' : estado === 'ensayo' ? 'Agente en ensayo' : estado === 'frenado' ? 'Agente frenado' : 'Agente apagado'
  const colorEstado = parado || estado === 'frenado' ? 'var(--ls-e-rojo)' : estado === 'activo' ? 'var(--ls-e-verde)' : estado === 'ensayo' ? 'var(--ls-e-ambar)' : 'var(--ls-t4)'
  const productos = PRODUCTOS6.filter((p) => p.campanas6.length > 0)
  return (
    <aside className={cx('sin-barra relative z-10 hidden h-full w-[264px] shrink-0 flex-col overflow-y-auto border-r border-white/[0.06] bg-[rgba(16,18,21,.72)] backdrop-blur-xl', !plegada && 'lg:flex')}>
      <div className="flex items-center gap-2.5 px-4 pb-2 pt-4">
        <span className={cx('grid h-8 w-8 place-items-center rounded-xl text-[11px] font-black text-[#FFFFFF] shadow-[0_8px_24px_-8px_rgba(242,98,18,.8)]', DEGRADADO)}>PPC</span>
        <div className="min-w-0 leading-tight"><div className="truncate text-[14px] font-black">Marketing Test</div><div className="truncate text-[11px] text-[var(--ls-t4)]">Amazon Ads</div></div>
        <button onClick={abrirPaleta} className="ml-auto" title="Buscar en todo (⌘K)"><Kbd>⌘K</Kbd></button>
        <button onClick={plegar} title="Plegar la barra de cuentas" aria-label="Plegar la barra de cuentas" className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-[var(--ls-t4)] hover:bg-white/[0.06] hover:text-[var(--ls-t1)]"><PanelLeftClose size={15} /></button>
      </div>
      <div className="px-3">
        <Link href="/dashboard/marketing-test" className="mb-2 flex items-center gap-2 rounded-xl px-2 py-1.5 text-[12.5px] font-semibold text-[var(--ls-t3)] transition hover:bg-white/[0.04] hover:text-[var(--ls-t1)]"><Users size={14} />Todos los clientes</Link>
        <div className="relative"><Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ls-t4)]" /><input value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Filtrar clientes" className={cx(T.input, 'h-9 w-full rounded-xl pl-8 text-[12.5px]')} /></div>
      </div>
      <div className="mt-3 px-3">
        <div className="px-1.5 pb-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[var(--ls-t4)]">Cuentas</div>
        {lista.map((c) => {
          const activo = c.slug === cliente.slug
          const abierto = abiertos.has(c.slug) || (Boolean(filtro) && lista.length <= 3)
          return (
            <div key={c.slug}>
              <button onClick={() => { if (c.cuentas.length <= 1 && !activo) { elegir(c.slug, c.cuentas[0]?.id ?? null); return } setAbiertos((s) => { const n = new Set(s); if (n.has(c.slug)) n.delete(c.slug); else n.add(c.slug); return n }) }} className="flex w-full items-center gap-2 rounded-xl px-1.5 py-1.5 text-left text-[13px] text-[var(--ls-t2)] transition hover:bg-white/[0.04]">
                <ChevronRight size={13} className={cx('shrink-0 text-[var(--ls-t4)] transition', abierto && 'rotate-90', c.cuentas.length <= 1 && 'opacity-0')} />
                {c.emoji ? <span className="grid h-5 w-5 shrink-0 place-items-center text-[14px] leading-none" aria-hidden>{c.emoji}</span> : <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-white/[0.08] text-[9px] font-black text-[var(--ls-t2)]">{iniciales(c.nombre)}</span>}
                <span className={cx('flex-1 truncate', activo && 'font-semibold text-[var(--ls-t1)]')}>{c.nombre}</span>
                <span className="text-[10.5px] tabular-nums text-[var(--ls-t4)]">{c.cuentas.length > 1 ? c.cuentas.length : c.cuentas[0] ? bandera(c.cuentas[0].pais) : ''}</span>
              </button>
              <AnimatePresence initial={false}>
                {abierto && c.cuentas.length > 1 && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    {c.cuentas.map((x) => {
                      const sel = activo && x.id === cuentaId
                      return (
                        <button key={x.id} onClick={() => !sel && elegir(c.slug, x.id)} className={cx('relative ml-6 flex w-[calc(100%-24px)] items-center gap-2 rounded-xl px-2.5 py-1.5 text-[12.5px] transition', sel ? 'bg-gradient-to-r from-[#FF7A1A]/[0.18] to-transparent font-semibold text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:bg-white/[0.04]')}>
                          {sel && <span className={cx('absolute bottom-1.5 left-0 top-1.5 w-[3px] rounded-full', DEGRADADO)} />}
                          <span>{bandera(x.pais)}</span><span className="truncate">{x.pais === '*' ? 'Todos los países' : nombreDePais(x.pais)}</span>{sel && <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ls-e-verde)] shadow-[0_0_8px_var(--ls-e-verde)]" />}
                        </button>
                      )
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
        {lista.length === 0 && <div className="px-2 py-2 text-[12px] text-[var(--ls-t4)]">Ningún cliente con «{filtro}»</div>}
      </div>

      <div className="mx-4 my-2.5 h-px bg-white/[0.06]" />
      <div className="px-3">
        <div className="truncate px-1.5 pb-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[var(--ls-t4)]">{cliente.nombre}{cuenta ? ` · ${cuenta.pais}` : ''}</div>
        {NAV.map((x) => {
          const sel = tab === x.id || (x.id === 'campanas' && tab === 'campanas-clasica') || (x.id === 'productos' && tab === 'alta-productos')
          return (
            <button key={x.id} onClick={() => setTab(x.id)} className={cx('relative flex w-full items-center gap-2.5 rounded-xl px-2.5 py-[6px] text-left text-[13px] font-medium transition', sel ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:bg-white/[0.04] hover:text-[var(--ls-t1)]')}>
              {sel && <motion.span layoutId="bento-nav" className="absolute inset-0 rounded-xl bg-white/[0.08] ring-1 ring-white/[0.08]" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
              <span className={cx('relative', sel && 'text-[#FF8A3D]')}>{x.i}</span>
              <span className="relative flex-1">{x.n}</span>
              {x.id === 'propuestas' && listo && PENDIENTES.length > 0 && <span className={cx('relative rounded-full px-1.5 text-[10.5px] font-bold text-[#FFFFFF]', DEGRADADO)}>{PENDIENTES.length}</span>}
              <span className="relative"><Kbd>{x.k}</Kbd></span>
            </button>
          )
        })}
      </div>

      {listo && productos.length > 0 && (
        <>
          <div className="mx-4 my-2.5 h-px bg-white/[0.06]" />
          <div className="px-3">
            <div className="flex items-center justify-between px-1.5 pb-1"><span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-[var(--ls-t4)]">Productos</span><span className="text-[10.5px] text-[var(--ls-t4)]">ACoS 30 d</span></div>
            {productos.map((p) => {
              const sel = tab === 'producto' && asin === p.asin
              const a = met30.get(p.asin) ?? null
              return (
                <button key={p.asin} onClick={() => irProducto(p.asin)} className={cx('relative flex w-full items-center gap-2.5 rounded-xl px-2 py-1 text-left text-[12.5px] transition', sel ? 'bg-white/[0.08] text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:bg-white/[0.04] hover:text-[var(--ls-t1)]')}>
                  <Foto asin={p.asin} lado={24} redondo={7} />
                  <span className="flex-1 truncate font-medium">{p.nombre}</span>
                  {p.stock === 0 ? <Estado tono="rojo" className="text-[10.5px]">agotado</Estado> : <span className="text-[11px] font-bold tabular-nums" style={{ color: colorAcos(a, p.acosObjetivo) }}>{a == null ? '—' : `${Math.round(a)} %`}</span>}
                </button>
              )
            })}
          </div>
        </>
      )}

      <div className="mt-auto space-y-3 p-3 pt-4">
        <ElegirFondo />
        <button onClick={() => setTab('crear')} className={cx(T.boton, 'w-full justify-center py-2.5')}><Rocket size={15} className="mr-2" />Lanzar un producto<span className="ml-auto rounded-md bg-[rgba(255,255,255,.2)] px-1.5 font-mono text-[10.5px]">N</span></button>
        {listo && (
          <button onClick={() => setTab('agente')} className="w-full rounded-2xl border border-white/[0.07] bg-white/[0.03] p-3 text-left transition hover:bg-white/[0.05]">
            <div className="flex items-center gap-2 text-[12px] font-bold">
              <span className="relative flex h-2 w-2">{estado === 'activo' && !parado && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60" style={{ background: colorEstado }} />}<span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: colorEstado }} /></span>
              {textoEstado}
              {AGENTE?.evento?.nombre && <span className="ml-auto truncate rounded-full bg-white/[0.06] px-2 py-px text-[10.5px] font-semibold text-[var(--ls-t3)]">{AGENTE.evento.nombre}</span>}
            </div>
            {mes && pMes != null ? (
              <>
                <div className="mt-2 flex justify-between text-[11.5px] text-[var(--ls-t3)]"><span>Gasto del mes</span><span className="tabular-nums"><b className="text-[var(--ls-t1)]">{eur(mes.gastoMes)}</b> / {eur(mes.techo)}</span></div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.07]"><motion.div className={cx('h-full rounded-full', DEGRADADO)} initial={{ width: 0 }} animate={{ width: `${Math.min(100, pMes)}%` }} transition={{ duration: 1 }} /></div>
                <div className="mt-1 text-[10.5px] text-[var(--ls-t4)]">acabará el mes en ~{eur(mes.proyeccion)}</div>
              </>
            ) : <div className="mt-1.5 text-[11px] text-[var(--ls-t4)]">{AGENTE?.estadoTexto ?? 'Sin techo de gasto del mes'}</div>}
          </button>
        )}
      </div>
    </aside>
  )
}
const iniciales = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]?.toUpperCase()).join('')

/* ================================================================ CABECERA: dónde estás, el periodo y las cifras del periodo (en el móvil, también cliente, país y apartado) */
function Cabecera({ clientes, cliente, cuentaId, elegir, titulo, tab, setTab, v, setV, listo, version, actualizando, recargar, conDatos, plegada, desplegar }: {
  clientes: ClienteDeBarra[]; cliente: ClienteDeBarra; cuentaId: string | null; elegir: (slug: string, id: string | null) => void; titulo: string; tab: string; setTab: (t: string) => void
  v: Ventana; setV: (v: Ventana) => void; listo: boolean; version: number; actualizando: boolean; recargar: () => void; conDatos: boolean
  plegada: boolean; desplegar: () => void
}) {
  const m = useMemo(() => suma(serieDe(CAMPANAS6.map((c) => c.campaignId), v)), [v, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const d = derivadas(m)
  const cuenta = cliente.cuentas.find((c) => c.id === cuentaId)
  const sel = 'h-9 rounded-full border border-white/10 bg-[rgba(16,18,21,.8)] px-3 text-[12.5px] font-semibold text-[var(--ls-t1)] outline-none'
  return (
    <header className="relative z-30 px-3 pt-3 sm:px-6 sm:pt-4 lg:sticky lg:top-0">
      {/* En el móvil la barra de la izquierda no cabe: cliente, país y apartado se eligen aquí */}
      <div className={cx('mb-2 flex gap-2 overflow-x-auto sin-barra', !plegada && 'lg:hidden')}>
        {plegada && <button onClick={desplegar} title="Abrir la barra de cuentas" aria-label="Abrir la barra de cuentas" className="hidden h-9 w-9 shrink-0 place-items-center rounded-full border border-white/10 bg-[rgba(16,18,21,.8)] text-[var(--ls-t3)] hover:text-[var(--ls-t1)] lg:grid"><PanelLeftOpen size={15} /></button>}
        <select aria-label="Cliente" value={cliente.slug} onChange={(e) => { const c = clientes.find((x) => x.slug === e.target.value); if (c) elegir(c.slug, c.cuentas[0]?.id ?? null) }} className={cx(sel, 'max-w-[46vw]')}>
          {clientes.map((c) => <option key={c.slug} value={c.slug}>{c.emoji ? `${c.emoji} ` : ''}{c.nombre}</option>)}
        </select>
        {cliente.cuentas.length > 1 && (
          <select aria-label="País" value={cuentaId ?? ''} onChange={(e) => elegir(cliente.slug, e.target.value)} className={sel}>
            {cliente.cuentas.map((c) => <option key={c.id} value={c.id}>{c.pais === '*' ? 'Todos' : c.pais}</option>)}
          </select>
        )}
        <select aria-label="Apartado" value={NAV.some((x) => x.id === tab) ? tab : ''} onChange={(e) => e.target.value && setTab(e.target.value)} className={sel}>
          {!NAV.some((x) => x.id === tab) && <option value="">{titulo}</option>}
          {NAV.map((x) => <option key={x.id} value={x.id}>{x.n}</option>)}
          <option value="crear">Lanzar un producto</option>
        </select>
      </div>
      <div className="cristal-fuerte flex items-center gap-2 rounded-full border border-white/[0.08] py-1.5 pl-4 pr-1.5 sm:gap-3 sm:pl-5">
        <span className="hidden truncate text-[13px] text-[var(--ls-t4)] md:inline">{cliente.emoji ? <span className="mr-1.5" aria-hidden>{cliente.emoji}</span> : null}{cliente.nombre}</span>
        {cuenta && <><ChevronRight size={13} className="hidden shrink-0 text-[var(--ls-t4)] md:block" /><span className="hidden whitespace-nowrap text-[13px] text-[var(--ls-t4)] md:inline">{bandera(cuenta.pais)} {cuenta.pais === '*' ? 'Todos' : nombreDePais(cuenta.pais)}</span><ChevronRight size={13} className="hidden shrink-0 text-[var(--ls-t4)] md:block" /></>}
        <span className="min-w-0 truncate text-[13.5px] font-bold">{titulo}</span>
        {conDatos && listo && (
          <div className="ml-auto hidden items-center gap-4 pr-2 text-[12px] xl:flex">
            <span className="whitespace-nowrap text-[var(--ls-t4)]">Ventas <b className="tabular-nums text-[var(--ls-t1)]">{eur(m.ventas)}</b></span>
            <span className="whitespace-nowrap text-[var(--ls-t4)]">Gasto <b className="tabular-nums text-[var(--ls-t1)]">{eur(m.gasto)}</b></span>
            <span className="whitespace-nowrap text-[var(--ls-t4)]">ACoS <b className="tabular-nums" style={{ color: colorAcos(d.acos, OBJETIVO) }}>{pct(d.acos)}</b></span>
          </div>
        )}
        <button onClick={recargar} title="Volver a leer la cuenta" className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--ls-t3)] hover:bg-white/[0.08] hover:text-[var(--ls-t1)]', !(conDatos && listo) && 'ml-auto')}>
          <RefreshCw size={14} className={cx(actualizando && 'animate-spin')} />
        </button>
        {conDatos && (
          <div className="flex shrink-0 items-center gap-0.5 rounded-full bg-white/[0.05] p-1">
            {VENTANAS.map((x) => (
              <button key={x} onClick={() => setV(x)} className={cx('relative rounded-full px-2 py-1.5 text-[12px] font-bold transition sm:px-3', v === x ? 'text-[#FFFFFF]' : 'text-[var(--ls-t3)] hover:text-[var(--ls-t1)]')}>
                {v === x && <motion.span layoutId="bento-ventana" className={cx('absolute inset-0 rounded-full', DEGRADADO)} transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
                <span className="relative">{x}<span className="hidden sm:inline"> días</span></span>
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  )
}

/* ================================================================ INICIO */
function Inicio({ perfilId, v, ir, irProducto, abrirCampana }: { perfilId: string; v: Ventana; ir: (t: string) => void; irProducto: (a: string) => void; abrirCampana: (id: string) => void }) {
  const todas = useMemo(() => CAMPANAS6.map((c) => c.campaignId), [])
  const serie = useMemo(() => serieDe(todas, v), [todas, v])
  const m = suma(serie)
  const ant = anteriorDe(todas, v)
  const d = derivadas(m)
  // Días seguidos (hasta ayer) con el ACoS de la cuenta en su objetivo; los días sin gasto no rompen la racha
  const racha = useMemo(() => { const s = serieDe(todas, 90); let n = 0; for (let i = s.length - 1; i >= 0; i--) { const a = s[i].acos; if (a != null && a <= OBJETIVO) n++; else if (s[i].gasto > 0) break } return n }, [todas])
  const mes = RITMO.mes
  const pMes = mes && mes.techo > 0 ? (mes.gastoMes / mes.techo) * 100 : null
  const alertas = PRODUCTOS6.filter((p) => p.campanas6.length > 0 && (p.stock === 0 || (p.cobertura != null && p.cobertura < 7)))
  const hechos = Object.values(HECHOS_HOY).reduce((s, n) => s + n, 0)
  const topes = Object.values(TOPES).reduce((s, n) => s + n, 0)
  const cortas = CAMPANAS6.filter((c) => !c.archivada && (c.usoPct ?? 0) >= 95).sort((a, b) => (b.usoPct ?? 0) - (a.usoPct ?? 0))
  const porProducto = useMemo(() => PRODUCTOS6.filter((p) => p.campanas6.length > 0).map((p) => { const s = serieDe(p.ids, v); return { p, s, m: suma(s) } }).sort((a, b) => b.m.ventas - a.m.ventas), [v])
  const variacion = ant && ant.ventas > 0 ? ((m.ventas - ant.ventas) / ant.ventas) * 100 : null
  const estado = String(AGENTE?.config?.estado ?? 'apagado')
  const masVende = TERMINOS_QUE_VENDEN[0]?.ventas || 1
  return (
    <div className="space-y-4">
      <AvisosDeCuenta perfilId={perfilId} verCampana={(id) => abrirCampana(id)} />
      <div className="grid auto-rows-[minmax(110px,auto)] grid-cols-12 gap-4">
        <Tile className="col-span-12 row-span-2 xl:col-span-5">
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(255,122,26,.35),transparent_70%)] blur-xl" />
          <div className={T.rotulo}>Vendido con anuncios · {v} días</div>
          <Cifra valor={m.ventas} formato={(n) => eur(n)} className="mt-2 block text-[44px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--ls-t1)] sm:text-[60px]" />
          <div className="mt-2 flex items-center gap-3 text-[13px]">
            {variacion != null ? <span className={cx('flex items-center gap-1 whitespace-nowrap font-semibold tabular-nums', variacion >= 0 ? 'text-[#34D399]' : 'text-[#F87171]')}>{variacion >= 0 ? <TrendingUp size={14} strokeWidth={2.4} /> : <TrendingDown size={14} strokeWidth={2.4} />}{num(Math.abs(variacion), 0)} %</span> : null}
            <span className="text-[var(--ls-t3)]">{variacion != null ? `frente a los ${v} días anteriores` : `los últimos ${v} días`}</span>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {[['Gasto', eur(m.gasto)], ['ACoS', pct(d.acos)], ['Pedidos', num(m.pedidos)]].map(([k, x]) => <div key={k} className="rounded-2xl bg-white/[0.04] px-3 py-2"><div className="text-[11px] text-[var(--ls-t4)]">{k}</div><div className="whitespace-nowrap text-[18px] font-bold tabular-nums">{x}</div></div>)}
          </div>
          <div className="-mx-5 -mb-5 mt-4 h-[118px]">
            <ResponsiveContainer>
              <AreaChart data={serie} margin={{ left: 0, right: 0, top: 6, bottom: 0 }}>
                <defs><linearGradient id="bento-a" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#FF7A1A" stopOpacity={0.55} /><stop offset="100%" stopColor="#FF8A3D" stopOpacity={0} /></linearGradient></defs>
                <Tooltip contentStyle={TOOLTIP} formatter={(x: number, n) => [eur2(x), n]} labelFormatter={(_, p) => p?.[0]?.payload?.dia} />
                <XAxis dataKey="dia" hide />
                <Area animationDuration={600} animationEasing="ease-out" dataKey="ventas" name="Ventas" stroke="#FF8A3D" strokeWidth={2.5} fill="url(#bento-a)" />
                <Area animationDuration={600} animationEasing="ease-out" dataKey="gasto" name="Gasto" stroke={C_GASTO} strokeWidth={1.6} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Tile>

        <Tile className="col-span-12 row-span-2 sm:col-span-6 xl:col-span-3" delay={0.05}>
          <div className={T.rotulo}>Salud de la cuenta</div>
          <div className="mt-4 flex justify-center">
            <Anillo valor={SALUD.total} lado={146} grosor={14} color="#34D399"><div className="text-center"><Cifra valor={SALUD.total} formato={(n) => String(Math.round(n))} className="text-[44px] font-black leading-none" /><div className="text-[11px] text-[var(--ls-t4)]">de 100</div></div></Anillo>
          </div>
          <div className="mt-5 space-y-2.5">
            {SALUD.partes.map((p) => (
              <div key={p.nombre}>
                <div className="flex justify-between text-[11.5px]"><span className="text-[var(--ls-t3)]">{p.nombre}</span><span className="tabular-nums text-[var(--ls-t2)]">{p.puntos}/{p.max}</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-white/[0.06]"><motion.div className="h-full rounded-full bg-[#34D399]" initial={{ width: 0 }} animate={{ width: `${(p.puntos / p.max) * 100}%` }} transition={{ duration: 0.8, delay: 0.1 }} /></div>
              </div>
            ))}
          </div>
        </Tile>

        <Tile className="col-span-12 row-span-2 sm:col-span-6 xl:col-span-4" delay={0.1} onClick={() => ir('agente')}>
          <div className="flex items-center gap-3">
            <div className="relative grid h-14 w-14 place-items-center rounded-2xl bg-[#F26212]/15 ring-1 ring-[#F26212]/35"><Bot size={28} className="text-[#FF8A3D]" /><span className="absolute -right-1 -top-1 h-3.5 w-3.5 rounded-full border-2 border-[#15171B]" style={{ background: estado === 'activo' ? 'var(--ls-e-verde)' : estado === 'ensayo' ? 'var(--ls-e-ambar)' : 'var(--ls-t4)' }} /></div>
            <div className="min-w-0"><div className="text-[16px] font-black">Tu agente PPC</div><div className="truncate text-[12px] text-[var(--ls-t3)]">{AGENTE?.estadoTexto ?? 'Sin configurar'}</div></div>
          </div>
          <div className="mt-4 flex items-end gap-2"><span className="text-[40px] font-black leading-none">{hechos}</span><span className="pb-1 text-[13px] text-[var(--ls-t3)]">{topes > 0 ? `cambios hoy de ${topes} que tiene permitidos` : 'cambios hoy'}</span></div>
          {topes > 0 && <div className="mt-2 h-2 rounded-full bg-white/[0.06]"><motion.div className="h-full rounded-full bg-[#FF8A3D]" initial={{ width: 0 }} animate={{ width: `${Math.min(100, (hechos / topes) * 100)}%` }} /></div>}
          <div className="mt-4 space-y-2">
            {LINEA.slice(0, 4).map((l, i) => {
              const k: ClaseCambio = l.clase?.startsWith('negat') ? 'negativa' : l.clase?.startsWith('presupuesto') ? 'presupuesto' : l.clase?.startsWith('puja') ? 'puja' : 'cosecha'
              return (
                <motion.div key={l.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.04 }} className="flex items-start gap-2.5 rounded-2xl bg-white/[0.04] px-3 py-2">
                  <span className="mt-[1px] grid h-6 w-6 shrink-0 place-items-center rounded-[7px] border border-white/[0.08] bg-white/[0.04]"><IconoCambio clase={k} color={CLASE_CAMBIO[k].color} size={12} /></span>
                  <div className="min-w-0 flex-1"><div className="truncate text-[12.5px] font-semibold">{l.titulo.replace(/ en [A-Z0-9]{10} \|.*$/, '').replace(/ de [A-Z0-9]{10} \|[^:]*:/, ':')}</div><div className="text-[11px] text-[var(--ls-t4)]">{haceCuanto(l.at)}</div></div>
                </motion.div>
              )
            })}
            {LINEA.length === 0 && <div className="rounded-2xl bg-white/[0.03] px-3 py-3 text-[12px] text-[var(--ls-t4)]">Todavía no ha hecho nada hoy.</div>}
          </div>
        </Tile>

        {porProducto.length > 0 && (
          <Tile className="col-span-12 !p-4" delay={0.15}>
            <div className="mb-3 flex items-center justify-between px-1"><div className="flex items-center gap-2"><Star size={14} className="text-[#FFD43B]" fill="#FFD43B" /><span className={T.rotulo}>Tus productos · ordenados por lo que venden en {v} días</span></div><button onClick={() => ir('productos')} className="text-[12px] font-semibold text-[#FF8A3D]">Ver todos →</button></div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-3">
              {porProducto.slice(0, 18).map(({ p, s, m: pm }, i) => {
                const a = derivadas(pm).acos
                return (
                  <motion.button key={p.asin} onClick={() => irProducto(p.asin)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(0.4, 0.05 + i * 0.025) }} whileHover={{ y: -4 }} className="group rounded-[20px] bg-white/[0.03] p-2.5 text-left ring-1 ring-white/[0.05] transition hover:bg-white/[0.06]">
                    <div className="relative grid aspect-[4/3] place-items-center rounded-2xl bg-white">
                      <Foto asin={p.asin} lado={92} redondo={0} />
                      {i === 0 && pm.ventas > 0 && <span className="absolute left-2 top-2 rounded-full bg-[#FFD43B] px-1.5 text-[10px] font-black text-[#14161A]">№ 1</span>}
                      {p.stock === 0 && <span className="absolute bottom-2 left-2 rounded-full bg-[#F87171] px-1.5 text-[10px] font-black text-[#FFFFFF]">agotado</span>}
                    </div>
                    <div className="mt-2 truncate px-0.5 text-[13px] font-black">{p.nombre}</div>
                    <div className="flex items-baseline justify-between px-0.5"><span className="text-[13px] font-bold tabular-nums">{eur(pm.ventas)}</span><span className="text-[12px] font-black tabular-nums" style={{ color: colorAcos(a, p.acosObjetivo) }}>{a == null ? '—' : pct(a, 0)}</span></div>
                    <div className="mt-1"><DosLineas gasto={s.map((x) => x.gasto)} ventas={s.map((x) => x.ventas)} ancho={150} alto={26} fluido /></div>
                  </motion.button>
                )
              })}
            </div>
          </Tile>
        )}

        <Tile className="col-span-12 sm:col-span-6 xl:col-span-3" delay={0.2}>
          <div className={T.rotulo}>Presupuesto del mes</div>
          {mes && pMes != null ? (
            <div className="mt-2 flex items-center gap-4">
              <Anillo valor={pMes} lado={74} grosor={9} color="#FF7A1A" fondo="rgba(255,255,255,.06)"><span className="text-[15px] font-black">{num(pMes, 0)} %</span></Anillo>
              <div><div className="text-[22px] font-black tabular-nums">{eur(mes.gastoMes)}</div><div className="text-[12px] text-[var(--ls-t3)]">de {eur(mes.techo)} · acabará en ~{eur(mes.proyeccion)}</div></div>
            </div>
          ) : <div className="mt-3 text-[12.5px] text-[var(--ls-t4)]">Esta cuenta no tiene techo de gasto del mes en el agente.</div>}
        </Tile>
        <Tile className="col-span-12 sm:col-span-6 xl:col-span-3" delay={0.25}>
          <div className="flex items-center gap-3">
            <div className={cx('grid h-14 w-14 shrink-0 place-items-center rounded-2xl', DEGRADADO)}><Flame size={28} className="text-[#FFFFFF]" /></div>
            <div><div className="text-[30px] font-black leading-none">{racha} {racha === 1 ? 'día' : 'días'}</div><div className="mt-1 text-[12px] text-[var(--ls-t3)]">seguidos con el ACoS en su objetivo ({OBJETIVO} %)</div></div>
          </div>
        </Tile>
        <Tile className="col-span-12 sm:col-span-6 xl:col-span-3" delay={0.3} onClick={() => ir('propuestas')}>
          <div className="flex items-center justify-between"><div className={T.rotulo}>Esperan tu decisión</div><ArrowRight size={16} className="text-[var(--ls-t4)]" /></div>
          <div className="mt-2 flex items-end gap-2"><span className="text-[40px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#FF8A3D]">{PENDIENTES.length}</span><span className="pb-1 text-[12.5px] text-[var(--ls-t3)]">cambios propuestos</span></div>
          <div className="mt-2 flex -space-x-2">{[...new Set(PENDIENTES.map((p) => p.asin).filter(Boolean))].slice(0, 8).map((a) => <Foto key={a} asin={a} lado={30} redondo={15} className="border-2 border-[#1A1D22]" />)}</div>
        </Tile>
        <Tile className="col-span-12 sm:col-span-6 xl:col-span-3" delay={0.35}>
          <div className="flex items-center justify-between"><div className={T.rotulo}>Sin presupuesto hoy</div><span className="text-[22px] font-black text-[#E0B341]">{cortas.length}</span></div>
          <div className="mt-2 space-y-1">
            {cortas.slice(0, 3).map((c) => (
              <button key={c.campaignId} onClick={() => abrirCampana(c.campaignId)} className="flex w-full items-center gap-2 rounded-xl px-1.5 py-1 text-left text-[12px] hover:bg-white/[0.05]">
                <Foto asin={c.asin} lado={22} redondo={6} /><span className="min-w-0 flex-1 truncate"><b>{PRODUCTOS6.find((p) => p.asin === c.asin)?.nombre ?? c.resumen}</b> <span style={{ color: c.rol ? ROL_COLOR[c.rol] : undefined }}>{c.rol ? ROL_CORTO[c.rol] : ''}</span></span><span className="text-[11px] tabular-nums text-[#E0B341]">{c.agotadaA ?? `${num(c.usoPct, 0)} %`}</span>
              </button>
            ))}
            {cortas.length === 0 && <div className="text-[12px] text-[var(--ls-t4)]">Todas las campañas tienen presupuesto.</div>}
          </div>
        </Tile>

        <Tile className="col-span-12 lg:col-span-4" delay={0.4}>
          <div className="flex items-center gap-2"><TrendingUp size={15} className="text-[var(--ls-e-verde)]" /><span className={T.rotulo}>Las búsquedas que más venden</span></div>
          <div className="mt-3 space-y-2">
            {TERMINOS_QUE_VENDEN.slice(0, 5).map((t, i) => (
              <div key={t.termino + t.asin} className="flex items-center gap-2.5">
                <span className="w-4 text-[12px] font-black text-[var(--ls-t4)]">{i + 1}</span>
                <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-semibold">{t.termino}</div><div className="mt-1 h-1.5 rounded-full bg-white/[0.06]"><motion.div className="h-full rounded-full bg-[#34D399]" initial={{ width: 0 }} animate={{ width: `${(t.ventas / masVende) * 100}%` }} transition={{ delay: 0.1 + i * 0.04 }} /></div></div>
                <span className="text-[12.5px] font-bold tabular-nums">{eur(t.ventas)}</span>
              </div>
            ))}
            {TERMINOS_QUE_VENDEN.length === 0 && <div className="text-[12px] text-[var(--ls-t4)]">Sin búsquedas con ventas todavía.</div>}
          </div>
        </Tile>
        <Tile className="col-span-12 lg:col-span-4" delay={0.45}>
          <div className="flex items-center gap-2"><TrendingDown size={15} className="text-[var(--ls-e-rojo)]" /><span className={T.rotulo}>Gasto sin venta que el agente ha cortado</span></div>
          <div className="mt-2"><span className="whitespace-nowrap text-[34px] font-black leading-none">{eur2(AHORRO_NEGATIVAS)}</span><div className="mt-1 text-[12px] text-[var(--ls-t3)]">en {num(TERMINOS_SIN_VENTA.length)} búsquedas excluidas</div></div>
          <div className="mt-3 flex flex-wrap gap-1.5">{TERMINOS_SIN_VENTA.slice(0, 8).map((t) => <Termino key={t.termino + t.asin} signo="−" texto={t.termino} dato={t.gasto > 0 ? eur2(t.gasto) : undefined} />)}</div>
        </Tile>
        <Tile className="col-span-12 lg:col-span-4" delay={0.5}>
          <div className={T.rotulo}>Ojo con el stock</div>
          <div className="mt-3 space-y-2">
            {alertas.slice(0, 4).map((p) => (
              <button key={p.asin} onClick={() => irProducto(p.asin)} className="flex w-full items-center gap-3 rounded-xl px-1 py-0.5 text-left hover:bg-white/[0.04]">
                <Foto asin={p.asin} lado={34} redondo={10} />
                <div className="min-w-0 flex-1"><div className="truncate text-[13px] font-semibold">{p.nombre}</div><div className="text-[11.5px] text-[var(--ls-t4)]">{p.stock === 0 ? `${num(p.enCamino ?? 0)} uds de camino` : `${num(p.stock)} uds`}</div></div>
                <Estado tono={p.stock === 0 ? 'rojo' : 'ambar'} className="text-[11.5px]">{p.stock === 0 ? 'agotado' : `${num(p.cobertura, 0)} días`}</Estado>
              </button>
            ))}
            {alertas.length === 0 && <div className="text-[12px] text-[var(--ls-t4)]">Ningún producto con campañas se queda sin stock esta semana.</div>}
          </div>
        </Tile>

        {/* Los 5 tipos de campaña: baldosas como las del tablero de Contabilidad Amazon (cifra, comparación, curva de cada día y tres datos) */}
        <div className="col-span-12 mt-2">
          <div className="mb-3 flex items-center justify-between px-1">
            <div className={T.rotulo}>Los 5 tipos de campaña · {v} días</div>
            <button onClick={() => ir('campanas')} className="text-[12px] font-semibold text-[#FF8A3D]">Ver campañas →</button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {ROLES.map((rol, i) => {
              const ids = CAMPANAS6.filter((c) => c.rol === rol).map((c) => c.campaignId)
              const s = serieDe(ids, v)
              const rm = suma(s)
              const ra = derivadas(rm).acos
              const an = anteriorDe(ids, v)
              return (
                <BaldosaSB
                  key={rol} id={`rol-${i}`} i={i} acento={ACENTO_ROL[rol]} titulo={ROL_CORTO[rol]} etiqueta={`${ids.length} ${ids.length === 1 ? 'campaña' : 'campañas'}`}
                  rotulo="Ventas" valor={rm.ventas} formato={(n) => eur(n)} actual={rm.ventas} anterior={an?.ventas} vs={an ? `vs ${eur(an.ventas)}` : undefined}
                  serie={s.map((x) => x.ventas)}
                  datos={[
                    { texto: 'Gasto', valor: eur(rm.gasto), delta: an ? <ChipDelta actual={rm.gasto} anterior={an.gasto} inverso /> : null },
                    { texto: 'ACoS', valor: pct(ra, 0), color: colorAcos(ra, OBJETIVO) },
                    { texto: 'Pedidos', valor: num(rm.pedidos), delta: an ? <ChipDelta actual={rm.pedidos} anterior={an.pedidos} /> : null },
                  ]}
                  pie="Ver sus campañas" onClick={() => ir('campanas')}
                />
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ================================================================ PRODUCTOS (cada uno lleva a su página; el alta y los costes, en la pantalla de siempre) */
function Productos({ v, irProducto, irAlta }: { v: Ventana; irProducto: (a: string) => void; irAlta: () => void }) {
  const filas = useMemo(() => PRODUCTOS6.map((p) => { const s = serieDe(p.ids, v); return { p, s, m: suma(s) } }).sort((a, b) => b.m.ventas - a.m.ventas || b.p.campanas6.length - a.p.campanas6.length), [v])
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className={T.titulo}>Productos</h2><p className="mt-1 text-[13px] text-[var(--ls-t3)]">Pulsa uno para ver su página: sus campañas, su trayectoria y todo lo que ha hecho el agente.</p></div>
        <button onClick={irAlta} className={T.boton}>Costes y alta de productos</button>
      </div>
      {filas.length === 0 && <div className={cx(T.tarjeta, 'p-10 text-center text-[13px] text-[var(--ls-t4)]')}>Esta cuenta todavía no tiene productos dados de alta. Se añaden en «Costes y alta de productos».</div>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {filas.map(({ p, s, m }, i) => {
          const a = derivadas(m).acos
          return (
            <motion.button key={p.asin} onClick={() => irProducto(p.asin)} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(0.4, i * 0.04) }} whileHover={{ y: -4 }} className={cx(T.tarjeta, 'relative overflow-hidden p-4 text-left')}>
              <div className="flex gap-4">
                <div className="grid h-[104px] w-[104px] shrink-0 place-items-center rounded-2xl bg-white"><Foto asin={p.asin} lado={96} redondo={0} /></div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[17px] font-black">{p.nombre}</div>
                  <div className="truncate text-[11.5px] text-[var(--ls-t4)]">{p.asin} · {p.sku} · {eur2(p.precio)}</div>
                  <div className="mt-2 flex gap-1">{ROLES.map((r) => { const t = p.campanas6.some((c) => c.rol === r); return <span key={r} title={ROL_CORTO[r]} className="h-2 w-6 rounded-full" style={t ? { background: ROL_COLOR[r] } : { border: `1.5px dashed ${ROL_COLOR[r]}`, opacity: 0.6 }} /> })}</div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {p.stock === 0 ? <Estado tono="rojo" className="text-[11px]">agotado · {num(p.enCamino ?? 0)} de camino</Estado> : p.stock != null && <span className={T.chip}>{num(p.stock)} uds{p.cobertura != null ? ` · ${num(p.cobertura, 0)} días` : ''}</span>}
                    <span className={T.chip}>{p.equilibrio == null ? (p.coste == null ? 'falta el coste' : 'pierde desde —') : `pierde desde ${pct(p.equilibrio, 0)}`}</span>
                  </div>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-4 gap-2 text-center">
                {[['Ventas', eur(m.ventas)], ['Gasto', eur(m.gasto)], ['Pedidos', num(m.pedidos)]].map(([k, x]) => <div key={k} className="rounded-xl bg-white/[0.04] py-1.5"><div className="text-[14px] font-bold tabular-nums">{x}</div><div className="text-[10.5px] text-[var(--ls-t4)]">{k}</div></div>)}
                <div className="rounded-xl bg-white/[0.04] py-1.5"><div className="text-[14px] font-black tabular-nums" style={{ color: colorAcos(a, p.acosObjetivo) }}>{a == null ? '—' : pct(a, 0)}</div><div className="text-[10.5px] text-[var(--ls-t4)]" title={`Objetivo ${p.acosObjetivo} %`}>ACoS</div></div>
              </div>
              <div className="mt-3"><DosLineas gasto={s.map((x) => x.gasto)} ventas={s.map((x) => x.ventas)} ancho={390} alto={44} fluido /></div>
              <div className="mt-2 flex items-center justify-between text-[12px]"><span className="flex items-center gap-1 text-[var(--ls-t4)]"><Bot size={12} />{p.postura ? `modo «${p.postura}»` : p.campanas6.length ? `${p.campanas6.length} campañas` : 'sin campañas'}</span><span className="font-bold text-[#FF8A3D]">Abrir producto →</span></div>
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}

/* ================================================================ ⌘K: ir a cualquier sitio */
function Paleta({ cerrar, setTab, irProducto, abrirCampana }: { cerrar: () => void; setTab: (t: string) => void; irProducto: (a: string) => void; abrirCampana: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const ql = q.toLowerCase()
  const items = [
    ...NAV.map((x) => ({ g: 'Ir a', n: x.n, i: x.i, accion: () => setTab(x.id) })),
    { g: 'Ir a', n: 'Lanzar un producto', i: <Rocket size={16} />, accion: () => setTab('crear') },
    ...PRODUCTOS6.map((p) => ({ g: 'Productos', n: p.nombre, i: <Foto asin={p.asin} lado={20} redondo={5} />, accion: () => irProducto(p.asin) })),
    ...CAMPANAS6.filter((c) => !c.archivada).map((c) => ({ g: 'Campañas', n: `${PRODUCTOS6.find((p) => p.asin === c.asin)?.nombre ?? c.resumen} · ${c.rol ? ROL_CORTO[c.rol] : c.nombre}`, i: <i className="block h-2.5 w-2.5 rounded-full" style={{ background: c.rol ? ROL_COLOR[c.rol] : '#999' }} />, accion: () => abrirCampana(c.campaignId) })),
  ].filter((x) => !ql || x.n.toLowerCase().includes(ql)).slice(0, 14)
  const ir = (i: number) => { items[i]?.accion(); cerrar() }
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] grid place-items-start bg-black/50 px-3 pt-[14vh] backdrop-blur-sm" onClick={cerrar}>
      <motion.div initial={{ y: -10, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: -10, scale: 0.98 }} onClick={(e) => e.stopPropagation()} className="vidrio mx-auto w-full max-w-[620px] overflow-hidden rounded-[24px] border border-white/10 text-[var(--ls-t1)] shadow-[0_40px_100px_-30px_rgba(0,0,0,1)]">
        <div className="flex items-center gap-3 border-b border-white/[0.07] px-5 py-4">
          <Search size={18} className="text-[var(--ls-t4)]" />
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0) }} onKeyDown={(e) => { if (e.key === 'Escape') cerrar(); if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)) } if (e.key === 'Enter') ir(sel) }} placeholder="Busca un producto, una campaña o una pantalla…" className="flex-1 bg-transparent text-[16px] outline-none placeholder:text-[var(--ls-t4)]" />
          <Kbd>esc</Kbd>
        </div>
        <div className="max-h-[420px] overflow-y-auto p-2">
          {items.map((x, i) => (
            <div key={x.g + x.n + i}>
              {(i === 0 || items[i - 1].g !== x.g) && <div className="px-3 pb-1 pt-2 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[var(--ls-t4)]">{x.g}</div>}
              <button onMouseEnter={() => setSel(i)} onClick={() => ir(i)} className={cx('flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13.5px]', sel === i ? 'bg-white/[0.08] text-[var(--ls-t1)]' : 'text-[var(--ls-t2)]')}>
                <span className="grid w-5 place-items-center text-[var(--ls-t3)]">{x.i}</span><span className="truncate">{x.n}</span>{sel === i && <span className="ml-auto text-[11px] text-[var(--ls-t4)]">↵</span>}
              </button>
            </div>
          ))}
          {items.length === 0 && <div className="p-6 text-center text-[13px] text-[var(--ls-t4)]">Nada con «{q}»</div>}
        </div>
      </motion.div>
    </motion.div>
  )
}

'use client'

/**
 * COSTES Y ALTA DE PRODUCTOS, en baldosas. Hace lo mismo que la pantalla de antes (PestanaProductos), con las mismas llamadas y las mismas confirmaciones:
 * añadir un producto del catálogo de la cuenta (o a mano), su ACoS objetivo, los datos de Amazon (precio, IVA, comisión, FBA) con su procedencia, el coste
 * (a mano, pegado de una hoja o traído de Productos de Sellerboard), las variantes y quitar. Cada producto enseña de un vistazo a dónde va su precio y si su
 * ACoS objetivo queda por debajo del equilibrio.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { ArrowLeft, CircleAlert, ClipboardPaste, Database, Layers, Loader2, PackagePlus, Pencil, PenLine, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'
import type { EstructuraCreada, ProductoDeAds, ProductoDelCatalogo } from '@/lib/ads/cuenta'
import { ivaPorDefecto, margenDeProducto } from '@/lib/ads/margen'
import { resumenDesdeTitulo } from '@/lib/ads/estructura'
import type { DatosDeAmazon, FuenteDeDato } from '@/lib/ads/datos-amazon'
import type { Variante } from '@/lib/ads/variantes'
import { llamar } from '../llamar'
import { Foto, cx } from './comun'
import { Estado, Interruptor, T } from './tema'
import { eur2, num as numero, pct, simbolo } from './datos'

interface Form {
  id?: string
  asin: string
  sku: string
  titulo: string
  resumen: string
  precio: string
  ivaPct: string
  costeProducto: string
  comisionPct: string
  tarifaFba: string
  otrosCostes: string
  acosObjetivoPct: string
  notas: string
  activo: boolean
  /** Otros colores o tallas: van como anuncios dentro de las campañas de este producto */
  variantes: Variante[]
}
type Detectado = { asin: string; sku: string | null; titulo: string | null; precio: number | null; campanas: { activas: number; pausadas: number } }
type PorAsin = Record<string, { activas: number; pausadas: number }>

const num = (s: string): number | null => {
  const t = s.trim()
  if (!t) return null
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) ? n : null
}
const vacio = (pais: string): Form => ({ asin: '', sku: '', titulo: '', resumen: '', precio: '', ivaPct: String(ivaPorDefecto(pais)), costeProducto: '', comisionPct: '15', tarifaFba: '0', otrosCostes: '0', acosObjetivoPct: '', notas: '', activo: true, variantes: [] })
const deProducto = (p: ProductoDeAds): Form => ({
  id: p.id, asin: p.asin, sku: p.sku, titulo: p.titulo ?? '', resumen: p.resumen,
  precio: p.precio == null ? '' : String(p.precio), ivaPct: String(p.ivaPct), costeProducto: p.costeProducto == null ? '' : String(p.costeProducto),
  comisionPct: String(p.comisionPct), tarifaFba: String(p.tarifaFba), otrosCostes: String(p.otrosCostes),
  acosObjetivoPct: p.acosObjetivoPct == null ? '' : String(p.acosObjetivoPct), notas: p.notas ?? '', activo: p.activo, variantes: p.variantes ?? [],
})
const nombreBonito = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())
const porEncima = (m: ReturnType<typeof margenDeProducto>, acos: number | null) => !!m && m.acosEquilibrioPct > 0 && acos != null && acos > m.acosEquilibrioPct

export function AltaProductos({ perfilId, pais, moneda, volver, alCambiar }: { perfilId: string; pais: string; moneda: string | null; volver: () => void; alCambiar: () => void }) {
  const [productos, setProductos] = useState<ProductoDeAds[] | null>(null)
  const [estructuras, setEstructuras] = useState<EstructuraCreada[]>([])
  const [error, setError] = useState<string | null>(null)
  const [editor, setEditor] = useState<Form | null>(null)
  const [eligiendo, setEligiendo] = useState(false)
  const [pegando, setPegando] = useState(false)
  const [campanasPorAsin, setCampanasPorAsin] = useState<PorAsin | null>(null)
  const [detectados, setDetectados] = useState<Detectado[]>([])
  const [anadiendo, setAnadiendo] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  // Los costes que ya están en Productos de Sellerboard para los que aquí no tienen (no se aplican solos: el agente los usa para pujar)
  const [costesSellerboard, setCostesSellerboard] = useState<Record<string, number>>({})
  const [trayendo, setTrayendo] = useState(false)
  const [poniendo, setPoniendo] = useState<string | null>(null)
  const [q, setQ] = useState('')

  const cargar = useCallback(async () => {
    try {
      const r = await llamar<{ productos: ProductoDeAds[]; estructuras: EstructuraCreada[]; campanasPorAsin: PorAsin | null; detectados: Detectado[]; costesSellerboard?: Record<string, number> }>(`/api/ads/cuenta/productos?perfilId=${perfilId}`)
      setProductos(r.productos)
      setEstructuras(r.estructuras)
      setCampanasPorAsin(r.campanasPorAsin)
      setDetectados(r.detectados ?? [])
      setCostesSellerboard(r.costesSellerboard ?? {})
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se han podido cargar los productos.')
    }
  }, [perfilId])
  useEffect(() => { void cargar() }, [cargar])
  /** Tras un cambio: esta pantalla y el resto del módulo (Productos, Inicio…) se vuelven a leer */
  const releer = async () => { alCambiar(); await cargar() }

  async function guardar() {
    if (!editor) return
    setOcupado(true)
    try {
      const cuerpo = { perfilId, ...editor }
      const antes = editor.id ? productos?.find((x) => x.id === editor.id) : undefined
      const r = await llamar<{ producto: ProductoDeAds }>(`/api/ads/cuenta/productos`, { metodo: editor.id ? 'PUT' : 'POST', cuerpo })
      toast.success(editor.id ? 'Producto actualizado.' : 'Producto añadido.')
      setEditor(null)
      await releer()
      // Variantes NUEVAS en un producto que ya tiene campañas: se ofrece ponerlas en ellas (escribe en Amazon, así que se pregunta)
      const guardado = r?.producto
      const nuevas = (guardado?.variantes ?? []).filter((v) => !(antes?.variantes ?? []).some((x) => x.sku === v.sku))
      const c = guardado ? campanasPorAsin?.[guardado.asin.toUpperCase()] : undefined
      if (guardado && nuevas.length > 0 && c && c.activas + c.pausadas > 0) await ponerVariantes(guardado, nuevas.length)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido guardar.')
    } finally {
      setOcupado(false)
    }
  }

  async function ponerVariantes(p: ProductoDeAds, nuevas?: number) {
    const c = campanasPorAsin?.[p.asin.toUpperCase()]
    const n = c ? c.activas + c.pausadas : 0
    const que = nuevas != null ? `${nuevas === 1 ? 'la variante nueva' : `las ${nuevas} variantes nuevas`}` : `${p.variantes.length === 1 ? 'su variante' : `sus ${p.variantes.length} variantes`}`
    if (!window.confirm(`¿Anunciar ${que} de «${p.resumen}» en ${n === 1 ? 'su campaña' : `sus ${n} campañas`} de Amazon Ads?\n\nSe crea el anuncio de cada variante en cada grupo de anuncios donde no esté (lo que ya está, también en pausa, no se toca). Escribe en la cuenta del cliente.`)) return
    setPoniendo(p.id)
    try {
      const r = await llamar<{ campanas: number; creados: number; errores: string[]; listaTruncada: boolean }>('/api/ads/cuenta/estructura', { metodo: 'POST', cuerpo: { perfilId, productoId: p.id, accion: 'variantes' } })
      if (r.errores.length) toast.error(`${r.creados} anuncios creados; ${r.errores.length} con error: ${r.errores.slice(0, 2).join(' · ')}${r.errores.length > 2 ? '…' : ''}`)
      else toast.success(r.creados === 0 ? `Las variantes ya estaban en sus ${r.campanas} campañas.` : `${r.creados} ${r.creados === 1 ? 'anuncio creado' : 'anuncios creados'} en ${r.campanas} ${r.campanas === 1 ? 'campaña' : 'campañas'}.`)
      if (r.listaTruncada) toast.warning('La cuenta tiene tantas campañas que no se han visto todas: puede que falte alguna.')
      if (r.creados > 0) alCambiar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se han podido poner las variantes.')
    } finally {
      setPoniendo(null)
    }
  }

  async function anadir(asins: string[] | null) {
    setAnadiendo(asins ? asins[0] : 'todos')
    try {
      const r = await llamar<{ anadidos: number; sinSku: string[] }>('/api/ads/cuenta/productos', { metodo: 'POST', cuerpo: { perfilId, accion: 'anadir-detectados', asins } })
      toast.success(`${r.anadidos} ${r.anadidos === 1 ? 'producto añadido' : 'productos añadidos'} con su precio y comisiones de Amazon. Ponles su ACoS objetivo.${r.sinSku.length ? ` ${r.sinSku.length} sin SKU en el catálogo: añádelos a mano (${r.sinSku.join(', ')}).` : ''}`)
      await releer()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se han podido añadir.')
    } finally {
      setAnadiendo(null)
    }
  }

  async function traerCostes() {
    setTrayendo(true)
    try {
      const r = await llamar<{ actualizados: number }>('/api/ads/cuenta/productos', { metodo: 'POST', cuerpo: { perfilId, accion: 'traer-costes' } })
      toast.success(`${r.actualizados} ${r.actualizados === 1 ? 'coste puesto' : 'costes puestos'} desde Productos de Sellerboard. Ya se ven su margen y su ACoS de equilibrio.`)
      await releer()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se han podido traer los costes.')
    } finally {
      setTrayendo(false)
    }
  }

  async function quitar(p: ProductoDeAds) {
    if (!window.confirm(`¿Quitar «${p.resumen}» (${p.asin}) de la lista?`)) return
    try {
      await llamar(`/api/ads/cuenta/productos`, { metodo: 'DELETE', cuerpo: { perfilId, id: p.id } })
      toast.success('Producto quitado.')
      await releer()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido quitar.')
    }
  }

  const resumen = useMemo(() => {
    const ps = productos ?? []
    const ms = ps.map((p) => ({ p, m: margenDeProducto(p) }))
    return {
      activos: ps.filter((p) => p.activo).length,
      inactivos: ps.filter((p) => !p.activo).length,
      sinCoste: ps.filter((p) => p.costeProducto == null).length,
      sinAcos: ps.filter((p) => p.acosObjetivoPct == null).length,
      encima: ms.filter(({ p, m }) => porEncima(m, p.acosObjetivoPct)).length,
      pierden: ms.filter(({ m }) => m && m.acosEquilibrioPct <= 0).length,
    }
  }, [productos])

  if (error) return <div className={cx(T.tarjeta, 'flex items-start gap-3 p-5 text-[13px]')}><CircleAlert size={16} className="mt-px shrink-0 text-[var(--ls-e-rojo)]" />{error}</div>
  if (!productos) return <Esqueleto />

  const nCostesSellerboard = Object.keys(costesSellerboard).length
  const lista = productos.filter((p) => !q || `${p.resumen} ${p.titulo ?? ''} ${p.asin} ${p.sku}`.toLowerCase().includes(q.toLowerCase()))
  const abrirEditor = (f: Form) => { setEditor(f); setEligiendo(false); setPegando(false) }

  return (
    <div className="space-y-4 pb-10">
      {/* Cabecera */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <button onClick={volver} className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[var(--ls-t3)] hover:text-[var(--ls-t1)]"><ArrowLeft size={14} />Productos</button>
          <h1 className={T.titulo}>Costes y alta de productos</h1>
          <p className="text-[13.5px] text-[var(--ls-t3)]">Elige el producto y ponle su ACoS objetivo: el precio, el IVA y las comisiones los trae el ERP de Amazon.</p>
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          <button onClick={() => { setEligiendo(true); setEditor(null); setPegando(false) }} className={T.boton}><PackagePlus size={15} className="mr-2" />Añadir de la cuenta</button>
          <button onClick={() => abrirEditor(vacio(pais))} className={T.botonSec}><PenLine size={14} className="mr-1.5" />A mano</button>
          <button onClick={() => { setPegando(true); setEditor(null); setEligiendo(false) }} className={T.botonSec} title="Copia dos columnas de Excel (SKU y coste) y pégalas"><ClipboardPaste size={14} className="mr-1.5" />Pegar costes</button>
          {nCostesSellerboard > 0 && (
            <button disabled={trayendo} onClick={() => void traerCostes()} className={cx(T.botonSec, 'disabled:opacity-50')} title="Pone a los productos SIN coste el que tienen en Productos de Sellerboard (en la moneda de la cuenta). Los que ya tienen coste no se tocan">
              {trayendo ? <Loader2 size={14} className="mr-1.5 animate-spin" /> : <Database size={14} className="mr-1.5" />}
              {trayendo ? 'Trayendo…' : `Traer ${nCostesSellerboard} ${nCostesSellerboard === 1 ? 'coste' : 'costes'} de Sellerboard`}
            </button>
          )}
        </div>
      </div>

      {/* Cómo está la lista */}
      {productos.length > 0 && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Cifra titulo="Productos" valor={resumen.activos} sub={resumen.inactivos ? `activos · ${resumen.inactivos} inactivo${resumen.inactivos === 1 ? '' : 's'}` : 'activos'} />
          <Cifra titulo="Sin coste" valor={resumen.sinCoste} sub={resumen.sinCoste === 0 ? 'todos tienen su margen' : nCostesSellerboard ? `${nCostesSellerboard} en Sellerboard` : 'sin margen ni equilibrio'} tono={resumen.sinCoste ? 'ambar' : undefined} />
          <Cifra titulo="Sin ACoS objetivo" valor={resumen.sinAcos} sub={resumen.sinAcos ? 'el agente no les propone nada' : 'todos con objetivo'} tono={resumen.sinAcos ? 'ambar' : undefined} />
          <Cifra titulo="Objetivo sobre el equilibrio" valor={resumen.encima} sub={resumen.pierden ? `${resumen.pierden} pierde${resumen.pierden === 1 ? '' : 'n'} sin publicidad` : 'cada venta así pierde dinero'} tono={resumen.encima || resumen.pierden ? 'rojo' : undefined} />
        </div>
      )}

      {/* Con campañas y fuera de la lista */}
      {detectados.length > 0 && (
        <div className={cx(T.tarjeta, 'p-5')} style={{ boxShadow: 'inset 3px 0 0 var(--ls-e-ambar)' }}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[min(100%,280px)] flex-1">
              <div className="text-[15px] font-black">{detectados.length} {detectados.length === 1 ? 'producto tiene' : 'productos tienen'} campañas en la cuenta y no {detectados.length === 1 ? 'está' : 'están'} aquí</div>
              <div className="text-[12.5px] text-[var(--ls-t3)]">Se añaden con su precio y comisiones de Amazon; luego hay que ponerles su ACoS objetivo.</div>
            </div>
            <button disabled={anadiendo !== null} onClick={() => void anadir(null)} className={cx(T.boton, 'disabled:opacity-50')}>
              {anadiendo === 'todos' ? <><Loader2 size={14} className="mr-2 animate-spin" />Añadiendo…</> : detectados.length === 1 ? 'Añadirlo' : `Añadir los ${detectados.length}`}
            </button>
          </div>
          <div className="mt-4 grid gap-2 md:grid-cols-2">
            {detectados.map((d) => (
              <div key={d.asin} className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white p-0.5"><Foto asin={d.asin} lado={40} redondo={8} /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-bold" title={d.titulo ?? undefined}>{d.titulo ?? '(no está en el catálogo leído)'}</div>
                  <div className="truncate text-[11.5px] text-[var(--ls-t4)]">{d.asin}{d.sku ? ` · ${d.sku}` : ' · sin SKU'}{d.precio != null ? ` · ${eur2(d.precio)}` : ''} · {d.campanas.activas} activas{d.campanas.pausadas ? ` · ${d.campanas.pausadas} pausadas` : ''}</div>
                </div>
                <button disabled={anadiendo !== null || !d.sku} onClick={() => void anadir([d.asin])} title={d.sku ? undefined : 'Sin SKU en el catálogo: añádelo a mano'} className={cx(T.botonSec, 'shrink-0 disabled:opacity-40')}>
                  {anadiendo === d.asin ? <Loader2 size={13} className="animate-spin" /> : 'Añadir'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* La lista */}
      {productos.length === 0 ? (
        <div className={cx(T.tarjeta, 'mx-auto max-w-[560px] p-10 text-center')}>
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-white/[0.04] text-[#FF8A3D]"><Search size={24} /></span>
          <div className="mt-4 text-[19px] font-black">Todavía no hay productos en esta cuenta</div>
          <p className="mt-1 text-[13.5px] text-[var(--ls-t3)]">Elige uno del catálogo del cliente y ponle su ACoS objetivo: el resto lo trae el ERP de Amazon.</p>
          <button onClick={() => setEligiendo(true)} className={cx(T.boton, 'mt-5')}><PackagePlus size={15} className="mr-2" />Añadir de la cuenta</button>
        </div>
      ) : (
        <div className={cx(T.tarjeta, 'overflow-hidden')}>
          <div className="flex flex-wrap items-center gap-3 border-b border-white/[0.06] px-5 py-3.5">
            <span className="text-[15px] font-black">{productos.length} producto{productos.length === 1 ? '' : 's'}</span>
            <Leyenda />
            <div className="relative ml-auto w-full sm:w-[240px]"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ls-t4)]" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar" className={cx(T.input, 'h-9 w-full rounded-full pl-8')} /></div>
          </div>
          {lista.length === 0 && <p className="px-5 py-6 text-[13px] text-[var(--ls-t4)]">Ningún producto coincide con «{q}».</p>}
          <div className="divide-y divide-white/[0.05]">
            {lista.map((p, i) => (
              <FilaProducto
                key={p.id} p={p} i={i} c={campanasPorAsin?.[p.asin.toUpperCase()]} conCampanas={campanasPorAsin != null} n={estructuras.filter((e) => e.productoId === p.id).length}
                sb={p.costeProducto == null ? costesSellerboard[p.sku.trim()] : undefined} poniendo={poniendo}
                editar={() => abrirEditor(deProducto(p))} quitar={() => void quitar(p)} variantes={() => void ponerVariantes(p)}
              />
            ))}
          </div>
        </div>
      )}

      {typeof document !== 'undefined' && createPortal(
        <div className="ppc-bento sin-transiciones">
          <AnimatePresence>
            {editor && <Editor key={editor.id ?? `${editor.asin}|${editor.sku}|nuevo`} perfilId={perfilId} form={editor} cambiar={setEditor} guardar={() => void guardar()} cancelar={() => setEditor(null)} ocupado={ocupado} moneda={moneda} />}
            {eligiendo && (
              <Selector key="selector" perfilId={perfilId} moneda={moneda} cerrar={() => setEligiendo(false)}
                elegir={(c) => { abrirEditor({ ...vacio(pais), asin: c.asin, sku: c.sku, titulo: c.titulo ?? '', resumen: resumenDesdeTitulo(c.titulo), precio: c.precio == null ? '' : String(c.precio) }) }} />
            )}
            {pegando && <PegarCostes key="pegar" perfilId={perfilId} cerrar={() => setPegando(false)} hecho={() => { setPegando(false); void releer() }} />}
          </AnimatePresence>
        </div>,
        document.body,
      )}
    </div>
  )
}

/* ================================================================ PIEZAS */
function Esqueleto() {
  return (
    <div className="space-y-4">
      <div className="h-16 w-96 animate-pulse rounded-2xl bg-white/[0.04]" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className={cx(T.tarjeta, 'h-[92px] animate-pulse')} />)}</div>
      <div className={cx(T.tarjeta, 'h-[420px] animate-pulse')} />
    </div>
  )
}

function Cifra({ titulo, valor, sub, tono }: { titulo: string; valor: number; sub: string; tono?: 'ambar' | 'rojo' }) {
  const color = tono === 'rojo' ? 'var(--ls-e-rojo)' : tono === 'ambar' ? 'var(--ls-e-ambar)' : undefined
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cx(T.tarjeta, 'px-5 py-4')}>
      <div className="text-[12px] font-semibold text-[var(--ls-t3)]">{titulo}</div>
      <div className="mt-1 text-[30px] font-black leading-none tabular-nums" style={color && valor > 0 ? { color } : undefined}>{valor}</div>
      <div className="mt-1.5 truncate text-[11.5px] text-[var(--ls-t4)]">{sub}</div>
    </motion.div>
  )
}

/* Los colores del desglose: neutros, sin tintes de «IA». El margen es lo único en verde (o rojo si es negativo) */
const C = { iva: 'rgba(255,255,255,.16)', amazon: '#7DB1FF', fba: '#3AC8DE', coste: '#9AA3B2', margen: '#4ADE80', pierde: '#F87171' }

function Leyenda() {
  return (
    <div className="hidden flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--ls-t4)] lg:flex">
      {([['IVA', C.iva], ['Comisión', C.amazon], ['FBA y otras', C.fba], ['Coste', C.coste], ['Margen', C.margen]] as const).map(([n, c]) => (
        <span key={n} className="inline-flex items-center gap-1.5"><i className="h-2 w-2 rounded-[2px]" style={{ background: c }} />{n}</span>
      ))}
    </div>
  )
}

/** A dónde va el precio de una unidad: IVA, comisión, FBA y otras tarifas, coste y lo que queda (antes de publicidad) */
function Desglose({ precio, ivaPct, comisionPct, tarifaFba, otrosCostes, costeProducto, alto = 10 }: { precio: number | null; ivaPct: number; comisionPct: number; tarifaFba: number; otrosCostes: number; costeProducto: number | null; alto?: number }) {
  if (precio == null || !(precio > 0)) return <div className="text-[11.5px] text-[var(--ls-t4)]">Sin precio</div>
  const iva = precio - precio / (1 + ivaPct / 100)
  const comision = (precio * comisionPct) / 100
  const fba = tarifaFba + otrosCostes
  const coste = costeProducto ?? 0
  const margen = precio - iva - comision - fba - coste
  const total = Math.max(precio, iva + comision + fba + coste)
  const partes: Array<[string, number, string]> = [['IVA', iva, C.iva], ['Comisión', comision, C.amazon], ['FBA y otras', fba, C.fba]]
  if (costeProducto != null) partes.push(['Coste', coste, C.coste])
  if (costeProducto != null && margen > 0) partes.push(['Margen', margen, C.margen])
  return (
    <div>
      <div className="flex w-full gap-[2px] overflow-hidden rounded-full" style={{ height: alto }} title={partes.map(([n, v]) => `${n}: ${eur2(v)}`).join(' · ') + (costeProducto == null ? ' · falta el coste' : '')}>
        {partes.map(([n, v, c]) => v > 0 && <i key={n} className="block h-full" style={{ flexGrow: v / total, flexBasis: 0, background: c }} />)}
        {costeProducto == null && <i className="block h-full" style={{ flexGrow: Math.max(0, precio - iva - comision - fba) / total, flexBasis: 0, background: 'repeating-linear-gradient(135deg, rgba(255,255,255,.07) 0 4px, transparent 4px 8px)' }} />}
        {costeProducto != null && margen < 0 && <i className="block h-full" style={{ flexGrow: -margen / total, flexBasis: 0, background: C.pierde }} />}
      </div>
    </div>
  )
}

/** El ACoS en una regla: verde hasta el equilibrio, rojo después, y el objetivo encima */
function Regla({ equilibrio, objetivo }: { equilibrio: number | null; objetivo: number | null }) {
  const tope = Math.max(40, Math.ceil(((Math.max(equilibrio ?? 0, objetivo ?? 0) * 1.25) || 40) / 10) * 10)
  const x = (v: number) => `${Math.min(100, (v / tope) * 100)}%`
  const malo = equilibrio != null && objetivo != null && equilibrio > 0 && objetivo > equilibrio
  return (
    <div className="relative h-[22px]">
      <div className="absolute inset-x-0 top-[9px] h-[4px] overflow-hidden rounded-full bg-white/[0.07]">
        {equilibrio != null && equilibrio > 0 && <i className="absolute inset-y-0 left-0 block" style={{ width: x(equilibrio), background: 'linear-gradient(90deg, rgba(74,222,128,.25), rgba(74,222,128,.55))' }} />}
        {equilibrio != null && equilibrio > 0 && <i className="absolute inset-y-0 right-0 block" style={{ left: x(equilibrio), background: 'rgba(248,113,113,.22)' }} />}
      </div>
      {equilibrio != null && equilibrio > 0 && <i className="absolute top-[4px] block h-[14px] w-[2px] rounded-full bg-[#4ADE80]" style={{ left: `calc(${x(equilibrio)} - 1px)` }} title={`Equilibrio ${pct(equilibrio)}`} />}
      {objetivo != null && (
        <motion.i initial={false} animate={{ left: `calc(${x(objetivo)} - 6px)` }} transition={{ type: 'spring', stiffness: 300, damping: 30 }} className="absolute top-[5px] block h-3 w-3 rounded-full border-2 border-[#0E0F12]" style={{ background: malo ? '#F87171' : '#F26212' }} title={`Objetivo ${pct(objetivo)}`} />
      )}
    </div>
  )
}

function FilaProducto({ p, i, c, conCampanas, n, sb, poniendo, editar, quitar, variantes }: {
  p: ProductoDeAds; i: number; c: { activas: number; pausadas: number } | undefined; conCampanas: boolean; n: number; sb: number | undefined; poniendo: string | null
  editar: () => void; quitar: () => void; variantes: () => void
}) {
  const m = margenDeProducto(p)
  const malo = porEncima(m, p.acosObjetivoPct)
  const conCamp = !!c && c.activas + c.pausadas > 0
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 14) * 0.025 }}
      className={cx('group grid grid-cols-1 items-center gap-x-5 gap-y-3 px-5 py-4 transition-colors hover:bg-white/[0.025] lg:grid-cols-[minmax(230px,1.25fr)_minmax(250px,1.5fr)_minmax(200px,1.1fr)_auto]', !p.activo && 'opacity-55')}>
      {/* Producto */}
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-xl bg-white p-0.5"><Foto asin={p.asin} lado={48} redondo={9} /></span>
        <div className="min-w-0">
          <div className="truncate text-[14px] font-black" title={p.titulo ?? undefined}>{nombreBonito(p.resumen)}{!p.activo && <span className="ml-1.5 text-[11px] font-semibold text-[var(--ls-t4)]">inactivo</span>}</div>
          <div className="truncate text-[11.5px] text-[var(--ls-t4)]">{p.asin} · {p.sku}{p.variantes?.length ? <span title={p.variantes.map((v) => `${v.asin} · ${v.sku}`).join('\n')}> · +{p.variantes.length} {p.variantes.length === 1 ? 'variante' : 'variantes'}</span> : null}</div>
          <div className="mt-0.5 text-[11.5px]" title={n > 0 ? `${n} creadas desde el ERP` : undefined}>
            {conCamp ? <><span className="font-semibold text-[var(--ls-t2)]">{c!.activas} activas</span>{c!.pausadas > 0 && <span className="text-[var(--ls-t4)]"> · {c!.pausadas} pausadas</span>}</> : <span className="text-[var(--ls-t4)]">{n > 0 ? `${n} creada${n === 1 ? '' : 's'}` : conCampanas ? 'sin campañas' : '—'}</span>}
          </div>
        </div>
      </div>

      {/* A dónde va el precio */}
      <div className="min-w-0">
        <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[11.5px]">
          <span className="text-[var(--ls-t3)]">Precio <b className="text-[13px] tabular-nums text-[var(--ls-t1)]">{eur2(p.precio)}</b></span>
          <span className="text-[var(--ls-t3)]">
            Coste{' '}
            {p.costeProducto != null ? <b className="tabular-nums text-[var(--ls-t1)]">{eur2(p.costeProducto)}</b>
              : sb != null ? <span className="font-semibold text-[var(--ls-e-ambar)]" title="Está en Productos de Sellerboard: pulsa «Traer costes de Sellerboard» para usarlo">falta · SB {eur2(sb)}</span>
                : <span className="text-[var(--ls-t4)]" title="Sin coste no hay margen ni ACoS de equilibrio: ponlo editando el producto o con «Pegar costes»">falta</span>}
          </span>
          <span className="text-[var(--ls-t3)]">Margen <b className="tabular-nums" style={{ color: m ? (m.margen < 0 ? C.pierde : 'var(--ls-t1)') : 'var(--ls-t4)' }}>{m ? eur2(m.margen) : '—'}</b></span>
        </div>
        <Desglose precio={p.precio} ivaPct={p.ivaPct} comisionPct={p.comisionPct} tarifaFba={p.tarifaFba} otrosCostes={p.otrosCostes} costeProducto={p.costeProducto} />
      </div>

      {/* ACoS: equilibrio y objetivo */}
      <div className="min-w-0">
        <div className="mb-0.5 flex items-baseline justify-between gap-2 text-[11.5px]">
          <span className="text-[var(--ls-t3)]">Equilibrio {m ? (m.acosEquilibrioPct > 0 ? <b className="tabular-nums text-[#4ADE80]">{pct(m.acosEquilibrioPct)}</b> : <b className="text-[#F87171]">pierde sin publicidad</b>) : <span className="text-[var(--ls-t4)]">—</span>}</span>
          <span className="text-[var(--ls-t3)]">
            Objetivo{' '}
            {p.acosObjetivoPct == null ? <span className="font-semibold text-[var(--ls-e-ambar)]" title="Sin ACoS objetivo el motor no le propone nada">sin fijar</span>
              : <b className="tabular-nums" style={{ color: malo ? '#F87171' : 'var(--ls-t1)' }} title={malo ? 'Por encima del equilibrio: cada venta con ese ACoS pierde dinero' : undefined}>{pct(p.acosObjetivoPct)}</b>}
          </span>
        </div>
        <Regla equilibrio={m?.acosEquilibrioPct ?? null} objetivo={p.acosObjetivoPct} />
      </div>

      {/* Acciones */}
      <div className="flex items-center justify-end gap-1">
        {p.variantes?.length > 0 && conCamp && (
          <Icono titulo="Anunciar sus variantes en sus campañas (crea los anuncios que falten)" disabled={poniendo !== null} onClick={variantes}>{poniendo === p.id ? <Loader2 size={15} className="animate-spin" /> : <Layers size={15} />}</Icono>
        )}
        <Icono titulo="Editar" onClick={editar}><Pencil size={15} /></Icono>
        <Icono titulo={n > 0 ? 'Tiene campañas: márcalo como inactivo en vez de quitarlo' : 'Quitar'} onClick={quitar} peligro><Trash2 size={15} /></Icono>
      </div>
    </motion.div>
  )
}

function Icono({ titulo, onClick, disabled, peligro, children }: { titulo: string; onClick: () => void; disabled?: boolean; peligro?: boolean; children: ReactNode }) {
  return (
    <button type="button" title={titulo} aria-label={titulo} disabled={disabled} onClick={onClick}
      className={cx('grid h-9 w-9 place-items-center rounded-full text-[var(--ls-t3)] transition-colors hover:bg-white/[0.08] disabled:opacity-40', peligro ? 'hover:text-[#F87171]' : 'hover:text-[var(--ls-t1)]')}>
      {children}
    </button>
  )
}

/* ---------------------------------------------------------------- ventanas */
function Ventana({ cerrar, ancho = 620, children, encima = false }: { cerrar: () => void; ancho?: number; children: ReactNode; encima?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); cerrar() } }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [cerrar])
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className={cx('fixed inset-0 grid place-items-start bg-black/55 px-3 pt-[10vh] backdrop-blur-sm', encima ? 'z-[95]' : 'z-[85]')} onClick={cerrar}>
      <motion.div initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98 }} transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="cristal-fuerte mx-auto w-full overflow-hidden rounded-[24px] border border-white/[0.09] text-[var(--ls-t1)] shadow-[0_40px_120px_-30px_rgba(0,0,0,.8)]" style={{ maxWidth: ancho }} onClick={(e) => e.stopPropagation()}>
        {children}
      </motion.div>
    </motion.div>
  )
}

function Selector({ perfilId, moneda, cerrar, elegir, titulo = 'Añadir un producto de la cuenta', bloqueado, encima }: { perfilId: string; moneda: string | null; cerrar: () => void; elegir: (p: ProductoDelCatalogo) => void; titulo?: string; bloqueado?: (p: ProductoDelCatalogo) => string | null; encima?: boolean }) {
  const [q, setQ] = useState('')
  const [lista, setLista] = useState<ProductoDelCatalogo[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    setLista(null)
    const t = setTimeout(async () => {
      try {
        const r = await llamar<{ productos: ProductoDelCatalogo[] }>(`/api/ads/cuenta/catalogo?perfilId=${perfilId}&q=${encodeURIComponent(q)}`)
        if (vivo) { setLista(r.productos); setError(null) }
      } catch (e) {
        if (vivo) setError(e instanceof Error ? e.message : 'No se ha podido leer el catálogo.')
      }
    }, q ? 300 : 0)
    return () => { vivo = false; clearTimeout(t) }
  }, [perfilId, q])

  return (
    <Ventana cerrar={cerrar} ancho={680} encima={encima}>
      <div className="flex items-center gap-3 border-b border-white/[0.07] px-5 py-4">
        <div className="min-w-0 flex-1"><div className="text-[16px] font-black">{titulo}</div><div className="text-[12px] text-[var(--ls-t4)]">El catálogo del cliente en el país de esta cuenta</div></div>
        <button onClick={cerrar} className="grid h-8 w-8 place-items-center rounded-full text-[var(--ls-t3)] hover:bg-white/[0.08] hover:text-[var(--ls-t1)]" aria-label="Cerrar"><X size={16} /></button>
      </div>
      <div className="p-4">
        <div className="relative"><Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ls-t4)]" /><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por SKU, ASIN o título…" className={cx(T.input, 'h-11 w-full rounded-2xl pl-10 text-[14px]')} /></div>
        <div className="sin-barra mt-3 max-h-[52vh] overflow-y-auto">
          {error ? <p className="px-1 py-3 text-[13px] text-[var(--ls-t3)]">{error}</p> : !lista ? (
            <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <div key={i} className="h-[58px] animate-pulse rounded-2xl bg-white/[0.04]" />)}</div>
          ) : lista.length === 0 ? (
            <p className="px-1 py-3 text-[13px] text-[var(--ls-t3)]">No hay productos con ASIN {q ? 'que coincidan' : 'en el catálogo de este país'}. Si el cliente vende aquí pero no sale, puede que el catálogo no esté sincronizado: se puede añadir a mano.</p>
          ) : (
            <div className="space-y-1">
              {lista.map((p) => {
                const motivo = bloqueado ? bloqueado(p) : p.yaAnadido ? 'Ya está' : null
                return (
                  <div key={`${p.asin}|${p.sku}`} className={cx('flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors', motivo ? 'opacity-55' : 'hover:bg-white/[0.04]')}>
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white p-0.5"><Foto asin={p.asin} lado={40} redondo={8} /></span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13px] font-semibold" title={p.titulo ?? undefined}>{p.titulo ?? '(sin título)'}</div>
                      <div className="truncate text-[11.5px] text-[var(--ls-t4)]">{p.asin} · {p.sku}{p.stockFba != null ? ` · ${numero(p.stockFba)} en FBA` : ''}</div>
                    </div>
                    <span className="shrink-0 text-[13px] font-bold tabular-nums text-[var(--ls-t2)]">{p.precio == null ? '' : `${eur2(p.precio)}${p.moneda && p.moneda !== (moneda ?? 'EUR') ? ` ${p.moneda}` : ''}`}</span>
                    <button disabled={motivo !== null} onClick={() => elegir(p)} className={cx(motivo ? 'px-3 text-[12px] font-semibold text-[var(--ls-t4)]' : T.botonSec, 'shrink-0')}>{motivo ?? 'Elegir'}</button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </Ventana>
  )
}

/** Dos columnas pegadas de una hoja de cálculo (SKU y coste) → el coste de cada producto de esta cuenta con ese SKU */
function PegarCostes({ perfilId, cerrar, hecho }: { perfilId: string; cerrar: () => void; hecho: () => void }) {
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const lineas = texto.split('\n').filter((l) => l.trim()).length
  async function enviar() {
    setOcupado(true)
    try {
      const r = await llamar<{ actualizados: number; sinProducto: string[]; leidos: number; descartadas: number }>('/api/ads/cuenta/productos', { metodo: 'POST', cuerpo: { perfilId, accion: 'pegar-costes', texto } })
      toast.success(`Coste puesto a ${r.actualizados} ${r.actualizados === 1 ? 'producto' : 'productos'}.${r.sinProducto.length ? ` ${r.sinProducto.length} SKU no están en Marketing Test (${r.sinProducto.slice(0, 3).join(', ')}${r.sinProducto.length > 3 ? '…' : ''}).` : ''}${r.descartadas ? ` ${r.descartadas} líneas no se han entendido.` : ''}`)
      hecho()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se han podido guardar los costes.')
    } finally {
      setOcupado(false)
    }
  }
  return (
    <Ventana cerrar={cerrar} ancho={620}>
      <div className="flex items-center gap-3 border-b border-white/[0.07] px-5 py-4">
        <div className="min-w-0 flex-1"><div className="text-[16px] font-black">Pegar costes</div><div className="text-[12px] text-[var(--ls-t4)]">Dos columnas copiadas de Excel o Google Sheets: SKU y coste por unidad (sin IVA). La cabecera da igual.</div></div>
        <button onClick={cerrar} className="grid h-8 w-8 place-items-center rounded-full text-[var(--ls-t3)] hover:bg-white/[0.08] hover:text-[var(--ls-t1)]" aria-label="Cerrar"><X size={16} /></button>
      </div>
      <div className="space-y-3 p-5">
        <textarea autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} rows={9} placeholder={'650 GATO GRIS/37\t6,20\nBOTA-44\t12,50'} className={cx(T.input, 'w-full resize-y rounded-2xl px-4 py-3 font-mono text-[12.5px] leading-relaxed')} />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11.5px] text-[var(--ls-t4)]">{lineas ? `${lineas} línea${lineas === 1 ? '' : 's'} · ` : ''}Se guarda también como coste del SKU en el ERP, vigente desde hoy.</span>
          <div className="ml-auto flex gap-2">
            <button onClick={cerrar} className={T.botonSec}>Cancelar</button>
            <button disabled={ocupado || !texto.trim()} onClick={() => void enviar()} className={cx(T.boton, 'disabled:opacity-50')}>{ocupado ? <><Loader2 size={14} className="mr-2 animate-spin" />Guardando…</> : 'Guardar costes'}</button>
          </div>
        </div>
      </div>
    </Ventana>
  )
}

/* ---------------------------------------------------------------- editor (panel lateral) */
type EstadoAmazon = { cargando: true } | { cargando: false; datos: DatosDeAmazon | null; error: string | null }
const ETIQUETA_FUENTE: Record<FuenteDeDato, string> = { amazon: 'de Amazon', guardado: 'de Amazon (última lectura)', pais: 'del país', erp: 'del ERP', falta: 'sin dato de Amazon' }
/** Si los números del producto son los de relleno de antes (15 % y FBA 0), se vuelven a pedir a Amazon al abrirlo */
const tieneValoresDeRelleno = (f: Form) => num(f.comisionPct) === 15 && (num(f.tarifaFba) ?? 0) === 0

function Editor({ perfilId, form, cambiar, guardar, cancelar, ocupado, moneda }: { perfilId: string; form: Form; cambiar: (f: Form) => void; guardar: () => void; cancelar: () => void; ocupado: boolean; moneda: string | null }) {
  const [amazon, setAmazon] = useState<EstadoAmazon | null>(null)
  const [aMano, setAMano] = useState(false)
  const [eligiendo, setEligiendo] = useState(false)
  const valores = { precio: num(form.precio), ivaPct: num(form.ivaPct) ?? 21, costeProducto: num(form.costeProducto), comisionPct: num(form.comisionPct) ?? 15, tarifaFba: num(form.tarifaFba) ?? 0, otrosCostes: num(form.otrosCostes) ?? 0 }
  const m = useMemo(() => margenDeProducto(valores), [form]) // eslint-disable-line react-hooks/exhaustive-deps
  const acos = num(form.acosObjetivoPct)

  const traer = useCallback(async (f: Form) => {
    if (!f.sku.trim()) return
    setAmazon({ cargando: true })
    try {
      const d = await llamar<DatosDeAmazon>(`/api/ads/cuenta/datos-amazon?perfilId=${perfilId}&sku=${encodeURIComponent(f.sku.trim())}`)
      const siguiente: Form = { ...f, ivaPct: String(d.ivaPct) }
      if (d.precio != null) siguiente.precio = String(d.precio)
      if (d.comisionPct != null) siguiente.comisionPct = String(d.comisionPct)
      if (d.tarifaFba != null) siguiente.tarifaFba = String(d.tarifaFba)
      if (d.otrosCostes != null) siguiente.otrosCostes = String(d.otrosCostes)
      if (d.costeProducto != null) siguiente.costeProducto = String(d.costeProducto)
      cambiar(siguiente)
      setAmazon({ cargando: false, datos: d, error: null })
    } catch (e) {
      setAmazon({ cargando: false, datos: null, error: e instanceof Error ? e.message : 'No se ha podido leer de Amazon.' })
    }
  }, [perfilId, cambiar])

  // Al abrir: un producto nuevo de la cuenta, o uno guardado con los números de relleno, se rellena solo
  useEffect(() => {
    if (form.sku.trim() && (!form.id || tieneValoresDeRelleno(form))) void traer(form)
    // solo al abrir este producto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.id, form.asin])

  const d = amazon && !amazon.cargando ? amazon.datos : null
  const fuente = (k: keyof DatosDeAmazon['fuentes']) => (d ? d.fuentes[k] : null)
  const mon = simbolo()
  const conValor = (s: string, sufijo = '', decimales = 2) => (num(s) == null ? '—' : `${numero(num(s), decimales)}${sufijo}`)
  const campo = (clave: keyof Form, etiqueta: string, opciones: { numero?: boolean; nota?: string; placeholder?: string } = {}) => (
    <label className="block min-w-0">
      <span className="mb-1 block text-[11.5px] font-semibold text-[var(--ls-t3)]">{etiqueta}</span>
      <input value={String(form[clave] ?? '')} onChange={(e) => cambiar({ ...form, [clave]: e.target.value })} inputMode={opciones.numero ? 'decimal' : undefined} placeholder={opciones.placeholder}
        className={cx(T.input, 'h-10 w-full', opciones.numero && 'text-right tabular-nums')} />
      {opciones.nota && <span className="mt-1 block text-[11px] text-[var(--ls-t4)]">{opciones.nota}</span>}
    </label>
  )
  const cerrarSiLibre = useCallback(() => { if (!eligiendo) cancelar() }, [eligiendo, cancelar])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !eligiendo) cancelar() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [eligiendo, cancelar])
  const malo = porEncima(m, acos)

  return (
    <>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[84] bg-black/45 backdrop-blur-[2px]" onClick={cerrarSiLibre} />
      <motion.aside initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="cristal-fuerte fixed inset-y-0 right-0 z-[85] flex w-full max-w-[600px] flex-col border-l border-white/[0.09] text-[var(--ls-t1)] shadow-[-40px_0_120px_-40px_rgba(0,0,0,.85)]" aria-label={form.id ? 'Editar producto' : 'Nuevo producto'}>
        {/* Cabecera */}
        <div className="flex items-center gap-3 border-b border-white/[0.07] px-5 py-4">
          {/^[A-Z0-9]{10}$/i.test(form.asin.trim()) ? <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-white p-0.5"><Foto asin={form.asin.trim()} lado={44} redondo={8} /></span> : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-[var(--ls-t3)]"><PackagePlus size={20} /></span>}
          <div className="min-w-0 flex-1">
            <div className="text-[16px] font-black">{form.id ? 'Editar producto' : 'Nuevo producto'}</div>
            <div className="truncate text-[12px] text-[var(--ls-t4)]" title={form.titulo || undefined}>{form.titulo || 'Sin título'}</div>
          </div>
          <button onClick={cancelar} className="grid h-8 w-8 place-items-center rounded-full text-[var(--ls-t3)] hover:bg-white/[0.08] hover:text-[var(--ls-t1)]" aria-label="Cerrar"><X size={16} /></button>
        </div>

        <div className="sin-barra flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {/* ACoS objetivo: lo único que se elige */}
          <section>
            <div className="flex items-end gap-4">
              <label className="block">
                <span className="mb-1 block text-[12px] font-semibold text-[var(--ls-t3)]">ACoS objetivo</span>
                <div className="flex items-baseline gap-1 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-2 focus-within:border-[#F26212]">
                  <input autoFocus={!!form.id} value={form.acosObjetivoPct} onChange={(e) => cambiar({ ...form, acosObjetivoPct: e.target.value })} inputMode="decimal" placeholder="25" aria-label="ACoS objetivo (%)" className="w-[90px] bg-transparent text-right text-[32px] font-black tabular-nums outline-none placeholder:text-[var(--ls-t4)]" />
                  <span className="text-[18px] font-bold text-[var(--ls-t3)]">%</span>
                </div>
              </label>
              <div className="min-w-0 flex-1 pb-1">
                <Regla equilibrio={m?.acosEquilibrioPct ?? null} objetivo={acos} />
                <p className="mt-1 text-[11.5px] leading-snug text-[var(--ls-t4)]">
                  {m && m.acosEquilibrioPct > 0 ? <>Tu equilibrio es <b className="text-[#4ADE80]">{pct(m.acosEquilibrioPct)}</b>: por encima de eso pierdes dinero con cada venta.</> : 'Es lo único que eliges tú: el motor optimiza para quedarse por debajo.'}
                </p>
              </div>
            </div>
            {malo && <p className="mt-2"><Estado tono="rojo">El objetivo está por encima del equilibrio</Estado></p>}
          </section>

          <section className="grid grid-cols-2 gap-3">
            {campo('asin', 'ASIN')}
            {campo('sku', 'SKU')}
          </section>

          {/* Datos de Amazon */}
          <section>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-black">Datos de Amazon</span>
              {amazon?.cargando && <span className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--ls-t3)]"><Loader2 size={12} className="animate-spin" />Leyendo precio y comisiones…</span>}
              <div className="ml-auto flex gap-1.5">
                <button type="button" disabled={!form.sku.trim() || amazon?.cargando === true} onClick={() => void traer(form)} className={cx(T.botonSec, 'disabled:opacity-40')}><RefreshCw size={13} className="mr-1.5" />Volver a leer</button>
                <button type="button" onClick={() => setAMano((x) => !x)} className={T.botonSec}>{aMano ? 'Ocultar' : 'Cambiar a mano'}</button>
              </div>
            </div>
            {amazon && !amazon.cargando && (amazon.error || amazon.datos?.aviso) && (
              <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[12px] text-[var(--ls-t2)]" style={{ boxShadow: 'inset 3px 0 0 var(--ls-e-ambar)' }}><CircleAlert size={14} className="mt-px shrink-0 text-[var(--ls-e-ambar)]" />{amazon.error ?? amazon.datos?.aviso}</div>
            )}
            {aMano ? (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {campo('precio', `Precio de venta (${mon})`, { numero: true })}
                {campo('ivaPct', 'IVA incluido (%)', { numero: true })}
                {campo('comisionPct', 'Comisión Amazon (%)', { numero: true })}
                {campo('tarifaFba', `Tarifa FBA (${mon})`, { numero: true })}
                {campo('otrosCostes', `Otros / ud. (${mon})`, { numero: true })}
                {campo('costeProducto', `Coste del producto (${mon})`, { numero: true, nota: 'Opcional: solo para ver tu equilibrio.' })}
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Dato etiqueta="Precio" valor={conValor(form.precio, ` ${mon}`)} f={fuente('precio')} cargando={amazon?.cargando} />
                <Dato etiqueta="IVA incluido" valor={conValor(form.ivaPct, ' %', 0)} f={fuente('iva')} cargando={amazon?.cargando} />
                <Dato etiqueta="Comisión" valor={conValor(form.comisionPct, ' %', 1)} f={fuente('tarifas')} cargando={amazon?.cargando} />
                <Dato etiqueta="Tarifa FBA" valor={conValor(form.tarifaFba, ` ${mon}`)} f={fuente('tarifas')} cargando={amazon?.cargando} />
                {num(form.otrosCostes) ? <Dato etiqueta="Otras tarifas" valor={conValor(form.otrosCostes, ` ${mon}`)} f={fuente('tarifas')} cargando={amazon?.cargando} /> : null}
                <Dato etiqueta="Coste del producto" valor={num(form.costeProducto) == null ? 'opcional' : conValor(form.costeProducto, ` ${mon}`)} f={num(form.costeProducto) == null ? null : fuente('coste') === 'erp' ? 'erp' : null} />
              </div>
            )}
          </section>

          {/* El margen, en vivo */}
          <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4">
            <Desglose {...valores} alto={12} />
            {m ? (
              <div className="mt-3 grid grid-cols-3 gap-2 text-[11.5px] text-[var(--ls-t4)]">
                <div>Sin IVA<div className="text-[15px] font-black tabular-nums text-[var(--ls-t1)]">{eur2(m.netoSinIva)}</div></div>
                <div>Comisión<div className="text-[15px] font-black tabular-nums text-[var(--ls-t1)]">{eur2(m.comision)}</div></div>
                <div>Margen antes de publicidad<div className="text-[15px] font-black tabular-nums" style={{ color: m.margen < 0 ? C.pierde : '#4ADE80' }}>{eur2(m.margen)}</div></div>
              </div>
            ) : (
              <p className="mt-2.5 text-[12px] text-[var(--ls-t4)]">Con el coste del producto (opcional, en «Cambiar a mano») te digo el margen y el ACoS de equilibrio.</p>
            )}
            {m && m.acosEquilibrioPct <= 0 && <p className="mt-2 text-[12px] font-semibold text-[#F87171]">ACoS de equilibrio 0 %: pierde dinero sin publicidad</p>}
          </section>

          <section>{campo('resumen', 'Nombre corto para las campañas', { nota: 'Sale solo del título. Va en «ASIN | SKU | RESUMEN | ESTRATEGIA».' })}</section>

          {/* Variantes */}
          <section>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[14px] font-black">Variantes</span>
              <button type="button" onClick={() => setEligiendo(true)} className={cx(T.botonSec, 'ml-auto')}><Plus size={13} className="mr-1" />Añadir variante</button>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[var(--ls-t4)]">Otros colores o tallas del mismo producto: se anuncian dentro de sus campañas, no llevan campañas propias.</p>
            {form.variantes.length > 0 && (
              <div className="mt-2.5 space-y-1.5">
                {form.variantes.map((v) => (
                  <div key={v.sku} className="flex items-center gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.03] py-1.5 pl-1.5 pr-1">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white p-0.5"><Foto asin={v.asin} lado={28} redondo={6} /></span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] text-[var(--ls-t2)]">{v.asin} · {v.sku}</span>
                    <button type="button" onClick={() => cambiar({ ...form, variantes: form.variantes.filter((x) => x.sku !== v.sku) })} title="Quitar de las variantes (no toca los anuncios que ya estén en Amazon)" aria-label={`Quitar ${v.sku}`} className="grid h-7 w-7 place-items-center rounded-full text-[var(--ls-t4)] hover:bg-white/[0.08] hover:text-[var(--ls-t1)]"><X size={13} /></button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.025] px-4 py-3">
            <Interruptor encendido={form.activo} cambiar={(x) => cambiar({ ...form, activo: x })} titulo={form.activo ? 'Activo' : 'Inactivo'} />
            <div><div className="text-[13.5px] font-bold">{form.activo ? 'Activo' : 'Inactivo'}</div><div className="text-[11.5px] text-[var(--ls-t4)]">Solo a los activos se les pueden crear campañas</div></div>
          </section>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-white/[0.07] px-5 py-3.5">
          <button type="button" onClick={cancelar} className={T.botonSec}>Cancelar</button>
          <button type="button" disabled={ocupado || amazon?.cargando === true} onClick={guardar} className={cx(T.boton, 'px-5 py-2.5 disabled:opacity-50')}>{ocupado ? <><Loader2 size={14} className="mr-2 animate-spin" />Guardando…</> : 'Guardar producto'}</button>
        </div>
      </motion.aside>
      <AnimatePresence>
        {eligiendo && (
          <Selector key="variante" encima perfilId={perfilId} moneda={moneda} titulo="Añadir una variante" cerrar={() => setEligiendo(false)}
            bloqueado={(p) => (p.asin.toUpperCase() === form.asin.trim().toUpperCase() || p.sku === form.sku.trim() ? 'Es este' : form.variantes.some((v) => v.sku === p.sku || v.asin === p.asin.toUpperCase()) ? 'Ya está' : null)}
            elegir={(p) => cambiar({ ...form, variantes: [...form.variantes, { asin: p.asin.toUpperCase(), sku: p.sku }] })} />
        )}
      </AnimatePresence>
    </>
  )
}

function Dato({ etiqueta, valor, f, cargando }: { etiqueta: string; valor: string; f: FuenteDeDato | null; cargando?: boolean }) {
  const color = f === 'falta' ? 'var(--ls-e-ambar)' : f === 'amazon' || f === 'guardado' ? '#4ADE80' : 'var(--ls-t4)'
  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5">
      <div className="text-[11px] font-semibold text-[var(--ls-t4)]">{etiqueta}</div>
      <div className={cx('text-[16px] font-black tabular-nums', cargando && 'animate-pulse text-[var(--ls-t3)]')}>{valor}</div>
      {f && <div className="mt-0.5 flex items-center gap-1 text-[10.5px]" style={{ color }}><i className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />{ETIQUETA_FUENTE[f]}</div>}
    </div>
  )
}

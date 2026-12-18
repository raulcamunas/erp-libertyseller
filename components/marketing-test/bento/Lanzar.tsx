'use client'

/**
 * LANZAR UN PRODUCTO, en baldosas. Hace exactamente lo mismo que la pantalla de antes (PestanaCrear), con las mismas llamadas y las mismas confirmaciones:
 *  1. Producto: se elige de los activos; arriba, lo que le falta a cada uno y «Crear lo que falta» con el presupuesto que ya gastan sus campañas.
 *  2. Presupuesto y puja: el total del producto (se reparte entre las 5 según el SOP) y la puja de partida (precio × ACoS objetivo × 10 %).
 *  3. Revisar y crear: la vista previa del servidor (lo que ya existe no se toca) y «Crear»: nacen en pausa y se activan al terminar (crear-estructura).
 *  4. Palabras y negativas (opcional): la propuesta del ERP y, si se suben, Cerebro y ASIN Grabber de Helium 10. Se aplica en las campañas ya creadas, con las
 *     negativas cruzadas para que no compitan entre ellas.
 * Abajo, Sponsored Brands y Display, con su formulario de siempre.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, Check, ChevronDown, CircleAlert, Clock3, FileSpreadsheet, ListChecks, Loader2, Megaphone, Minus, Plus, RotateCcw, Rocket, Search, Target } from 'lucide-react'
import type { EstructuraCreada, FichaDeCuenta, ProductoDeAds } from '@/lib/ads/cuenta'
import type { CampanaPlan } from '@/lib/ads/estructura'
import { PRESUPUESTO_MINIMO_CAMPANA, repartoDePresupuesto } from '@/lib/ads/estructura'
import type { FaltanDeProducto, ResultadoDeCampana } from '@/lib/ads/crear-estructura'
import { margenDeProducto, objetivosDesdeAcos, pujaBaseSugerida } from '@/lib/ads/margen'
import { leerCerebro, leerGrabber, type FilaCerebro, type FilaGrabber } from '@/lib/ads/helium10'
import { NOMBRE_DESTINO, type DestinoDeSemilla, type Semilla } from '@/lib/ads/semillas'
import type { ResultadoDeAplicar } from '@/lib/ads/semillas-servidor'
import { llamar } from '../llamar'
import { CrearBrandsDisplay } from '../CrearBrandsDisplay'
import { Foto, cx } from './comun'
import { DEGRADADO, Estado, Etiqueta, T } from './tema'
import { ROLES, ROL_COLOR, ROL_CORTO, ROL_QUE_HACE, eur, eur2, pct, simbolo, type Rol } from './datos'

type Fila = CampanaPlan & { yaExiste: boolean }
interface Vista { campanas: Fila[]; listaTruncada: boolean }
type Faltan = { productos: FaltanDeProducto[]; listaTruncada: boolean }

/** «20», «20,5» o «1.234,50» → número */
const leer = (s: string): number => {
  const t = s.trim()
  return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
}
const escribirNum = (n: number) => String(n).replace('.', ',')
const nombreRol = (r: string) => ROL_CORTO[r as Rol] ?? r
const PASOS = ['Producto', 'Presupuesto y puja', 'Revisar y crear', 'Palabras y negativas'] as const

export function Lanzar({ perfilId, moneda, irA, irAlta, alCambiar }: { perfilId: string; moneda: string | null; irA: (t: string) => void; irAlta: () => void; alCambiar: () => void }) {
  const [productos, setProductos] = useState<ProductoDeAds[] | null>(null)
  const [estructuras, setEstructuras] = useState<EstructuraCreada[]>([])
  const [ficha, setFicha] = useState<FichaDeCuenta | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [faltan, setFaltan] = useState<Faltan | null>(null)
  const [errorFaltan, setErrorFaltan] = useState<string | null>(null)

  const [paso, setPaso] = useState(0)
  const [productoId, setProductoId] = useState('')
  const [presupuesto, setPresupuesto] = useState('')
  const [puja, setPuja] = useState('')
  const [vista, setVista] = useState<Vista | null>(null)
  const [resultados, setResultados] = useState<ResultadoDeCampana[] | null>(null)
  const [ocupado, setOcupado] = useState<'vista' | 'crear' | null>(null)
  const [creandoFalta, setCreandoFalta] = useState<string | null>(null)
  const [otros, setOtros] = useState(false)
  // Al cambiar de paso se vuelve arriba (si no, el paso nuevo empieza a media pantalla, donde estaba el botón)
  const arriba = useRef<HTMLDivElement>(null)
  const primero = useRef(true)
  useEffect(() => {
    if (primero.current) { primero.current = false; return }
    const el = arriba.current
    if (el && el.getBoundingClientRect().top < 100) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [paso, resultados])

  const cargar = useCallback(async () => {
    try {
      const [p, f] = await Promise.all([
        llamar<{ productos: ProductoDeAds[]; estructuras: EstructuraCreada[] }>(`/api/ads/cuenta/productos?perfilId=${perfilId}&ligero=1`),
        llamar<{ ficha: FichaDeCuenta }>(`/api/ads/cuenta/ficha?perfilId=${perfilId}`),
      ])
      setProductos(p.productos)
      setEstructuras(p.estructuras)
      setFicha(f.ficha)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido cargar.')
    }
  }, [perfilId])
  const cargarFaltan = useCallback(async () => {
    try {
      setFaltan(await llamar<Faltan>('/api/ads/cuenta/estructura', { metodo: 'POST', cuerpo: { perfilId, accion: 'faltan' } }))
      setErrorFaltan(null)
    } catch (e) {
      setErrorFaltan(e instanceof Error ? e.message : 'No se ha podido comprobar qué falta.')
    }
  }, [perfilId])
  useEffect(() => { void cargar(); void cargarFaltan() }, [cargar, cargarFaltan])

  /** Después de escribir en Amazon: se vuelve a leer esta pantalla y el resto del módulo (campañas, inicio…) */
  const releer = async () => {
    alCambiar()
    await Promise.all([cargar(), cargarFaltan()])
  }

  /** Lo que se puede crear de un producto con un clic: tiene ya alguna campaña (de ahí sale el presupuesto) y se le puede calcular la puja base */
  function plan(f: FaltanDeProducto): { ok: true; presupuesto: number; puja: number } | { ok: false; motivo: string } {
    if (f.existentes.length === 0) return { ok: false, motivo: 'No tiene ninguna campaña: elígelo abajo y ponle presupuesto.' }
    if (f.presupuestoTotalSugerido == null) return { ok: false, motivo: 'Sus campañas no tienen presupuesto con el que calcular el de las nuevas: elígelo abajo.' }
    const p = productos?.find((x) => x.id === f.productoId)
    if (!p || !ficha) return { ok: false, motivo: 'Producto sin cargar.' }
    const o = objetivosDesdeAcos(p.precio, p.acosObjetivoPct, ficha.gastoSinVentaX)
    const pj = pujaBaseSugerida(p.precio, o?.acosObjetivoPct ?? null)
    if (pj == null) return { ok: false, motivo: 'Falta el precio o el ACoS objetivo del producto para calcular la puja.' }
    return { ok: true, presupuesto: f.presupuestoTotalSugerido, puja: pj }
  }

  async function crearLoQueFalta(lista: FaltanDeProducto[]) {
    const hacer = lista.map((f) => ({ f, p: plan(f) })).filter((x): x is { f: FaltanDeProducto; p: { ok: true; presupuesto: number; puja: number } } => x.p.ok && x.f.faltan.length > 0)
    if (hacer.length === 0) return
    if (faltan?.listaTruncada) { toast.error('La cuenta tiene tantas campañas que no se han visto todas: no se crea nada para no duplicar.'); return }
    const total = hacer.reduce((a, x) => a + x.f.faltan.length, 0)
    const detalle = hacer.map((x) => `· ${x.f.resumen} (${x.f.asin}): ${x.f.faltan.join(', ')}`).join('\n')
    if (!window.confirm(`Se van a crear ${total} campaña${total === 1 ? '' : 's'} ACTIVA${total === 1 ? '' : 'S'} en la cuenta de Amazon Ads del cliente:\n\n${detalle}\n\nEmpiezan a gastar en cuanto se crean. ¿Seguimos?`)) return
    setCreandoFalta(lista.length === 1 ? lista[0].productoId : 'todo')
    let bien = 0, mal = 0, enPausa = 0
    try {
      for (const { f, p } of hacer) {
        const r = await llamar<{ resultados: ResultadoDeCampana[] }>('/api/ads/cuenta/estructura', { metodo: 'POST', cuerpo: { perfilId, productoId: f.productoId, presupuestoDiario: p.presupuesto, pujaBase: p.puja, accion: 'crear' } })
        bien += r.resultados.filter((x) => x.estado === 'creada').length
        mal += r.resultados.filter((x) => x.estado === 'error').length
        enPausa += r.resultados.filter((x) => x.estado === 'creada' && x.activa === false).length
      }
      if (mal === 0 && enPausa === 0) toast.success(`${bien} campaña${bien === 1 ? '' : 's'} creada${bien === 1 ? '' : 's'} y activa${bien === 1 ? '' : 's'}.`)
      else if (mal === 0) toast.error(`${bien} creadas, pero ${enPausa} siguen en pausa porque no se han podido activar: actívalas desde Campañas.`)
      else toast.error(`${bien} creadas y ${mal} con error: mira el Log de cambios.`)
    } catch (e) {
      toast.error(`${e instanceof Error ? e.message : 'No se ha podido crear.'}${bien ? ` (ya se habían creado ${bien})` : ''}`)
    } finally {
      setCreandoFalta(null)
      await releer()
    }
  }

  const producto = productos?.find((p) => p.id === productoId) ?? null
  const margen = useMemo(() => (producto ? margenDeProducto(producto) : null), [producto])
  const objetivos = useMemo(() => (producto && ficha ? objetivosDesdeAcos(producto.precio, producto.acosObjetivoPct, ficha.gastoSinVentaX) : null), [producto, ficha])
  const sugerida = producto ? pujaBaseSugerida(producto.precio, objetivos?.acosObjetivoPct ?? null) : null
  const diag = producto ? faltan?.productos.find((f) => f.productoId === producto.id) ?? null : null

  function elegir(id: string) {
    setProductoId(id)
    setVista(null)
    setResultados(null)
    const p = productos?.find((x) => x.id === id)
    const o = p && ficha ? objetivosDesdeAcos(p.precio, p.acosObjetivoPct, ficha.gastoSinVentaX) : null
    const s = p ? pujaBaseSugerida(p.precio, o?.acosObjetivoPct ?? null) : null
    setPuja(s == null ? '' : escribirNum(s))
    // Si ya tiene campañas, el presupuesto de partida es el que ya gastan entre todas (el mismo que usa «Crear lo que falta»)
    const f = faltan?.productos.find((x) => x.productoId === id)
    if (f?.presupuestoTotalSugerido != null && !presupuesto) setPresupuesto(escribirNum(Math.round(f.presupuestoTotalSugerido)))
    setPaso(1)
  }

  const cuerpo = (accion: 'previsualizar' | 'crear') => ({ perfilId, productoId, presupuestoDiario: leer(presupuesto), pujaBase: leer(puja), accion })

  async function verVistaPrevia() {
    setOcupado('vista')
    setResultados(null)
    try {
      setVista(await llamar<Vista>('/api/ads/cuenta/estructura', { metodo: 'POST', cuerpo: cuerpo('previsualizar') }))
      setPaso(2)
    } catch (e) {
      setVista(null)
      toast.error(e instanceof Error ? e.message : 'No se ha podido preparar la vista previa.')
    } finally {
      setOcupado(null)
    }
  }

  async function crear() {
    if (!vista || !producto) return
    const nuevas = vista.campanas.filter((c) => !c.yaExiste)
    const total = nuevas.reduce((a, c) => a + c.presupuestoDiario, 0)
    const ok = window.confirm(
      `Se van a crear ${nuevas.length} campañas ACTIVAS en la cuenta de Amazon Ads del cliente para «${producto.resumen}» (${producto.asin}), con ${eur2(total)} de presupuesto diario entre todas.\n\nEmpiezan a gastar en cuanto se crean. ¿Seguimos?`
    )
    if (!ok) return
    setOcupado('crear')
    try {
      const r = await llamar<{ resultados: ResultadoDeCampana[] }>('/api/ads/cuenta/estructura', { metodo: 'POST', cuerpo: cuerpo('crear') })
      setResultados(r.resultados)
      const bien = r.resultados.filter((x) => x.estado === 'creada').length
      const mal = r.resultados.filter((x) => x.estado === 'error').length
      const enPausa = r.resultados.filter((x) => x.estado === 'creada' && x.activa === false).length
      if (mal === 0 && enPausa === 0) toast.success(`${bien} campañas creadas y activas.`)
      else if (mal === 0) toast.error(`${bien} creadas, pero ${enPausa} siguen en pausa porque no se han podido activar: mira el detalle.`)
      else toast.error(`${bien} creadas y ${mal} con error: mira el detalle.`)
      setVista(null)
      await releer()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido crear.')
    } finally {
      setOcupado(null)
    }
  }

  if (error) return <Aviso tono="rojo">{error}</Aviso>
  if (!productos || !ficha) return <Esqueleto />

  const activos = productos.filter((p) => p.activo)
  if (activos.length === 0) {
    return (
      <div className={cx(T.tarjeta, 'mx-auto max-w-[560px] p-10 text-center')}>
        <span className={cx('mx-auto grid h-14 w-14 place-items-center rounded-2xl text-[#FFFFFF]', DEGRADADO)}><Rocket size={26} /></span>
        <div className="mt-4 text-[20px] font-black">Primero hay que dar de alta un producto</div>
        <p className="mt-1 text-[13.5px] text-[var(--ls-t3)]">Las campañas se crean para un producto de la cuenta, con su ACoS objetivo puesto.</p>
        <button onClick={irAlta} className={cx(T.boton, 'mt-5')}>Ir a Costes y alta de productos<ArrowRight size={15} className="ml-2" /></button>
      </div>
    )
  }

  const hechas = producto ? estructuras.filter((e) => e.productoId === producto.id) : []
  const puedeVer = !!producto && leer(presupuesto) > 0 && leer(puja) > 0
  const puede = (i: number) => i === 0 || (i === 1 && !!producto) || (i === 2 && !!vista) || (i === 3 && !!producto && leer(puja) > 0)

  return (
    <div ref={arriba} className="scroll-mt-24 space-y-5 pb-10">
      {/* Cabecera con los pasos */}
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex items-center gap-3.5">
          <span className={cx('grid h-12 w-12 place-items-center rounded-2xl text-[#FFFFFF]', DEGRADADO)}><Rocket size={22} /></span>
          <div>
            <h1 className={T.titulo}>Lanzar un producto</h1>
            <p className="text-[13.5px] text-[var(--ls-t3)]">Las 5 campañas con la nomenclatura del SOP. Se montan en pausa y se activan solas al terminar.</p>
          </div>
        </div>
        <nav className="ml-auto flex flex-wrap gap-1 rounded-full border border-white/[0.07] bg-[rgba(16,18,21,.6)] p-1 backdrop-blur-xl" aria-label="Pasos">
          {PASOS.map((n, i) => {
            const hecho = paso > i && puede(i)
            return (
              <button key={n} disabled={!puede(i)} onClick={() => setPaso(i)} className={cx('flex items-center gap-2 rounded-full px-3 py-1.5 text-[12.5px] font-bold transition disabled:cursor-not-allowed', paso === i ? 'bg-white/[0.12] text-[var(--ls-t1)]' : hecho ? 'text-[var(--ls-e-verde)] hover:bg-white/[0.05]' : 'text-[var(--ls-t4)] enabled:hover:bg-white/[0.05] enabled:hover:text-[var(--ls-t2)]')}>
                <span className={cx('grid h-5 w-5 place-items-center rounded-full text-[10.5px]', paso === i ? 'bg-[#F26212] text-[#FFFFFF]' : 'bg-white/[0.06]')}>{hecho ? <Check size={11} strokeWidth={3} /> : i + 1}</span>
                {n}{i === 3 && <span className="font-medium text-[var(--ls-t4)]">· opcional</span>}
              </button>
            )
          })}
        </nav>
      </div>

      {!ficha.firmadaAt && (
        <Aviso tono="ambar">
          La ficha de cuenta <b>no está firmada</b>. Se pueden crear las campañas (nacen activas y empiezan a gastar), pero lo ideal es firmar antes los parámetros.{' '}
          <button className="font-semibold underline" onClick={() => irA('ficha')}>Ir a la ficha</button>
        </Aviso>
      )}

      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={paso} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}>
          {paso === 0 && (
            <div className="space-y-4">
              <QueFalta faltan={faltan} error={errorFaltan} plan={plan} productos={activos} creando={creandoFalta} crear={(l) => void crearLoQueFalta(l)} />
              <ElegirProducto productos={activos} faltan={faltan} sel={productoId} elegir={elegir} />
            </div>
          )}

          {paso === 1 && producto && (
            <div className="grid grid-cols-12 gap-4">
              <div className={cx(T.tarjeta, 'col-span-12 space-y-5 p-5 sm:p-6 xl:col-span-7')}>
                <CabeceraProducto p={producto} diag={diag} cambiar={() => setPaso(0)} />
                <Cantidad
                  etiqueta="Presupuesto diario del producto" nota={`Entre las 5 campañas · ≈ ${eur(leer(presupuesto) * 30.4)} al mes${ficha.presupuestoMensual ? ` · la ficha dice ${eur(ficha.presupuestoMensual)} al mes entre todos los productos` : ''}`}
                  valor={presupuesto} cambiar={(s) => { setPresupuesto(s); setVista(null) }} paso={1} min={ROLES.length * PRESUPUESTO_MINIMO_CAMPANA} max={Math.max(100, leer(presupuesto) || 0)} decimales={0} placeholder="20"
                />
                <Cantidad
                  etiqueta="Puja de partida" nota="Precio × ACoS objetivo × 10 % de conversión. Edítala: la conversión real se conoce después."
                  valor={puja} cambiar={(s) => { setPuja(s); setVista(null) }} paso={0.05} min={0.1} max={Math.max(3, leer(puja) || 0)} decimales={2} placeholder="0,80"
                  extra={sugerida != null && Math.abs(leer(puja) - sugerida) > 0.004 ? <button onClick={() => { setPuja(escribirNum(sugerida)); setVista(null) }} className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#FF8A3D] hover:underline"><RotateCcw size={12} />Volver a la sugerida ({eur2(sugerida)})</button> : null}
                />
                <Objetivos objetivos={objetivos} margen={margen} sinAcos={producto.acosObjetivoPct == null} irAlta={irAlta} />
                {hechas.length > 0 && <p className="text-[12px] text-[var(--ls-t4)]">Ya tiene {hechas.length} campaña{hechas.length === 1 ? '' : 's'} creada{hechas.length === 1 ? '' : 's'} desde el ERP: {hechas.map((h) => nombreRol(h.rol)).join(', ')}.</p>}
              </div>
              <div className="col-span-12 space-y-4 xl:col-span-5">
                <Reparto total={leer(presupuesto)} existentes={new Set((diag?.existentes ?? []).map((e) => e.rol))} />
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button onClick={() => setPaso(0)} className={T.botonSec}><ArrowLeft size={14} className="mr-1.5" />Otro producto</button>
                  <button disabled={!puedeVer || ocupado !== null} onClick={() => void verVistaPrevia()} className={cx(T.boton, 'px-5 py-2.5 text-[14px] disabled:cursor-not-allowed disabled:opacity-50')}>
                    {ocupado === 'vista' ? <><Loader2 size={15} className="mr-2 animate-spin" />Leyendo la cuenta…</> : <>Revisar lo que se crea<ArrowRight size={15} className="ml-2" /></>}
                  </button>
                </div>
              </div>
            </div>
          )}

          {paso === 2 && producto && (resultados ? (
            <Resultados resultados={resultados} p={producto} seguir={() => setPaso(3)} irA={irA} otro={() => { setResultados(null); setProductoId(''); setPaso(0) }} />
          ) : vista && (
            <Revisar vista={vista} p={producto} ocupado={ocupado} crear={() => void crear()} volver={() => setPaso(1)} saltar={() => setPaso(3)} />
          ))}

          {paso === 3 && producto && leer(puja) > 0 && (
            <div className="space-y-4">
              <div className={cx(T.tarjeta, 'p-5 sm:p-6')}>
                <CabeceraProducto p={producto} diag={diag} cambiar={() => setPaso(0)} />
              </div>
              <Semillas key={producto.id} perfilId={perfilId} productoId={producto.id} pujaBase={leer(puja)} moneda={moneda} alAplicar={alCambiar} />
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* Otros tipos: el formulario de siempre de Brands y Display */}
      <div className={cx(T.tarjeta, 'overflow-hidden')}>
        <button onClick={() => setOtros((x) => !x)} className="flex w-full items-center gap-3 px-5 py-4 text-left transition-colors hover:bg-white/[0.03]">
          <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-[#FF8A3D]"><Megaphone size={17} /></span>
          <div className="min-w-0 flex-1"><div className="text-[14.5px] font-black">Sponsored Brands y Display</div><div className="text-[12px] text-[var(--ls-t4)]">El banner con el logo arriba de los resultados, y volver a enseñar el producto a quien lo vio y no compró</div></div>
          <ChevronDown size={18} className={cx('shrink-0 text-[var(--ls-t3)] transition-transform', otros && 'rotate-180')} />
        </button>
        {otros && <div className="bento-real border-t border-white/[0.06] p-3 sm:p-5"><CrearBrandsDisplay perfilId={perfilId} productos={activos} moneda={moneda} productoInicial={productoId} /></div>}
      </div>
    </div>
  )
}

/* ================================================================ PIEZAS */
function Aviso({ tono, children }: { tono: 'rojo' | 'ambar' | 'verde'; children: ReactNode }) {
  const color = tono === 'rojo' ? 'var(--ls-e-rojo)' : tono === 'ambar' ? 'var(--ls-e-ambar)' : 'var(--ls-e-verde)'
  return (
    <div className={cx(T.tarjeta, 'flex items-start gap-3 px-4 py-3 text-[13px] text-[var(--ls-t2)]')} style={{ boxShadow: `inset 3px 0 0 ${color}` }}>
      {tono === 'verde' ? <Check size={16} className="mt-px shrink-0" style={{ color }} /> : <CircleAlert size={16} className="mt-px shrink-0" style={{ color }} />}
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function Esqueleto() {
  return (
    <div className="space-y-4">
      <div className="h-14 w-80 animate-pulse rounded-2xl bg-white/[0.04]" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-3">{Array.from({ length: 8 }, (_, i) => <div key={i} className={cx(T.tarjeta, 'h-[250px] animate-pulse')} />)}</div>
    </div>
  )
}

/** Las 5 rayitas de colores: las que tiene encendidas, las que le faltan en gris (y en blanco si aún no se sabe) */
function Rayas({ diag, alto = 4 }: { diag: FaltanDeProducto | null | undefined; alto?: number }) {
  const tiene = new Set((diag?.existentes ?? []).map((e) => e.rol))
  return (
    <div className="flex gap-[3px]">
      {ROLES.map((r) => <i key={r} title={`${ROL_CORTO[r]}: ${diag ? (tiene.has(r) ? 'la tiene' : 'le falta') : 'comprobando'}`} className={cx('flex-1 rounded-full', !diag && 'animate-pulse')} style={{ height: alto, background: diag && tiene.has(r) ? ROL_COLOR[r] : 'rgba(255,255,255,.08)' }} />)}
    </div>
  )
}

function textoDiag(diag: FaltanDeProducto | null | undefined) {
  if (!diag) return 'Comprobando sus campañas…'
  const n = ROLES.length - diag.faltan.length
  return n === ROLES.length ? 'Ya tiene las 5' : n === 0 ? 'Sin campañas' : `Tiene ${n} de 5`
}

/* ---------------------------------------------------------------- 1 · qué falta + elegir producto */
function QueFalta({ faltan, error, plan, productos, creando, crear }: {
  faltan: Faltan | null; error: string | null; plan: (f: FaltanDeProducto) => { ok: true; presupuesto: number; puja: number } | { ok: false; motivo: string }
  productos: ProductoDeAds[]; creando: string | null; crear: (l: FaltanDeProducto[]) => void
}) {
  if (error) return <p className="text-[12.5px] text-[var(--ls-t4)]">No se ha podido comprobar qué campañas faltan: {error}</p>
  if (!faltan) return null
  const conHueco = faltan.productos.filter((f) => f.faltan.length > 0)
  if (conHueco.length === 0) return <Aviso tono="verde">Todos los productos activos tienen las 5 campañas (Auto Radar, Amplia, Exacta Dominio, Exacta Estabilidad y Ataque ASIN).</Aviso>
  const listos = conHueco.filter((f) => plan(f).ok)
  const nListas = listos.reduce((a, f) => a + f.faltan.length, 0)
  return (
    <div className={cx(T.tarjeta, 'p-5')}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-[min(100%,280px)] flex-1">
          <div className="text-[15px] font-black">{conHueco.length} {conHueco.length === 1 ? 'producto no tiene' : 'productos no tienen'} las 5 campañas</div>
          <div className="text-[12.5px] text-[var(--ls-t3)]">Se reconocen las que ya tiene aunque se llamen de otra forma. Las que se crean aquí usan el presupuesto que ya gastan las suyas y nacen activas.</div>
        </div>
        {listos.length > 1 && (
          <button disabled={creando !== null} onClick={() => crear(listos)} className={cx(T.boton, 'disabled:opacity-50')}>
            {creando === 'todo' ? <><Loader2 size={14} className="mr-2 animate-spin" />Creando…</> : <>Crear todo lo que falta · {nListas} en {listos.length} productos</>}
          </button>
        )}
      </div>
      <div className="mt-4 grid gap-2 md:grid-cols-2">
        {conHueco.map((f) => {
          const pl = plan(f)
          const p = productos.find((x) => x.id === f.productoId)
          return (
            <div key={f.productoId} className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white p-0.5"><Foto asin={f.asin} lado={40} redondo={8} /></span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13.5px] font-bold">{p ? nombreBonito(p.resumen) : f.resumen}</div>
                <div className="mt-1 flex flex-wrap gap-1">{f.faltan.map((r) => <Etiqueta key={r} color={ROL_COLOR[r as Rol]}>{nombreRol(r)}</Etiqueta>)}</div>
                {!pl.ok && <div className="mt-1 text-[11.5px] text-[var(--ls-t4)]">{pl.motivo}</div>}
              </div>
              {pl.ok && (
                <button disabled={creando !== null} onClick={() => crear([f])} className={cx(T.botonSec, 'shrink-0 disabled:opacity-50')} title={`Con ${eur2(pl.presupuesto)} al día para la estructura entera y puja de ${eur2(pl.puja)}`}>
                  {creando === f.productoId ? <Loader2 size={13} className="animate-spin" /> : f.faltan.length === 1 ? 'Crear la que falta' : `Crear las ${f.faltan.length}`}
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** «DIOS HITLER GANDHI» → «Dios Hitler Gandhi» (el resumen va en mayúsculas para la nomenclatura) */
const nombreBonito = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase())

function ElegirProducto({ productos, faltan, sel, elegir }: { productos: ProductoDeAds[]; faltan: Faltan | null; sel: string; elegir: (id: string) => void }) {
  const [q, setQ] = useState('')
  const lista = productos.filter((p) => !q || `${p.resumen} ${p.titulo ?? ''} ${p.asin} ${p.sku}`.toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="text-[15px] font-black">¿Qué producto lanzamos?</div>
        <div className="relative ml-auto w-full sm:w-[280px]"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ls-t4)]" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, ASIN o SKU" className={cx(T.input, 'h-9 w-full rounded-full pl-8')} /></div>
      </div>
      {lista.length === 0 ? <p className="text-[13px] text-[var(--ls-t4)]">Ningún producto coincide con «{q}».</p> : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] sm:gap-3">
          {lista.map((p, i) => {
            const diag = faltan?.productos.find((f) => f.productoId === p.id)
            const elegido = sel === p.id
            return (
              <motion.button key={p.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }} whileHover={{ y: -4 }} onClick={() => elegir(p.id)}
                className={cx(T.tarjeta, 'relative min-w-0 p-2.5 text-left', elegido && 'ring-2 ring-[#F26212]')}>
                <div className="grid aspect-[4/3] place-items-center rounded-[18px] bg-white"><Foto asin={p.asin} lado={130} redondo={0} /></div>
                {elegido && <span className="absolute right-4 top-4 grid h-6 w-6 place-items-center rounded-full bg-[#F26212] text-[#FFFFFF]"><Check size={13} strokeWidth={3} /></span>}
                <div className="mt-2.5 truncate px-1 text-[13.5px] font-black" title={p.titulo ?? p.resumen}>{nombreBonito(p.resumen)}</div>
                <div className="truncate px-1 text-[11px] text-[var(--ls-t4)]">{p.asin} · {eur2(p.precio)}</div>
                <div className="mt-2 px-1"><Rayas diag={faltan ? diag ?? null : undefined} /></div>
                <div className="mt-1.5 flex items-center justify-between gap-2 px-1 text-[11px]">
                  <span className="text-[var(--ls-t3)]">{faltan ? textoDiag(diag) : 'Comprobando…'}</span>
                  {p.acosObjetivoPct == null ? <Estado tono="ambar" className="text-[11px]">sin ACoS obj.</Estado> : <span className="text-[var(--ls-t4)]">ACoS {pct(p.acosObjetivoPct, 0)}</span>}
                </div>
              </motion.button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- 2 · presupuesto y puja */
function CabeceraProducto({ p, diag, cambiar }: { p: ProductoDeAds; diag: FaltanDeProducto | null; cambiar: () => void }) {
  return (
    <div className="flex items-center gap-4">
      <span className="grid h-[68px] w-[68px] shrink-0 place-items-center rounded-2xl bg-white p-1"><Foto asin={p.asin} lado={60} redondo={10} /></span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[19px] font-black tracking-tight" title={p.titulo ?? undefined}>{nombreBonito(p.resumen)}</div>
        <div className="truncate text-[12px] text-[var(--ls-t4)]">{p.asin} · {p.sku} · {eur2(p.precio)}{p.variantes?.length ? ` · +${p.variantes.length} variantes` : ''}</div>
        <div className="mt-2 flex max-w-[260px] items-center gap-2"><div className="flex-1"><Rayas diag={diag} alto={5} /></div><span className="shrink-0 text-[11px] text-[var(--ls-t3)]">{textoDiag(diag)}</span></div>
      </div>
      <button onClick={cambiar} className={cx(T.botonSec, 'shrink-0')}>Cambiar</button>
    </div>
  )
}

/** Un número grande con − y +, el deslizador debajo y su nota */
function Cantidad({ etiqueta, nota, valor, cambiar, paso, min, max, decimales, placeholder, extra }: {
  etiqueta: string; nota: string; valor: string; cambiar: (s: string) => void; paso: number; min: number; max: number; decimales: number; placeholder: string; extra?: ReactNode
}) {
  const n = leer(valor)
  const valido = Number.isFinite(n) && n > 0
  const mover = (d: number) => {
    const base = valido ? n : min
    const x = Math.max(min, Math.round((base + d * paso) * 100) / 100)
    cambiar(escribirNum(Number(x.toFixed(decimales))))
  }
  const p = valido ? Math.min(100, Math.max(0, ((n - min) / (max - min)) * 100)) : 0
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-[var(--ls-t2)]">{etiqueta}</span>
        {extra}
      </div>
      <div className="mt-2 flex items-center gap-3">
        <div className="inline-flex items-center rounded-2xl border border-white/10 bg-white/[0.04] focus-within:border-[#F26212]">
          <button type="button" onClick={() => mover(-1)} className="grid h-12 w-11 place-items-center text-[var(--ls-t3)] hover:text-[var(--ls-t1)]" aria-label="Menos"><Minus size={16} /></button>
          <input inputMode="decimal" value={valor} onChange={(e) => cambiar(e.target.value)} placeholder={placeholder} aria-label={etiqueta} className="w-[110px] bg-transparent text-center text-[26px] font-black tabular-nums text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)]" />
          <span className="pr-1 text-[14px] font-semibold text-[var(--ls-t4)]">{simbolo()}</span>
          <button type="button" onClick={() => mover(1)} className="grid h-12 w-11 place-items-center text-[var(--ls-t3)] hover:text-[var(--ls-t1)]" aria-label="Más"><Plus size={16} /></button>
        </div>
        <input type="range" min={min} max={max} step={paso} value={valido ? Math.min(max, n) : min} onChange={(e) => cambiar(escribirNum(Number(Number(e.target.value).toFixed(decimales))))} aria-label={`${etiqueta} (deslizador)`}
          className="deslizador min-w-0 flex-1" style={{ ['--p' as string]: `${p}%`, ['--c' as string]: '#F26212' }} />
      </div>
      <p className="mt-1.5 text-[11.5px] text-[var(--ls-t4)]">{nota}</p>
    </div>
  )
}

function Objetivos({ objetivos, margen, sinAcos, irAlta }: { objetivos: ReturnType<typeof objetivosDesdeAcos>; margen: ReturnType<typeof margenDeProducto>; sinAcos: boolean; irAlta: () => void }) {
  if (!objetivos) {
    return sinAcos ? (
      <Aviso tono="ambar">Este producto no tiene <b>ACoS objetivo</b>: se pueden crear las campañas igualmente, pero el agente no le propondrá nada hasta que lo fijes. <button className="font-semibold underline" onClick={irAlta}>Ponerlo</button></Aviso>
    ) : <p className="text-[12.5px] text-[var(--ls-t4)]">Falta el precio del producto para calcular su CPA objetivo.</p>
  }
  const pasa = margen && margen.acosEquilibrioPct > 0 && objetivos.acosObjetivoPct > margen.acosEquilibrioPct
  const datos: Array<[string, string, string?]> = [
    ['ACoS objetivo', pct(objetivos.acosObjetivoPct)],
    ['CPA objetivo', eur2(objetivos.cpaObjetivo), 'lo que puede costar una venta'],
    ['Sin venta, se corta en', eur2(objetivos.gastoMaximoSinVenta), 'gasto antes de negativizar'],
    ['Equilibrio', margen && margen.acosEquilibrioPct > 0 ? pct(margen.acosEquilibrioPct) : '—', margen ? 'por encima pierde dinero' : 'falta el coste'],
  ]
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {datos.map(([k, v, s]) => (
          <div key={k} className="rounded-2xl border border-white/[0.06] bg-white/[0.03] px-3 py-2.5">
            <div className="text-[11px] font-semibold text-[var(--ls-t4)]">{k}</div>
            <div className="text-[17px] font-black tabular-nums">{v}</div>
            {s && <div className="text-[10.5px] text-[var(--ls-t4)]">{s}</div>}
          </div>
        ))}
      </div>
      {pasa && <p className="mt-2 flex items-start gap-1.5 text-[12.5px] font-semibold text-[#E0B341]"><Clock3 size={13} strokeWidth={2.4} className="mt-[2px] shrink-0" />El objetivo está por encima del equilibrio: cada venta con ese ACoS pierde dinero</p>}
    </div>
  )
}

/** El reparto del presupuesto entre las 5, en vivo (lib/ads/estructura: el mismo cálculo que usa el servidor) */
function Reparto({ total, existentes }: { total: number; existentes: Set<string> }) {
  const filas = Number.isFinite(total) && total > 0 ? repartoDePresupuesto(total, ROLES) : null
  return (
    <div className={cx(T.tarjeta, 'p-5')}>
      <div className="flex items-baseline justify-between gap-2"><span className="text-[14.5px] font-black">Cómo se reparte</span><span className="text-[11.5px] text-[var(--ls-t4)]">SOP · mínimo {eur(PRESUPUESTO_MINIMO_CAMPANA)} por campaña</span></div>
      {!filas ? (
        <p className="mt-3 text-[12.5px] text-[var(--ls-t4)]">Pon al menos {eur(ROLES.length * PRESUPUESTO_MINIMO_CAMPANA)} al día: Amazon pide {eur(PRESUPUESTO_MINIMO_CAMPANA)} por campaña.</p>
      ) : (
        <>
          <div className="mt-3 flex h-9 gap-[2px] overflow-hidden rounded-xl">
            {filas.map((f) => (
              <motion.div key={f.rol} layout className="flex min-w-0 items-center justify-center overflow-hidden text-[11px] font-bold text-[var(--sobre-rol)]" style={{ background: ROL_COLOR[f.rol], flexGrow: f.presupuesto, flexBasis: 0, opacity: existentes.has(f.rol) ? 0.3 : 1 }} transition={{ type: 'spring', stiffness: 260, damping: 30 }}>
                {f.presupuesto / total > 0.12 && eur(f.presupuesto, f.presupuesto < 10 ? 2 : 0)}
              </motion.div>
            ))}
          </div>
          <div className="mt-4 space-y-2.5">
            {filas.map((f) => (
              <div key={f.rol} className="flex items-center gap-3">
                <i className="h-8 w-1 shrink-0 rounded-full" style={{ background: ROL_COLOR[f.rol], opacity: existentes.has(f.rol) ? 0.35 : 1 }} />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-bold">{ROL_CORTO[f.rol]}{existentes.has(f.rol) && <span className="ml-1.5 text-[11px] font-medium text-[var(--ls-t4)]">ya la tiene: no se toca</span>}</div>
                  <div className="truncate text-[11.5px] text-[var(--ls-t4)]">{ROL_QUE_HACE[f.rol]}</div>
                </div>
                <div className="text-right"><div className="text-[13.5px] font-black tabular-nums">{eur2(f.presupuesto)}</div><div className="text-[10.5px] text-[var(--ls-t4)]">{pct(f.pct, 0)}</div></div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- 3 · revisar y crear */
function Revisar({ vista, p, ocupado, crear, volver, saltar }: { vista: Vista; p: ProductoDeAds; ocupado: 'vista' | 'crear' | null; crear: () => void; volver: () => void; saltar: () => void }) {
  const nuevas = vista.campanas.filter((c) => !c.yaExiste)
  const total = nuevas.reduce((a, c) => a + c.presupuestoDiario, 0)
  const todas = nuevas.length === 0
  return (
    <div className="space-y-4">
      {vista.listaTruncada && <Aviso tono="ambar">La cuenta tiene tantas campañas que no se han podido ver todas: puede que alguna de estas ya exista. No se podrá crear hasta revisarlo.</Aviso>}
      <div className={cx(T.tarjeta, 'p-5 sm:p-6')}>
        <div className="flex flex-wrap items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white p-1"><Foto asin={p.asin} lado={50} redondo={8} /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[19px] font-black tracking-tight">{todas ? `${nombreBonito(p.resumen)} ya tiene las 5` : `${nuevas.length} campaña${nuevas.length === 1 ? '' : 's'} para ${nombreBonito(p.resumen)}`}</div>
            <div className="text-[12.5px] text-[var(--ls-t3)]">{todas ? 'No hay nada que crear: sigue con las palabras y negativas.' : `${eur2(total)} al día entre las nuevas · las que ya existen no se tocan`}</div>
          </div>
        </div>
        <div className="mt-5 flex h-3 gap-[2px] overflow-hidden rounded-full">
          {vista.campanas.map((c) => <i key={c.rol} className="block h-full" style={{ flexGrow: c.presupuestoDiario, flexBasis: 0, background: ROL_COLOR[c.rol as Rol], opacity: c.yaExiste ? 0.22 : 1 }} />)}
        </div>
        <div className="mt-5 grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {vista.campanas.map((c, i) => (
            <motion.div key={c.rol} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className={cx('relative overflow-hidden rounded-2xl border p-4', c.yaExiste ? 'border-dashed border-white/[0.1] bg-transparent' : 'border-white/[0.07] bg-white/[0.03]')}>
              <i className="absolute inset-y-0 left-0 w-[3px]" style={{ background: ROL_COLOR[c.rol as Rol], opacity: c.yaExiste ? 0.35 : 1 }} />
              <div className="flex items-center gap-2">
                <span className="text-[14.5px] font-black" style={{ color: c.yaExiste ? 'var(--ls-t3)' : ROL_COLOR[c.rol as Rol] }}>{nombreRol(c.rol)}</span>
                <span className="text-[11px] text-[var(--ls-t4)]">{c.targetingType === 'AUTO' ? 'automática' : 'manual'}</span>
                <span className={cx('ml-auto text-[11.5px] font-bold', c.yaExiste ? 'text-[var(--ls-t4)]' : 'text-[var(--ls-e-verde)]')}>{c.yaExiste ? 'Ya existe' : 'Se crea'}</span>
              </div>
              <div className="mt-1 text-[12px] leading-snug text-[var(--ls-t3)]">{c.nota}</div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-[11px] text-[var(--ls-t4)]">
                <div>Presupuesto<div className="text-[14px] font-black tabular-nums text-[var(--ls-t1)]">{eur2(c.presupuestoDiario)}</div><div>{pct(c.repartoPct, 0)}</div></div>
                <div>Puja<div className="text-[14px] font-black tabular-nums text-[var(--ls-t1)]">{eur2(c.pujaBase)}</div><div>grupo «{c.grupo}»</div></div>
                <div>Arriba de la búsqueda<div className="text-[14px] font-black tabular-nums text-[var(--ls-t1)]">+{c.topBusquedasPct} %</div><div>solo bajar</div></div>
              </div>
              <div className="mt-3 truncate font-mono text-[10.5px] text-[var(--ls-t4)]" title={c.nombre}>{c.nombre}</div>
            </motion.div>
          ))}
        </div>
        <p className="mt-4 text-[11.5px] text-[var(--ls-t4)]">Puja dinámica «solo reducir» en todas. Cada campaña lleva su grupo de anuncios con el producto; la automática, además, sus grupos de segmentación. Las keywords, los ASIN rivales y las negativas se cargan en el paso siguiente.</p>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <button onClick={volver} className={T.botonSec}><ArrowLeft size={14} className="mr-1.5" />Cambiar presupuesto o puja</button>
        {todas ? (
          <button onClick={saltar} className={cx(T.boton, 'px-5 py-2.5 text-[14px]')}>Palabras y negativas<ArrowRight size={15} className="ml-2" /></button>
        ) : (
          <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }} disabled={ocupado !== null || vista.listaTruncada} onClick={crear} className={cx('inline-flex items-center gap-2.5 rounded-full px-7 py-3 text-[15px] font-black text-[#FFFFFF] disabled:cursor-not-allowed disabled:opacity-50', DEGRADADO)} style={{ boxShadow: '0 18px 44px -16px rgba(242,98,18,.9)' }}>
            {ocupado === 'crear' ? <><Loader2 size={18} className="animate-spin" />Creando en Amazon…</> : <><Rocket size={18} />Crear {nuevas.length} campaña{nuevas.length === 1 ? '' : 's'} activa{nuevas.length === 1 ? '' : 's'}</>}
          </motion.button>
        )}
      </div>
    </div>
  )
}

function Resultados({ resultados, p, seguir, irA, otro }: { resultados: ResultadoDeCampana[]; p: ProductoDeAds; seguir: () => void; irA: (t: string) => void; otro: () => void }) {
  const bien = resultados.filter((r) => r.estado === 'creada' && r.activa !== false).length
  const pausa = resultados.filter((r) => r.estado === 'creada' && r.activa === false).length
  const mal = resultados.filter((r) => r.estado === 'error').length
  const todoBien = mal === 0 && pausa === 0
  return (
    <div className={cx(T.tarjeta, 'mx-auto max-w-[760px] p-6 sm:p-8')}>
      <div className="text-center">
        <motion.span initial={{ scale: 0.5, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className={cx('mx-auto grid h-16 w-16 place-items-center rounded-3xl text-[#FFFFFF]', todoBien ? 'bg-[#22A55B]' : DEGRADADO)}>
          {todoBien ? <Check size={30} strokeWidth={3} /> : <CircleAlert size={28} />}
        </motion.span>
        <div className="mt-4 text-[22px] font-black">{todoBien ? 'Campañas en marcha' : mal ? 'Se ha creado una parte' : 'Creadas, alguna en pausa'}</div>
        <div className="mt-1 text-[13.5px] text-[var(--ls-t3)]">{bien} activa{bien === 1 ? '' : 's'}{pausa ? ` · ${pausa} en pausa` : ''}{mal ? ` · ${mal} con error` : ''} para {nombreBonito(p.resumen)}. El agente empieza a vigilarlas en su próxima pasada.</div>
      </div>
      <div className="mt-6 space-y-1.5">
        {resultados.map((r) => {
          const color = r.estado === 'error' ? 'var(--ls-e-rojo)' : r.estado === 'creada' ? (r.activa === false ? 'var(--ls-e-ambar)' : 'var(--ls-e-verde)') : 'var(--ls-t4)'
          return (
            <div key={r.rol} className="flex items-start gap-3 rounded-xl px-3 py-2 hover:bg-white/[0.03]">
              <i className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: ROL_COLOR[r.rol as Rol] }} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-semibold">{r.nombre}</div>
                <div className="text-[12px]" style={{ color }}>{r.estado === 'creada' ? (r.activa === false ? r.error ?? 'Creada, pero sigue en pausa.' : 'Creada y activa.') : r.estado === 'ya-existia' ? 'Ya existía: no se ha tocado.' : r.error}</div>
                {r.avisos?.map((a, i) => <div key={i} className="text-[11.5px] text-[var(--ls-t4)]">{a}</div>)}
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button onClick={seguir} className={cx(T.boton, 'px-5 py-2.5')}>Siguiente: palabras y negativas<ArrowRight size={15} className="ml-2" /></button>
        <button onClick={() => irA('campanas')} className={T.botonSec}>Ver las campañas</button>
        <button onClick={() => irA('log')} className={T.botonSec}>Ver el log</button>
        <button onClick={otro} className={T.botonSec}>Lanzar otro</button>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- 4 · palabras, productos a atacar y negativas */
const ORDEN: DestinoDeSemilla[] = ['exacta', 'frase', 'asin', 'negativa', 'negativa-asin']
const FUENTE: Record<Semilla['fuente'], string> = { terminos: 'Tus términos', busquedas: 'Brand Analytics', competencia: 'Competencia', cerebro: 'Cerebro', grabber: 'ASIN Grabber' }
const COLOR_DESTINO: Record<DestinoDeSemilla, string> = { exacta: 'var(--rol-dominio)', frase: 'var(--rol-amplia)', asin: 'var(--rol-ataque)', negativa: 'var(--ls-e-rojo)', 'negativa-asin': 'var(--ls-e-rojo)' }

/**
 * La misma lógica que PanelDeSemillas (que sigue en la vista clásica): el ERP propone con los términos de búsqueda y Brand Analytics; el Cerebro lo clasifica la IA leyendo la ficha y el
 * ASIN Grabber dice a qué competencia atacar. Se desmarca lo que no convenza y se aplica en las campañas del producto.
 */
function Semillas({ perfilId, productoId, pujaBase, moneda, alAplicar }: { perfilId: string; productoId: string; pujaBase: number; moneda: string | null; alAplicar: () => void }) {
  const [cerebro, setCerebro] = useState<{ nombre: string; filas: FilaCerebro[] } | null>(null)
  const [grabber, setGrabber] = useState<{ nombre: string; filas: FilaGrabber[] } | null>(null)
  const [propuesta, setPropuesta] = useState<{ semillas: Semilla[]; fuentes: Array<{ fuente: string; estado: string; detalle: string }> } | null>(null)
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set())
  const [ocupado, setOcupado] = useState<'proponer' | 'aplicar' | null>(null)
  const [resultado, setResultado] = useState<ResultadoDeAplicar | null>(null)

  async function subir(f: File | undefined, cual: 'cerebro' | 'grabber') {
    if (!f) return
    const texto = await f.text()
    const r = cual === 'cerebro' ? leerCerebro(texto) : leerGrabber(texto)
    if (!r.ok) return toast.error(r.error)
    if (cual === 'cerebro') setCerebro({ nombre: f.name, filas: r.filas as FilaCerebro[] })
    else setGrabber({ nombre: f.name, filas: r.filas as FilaGrabber[] })
    setPropuesta(null)
    toast.success(`${f.name}: ${r.filas.length} ${cual === 'cerebro' ? 'keywords' : 'productos'} leídos.`)
  }

  async function proponer() {
    setOcupado('proponer')
    setResultado(null)
    try {
      const r = await llamar<{ semillas: Semilla[]; fuentes: Array<{ fuente: string; estado: string; detalle: string }> }>('/api/ads/cuenta/semillas', {
        metodo: 'POST',
        cuerpo: { perfilId, productoId, accion: 'proponer', pujaBase, cerebro: cerebro?.filas, ficheroCerebro: cerebro?.nombre, grabber: grabber?.filas },
      })
      setPropuesta(r)
      setMarcadas(new Set(r.semillas.map((s) => s.id)))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido preparar la propuesta.')
    } finally {
      setOcupado(null)
    }
  }

  const elegidas = useMemo(() => (propuesta?.semillas ?? []).filter((s) => marcadas.has(s.id)), [propuesta, marcadas])

  async function aplicar() {
    if (elegidas.length === 0) return
    const n = (d: DestinoDeSemilla) => elegidas.filter((s) => s.destino === d).length
    const ok = window.confirm(
      `Se van a crear en la cuenta de Amazon Ads del cliente: ${n('exacta')} exactas, ${n('frase')} de frase, ${n('asin')} productos a atacar, ${n('negativa')} negativas y ${n('negativa-asin')} productos excluidos, en las campañas de este producto.\n\nSi las campañas están pausadas, no gastan hasta que las actives. ¿Seguimos?`
    )
    if (!ok) return
    setOcupado('aplicar')
    try {
      const r = await llamar<ResultadoDeAplicar>('/api/ads/cuenta/semillas', { metodo: 'POST', cuerpo: { perfilId, productoId, accion: 'aplicar', semillas: elegidas } })
      setResultado(r)
      alAplicar()
      if (r.fallos.length === 0) toast.success(`${r.hechas} cambios hechos en Amazon${r.pendientes ? `; faltan ${r.pendientes}: vuelve a aplicar` : ''}.`)
      else toast.error(`${r.hechas} hechos y ${r.fallos.length} con error: mira el detalle.`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido aplicar.')
    } finally {
      setOcupado(null)
    }
  }

  const alternar = (id: string) => setMarcadas((m) => { const x = new Set(m); if (x.has(id)) x.delete(id); else x.add(id); return x })
  const alternarGrupo = (d: DestinoDeSemilla, si: boolean) => setMarcadas((m) => { const x = new Set(m); for (const s of propuesta?.semillas ?? []) { if (s.destino !== d) continue; if (si) x.add(s.id); else x.delete(s.id) } return x })

  return (
    <div className="space-y-4">
      <div className={cx(T.tarjeta, 'p-5 sm:p-6')}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[16px] font-black">Con qué arrancan las campañas</span>
          <span className="text-[12px] text-[var(--ls-t4)]">Helium 10 es opcional</span>
        </div>
        <p className="mt-1 max-w-[880px] text-[12.5px] leading-relaxed text-[var(--ls-t3)]">El ERP propone con tus términos de búsqueda y con Brand Analytics. Si subes el Cerebro, la IA lo clasifica leyendo la ficha (y se guarda también para SEO); el ASIN Grabber dice a qué competencia atacar. Lo que las campañas ya tienen no se vuelve a proponer.</p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <Subir icono={FileSpreadsheet} nombre="Cerebro" detalle="Las búsquedas de tu producto y de la competencia" hecho={cerebro ? `${cerebro.filas.length} keywords · ${cerebro.nombre}` : null} subir={(f) => void subir(f, 'cerebro')} />
          <Subir icono={Target} nombre="ASIN Grabber" detalle="Los productos rivales de la primera página" hecho={grabber ? `${grabber.filas.length} productos · ${grabber.nombre}` : null} subir={(f) => void subir(f, 'grabber')} />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button disabled={ocupado !== null} onClick={() => void proponer()} className={cx(T.boton, 'px-5 py-2.5 disabled:opacity-60')}>
            {ocupado === 'proponer' ? <><Loader2 size={15} className="mr-2 animate-spin" />{cerebro ? 'Leyendo y clasificando (hasta un minuto)…' : 'Leyendo la cuenta…'}</> : <><ListChecks size={15} className="mr-2" />{propuesta ? 'Volver a proponer' : 'Proponer'}</>}
          </button>
          <span className="text-[12px] text-[var(--ls-t4)]">Puja de partida {eur2(pujaBase)}{moneda && moneda !== 'EUR' ? ` ${moneda}` : ''} (la del Cerebro, si la trae)</span>
        </div>
        {propuesta && (
          <div className="mt-4 space-y-1">
            {propuesta.fuentes.map((f) => (
              <div key={f.fuente} className="flex items-start gap-2 text-[12px] text-[var(--ls-t3)]">
                <i className="mt-[5px] h-2 w-2 shrink-0 rounded-full" style={{ background: f.estado === 'ok' ? 'var(--ls-e-verde)' : f.estado === 'error' ? 'var(--ls-e-rojo)' : 'var(--ls-e-ambar)' }} />
                <span><b className="text-[var(--ls-t2)]">{f.fuente}</b> · {f.detalle}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {propuesta && (propuesta.semillas.length === 0 ? (
        <Aviso tono="ambar">No sale nada con los datos que hay. Para un producto nuevo, sube el Cerebro y el ASIN Grabber de Helium 10.</Aviso>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {ORDEN.map((d) => {
              const xs = propuesta.semillas.filter((s) => s.destino === d)
              if (xs.length === 0) return null
              const marc = xs.filter((s) => marcadas.has(s.id)).length
              return (
                <div key={d} className={cx(T.tarjeta, 'overflow-hidden')}>
                  <div className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3">
                    <Casilla marcada={marc === xs.length} media={marc > 0 && marc < xs.length} cambiar={(si) => alternarGrupo(d, si)} etiqueta={`Marcar todas: ${NOMBRE_DESTINO[d].titulo}`} />
                    <i className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COLOR_DESTINO[d] }} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-black">{NOMBRE_DESTINO[d].titulo} <span className="font-semibold text-[var(--ls-t4)]">{marc} de {xs.length}</span></div>
                      <div className="truncate text-[11px] text-[var(--ls-t4)]" title={NOMBRE_DESTINO[d].donde}>Van a {NOMBRE_DESTINO[d].donde}</div>
                    </div>
                  </div>
                  <div className="sin-barra max-h-[340px] overflow-y-auto py-1">
                    {xs.map((s) => (
                      <label key={s.id} className={cx('flex cursor-pointer items-start gap-3 px-4 py-1.5 transition-colors hover:bg-white/[0.03]', !marcadas.has(s.id) && 'opacity-50')}>
                        <Casilla marcada={marcadas.has(s.id)} cambiar={() => alternar(s.id)} etiqueta={s.texto} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-semibold">{d === 'asin' || d === 'negativa-asin' ? s.texto.toUpperCase() : s.texto}</div>
                          <div className="truncate text-[11px] text-[var(--ls-t4)]">{FUENTE[s.fuente]} · {s.motivo}</div>
                        </div>
                        {s.puja != null && <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[var(--ls-t3)]">{eur2(s.puja)}</span>}
                      </label>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
          <div className={cx(T.tarjeta, 'flex flex-wrap items-center gap-3 px-5 py-4')}>
            <div className="min-w-0 flex-1 text-[12px] text-[var(--ls-t4)]">Cada frase se excluye en la automática, y cada exacta en la automática y la amplia, para que no compitan entre ellas. Todo queda en el log.</div>
            <button disabled={ocupado !== null || elegidas.length === 0} onClick={() => void aplicar()} className={cx(T.boton, 'px-5 py-2.5 disabled:opacity-50')}>
              {ocupado === 'aplicar' ? <><Loader2 size={15} className="mr-2 animate-spin" />Aplicando en Amazon…</> : `Aplicar ${elegidas.length} en las campañas del producto`}
            </button>
          </div>
        </>
      ))}

      {resultado && (
        <Aviso tono={resultado.fallos.length || resultado.faltan.length ? 'ambar' : 'verde'}>
          <b>{resultado.hechas} cambios hechos.</b>
          {resultado.yaEstaban > 0 && ` ${resultado.yaEstaban} ya estaban en las campañas y no se han repetido.`}
          {resultado.pendientes > 0 && ` Faltan ${resultado.pendientes} por el tope de cada pasada: vuelve a pulsar «Aplicar» (no repite lo hecho).`}
          {resultado.faltan.length > 0 && ` Faltan campañas de la estructura (${resultado.faltan.map(nombreRol).join(', ')}): lo que iba ahí no se ha aplicado. Créalas en el paso 3 y vuelve a aplicar.`}
          {resultado.fallos.slice(0, 8).map((f, i) => <div key={i} className="text-[12px] text-[var(--ls-t3)]">{f.texto} ({f.destino}): {f.error}</div>)}
        </Aviso>
      )}
    </div>
  )
}

function Subir({ icono: Icono, nombre, detalle, hecho, subir }: { icono: typeof FileSpreadsheet; nombre: string; detalle: string; hecho: string | null; subir: (f: File | undefined) => void }) {
  return (
    <label className={cx('flex cursor-pointer items-center gap-4 rounded-2xl border-2 p-4 transition', hecho ? 'border-solid border-[color-mix(in_srgb,var(--ls-e-verde)_55%,transparent)] bg-[color-mix(in_srgb,var(--ls-e-verde)_6%,transparent)]' : 'border-dashed border-white/[0.12] hover:border-white/[0.25] hover:bg-white/[0.02]')}>
      <span className={cx('grid h-11 w-11 shrink-0 place-items-center rounded-xl', hecho ? 'bg-[color-mix(in_srgb,var(--ls-e-verde)_15%,transparent)] text-[var(--ls-e-verde)]' : 'bg-white/[0.05] text-[var(--ls-t3)]')}>{hecho ? <Check size={20} /> : <Icono size={20} />}</span>
      <div className="min-w-0 flex-1">
        <div className="text-[14px] font-black">{nombre}</div>
        <div className="truncate text-[12px] text-[var(--ls-t3)]">{hecho ?? detalle}</div>
      </div>
      <span className="shrink-0 text-[12px] font-semibold text-[#FF8A3D]">{hecho ? 'Cambiar' : 'Subir CSV'}</span>
      <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { subir(e.target.files?.[0]); e.target.value = '' }} />
    </label>
  )
}

/** Una casilla cuadrada (la del navegador no se ve sobre el cristal) */
function Casilla({ marcada, media = false, cambiar, etiqueta }: { marcada: boolean; media?: boolean; cambiar: (si: boolean) => void; etiqueta: string }) {
  return (
    <button type="button" role="checkbox" aria-checked={media ? 'mixed' : marcada} aria-label={etiqueta} onClick={(e) => { e.preventDefault(); cambiar(!marcada) }}
      className={cx('mt-px grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[5px] border transition-colors', marcada || media ? 'border-[#F26212] bg-[#F26212] text-[#FFFFFF]' : 'border-white/25 bg-white/[0.03] hover:border-white/50')}>
      {marcada ? <Check size={12} strokeWidth={3.2} /> : media ? <Minus size={12} strokeWidth={3.2} /> : null}
    </button>
  )
}

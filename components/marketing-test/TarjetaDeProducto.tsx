'use client'

import { Fragment, useState } from 'react'
import { ChevronRight, FileUp, Target } from 'lucide-react'
import { DetalleDeCampana } from './DetalleDeCampana'
import { DetalleSbSd } from './DetalleSbSd'
import { PanelDeSemillas } from './PanelDeSemillas'
import type { ProductoConocido } from './useProductosConocidos'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import { COLOR_ESTADO, TEXTO, TIPO } from '@/lib/estilo/denso'
import type { GrupoDeProducto } from '@/lib/ads/productos-agrupar'
import { serieDiaria, totalesDe, type FilaDiaria, type Totales } from '@/lib/ads/rendimiento-calculo'
import { NOMBRE_DE_PRODUCTO, nombreDeTipoSbSd, type ProductoDeAnuncio } from '@/lib/ads/sbsd-calculo'
import { COLOR_DE_TIPO, InterruptorDeCampana, PuntoDeEstado, textoDeEstado, type Periodo } from './piezas'
import { decimal, dinero, entero, porcentaje } from './formato'
import type { CampanaViva } from './useRendimiento'

/** `producto`: Sponsored Products ('sp'), Brands ('sb') o Display ('sd'). Las de Brands y Display son de solo lectura (fase 1): ni interruptor ni pujas */
export type FilaDeCampana = Totales & { campaignId: string; nombre: string; estado: CampanaViva['estado'] | null; presupuesto: number | null; segmentacion: CampanaViva['segmentacion']; tipo: string; producto: ProductoDeAnuncio }

/** El orden de los grupos dentro de un producto y el color de cada uno (Brands y Display, los de su reparto del gasto) */
const ORDEN_DE_PRODUCTO: readonly ProductoDeAnuncio[] = ['sp', 'sb', 'sd']
const COLOR_DE_PRODUCTO: Record<ProductoDeAnuncio, string> = { sp: 'var(--ls-t3)', sb: COLOR_DE_TIPO.Brands, sd: COLOR_DE_TIPO.Display }
/** La clave de una campaña en el reparto del gasto: el tipo en Products; en Brands y Display, el tipo de anuncio entero */
const claveDeReparto = (c: FilaDeCampana) => (c.producto === 'sb' ? 'Brands' : c.producto === 'sd' ? 'Display' : c.tipo)
const nombreDeTipo = (f: FilaDeCampana) => (f.producto === 'sp' ? (f.nombre.startsWith('[ProductAI]') ? 'ProductAI (la crea Amazon)' : (NOMBRE_DE_TIPO[f.tipo] ?? f.tipo)) : (nombreDeTipoSbSd(f.tipo) ?? f.tipo))

/** Cómo se llama cada tipo de campaña en la tarjeta: lo que hace, no el código del SOP */
const NOMBRE_DE_TIPO: Record<string, string> = {
  'AUTO RADAR': 'Automática',
  'MANUAL AMPLIA': 'Amplia',
  'MANUAL EXACTA / DOMINIO': 'Exacta · dominio',
  'MANUAL EXACTA / ESTABILIDAD': 'Exacta · estabilidad',
  'ATAQUE ASIN': 'Ataque a ASIN',
  Otras: 'Sin nomenclatura',
  Brands: 'Brands',
  Display: 'Display',
}

/** El gasto y las ventas de cada día, en dos líneas sobre la misma escala; las ventas con un degradado debajo */
function DobleChispa({ id, gasto, ventas }: { id: string; gasto: readonly number[]; ventas: readonly number[] }) {
  if (gasto.length < 2) return <div className="h-[56px]" />
  const max = Math.max(...gasto, ...ventas, 0.0001)
  const pts = (v: readonly number[]) => v.map((x, i) => `${(i / (v.length - 1)) * 100},${54 - (x / max) * 48}`).join(' ')
  const grad = `grad-${id.replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <svg viewBox="0 0 100 56" preserveAspectRatio="none" className="h-[56px] w-full" aria-hidden>
      <defs>
        <linearGradient id={grad} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={COLOR_ESTADO.verde} stopOpacity="0.28" />
          <stop offset="100%" stopColor={COLOR_ESTADO.verde} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,56 ${pts(ventas)} 100,56`} fill={`url(#${grad})`} />
      <polyline points={pts(ventas)} fill="none" stroke={COLOR_ESTADO.verde} strokeWidth="1.75" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      <polyline points={pts(gasto)} fill="none" stroke={COLOR_ESTADO.azul} strokeWidth="1.5" strokeDasharray="3 2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}

function Cifra({ etiqueta, valor, color, nota }: { etiqueta: string; valor: string; color?: string; nota?: string }) {
  return (
    <div className="min-w-[84px] text-right">
      <div className={`${TIPO.xs} ${TEXTO.t4}`}>{etiqueta}</div>
      <div className="mt-[1px] text-[17px] font-semibold leading-[1.2] tracking-[-0.015em] tabular-nums" style={{ color: color ?? 'var(--ls-t1)' }}>
        {valor}
      </div>
      {nota && <div className={`${TIPO.xs} ${TEXTO.t4}`}>{nota}</div>}
    </div>
  )
}

/**
 * UN PRODUCTO, COMO UNA TARJETA: su nombre y ASIN, un veredicto frente a su ACoS de equilibrio, las cifras clave, la evolución del gasto y las ventas, cómo se reparte el gasto entre sus campañas y —al
 * desplegarlo— cada campaña con sus números. Sustituye a la tabla plana: con 50 campañas, lo que importa es qué producto va bien o mal, y eso se ve de un vistazo.
 */
export function TarjetaDeProducto({
  grupo,
  moneda,
  equilibrio,
  objetivo,
  filasDiarias,
  dias,
  conCifras,
  abierto,
  alternar,
  irAProductos,
  perfilId,
  diasDelPeriodo,
  ventaTotal = null,
  sinTacos = null,
  alCambiarEstado,
  mkt = null,
  producto = null,
}: {
  /** El producto dado de alta en Marketing Test (su id y su puja base), para cargarle el Helium 10 desde aquí. null = no está dado de alta */
  producto?: ProductoConocido | null
  /** El marketplace de la cuenta, para la imagen del producto */
  mkt?: string | null
  /** Una campaña pausada o activada desde su fila */
  alCambiarEstado: (campaignId: string, estado: 'ENABLED' | 'PAUSED') => void
  /** Por qué no hay TACoS en esta cuenta (p. ej. falta la cuenta de vendedor), para decirlo en vez de esconder la cifra */
  sinTacos?: string | null
  /** Las ventas TOTALES del ASIN en el periodo (orgánicas + publicidad), para el TACoS. null = aún no leídas */
  ventaTotal?: { ventas: number; unidades: number; sesiones: number } | null
  /** La cuenta de anunciante y el periodo (7, 14, 30): para abrir una campaña y ver sus segmentaciones */
  perfilId: string
  diasDelPeriodo: Periodo
  grupo: GrupoDeProducto<FilaDeCampana>
  moneda: string | null
  equilibrio: number | null
  /** El ACoS objetivo que ha fijado una persona (fracción), o null */
  objetivo: number | null
  filasDiarias: readonly FilaDiaria[]
  dias: readonly string[]
  conCifras: boolean
  abierto: boolean
  alternar: () => void
  irAProductos: () => void
}) {
  const [campanaAbierta, setCampanaAbierta] = useState<string | null>(null)
  const [helium, setHelium] = useState(false)
  const t = grupo.totales
  // Las manuales sin una sola impresión mientras la automática gasta: casi siempre son campañas que nacieron vacías (sin palabras ni ASIN)
  const manuales = grupo.campanas.filter((c) => c.producto === 'sp' && (c.tipo.startsWith('MANUAL') || c.tipo === 'ATAQUE ASIN'))
  const soloAuto = conCifras && manuales.length > 0 && manuales.every((c) => c.impresiones === 0) && grupo.campanas.some((c) => c.tipo === 'AUTO RADAR' && c.gasto > 0)
  const pujaBase = producto?.pujaBase ?? (t.cpc != null && t.cpc > 0 ? Math.max(0.1, Math.round(t.cpc * 100) / 100) : 0.4)
  const activas = grupo.campanas.filter((c) => c.estado === 'ENABLED').length
  const serie = serieDiaria(filasDiarias, dias)

  // El veredicto: primero, ¿pierde dinero (ACoS por encima de su equilibrio)?; después, ¿cumple el ACoS objetivo que fijó una persona?; y si no hay objetivo, ¿es rentable frente al equilibrio?
  let veredicto: { texto: string; color: string } | null = null
  if (conCifras && grupo.asin && (equilibrio !== null || objetivo !== null)) {
    if (t.acos === null) veredicto = t.gasto > 0 ? { texto: 'Gasta sin vender', color: COLOR_ESTADO.rojo } : null
    else if (equilibrio !== null && t.acos > equilibrio) veredicto = { texto: 'Pierde dinero', color: COLOR_ESTADO.rojo }
    else if (objetivo !== null) veredicto = t.acos <= objetivo ? { texto: 'En objetivo', color: COLOR_ESTADO.verde } : { texto: 'Por encima del objetivo', color: COLOR_ESTADO.ambar }
    else if (equilibrio !== null) veredicto = t.acos <= equilibrio * 0.7 ? { texto: 'Muy rentable', color: COLOR_ESTADO.verde } : { texto: 'Rentable', color: COLOR_ESTADO.verde }
  }
  const colorAcos = veredicto?.color

  // Cómo se reparte el gasto entre los tipos de campaña del producto
  const mezcla = (() => {
    const por = new Map<string, number>()
    for (const c of grupo.campanas) por.set(claveDeReparto(c), (por.get(claveDeReparto(c)) ?? 0) + c.gasto)
    const total = [...por.values()].reduce((a, b) => a + b, 0)
    return total > 0 ? [...por.entries()].sort((a, b) => b[1] - a[1]).map(([tipo, gasto]) => ({ tipo, parte: gasto / total })) : []
  })()

  // Desplegado, las campañas van en grupos por tipo de anuncio: Products, Brands, Display
  const secciones = ORDEN_DE_PRODUCTO.map((producto) => ({ producto, campanas: grupo.campanas.filter((c) => c.producto === producto) })).filter((x) => x.campanas.length > 0)

  /** Una campaña dentro de su grupo. Al pulsarla se abren sus segmentaciones debajo (en Brands y Display, en solo lectura) */
  function filaDeCampana(f: FilaDeCampana) {
    const sinGastar = conCifras && f.gasto === 0
    const abierta = campanaAbierta === f.campaignId
    const editable = f.producto === 'sp'
    return (
      <Fragment key={f.campaignId}>
        <tr
          onClick={() => setCampanaAbierta(abierta ? null : f.campaignId)}
          className={`cursor-pointer hover:[&>td]:bg-[var(--ls-sup)] ${abierta ? '[&>td]:bg-[var(--ls-sup)]' : ''} ${sinGastar && !abierta ? 'opacity-55' : ''}`}
          title={abierta ? 'Cerrar' : editable ? 'Ver sus segmentaciones y cambiar pujas' : 'Ver sus palabras clave y segmentaciones'}
        >
          <td className="relative border-t border-[var(--ls-linea)] py-[9px] pl-4 pr-3 md:pl-[60px]">
            <ChevronRight className={`absolute left-[38px] hidden md:block top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--ls-t4)] transition-transform ${abierta ? 'rotate-90' : ''}`} />
            <div className="flex items-center gap-2">
              {editable ? (
                <InterruptorDeCampana perfilId={perfilId} campaignId={f.campaignId} nombre={f.nombre} estado={f.estado} alCambiar={(e) => alCambiarEstado(f.campaignId, e)} />
              ) : (
                <span className="inline-flex w-[32px] shrink-0 justify-center">
                  <PuntoDeEstado estado={f.estado} />
                </span>
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-[6px]">
                  <span className="h-[8px] w-[3px] rounded-full" style={{ background: COLOR_DE_TIPO[f.tipo] ?? COLOR_ESTADO.gris }} />
                  <span className={`${TEXTO.t1} font-medium`}>{nombreDeTipo(f)}</span>
                  {f.estado !== 'ENABLED' && <span className={`${TIPO.xs} ${TEXTO.t4}`}>· {textoDeEstado(f.estado).toLowerCase()}</span>}
                </div>
                <div className={`max-w-[150px] truncate sm:max-w-[460px] ${TIPO.xs} ${TEXTO.t4}`} title={f.nombre}>{f.nombre}</div>
              </div>
            </div>
          </td>
          <td className="hidden border-t border-[var(--ls-linea)] px-3 py-[7px] text-right tabular-nums text-[var(--ls-t2)] md:table-cell">{f.presupuesto == null ? '—' : dinero(f.presupuesto, moneda)}</td>
          <td className="border-t border-[var(--ls-linea)] px-3 py-[7px] text-right tabular-nums text-[var(--ls-t1)]">{conCifras ? dinero(f.gasto, moneda) : '—'}</td>
          <td className="border-t border-[var(--ls-linea)] px-3 py-[7px] text-right tabular-nums text-[var(--ls-t1)]">{conCifras ? dinero(f.ventas, moneda) : '—'}</td>
          <td className="border-t border-[var(--ls-linea)] px-3 py-[7px] text-right tabular-nums text-[var(--ls-t1)]">{conCifras ? porcentaje(f.acos) : '—'}</td>
          <td className="hidden border-t border-[var(--ls-linea)] px-3 py-[7px] text-right tabular-nums text-[var(--ls-t1)] sm:table-cell">{conCifras ? entero(f.pedidos) : '—'}</td>
          <td className="hidden border-t border-[var(--ls-linea)] px-3 py-[7px] text-right tabular-nums text-[var(--ls-t2)] lg:table-cell">{conCifras ? entero(f.clics) : '—'}</td>
          <td className="hidden border-t border-[var(--ls-linea)] px-4 py-[7px] text-right tabular-nums text-[var(--ls-t2)] lg:table-cell">{conCifras ? dinero(f.cpc, moneda) : '—'}</td>
        </tr>
        {abierta && (
          <tr>
            <td colSpan={8} className="p-0">
              {f.producto === 'sp' ? (
                <DetalleDeCampana perfilId={perfilId} campaignId={f.campaignId} nombreCampana={f.nombre} presupuesto={f.presupuesto} dias={diasDelPeriodo} moneda={moneda} acosObjetivo={objetivo} />
              ) : (
                <DetalleSbSd perfilId={perfilId} campaignId={f.campaignId} producto={f.producto} dias={diasDelPeriodo} moneda={moneda} />
              )}
            </td>
          </tr>
        )}
      </Fragment>
    )
  }

  return (
    <article className={`overflow-hidden rounded-[14px] border bg-[var(--ls-sup)] transition-[border-color,box-shadow] duration-150 ${abierto ? 'border-[var(--ls-linea2)] shadow-[0_8px_24px_-12px_rgba(0,0,0,0.5)]' : 'border-[var(--ls-linea)] hover:border-[var(--ls-linea2)]'}`}>
      <button type="button" onClick={alternar} className="group block w-full px-5 pb-4 pt-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--ls-acc-graf)]" aria-expanded={abierto}>
        <div className="flex items-start gap-3">
          <span className={`mt-[1px] flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--ls-t3)] transition-[transform,background-color] duration-200 group-hover:bg-[var(--ls-sup2)] ${abierto ? 'rotate-90 bg-[var(--ls-sup2)] text-[var(--ls-t1)]' : ''}`}>
            <ChevronRight className="h-4 w-4" />
          </span>
          {grupo.asin && <ImagenDeProducto asin={grupo.asin} mkt={mkt} lado={48} redondeo={10} className="hidden sm:inline-flex" />}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 truncate text-[15px] font-semibold tracking-[-0.012em] text-[var(--ls-t1)]" title={grupo.titulo}>
                {grupo.titulo}
              </h3>
              {soloAuto && (
                <span
                  className="inline-flex h-[20px] items-center gap-[5px] rounded-full px-[8px] text-[11px] font-semibold"
                  style={{ color: COLOR_ESTADO.ambar, background: `color-mix(in srgb, ${COLOR_ESTADO.ambar} 14%, transparent)` }}
                  title="La amplia, las exactas y el ataque a ASIN no han tenido ni una impresión en el periodo: seguramente están vacías. Carga el Helium 10 para llenarlas."
                >
                  Solo gasta la automática
                </span>
              )}
              {veredicto && (
                <span className="inline-flex h-[20px] items-center gap-[5px] rounded-full px-[8px] text-[11px] font-semibold" style={{ color: veredicto.color, background: `color-mix(in srgb, ${veredicto.color} 14%, transparent)` }}>
                  <span className="h-[6px] w-[6px] rounded-full" style={{ background: veredicto.color }} />
                  {veredicto.texto}
                </span>
              )}
            </div>
            <div className="mt-[6px] flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[var(--ls-t4)]">
              {grupo.asin ? <span className="rounded-[5px] bg-[var(--ls-sup2)] px-[6px] py-[1px] font-mono text-[11px] text-[var(--ls-t3)]">{grupo.asin}</span> : <span>Campañas sin ASIN en el nombre</span>}
              <span>
                {grupo.campanas.length} {grupo.campanas.length === 1 ? 'campaña' : 'campañas'}
                {activas !== grupo.campanas.length ? ` · ${activas} ${activas === 1 ? 'activa' : 'activas'}` : ''}
              </span>
              {grupo.asin && objetivo === null && (
                <span
                  role="link"
                  tabIndex={0}
                  className="inline-flex items-center gap-[4px] font-medium text-[var(--ls-acc)] hover:underline"
                  onClick={(e) => {
                    e.stopPropagation()
                    irAProductos()
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.stopPropagation()
                      irAProductos()
                    }
                  }}
                >
                  <Target className="h-3 w-3" /> Fijar ACoS objetivo
                </span>
              )}
              {grupo.asin && producto && (
                <span
                  role="button"
                  tabIndex={0}
                  className="inline-flex items-center gap-[4px] font-medium text-[var(--ls-acc)] hover:underline"
                  title="Subir el Cerebro y el ASIN Grabber de Helium 10 y meter las palabras en las campañas que ya tiene el producto"
                  onClick={(e) => {
                    e.stopPropagation()
                    setHelium(true)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.stopPropagation()
                      setHelium(true)
                    }
                  }}
                >
                  <FileUp className="h-3 w-3" /> Cargar Helium 10
                </span>
              )}
            </div>
          </div>

          {conCifras && (
            <div className={`hidden shrink-0 gap-4 md:grid ${ventaTotal || sinTacos ? 'grid-cols-6' : 'grid-cols-5'}`}>
              <Cifra etiqueta="Gasto" valor={dinero(t.gasto, moneda)} />
              <Cifra etiqueta="Ventas" valor={dinero(t.ventas, moneda)} />
              <Cifra etiqueta="ACoS" valor={porcentaje(t.acos)} color={colorAcos} nota={objetivo !== null ? `objetivo ${porcentaje(objetivo, 0)}` : equilibrio !== null ? `equilibrio ${porcentaje(equilibrio, 0)}` : undefined} />
              <Cifra etiqueta="ROAS" valor={t.roas == null ? '—' : decimal(t.roas)} />
              <Cifra etiqueta="Pedidos" valor={entero(t.pedidos)} />
              {ventaTotal && (
                <Cifra
                  etiqueta="TACoS"
                  valor={ventaTotal.ventas > 0 ? porcentaje(t.gasto / ventaTotal.ventas) : '—'}
                  nota={ventaTotal.ventas > 0 ? `${porcentaje(Math.max(0, 1 - t.ventas / ventaTotal.ventas), 0)} orgánico` : 'sin ventas'}
                />
              )}
              {!ventaTotal && sinTacos && (
                <div title={sinTacos}>
                  <Cifra etiqueta="TACoS" valor="—" nota="falta Seller Central" />
                </div>
              )}
            </div>
          )}
        </div>

        {conCifras && (
          <div className="mt-4 grid items-end gap-6 pl-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div>
              <DobleChispa id={grupo.clave} gasto={serie.map((p) => p.gasto)} ventas={serie.map((p) => p.ventas)} />
              <div className={`mt-[2px] flex gap-3 ${TIPO.xs} ${TEXTO.t4}`}>
                <span className="inline-flex items-center gap-1"><span className="h-[2px] w-[10px] rounded-full" style={{ background: COLOR_ESTADO.azul }} /> Gasto diario</span>
                <span className="inline-flex items-center gap-1"><span className="h-[2px] w-[10px] rounded-full" style={{ background: COLOR_ESTADO.verde }} /> Ventas diarias</span>
              </div>
            </div>
            <div>
              {mezcla.length > 0 ? (
                <>
                  <div className={`mb-[6px] ${TIPO.xs} ${TEXTO.t4}`}>Reparto del gasto</div>
                  <div className="flex h-[6px] gap-[2px]">
                    {mezcla.map((m) => (
                      <div key={m.tipo} className="h-full rounded-full first:rounded-l-full last:rounded-r-full" style={{ width: `${Math.max(m.parte * 100, 1.5)}%`, background: COLOR_DE_TIPO[m.tipo] ?? COLOR_ESTADO.gris }} title={`${NOMBRE_DE_TIPO[m.tipo] ?? m.tipo}: ${porcentaje(m.parte, 0)}`} />
                    ))}
                  </div>
                  <div className={`mt-[5px] flex flex-wrap gap-x-3 gap-y-[2px] ${TIPO.xs} ${TEXTO.t3}`}>
                    {mezcla.map((m) => (
                      <span key={m.tipo} className="inline-flex items-center gap-1">
                        <span className="h-[6px] w-[6px] rounded-full" style={{ background: COLOR_DE_TIPO[m.tipo] ?? COLOR_ESTADO.gris }} />
                        {NOMBRE_DE_TIPO[m.tipo] ?? m.tipo} {porcentaje(m.parte, 0)}
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <span className={`${TIPO.xs} ${TEXTO.t4}`}>Sin gasto en este periodo</span>
              )}
            </div>
          </div>
        )}
      </button>

      {helium && producto && (
        <Sheet open onOpenChange={(o) => !o && setHelium(false)}>
          <SheetContent className="w-full overflow-y-auto border-l border-[color:var(--ls-linea2)] bg-[var(--ls-fondo)] p-0 focus:outline-none sm:max-w-[760px]">
            <div className="sticky top-0 z-20 border-b border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-5 py-3">
              <SheetHeader>
                <SheetTitle className="truncate text-[15px] font-semibold tracking-[-0.012em] text-[var(--ls-t1)]">Cargar Helium 10 · {grupo.titulo}</SheetTitle>
                <SheetDescription className="text-[11.5px] text-[var(--ls-t3)]">
                  {grupo.asin} · las palabras van a las campañas que ya tiene: frase a la amplia, exactas a estabilidad o dominio, ASIN al ataque, y todo lo que entra se excluye de la automática.
                </SheetDescription>
              </SheetHeader>
            </div>
            <div className="px-5 py-4">
              <PanelDeSemillas perfilId={perfilId} productoId={producto.id} pujaBase={pujaBase} moneda={moneda} sinMarco />
            </div>
          </SheetContent>
        </Sheet>
      )}

      {abierto && (
        <div className="overflow-x-auto border-t border-[var(--ls-linea)] bg-[color-mix(in_srgb,var(--ls-bg)_60%,var(--ls-sup))]">
          <table className="w-full border-separate border-spacing-0 text-[12.5px]">
            <thead>
              <tr className={`${TIPO.xs} ${TEXTO.t4}`}>
                <th className="py-[8px] pl-4 pr-3 text-left font-semibold md:pl-[60px]">Campaña</th>
                <th className="hidden px-3 py-[6px] text-right font-semibold md:table-cell">Presupuesto / día</th>
                <th className="px-3 py-[6px] text-right font-semibold">Gasto</th>
                <th className="px-3 py-[6px] text-right font-semibold">Ventas</th>
                <th className="px-3 py-[6px] text-right font-semibold">ACoS</th>
                <th className="hidden px-3 py-[6px] text-right font-semibold sm:table-cell">Pedidos</th>
                <th className="hidden px-3 py-[6px] text-right font-semibold lg:table-cell">Clics</th>
                <th className="hidden px-4 py-[6px] text-right font-semibold lg:table-cell">CPC</th>
              </tr>
            </thead>
            <tbody>
              {secciones.map(({ producto, campanas }) => {
                const st = totalesDe(campanas)
                return (
                  <Fragment key={producto}>
                    <tr>
                      <td colSpan={8} className="border-t border-[var(--ls-linea)] bg-[color-mix(in_srgb,var(--ls-sup2)_70%,transparent)] py-[6px] pl-4 pr-4 md:pl-[60px]">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-[2px]">
                          <span className="h-[8px] w-[8px] rounded-[2px]" style={{ background: COLOR_DE_PRODUCTO[producto] }} />
                          <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ls-t2)]">{NOMBRE_DE_PRODUCTO[producto]}</span>
                          <span className={`${TIPO.xs} ${TEXTO.t4}`}>
                            · {campanas.length} {campanas.length === 1 ? 'campaña' : 'campañas'}
                            {conCifras && ` · ${dinero(st.gasto, moneda)} de gasto · ACoS ${porcentaje(st.acos)}`}
                          </span>
                        </div>
                      </td>
                    </tr>
                    {campanas.map((f) => filaDeCampana(f))}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </article>
  )
}

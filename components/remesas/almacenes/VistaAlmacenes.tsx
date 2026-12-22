'use client'

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ChevronDown, Globe2, Loader2, RefreshCcw, Warehouse, X } from 'lucide-react'
import { Boton } from '@/components/ui-ls/Boton'
import { EstadoVacio } from '@/components/ui-ls/EstadoVacio'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import { diasDeStock, type DiaDeHistorial, type EnvioDeCamino, type FotoAlmacenes, type TipoDeHistorial } from '@/lib/fba/almacenes/foto'
import type { EstadoAlmacenes } from '@/lib/fba/almacenes/servidor'
import { MAPAS, codigoCorto, nombreDeRegion, regionDelMapa, type TextosDeZona } from '@/lib/fba/almacenes/mapas'
import { ESTADO_INBOUND_TEXTO } from '@/lib/fba/inbound-estados'
import { entero } from '../formato'
import type { ClienteRemesas } from '../comun/tipos-ui'
import { cx } from '../comun/ui'
import { MapaAlmacenes } from './MapaAlmacenes'

/**
 * LA PESTAÑA «ALMACENES» DE UN CLIENTE EN REMESAS FBA (22 dic 2026, Raúl: «un mapa de Europa dinámico que diga cuánto hay de stock en
 * cada país y camiones moviéndose entre países»; luego «más 3D, que al pulsar un país se acerque y salgan sus SKU, lo que se traslada,
 * lo que se espera recibir y un historial de movimientos»; y «un rebranding bonito de todo el panel»).
 *
 * Pide /api/fba/almacenes y, mientras Amazon prepara los informes («leyendo»), vuelve a preguntar cada 3 s. Arriba, las cifras de Europa;
 * a la izquierda el mapa (con los controles flotando encima); a la derecha, lo pulsado: Europa entera, un país (Stock · Llegando ·
 * Historial), un almacén o una ruta. Debajo, la tabla producto × país como mapa de calor. El historial de un país se pide al abrir su
 * pestaña (/api/fba/almacenes/historial). Solo la agencia. Estética de la casa: fichas neutras con borde fino; el color, solo en los datos.
 * Las cuentas de Norteamérica salen en el mapa de EE. UU., por estados (Raúl: «lo de Estados Unidos, que se vea en EE. UU.»): los
 * textos dicen «estado» en vez de «país» (`ctx.t`).
 */

const nombreDe = nombreDeRegion
const uds = (n: number) => `${entero(n)} ${Math.abs(n) === 1 ? 'ud' : 'uds'}`
const porDia = (v: number) => `${(v / 30).toFixed(1).replace('.', ',')}/día`

const fechaCorta = (dia: string | null) =>
  dia ? new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '') : '—'
const fechaLarga = (dia: string) => {
  const t = new Date(`${dia}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(/\./g, '').replace(',', '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

const haceCuanto = (iso: string) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
  if (min < 1) return 'ahora mismo'
  if (min < 60) return `hace ${min} min`
  return `hace ${Math.round(min / 60)} h`
}

/** El color de los días de stock: rojo por debajo de 14, ámbar por debajo de 30 */
const colorDias = (d: number | null) => (d === null ? 'text-[var(--ls-t4)]' : d < 14 ? 'text-[var(--ls-e-rojo)]' : d < 30 ? 'text-[var(--ls-e-ambar)]' : 'text-[var(--ls-t2)]')
const textoDias = (d: number | null) => (d === null ? 'sin ventas' : d > 365 ? '+1 año' : d === 1 ? '1 día' : `${d} días`)

/** Los tonos de cada país en la barra de reparto (del que más tiene al que menos) */
const tonoDePuesto = (i: number) => `color-mix(in srgb, var(--ls-mod-remesas) ${Math.max(22, 100 - i * 20)}%, #1b2128)`

/** El cristal de lo que flota sobre el mapa */
const CRISTAL: CSSProperties = {
  background: 'color-mix(in srgb, var(--ls-sup) 78%, transparent)',
  backdropFilter: 'blur(10px)',
  WebkitBackdropFilter: 'blur(10px)',
}

type Periodo = 'semana' | 'mes'
type Seleccion = { pais: string | null; almacen: string | null; ruta: string | null }

export function VistaAlmacenes({ cliente }: { cliente: Pick<ClienteRemesas, 'id' | 'nombre'> }) {
  const [resp, setResp] = useState<EstadoAlmacenes | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [periodo, setPeriodo] = useState<Periodo>('semana')
  const [sel, setSel] = useState<Seleccion>({ pais: null, almacen: null, ruta: null })
  const [segundos, setSegundos] = useState(0)
  const temporizador = useRef<number | null>(null)

  const pedir = useCallback(
    async (actualizar = false) => {
      if (temporizador.current) window.clearTimeout(temporizador.current)
      try {
        const r = await fetch(`/api/fba/almacenes?cliente=${cliente.id}${actualizar ? '&actualizar=1' : ''}`, { cache: 'no-store' })
        const j = (await r.json().catch(() => null)) as (EstadoAlmacenes & { error?: string }) | null
        if (!r.ok || !j) throw new Error(j?.error ?? `Error ${r.status}`)
        setResp(j)
        setError(null)
        if (j.estado === 'leyendo' || (j.estado === 'listo' && j.leyendo)) temporizador.current = window.setTimeout(() => void pedir(), 3000)
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se han podido leer los almacenes')
      }
    },
    [cliente.id]
  )

  useEffect(() => {
    setResp(null)
    setError(null)
    setSel({ pais: null, almacen: null, ruta: null })
    void pedir()
    return () => {
      if (temporizador.current) window.clearTimeout(temporizador.current)
    }
  }, [pedir])

  // El contador de «leyendo… 23 s»
  const leyendoDesde = resp?.estado === 'leyendo' ? resp.desde : null
  useEffect(() => {
    if (!leyendoDesde) return
    const t = window.setInterval(() => setSegundos(Math.round((Date.now() - new Date(leyendoDesde).getTime()) / 1000)), 1000)
    return () => window.clearInterval(t)
  }, [leyendoDesde])

  if (error && !resp) return <EstadoVacio icono={Warehouse} titulo="No se han podido leer los almacenes" descripcion={error} accion={{ texto: 'Probar otra vez', onClick: () => void pedir() }} acento="remesas" />
  if (!resp || resp.estado === 'leyendo') return <Leyendo segundos={resp ? segundos : 0} />
  if (resp.estado === 'sin_conexion') return <EstadoVacio icono={Warehouse} titulo="Sin cuenta de Amazon" descripcion={`${cliente.nombre} no tiene una conexión de Amazon activa.`} acento="remesas" />
  if (resp.estado === 'fuera_de_zona') return <EstadoVacio icono={Globe2} titulo="Solo para cuentas de Europa y EE. UU." descripcion="Los almacenes se leen de las cuentas de Amazon Europa y Norteamérica." acento="remesas" />
  if (resp.estado === 'sin_fba')
    return (
      <EstadoVacio
        icono={Warehouse}
        titulo="Nada en los almacenes de Amazon"
        descripcion={`Amazon no tiene stock de ${cliente.nombre} en ninguno de sus almacenes: esta cuenta no usa FBA (o lo ha vaciado todo).`}
        accion={{ texto: 'Mirar otra vez', onClick: () => void pedir(true) }}
        acento="remesas"
      />
    )
  if (resp.estado === 'error') return <EstadoVacio icono={Warehouse} titulo="Amazon no ha dado los almacenes" descripcion={resp.mensaje} accion={{ texto: 'Probar otra vez', onClick: () => void pedir(true) }} acento="remesas" />

  return <Foto clienteId={cliente.id} foto={resp.foto} leyendo={resp.leyendo} periodo={periodo} onPeriodo={setPeriodo} sel={sel} onSel={setSel} onActualizar={() => void pedir(true)} />
}

function Leyendo({ segundos }: { segundos: number }) {
  return (
    <div className="relative overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[#0a0c0f]">
      <svg viewBox={`120 360 ${MAPAS.europa.lienzo.ancho - 240} ${MAPAS.europa.lienzo.alto - 420}`} className="absolute inset-0 h-full w-full opacity-[0.22]" preserveAspectRatio="xMidYMid slice" aria-hidden>
        <path d={MAPAS.europa.fondo} fill="#1d232b" stroke="#2a313a" strokeWidth={0.8} />
      </svg>
      <div className="relative flex flex-col items-center justify-center gap-3 px-6 py-24 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-[var(--ls-t3)]" aria-hidden />
        <p className="text-[15px] font-medium text-[var(--ls-t1)]">Pidiendo a Amazon el stock de cada almacén…</p>
        <p className="text-[12.5px] text-[var(--ls-t3)]">
          Suele tardar menos de dos minutos{segundos > 3 ? ` · ${segundos} s` : ''}. Después se guarda media hora.
        </p>
      </div>
    </div>
  )
}

/** La silueta de un país (o un estado), sacada del propio mapa */
function Silueta({ pais, className, color = 'var(--ls-mod-remesas)' }: { pais: string; className?: string; color?: string }) {
  const p = regionDelMapa(pais)
  if (!p) return null
  const [x, y, w, h] = p.caja
  const m = Math.max(w, h) * 0.06
  return (
    <svg viewBox={`${x - m} ${y - m} ${w + 2 * m} ${h + 2 * m}`} className={cx('shrink-0', className)} aria-hidden>
      <path d={p.d} fill={`color-mix(in srgb, ${color} 70%, #1b2128)`} stroke={`color-mix(in srgb, ${color} 60%, #ffffff)`} strokeOpacity={0.5} strokeWidth={Math.max(w, h) * 0.012} />
    </svg>
  )
}

/** Lo que necesitan todos los paneles */
interface Contexto {
  foto: FotoAlmacenes
  /** «Europa»/«país» o «EE. UU.»/«estado» */
  t: TextosDeZona
  periodo: Periodo
  corto: (sku: string) => string
  vendidas: (pais: string, sku?: string) => number
  elegir: (s: Partial<Seleccion>) => void
}

function Foto({
  clienteId,
  foto,
  leyendo,
  periodo,
  onPeriodo,
  sel,
  onSel,
  onActualizar,
}: {
  clienteId: string
  foto: FotoAlmacenes
  leyendo: boolean
  periodo: Periodo
  onPeriodo: (p: Periodo) => void
  sel: Seleccion
  onSel: (s: Seleccion) => void
  onActualizar: () => void
}) {
  const traslados = foto.traslados[periodo]
  const total = foto.paises.reduce((s, p) => s + p.unidades, 0)
  const entrePaises = traslados.flujos.reduce((s, f) => s + f.unidades, 0)
  const dentroTotal = Object.values(traslados.dentro).reduce((s, n) => s + n, 0)
  const vivos = foto.llegando.filter((e) => !e.parado)
  const dudosos = foto.llegando.length - vivos.length
  const llegando = vivos.reduce((s, e) => s + e.pendientes, 0)
  const vendidas30 = Object.values(foto.ventas30).reduce((s, porSku) => s + Object.values(porSku).reduce((a, n) => a + n, 0), 0)
  const diasEuropa = diasDeStock(total, vendidas30)
  const nombres = useMemo(() => new Map(foto.productos.map((p) => [p.sku, p.corto ?? p.nombre ?? ''])), [foto.productos])
  const t = (MAPAS[foto.zona] ?? MAPAS.europa).textos
  const ctx: Contexto = {
    foto,
    t,
    periodo,
    corto: (sku) => nombres.get(sku) ?? '',
    vendidas: (p, sku) => (sku ? foto.ventas30[p]?.[sku] ?? 0 : Object.values(foto.ventas30[p] ?? {}).reduce((s, n) => s + n, 0)),
    elegir: (s) => onSel({ ...sel, ...s }),
  }
  const irA = (pais: string | null) => onSel({ pais, almacen: null, ruta: null })

  const panel = sel.ruta ? (
    <DetalleRuta ctx={ctx} ruta={sel.ruta} onCerrar={() => ctx.elegir({ ruta: null })} />
  ) : sel.almacen ? (
    <DetalleAlmacen ctx={ctx} centro={sel.almacen} onCerrar={() => ctx.elegir({ almacen: null })} />
  ) : sel.pais ? (
    <PanelPais key={sel.pais} ctx={ctx} clienteId={clienteId} pais={sel.pais} onCerrar={() => irA(null)} />
  ) : (
    <PanelEuropa ctx={ctx} />
  )

  return (
    <div className="space-y-4">
      {/* Cabecera */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[20px] font-semibold tracking-[-0.01em] text-[var(--ls-t1)]">Stock en Amazon {t.lugar}</h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--ls-t3)]">
            Leído {haceCuanto(foto.leidoEn)} · almacenes al cierre del {fechaCorta(foto.diaAlmacenes)} · ventas de los últimos 30 días
          </p>
        </div>
        <Boton variante="secundario" tamano="sm" icono={RefreshCcw} cargando={leyendo} onClick={onActualizar}>
          Actualizar
        </Boton>
      </div>

      {/* Las cifras */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Ficha titulo={`En Amazon ${t.lugar}`} valor={uds(total)} className="col-span-2 md:col-span-1">
          <div className="mt-2.5 flex h-1.5 overflow-hidden rounded-full bg-[var(--ls-sup3)]">
            {foto.paises.map((p, i) => (
              <button
                key={p.pais}
                type="button"
                title={`${nombreDe(p.pais)}: ${uds(p.unidades)}`}
                onClick={() => irA(p.pais)}
                className="h-full border-r border-[var(--ls-sup)] last:border-0"
                style={{ width: `${(p.unidades / Math.max(1, total)) * 100}%`, background: tonoDePuesto(i) }}
              />
            ))}
          </div>
          <p className="mt-1.5 truncate text-[11.5px] text-[var(--ls-t4)]">
            {foto.paises
              .slice(0, 3)
              .map((p) => `${codigoCorto(p.pais)} ${Math.round((p.unidades / Math.max(1, total)) * 100)} %`)
              .join(' · ')}
          </p>
        </Ficha>
        <Ficha titulo="Le dura" valor={diasEuropa === null ? '—' : textoDias(diasEuropa)} tono={colorDias(diasEuropa)} nota={`${entero(vendidas30)} vendidas en 30 días`} />
        <Ficha titulo="Almacenes" valor={entero(foto.almacenes.filter((a) => a.unidades > 0).length)} nota={`en ${foto.paises.length} ${foto.paises.length === 1 ? t.region : t.regiones}`} />
        <Ficha titulo="En traslado ahora" valor={uds(foto.enTraslado.unidades)} nota="de un almacén de Amazon a otro" />
        <Ficha
          titulo="De camino a Amazon"
          valor={uds(llegando)}
          nota={`${vivos.length} ${vivos.length === 1 ? 'envío' : 'envíos'}${dudosos ? ` · ${dudosos} ${dudosos === 1 ? 'dudoso' : 'dudosos'} aparte` : ''}`}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* El mapa, con los controles flotando encima */}
        <div className="relative overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[#090b0e]">
          <MapaAlmacenes
            foto={foto}
            flujos={traslados.flujos}
            internos={traslados.internos}
            dentro={traslados.dentro}
            pais={sel.pais}
            onPais={irA}
            ruta={sel.ruta}
            onRuta={(ruta) => ctx.elegir({ ruta })}
            almacen={sel.almacen}
            onAlmacen={(almacen) => ctx.elegir({ almacen, ruta: null })}
          />
          <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2">
            <div className="pointer-events-auto rounded-[12px] border border-[var(--ls-linea)] px-3 py-2" style={CRISTAL}>
              {sel.pais ? (
                <div className="flex items-center gap-2 text-[13px]">
                  <button type="button" onClick={() => irA(null)} className="inline-flex items-center gap-1.5 text-[var(--ls-t3)] hover:text-[var(--ls-t1)]">
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {t.lugar}
                  </button>
                  <span className="text-[var(--ls-t4)]">/</span>
                  <Silueta pais={sel.pais} className="h-4 w-4" />
                  <span className="font-semibold text-[var(--ls-t1)]">{nombreDe(sel.pais)}</span>
                </div>
              ) : (
                <p className="text-[12.5px] text-[var(--ls-t3)]">
                  {entrePaises > 0 ? (
                    <>
                      <b className="font-semibold text-[var(--ls-t1)]">{uds(entrePaises)}</b> {entrePaises === 1 ? 'ha cruzado' : 'han cruzado'} de un {t.region} a otro
                    </>
                  ) : (
                    `Ningún traslado entre ${t.regiones}`
                  )}{' '}
                  · <b className="font-semibold text-[var(--ls-t1)]">{entero(dentroTotal)}</b> entre almacenes del mismo {t.region}
                </p>
              )}
            </div>
            <div className="pointer-events-auto rounded-[12px] border border-[var(--ls-linea)] p-1" style={CRISTAL}>
              <Segmentado
                tamano="sm"
                etiqueta="Periodo de los traslados"
                valor={periodo}
                onCambio={onPeriodo}
                opciones={[
                  { id: 'semana', texto: '7 días' },
                  { id: 'mes', texto: '30 días' },
                ]}
              />
            </div>
          </div>
          <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-[12px] border border-[var(--ls-linea)] px-3 py-2 text-[11.5px] text-[var(--ls-t3)]" style={CRISTAL}>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[3px] w-4 rounded-full bg-[var(--ls-acc)]" /> entre {t.regiones}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-[3px] w-4 rounded-full bg-[var(--ls-mod-remesas)]" /> entre almacenes del {t.region}
              </span>
              {sel.pais && (
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-[3px] w-4 rounded-full bg-[var(--ls-acc)] opacity-70" /> franja: con stock en traslado
                </span>
              )}
            </div>
            <p className="rounded-[12px] border border-[var(--ls-linea)] px-3 py-2 text-[11.5px] text-[var(--ls-t4)]" style={CRISTAL}>
              {sel.pais ? 'Pulsa una nave o una ruta' : `Pulsa un ${t.region} para acercarte`}
            </p>
          </div>
        </div>

        {/* El panel: tan alto como el mapa, con su propio desplazamiento */}
        <div className="relative min-h-[420px] overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
          <div className="overflow-y-auto xl:absolute xl:inset-0">{panel}</div>
        </div>
      </div>

      <TablaProductos ctx={ctx} pais={sel.pais} onPais={(p) => irA(p)} />

      <details className="group rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-2.5">
        <summary className="flex cursor-pointer list-none items-center justify-between text-[12.5px] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]">
          Cómo se calcula
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <p className="mt-2 text-[12px] leading-relaxed text-[var(--ls-t4)]">
          {foto.zona === 'eeuu'
            ? `Stock por estado: la suma de sus almacenes al cierre del ${fechaCorta(foto.diaAlmacenes)}. El estado de cada almacén sale de su código (Amazon los nombra por el aeropuerto más cercano: ONT8 está junto a Ontario, California); los pocos que no siguen esa regla salen como «Sin ubicar». `
            : foto.paisesDe === 'ahora'
              ? 'Stock por país: ahora mismo, lo vendible. '
              : `Stock por país: el del cierre del ${fechaCorta(foto.diaAlmacenes)} (Amazon no ha dado a tiempo el de ahora; «Actualizar» lo vuelve a pedir). `}
          Almacenes y «en traslado»: cierre del {fechaCorta(foto.diaAlmacenes)} (Amazon lo da con un día de retraso). Días de stock: lo que hay en el{' '}
          {t.region} entre lo que sus almacenes han enviado a clientes en los últimos 30 días. Traslados: Amazon da cada mitad por separado (lo que sale de un almacén y lo que entra en
          otro), así que de dónde a dónde va cada unidad es aproximado. De camino: los envíos a Amazon que aún no se han recibido enteros; los
          dudosos (más de 30 días sin entrar nada, o más de 60 recibiéndose) no cuentan.
        </p>
      </details>
    </div>
  )
}

function Ficha({ titulo, valor, nota, tono, className, children }: { titulo: string; valor: string; nota?: string; tono?: string; className?: string; children?: ReactNode }) {
  return (
    <div className={cx('rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-3', className)}>
      <p className="text-[11px] font-medium uppercase tracking-[0.07em] text-[var(--ls-t4)]">{titulo}</p>
      <p className={cx('mt-1 text-[22px] font-semibold leading-tight tabular-nums tracking-[-0.01em]', tono ?? 'text-[var(--ls-t1)]')}>{valor}</p>
      {nota && <p className="mt-1 truncate text-[11.5px] text-[var(--ls-t4)]">{nota}</p>}
      {children}
    </div>
  )
}

function Titulo({ children }: { children: ReactNode }) {
  return <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--ls-t4)]">{children}</p>
}

function Cabecera({ titulo, sub, onCerrar, etiqueta, icono }: { titulo: ReactNode; sub?: ReactNode; onCerrar: () => void; etiqueta: string; icono?: ReactNode }) {
  return (
    <div className="sticky top-0 z-10 flex items-start justify-between gap-2 border-b border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-3">
      <div className="flex min-w-0 items-center gap-3">
        {icono}
        <div className="min-w-0">
          <p className="text-[16px] font-semibold text-[var(--ls-t1)]">{titulo}</p>
          {sub && <p className="text-[12.5px] text-[var(--ls-t3)]">{sub}</p>}
        </div>
      </div>
      <Boton variante="fantasma" tamano="sm" soloIcono icono={X} onClick={onCerrar} aria-label={etiqueta} />
    </div>
  )
}

/** Una fila de producto: nombre corto arriba, SKU debajo, la cifra a la derecha */
function FilaProducto({ ctx, sku, derecha, abajo }: { ctx: Contexto; sku: string; derecha: ReactNode; abajo?: ReactNode }) {
  return (
    <li className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate text-[13px] text-[var(--ls-t1)]">{ctx.corto(sku) || sku}</p>
        <p className="font-mono text-[11px] text-[var(--ls-t4)]">{sku}</p>
      </div>
      <div className="shrink-0 text-right">
        <div className="text-[13px] font-semibold tabular-nums text-[var(--ls-t1)]">{derecha}</div>
        {abajo}
      </div>
    </li>
  )
}

function ListaPorSku({ ctx, porSku }: { ctx: Contexto; porSku: Record<string, number> }) {
  const filas = Object.entries(porSku)
    .filter(([, n]) => n !== 0)
    .sort((a, b) => b[1] - a[1])
  if (!filas.length) return <p className="text-[12.5px] text-[var(--ls-t4)]">Nada.</p>
  const max = Math.max(1, ...filas.map(([, n]) => n))
  return (
    <ul className="space-y-2.5">
      {filas.map(([sku, n]) => (
        <FilaProducto key={sku} ctx={ctx} sku={sku} derecha={entero(n)} abajo={<Barra valor={n} maximo={max} className="mt-1 w-16" />} />
      ))}
    </ul>
  )
}

function Barra({ valor, maximo, className, color = 'var(--ls-mod-remesas)' }: { valor: number; maximo: number; className?: string; color?: string }) {
  return (
    <div className={cx('h-1 overflow-hidden rounded-full bg-[var(--ls-sup3)]', className)}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, (valor / Math.max(1, maximo)) * 100)}%`, background: color }} />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Europa                                                              */
/* ------------------------------------------------------------------ */

function PanelEuropa({ ctx }: { ctx: Contexto }) {
  const { foto } = ctx
  const t = foto.traslados[ctx.periodo]
  const maximo = Math.max(1, ...foto.paises.map((p) => p.unidades))
  const llegaPorPais = new Map<string, number>()
  for (const e of foto.llegando) if (!e.parado && e.pais) llegaPorPais.set(e.pais, (llegaPorPais.get(e.pais) ?? 0) + e.pendientes)
  return (
    <div className="divide-y divide-[var(--ls-linea)]">
      <div className="px-4 py-3">
        <Titulo>Por {ctx.t.region}</Titulo>
        <ul className="space-y-0.5">
          {foto.paises.map((p) => {
            const d = diasDeStock(p.unidades, ctx.vendidas(p.pais))
            const llega = llegaPorPais.get(p.pais) ?? 0
            return (
              <li key={p.pais}>
                <button type="button" onClick={() => ctx.elegir({ pais: p.pais, almacen: null, ruta: null })} className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left hover:bg-[var(--ls-sup2)]">
                  <Silueta pais={p.pais} className="h-8 w-8" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-[13px] text-[var(--ls-t1)]">{nombreDe(p.pais)}</span>
                      <span className="text-[13.5px] font-semibold tabular-nums text-[var(--ls-t1)]">{entero(p.unidades)}</span>
                    </div>
                    <Barra valor={p.unidades} maximo={maximo} className="mt-1.5" />
                    <div className="mt-1 flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
                      <span className={colorDias(d)}>{textoDias(d)}</span>
                      {llega > 0 && <span className="text-[var(--ls-t3)]">+{entero(llega)} de camino</span>}
                    </div>
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="px-4 py-3">
        <Titulo>Entre {ctx.t.regiones} · {t.dias} días</Titulo>
        <ListaRutas ctx={ctx} rutas={t.flujos.map((f) => ({ clave: `P:${f.de}>${f.a}`, de: nombreDe(f.de), a: nombreDe(f.a), unidades: f.unidades, porSku: f.porSku }))} vacio={`Amazon no ha pasado stock de un ${ctx.t.region} a otro en estos días.`} />
      </div>
      {foto.llegando.length > 0 && (
        <div className="px-4 py-3">
          <Titulo>De camino a Amazon</Titulo>
          <ListaEnvios ctx={ctx} envios={foto.llegando} conPais />
        </div>
      )}
    </div>
  )
}

function ListaRutas({ ctx, rutas, vacio }: { ctx: Contexto; rutas: Array<{ clave: string; de: string; a: string; unidades: number; porSku: Record<string, number> }>; vacio: string }) {
  if (!rutas.length) return <p className="text-[12.5px] text-[var(--ls-t4)]">{vacio}</p>
  const interna = (clave: string) => clave.startsWith('A:')
  return (
    <ul className="space-y-0.5">
      {rutas.slice(0, 10).map((r) => (
        <li key={r.clave}>
          <button type="button" onClick={() => ctx.elegir({ ruta: r.clave })} className="flex w-full items-start justify-between gap-2 rounded-[10px] px-2 py-1.5 text-left text-[12.5px] hover:bg-[var(--ls-sup2)]">
            <span className="min-w-0">
              <span className={cx('inline-flex items-center gap-1 text-[var(--ls-t1)]', interna(r.clave) && 'font-mono text-[12px]')}>
                {r.de} <ArrowRight className={cx('h-3 w-3', interna(r.clave) ? 'text-[var(--ls-mod-remesas)]' : 'text-[var(--ls-acc)]')} aria-hidden /> {r.a}
              </span>
              <span className="block truncate text-[11.5px] text-[var(--ls-t4)]">
                {Object.entries(r.porSku)
                  .sort((x, y) => y[1] - x[1])
                  .map(([s, n]) => `${ctx.corto(s) || s} ${n}`)
                  .join(' · ')}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums text-[var(--ls-t1)]">{uds(r.unidades)}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

function ListaEnvios({ ctx, envios, conPais = false }: { ctx: Contexto; envios: readonly EnvioDeCamino[]; conPais?: boolean }) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const hoy = new Date().toISOString().slice(0, 10)
  return (
    <ul className="space-y-2">
      {envios.map((e) => {
        const estado = ESTADO_INBOUND_TEXTO[e.estado]?.texto ?? e.estado
        const enviadas = e.lineas.reduce((s, l) => s + l.enviadas, 0)
        const recibidas = e.lineas.reduce((s, l) => s + l.recibidas, 0)
        return (
          <li key={e.envio} className="overflow-hidden rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-fondo)]">
            <button type="button" onClick={() => setAbierto(abierto === e.envio ? null : e.envio)} className="w-full px-3 py-2.5 text-left hover:bg-[var(--ls-sup2)]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 truncate text-[13px] text-[var(--ls-t1)]">{e.remesa ?? e.nombre ?? e.envio}</span>
                <span className={cx('shrink-0 text-[13px] font-semibold tabular-nums', e.parado ? 'text-[var(--ls-t4)] line-through' : 'text-[var(--ls-t1)]')}>{uds(e.pendientes)}</span>
              </div>
              <p className="mt-0.5 text-[11.5px] text-[var(--ls-t4)]">
                <span className="font-mono">{e.envio}</span> · {estado}
                {e.centro ? ` · ${e.centro}` : ''}
                {conPais && e.pais ? ` (${nombreDe(e.pais)})` : ''}
                {e.salio ? ` · ${e.salio > hoy ? 'sale' : 'salió'} el ${fechaCorta(e.salio)}` : ''}
              </p>
              {enviadas > 0 && <Barra valor={recibidas} maximo={enviadas} className="mt-2" color="var(--ls-e-verde)" />}
              {recibidas > 0 && <p className="mt-1 text-[11px] tabular-nums text-[var(--ls-t4)]">{`${entero(recibidas)} de ${entero(enviadas)} recibidas`}</p>}
              {e.parado && <p className="mt-1 text-[11.5px] text-[var(--ls-e-ambar)]">Dudoso: lleva demasiado tiempo así; lo que falta probablemente ya no entra (no cuenta en «de camino»)</p>}
            </button>
            {abierto === e.envio && (
              <ul className="space-y-2 border-t border-[var(--ls-linea)] px-3 py-2.5">
                {e.lineas
                  .slice()
                  .sort((a, b) => b.enviadas - b.recibidas - (a.enviadas - a.recibidas))
                  .map((l) => (
                    <FilaProducto
                      key={l.sku}
                      ctx={ctx}
                      sku={l.sku}
                      derecha={entero(Math.max(0, l.enviadas - l.recibidas))}
                      abajo={<p className="text-[11px] tabular-nums text-[var(--ls-t4)]">{`${entero(l.recibidas)} de ${entero(l.enviadas)} recibidas`}</p>}
                    />
                  ))}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/* ------------------------------------------------------------------ */
/* Un país                                                             */
/* ------------------------------------------------------------------ */

type PestanaPais = 'stock' | 'llegando' | 'historial'

function PanelPais({ ctx, clienteId, pais, onCerrar }: { ctx: Contexto; clienteId: string; pais: string; onCerrar: () => void }) {
  const { foto } = ctx
  const [pestana, setPestana] = useState<PestanaPais>('stock')
  const p = foto.paises.find((x) => x.pais === pais)
  const envios = foto.llegando.filter((e) => e.pais === pais)
  const llega = envios.filter((e) => !e.parado).reduce((s, e) => s + e.pendientes, 0)
  const d = diasDeStock(p?.unidades ?? 0, ctx.vendidas(pais))
  return (
    <div>
      <Cabecera titulo={nombreDe(pais)} sub={`${entero(ctx.vendidas(pais))} vendidas en 30 días`} onCerrar={onCerrar} etiqueta={foto.zona === 'eeuu' ? 'Ver todo EE. UU.' : 'Ver toda Europa'} icono={<Silueta pais={pais} className="h-10 w-10" />} />
      <div className="grid grid-cols-3 divide-x divide-[var(--ls-linea)] border-b border-[var(--ls-linea)]">
        <MiniCifra titulo="Stock" valor={entero(p?.unidades ?? 0)} />
        <MiniCifra titulo="Le dura" valor={textoDias(d)} tono={colorDias(d)} />
        <MiniCifra titulo="De camino" valor={entero(llega)} />
      </div>
      <div className="border-b border-[var(--ls-linea)] px-4 py-3">
        <Segmentado
          tamano="sm"
          anchoCompleto
          etiqueta={`Qué ver del ${ctx.t.region}`}
          valor={pestana}
          onCambio={setPestana}
          opciones={[
            { id: 'stock', texto: 'Stock' },
            { id: 'llegando', texto: 'Llegando', cuenta: envios.length || undefined },
            { id: 'historial', texto: 'Historial' },
          ]}
        />
      </div>
      {pestana === 'stock' && <StockDePais ctx={ctx} pais={pais} />}
      {pestana === 'llegando' && (
        <div className="px-4 py-3">
          {envios.length === 0 ? <p className="text-[12.5px] text-[var(--ls-t4)]">No hay ningún envío de camino a los almacenes de {nombreDe(pais)}.</p> : <ListaEnvios ctx={ctx} envios={envios} />}
        </div>
      )}
      {pestana === 'historial' && <Historial ctx={ctx} clienteId={clienteId} pais={pais} />}
    </div>
  )
}

function MiniCifra({ titulo, valor, tono }: { titulo: string; valor: string; tono?: string }) {
  return (
    <div className="px-4 py-2.5">
      <p className="text-[10.5px] font-medium uppercase tracking-[0.07em] text-[var(--ls-t4)]">{titulo}</p>
      <p className={cx('mt-0.5 text-[16px] font-semibold tabular-nums', tono ?? 'text-[var(--ls-t1)]')}>{valor}</p>
    </div>
  )
}

function StockDePais({ ctx, pais }: { ctx: Contexto; pais: string }) {
  const { foto } = ctx
  const t = foto.traslados[ctx.periodo]
  const p = foto.paises.find((x) => x.pais === pais)
  const almacenes = foto.almacenes.filter((a) => a.pais === pais && (a.unidades > 0 || a.enTraslado > 0))
  const maxAlmacen = Math.max(1, ...almacenes.map((a) => a.unidades))
  const skus = Object.entries(p?.porSku ?? {}).sort((a, b) => b[1] - a[1])
  const maxSku = Math.max(1, ...skus.map(([, n]) => n))
  const [todos, setTodos] = useState(false)
  const skusVisibles = todos ? skus : skus.slice(0, 30)
  const enTrasladoSku: Record<string, number> = {}
  for (const a of almacenes) for (const [s, n] of Object.entries(a.enTrasladoPorSku ?? {})) enTrasladoSku[s] = (enTrasladoSku[s] ?? 0) + n
  const rutas = [
    ...t.flujos.filter((f) => f.de === pais || f.a === pais).map((f) => ({ clave: `P:${f.de}>${f.a}`, de: nombreDe(f.de), a: nombreDe(f.a), unidades: f.unidades, porSku: f.porSku })),
    ...t.internos.filter((f) => f.pais === pais).map((f) => ({ clave: `A:${f.de}>${f.a}`, de: f.de, a: f.a, unidades: f.unidades, porSku: f.porSku })),
  ].sort((a, b) => b.unidades - a.unidades)

  return (
    <div className="divide-y divide-[var(--ls-linea)]">
      <div className="px-4 py-3">
        <Titulo>Productos</Titulo>
        {skus.length === 0 ? (
          <p className="text-[12.5px] text-[var(--ls-t4)]">Ahora no hay stock vendible aquí.</p>
        ) : (
          <ul className="space-y-3">
            {skusVisibles.map(([sku, n]) => {
              const v = ctx.vendidas(pais, sku)
              const d = diasDeStock(n, v)
              return (
                <li key={sku}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] text-[var(--ls-t1)]">{ctx.corto(sku) || sku}</p>
                      <p className="font-mono text-[11px] text-[var(--ls-t4)]">{sku}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[13.5px] font-semibold tabular-nums text-[var(--ls-t1)]">{entero(n)}</p>
                      <p className={cx('text-[11.5px] tabular-nums', colorDias(d))}>
                        {textoDias(d)}
                        {v > 0 ? <span className="text-[var(--ls-t4)]"> · {porDia(v)}</span> : null}
                      </p>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <Barra valor={n} maximo={maxSku} className="flex-1" />
                    {enTrasladoSku[sku] ? <span className="shrink-0 text-[11px] tabular-nums text-[var(--ls-acc)]">{enTrasladoSku[sku]} en traslado</span> : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
        {skus.length > skusVisibles.length && (
          <div className="mt-2">
            <Boton variante="fantasma" tamano="sm" onClick={() => setTodos(true)}>
              Ver los {entero(skus.length)} productos
            </Boton>
          </div>
        )}
      </div>
      <div className="px-4 py-3">
        <Titulo>Almacenes · cierre del {fechaCorta(foto.diaAlmacenes)}</Titulo>
        {almacenes.length === 0 ? (
          <p className="text-[12.5px] text-[var(--ls-t4)]">Sin almacenes con stock.</p>
        ) : (
          <ul className="grid grid-cols-2 gap-1.5">
            {almacenes.map((a) => (
              <li key={a.centro}>
                <button type="button" onClick={() => ctx.elegir({ almacen: a.centro, ruta: null })} className="w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-fondo)] px-2.5 py-2 text-left hover:border-[var(--ls-linea2)] hover:bg-[var(--ls-sup2)]">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-mono text-[12px] text-[var(--ls-t1)]">{a.centro}</span>
                    <span className="text-[13px] font-semibold tabular-nums text-[var(--ls-t1)]">{entero(a.unidades)}</span>
                  </div>
                  <Barra valor={a.unidades} maximo={maxAlmacen} className="mt-1.5" color="var(--ls-t3)" />
                  {a.enTraslado > 0 && <p className="mt-1 text-[10.5px] tabular-nums text-[var(--ls-acc)]">+{a.enTraslado} en traslado</p>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="px-4 py-3">
        <Titulo>Traslados · {t.dias} días</Titulo>
        <ListaRutas ctx={ctx} rutas={rutas} vacio="Sin traslados en estos días." />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Un almacén y una ruta                                               */
/* ------------------------------------------------------------------ */

function DetalleAlmacen({ ctx, centro, onCerrar }: { ctx: Contexto; centro: string; onCerrar: () => void }) {
  const { foto } = ctx
  const a = foto.almacenes.find((x) => x.centro === centro)
  const t = foto.traslados[ctx.periodo]
  const salen = t.internos.filter((f) => f.de === centro)
  const entran = t.internos.filter((f) => f.a === centro)
  const llegan = foto.llegando.filter((e) => e.centro === centro)
  if (!a) return <Cabecera titulo={centro} sub="Sin datos de este almacén" onCerrar={onCerrar} etiqueta={`Volver al ${ctx.t.region}`} />
  return (
    <div className="divide-y divide-[var(--ls-linea)]">
      <Cabecera
        titulo={<span className="font-mono">{centro}</span>}
        sub={`Almacén de Amazon en ${a.pais ? nombreDe(a.pais) : '—'} · cierre del ${fechaCorta(foto.diaAlmacenes)}`}
        onCerrar={onCerrar}
        etiqueta={`Volver al ${ctx.t.region}`}
        icono={
          <span className="grid h-10 w-10 place-items-center rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-fondo)]">
            <Warehouse className="h-5 w-5 text-[var(--ls-t2)]" aria-hidden />
          </span>
        }
      />
      <div className="grid grid-cols-2 divide-x divide-[var(--ls-linea)]">
        <MiniCifra titulo="Stock" valor={entero(a.unidades)} />
        <MiniCifra titulo="En traslado" valor={entero(a.enTraslado)} tono={a.enTraslado > 0 ? 'text-[var(--ls-acc)]' : undefined} />
      </div>
      <div className="px-4 py-3">
        <Titulo>Lo que tiene</Titulo>
        <ListaPorSku ctx={ctx} porSku={a.porSku} />
      </div>
      {a.enTraslado > 0 && (
        <div className="px-4 py-3">
          <Titulo>En traslado ahora</Titulo>
          <ListaPorSku ctx={ctx} porSku={a.enTrasladoPorSku} />
        </div>
      )}
      {(salen.length > 0 || entran.length > 0) && (
        <div className="px-4 py-3">
          <Titulo>Traslados con otros almacenes del {ctx.t.region} · {t.dias} días</Titulo>
          <ListaRutas
            ctx={ctx}
            rutas={[...entran, ...salen].sort((x, y) => y.unidades - x.unidades).map((f) => ({ clave: `A:${f.de}>${f.a}`, de: f.de, a: f.a, unidades: f.unidades, porSku: f.porSku }))}
            vacio=""
          />
        </div>
      )}
      {llegan.length > 0 && (
        <div className="px-4 py-3">
          <Titulo>Envíos de camino a este almacén</Titulo>
          <ListaEnvios ctx={ctx} envios={llegan} />
        </div>
      )}
    </div>
  )
}

function DetalleRuta({ ctx, ruta, onCerrar }: { ctx: Contexto; ruta: string; onCerrar: () => void }) {
  const { foto } = ctx
  const t = foto.traslados[ctx.periodo]
  const [tipo, tramo] = ruta.split(':')
  const [de, a] = (tramo ?? '').split('>')
  const flujo = tipo === 'P' ? t.flujos.find((f) => f.de === de && f.a === a) : t.internos.find((f) => f.de === de && f.a === a)
  const paisInterno = tipo === 'A' ? t.internos.find((f) => f.de === de && f.a === a)?.pais ?? null : null
  const titulo =
    tipo === 'P' ? (
      <span className="inline-flex items-center gap-1.5">
        {nombreDe(de)} <ArrowRight className="h-4 w-4 text-[var(--ls-acc)]" aria-hidden /> {nombreDe(a)}
      </span>
    ) : (
      <span className="inline-flex items-center gap-1.5 font-mono">
        {de} <ArrowRight className="h-4 w-4 text-[var(--ls-mod-remesas)]" aria-hidden /> {a}
      </span>
    )
  return (
    <div className="divide-y divide-[var(--ls-linea)]">
      <Cabecera
        titulo={titulo}
        sub={paisInterno ? `Dentro de ${nombreDe(paisInterno)}` : `De un ${ctx.t.region} a otro`}
        onCerrar={onCerrar}
        etiqueta="Cerrar la ruta"
        icono={
          tipo === 'P' ? (
            <span className="flex items-center gap-1">
              <Silueta pais={de} className="h-7 w-7" />
              <Silueta pais={a} className="h-7 w-7" />
            </span>
          ) : paisInterno ? (
            <Silueta pais={paisInterno} className="h-10 w-10" />
          ) : undefined
        }
      />
      <div className="grid grid-cols-2 divide-x divide-[var(--ls-linea)]">
        <MiniCifra titulo={`Movido en ${t.dias} días`} valor={uds(flujo?.unidades ?? 0)} />
        <MiniCifra titulo="Productos" valor={entero(Object.keys(flujo?.porSku ?? {}).length)} />
      </div>
      {flujo ? (
        <div className="px-4 py-3">
          <Titulo>Qué se ha movido</Titulo>
          <ListaPorSku ctx={ctx} porSku={flujo.porSku} />
          <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--ls-t4)]">
            Aproximado: Amazon da por separado lo que sale de un almacén y lo que entra en otro, y aquí se emparejan producto a producto.
          </p>
        </div>
      ) : (
        <p className="px-4 py-3 text-[12.5px] text-[var(--ls-t4)]">Sin traslados por esta ruta en los últimos {t.dias} días.</p>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* El historial                                                        */
/* ------------------------------------------------------------------ */

const TEXTO_TIPO: Record<TipoDeHistorial, string> = {
  recibido: 'Recibido',
  traslado_entra: 'Traslado: entra',
  traslado_sale: 'Traslado: sale',
  devolucion: 'Devolución',
  ajuste: 'Ajuste',
  retirada: 'Retirada',
}
const COLOR_TIPO: Record<TipoDeHistorial, string> = {
  recibido: 'bg-[var(--ls-e-verde)]',
  traslado_entra: 'bg-[var(--ls-mod-remesas)]',
  traslado_sale: 'bg-[var(--ls-acc)]',
  devolucion: 'bg-[var(--ls-t3)]',
  ajuste: 'bg-[var(--ls-e-ambar)]',
  retirada: 'bg-[var(--ls-e-rojo)]',
}
type FiltroHistorial = 'todo' | 'recibido' | 'traslados' | 'otros'
const deFiltro = (f: FiltroHistorial, t: TipoDeHistorial) =>
  f === 'todo' || (f === 'recibido' && t === 'recibido') || (f === 'traslados' && t.startsWith('traslado')) || (f === 'otros' && ['devolucion', 'ajuste', 'retirada'].includes(t))

const historiales = new Map<string, { dias: DiaDeHistorial[]; hasta: string | null }>()

function Historial({ ctx, clienteId, pais }: { ctx: Contexto; clienteId: string; pais: string }) {
  const clave = `${clienteId}|${pais}|${ctx.foto.leidoEn}`
  const [datos, setDatos] = useState(historiales.get(clave) ?? null)
  const [error, setError] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<FiltroHistorial>('todo')
  const [cuantos, setCuantos] = useState(12)

  useEffect(() => {
    if (historiales.has(clave)) return
    let vivo = true
    fetch(`/api/fba/almacenes/historial?cliente=${clienteId}&pais=${pais}`, { cache: 'no-store' })
      .then(async (r) => {
        const j = await r.json().catch(() => null)
        if (!r.ok || !j) throw new Error(j?.error ?? `Error ${r.status}`)
        return j as { dias: DiaDeHistorial[]; hasta: string | null }
      })
      .then((j) => {
        historiales.set(clave, j)
        if (vivo) setDatos(j)
      })
      .catch((e: unknown) => vivo && setError(e instanceof Error ? e.message : 'No se ha podido leer el historial'))
    return () => {
      vivo = false
    }
  }, [clave, clienteId, pais])

  if (error) return <p className="px-4 py-3 text-[12.5px] text-[var(--ls-e-rojo)]">{error}</p>
  if (!datos)
    return (
      <p className="flex items-center gap-2 px-4 py-6 text-[12.5px] text-[var(--ls-t3)]">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Leyendo los movimientos…
      </p>
    )

  const dias = datos.dias
    .map((d) => ({ ...d, apuntes: d.apuntes.filter((a) => deFiltro(filtro, a.tipo)), vendidas: filtro === 'todo' ? d.vendidas : ({} as Record<string, number>) }))
    .filter((d) => d.apuntes.length > 0 || Object.keys(d.vendidas).length > 0)

  return (
    <div className="px-4 py-3">
      <Segmentado
        tamano="sm"
        anchoCompleto
        etiqueta="Qué movimientos ver"
        valor={filtro}
        onCambio={(f) => {
          setFiltro(f)
          setCuantos(12)
        }}
        opciones={[
          { id: 'todo', texto: 'Todo' },
          { id: 'recibido', texto: 'Recibido' },
          { id: 'traslados', texto: 'Traslados' },
          { id: 'otros', texto: 'Otros' },
        ]}
      />
      {dias.length === 0 ? (
        <p className="mt-3 text-[12.5px] text-[var(--ls-t4)]">Ningún movimiento así en los últimos 45 días.</p>
      ) : (
        <ol className="mt-3 space-y-3">
          {dias.slice(0, cuantos).map((d) => {
            const vendidas = Object.entries(d.vendidas).filter(([, n]) => n > 0)
            const totalVendidas = vendidas.reduce((s, [, n]) => s + n, 0)
            return (
              <li key={d.fecha}>
                <p className="mb-1 text-[11.5px] font-semibold text-[var(--ls-t3)]">{fechaLarga(d.fecha)}</p>
                <ul className="space-y-1 border-l border-[var(--ls-linea2)] pl-3">
                  {d.apuntes.map((a, i) => (
                    <li key={i} className="relative flex items-start justify-between gap-3 text-[12.5px]">
                      <span className={cx('absolute -left-[15.5px] top-[6px] h-[7px] w-[7px] rounded-full', COLOR_TIPO[a.tipo])} aria-hidden />
                      <span className="min-w-0">
                        <span className="text-[var(--ls-t1)]">{TEXTO_TIPO[a.tipo]}</span>
                        <span className="text-[var(--ls-t3)]"> · {ctx.corto(a.sku) || a.sku}</span>
                        <span className="block text-[11px] text-[var(--ls-t4)]">
                          <span className="font-mono">{a.sku}</span>
                          {a.centro ? ` · ${a.centro}` : ''}
                          {a.referencia ? ` · ${a.referencia}` : ''}
                        </span>
                      </span>
                      <span className={cx('shrink-0 font-semibold tabular-nums', a.cantidad > 0 ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t3)]')}>
                        {a.cantidad > 0 ? '+' : '−'}
                        {entero(Math.abs(a.cantidad))}
                      </span>
                    </li>
                  ))}
                  {totalVendidas > 0 && (
                    <li className="relative flex items-start justify-between gap-3 text-[12.5px]">
                      <span className="absolute -left-[15.5px] top-[6px] h-[7px] w-[7px] rounded-full bg-[var(--ls-t4)]" aria-hidden />
                      <span className="min-w-0">
                        <span className="text-[var(--ls-t2)]">Vendido</span>
                        <span className="block truncate text-[11px] text-[var(--ls-t4)]">
                          {vendidas
                            .sort((x, y) => y[1] - x[1])
                            .map(([s, n]) => `${ctx.corto(s) || s} ${n}`)
                            .join(' · ')}
                        </span>
                      </span>
                      <span className="shrink-0 tabular-nums text-[var(--ls-t3)]">−{entero(totalVendidas)}</span>
                    </li>
                  )}
                </ul>
              </li>
            )
          })}
        </ol>
      )}
      {dias.length > cuantos && (
        <div className="mt-3">
          <Boton variante="fantasma" tamano="sm" onClick={() => setCuantos((n) => n + 15)}>
            Ver días anteriores
          </Boton>
        </div>
      )}
      <p className="mt-3 text-[11px] text-[var(--ls-t4)]">Del libro mayor de Amazon (últimos 45 días{datos.hasta ? `, leído hasta el ${fechaCorta(datos.hasta)}` : ''}).</p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* La tabla                                                            */
/* ------------------------------------------------------------------ */

function TablaProductos({ ctx, pais, onPais }: { ctx: Contexto; pais: string | null; onPais: (p: string | null) => void }) {
  const { foto } = ctx
  const paises = foto.paises.map((p) => p.pais)
  // Con muchos estados la tabla no cabe: las 8 regiones con más stock (y la abierta); el total sigue siendo de todas
  const columnas = paises.filter((p, i) => i < 8 || p === pais)
  const skus = Array.from(new Set(foto.paises.flatMap((p) => Object.keys(p.porSku))))
    .map((sku) => ({ sku, total: foto.paises.reduce((s, p) => s + (p.porSku[sku] ?? 0), 0) }))
    .sort((a, b) => b.total - a.total)
  const [todos, setTodos] = useState(false)
  if (skus.length === 0) return null
  const visibles = todos ? skus : skus.slice(0, 25)
  const maxCelda = Math.max(1, ...foto.paises.flatMap((p) => Object.values(p.porSku)))
  const vendidasEuropa = (sku: string) => paises.reduce((s, p) => s + ctx.vendidas(p, sku), 0)
  return (
    <div className="overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
      <div className="flex items-baseline justify-between gap-2 border-b border-[var(--ls-linea)] px-4 py-3">
        <p className="text-[14px] font-semibold text-[var(--ls-t1)]">
          Cada producto en cada {ctx.t.region}
          {columnas.length < paises.length && <span className="ml-1.5 text-[12px] font-normal text-[var(--ls-t4)]">({columnas.length} de {paises.length}, los de más stock)</span>}
        </p>
        <p className="text-[11.5px] text-[var(--ls-t4)]">Más intenso = más stock · debajo, cuánto le dura</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-[12.5px]">
          <thead>
            <tr className="border-b border-[var(--ls-linea)] text-[11px] text-[var(--ls-t4)]">
              <th className="px-4 py-2.5 text-left font-medium uppercase tracking-[0.07em]">Producto</th>
              {columnas.map((p) => (
                <th key={p} className={cx('px-3 py-2 text-right font-medium', pais === p && 'bg-[var(--ls-sup2)]')}>
                  <button type="button" onClick={() => onPais(pais === p ? null : p)} className="inline-flex items-center gap-1.5 hover:text-[var(--ls-t1)]">
                    <Silueta pais={p} className="h-4 w-4" />
                    <span className={cx('tracking-[0.04em]', pais === p ? 'text-[var(--ls-t1)]' : '')} title={nombreDe(p)}>
                      {codigoCorto(p)}
                    </span>
                  </button>
                </th>
              ))}
              <th className="px-4 py-2.5 text-right font-medium uppercase tracking-[0.07em]">{ctx.t.lugar}</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map(({ sku, total }) => {
              const dTotal = diasDeStock(total, vendidasEuropa(sku))
              return (
                <tr key={sku} className="border-b border-[var(--ls-linea)] last:border-0">
                  <td className="max-w-[280px] px-4 py-2">
                    <p className="truncate text-[12.5px] text-[var(--ls-t1)]">{ctx.corto(sku) || sku}</p>
                    <p className="font-mono text-[11px] text-[var(--ls-t4)]">{sku}</p>
                  </td>
                  {columnas.map((p) => {
                    const n = foto.paises.find((x) => x.pais === p)?.porSku[sku] ?? 0
                    const d = diasDeStock(n, ctx.vendidas(p, sku))
                    return (
                      <td
                        key={p}
                        className="px-3 py-2 text-right tabular-nums"
                        style={{ background: n > 0 ? `color-mix(in srgb, var(--ls-mod-remesas) ${Math.round(5 + 23 * Math.sqrt(n / maxCelda))}%, transparent)` : pais === p ? 'var(--ls-sup2)' : undefined }}
                      >
                        <span className={n > 0 ? 'font-medium text-[var(--ls-t1)]' : 'text-[var(--ls-t4)]'}>{n > 0 ? entero(n) : '—'}</span>
                        {n > 0 && <span className={cx('block text-[10.5px]', colorDias(d))}>{textoDias(d)}</span>}
                      </td>
                    )
                  })}
                  <td className="px-4 py-2 text-right tabular-nums">
                    <span className="font-semibold text-[var(--ls-t1)]">{entero(total)}</span>
                    <span className={cx('block text-[10.5px]', colorDias(dTotal))}>{textoDias(dTotal)}</span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {skus.length > visibles.length && (
        <div className="border-t border-[var(--ls-linea)] px-4 py-2">
          <Boton variante="fantasma" tamano="sm" onClick={() => setTodos(true)}>
            Ver los {entero(skus.length)} productos
          </Boton>
        </div>
      )}
    </div>
  )
}

'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import {
  AlertTriangle, ArrowRight, BarChart3, Boxes, CalendarClock, Check, ChevronDown, ClipboardList, Hourglass, PackageCheck, PackageX, Pin, Timer, Truck, Warehouse, X,
} from 'lucide-react'
import { Boton } from '@/components/ui-ls/Boton'
import { CifraAnimada } from '@/components/ui-ls/Kpi'
import { Esqueleto } from '@/components/ui-ls/Esqueleto'
import { EstadoVacio } from '@/components/ui-ls/EstadoVacio'
import { haceCuanto, mezcla } from '@/components/ui-ls/utilidades'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import {
  curvaSuave, diasDeStock, enviosQueNoLlegan, hitosDelEnvio, llegadaDeEnvio, mediaMovilDias, nombreDeEnvio, proximoEnvio, repartoDelPlan, ritmoDe, ventasFrenteAntes,
  type ClaveHito,
} from '@/lib/fba/hoy-cliente'
import { TRAMOS_EDAD } from '@/lib/fba/inventario'
import type { NotaCliente } from '@/lib/fba/notas-cliente'
import type { LineaPlan, PlanCliente } from '@/lib/fba/plan-tipos'
import { decimal, diasEntre, dinero, entero, fechaCorta, sumarDias } from '../formato'
import { BandaDeCalidad } from '../comun/BandaDeCalidad'
import { ESTADO_STOCK, avisosDeBanda, estadoDeStock, type EstadoStock } from '../comun/estilo-plan'
import { Producto } from '../comun/Producto'
import type { CallbacksRemesas, ClienteRemesas, SesionRemesas } from '../comun/tipos-ui'
import { cx } from '../comun/ui'
import { useAgencia } from '../comun/useAgencia'
import { usePlan } from '../comun/usePlan'
import { useInventario } from '../inventario/useInventario'

/**
 * «HOY» DE UN CLIENTE (`?vista=cliente&seccion=hoy`): la pantalla de entrada de la agencia en cada cliente.
 *
 * 16 dic 2026, Raúl: «que el empleado sepa cómo está su stock en FBA, roturas, tiempo en almacén… visualmente potente y que dé gusto trabajar
 * ahí». Rehecha esa misma noche («se ve como el ojete»): menos cajas iguales, más jerarquía, gráficas propias en SVG y movimiento suave.
 *
 *   1. Notas fijadas de la Ficha.
 *   2. EL SIGUIENTE ENVÍO, a lo grande: cuenta atrás, el viaje por hitos (avisar → sale → llega a Amazon → a la venta) con «hoy» encima,
 *      cuántos productos se agotan antes de que llegue y los avisos de los datos plegados en un botón.
 *   3. El pulso: vendibles, de camino, cobertura, ventas de 30 días (con su curva) y pedidos en marcha.
 *   4. Cómo está el stock (dónut) junto a LA PISTA: cada producto con una barra de los días que le quedan sobre la misma regla de 60 días y la
 *      línea de «si sale hoy». El dónut filtra la pista (por defecto, lo que hay que reponer).
 *   5. Ventas de 90 días (curva de la media de 7 días sobre las barras de cada día) y lo que va de camino (con retrasos de verdad).
 *   6. Tiempo en almacén: histograma de antigüedad y lo que cuesta.
 *
 * Todo sale de lo que ya calculan el plan (usePlan, el mismo que «Reponer») y el inventario (useInventario, el mismo que «Stock»): las dos
 * lecturas se recuerdan 5 min. Solo agencia. Las animaciones usan transform/opacity y respetan «reducir movimiento».
 */

export const ACENTO = 'var(--ls-mod-remesas)'
const H = 60
const ORDEN_SALUD: EstadoStock[] = ['agotado', 'urgente', 'bajo', 'ok', 'exceso', 'parado', 'sin_ventas']
const PARA_REPONER: EstadoStock[] = ['agotado', 'urgente', 'bajo']
export const SUAVE = [0.22, 1, 0.36, 1] as const

type Filtro = 'reponer' | 'todas' | EstadoStock

interface FilaPista {
  l: LineaPlan
  estado: EstadoStock
  dias: number | null
  ritmo: number
}

const colorDe = (e: EstadoStock) => COLOR_ESTADO[ESTADO_STOCK[e].tono]

/** Una caja de la pantalla: superficie con velo de luz arriba */
export const CAJA = 'relative min-w-0 overflow-hidden rounded-[22px] border border-[var(--ls-linea)] shadow-[var(--ls-sombra-1)]'
export const FONDO_CAJA = { background: 'var(--ls-velo), var(--ls-sup)' }

export const entra = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.5, delay: Math.min(i, 10) * 0.05, ease: SUAVE },
})

function ordenDePista(a: FilaPista, b: FilaPista): number {
  const pa = a.estado === 'agotado' ? 0 : a.dias == null ? 2 : 1
  const pb = b.estado === 'agotado' ? 0 : b.dias == null ? 2 : 1
  if (pa !== pb) return pa - pb
  if (pa === 1 && a.dias !== b.dias) return (a.dias ?? 0) - (b.dias ?? 0)
  return b.ritmo - a.ritmo
}

export function HoyCliente({ sesion, cliente, callbacks }: { sesion: SesionRemesas; cliente: ClienteRemesas; callbacks: CallbacksRemesas }) {
  const datos = usePlan(cliente.id, { todas: true })
  const inv = useInventario(cliente.id)
  const notas = useAgencia<{ notas: NotaCliente[]; migracion399: boolean }>(`/api/fba/notas?cliente=${cliente.id}`, { que: 'No se han podido leer las anotaciones' })
  const plan = datos.plan && datos.deAgencia ? (datos.plan as PlanCliente) : null
  const ir = callbacks.onIrA
  const [filtro, setFiltro] = useState<Filtro>('reponer')

  const calc = useMemo(() => {
    if (!plan) return null
    const L = plan.plazo.hastaLaVenta
    const filas: FilaPista[] = []
    const cuenta = new Map<EstadoStock, number>()
    for (const l of plan.lineas) {
      const estado = estadoDeStock(l, plan.ajustes.coberturaMaxima)
      if (estado === 'sin_datos') continue
      cuenta.set(estado, (cuenta.get(estado) ?? 0) + 1)
      filas.push({ l, estado, dias: diasDeStock(l), ritmo: ritmoDe(l) })
    }
    filas.sort(ordenDePista)
    return {
      L,
      filas,
      salud: ORDEN_SALUD.map((e) => ({ e, n: cuenta.get(e) ?? 0 })).filter((x) => x.n > 0),
      proximo: proximoEnvio(datos.envios, plan.envios),
      reparto: repartoDelPlan(plan.envios),
      perdidos: enviosQueNoLlegan(plan.enCamino, plan.hoy),
      noLlegan: filas.filter((f) => f.ritmo > 0 && f.dias != null && f.dias < L).length,
      // Lo próximo que se agota (de lo que aún tiene stock)
      proxima: filas.find((f) => f.estado !== 'agotado' && f.ritmo > 0 && f.dias != null) ?? null,
    }
  }, [plan, datos.envios])

  if (!plan || !calc) {
    if (datos.cargando) {
      return (
        <div className="space-y-5" role="status" aria-label="Cargando el día del cliente">
          <Esqueleto className="h-[300px] rounded-[26px]" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <Esqueleto key={i} className="h-[132px] rounded-[20px]" />)}</div>
          <div className="grid gap-5 xl:grid-cols-[minmax(300px,0.82fr)_minmax(0,2.18fr)]">
            <Esqueleto className="h-[420px] rounded-[22px]" />
            <Esqueleto className="h-[420px] rounded-[22px]" />
          </div>
        </div>
      )
    }
    return (
      <EstadoVacio
        icono={Boxes}
        acento="remesas"
        titulo={datos.error ? 'No se ha podido leer el plan' : 'Todavía no hay plan para este cliente'}
        descripcion={datos.error ?? 'Sale del stock y las ventas de Amazon. Si el cliente acaba de conectarse, aparece tras la primera lectura.'}
        accion={{ texto: 'Volver a intentar', onClick: () => datos.recargar() }}
      />
    )
  }

  const hoy = plan.hoy
  const moneda = plan.moneda
  const r = plan.resumen
  const fijadas = (notas.datos?.notas ?? []).filter((n) => n.fijada).slice(0, 3)
  const invR = inv.datos?.resumen ?? null
  const porDia = inv.datos?.porDia ?? null
  const recibidas = plan.enCamino.reduce((s, e) => s + e.recibidas, 0)
  const enviadas = plan.enCamino.reduce((s, e) => s + e.unidades, 0)

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-w-0 space-y-5 pb-16">
        {fijadas.length > 0 && <NotasFijadas notas={fijadas} onAbrir={() => ir('cliente', 'ficha', { cliente: cliente.id })} />}

        <motion.div {...entra(0)}>
          <Hero
            proximo={calc.proximo}
            reparto={calc.reparto}
            plan={plan}
            noLlegan={calc.noLlegan}
            sesion={sesion}
            cliente={cliente}
            onPreparar={() => ir('cliente', 'planificador', { cliente: cliente.id })}
            onAbrir={calc.proximo?.id ? () => callbacks.onAbrirEnvioPropuesto(calc.proximo!.id!) : undefined}
            onFicha={() => ir('cliente', 'ficha', { cliente: cliente.id })}
          />
        </motion.div>

        {calc.perdidos.length > 0 && (
          <motion.div {...entra(1)}>
            <EnviosQueNoLlegan envios={calc.perdidos} hoy={hoy} onAbrir={(remesa) => ir('cliente', 'envios', { cliente: cliente.id, remesa })} />
          </motion.div>
        )}

        {/* ================= EL PULSO ================= */}
        <div className="ls-sin-barra -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-3 xl:grid-cols-5">
          <Pulso i={1} icono={PackageCheck} color={ACENTO} titulo="Vendibles en Amazon" valor={r.vendibles} pie={`${entero(r.referencias)} productos`}>
            <MiniSalud salud={calc.salud} />
          </Pulso>
          <Pulso
            i={2}
            icono={Truck}
            color={COLOR_ESTADO.azul}
            titulo="De camino"
            valor={r.deCamino}
            pie={plan.enCamino.length ? `${plan.enCamino.length} envío${plan.enCamino.length === 1 ? '' : 's'} · ${enviadas ? Math.round((recibidas / enviadas) * 100) : 0}% recibido` : 'Nada en tránsito'}
            onClick={() => ir('cliente', 'envios', { cliente: cliente.id })}
          >
            <MiniBarra valor={enviadas ? recibidas / enviadas : 0} color={COLOR_ESTADO.azul} />
          </Pulso>
          <Pulso i={3} icono={Hourglass} color={colorDeCobertura(r.coberturaMediana, calc.L)} titulo="Cobertura" valor={r.coberturaMediana} sufijo=" días" pie={`Mediana · un envío tarda ${calc.L} d`}>
            <MiniCobertura dias={r.coberturaMediana} L={calc.L} />
          </Pulso>
          <Pulso
            i={4}
            icono={BarChart3}
            color={COLOR_ESTADO.verde}
            titulo="Vendidas en 30 días"
            valor={invR ? invR.vendidas30 : null}
            cargando={inv.cargando && !invR}
            pie={invR ? `${decimal(invR.ritmo30)} al día${invR.valorVentas30 > 0 ? ` · ${dinero(invR.valorVentas30, moneda)}` : ''}` : '—'}
            onClick={() => ir('cliente', 'ventas', { cliente: cliente.id })}
          >
            {porDia && <Chispa porDia={porDia} color={COLOR_ESTADO.verde} />}
          </Pulso>
          <Pulso
            i={5}
            icono={ClipboardList}
            color={COLOR_ESTADO.violeta}
            titulo="Pedidos en marcha"
            valor={cliente.contadores.propuestas}
            pie={cliente.contadores.listas ? `${cliente.contadores.listas} listo${cliente.contadores.listas === 1 ? '' : 's'} para enviar` : 'Preparándose con el cliente'}
            onClick={() => ir('cliente', 'propuestas', { cliente: cliente.id })}
          >
            <MiniPedidos total={cliente.contadores.propuestas} listos={cliente.contadores.listas ?? 0} />
          </Pulso>
        </div>

        {/* ================= ESTADO + PISTA ================= */}
        <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(300px,0.82fr)_minmax(0,2.18fr)]">
          <motion.div {...entra(6)} className="min-w-0">
            <EstadoDelStock salud={calc.salud} filtro={filtro} onFiltro={setFiltro} enRiesgo={r.eurosEnRiesgo} moneda={moneda} proxima={calc.proxima} hoy={hoy} />
          </motion.div>
          <motion.div {...entra(7)} className="min-w-0">
            <Pista filas={calc.filas} filtro={filtro} onFiltro={setFiltro} L={calc.L} hoy={hoy} onReponer={() => ir('cliente', 'planificador', { cliente: cliente.id })} />
          </motion.div>
        </div>

        {/* ================= VENTAS + DE CAMINO ================= */}
        <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
          <motion.div {...entra(8)} className="min-w-0">
            <Ventas porDia={porDia} cargando={inv.cargando} vendidas30={invR?.vendidas30 ?? null} valor30={invR?.valorVentas30 ?? 0} moneda={moneda} onVer={() => ir('cliente', 'ventas', { cliente: cliente.id })} />
          </motion.div>
          <motion.div {...entra(9)} className="min-w-0">
            <DeCamino envios={plan.enCamino} hoy={hoy} plazo={plan.plazo} onAbrir={(remesa) => ir('cliente', 'envios', { cliente: cliente.id, remesa })} onTodos={() => ir('cliente', 'envios', { cliente: cliente.id })} />
          </motion.div>
        </div>

        <motion.div {...entra(10)}>
          <Almacen inv={inv.datos} cargando={inv.cargando} moneda={moneda} onVer={() => ir('cliente', 'stock', { cliente: cliente.id })} />
        </motion.div>

        {datos.pasada?.calculadoAt && <p className="text-center text-[11.5px] text-[var(--ls-t4)]">Plan calculado {haceCuanto(datos.pasada.calculadoAt)} · se recalcula solo cada noche</p>}
      </div>
    </MotionConfig>
  )
}

/* ================================================================== */
/* Piezas comunes                                                      */
/* ================================================================== */

function colorDeCobertura(d: number | null, L: number): string {
  if (d == null) return COLOR_ESTADO.verde
  return d < L ? COLOR_ESTADO.rojo : d < L + 14 ? COLOR_ESTADO.ambar : COLOR_ESTADO.verde
}

export function Titulo({ icono: Icono, color, children, sub, derecha }: { icono: typeof Truck; color: string; children: ReactNode; sub?: ReactNode; derecha?: ReactNode }) {
  return (
    <header className="flex min-w-0 items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[12px]" style={{ background: mezcla(color, 14), color, boxShadow: `inset 0 0 0 1px ${mezcla(color, 22)}` }}>
          <Icono className="h-[17px] w-[17px]" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="truncate text-[15.5px] font-semibold tracking-[-0.01em] text-[var(--ls-t1)]">{children}</h3>
          {sub && <p className="truncate text-[12.5px] text-[var(--ls-t3)]">{sub}</p>}
        </div>
      </div>
      {derecha}
    </header>
  )
}

export function Enlace({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--ls-linea)] px-3 py-1.5 text-[12px] font-medium text-[var(--ls-t2)] transition-colors hover:border-[var(--ls-linea2)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]"
    >
      {children}
      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
    </button>
  )
}

/**
 * Mide el ancho de un elemento (para las gráficas en píxeles). Con ref de función: el elemento puede aparecer DESPUÉS del primer render
 * (la gráfica de ventas espera a los datos); con un useRef + useEffect([]) se quedaba sin medir y la gráfica salía vacía (16 dic 2026).
 */
export function useAncho<T extends HTMLElement>(): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null)
  const [ancho, setAncho] = useState(0)
  useEffect(() => {
    if (!el) return
    setAncho(el.clientWidth)
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [setEl, ancho]
}

let siguienteId = 0
/** Un id estable para los degradados de cada SVG (useId de React trae «:» y no vale dentro de url(#…)) */
export function useIdSvg(prefijo: string): string {
  const id = useRef<string | null>(null)
  if (id.current === null) id.current = `${prefijo}-${++siguienteId}`
  return id.current
}

/* ================================================================== */
/* Notas fijadas                                                       */
/* ================================================================== */

function NotasFijadas({ notas, onAbrir }: { notas: NotaCliente[]; onAbrir: () => void }) {
  return (
    <div className={cx('grid min-w-0 gap-3', notas.length === 2 && 'sm:grid-cols-2', notas.length >= 3 && 'sm:grid-cols-3')}>
      {notas.map((n, i) => (
        <motion.button
          key={n.id}
          type="button"
          onClick={onAbrir}
          {...entra(i)}
          className="group relative flex min-w-0 items-start gap-2.5 overflow-hidden rounded-[16px] border py-3 pl-4 pr-3 text-left"
          style={{ borderColor: mezcla(COLOR_ESTADO.ambar, 28), background: `linear-gradient(135deg, ${mezcla(COLOR_ESTADO.ambar, 12)}, ${mezcla(COLOR_ESTADO.ambar, 4)})` }}
          title="Nota fijada en la Ficha del cliente"
        >
          <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: COLOR_ESTADO.ambar }} />
          <Pin className="mt-[2px] h-4 w-4 shrink-0 rotate-[20deg]" style={{ color: COLOR_ESTADO.ambar }} aria-hidden />
          <span className="min-w-0">
            <span className="line-clamp-2 whitespace-pre-line text-[13px] leading-[1.45] text-[var(--ls-t1)]">{n.texto}</span>
            <span className="mt-1 block text-[11px] text-[var(--ls-t4)]">{n.autorNombre ?? 'Alguien del equipo'}</span>
          </span>
        </motion.button>
      ))}
    </div>
  )
}

/* ================================================================== */
/* El siguiente envío                                                  */
/* ================================================================== */

function Hero({
  proximo,
  reparto,
  plan,
  noLlegan,
  sesion,
  cliente,
  onPreparar,
  onAbrir,
  onFicha,
}: {
  proximo: ReturnType<typeof proximoEnvio>
  reparto: ReturnType<typeof repartoDelPlan>
  plan: PlanCliente
  noLlegan: number
  sesion: SesionRemesas
  cliente: ClienteRemesas
  onPreparar: () => void
  onAbrir?: () => void
  onFicha: () => void
}) {
  const hoy = plan.hoy
  const dias = proximo ? diasEntre(hoy, proximo.salirAntesDe) : null
  const color = dias == null ? COLOR_ESTADO.verde : dias <= 0 ? COLOR_ESTADO.rojo : dias <= 7 ? COLOR_ESTADO.ambar : ACENTO
  const titulo =
    dias == null ? 'Nada que mandar todavía' : dias < 0 ? `Tenía que haber salido hace ${-dias} día${dias === -1 ? '' : 's'}` : dias === 0 ? 'Tiene que salir hoy' : dias === 1 ? 'Sale mañana' : `Sale en ${dias} días`
  const avisos = avisosDeBanda(plan.calidad, { hoy })
  const [verAvisos, setVerAvisos] = useState(false)
  const graves = avisos.some((a) => a.tono === 'rojo')
  const colorAvisos = graves ? COLOR_ESTADO.rojo : COLOR_ESTADO.ambar

  return (
    <section
      aria-label="Siguiente envío a Amazon"
      className="relative min-w-0 overflow-hidden rounded-[26px] border shadow-[var(--ls-sombra-2)]"
      style={{
        borderColor: mezcla(color, 26),
        background: `radial-gradient(900px 380px at 0% 0%, ${mezcla(color, 17)}, transparent 62%), radial-gradient(700px 320px at 100% 120%, ${mezcla(ACENTO, 10)}, transparent 65%), var(--ls-sup)`,
      }}
    >
      {/* Rejilla de puntos que se desvanece */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, color-mix(in srgb, var(--ls-t1) 8%, transparent) 1px, transparent 0)',
          backgroundSize: '22px 22px',
          maskImage: 'linear-gradient(115deg, black 0%, transparent 55%)',
          WebkitMaskImage: 'linear-gradient(115deg, black 0%, transparent 55%)',
        }}
      />
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${mezcla(color, 70)}, transparent)` }} />

      <div className="relative p-5 sm:p-7">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <p className="inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.14em]" style={{ color }}>
            <span className="relative flex h-2 w-2">
              {dias != null && dias <= 7 && <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 motion-reduce:animate-none" style={{ background: color }} />}
              <span className="relative inline-flex h-2 w-2 rounded-full" style={{ background: color }} />
            </span>
            Siguiente envío a Amazon
          </p>
          {avisos.length > 0 && (
            <button
              type="button"
              onClick={() => setVerAvisos((v) => !v)}
              aria-expanded={verAvisos}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-medium"
              style={{ borderColor: mezcla(colorAvisos, 35), color: colorAvisos, background: mezcla(colorAvisos, 8) }}
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
              {avisos.length} aviso{avisos.length === 1 ? '' : 's'} de los datos
              <ChevronDown className={cx('h-3.5 w-3.5 transition-transform', verAvisos && 'rotate-180')} aria-hidden />
            </button>
          )}
        </div>

        <AnimatePresence initial={false}>
          {verAvisos && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25, ease: SUAVE }} className="overflow-hidden">
              <div className="pt-4">
                <BandaDeCalidad calidad={plan.calidad} esAdmin={sesion.esAdmin} puedeEditar={cliente.puedeEditar} hoy={hoy} onPonerPlazos={cliente.puedeEditar ? onFicha : undefined} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-5 flex min-w-0 flex-col gap-6 lg:flex-row lg:items-center">
          <CuentaAtras dias={dias} color={color} />

          <div className="min-w-0 flex-1">
            <h2 className="text-[28px] font-semibold leading-[1.1] tracking-[-0.025em] text-[var(--ls-t1)] sm:text-[34px]">{titulo}</h2>
            {proximo ? (
              <p className="mt-2 text-[14px] leading-[1.6] text-[var(--ls-t2)]">
                {dias != null && dias >= 0 ? 'Antes del' : 'Era el'} <b className="font-semibold text-[var(--ls-t1)]">{fechaLarga(proximo.salirAntesDe)}</b>
                <span className="mx-2 text-[var(--ls-t4)]">·</span>
                <b className="font-semibold tabular-nums text-[var(--ls-t1)]">{entero(proximo.unidades)}</b> unidades de {entero(proximo.referencias)} producto{proximo.referencias === 1 ? '' : 's'}
                {proximo.cajas ? (
                  <>
                    <span className="mx-2 text-[var(--ls-t4)]">·</span>~{entero(proximo.cajas)} cajas
                  </>
                ) : null}
              </p>
            ) : (
              <p className="mt-2 text-[14px] leading-[1.6] text-[var(--ls-t2)]">
                Con lo que hay en Amazon y lo que ya va de camino no hace falta mandar nada.
                {plan.resumen.primeraRotura && <> Lo primero se agota el {fechaCorta(plan.resumen.primeraRotura, hoy)}.</>}
              </p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {noLlegan > 0 && (
                <Chip color={COLOR_ESTADO.rojo} icono={AlertTriangle}>
                  {noLlegan} producto{noLlegan === 1 ? '' : 's'} se agota{noLlegan === 1 ? '' : 'n'} antes de que llegue nada
                </Chip>
              )}
              {proximo?.eurosEnRiesgo ? <Chip color={COLOR_ESTADO.ambar}>{dinero(proximo.eurosEnRiesgo, plan.moneda)} en juego si se retrasa</Chip> : null}
              {proximo && !proximo.id && <Chip color="var(--ls-t3)">Calculado por el plan</Chip>}
              {plan.plazo.sinConfirmar && (
                <button type="button" onClick={onFicha} className="rounded-full">
                  <Chip color={COLOR_ESTADO.ambar} icono={Timer}>
                    Plazos sin confirmar
                  </Chip>
                </button>
              )}
            </div>
            {reparto && reparto.envios.length > 1 && (
              // Lo mismo que «Reponer»: el plan entero, no solo el primer envío (antes aquí 852 y allí 1.950 para la misma pregunta)
              <div className="mt-4 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-[12.5px] text-[var(--ls-t3)]">
                <span>
                  El plan reparte <b className="font-semibold tabular-nums text-[var(--ls-t1)]">{entero(reparto.unidades)}</b> uds. de {entero(reparto.productos)} productos en{' '}
                  {reparto.envios.length} envíos:
                </span>
                {reparto.envios.map((e, i) => (
                  <span
                    key={e.salirAntesDe}
                    className="inline-flex items-baseline gap-1.5 rounded-full border px-2.5 py-[3px] tabular-nums"
                    style={i === 0 ? { borderColor: mezcla(color, 40), background: mezcla(color, 10) } : { borderColor: 'var(--ls-linea)' }}
                    title={`${entero(e.unidades)} uds. de ${e.productos} producto${e.productos === 1 ? '' : 's'}: salir antes del ${fechaCorta(e.salirAntesDe, hoy)}`}
                  >
                    <span>{fechaCorta(e.salirAntesDe, hoy)}</span>
                    <b className="font-semibold text-[var(--ls-t1)]">{entero(e.unidades)}</b>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-row flex-wrap gap-2 lg:flex-col lg:items-stretch">
            <Boton variante="primario" icono={Boxes} onClick={onPreparar} className="h-11 rounded-[14px] px-5 text-[14px]">
              {proximo ? 'Preparar el envío' : 'Ver qué reponer'}
            </Boton>
            {onAbrir && (
              <Boton variante="secundario" iconoDerecha={ArrowRight} onClick={onAbrir} className="h-11 rounded-[14px] px-5 text-[14px]">
                Ver la propuesta
              </Boton>
            )}
          </div>
        </div>

        {proximo && <Viaje salir={proximo.salirAntesDe} aLaVenta={proximo.aLaVenta} plazo={plan.plazo} hoy={hoy} onFicha={onFicha} />}
      </div>
    </section>
  )
}

/**
 * LOS ENVÍOS QUE NO LLEGAN: llevan demasiado de camino sin que Amazon reciba nada. El plan ya no cuenta con ellos (manda como si no
 * existieran), pero nadie lo veía: el de Creative Toys del 20 sept llevaba 87 días con 300 ud y la propuesta con IA aún contaba con él.
 */
function EnviosQueNoLlegan({ envios, hoy, onAbrir }: { envios: ReturnType<typeof enviosQueNoLlegan>; hoy: string; onAbrir: (remesa: string) => void }) {
  const rojo = COLOR_ESTADO.rojo
  const faltan = envios.reduce((s, e) => s + e.faltan, 0)
  return (
    <section
      aria-label="Envíos que no llegan"
      className="relative overflow-hidden rounded-[20px] border px-4 py-3.5 sm:px-5"
      style={{ borderColor: mezcla(rojo, 30), background: `linear-gradient(90deg, ${mezcla(rojo, 10)}, ${mezcla(rojo, 4)} 60%, transparent), var(--ls-sup)` }}
    >
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px]" style={{ background: mezcla(rojo, 16), color: rojo }}>
          <PackageX className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold text-[var(--ls-t1)]">
            {envios.length === 1 ? 'Un envío no llega' : `${envios.length} envíos no llegan`}: {entero(faltan)} uds. que Amazon no ha recibido
          </p>
          <p className="mt-0.5 text-[12.5px] leading-[1.5] text-[var(--ls-t2)]">
            El plan ya no cuenta con ellas y manda como si no existieran. Revisa el envío en Seller Central: si se ha perdido, se reclama.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {envios.slice(0, 3).map((e) => (
            <button
              key={e.remesaId}
              type="button"
              onClick={() => onAbrir(e.remesaId)}
              className="group inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium tabular-nums transition-colors hover:bg-[var(--ls-sup2)]"
              style={{ borderColor: mezcla(rojo, 32), color: 'var(--ls-t1)' }}
              title={`${e.nombre}${e.referencia ? ` · ${e.referencia}` : ''}`}
            >
              <span className="font-mono text-[11.5px] text-[var(--ls-t3)]">{e.referencia ?? e.nombre}</span>
              <span>
                {e.fechaEnvio ? `${fechaCorta(e.fechaEnvio, hoy)} · ` : ''}
                <b style={{ color: rojo }}>{e.dias ?? '—'} días</b> · {entero(e.faltan)} uds.
              </span>
              <ArrowRight className="h-3.5 w-3.5 text-[var(--ls-t4)] transition-transform group-hover:translate-x-0.5" aria-hidden />
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}

const DIAS_SEMANA = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
export function fechaLarga(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`)
  return `${DIAS_SEMANA[d.getUTCDay()]} ${fechaCorta(iso)}`
}

export function Chip({ color, icono: Icono, children }: { color: string; icono?: typeof Truck; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium" style={{ color, background: mezcla(color, 12), boxShadow: `inset 0 0 0 1px ${mezcla(color, 20)}` }}>
      {Icono && <Icono className="h-3.5 w-3.5" aria-hidden />}
      {children}
    </span>
  )
}

function CuentaAtras({ dias, color }: { dias: number | null; color: string }) {
  // El anillo se llena según se acerca el día (30 días = casi vacío)
  const lleno = dias == null || dias <= 0 ? 1 : Math.max(0.05, Math.min(1, 1 - dias / 30))
  const id = useIdSvg('cuenta')
  return (
    <div className="relative mx-auto grid h-[156px] w-[156px] shrink-0 place-items-center lg:mx-0">
      <span aria-hidden className="absolute inset-3 rounded-full" style={{ background: `radial-gradient(circle, ${mezcla(color, 22)}, transparent 70%)` }} />
      <svg viewBox="0 0 160 160" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} />
            <stop offset="100%" stopColor={color} stopOpacity="0.45" />
          </linearGradient>
        </defs>
        <circle cx="80" cy="80" r="68" fill="none" stroke="var(--ls-linea)" strokeWidth="10" />
        {Array.from({ length: 30 }, (_, i) => (
          <line key={i} x1="80" y1="3" x2="80" y2={i % 5 === 0 ? 9 : 6.5} stroke="var(--ls-linea2)" strokeWidth="1.2" transform={`rotate(${i * 12} 80 80)`} />
        ))}
        <motion.circle
          cx="80"
          cy="80"
          r="68"
          fill="none"
          stroke={`url(#${id})`}
          strokeWidth="10"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: lleno }}
          transition={{ duration: 1.3, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
        />
      </svg>
      <div className="relative text-center">
        {dias == null ? (
          <Check className="mx-auto h-14 w-14" style={{ color }} strokeWidth={2.4} aria-hidden />
        ) : (
          <>
            <CifraAnimada valor={Math.abs(dias)} className="block text-[54px] font-semibold leading-none tracking-[-0.04em] tabular-nums text-[var(--ls-t1)]" />
            <span className="mt-1.5 block text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color }}>
              {dias < 0 ? 'días tarde' : dias === 1 ? 'día' : 'días'}
            </span>
          </>
        )}
      </div>
    </div>
  )
}

const COLOR_HITO: Record<ClaveHito, string> = { avisar: COLOR_ESTADO.violeta, salir: COLOR_ESTADO.ambar, llegar: COLOR_ESTADO.azul, venta: COLOR_ESTADO.verde }
const TRAMO_HITO: Record<ClaveHito, string> = { avisar: 'Preparación', salir: 'Transporte', llegar: 'Recepción', venta: '' }

/** El viaje del envío por hitos, con «hoy» encima. Pulsar lleva a la Ficha (los tiempos se cambian allí) */
function Viaje({ salir, aLaVenta, plazo, hoy, onFicha }: { salir: string; aLaVenta: string | null; plazo: PlanCliente['plazo']; hoy: string; onFicha: () => void }) {
  const hitos = hitosDelEnvio(salir, aLaVenta, plazo, hoy)
  const desde = Math.min(0, hitos[0].dias)
  const hasta = Math.max(hitos[hitos.length - 1].dias, desde + 1)
  // Aire a los lados para las etiquetas
  const pos = (d: number) => 3 + ((d - desde) / (hasta - desde)) * 94
  const iSalir = hitos.findIndex((h) => h.clave === 'salir')
  const iLlegar = hitos.findIndex((h) => h.clave === 'llegar')
  const conHoy = hitos.every((h) => h.dias !== 0)
  // Los hitos casi en el mismo sitio (p. ej. recepción de 0 días: llega y se vende el mismo día) se pintan como uno: «Llega a Amazon y a la venta»
  const grupos: Array<{ hitos: typeof hitos; p: number }> = []
  for (const h of hitos) {
    const p = pos(h.dias)
    const g = grupos[grupos.length - 1]
    if (g && p - g.p < 11) g.hitos.push(h)
    else grupos.push({ hitos: [h], p })
  }

  return (
    <button type="button" onClick={onFicha} className="group mt-7 block w-full text-left" title="Los tiempos de envío se cambian en la Ficha del cliente">
      <div className="mb-3 flex items-center justify-between gap-3 text-[11.5px] text-[var(--ls-t3)]">
        <span className="min-w-0">
          <Timer className="mr-1.5 inline h-3.5 w-3.5 -translate-y-px" aria-hidden />
          De que sale a que se vende: <b className="font-semibold text-[var(--ls-t1)]">{plazo.hastaLaVenta} días</b>
          {plazo.margen > 0 && <span className="text-[var(--ls-t4)]"> (+{plazo.margen} de margen)</span>}
        </span>
        <span className="hidden items-center gap-1 font-medium text-[var(--ls-t4)] transition-colors group-hover:text-[var(--ls-t1)] sm:inline-flex">
          Cambiar tiempos <ArrowRight className="h-3 w-3" aria-hidden />
        </span>
      </div>
      {/* En el móvil, en vertical */}
      <ol className="relative space-y-3 pl-1 sm:hidden">
        {hitos.map((h, i) => {
          const pasado = h.dias < 0
          const tarde = pasado && (h.clave === 'avisar' || h.clave === 'salir')
          const c = tarde ? COLOR_ESTADO.rojo : COLOR_HITO[h.clave]
          const sig = hitos[i + 1]
          return (
            <li key={h.clave} className="relative flex items-start gap-3">
              {sig && <span aria-hidden className="absolute left-[8px] top-[20px] h-[calc(100%+4px)] w-[3px] rounded-full" style={{ background: `linear-gradient(${c}, ${COLOR_HITO[sig.clave]})`, opacity: 0.7 }} />}
              <span className="relative mt-[1px] h-[18px] w-[18px] shrink-0 rounded-full border-[3px]" style={{ borderColor: c, background: pasado ? c : 'var(--ls-sup)' }} />
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold text-[var(--ls-t1)]">{h.texto}</span>
                <span className="block text-[11.5px] tabular-nums" style={{ color: tarde ? COLOR_ESTADO.rojo : 'var(--ls-t3)' }}>
                  {fechaCorta(h.fecha)} · {h.dias === 0 ? 'hoy' : h.dias > 0 ? `en ${h.dias} d` : `hace ${-h.dias} d`}
                  {sig && TRAMO_HITO[h.clave] && <span className="text-[var(--ls-t4)]"> · luego {TRAMO_HITO[h.clave].toLowerCase()}, {diasEntre(h.fecha, sig.fecha)} d</span>}
                </span>
              </span>
            </li>
          )
        })}
      </ol>
      <div className="hidden sm:block">
        <div className="relative h-[100px]">
          <div className="absolute inset-x-0 top-[50px] h-[6px] rounded-full bg-[var(--ls-linea)]" />
          {hitos.slice(0, -1).map((h, i) => {
            const sig = hitos[i + 1]
            // Si la marca de «hoy» cae en medio del tramo, su nombre se aparta para no pisarla
            const centro = (pos(h.dias) + pos(sig.dias)) / 2
            const apartar = conHoy && Math.abs(pos(0) - centro) < 8 ? (pos(0) < centro ? '75%' : '25%') : '50%'
            return (
              <motion.div
                key={h.clave}
                className="absolute top-[50px] h-[6px] rounded-full"
                style={{
                  left: `${pos(h.dias)}%`,
                  width: `${pos(sig.dias) - pos(h.dias)}%`,
                  background: `linear-gradient(90deg, ${COLOR_HITO[h.clave]}, ${COLOR_HITO[sig.clave]})`,
                  transformOrigin: 'left',
                  boxShadow: `0 0 14px ${mezcla(COLOR_HITO[h.clave], 40)}`,
                }}
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: 0.7, delay: 0.35 + i * 0.25, ease: SUAVE }}
              >
                {TRAMO_HITO[h.clave] && pos(sig.dias) - pos(h.dias) >= 12 && (
                  <span className="absolute top-[12px] -translate-x-1/2 whitespace-nowrap text-[10.5px] text-[var(--ls-t4)]" style={{ left: apartar }}>
                    {TRAMO_HITO[h.clave]} · {diasEntre(h.fecha, sig.fecha)} d
                  </span>
                )}
              </motion.div>
            )
          })}
          {/* El camión, por el tramo de transporte */}
          {iSalir >= 0 && iLlegar > iSalir && (
            <div className="pointer-events-none absolute top-[33px] h-[24px] overflow-hidden" style={{ left: `${pos(hitos[iSalir].dias)}%`, width: `${pos(hitos[iLlegar].dias) - pos(hitos[iSalir].dias)}%` }}>
              <motion.div
                className="flex h-full w-full items-center justify-end"
                initial={{ x: '-100%', opacity: 0 }}
                animate={{ x: ['-100%', '0%'], opacity: [0, 1, 1, 0] }}
                transition={{ duration: 4.2, delay: 1.4, repeat: Infinity, repeatDelay: 2.5, ease: 'easeInOut', times: [0, 0.15, 0.85, 1] }}
              >
                <Truck className="mr-4 h-[17px] w-[17px]" style={{ color: COLOR_ESTADO.azul }} aria-hidden />
              </motion.div>
            </div>
          )}
          {grupos.map((g, i) => {
            const h = g.hitos[0]
            const fin = g.hitos[g.hitos.length - 1]
            const texto = g.hitos.map((x, k) => (k === 0 ? x.texto : x.texto.charAt(0).toLowerCase() + x.texto.slice(1))).join(' y ')
            const pasado = h.dias < 0
            const tarde = pasado && g.hitos.some((x) => x.clave === 'avisar' || x.clave === 'salir')
            const c = tarde ? COLOR_ESTADO.rojo : COLOR_HITO[fin.clave]
            // El primero se alinea a la izquierda de su punto y el último a la derecha (por `right`), para que no se corten
            const primero = i === 0
            const ultimo = i === grupos.length - 1
            // El centrado va en `x` de framer (una clase translate-* la pisaría el transform de la animación)
            const alinear = primero ? 'items-start' : ultimo ? 'items-end' : 'items-center'
            return (
              <motion.div
                key={h.clave}
                className={cx('absolute top-0 flex flex-col', alinear)}
                style={ultimo ? { right: `${100 - g.p}%`, x: 9 } : { left: `${g.p}%`, x: primero ? -9 : '-50%' }}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.3 + i * 0.25 }}
              >
                <span className="whitespace-nowrap text-[12px] font-semibold text-[var(--ls-t1)]">{texto}</span>
                <span className="whitespace-nowrap text-[11px] tabular-nums" style={{ color: tarde ? COLOR_ESTADO.rojo : 'var(--ls-t3)' }}>
                  {fechaCorta(h.fecha)}
                  {fin.fecha !== h.fecha && ` → ${fechaCorta(fin.fecha)}`} · {h.dias === 0 ? 'hoy' : h.dias > 0 ? `en ${h.dias} d` : `hace ${-h.dias} d`}
                </span>
                <span
                  className="mt-[7px] grid h-[18px] w-[18px] place-items-center rounded-full border-[3px]"
                  style={{ borderColor: c, background: pasado ? c : 'var(--ls-sup)', boxShadow: `0 0 0 4px ${mezcla(c, 16)}` }}
                >
                  {pasado && !tarde && <Check className="h-2.5 w-2.5 text-[var(--ls-sup)]" strokeWidth={4} aria-hidden />}
                </span>
              </motion.div>
            )
          })}
          {/* Hoy (si no coincide con un hito) */}
          {conHoy && (
            <motion.div
              className="absolute top-[70px] flex flex-col items-center"
              style={{ left: `${pos(0)}%`, x: '-50%' }}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.1, duration: 0.35 }}
            >
              <span className="h-[8px] w-[2px] rounded-full bg-[var(--ls-t1)]" />
              <span className="rounded-full bg-[var(--ls-t1)] px-1.5 py-[1px] text-[9.5px] font-bold uppercase tracking-[0.08em] text-[var(--ls-sup)]">Hoy</span>
            </motion.div>
          )}
        </div>
      </div>
    </button>
  )
}

/* ================================================================== */
/* El pulso                                                            */
/* ================================================================== */

function Pulso({
  i,
  icono: Icono,
  color,
  titulo,
  valor,
  sufijo = '',
  pie,
  cargando = false,
  onClick,
  children,
}: {
  i: number
  icono: typeof Truck
  color: string
  titulo: string
  valor: number | null
  sufijo?: string
  pie: string
  cargando?: boolean
  onClick?: () => void
  children?: ReactNode
}) {
  const cuerpo = (
    <>
      <span aria-hidden className="pointer-events-none absolute inset-x-6 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${mezcla(color, 75)}, transparent)` }} />
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full" style={{ background: `radial-gradient(circle, ${mezcla(color, 16)}, transparent 70%)` }} />
      <span className="relative flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-[12.5px] font-medium text-[var(--ls-t2)]">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px]" style={{ background: mezcla(color, 14), color }}>
            <Icono className="h-[15px] w-[15px]" aria-hidden />
          </span>
          <span className="truncate">{titulo}</span>
        </span>
        {onClick && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--ls-t4)] transition-all group-hover:translate-x-0.5 group-hover:text-[var(--ls-t1)]" aria-hidden />}
      </span>
      <span className="relative mt-3 block text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ls-t1)]">
        {cargando ? <Esqueleto className="h-[32px] w-24" /> : valor == null ? '—' : <CifraAnimada valor={valor} formato={(n) => `${entero(n)}${sufijo}`} />}
      </span>
      <span className="relative mt-1.5 block truncate text-[12px] text-[var(--ls-t3)]">{pie}</span>
      <span className="relative mt-3 block h-[30px]">{children}</span>
    </>
  )
  const clase = cx(CAJA, 'group block w-[74vw] max-w-[280px] shrink-0 snap-start rounded-[20px] p-4 text-left sm:w-auto sm:max-w-none')
  return (
    <motion.div {...entra(i)} className="contents">
      {onClick ? (
        <button type="button" onClick={onClick} className={cx(clase, 'ls-elevar hover:border-[var(--ls-linea2)]')} style={FONDO_CAJA}>
          {cuerpo}
        </button>
      ) : (
        <div className={clase} style={FONDO_CAJA}>
          {cuerpo}
        </div>
      )}
    </motion.div>
  )
}

function MiniSalud({ salud }: { salud: Array<{ e: EstadoStock; n: number }> }) {
  const total = Math.max(1, salud.reduce((s, x) => s + x.n, 0))
  const malos = salud.filter((x) => x.e === 'agotado' || x.e === 'urgente')
  const texto = (x: { e: EstadoStock; n: number }) => (x.e === 'agotado' ? `${x.n} agotado${x.n === 1 ? '' : 's'}` : `${x.n} rompe${x.n === 1 ? '' : 'n'} pronto`)
  return (
    <span className="flex h-full flex-col justify-end gap-1.5">
      <span className="flex h-[7px] w-full gap-[2px] overflow-hidden rounded-full">
        {salud.map((x, i) => (
          <motion.span
            key={x.e}
            className="h-full"
            style={{ width: `${(x.n / total) * 100}%`, background: colorDe(x.e), transformOrigin: 'left' }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.5, delay: 0.4 + i * 0.06, ease: SUAVE }}
          />
        ))}
      </span>
      <span className="truncate text-[10.5px] text-[var(--ls-t4)]">{malos.length ? malos.map(texto).join(' · ') : 'Nada agotado'}</span>
    </span>
  )
}

function MiniBarra({ valor, color }: { valor: number; color: string }) {
  return (
    <span className="flex h-full flex-col justify-end">
      <span className="relative h-[7px] w-full overflow-hidden rounded-full bg-[var(--ls-linea)]">
        <motion.span
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ width: `${Math.max(2, valor * 100)}%`, background: `linear-gradient(90deg, ${mezcla(color, 60)}, ${color})`, transformOrigin: 'left' }}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.8, delay: 0.4, ease: SUAVE }}
        />
      </span>
    </span>
  )
}

function MiniCobertura({ dias, L }: { dias: number | null; L: number }) {
  const tope = Math.max(90, L + 30)
  const p = (d: number) => `${Math.min(100, (d / tope) * 100)}%`
  const c = colorDeCobertura(dias, L)
  return (
    <span className="flex h-full flex-col justify-end">
      <span
        className="relative h-[7px] w-full rounded-full"
        style={{ background: `linear-gradient(90deg, ${mezcla(COLOR_ESTADO.rojo, 35)} 0 ${p(L)}, ${mezcla(COLOR_ESTADO.ambar, 35)} ${p(L)} ${p(L + 14)}, ${mezcla(COLOR_ESTADO.verde, 30)} ${p(L + 14)} 100%)` }}
      >
        {dias != null && (
          <motion.span
            className="absolute top-1/2 h-[15px] w-[15px] rounded-full border-[3px] border-[var(--ls-sup)]"
            style={{ left: p(dias), x: '-50%', y: '-50%', background: c, boxShadow: `0 0 10px ${mezcla(c, 60)}` }}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.7, type: 'spring', stiffness: 320, damping: 18 }}
          />
        )}
      </span>
    </span>
  )
}

function MiniPedidos({ total, listos }: { total: number; listos: number }) {
  const n = Math.min(total, 12)
  return (
    <span className="flex h-full items-end gap-1.5">
      {n === 0 ? (
        <span className="text-[10.5px] text-[var(--ls-t4)]">Ninguno ahora mismo</span>
      ) : (
        Array.from({ length: n }, (_, i) => (
          <motion.span
            key={i}
            className="h-[18px] flex-1 rounded-[5px]"
            style={{ maxWidth: 22, background: i < listos ? COLOR_ESTADO.violeta : mezcla(COLOR_ESTADO.violeta, 25), transformOrigin: 'bottom' }}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            transition={{ delay: 0.4 + i * 0.05, duration: 0.35, ease: SUAVE }}
          />
        ))
      )}
    </span>
  )
}

/** La curva de las ventas de los últimos 30 días (media de 7) */
function Chispa({ porDia, color }: { porDia: ReadonlyArray<{ fecha: string; vendidas: number }>; color: string }) {
  const [ref, ancho] = useAncho<HTMLSpanElement>()
  const id = useIdSvg('chispa')
  const serie = useMemo(
    () =>
      mediaMovilDias(
        [...porDia]
          .sort((a, b) => a.fecha.localeCompare(b.fecha))
          .slice(-37)
          .map((d) => d.vendidas),
        7,
      ).slice(-30),
    [porDia],
  )
  const alto = 30
  const max = Math.max(1, ...serie)
  const pts = serie.map((v, i) => [(i / Math.max(1, serie.length - 1)) * ancho, alto - 2 - (v / max) * (alto - 4)] as const)
  const linea = curvaSuave(pts)
  return (
    <span ref={ref} className="block h-full w-full">
      {ancho > 0 && serie.length > 1 && (
        <svg width={ancho} height={alto} className="block overflow-visible" aria-hidden>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.35" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={`${linea} L${ancho},${alto} L0,${alto} Z`} fill={`url(#${id})`} />
          <motion.path d={linea} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.2, delay: 0.4, ease: SUAVE }} />
          <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="3" fill={color} />
        </svg>
      )}
    </span>
  )
}

/* ================================================================== */
/* Cómo está el stock (dónut que filtra la pista)                      */
/* ================================================================== */

function EstadoDelStock({
  salud,
  filtro,
  onFiltro,
  enRiesgo,
  moneda,
  proxima,
  hoy,
}: {
  salud: Array<{ e: EstadoStock; n: number }>
  filtro: Filtro
  onFiltro: (f: Filtro) => void
  enRiesgo: number
  moneda: string
  proxima: FilaPista | null
  hoy: string
}) {
  const total = salud.reduce((s, x) => s + x.n, 0)
  const [sobre, setSobre] = useState<EstadoStock | null>(null)
  const bien = salud.find((x) => x.e === 'ok')?.n ?? 0
  const R = 70
  const C = 2 * Math.PI * R
  const hueco = salud.length > 1 ? 3 : 0
  const marcado = sobre ?? (filtro !== 'reponer' && filtro !== 'todas' ? filtro : null)
  const centro = marcado ? salud.find((x) => x.e === marcado) ?? null : null
  const tramos = salud.reduce<Array<{ e: EstadoStock; n: number; inicio: number; largo: number }>>((acc, x) => {
    const inicio = acc.length ? acc[acc.length - 1].inicio + acc[acc.length - 1].largo : 0
    return [...acc, { ...x, inicio, largo: total ? (x.n / total) * C : 0 }]
  }, [])

  return (
    <section className={cx(CAJA, 'flex h-full flex-col p-5 sm:p-6')} style={FONDO_CAJA} aria-label="Cómo está el stock">
      <Titulo icono={Warehouse} color={ACENTO} sub={`${entero(total)} productos en el plan`}>
        Cómo está el stock
      </Titulo>

      {total === 0 ? (
        <p className="mt-6 text-[13px] text-[var(--ls-t3)]">Todavía no hay productos con ventas en el plan.</p>
      ) : (
        <>
          <div className="relative mx-auto mt-5 h-[196px] w-[196px]" onMouseLeave={() => setSobre(null)}>
            <svg viewBox="0 0 196 196" className="h-full w-full -rotate-90">
              <circle cx="98" cy="98" r={R} fill="none" stroke="var(--ls-linea)" strokeWidth="20" />
              {tramos.map((x, i) => {
                const activo = marcado === x.e
                const apagado = marcado != null && !activo
                return (
                  <motion.circle
                    key={x.e}
                    cx="98"
                    cy="98"
                    r={R}
                    fill="none"
                    stroke={colorDe(x.e)}
                    strokeDashoffset={-x.inicio}
                    initial={{ strokeDasharray: `0 ${C}`, strokeWidth: 20, opacity: 1 }}
                    animate={{ strokeDasharray: `${Math.max(0.5, x.largo - hueco)} ${C}`, strokeWidth: activo ? 27 : 20, opacity: apagado ? 0.3 : 1 }}
                    transition={{ strokeDasharray: { duration: 0.9, delay: 0.25 + i * 0.1, ease: SUAVE }, strokeWidth: { duration: 0.2 }, opacity: { duration: 0.2 } }}
                    className="cursor-pointer"
                    onMouseEnter={() => setSobre(x.e)}
                    onClick={() => onFiltro(filtro === x.e ? 'reponer' : x.e)}
                  />
                )
              })}
            </svg>
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <AnimatePresence mode="wait">
                <motion.div key={centro?.e ?? 'bien'} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }} transition={{ duration: 0.16 }}>
                  {centro ? (
                    <>
                      <span className="block text-[40px] font-semibold leading-none tracking-[-0.03em] tabular-nums" style={{ color: colorDe(centro.e) }}>
                        {entero(centro.n)}
                      </span>
                      <span className="mt-1 block text-[12px] text-[var(--ls-t3)]">{ESTADO_STOCK[centro.e].texto.toLowerCase()}</span>
                    </>
                  ) : (
                    <>
                      <span className="block text-[40px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ls-t1)]">
                        <CifraAnimada valor={Math.round((bien / total) * 100)} formato={(n) => `${Math.round(n)}%`} />
                      </span>
                      <span className="mt-1 block text-[12px] text-[var(--ls-t3)]">están bien</span>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          <ul className="mt-5 space-y-1">
            {salud.map((x) => {
              const activo = filtro === x.e
              return (
                <li key={x.e}>
                  <button
                    type="button"
                    onClick={() => onFiltro(activo ? 'reponer' : x.e)}
                    onMouseEnter={() => setSobre(x.e)}
                    onMouseLeave={() => setSobre(null)}
                    aria-pressed={activo}
                    className={cx('flex w-full min-w-0 items-center gap-3 rounded-[11px] px-2.5 py-[7px] text-left text-[13px] transition-colors hover:bg-[var(--ls-sup2)]', activo && 'bg-[var(--ls-sup2)]')}
                    style={activo ? { boxShadow: `inset 0 0 0 1px ${mezcla(colorDe(x.e), 45)}` } : undefined}
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorDe(x.e), boxShadow: `0 0 0 3px ${mezcla(colorDe(x.e), 18)}` }} />
                    <span className="min-w-0 flex-1 truncate text-[var(--ls-t2)]">{ESTADO_STOCK[x.e].texto}</span>
                    <span className="w-[42px] text-right text-[11.5px] tabular-nums text-[var(--ls-t4)]">{Math.round((x.n / total) * 100)}%</span>
                    <span className="w-[34px] text-right font-semibold tabular-nums text-[var(--ls-t1)]">{entero(x.n)}</span>
                  </button>
                </li>
              )
            })}
          </ul>

          <div className="mt-auto space-y-2.5 pt-4">
            {proxima?.dias != null && (
              <div className="flex items-center gap-3 rounded-[14px] bg-[var(--ls-sup2)] px-3.5 py-3" style={{ boxShadow: 'inset 0 0 0 1px var(--ls-linea)' }}>
                <Hourglass className="h-5 w-5 shrink-0" style={{ color: colorDe(proxima.estado) }} aria-hidden />
                <p className="min-w-0 text-[12.5px] leading-[1.4] text-[var(--ls-t3)]">
                  Lo próximo que se agota
                  <b className="block truncate text-[13.5px] font-semibold text-[var(--ls-t1)]">{proxima.l.nombre ?? proxima.l.sku}</b>
                  <span className="tabular-nums" style={{ color: colorDe(proxima.estado) }}>
                    {proxima.dias === 0 ? 'hoy' : `en ${proxima.dias} d`} · el {fechaCorta(sumarDias(hoy, proxima.dias))}
                  </span>
                </p>
              </div>
            )}
          {enRiesgo > 0 && (
            <div>
              <div
                className="flex items-center gap-3 rounded-[14px] px-3.5 py-3"
                style={{ background: `linear-gradient(135deg, ${mezcla(COLOR_ESTADO.rojo, 14)}, ${mezcla(COLOR_ESTADO.rojo, 5)})`, boxShadow: `inset 0 0 0 1px ${mezcla(COLOR_ESTADO.rojo, 22)}` }}
              >
                <AlertTriangle className="h-5 w-5 shrink-0" style={{ color: COLOR_ESTADO.rojo }} aria-hidden />
                <p className="min-w-0 text-[12.5px] leading-[1.4] text-[var(--ls-t2)]">
                  <b className="block text-[17px] font-semibold tabular-nums" style={{ color: COLOR_ESTADO.rojo }}>
                    {dinero(enRiesgo, moneda)}
                  </b>
                  en ventas se pierden si no se repone a tiempo
                </p>
              </div>
            </div>
          )}
          </div>
        </>
      )}
    </section>
  )
}

/* ================================================================== */
/* La pista: cuándo se acaba cada producto                             */
/* ================================================================== */

const VISIBLES = 8
const MAX_FILAS = 80

function Pista({ filas, filtro, onFiltro, L, hoy, onReponer }: { filas: FilaPista[]; filtro: Filtro; onFiltro: (f: Filtro) => void; L: number; hoy: string; onReponer: () => void }) {
  const [todas, setTodas] = useState(false)
  useEffect(() => setTodas(false), [filtro])
  const lista = useMemo(() => filas.filter((f) => (filtro === 'todas' ? true : filtro === 'reponer' ? PARA_REPONER.includes(f.estado) : f.estado === filtro)), [filas, filtro])
  const nReponer = filas.filter((f) => PARA_REPONER.includes(f.estado)).length
  const nAgotadas = filas.filter((f) => f.estado === 'agotado').length
  const vistas = lista.slice(0, todas ? MAX_FILAS : VISIBLES)
  const p = (d: number) => `${(Math.min(d, H) / H) * 100}%`
  const otroFiltro = filtro !== 'reponer' && filtro !== 'todas' && filtro !== 'agotado' ? filtro : null

  return (
    <section className={cx(CAJA, 'flex h-full flex-col p-5 sm:p-6')} style={FONDO_CAJA} aria-label="Cuándo se acaba cada producto">
      <Titulo icono={Hourglass} color={COLOR_ESTADO.rojo} sub="Días de stock contando lo que ya va de camino" derecha={<Enlace onClick={onReponer}>Reponer</Enlace>}>
        Cuándo se acaba cada producto
      </Titulo>

      <div className="mt-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Qué productos ver">
        <Filtrito activo={filtro === 'reponer'} onClick={() => onFiltro('reponer')} color={COLOR_ESTADO.rojo}>
          Para reponer <b className="tabular-nums">{nReponer}</b>
        </Filtrito>
        <Filtrito activo={filtro === 'agotado'} onClick={() => onFiltro('agotado')} color={COLOR_ESTADO.rojo}>
          Agotados <b className="tabular-nums">{nAgotadas}</b>
        </Filtrito>
        <Filtrito activo={filtro === 'todas'} onClick={() => onFiltro('todas')} color={ACENTO}>
          Todos <b className="tabular-nums">{filas.length}</b>
        </Filtrito>
        {otroFiltro && (
          <button
            type="button"
            onClick={() => onFiltro('reponer')}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-[6px] text-[12px] font-medium"
            style={{ color: colorDe(otroFiltro), background: mezcla(colorDe(otroFiltro), 14), boxShadow: `inset 0 0 0 1px ${mezcla(colorDe(otroFiltro), 40)}` }}
          >
            {ESTADO_STOCK[otroFiltro].texto} <b className="tabular-nums">{lista.length}</b>
            <X className="h-3 w-3" aria-hidden />
          </button>
        )}
      </div>

      {/* La regla de días, común a todas las filas */}
      <div className="mt-5 hidden grid-cols-[minmax(220px,0.95fr)_minmax(0,1.5fr)_96px] gap-x-5 px-3 md:grid">
        <span className="self-end text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--ls-t4)]">Producto</span>
        <div className="relative h-[38px]">
          <span
            className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-[2px] text-[10.5px] font-semibold"
            style={{ left: `clamp(80px, ${p(L)}, calc(100% - 80px))`, color: COLOR_ESTADO.rojo, background: mezcla(COLOR_ESTADO.rojo, 13) }}
          >
            Si sale hoy → a la venta el {fechaCorta(sumarDias(hoy, L))}
          </span>
          {[0, 7, 14, 30, 45, 60].map((d) => (
            <span
              key={d}
              className={cx('absolute bottom-0 text-[10.5px] tabular-nums text-[var(--ls-t4)]', d === 0 ? 'left-0' : d === H ? 'right-0' : '-translate-x-1/2')}
              style={d === 0 || d === H ? undefined : { left: p(d) }}
            >
              {d === 0 ? 'hoy' : d === H ? '60 d+' : `${d} d`}
            </span>
          ))}
        </div>
        <span className="self-end text-right text-[11px] font-medium uppercase tracking-[0.1em] text-[var(--ls-t4)]">Le quedan</span>
      </div>

      {lista.length === 0 ? (
        <div className="my-auto flex flex-col items-center gap-2 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-full" style={{ background: mezcla(COLOR_ESTADO.verde, 14), color: COLOR_ESTADO.verde }}>
            <Check className="h-6 w-6" aria-hidden />
          </span>
          <p className="text-[14px] font-medium text-[var(--ls-t1)]">{filtro === 'reponer' ? 'Nada que reponer ahora mismo' : 'Ningún producto aquí'}</p>
          {filtro === 'reponer' && <p className="text-[12.5px] text-[var(--ls-t3)]">Todo aguanta hasta que llegue un envío que salga hoy.</p>}
        </div>
      ) : (
        <ul className="mt-2 space-y-0.5">
          <AnimatePresence initial={false}>
            {vistas.map((f, i) => (
              <FilaDePista key={f.l.sku} f={f} i={i} L={L} hoy={hoy} />
            ))}
          </AnimatePresence>
        </ul>
      )}

      {lista.length > VISIBLES && (
        <button
          type="button"
          onClick={() => setTodas((t) => !t)}
          className="mx-auto mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--ls-linea)] px-4 py-2 text-[12.5px] font-medium text-[var(--ls-t2)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]"
        >
          {todas ? 'Ver menos' : `Ver los ${entero(Math.min(lista.length, MAX_FILAS))}`}
          <ChevronDown className={cx('h-4 w-4 transition-transform', todas && 'rotate-180')} aria-hidden />
        </button>
      )}
    </section>
  )
}

function Filtrito({ activo, onClick, color, children }: { activo: boolean; onClick: () => void; color: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className="relative inline-flex items-center gap-1.5 rounded-full px-3 py-[6px] text-[12px] font-medium transition-colors hover:text-[var(--ls-t1)]"
      style={{ color: activo ? 'var(--ls-t1)' : 'var(--ls-t3)' }}
    >
      {activo && (
        <motion.span
          layoutId="filtro-pista"
          className="absolute inset-0 rounded-full"
          style={{ background: mezcla(color, 16), boxShadow: `inset 0 0 0 1px ${mezcla(color, 45)}` }}
          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        />
      )}
      <span className="relative inline-flex items-center gap-1.5">{children}</span>
    </button>
  )
}

function FilaDePista({ f, i, L, hoy }: { f: FilaPista; i: number; L: number; hoy: string }) {
  const { l, estado, dias, ritmo } = f
  const c = colorDe(estado)
  const agotado = estado === 'agotado'
  const sinVentas = ritmo <= 0 && !agotado
  const p = (d: number) => `${(Math.min(Math.max(d, 0), H) / H) * 100}%`
  const vuelve = l.agotadoHasta ? Math.max(0, diasEntre(hoy, l.agotadoHasta)) : null

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: { duration: 0.12 } }}
      transition={{ duration: 0.35, delay: Math.min(i, 12) * 0.035, ease: SUAVE }}
      className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2.5 rounded-[14px] px-3 py-2.5 transition-colors hover:bg-[var(--ls-sup2)] md:grid-cols-[minmax(220px,0.95fr)_minmax(0,1.5fr)_96px]"
    >
      <Producto
        asin={l.asin}
        sku={l.sku}
        nombre={l.nombre}
        lado={40}
        sinCopiar
        extra={
          <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] text-[var(--ls-t3)]">
            <span className="tabular-nums">{entero(l.vendibles)} en Amazon</span>
            {ritmo > 0 && <span className="tabular-nums">· {decimal(ritmo)}/día</span>}
            {l.deCamino > 0 && (
              <span className="tabular-nums" style={{ color: COLOR_ESTADO.azul }}>
                · +{entero(l.deCamino)} de camino
              </span>
            )}
            {l.cantidad > 0 && PARA_REPONER.includes(estado) && (
              <span className="ml-0.5 rounded-full px-1.5 py-[1px] text-[10.5px] font-semibold tabular-nums" style={{ color: ACENTO, background: mezcla(ACENTO, 14) }}>
                mandar {entero(l.cantidad)}
              </span>
            )}
          </span>
        }
      />

      {/* Los días que le quedan, sobre la regla común */}
      <div className="relative order-3 col-span-2 h-[22px] md:order-none md:col-span-1">
        <div
          className="absolute inset-x-0 top-1/2 h-[6px] -translate-y-1/2 rounded-full"
          style={{ background: `linear-gradient(90deg, ${mezcla(COLOR_ESTADO.rojo, 14)} 0 ${p(L)}, ${mezcla(COLOR_ESTADO.ambar, 12)} ${p(L)} ${p(L + 14)}, var(--ls-linea) ${p(L + 14)} 100%)` }}
        />
        <span className="absolute inset-y-0 w-0 border-l border-dashed" style={{ left: p(L), borderColor: mezcla(COLOR_ESTADO.rojo, 55) }} />
        {!agotado && !sinVentas && (
          <motion.span
            className="absolute left-0 top-1/2 h-[10px] rounded-full"
            style={{
              y: '-50%',
              width: dias == null ? '100%' : `max(10px, ${p(dias)})`,
              background: `linear-gradient(90deg, ${mezcla(c, 45)}, ${c})`,
              boxShadow: `0 0 12px ${mezcla(c, 40)}`,
              transformOrigin: 'left',
            }}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 0.7, delay: 0.1 + Math.min(i, 12) * 0.04, ease: SUAVE }}
          />
        )}
        {agotado && (
          <>
            {/* El hueco sin stock: hasta que llegue lo que va de camino o, si no viene nada, hasta lo que tardaría un envío que saliera hoy */}
            <motion.span
              className="absolute left-0 top-1/2 h-[10px] rounded-full"
              style={{
                y: '-50%',
                width: p(vuelve != null && vuelve > 0 ? vuelve : L),
                background: `repeating-linear-gradient(135deg, ${mezcla(COLOR_ESTADO.rojo, 45)} 0 4px, ${mezcla(COLOR_ESTADO.rojo, 12)} 4px 8px)`,
                transformOrigin: 'left',
              }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.7, delay: 0.1 + Math.min(i, 12) * 0.04, ease: SUAVE }}
            />
            {vuelve != null && vuelve > 0 && (
              <>
                <span className="absolute top-1/2 grid h-[22px] w-[22px] -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full" style={{ left: p(vuelve), background: mezcla(COLOR_ESTADO.azul, 24) }}>
                  <Truck className="h-3 w-3" style={{ color: COLOR_ESTADO.azul }} aria-hidden />
                </span>
              </>
            )}
            <span className="absolute left-0 top-1/2 flex h-3 w-3 -translate-y-1/2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-50 motion-reduce:animate-none" style={{ background: COLOR_ESTADO.rojo }} />
              <span className="relative inline-flex h-3 w-3 rounded-full" style={{ background: COLOR_ESTADO.rojo }} />
            </span>
          </>
        )}
      </div>

      <div className="text-right">
        {agotado ? (
          <>
            <p className="text-[15px] font-semibold" style={{ color: COLOR_ESTADO.rojo }}>
              Agotado
            </p>
            <p className="text-[11px] text-[var(--ls-t4)]">
              {!l.agotadoHasta ? 'y nada de camino' : vuelve && vuelve > 0 ? `vuelve el ${fechaCorta(l.agotadoHasta)}` : 'lo de camino va tarde'}
            </p>
          </>
        ) : sinVentas ? (
          <>
            <p className="text-[15px] font-semibold text-[var(--ls-t3)]">—</p>
            <p className="text-[11px] text-[var(--ls-t4)]">sin ventas</p>
          </>
        ) : dias == null || dias > H ? (
          <>
            <p className="text-[15px] font-semibold tabular-nums" style={{ color: c }}>
              +{H} d
            </p>
            <p className="text-[11px] text-[var(--ls-t4)]">{dias != null ? `${entero(dias)} días` : 'de sobra'}</p>
          </>
        ) : (
          <>
            <p className="text-[18px] font-semibold leading-tight tabular-nums" style={{ color: c }}>
              {dias} d
            </p>
            <p className="text-[11px] text-[var(--ls-t4)]">el {fechaCorta(sumarDias(hoy, dias))}</p>
          </>
        )}
      </div>
    </motion.li>
  )
}

/* ================================================================== */
/* Ventas de 90 días                                                   */
/* ================================================================== */

function Ventas({
  porDia,
  cargando,
  vendidas30,
  valor30,
  moneda,
  onVer,
}: {
  porDia: ReadonlyArray<{ fecha: string; vendidas: number }> | null
  cargando: boolean
  /** La misma cifra que la tarjeta «Vendidas en 30 días», para que no haya dos números distintos */
  vendidas30: number | null
  valor30: number
  moneda: string
  onVer: () => void
}) {
  const [ref, ancho] = useAncho<HTMLDivElement>()
  const [sobre, setSobre] = useState<number | null>(null)
  const id = useIdSvg('ventas')
  const dias = useMemo(() => (porDia ? [...porDia].sort((a, b) => a.fecha.localeCompare(b.fecha)).slice(-90) : []), [porDia])
  const media = useMemo(() => mediaMovilDias(dias.map((d) => d.vendidas), 7), [dias])
  const frente = useMemo(() => (porDia ? ventasFrenteAntes(porDia, 30) : null), [porDia])
  const alto = 220
  const arriba = 16
  const abajo = 22
  const max = Math.max(1, ...dias.map((d) => d.vendidas), ...media)
  const paso = dias.length > 0 ? ancho / dias.length : ancho
  const x = (i: number) => i * paso + paso / 2
  const y = (v: number) => arriba + (1 - v / max) * (alto - arriba - abajo)
  const curva = curvaSuave(media.map((v, i) => [x(i), y(v)] as const))
  const base = alto - abajo
  const ultimo = dias.length - 1
  const marcas = [0, Math.round(max / 2), Math.round(max)]
  const sube = (frente?.cambio ?? 0) >= 0

  return (
    <section className={cx(CAJA, 'flex h-full flex-col p-5 sm:p-6')} style={FONDO_CAJA} aria-label="Ventas de los últimos 90 días">
      <Titulo icono={BarChart3} color={COLOR_ESTADO.verde} sub="Cada día y su media de 7 días · últimos 90 días" derecha={<Enlace onClick={onVer}>Por producto</Enlace>}>
        Ventas
      </Titulo>

      {cargando && !porDia ? (
        <Esqueleto className="mt-5 h-[260px] w-full rounded-[14px]" />
      ) : dias.length === 0 ? (
        <p className="mt-6 text-[13px] text-[var(--ls-t3)]">Todavía no hay ventas leídas.</p>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-end gap-x-4 gap-y-2">
            <p className="text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ls-t1)]">
              <CifraAnimada valor={vendidas30 ?? frente?.ahora ?? 0} />
              <span className="ml-2 text-[13px] font-medium tracking-normal text-[var(--ls-t3)]">uds. en 30 días</span>
            </p>
            {frente?.cambio != null && (
              <span
                className="mb-1 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold tabular-nums"
                style={{ color: sube ? COLOR_ESTADO.verde : COLOR_ESTADO.rojo, background: mezcla(sube ? COLOR_ESTADO.verde : COLOR_ESTADO.rojo, 13) }}
              >
                {sube ? '▲' : '▼'} {Math.abs(frente.cambio)}% frente a los 30 anteriores
              </span>
            )}
            {valor30 > 0 && <span className="mb-1 text-[13px] text-[var(--ls-t3)]">{dinero(valor30, moneda)} vendidos</span>}
          </div>

          <div ref={ref} className="relative mt-4 min-w-0" onMouseLeave={() => setSobre(null)}>
            {ancho > 0 && (
              <svg
                width={ancho}
                height={alto}
                className="block cursor-crosshair"
                onMouseMove={(e) => {
                  const caja = e.currentTarget.getBoundingClientRect()
                  const i = Math.floor((e.clientX - caja.left) / Math.max(1, paso))
                  setSobre(Math.max(0, Math.min(ultimo, i)))
                }}
                aria-hidden
              >
                <defs>
                  <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={COLOR_ESTADO.verde} stopOpacity="0.32" />
                    <stop offset="100%" stopColor={COLOR_ESTADO.verde} stopOpacity="0" />
                  </linearGradient>
                  <clipPath id={`${id}-recorte`}>
                    <motion.rect x="0" y="0" height={alto} initial={{ width: 0 }} animate={{ width: ancho }} transition={{ duration: 1.4, ease: SUAVE, delay: 0.2 }} />
                  </clipPath>
                </defs>
                {marcas.map((m) => (
                  <g key={m}>
                    <line x1="0" x2={ancho} y1={y(m)} y2={y(m)} stroke="var(--ls-linea)" strokeDasharray={m === 0 ? undefined : '3 5'} />
                    {m > 0 && (
                      <text x="0" y={y(m) - 5} fontSize="10.5" fill="var(--ls-t4)">
                        {entero(m)}
                      </text>
                    )}
                  </g>
                ))}
                <g clipPath={`url(#${id}-recorte)`}>
                  {dias.map((d, i) => (
                    <rect
                      key={d.fecha}
                      x={x(i) - Math.max(1, paso * 0.28)}
                      width={Math.max(2, paso * 0.56)}
                      y={y(d.vendidas)}
                      height={Math.max(0, base - y(d.vendidas))}
                      rx={Math.min(3, paso * 0.25)}
                      fill={sobre === i ? COLOR_ESTADO.verde : 'var(--ls-t4)'}
                      opacity={sobre === i ? 0.95 : 0.26}
                    />
                  ))}
                  <path d={`${curva} L${x(ultimo)},${base} L${x(0)},${base} Z`} fill={`url(#${id})`} />
                  <path d={curva} fill="none" stroke={COLOR_ESTADO.verde} strokeWidth="2.5" strokeLinecap="round" />
                </g>
                <circle cx={x(ultimo)} cy={y(media[ultimo])} r="4.5" fill={COLOR_ESTADO.verde} stroke="var(--ls-sup)" strokeWidth="2" />
                {sobre != null && <line x1={x(sobre)} x2={x(sobre)} y1={arriba} y2={base} stroke="var(--ls-t3)" strokeDasharray="2 3" />}
                <text x="0" y={alto - 4} fontSize="10.5" fill="var(--ls-t4)">
                  {fechaCorta(dias[0].fecha)}
                </text>
                <text x={ancho / 2} y={alto - 4} fontSize="10.5" fill="var(--ls-t4)" textAnchor="middle">
                  {fechaCorta(dias[Math.floor(ultimo / 2)].fecha)}
                </text>
                <text x={ancho} y={alto - 4} fontSize="10.5" fill="var(--ls-t4)" textAnchor="end">
                  hoy
                </text>
              </svg>
            )}
            {sobre != null && ancho > 0 && dias[sobre] && (
              <div
                className="pointer-events-none absolute top-0 z-10 min-w-[150px] rounded-[12px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-3 py-2 shadow-[var(--ls-sombra-3)]"
                style={{ left: Math.min(Math.max(0, x(sobre) - 75), Math.max(0, ancho - 160)) }}
              >
                <p className="text-[11px] text-[var(--ls-t3)]">{fechaLarga(dias[sobre].fecha)}</p>
                <p className="text-[15px] font-semibold tabular-nums text-[var(--ls-t1)]">{entero(dias[sobre].vendidas)} uds.</p>
                <p className="text-[11px] tabular-nums text-[var(--ls-t3)]">media de 7 días: {decimal(media[sobre])}</p>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}

/* ================================================================== */
/* De camino                                                           */
/* ================================================================== */

function DeCamino({
  envios,
  hoy,
  plazo,
  onAbrir,
  onTodos,
}: {
  envios: PlanCliente['enCamino']
  hoy: string
  plazo: PlanCliente['plazo']
  onAbrir: (remesaId: string) => void
  onTodos: () => void
}) {
  const lista = useMemo(
    () =>
      envios
        .map((e) => ({ e, nombre: nombreDeEnvio(e.nombre, e.fechaEnvio), llegada: llegadaDeEnvio(e, hoy, plazo) }))
        .sort((a, b) => b.llegada.retraso - a.llegada.retraso || (a.e.llegadaPrevista ?? '9').localeCompare(b.e.llegadaPrevista ?? '9')),
    [envios, hoy, plazo],
  )
  const total = envios.reduce((s, e) => s + Math.max(0, e.unidades - e.recibidas), 0)
  return (
    <section className={cx(CAJA, 'flex h-full flex-col p-5 sm:p-6')} style={FONDO_CAJA} aria-label="De camino a Amazon">
      <Titulo
        icono={Truck}
        color={COLOR_ESTADO.azul}
        sub={lista.length ? `${lista.length} envío${lista.length === 1 ? '' : 's'} · ${entero(total)} uds. por recibir` : 'Nada en tránsito'}
        derecha={<Enlace onClick={onTodos}>Envíos</Enlace>}
      >
        De camino a Amazon
      </Titulo>
      {lista.length === 0 ? (
        <div className="my-auto flex flex-col items-center gap-2 py-10 text-center">
          <Truck className="h-8 w-8 text-[var(--ls-t4)]" aria-hidden />
          <p className="text-[13px] text-[var(--ls-t3)]">No hay nada en tránsito ahora mismo.</p>
        </div>
      ) : (
        <ul className="mt-4 space-y-2">
          {lista.slice(0, 6).map(({ e, nombre, llegada }, i) => {
            const pct = e.unidades > 0 ? Math.min(1, e.recibidas / e.unidades) : 0
            const color = COLOR_ESTADO[llegada.tono]
            return (
              <motion.li key={e.remesaId} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.35, delay: 0.1 + i * 0.06, ease: SUAVE }}>
                <button
                  type="button"
                  onClick={() => onAbrir(e.remesaId)}
                  className="flex w-full min-w-0 items-center gap-3 rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-2.5 text-left transition-colors hover:border-[var(--ls-linea2)]"
                >
                  <Anillo valor={pct} color={llegada.tono === 'verde' ? COLOR_ESTADO.verde : COLOR_ESTADO.azul} />
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-baseline gap-2">
                      <span className="truncate text-[13.5px] font-semibold text-[var(--ls-t1)]">{nombre.titulo}</span>
                      {nombre.codigo && <span className="shrink-0 font-mono text-[10.5px] text-[var(--ls-t4)]">{nombre.codigo}</span>}
                    </span>
                    <span className="block truncate text-[11.5px] tabular-nums text-[var(--ls-t3)]">
                      {entero(e.recibidas)} de {entero(e.unidades)} recibidas
                    </span>
                    <span className="mt-1 inline-flex rounded-full px-2 py-[2px] text-[11px] font-semibold sm:hidden" style={{ color, background: mezcla(color, 13) }}>
                      {llegada.texto}
                    </span>
                  </span>
                  <span className="hidden max-w-[48%] shrink-0 truncate rounded-full px-2 py-[3px] text-[11px] font-semibold sm:inline-block" style={{ color, background: mezcla(color, 13) }} title={llegada.texto}>
                    {llegada.texto}
                  </span>
                </button>
              </motion.li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function Anillo({ valor, color }: { valor: number; color: string }) {
  const R = 15
  return (
    <span className="relative grid h-10 w-10 shrink-0 place-items-center">
      <svg viewBox="0 0 40 40" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="20" cy="20" r={R} fill="none" stroke="var(--ls-linea)" strokeWidth="4" />
        <motion.circle cx="20" cy="20" r={R} fill="none" stroke={color} strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: Math.max(0.02, valor) }} transition={{ duration: 0.9, delay: 0.3, ease: SUAVE }} />
      </svg>
      <span className="relative text-[9.5px] font-semibold tabular-nums text-[var(--ls-t2)]">{Math.round(valor * 100)}%</span>
    </span>
  )
}

/* ================================================================== */
/* Tiempo en almacén                                                   */
/* ================================================================== */

const COLORES_EDAD = [
  'var(--ls-e-verde)',
  'color-mix(in srgb, var(--ls-e-verde) 55%, var(--ls-e-ambar))',
  'var(--ls-e-ambar)',
  'var(--ls-e-naranja)',
  'color-mix(in srgb, var(--ls-e-naranja) 50%, var(--ls-e-rojo))',
  'var(--ls-e-rojo)',
  'color-mix(in srgb, var(--ls-e-rojo) 70%, black)',
]

function Almacen({ inv, cargando, moneda, onVer }: { inv: ReturnType<typeof useInventario>['datos']; cargando: boolean; moneda: string; onVer: () => void }) {
  const edad = inv?.edadAmazon ?? null
  const tramos: Array<{ texto: string; unidades: number }> = edad
    ? edad.tramos.map((t) => ({ texto: t.texto, unidades: t.unidades }))
    : inv
      ? TRAMOS_EDAD.map((t) => ({ texto: t.texto, unidades: inv.resumen.porTramo[t.id] ?? 0 }))
      : []
  const total = Math.max(1, tramos.reduce((s, t) => s + t.unidades, 0))
  const max = Math.max(1, ...tramos.map((t) => t.unidades))
  const viejas = edad ? edad.masDe180 : inv?.resumen.unidadesAntiguas ?? 0
  const colores = edad ? COLORES_EDAD : [COLORES_EDAD[0], COLORES_EDAD[2], COLORES_EDAD[3], COLORES_EDAD[5], COLORES_EDAD[6]]

  return (
    <section className={cx(CAJA, 'p-5 sm:p-6')} style={FONDO_CAJA} aria-label="Tiempo en almacén">
      <Titulo
        icono={CalendarClock}
        color={COLOR_ESTADO.naranja}
        sub={edad ? `Según Amazon · foto del ${fechaCorta(edad.fecha)}` : 'Estimado con los movimientos del libro de Amazon'}
        derecha={<Enlace onClick={onVer}>Stock</Enlace>}
      >
        Tiempo en almacén
      </Titulo>
      {cargando && !inv ? (
        <Esqueleto className="mt-5 h-[180px] w-full rounded-[14px]" />
      ) : !inv || tramos.length === 0 ? (
        <p className="mt-5 text-[13px] text-[var(--ls-t3)]">Todavía no se sabe la antigüedad del stock.</p>
      ) : (
        <div className="mt-5 grid min-w-0 gap-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:items-end">
          <div className="grid grid-cols-3 gap-4 lg:grid-cols-1 lg:gap-5">
            <Grande valor={inv.resumen.edadMediaDias} formato={(n) => `${entero(n)} d`} texto="edad media del stock" />
            <Grande valor={viejas} texto={`unidades con más de ${edad ? 180 : 270} días`} color={viejas ? COLOR_ESTADO.naranja : undefined} />
            {edad?.costeMes != null && (
              <Grande
                valor={edad.costeMes}
                formato={(n) => dinero(n, edad.moneda ?? moneda)}
                texto={`almacenaje del mes que viene${edad.recargoMes > 0 ? ` (${dinero(edad.recargoMes, edad.moneda ?? moneda)} de recargo)` : ''}`}
              />
            )}
          </div>
          <div className="flex h-[200px] min-w-0 items-end gap-2 sm:gap-3">
            {tramos.map((t, i) => {
              // Raíz cuadrada: cuando casi todo está en el primer tramo, los demás no se quedan en una raya
              const alto = t.unidades > 0 ? Math.max(5, Math.sqrt(t.unidades / max) * 100) : 2
              const color = colores[i] ?? COLORES_EDAD[6]
              return (
                <div key={t.texto} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${t.texto}: ${entero(t.unidades)} uds.`}>
                  <span className="mb-1 text-[11.5px] font-semibold tabular-nums text-[var(--ls-t1)]">{t.unidades ? entero(t.unidades) : ''}</span>
                  <div className="relative w-full flex-1">
                    <motion.div
                      className="absolute inset-x-0 bottom-0 rounded-t-[9px]"
                      style={{ height: `${alto}%`, background: `linear-gradient(180deg, ${color}, color-mix(in srgb, ${color} 30%, transparent))`, transformOrigin: 'bottom', opacity: t.unidades ? 1 : 0.3 }}
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ duration: 0.7, delay: 0.2 + i * 0.07, ease: SUAVE }}
                    />
                  </div>
                  <span className="mt-2 w-full truncate text-center text-[10.5px] text-[var(--ls-t3)]">{t.texto.replace(' días', ' d')}</span>
                  <span className="text-[10.5px] tabular-nums text-[var(--ls-t4)]">{Math.round((t.unidades / total) * 100)}%</span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}

function Grande({ valor, formato, texto, color }: { valor: number | null; formato?: (n: number) => string; texto: string; color?: string }) {
  return (
    <div className="min-w-0">
      <p className="text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums" style={{ color: color ?? 'var(--ls-t1)' }}>
        {valor == null ? '—' : <CifraAnimada valor={valor} formato={formato} />}
      </p>
      <p className="mt-1.5 text-[11.5px] leading-[1.35] text-[var(--ls-t4)]">{texto}</p>
    </div>
  )
}

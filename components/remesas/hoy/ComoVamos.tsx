'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import { Activity, AlertTriangle, ArrowRight, Boxes, Crosshair, PackageX, ShieldCheck, Timer, TrendingDown, TrendingUp, Truck, Warehouse } from 'lucide-react'
import { Boton } from '@/components/ui-ls/Boton'
import { CifraAnimada } from '@/components/ui-ls/Kpi'
import { Esqueleto } from '@/components/ui-ls/Esqueleto'
import { EstadoVacio } from '@/components/ui-ls/EstadoVacio'
import { mezcla } from '@/components/ui-ls/utilidades'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { DIAS_VENTANA, comoVamos, rumbo, type ComoVamos as DatosComoVamos, type Nota, type PuntoDeTendencia } from '@/lib/fba/como-vamos'
import { curvaSuave } from '@/lib/fba/hoy-cliente'
import type { PlanCliente } from '@/lib/fba/plan-tipos'
import { decimal, dinero, entero, fechaCorta } from '../formato'
import { Producto } from '../comun/Producto'
import type { CallbacksRemesas, ClienteRemesas } from '../comun/tipos-ui'
import { cx } from '../comun/ui'
import { useAgencia } from '../comun/useAgencia'
import { usePlan } from '../comun/usePlan'
import { ACENTO, CAJA, Chip, Enlace, FONDO_CAJA, SUAVE, Titulo, entra, fechaLarga, useAncho, useIdSvg } from './HoyCliente'

/**
 * «CÓMO VAMOS» DE UN CLIENTE (`?vista=cliente&seccion=como_vamos`): ¿estamos reponiendo bien?
 *
 * 16 dic 2026, Raúl: «mira como si fueses el propio empleado qué utilizarías tú para saber si voy a reponer stock bien o no, para analizar,
 * revisar y trackear». «Hoy» dice qué hacer; esto dice si lo que se ha hecho ha funcionado:
 *
 *   1. El veredicto: disponibilidad de 90 días (días con stock de lo que ya vendía) y lo que se ha dejado de vender sin stock.
 *   2. Cuatro cifras: ventas perdidas, agotados hoy, acierto de la previsión (y hacia qué lado falla) y el plazo real de los envíos.
 *   3. La evolución de 60 días de la foto diaria del plan: agotados con ventas y los que se agotan en 14 días. ¿Mejora o empeora?
 *   4. Dónde se pierden las ventas (los productos que más días han estado sin stock, en €) y el stock de más.
 *
 * Las cuentas, en lib/fba/como-vamos.ts (puras y probadas). Lee el mismo plan que «Hoy» y «Reponer» y la foto diaria de
 * /api/fba/plan/historial. Solo agencia.
 */

const TONO_NOTA: Record<Nota, string> = { bien: COLOR_ESTADO.verde, regular: COLOR_ESTADO.ambar, mal: COLOR_ESTADO.rojo, sin_datos: 'var(--ls-t3)' }
const TITULO_NOTA: Record<Nota, string> = {
  bien: 'Vamos bien: casi nunca falta stock',
  regular: 'Vamos regular: falta stock a ratos',
  mal: 'Vamos mal: falta stock demasiados días',
  sin_datos: 'Todavía no hay historia para juzgarlo',
}

export function ComoVamosCliente({ cliente, callbacks }: { cliente: ClienteRemesas; callbacks: CallbacksRemesas }) {
  const datos = usePlan(cliente.id, { todas: true })
  const hist = useAgencia<{ puntos: PuntoDeTendencia[] }>(`/api/fba/plan/historial?cliente=${cliente.id}&dias=60`, { que: 'No se ha podido leer la evolución' })
  const plan = datos.plan && datos.deAgencia ? (datos.plan as PlanCliente) : null
  const cv = useMemo(() => (plan ? comoVamos(plan) : null), [plan])
  const ir = callbacks.onIrA

  if (!plan || !cv) {
    if (datos.cargando) {
      return (
        <div className="space-y-5" role="status" aria-label="Cargando cómo vamos">
          <Esqueleto className="h-[230px] rounded-[26px]" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Esqueleto key={i} className="h-[128px] rounded-[20px]" />)}</div>
          <Esqueleto className="h-[300px] rounded-[22px]" />
        </div>
      )
    }
    return (
      <EstadoVacio
        icono={Activity}
        acento="remesas"
        titulo={datos.error ? 'No se ha podido leer el plan' : 'Todavía no hay plan para este cliente'}
        descripcion={datos.error ?? 'Sale del stock y las ventas de Amazon. Si el cliente acaba de conectarse, aparece tras la primera lectura.'}
        accion={{ texto: 'Volver a intentar', onClick: () => datos.recargar() }}
      />
    )
  }

  const moneda = plan.moneda
  const puntos = hist.datos?.puntos ?? []
  const r = rumbo(puntos)
  const reponer = () => ir('cliente', 'planificador', { cliente: cliente.id })

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-w-0 space-y-5 pb-16">
        <motion.div {...entra(0)}>
          <Veredicto cv={cv} rumbo={r} moneda={moneda} onReponer={reponer} />
        </motion.div>

        <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Cifra
            i={1}
            icono={TrendingDown}
            color={cv.perdidas.unidades > 0 ? COLOR_ESTADO.rojo : COLOR_ESTADO.verde}
            titulo="Ventas perdidas · 90 días"
            valor={cv.perdidas.euros > 0 ? cv.perdidas.euros : cv.perdidas.unidades}
            formato={(n) => (cv.perdidas.euros > 0 ? dinero(n, moneda) : `${entero(n)} uds.`)}
            pie={
              cv.perdidas.unidades > 0
                ? `~${entero(cv.perdidas.unidades)} uds. en ${cv.perdidas.productos} producto${cv.perdidas.productos === 1 ? '' : 's'} · estimación`
                : 'Ninguna: siempre hubo stock'
            }
            ayuda="Días sin stock × lo que vendía cada producto cuando tenía. Es una estimación: no cuenta lo que se vende de más cuando vuelve."
          />
          <Cifra
            i={2}
            icono={PackageX}
            color={cv.ahora.agotadosConVentas > 0 ? COLOR_ESTADO.rojo : COLOR_ESTADO.verde}
            titulo="Agotados que venden"
            valor={cv.ahora.agotadosConVentas}
            pie={cv.ahora.roturas14 > 0 ? `y ${entero(cv.ahora.roturas14)} se agotan en 14 días` : 'Nada más se agota en 14 días'}
            onClick={reponer}
          />
          <Cifra
            i={3}
            icono={Crosshair}
            color={cv.acierto === null ? 'var(--ls-t3)' : cv.acierto.errorPct <= 20 ? COLOR_ESTADO.verde : cv.acierto.errorPct <= 40 ? COLOR_ESTADO.ambar : COLOR_ESTADO.rojo}
            titulo="Acierto de la previsión"
            valor={cv.acierto?.errorPct ?? null}
            formato={(n) => `±${entero(n)} %`}
            pie={
              cv.acierto === null
                ? 'Se mide a los 30 días de la primera previsión'
                : cv.acierto.lado === 'corta'
                  ? `Se quedó corta: vendió más de lo previsto (desde el ${fechaCorta(cv.acierto.desde)})`
                  : cv.acierto.lado === 'larga'
                    ? `Se pasó: vendió menos de lo previsto (desde el ${fechaCorta(cv.acierto.desde)})`
                    : `Lo previsto hace 30 días frente a lo vendido (desde el ${fechaCorta(cv.acierto.desde)})`
            }
            ayuda="Lo que el plan esperaba vender hace 30 días frente a lo que se vendió de verdad. Hasta ±20 % es bueno; con mucha rotura sale peor, porque lo agotado no vende."
          />
          <Cifra
            i={4}
            icono={Truck}
            color={cv.envios.dudosos.length > 0 ? COLOR_ESTADO.rojo : COLOR_ESTADO.azul}
            titulo="Plazo real de un envío"
            valor={cv.envios.plazoMedido}
            formato={(n) => `${entero(n)} días`}
            pie={
              cv.envios.dudosos.length > 0
                ? `${cv.envios.dudosos.length} envío${cv.envios.dudosos.length === 1 ? '' : 's'} no llega${cv.envios.dudosos.length === 1 ? '' : 'n'} (${entero(cv.envios.unidadesDudosas)} uds.)`
                : cv.envios.plazoMedido === null
                  ? `Sin envíos medidos · el plan usa ${cv.envios.plazoDelPlan} días`
                  : `El plan usa ${cv.envios.plazoDelPlan} · medido en ${cv.envios.enviosMedidos} envío${cv.envios.enviosMedidos === 1 ? '' : 's'}`
            }
            ayuda="Transporte + recepción en Amazon de los envíos ya recibidos, frente al que usa el plan para calcular las fechas (se cambia en la Ficha)."
            onClick={() => ir('cliente', 'ficha', { cliente: cliente.id })}
          />
        </div>

        <motion.div {...entra(5)}>
          <Evolucion puntos={puntos} cargando={hist.cargando && !hist.datos} error={hist.error} rumbo={r} moneda={moneda} />
        </motion.div>

        <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <motion.div {...entra(6)} className="min-w-0">
            <DondePerdemos cv={cv} hoy={plan.hoy} moneda={moneda} onReponer={reponer} />
          </motion.div>
          <motion.div {...entra(7)} className="min-w-0 space-y-5">
            <DeMas cv={cv} onVer={() => ir('cliente', 'stock', { cliente: cliente.id })} />
            {cv.envios.dudosos.length > 0 && <NoLlegan cv={cv} hoy={plan.hoy} onVer={() => ir('cliente', 'envios', { cliente: cliente.id })} />}
          </motion.div>
        </div>

        <p className="text-center text-[11.5px] leading-[1.6] text-[var(--ls-t4)]">
          La disponibilidad cuenta los {entero(cv.disponibilidad.productos)} productos que se reponen y ya vendían antes de estos {DIAS_VENTANA} días
          {cv.disponibilidad.nuevosFuera > 0 && <> ({entero(cv.disponibilidad.nuevosFuera)} nuevos no cuentan todavía)</>}; no cuentan los descatalogados, los que no venden ni los
          agotados hace mucho. Sale del plan de cada noche.
        </p>
      </div>
    </MotionConfig>
  )
}

/* ================================================================== */
/* El veredicto                                                        */
/* ================================================================== */

function Veredicto({ cv, rumbo: r, moneda, onReponer }: { cv: DatosComoVamos; rumbo: ReturnType<typeof rumbo>; moneda: string; onReponer: () => void }) {
  const color = TONO_NOTA[cv.nota]
  const pct = cv.disponibilidad.pct
  return (
    <section
      aria-label="Cómo vamos"
      className="relative min-w-0 overflow-hidden rounded-[26px] border shadow-[var(--ls-sombra-2)]"
      style={{
        borderColor: mezcla(color, 26),
        background: `radial-gradient(860px 360px at 0% 0%, ${mezcla(color, 16)}, transparent 62%), radial-gradient(700px 320px at 100% 120%, ${mezcla(ACENTO, 10)}, transparent 65%), var(--ls-sup)`,
      }}
    >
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

      <div className="relative flex min-w-0 flex-col gap-6 p-5 sm:p-7 lg:flex-row lg:items-center">
        <AnilloGrande valor={pct} color={color} />

        <div className="min-w-0 flex-1">
          <p className="inline-flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.14em]" style={{ color }}>
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            ¿Lo estamos haciendo bien?
          </p>
          <h2 className="mt-2 text-[26px] font-semibold leading-[1.12] tracking-[-0.025em] text-[var(--ls-t1)] sm:text-[32px]">{TITULO_NOTA[cv.nota]}</h2>
          {pct !== null ? (
            <p className="mt-2 max-w-[760px] text-[14px] leading-[1.6] text-[var(--ls-t2)]">
              En los últimos {DIAS_VENTANA} días hubo stock el <b className="font-semibold text-[var(--ls-t1)]">{decimal(pct)} %</b> de los días en los{' '}
              {entero(cv.disponibilidad.productos)} productos que venden.
              {cv.perdidas.unidades > 0 && (
                <>
                  {' '}Sin stock se han dejado de vender unas <b className="font-semibold text-[var(--ls-t1)]">{entero(cv.perdidas.unidades)} uds.</b>
                  {cv.perdidas.euros > 0 && <> ({dinero(cv.perdidas.euros, moneda)})</>}.
                </>
              )}
            </p>
          ) : (
            <p className="mt-2 text-[14px] leading-[1.6] text-[var(--ls-t2)]">Hace falta que los productos lleven más de {DIAS_VENTANA} días vendiendo para medirlo.</p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {r && (
              <Chip color={r.cambio === 'mejora' ? COLOR_ESTADO.verde : r.cambio === 'empeora' ? COLOR_ESTADO.rojo : 'var(--ls-t3)'} icono={r.cambio === 'empeora' ? TrendingDown : TrendingUp}>
                Agotados con ventas: {entero(r.antes.agotados)} el {fechaCorta(r.antes.hoy)} → {entero(r.ahora.agotados)} hoy
                {r.cambio === 'mejora' ? ' · mejora' : r.cambio === 'empeora' ? ' · empeora' : ' · igual'}
              </Chip>
            )}
            {cv.ahora.eurosEnRiesgo > 0 && <Chip color={COLOR_ESTADO.ambar} icono={AlertTriangle}>{dinero(cv.ahora.eurosEnRiesgo, moneda)} en riesgo si no se repone</Chip>}
            {cv.disponibilidad.agotadosLargos > 0 && (
              <Chip color="var(--ls-t3)">
                {entero(cv.disponibilidad.agotadosLargos)} agotado{cv.disponibilidad.agotadosLargos === 1 ? '' : 's'} hace mucho: ¿se repone{cv.disponibilidad.agotadosLargos === 1 ? '' : 'n'}? Pregúntalo al cliente
              </Chip>
            )}
          </div>
        </div>

        <div className="flex shrink-0 flex-row flex-wrap gap-2 lg:flex-col lg:items-stretch">
          <Boton variante="primario" icono={Boxes} onClick={onReponer} className="h-11 rounded-[14px] px-5 text-[14px]">
            Ver qué reponer
          </Boton>
        </div>
      </div>
    </section>
  )
}

function AnilloGrande({ valor, color }: { valor: number | null; color: string }) {
  const R = 54
  return (
    <div className="relative grid h-[148px] w-[148px] shrink-0 place-items-center self-center lg:self-auto">
      <svg viewBox="0 0 140 140" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="70" cy="70" r={R} fill="none" stroke="var(--ls-linea)" strokeWidth="11" />
        {valor !== null && (
          <motion.circle
            cx="70"
            cy="70"
            r={R}
            fill="none"
            stroke={color}
            strokeWidth="11"
            strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: Math.max(0.02, valor / 100) }}
            transition={{ duration: 1.1, delay: 0.25, ease: SUAVE }}
            style={{ filter: `drop-shadow(0 0 10px ${mezcla(color, 45)})` }}
          />
        )}
      </svg>
      <div className="relative text-center">
        <p className="text-[34px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ls-t1)]">
          {valor === null ? '—' : <CifraAnimada valor={valor} formato={(n) => `${Math.round(n)}%`} />}
        </p>
        <p className="mt-1 text-[11px] font-medium text-[var(--ls-t3)]">con stock</p>
      </div>
    </div>
  )
}

/* ================================================================== */
/* Las cuatro cifras                                                   */
/* ================================================================== */

function Cifra({
  i,
  icono: Icono,
  color,
  titulo,
  valor,
  formato = (n) => entero(n),
  pie,
  ayuda,
  onClick,
}: {
  i: number
  icono: typeof Truck
  color: string
  titulo: string
  valor: number | null
  formato?: (n: number) => string
  pie: ReactNode
  ayuda?: string
  onClick?: () => void
}) {
  const cuerpo = (
    <>
      <span aria-hidden className="pointer-events-none absolute inset-x-6 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${mezcla(color, 75)}, transparent)` }} />
      <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full" style={{ background: `radial-gradient(circle, ${mezcla(color, 16)}, transparent 70%)` }} />
      <span className="relative flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-[12px] font-medium leading-[1.25] text-[var(--ls-t2)] sm:text-[12.5px]">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px]" style={{ background: mezcla(color, 14), color }}>
            <Icono className="h-[15px] w-[15px]" aria-hidden />
          </span>
          <span className="line-clamp-2 sm:truncate">{titulo}</span>
        </span>
        {onClick && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--ls-t4)] transition-all group-hover:translate-x-0.5 group-hover:text-[var(--ls-t1)]" aria-hidden />}
      </span>
      <span className="relative mt-3 block text-[23px] font-semibold leading-none tracking-[-0.03em] tabular-nums sm:text-[30px]" style={{ color: valor === null ? 'var(--ls-t3)' : 'var(--ls-t1)' }}>
        {valor === null ? '—' : <CifraAnimada valor={valor} formato={formato} />}
      </span>
      <span className="relative mt-2 block text-[11.5px] leading-[1.45] text-[var(--ls-t3)] sm:text-[12px]">{pie}</span>
    </>
  )
  // flex en columna: un <button> centra su contenido en vertical y las tarjetas que se pulsan salían más bajas que las otras
  const clase = cx(CAJA, 'group flex h-full flex-col justify-start rounded-[18px] p-3.5 text-left sm:rounded-[20px] sm:p-4')
  return (
    <motion.div {...entra(i)} className="min-w-0" title={ayuda}>
      {onClick ? (
        <button type="button" onClick={onClick} className={cx(clase, 'ls-elevar w-full hover:border-[var(--ls-linea2)]')} style={FONDO_CAJA}>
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

/* ================================================================== */
/* La evolución                                                        */
/* ================================================================== */

function Evolucion({
  puntos,
  cargando,
  error,
  rumbo: r,
  moneda,
}: {
  puntos: PuntoDeTendencia[]
  cargando: boolean
  error: string | null
  rumbo: ReturnType<typeof rumbo>
  moneda: string
}) {
  const [ref, ancho] = useAncho<HTMLDivElement>()
  const [sobre, setSobre] = useState<number | null>(null)
  const id = useIdSvg('evolucion')
  const alto = 210
  const arriba = 14
  const abajo = 22
  const izq = 26
  const max = Math.max(2, ...puntos.map((p) => Math.max(p.agotados, p.roturas14)))
  const n = puntos.length
  const x = (i: number) => izq + (n <= 1 ? (ancho - izq) / 2 : (i / (n - 1)) * (ancho - izq - 6))
  const y = (v: number) => arriba + (1 - v / max) * (alto - arriba - abajo)
  const base = alto - abajo
  const lineaAgotados = curvaSuave(puntos.map((p, i) => [x(i), y(p.agotados)] as const))
  const lineaRoturas = curvaSuave(puntos.map((p, i) => [x(i), y(p.roturas14)] as const))
  const marcas = [0, Math.round(max / 2), max]
  const rojo = COLOR_ESTADO.rojo
  const ambar = COLOR_ESTADO.ambar

  return (
    <section className={cx(CAJA, 'p-5 sm:p-6')} style={FONDO_CAJA} aria-label="Evolución de los agotados">
      <Titulo
        icono={Activity}
        color={ACENTO}
        sub="La foto de cada noche del plan · últimos 60 días"
        derecha={
          <div className="hidden items-center gap-3 text-[12px] text-[var(--ls-t3)] sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[3px] w-4 rounded-full" style={{ background: rojo }} />
              Agotados que venden
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-[3px] w-4 rounded-full" style={{ background: ambar, opacity: 0.8 }} />
              Se agotan en 14 días
            </span>
          </div>
        }
      >
        ¿Mejora o empeora?
      </Titulo>

      {cargando ? (
        <Esqueleto className="mt-5 h-[210px] w-full rounded-[14px]" />
      ) : error ? (
        <p className="mt-6 text-[13px] text-[var(--ls-t3)]">{error}</p>
      ) : n < 2 ? (
        <p className="mt-6 text-[13px] text-[var(--ls-t3)]">Hace falta más de un día de plan para ver la evolución. El plan se calcula cada noche.</p>
      ) : (
        <>
          {r && (
            <p className="mt-3 text-[13px] leading-[1.6] text-[var(--ls-t2)]">
              {r.cambio === 'mejora' ? (
                <>
                  <b className="font-semibold" style={{ color: COLOR_ESTADO.verde }}>Mejora:</b> el {fechaCorta(r.antes.hoy)} había {entero(r.antes.agotados)} agotados que vendían; hoy {entero(r.ahora.agotados)}.
                </>
              ) : r.cambio === 'empeora' ? (
                <>
                  <b className="font-semibold" style={{ color: rojo }}>Empeora:</b> el {fechaCorta(r.antes.hoy)} había {entero(r.antes.agotados)} agotados que vendían; hoy {entero(r.ahora.agotados)}. Lo de
                  camino no está llegando a tiempo o se está mandando poco.
                </>
              ) : (
                <>
                  <b className="font-semibold text-[var(--ls-t1)]">Igual:</b> {entero(r.ahora.agotados)} agotados que venden, como el {fechaCorta(r.antes.hoy)}.
                </>
              )}
            </p>
          )}
          <div ref={ref} className="relative mt-4 min-w-0" onMouseLeave={() => setSobre(null)}>
            {ancho > 0 && (
              <svg
                width={ancho}
                height={alto}
                className="block cursor-crosshair"
                onMouseMove={(e) => {
                  const caja = e.currentTarget.getBoundingClientRect()
                  const rel = (e.clientX - caja.left - izq) / Math.max(1, ancho - izq - 6)
                  setSobre(Math.max(0, Math.min(n - 1, Math.round(rel * (n - 1)))))
                }}
                aria-hidden
              >
                <defs>
                  <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={rojo} stopOpacity="0.26" />
                    <stop offset="100%" stopColor={rojo} stopOpacity="0" />
                  </linearGradient>
                  <clipPath id={`${id}-recorte`}>
                    <motion.rect x="0" y="0" height={alto} initial={{ width: 0 }} animate={{ width: ancho }} transition={{ duration: 1.3, ease: SUAVE, delay: 0.15 }} />
                  </clipPath>
                </defs>
                {marcas.map((m) => (
                  <g key={m}>
                    <line x1={izq} x2={ancho} y1={y(m)} y2={y(m)} stroke="var(--ls-linea)" strokeDasharray={m === 0 ? undefined : '3 5'} />
                    <text x="0" y={y(m) + 4} fontSize="10.5" fill="var(--ls-t4)">
                      {entero(m)}
                    </text>
                  </g>
                ))}
                <g clipPath={`url(#${id}-recorte)`}>
                  <path d={`${lineaAgotados} L${x(n - 1)},${base} L${x(0)},${base} Z`} fill={`url(#${id})`} />
                  <path d={lineaRoturas} fill="none" stroke={ambar} strokeOpacity="0.8" strokeWidth="2" strokeDasharray="5 4" strokeLinecap="round" />
                  <path d={lineaAgotados} fill="none" stroke={rojo} strokeWidth="2.5" strokeLinecap="round" />
                </g>
                <circle cx={x(n - 1)} cy={y(puntos[n - 1].agotados)} r="4.5" fill={rojo} stroke="var(--ls-sup)" strokeWidth="2" />
                {sobre != null && (
                  <>
                    <line x1={x(sobre)} x2={x(sobre)} y1={arriba} y2={base} stroke="var(--ls-t3)" strokeDasharray="2 3" />
                    <circle cx={x(sobre)} cy={y(puntos[sobre].agotados)} r="4" fill={rojo} stroke="var(--ls-sup)" strokeWidth="2" />
                    <circle cx={x(sobre)} cy={y(puntos[sobre].roturas14)} r="3.5" fill={ambar} stroke="var(--ls-sup)" strokeWidth="2" />
                  </>
                )}
                <text x={izq} y={alto - 4} fontSize="10.5" fill="var(--ls-t4)">
                  {fechaCorta(puntos[0].hoy)}
                </text>
                <text x={(izq + ancho) / 2} y={alto - 4} fontSize="10.5" fill="var(--ls-t4)" textAnchor="middle">
                  {fechaCorta(puntos[Math.floor((n - 1) / 2)].hoy)}
                </text>
                <text x={ancho - 2} y={alto - 4} fontSize="10.5" fill="var(--ls-t4)" textAnchor="end">
                  hoy
                </text>
              </svg>
            )}
            {sobre != null && ancho > 0 && puntos[sobre] && (
              <div
                className="pointer-events-none absolute top-0 z-10 min-w-[180px] rounded-[12px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-3 py-2 shadow-[var(--ls-sombra-3)]"
                style={{ left: Math.min(Math.max(0, x(sobre) - 90), Math.max(0, ancho - 190)) }}
              >
                <p className="text-[11px] text-[var(--ls-t3)]">{fechaLarga(puntos[sobre].hoy)}</p>
                <p className="text-[14px] font-semibold tabular-nums text-[var(--ls-t1)]">
                  <span style={{ color: rojo }}>{entero(puntos[sobre].agotados)}</span> agotados que venden
                </p>
                <p className="text-[11.5px] tabular-nums text-[var(--ls-t3)]">{entero(puntos[sobre].roturas14)} se agotaban en 14 días</p>
                {puntos[sobre].eurosEnRiesgo > 0 && <p className="text-[11.5px] tabular-nums text-[var(--ls-t3)]">{dinero(puntos[sobre].eurosEnRiesgo, moneda)} en riesgo</p>}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  )
}

/* ================================================================== */
/* Dónde perdemos ventas                                               */
/* ================================================================== */

function DondePerdemos({ cv, hoy, moneda, onReponer }: { cv: DatosComoVamos; hoy: string; moneda: string; onReponer: () => void }) {
  return (
    <section className={cx(CAJA, 'flex h-full flex-col p-5 sm:p-6')} style={FONDO_CAJA} aria-label="Dónde perdemos ventas">
      <Titulo icono={TrendingDown} color={COLOR_ESTADO.rojo} sub={`Los productos que más días han estado sin stock en ${DIAS_VENTANA} días`} derecha={<Enlace onClick={onReponer}>Reponer</Enlace>}>
        Dónde perdemos ventas
      </Titulo>
      {cv.peores.length === 0 ? (
        <div className="mt-6 flex items-center gap-3 rounded-[14px] px-4 py-5" style={{ background: mezcla(COLOR_ESTADO.verde, 8) }}>
          <ShieldCheck className="h-5 w-5 shrink-0" style={{ color: COLOR_ESTADO.verde }} aria-hidden />
          <p className="text-[13px] text-[var(--ls-t2)]">Ningún producto que vende se ha quedado sin stock en {DIAS_VENTANA} días.</p>
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-[var(--ls-linea)]">
          {cv.peores.map((p, i) => {
            const estado =
              p.ahora === 'agotado'
                ? { color: COLOR_ESTADO.rojo, texto: p.vuelve ? `Agotado · vuelve el ${fechaCorta(p.vuelve, hoy)}` : 'Agotado · nada de camino' }
                : p.ahora === 'rompe_pronto'
                  ? { color: COLOR_ESTADO.ambar, texto: 'Se agota en menos de 14 días' }
                  : { color: COLOR_ESTADO.verde, texto: 'Hoy tiene stock' }
            return (
              <motion.li
                key={p.sku}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.2 + i * 0.04, ease: SUAVE }}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(150px,0.7fr)_auto]"
              >
                <div className="min-w-0">
                  <Producto asin={p.asin} sku={p.sku} nombre={p.nombre} lado={34} />
                  <p className="mt-1 inline-flex flex-wrap items-center gap-x-2 text-[11.5px]">
                    <span className="inline-flex items-center gap-1 font-medium" style={{ color: estado.color }}>
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: estado.color }} />
                      {estado.texto}
                    </span>
                    {p.propuesta > 0 && <span className="text-[var(--ls-t3)]">· el plan manda {entero(p.propuesta)}</span>}
                  </p>
                </div>
                <div className="order-last col-span-2 min-w-0 sm:order-none sm:col-span-1">
                  <div className="flex items-baseline justify-between gap-2 text-[11.5px] tabular-nums text-[var(--ls-t3)]">
                    <span>
                      <b className="font-semibold text-[var(--ls-t1)]">{entero(p.diasSin)}</b> de {DIAS_VENTANA} días sin stock
                    </span>
                  </div>
                  <div className="mt-1.5 flex h-[7px] overflow-hidden rounded-full bg-[var(--ls-linea)]" aria-hidden>
                    <span className="h-full" style={{ width: `${100 - (p.diasSin / DIAS_VENTANA) * 100}%`, background: mezcla(COLOR_ESTADO.verde, 55) }} />
                    <motion.span
                      className="h-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${(p.diasSin / DIAS_VENTANA) * 100}%` }}
                      transition={{ duration: 0.7, delay: 0.3 + i * 0.04, ease: SUAVE }}
                      style={{ background: COLOR_ESTADO.rojo }}
                    />
                  </div>
                </div>
                <div className="text-right tabular-nums sm:min-w-[96px]">
                  <p className="text-[15px] font-semibold text-[var(--ls-t1)]">{p.euros !== null ? dinero(p.euros, moneda) : `${entero(p.unidades)} uds.`}</p>
                  <p className="text-[11.5px] text-[var(--ls-t3)]">
                    {p.euros !== null ? `~${entero(p.unidades)} uds.` : 'sin precio'}
                  </p>
                </div>
              </motion.li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/* ================================================================== */
/* Stock de más                                                        */
/* ================================================================== */

function DeMas({ cv, onVer }: { cv: DatosComoVamos; onVer: () => void }) {
  const color = COLOR_ESTADO.violeta
  return (
    <section className={cx(CAJA, 'p-5 sm:p-6')} style={FONDO_CAJA} aria-label="Stock de más">
      <Titulo icono={Warehouse} color={color} sub={`Más de ${cv.deMas.coberturaMaxima} días de stock al ritmo de venta`} derecha={<Enlace onClick={onVer}>Stock</Enlace>}>
        Lo que sobra
      </Titulo>
      {cv.deMas.productos === 0 ? (
        <p className="mt-5 text-[13px] text-[var(--ls-t3)]">Nada: ningún producto tiene más stock del que vende en {cv.deMas.coberturaMaxima} días.</p>
      ) : (
        <>
          <p className="mt-4 text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ls-t1)]">
            <CifraAnimada valor={cv.deMas.unidades} />
            <span className="ml-2 text-[13px] font-medium tracking-normal text-[var(--ls-t3)]">
              uds. de más en {cv.deMas.productos} producto{cv.deMas.productos === 1 ? '' : 's'}
            </span>
          </p>
          <ul className="mt-4 space-y-2.5">
            {cv.deMas.lista.map((p) => (
              <li key={p.sku} className="flex min-w-0 items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <Producto asin={p.asin} sku={p.sku} nombre={p.nombre} lado={30} compacto />
                </div>
                <div className="shrink-0 text-right tabular-nums">
                  <p className="text-[13px] font-semibold" style={{ color }}>
                    +{entero(p.deMas)}
                  </p>
                  <p className="text-[11px] text-[var(--ls-t3)]">{entero(p.cobertura)} días</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[11.5px] leading-[1.5] text-[var(--ls-t4)]">Paga almacenaje y no hace falta mandar más: si se repite, se manda de menos en el siguiente envío.</p>
        </>
      )}
    </section>
  )
}

/* ================================================================== */
/* Envíos que no llegan                                                */
/* ================================================================== */

function NoLlegan({ cv, hoy, onVer }: { cv: DatosComoVamos; hoy: string; onVer: () => void }) {
  const rojo = COLOR_ESTADO.rojo
  return (
    <section className={cx(CAJA, 'p-5 sm:p-6')} style={{ ...FONDO_CAJA, borderColor: mezcla(rojo, 30) }} aria-label="Envíos que no llegan">
      <Titulo icono={Timer} color={rojo} sub="Mucho tiempo de camino sin que Amazon reciba nada" derecha={<Enlace onClick={onVer}>Envíos</Enlace>}>
        Envíos que no llegan
      </Titulo>
      <ul className="mt-4 space-y-2">
        {cv.envios.dudosos.map((e) => (
          <li key={`${e.nombre}-${e.referencia}`} className="flex min-w-0 items-center justify-between gap-3 rounded-[12px] px-3 py-2" style={{ background: mezcla(rojo, 7) }}>
            <div className="min-w-0">
              <p className="truncate text-[13px] font-medium text-[var(--ls-t1)]">{e.nombre}</p>
              <p className="truncate text-[11px] text-[var(--ls-t3)]">
                {[e.referencia, e.fechaEnvio ? `salió el ${fechaCorta(e.fechaEnvio, hoy)}` : null].filter(Boolean).join(' · ')}
              </p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p className="text-[13px] font-semibold" style={{ color: rojo }}>
                {e.dias ?? '—'} días
              </p>
              <p className="text-[11px] text-[var(--ls-t3)]">{entero(e.unidades)} uds.</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[11.5px] leading-[1.5] text-[var(--ls-t4)]">El plan ya no cuenta con estas unidades. Revísalo en Seller Central y, si se han perdido, reclámalas.</p>
    </section>
  )
}

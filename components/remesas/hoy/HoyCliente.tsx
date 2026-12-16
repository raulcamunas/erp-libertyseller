'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { MotionConfig, motion } from 'framer-motion'
import {
  AlarmClock, ArrowRight, BarChart3, Boxes, CalendarClock, CheckCircle2, ClipboardList, Hourglass, PackageCheck, Pin, Timer, Truck, Warehouse,
} from 'lucide-react'
import { Boton } from '@/components/ui-ls/Boton'
import { CifraAnimada } from '@/components/ui-ls/Kpi'
import { Esqueleto, EsqueletoTarjeta } from '@/components/ui-ls/Esqueleto'
import { EstadoVacio } from '@/components/ui-ls/EstadoVacio'
import { haceCuanto, mezcla } from '@/components/ui-ls/utilidades'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { HORIZONTE_MAPA, mapaDeRoturas, proximoEnvio, seAcabanPrimero, ventasPorSemana, zonaDeDias, type PuntoDeRotura, type ZonaRotura } from '@/lib/fba/hoy-cliente'
import { ESTADO_INBOUND_TEXTO } from '@/lib/fba/inbound-estados'
import { TRAMOS_EDAD } from '@/lib/fba/inventario'
import type { NotaCliente } from '@/lib/fba/notas-cliente'
import type { LineaPlan, PlanCliente } from '@/lib/fba/plan-tipos'
import { decimal, diasEntre, dinero, entero, fechaCorta, sumarDias } from '../formato'
import { BandaDeCalidad } from '../comun/BandaDeCalidad'
import { ESTADO_STOCK, PRIORIDAD, estadoDeStock, type EstadoStock } from '../comun/estilo-plan'
import { Producto } from '../comun/Producto'
import type { CallbacksRemesas, ClienteRemesas, SesionRemesas } from '../comun/tipos-ui'
import { cx } from '../comun/ui'
import { useAgencia } from '../comun/useAgencia'
import { usePlan } from '../comun/usePlan'
import { useInventario } from '../inventario/useInventario'

/**
 * «HOY» DE UN CLIENTE (`?vista=cliente&seccion=hoy`): la pantalla de entrada de la agencia en cada cliente (16 dic 2026, Raúl: «que el
 * empleado sepa cómo está su stock en FBA, roturas, tiempo en almacén… visualmente potente y que dé gusto trabajar ahí»).
 *
 * De arriba abajo:
 *   1. Notas fijadas de la Ficha (lo que no se puede olvidar de este cliente).
 *   2. El siguiente envío: cuenta atrás hasta el día que tiene que salir, unidades, referencias y lo que se pierde si no sale. Al lado, la salud
 *      del stock (cuántas referencias están agotadas, rompen pronto, bien, de sobra…).
 *   3. Cinco cifras: vendibles, de camino, cobertura, ventas de 30 días y pedidos en marcha.
 *   4. El MAPA DE ROTURAS: cada referencia en el día que se queda sin stock (60 días), con la línea «si sale hoy, a la venta el…». Lo que queda a
 *      su izquierda se agota antes de que llegue nada nuevo.
 *   5. Lo que se acaba primero y lo que va de camino a Amazon.
 *   6. Tiempo en almacén (antigüedad de Amazon y su coste) y ventas de las últimas 12 semanas.
 *
 * Todo sale de lo que ya calculan el plan (usePlan, el mismo que «Reponer») y el inventario (useInventario, el mismo que «Stock»): las dos
 * lecturas se recuerdan 5 min, así que saltar entre pestañas no vuelve a pedir nada. Solo agencia.
 */

const ZONA: Record<ZonaRotura, { color: string; texto: string }> = {
  tarde: { color: COLOR_ESTADO.rojo, texto: 'No llega a tiempo' },
  pedir: { color: COLOR_ESTADO.ambar, texto: 'Hay que mandar ya' },
  bien: { color: COLOR_ESTADO.verde, texto: 'Con margen' },
}

const ORDEN_SALUD: EstadoStock[] = ['agotado', 'urgente', 'bajo', 'ok', 'exceso', 'parado', 'sin_ventas']

const TARJETA = 'relative min-w-0 overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]'
const ACENTO = 'var(--ls-mod-remesas)'

const aparecer = (i: number) => ({
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.35, delay: 0.04 * i, ease: [0.22, 1, 0.36, 1] as const },
})

export function HoyCliente({ sesion, cliente, callbacks }: { sesion: SesionRemesas; cliente: ClienteRemesas; callbacks: CallbacksRemesas }) {
  const datos = usePlan(cliente.id, { todas: true })
  const inv = useInventario(cliente.id)
  const notas = useAgencia<{ notas: NotaCliente[]; migracion399: boolean }>(`/api/fba/notas?cliente=${cliente.id}`, { que: 'No se han podido leer las anotaciones' })
  const plan = datos.plan && datos.deAgencia ? (datos.plan as PlanCliente) : null
  const ir = callbacks.onIrA

  const calc = useMemo(() => {
    if (!plan) return null
    const L = plan.plazo.hastaLaVenta
    const lineas = plan.lineas
    const salud = new Map<EstadoStock, number>()
    for (const l of lineas) {
      const e = estadoDeStock(l, plan.ajustes.coberturaMaxima)
      if (e === 'sin_datos') continue
      salud.set(e, (salud.get(e) ?? 0) + 1)
    }
    return {
      L,
      mapa: mapaDeRoturas(lineas, L),
      primero: seAcabanPrimero(lineas, 7),
      proximo: proximoEnvio(datos.envios, plan.envios),
      salud: ORDEN_SALUD.map((e) => ({ e, n: salud.get(e) ?? 0 })).filter((x) => x.n > 0),
    }
  }, [plan, datos.envios])

  if (!plan || !calc) {
    if (datos.cargando) {
      return (
        <div className="space-y-4" role="status" aria-label="Cargando el día del cliente">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Esqueleto className="h-[230px] rounded-[16px]" />
            <Esqueleto className="h-[230px] rounded-[16px]" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <EsqueletoTarjeta key={i} />)}</div>
          <Esqueleto className="h-[260px] rounded-[16px]" />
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

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-w-0 space-y-4 pb-16">
        <BandaDeCalidad
          calidad={plan.calidad}
          esAdmin={sesion.esAdmin}
          puedeEditar={cliente.puedeEditar}
          hoy={hoy}
          onPonerPlazos={cliente.puedeEditar ? () => ir('cliente', 'ficha', { cliente: cliente.id }) : undefined}
        />

        {fijadas.length > 0 && (
          <motion.div {...aparecer(0)} className="flex min-w-0 flex-col gap-2 sm:flex-row">
            {fijadas.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => ir('cliente', 'ficha', { cliente: cliente.id })}
                className="group flex min-w-0 flex-1 items-start gap-2 rounded-[12px] border px-3 py-2 text-left text-[12.5px] leading-[1.45] text-[var(--ls-t2)] transition-colors hover:text-[var(--ls-t1)]"
                style={{ borderColor: mezcla(COLOR_ESTADO.ambar, 35), background: mezcla(COLOR_ESTADO.ambar, 8) }}
                title="Nota fijada en la Ficha del cliente"
              >
                <Pin className="mt-[2px] h-3.5 w-3.5 shrink-0" style={{ color: COLOR_ESTADO.ambar }} aria-hidden />
                <span className="line-clamp-2 min-w-0 whitespace-pre-line">{n.texto}</span>
              </button>
            ))}
          </motion.div>
        )}

        {/* ================= SIGUIENTE ENVÍO + SALUD ================= */}
        <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
          <motion.div {...aparecer(1)}>
            <ProximoEnvio
              proximo={calc.proximo}
              hoy={hoy}
              moneda={moneda}
              plazo={plan.plazo}
              primeraRotura={r.primeraRotura}
              onPreparar={() => ir('cliente', 'planificador', { cliente: cliente.id })}
              onAbrir={calc.proximo?.id ? () => callbacks.onAbrirEnvioPropuesto(calc.proximo!.id!) : undefined}
              onFicha={() => ir('cliente', 'ficha', { cliente: cliente.id })}
            />
          </motion.div>
          <motion.div {...aparecer(2)}>
            <SaludDelStock salud={calc.salud} total={r.referencias} enRiesgo={r.eurosEnRiesgo} moneda={moneda} onVer={() => ir('cliente', 'planificador', { cliente: cliente.id })} />
          </motion.div>
        </div>

        {/* ================= CIFRAS ================= */}
        <div className="ls-sin-barra -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 xl:grid-cols-5">
          <Cifra i={3} icono={PackageCheck} titulo="Vendibles en Amazon" valor={r.vendibles} pie={`${entero(r.referencias)} referencias`} color={ACENTO} />
          <Cifra i={4} icono={Truck} titulo="De camino" valor={r.deCamino} pie={plan.enCamino.length ? `${plan.enCamino.length} envío${plan.enCamino.length === 1 ? '' : 's'} hacia Amazon` : 'Nada en tránsito'} color={COLOR_ESTADO.azul} onClick={() => ir('cliente', 'envios', { cliente: cliente.id })} />
          <Cifra i={5} icono={Hourglass} titulo="Cobertura" valor={r.coberturaMediana} sufijo=" días" pie="La mediana de lo que se vende" color={colorDeDias(r.coberturaMediana, calc.L)} />
          <Cifra
            i={6}
            icono={BarChart3}
            titulo="Vendidas en 30 días"
            valor={invR ? invR.vendidas30 : null}
            cargando={inv.cargando && !invR}
            pie={invR ? `${decimal(invR.ritmo30)} al día${invR.valorVentas30 > 0 ? ` · ${dinero(invR.valorVentas30, moneda)}` : ''}` : '—'}
            color={COLOR_ESTADO.verde}
          />
          <Cifra
            i={7}
            icono={ClipboardList}
            titulo="Pedidos en marcha"
            valor={cliente.contadores.propuestas}
            pie={cliente.contadores.listas ? `${cliente.contadores.listas} listo${cliente.contadores.listas === 1 ? '' : 's'} para enviar` : 'Preparándose con el cliente'}
            color={COLOR_ESTADO.violeta}
            onClick={() => ir('cliente', 'propuestas', { cliente: cliente.id })}
          />
        </div>

        {/* ================= MAPA DE ROTURAS ================= */}
        <motion.div {...aparecer(8)}>
          <MapaDeRoturas mapa={calc.mapa} L={calc.L} hoy={hoy} enCamino={plan.enCamino} onVer={() => ir('cliente', 'planificador', { cliente: cliente.id })} />
        </motion.div>

        {/* ================= SE ACABAN + DE CAMINO ================= */}
        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <motion.div {...aparecer(9)}>
            <SeAcaban lineas={calc.primero} L={calc.L} hoy={hoy} onVer={() => ir('cliente', 'planificador', { cliente: cliente.id })} />
          </motion.div>
          <motion.div {...aparecer(10)}>
            <DeCamino envios={plan.enCamino} hoy={hoy} onAbrir={(remesa) => ir('cliente', 'envios', { cliente: cliente.id, remesa })} />
          </motion.div>
        </div>

        {/* ================= ALMACÉN + VENTAS ================= */}
        <div className="grid min-w-0 gap-4 xl:grid-cols-2">
          <motion.div {...aparecer(11)}>
            <TiempoEnAlmacen inv={inv.datos} cargando={inv.cargando} moneda={moneda} onVer={() => ir('cliente', 'stock', { cliente: cliente.id })} />
          </motion.div>
          <motion.div {...aparecer(12)}>
            <Ventas porDia={inv.datos?.porDia ?? null} cargando={inv.cargando} onVer={() => ir('cliente', 'ventas', { cliente: cliente.id })} />
          </motion.div>
        </div>

        {datos.pasada?.calculadoAt && <p className="text-center text-[11.5px] text-[var(--ls-t4)]">Plan calculado {haceCuanto(datos.pasada.calculadoAt)} · se recalcula solo cada noche</p>}
      </div>
    </MotionConfig>
  )
}

/* ------------------------------------------------------------------ */
/* Piezas                                                              */
/* ------------------------------------------------------------------ */

function colorDeDias(d: number | null, L: number): string {
  if (d == null) return COLOR_ESTADO.verde
  return ZONA[zonaDeDias(d, L)].color
}

function Cabecera({ icono: Icono, titulo, sub, accion, color = ACENTO }: { icono: typeof Truck; titulo: string; sub?: ReactNode; accion?: ReactNode; color?: string }) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-3 px-4 pt-4 sm:px-5">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-[1px] grid h-7 w-7 shrink-0 place-items-center rounded-[9px]" style={{ background: mezcla(color, 14), color }}>
          <Icono className="h-[15px] w-[15px]" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 className="text-[14px] font-semibold leading-tight text-[var(--ls-t1)]">{titulo}</h3>
          {sub && <p className="mt-0.5 text-[12px] leading-[1.45] text-[var(--ls-t3)]">{sub}</p>}
        </div>
      </div>
      {accion}
    </div>
  )
}

function VerMas({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[12px] font-medium text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]">
      {children}
      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
    </button>
  )
}

/* ---------------- Siguiente envío ---------------- */

function ProximoEnvio({
  proximo,
  hoy,
  moneda,
  plazo,
  primeraRotura,
  onPreparar,
  onAbrir,
  onFicha,
}: {
  proximo: ReturnType<typeof proximoEnvio>
  hoy: string
  moneda: string
  plazo: PlanCliente['plazo']
  primeraRotura: string | null
  onPreparar: () => void
  onAbrir?: () => void
  onFicha: () => void
}) {
  const dias = proximo ? diasEntre(hoy, proximo.salirAntesDe) : null
  const color = dias == null ? COLOR_ESTADO.verde : dias <= 0 ? COLOR_ESTADO.rojo : dias <= 7 ? COLOR_ESTADO.ambar : ACENTO
  const titulo = dias == null ? 'Nada que mandar por ahora' : dias < 0 ? 'Tenía que haber salido' : dias === 0 ? 'Tiene que salir hoy' : dias === 1 ? 'Tiene que salir mañana' : 'Tiene que salir en'
  // El anillo se llena según se acerca el día (30 días = vacío)
  const lleno = dias == null ? 1 : Math.max(0.04, Math.min(1, 1 - dias / 30))
  const etapas = [
    { k: 'Preparar', d: plazo.preparacion },
    { k: 'Transporte', d: plazo.transporte },
    { k: 'Recepción', d: plazo.recepcion },
  ]
  const totalEtapas = Math.max(1, etapas.reduce((s, e) => s + e.d, 0))

  return (
    <div className={cx(TARJETA, 'h-full')} style={{ background: `radial-gradient(520px circle at 0% 0%, ${mezcla(color, 13)}, transparent 62%), var(--ls-sup)` }}>
      <div className="flex min-w-0 flex-col gap-5 p-4 sm:flex-row sm:items-center sm:p-5">
        {/* Anillo con la cuenta atrás */}
        <div className="relative mx-auto grid h-[132px] w-[132px] shrink-0 place-items-center sm:mx-0">
          <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden>
            <circle cx="60" cy="60" r="52" fill="none" stroke="var(--ls-linea)" strokeWidth="9" />
            <motion.circle
              cx="60"
              cy="60"
              r="52"
              fill="none"
              stroke={color}
              strokeWidth="9"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: lleno }}
              transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
            />
          </svg>
          <div className="relative text-center">
            {dias == null ? (
              <CheckCircle2 className="mx-auto h-10 w-10" style={{ color }} aria-hidden />
            ) : (
              <>
                <CifraAnimada valor={Math.abs(dias)} className="block text-[38px] font-semibold leading-none tabular-nums text-[var(--ls-t1)]" />
                <span className="mt-1 block text-[11.5px] font-medium uppercase tracking-[0.08em] text-[var(--ls-t3)]">{dias < 0 ? 'días tarde' : dias === 1 ? 'día' : 'días'}</span>
              </>
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.1em]" style={{ color }}>
            Siguiente envío a Amazon
          </p>
          <h2 className="mt-1 text-[21px] font-semibold leading-tight tracking-[-0.01em] text-[var(--ls-t1)]">
            {titulo}
            {dias != null && dias > 1 && <> {dias} días</>}
          </h2>
          {proximo ? (
            <>
              <p className="mt-1.5 text-[13px] leading-[1.5] text-[var(--ls-t2)]">
                Salir antes del <b className="font-semibold text-[var(--ls-t1)]">{fechaCorta(proximo.salirAntesDe, hoy)}</b>
                {proximo.aLaVenta && <> para estar a la venta el {fechaCorta(proximo.aLaVenta, hoy)}</>}.{' '}
                {entero(proximo.unidades)} unidades de {entero(proximo.referencias)} referencia{proximo.referencias === 1 ? '' : 's'}
                {proximo.cajas ? <> · ~{entero(proximo.cajas)} cajas</> : null}.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {PRIORIDAD[proximo.prioridad as keyof typeof PRIORIDAD] && (
                  <Etiqueta color={COLOR_ESTADO[PRIORIDAD[proximo.prioridad as keyof typeof PRIORIDAD].tono]}>{PRIORIDAD[proximo.prioridad as keyof typeof PRIORIDAD].texto}</Etiqueta>
                )}
                {proximo.eurosEnRiesgo ? <Etiqueta color={COLOR_ESTADO.rojo}>{dinero(proximo.eurosEnRiesgo, moneda)} en ventas si se retrasa</Etiqueta> : null}
                {!proximo.id && <Etiqueta color="var(--ls-t3)">Calculado por el plan</Etiqueta>}
              </div>
            </>
          ) : (
            <p className="mt-1.5 text-[13px] leading-[1.5] text-[var(--ls-t2)]">
              Con lo que hay en Amazon y lo que ya va de camino no hace falta mandar nada todavía.
              {primeraRotura && <> La primera referencia se agota el {fechaCorta(primeraRotura, hoy)}.</>}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Boton variante="primario" tamano="sm" icono={Boxes} onClick={onPreparar}>
              {proximo ? 'Preparar el envío' : 'Ver qué reponer'}
            </Boton>
            {onAbrir && (
              <Boton variante="secundario" tamano="sm" iconoDerecha={ArrowRight} onClick={onAbrir}>
                Ver la propuesta del plan
              </Boton>
            )}
          </div>
        </div>
      </div>

      {/* El plazo hasta la venta, por etapas */}
      <button type="button" onClick={onFicha} className="group block w-full border-t border-[var(--ls-linea)] px-4 py-3 text-left sm:px-5" title="Los tiempos de envío se cambian en la Ficha">
        <div className="flex items-center justify-between gap-3 text-[11.5px] text-[var(--ls-t3)]">
          <span className="inline-flex items-center gap-1.5">
            <Timer className="h-3.5 w-3.5" aria-hidden />
            De que sale a que se vende: <b className="font-semibold text-[var(--ls-t1)]">{plazo.hastaLaVenta} días</b>
            {plazo.margen > 0 && <> + {plazo.margen} de margen</>}
            {plazo.sinConfirmar && <span style={{ color: COLOR_ESTADO.ambar }}> · sin confirmar</span>}
          </span>
          <span className="hidden items-center gap-1 font-medium group-hover:text-[var(--ls-t1)] sm:inline-flex">
            Cambiar tiempos <ArrowRight className="h-3 w-3" aria-hidden />
          </span>
        </div>
        <div className="mt-2 flex h-2 w-full gap-[3px] overflow-hidden rounded-full">
          {etapas.map((e, i) => (
            <motion.span
              key={e.k}
              className="h-full rounded-full"
              style={{ width: `${(e.d / totalEtapas) * 100}%`, background: [COLOR_ESTADO.violeta, COLOR_ESTADO.azul, ACENTO][i], transformOrigin: 'left' }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, delay: 0.3 + i * 0.12, ease: [0.22, 1, 0.36, 1] }}
            />
          ))}
        </div>
        <div className="mt-1.5 flex gap-[3px] text-[11px] text-[var(--ls-t4)]">
          {etapas.map((e) => (
            <span key={e.k} className="truncate" style={{ width: `${(e.d / totalEtapas) * 100}%` }}>
              {e.k} {e.d} d
            </span>
          ))}
        </div>
      </button>
    </div>
  )
}

function Etiqueta({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full px-2 py-[3px] text-[11.5px] font-medium" style={{ color, background: mezcla(color, 13) }}>
      {children}
    </span>
  )
}

/* ---------------- Salud del stock ---------------- */

function SaludDelStock({
  salud,
  total,
  enRiesgo,
  moneda,
  onVer,
}: {
  salud: Array<{ e: EstadoStock; n: number }>
  total: number
  enRiesgo: number
  moneda: string
  onVer: () => void
}) {
  const suma = Math.max(1, salud.reduce((s, x) => s + x.n, 0))
  const bien = salud.find((x) => x.e === 'ok')?.n ?? 0
  const pct = Math.round((bien / suma) * 100)
  return (
    <div className={cx(TARJETA, 'flex h-full flex-col')}>
      <Cabecera icono={Warehouse} titulo="Cómo está el stock" sub={`${entero(total)} referencias en el plan`} accion={<VerMas onClick={onVer}>Reponer</VerMas>} />
      <div className="flex flex-1 flex-col justify-between gap-4 px-4 pb-4 pt-3 sm:px-5">
        <div>
          {salud.length === 0 ? (
            <p className="text-[13px] text-[var(--ls-t3)]">Todavía no hay referencias con ventas en el plan.</p>
          ) : (
            <div className="flex items-end gap-2">
              <span className="text-[34px] font-semibold leading-none tabular-nums text-[var(--ls-t1)]">
                <CifraAnimada valor={pct} formato={(n) => `${Math.round(n)} %`} />
              </span>
              <span className="pb-1 text-[12.5px] text-[var(--ls-t3)]">de las referencias, bien</span>
            </div>
          )}
          <div className="mt-3 flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-[var(--ls-sup2)]">
            {salud.map((x, i) => (
              <motion.span
                key={x.e}
                title={`${ESTADO_STOCK[x.e].texto}: ${x.n}`}
                className="h-full first:rounded-l-full last:rounded-r-full"
                style={{ width: `${(x.n / suma) * 100}%`, background: COLOR_ESTADO[ESTADO_STOCK[x.e].tono], transformOrigin: 'left' }}
                initial={{ scaleX: 0, opacity: 0 }}
                animate={{ scaleX: 1, opacity: 1 }}
                transition={{ duration: 0.55, delay: 0.25 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
              />
            ))}
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5">
          {salud.map((x) => (
            <li key={x.e} className="flex min-w-0 items-center justify-between gap-2 text-[12.5px]">
              <span className="flex min-w-0 items-center gap-1.5 text-[var(--ls-t2)]">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: COLOR_ESTADO[ESTADO_STOCK[x.e].tono] }} />
                <span className="truncate">{ESTADO_STOCK[x.e].texto}</span>
              </span>
              <span className="font-semibold tabular-nums text-[var(--ls-t1)]">{entero(x.n)}</span>
            </li>
          ))}
        </ul>
        {enRiesgo > 0 && (
          <p className="rounded-[10px] px-3 py-2 text-[12px] leading-[1.45]" style={{ background: mezcla(COLOR_ESTADO.rojo, 9), color: 'var(--ls-t2)' }}>
            <b style={{ color: COLOR_ESTADO.rojo }}>{dinero(enRiesgo, moneda)}</b> en ventas se pierden si no se repone a tiempo.
          </p>
        )}
      </div>
    </div>
  )
}

/* ---------------- Cifras ---------------- */

function Cifra({
  i,
  icono: Icono,
  titulo,
  valor,
  sufijo = '',
  pie,
  color,
  cargando = false,
  onClick,
}: {
  i: number
  icono: typeof Truck
  titulo: string
  valor: number | null
  sufijo?: string
  pie: string
  color: string
  cargando?: boolean
  onClick?: () => void
}) {
  const cuerpo = (
    <>
      <span aria-hidden className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full opacity-70 blur-2xl max-sm:hidden" style={{ background: mezcla(color, 22) }} />
      <span className="flex items-center gap-1.5 text-[12px] font-medium text-[var(--ls-t3)]">
        <Icono className="h-3.5 w-3.5" style={{ color }} aria-hidden />
        {titulo}
      </span>
      <span className="mt-2 block text-[26px] font-semibold leading-none tabular-nums text-[var(--ls-t1)]">
        {cargando ? <Esqueleto className="h-[26px] w-20" /> : valor == null ? '—' : <CifraAnimada valor={valor} formato={(n) => `${entero(n)}${sufijo}`} />}
      </span>
      <span className="mt-1.5 block truncate text-[11.5px] text-[var(--ls-t4)]">{pie}</span>
    </>
  )
  const clase = cx(TARJETA, 'w-[72vw] max-w-[260px] shrink-0 snap-start px-4 py-3.5 text-left sm:w-auto sm:max-w-none')
  return (
    <motion.div {...aparecer(i)} className="contents">
      {onClick ? (
        <button type="button" onClick={onClick} className={cx(clase, 'transition-colors hover:border-[var(--ls-linea2)]')}>
          {cuerpo}
        </button>
      ) : (
        <div className={clase}>{cuerpo}</div>
      )}
    </motion.div>
  )
}

/* ---------------- Mapa de roturas ---------------- */

const ALTO_CARRIL = 30
/** Arriba del mapa: la etiqueta «si sale hoy»; dentro, un hueco para los camiones antes del primer carril */
const CABEZA = 26
const HUECO_CAMIONES = 16

function MapaDeRoturas({
  mapa,
  L,
  hoy,
  enCamino,
  onVer,
}: {
  mapa: ReturnType<typeof mapaDeRoturas>
  L: number
  hoy: string
  enCamino: PlanCliente['enCamino']
  onVer: () => void
}) {
  const [activo, setActivo] = useState<PuntoDeRotura | null>(null)
  const H = HORIZONTE_MAPA
  const x = (d: number) => `${(Math.max(0, Math.min(H, d)) / H) * 100}%`
  const carriles = Math.max(3, ...mapa.puntos.map((p) => p.carril + 1))
  const alto = HUECO_CAMIONES + carriles * ALTO_CARRIL + 10
  const llegadas = enCamino
    .filter((e) => e.llegadaPrevista && !e.dudoso)
    .map((e) => ({ ...e, d: diasEntre(hoy, e.llegadaPrevista!) }))
    .filter((e) => e.d >= 0 && e.d <= H)
  const marcas = [0, 7, 14, 21, 30, 45, 60]
  const tarde = mapa.puntos.filter((p) => p.zona === 'tarde').length + mapa.agotadas.length
  const radio = (p: PuntoDeRotura) => Math.round(Math.max(9, Math.min(20, 8 + Math.sqrt(p.ritmo) * 4)))

  return (
    <div className={TARJETA}>
      <Cabecera
        icono={AlarmClock}
        titulo="Mapa de roturas · próximos 60 días"
        color={tarde ? COLOR_ESTADO.rojo : ACENTO}
        sub={
          <>
            Cada punto es un producto en el día que se queda sin stock (cuenta lo que hay en Amazon y lo que ya va de camino). Más grande = vende más.{' '}
            {tarde > 0 ? (
              <b style={{ color: COLOR_ESTADO.rojo }}>
                {tarde} se agota{tarde === 1 ? '' : 'n'} antes de que pueda llegar un envío nuevo.
              </b>
            ) : (
              'Ninguno se agota antes de que pueda llegar un envío nuevo.'
            )}
          </>
        }
        accion={<VerMas onClick={onVer}>Reponer</VerMas>}
      />

      <div className="flex min-w-0 gap-3 px-4 pb-4 pt-4 sm:px-5">
        {/* Agotadas, aparte */}
        <div className="flex w-[78px] shrink-0 flex-col items-center justify-center gap-1 rounded-[12px] border border-dashed text-center" style={{ borderColor: mezcla(COLOR_ESTADO.rojo, 40), background: mezcla(COLOR_ESTADO.rojo, 6) }}>
          <span className="text-[24px] font-semibold leading-none tabular-nums" style={{ color: mapa.agotadas.length ? COLOR_ESTADO.rojo : 'var(--ls-t4)' }}>
            <CifraAnimada valor={mapa.agotadas.length} />
          </span>
          <span className="text-[11px] leading-tight text-[var(--ls-t3)]">agotados ya</span>
        </div>

        <div className="ls-sin-barra min-w-0 flex-1 overflow-x-auto">
          <div className="relative min-w-[520px]" style={{ height: CABEZA + alto + 24 }}>
            {/* La etiqueta de «si sale hoy», encima de su línea */}
            <span
              className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-[3px] text-[10.5px] font-semibold"
              style={{ left: `clamp(110px, ${x(L)}, calc(100% - 110px))`, color: COLOR_ESTADO.rojo, background: mezcla(COLOR_ESTADO.rojo, 12) }}
            >
              Si sale hoy, a la venta el {fechaCorta(sumarDias(hoy, L), hoy)}
            </span>
            <div className="absolute inset-x-0" style={{ top: CABEZA, height: alto }}>
            {/* Zonas: no llega · hay que mandar · con margen */}
            <div className="absolute inset-x-0 top-0 rounded-[10px]" style={{ height: alto, background: 'var(--ls-sup2)' }} />
            <motion.div
              className="absolute left-0 top-0 rounded-l-[10px]"
              style={{ width: x(L), height: alto, background: mezcla(COLOR_ESTADO.rojo, 10), transformOrigin: 'left' }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            />
            <motion.div
              className="absolute top-0"
              style={{ left: x(L), width: `calc(${x(L + 14)} - ${x(L)})`, height: alto, background: mezcla(COLOR_ESTADO.ambar, 9), transformOrigin: 'left' }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            />
            {/* La línea de «si sale hoy» */}
            <div className="absolute top-0 border-l-2 border-dashed" style={{ left: x(L), height: alto, borderColor: COLOR_ESTADO.rojo }} />

            {/* Marcas de días (la primera y la última, pegadas a su borde para que no se corten) */}
            {marcas.map((d) => (
              <span key={d} className="absolute top-0 text-[10.5px] tabular-nums text-[var(--ls-t4)]" style={{ left: x(d), height: alto }}>
                <span className="absolute inset-y-0 border-l border-[var(--ls-linea)]" />
                <span className={cx('absolute whitespace-nowrap', d === 0 ? 'left-0' : d === H ? 'right-0' : '-translate-x-1/2')} style={{ top: alto + 6 }}>
                  {d === 0 ? 'hoy' : `${d} d`}
                </span>
              </span>
            ))}

            {/* Lo que llega de camino */}
            {llegadas.map((e) => (
              <span key={e.remesaId} className="absolute -translate-x-1/2" style={{ left: x(e.d), top: 2 }} title={`${e.nombre}: llega hacia el ${fechaCorta(e.llegadaPrevista, hoy)} (${entero(e.unidades - e.recibidas)} uds.)`}>
                <Truck className="h-3.5 w-3.5" style={{ color: COLOR_ESTADO.azul }} aria-hidden />
              </span>
            ))}

            {/* Los productos */}
            {mapa.puntos.map((p) => {
              const tam = radio(p)
              const c = ZONA[p.zona].color
              return (
                <motion.button
                  key={p.sku}
                  type="button"
                  aria-label={`${p.nombre ?? p.sku}: se agota en ${p.dias} días`}
                  onMouseEnter={() => setActivo(p)}
                  onFocus={() => setActivo(p)}
                  onClick={() => setActivo((a) => (a?.sku === p.sku ? null : p))}
                  className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full outline-none ring-offset-2 ring-offset-[var(--ls-sup2)] focus-visible:ring-2"
                  style={{
                    left: x(p.dias),
                    top: HUECO_CAMIONES + p.carril * ALTO_CARRIL + ALTO_CARRIL / 2,
                    width: tam,
                    height: tam,
                    background: c,
                    boxShadow: `0 0 0 3px ${mezcla(c, 22)}, 0 4px 14px ${mezcla(c, 35)}`,
                  }}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: activo?.sku === p.sku ? 1.35 : 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 22, delay: activo ? 0 : 0.2 + (p.dias / H) * 0.7 }}
                />
              )
            })}

            </div>
          </div>
        </div>
      </div>

      {/* El producto del punto señalado: en una franja fija (una ficha flotante se cortaba con el desplazamiento del gráfico y no se ve al tocar) */}
      <div className="mx-4 mb-3 flex min-h-[60px] items-center rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-2 sm:mx-5" aria-live="polite">
        {activo ? (
          <motion.div
            key={activo.sku}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="grid w-full min-w-0 grid-cols-2 items-center gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]"
          >
            <span className="col-span-2 min-w-0 sm:col-span-1">
              <Producto asin={activo.asin} sku={activo.sku} nombre={activo.nombre} lado={34} sinCopiar />
            </span>
            <Dato texto="Se agota" color={ZONA[activo.zona].color}>
              {fechaCorta(sumarDias(hoy, activo.dias), hoy)} · {activo.dias} d
            </Dato>
            <Dato texto="En Amazon">{entero(activo.vendibles)}</Dato>
            <Dato texto="De camino">{entero(activo.deCamino)}</Dato>
            <Dato texto="Vende al día">{decimal(activo.ritmo)}</Dato>
          </motion.div>
        ) : (
          <p className="text-[12px] text-[var(--ls-t4)]">Pasa el ratón (o toca) un punto para ver qué producto es, cuánto queda y cuánto vende.</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--ls-linea)] px-4 py-2.5 text-[11.5px] text-[var(--ls-t3)] sm:px-5">
        {(['tarde', 'pedir', 'bien'] as ZonaRotura[]).map((z) => (
          <span key={z} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: ZONA[z].color }} />
            {ZONA[z].texto} ({entero(mapa.puntos.filter((p) => p.zona === z).length)})
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <Truck className="h-3.5 w-3.5" style={{ color: COLOR_ESTADO.azul }} aria-hidden />
          Llega un envío
        </span>
        {mapa.fuera > 0 && <span className="ml-auto text-[var(--ls-t4)]">{entero(mapa.fuera)} aguantan más de 60 días</span>}
      </div>
    </div>
  )
}

function Dato({ texto, color, children }: { texto: string; color?: string; children: ReactNode }) {
  return (
    <span className="min-w-0">
      <span className="block text-[11px] text-[var(--ls-t4)]">{texto}</span>
      <span className="block truncate text-[13px] font-semibold tabular-nums" style={{ color: color ?? 'var(--ls-t1)' }}>
        {children}
      </span>
    </span>
  )
}

/* ---------------- Lo que se acaba primero ---------------- */

function SeAcaban({ lineas, L, hoy, onVer }: { lineas: Array<LineaPlan & { dias: number; ritmoDia: number }>; L: number; hoy: string; onVer: () => void }) {
  const tope = Math.max(L + 14, 30)
  return (
    <div className={cx(TARJETA, 'h-full')}>
      <Cabecera icono={Hourglass} titulo="Lo que se acaba primero" sub={`La línea marca los ${L} días que tarda en estar a la venta un envío que salga hoy`} accion={<VerMas onClick={onVer}>Ver todo</VerMas>} />
      {lineas.length === 0 ? (
        <p className="px-5 pb-5 pt-3 text-[13px] text-[var(--ls-t3)]">Nada se agota en el horizonte del plan.</p>
      ) : (
        <ul className="divide-y divide-[var(--ls-linea)] px-2 pb-2 pt-2 sm:px-3">
          {lineas.map((l, i) => {
            const z = zonaDeDias(l.dias, L)
            const c = l.dias === 0 ? COLOR_ESTADO.rojo : ZONA[z].color
            return (
              <motion.li
                key={l.sku}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3, delay: 0.1 + i * 0.05 }}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-2 py-2.5 sm:grid-cols-[minmax(0,1.2fr)_minmax(120px,1fr)_auto]"
              >
                <Producto asin={l.asin} sku={l.sku} nombre={l.nombre} lado={34} sinCopiar />
                <div className="order-3 col-span-2 sm:order-none sm:col-span-1">
                  <div className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--ls-sup2)]">
                    <motion.span
                      className="absolute inset-y-0 left-0 rounded-full"
                      style={{ width: `${Math.max(3, Math.min(100, (l.dias / tope) * 100))}%`, background: c, transformOrigin: 'left' }}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.6, delay: 0.2 + i * 0.05, ease: [0.22, 1, 0.36, 1] }}
                    />
                    <span className="absolute inset-y-[-2px] w-[2px] bg-[var(--ls-t2)]" style={{ left: `${Math.min(100, (L / tope) * 100)}%` }} />
                  </div>
                  <p className="mt-1 truncate text-[11.5px] text-[var(--ls-t3)]">
                    {entero(l.vendibles)} en Amazon · vende {decimal(l.ritmoDia)}/día
                    {l.deCamino > 0 && <> · {entero(l.deCamino)} de camino</>}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[14px] font-semibold tabular-nums" style={{ color: c }}>
                    {l.dias === 0 ? 'Agotado' : `${l.dias} d`}
                  </p>
                  <p className="text-[11px] text-[var(--ls-t4)]">
                    {l.dias === 0 ? (l.agotadoHasta ? `vuelve el ${fechaCorta(l.agotadoHasta, hoy)}` : 'sin nada de camino') : `el ${fechaCorta(sumarDias(hoy, l.dias), hoy)}`}
                  </p>
                </div>
              </motion.li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/* ---------------- De camino ---------------- */

function DeCamino({ envios, hoy, onAbrir }: { envios: PlanCliente['enCamino']; hoy: string; onAbrir: (remesaId: string) => void }) {
  const lista = [...envios].sort((a, b) => (a.llegadaPrevista ?? '9').localeCompare(b.llegadaPrevista ?? '9'))
  return (
    <div className={cx(TARJETA, 'h-full')}>
      <Cabecera icono={Truck} color={COLOR_ESTADO.azul} titulo="De camino a Amazon" sub={lista.length ? `${lista.length} envío${lista.length === 1 ? '' : 's'} sin terminar de recibir` : undefined} />
      {lista.length === 0 ? (
        <p className="px-5 pb-5 pt-3 text-[13px] text-[var(--ls-t3)]">Nada en tránsito ahora mismo.</p>
      ) : (
        <ul className="space-y-2 px-3 pb-3 pt-3 sm:px-4">
          {lista.slice(0, 6).map((e, i) => {
            const pct = e.unidades > 0 ? Math.min(1, e.recibidas / e.unidades) : 0
            const estado = e.estadoAmazon ? ESTADO_INBOUND_TEXTO[e.estadoAmazon]?.texto ?? e.estadoAmazon : 'Sin estado de Amazon'
            const enTransito = e.fechaEnvio ? diasEntre(e.fechaEnvio.slice(0, 10), hoy) : null
            const llega = e.llegadaPrevista ? diasEntre(hoy, e.llegadaPrevista) : null
            return (
              <motion.li key={e.remesaId} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: 0.1 + i * 0.06 }}>
                <button type="button" onClick={() => onAbrir(e.remesaId)} className="w-full rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-2.5 text-left transition-colors hover:border-[var(--ls-linea2)]">
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="min-w-0 truncate text-[13px] font-medium text-[var(--ls-t1)]">{e.nombre}</span>
                    <span className="shrink-0 text-[11.5px] font-medium" style={{ color: e.dudoso ? COLOR_ESTADO.ambar : COLOR_ESTADO.azul }}>
                      {e.dudoso ? 'Revisar' : estado}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--ls-linea)]">
                    <motion.span
                      className="block h-full rounded-full"
                      style={{ width: `${Math.max(4, pct * 100)}%`, background: COLOR_ESTADO.azul, transformOrigin: 'left' }}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: 1 }}
                      transition={{ duration: 0.7, delay: 0.2 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                  <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-[11.5px] text-[var(--ls-t3)]">
                    <span>
                      {entero(e.recibidas)} de {entero(e.unidades)} recibidas
                      {enTransito != null && enTransito >= 0 && <> · salió hace {enTransito} d</>}
                    </span>
                    <span>{llega == null ? 'Sin fecha de llegada' : llega < 0 ? `Tenía que llegar el ${fechaCorta(e.llegadaPrevista, hoy)}` : llega === 0 ? 'Llega hoy' : `Llega en ${llega} d`}</span>
                  </p>
                </button>
              </motion.li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/* ---------------- Tiempo en almacén ---------------- */

const COLORES_EDAD = ['var(--ls-e-verde)', 'color-mix(in srgb, var(--ls-e-verde) 55%, var(--ls-e-ambar))', 'var(--ls-e-ambar)', 'var(--ls-e-naranja)', 'color-mix(in srgb, var(--ls-e-naranja) 50%, var(--ls-e-rojo))', 'var(--ls-e-rojo)', 'color-mix(in srgb, var(--ls-e-rojo) 70%, black)']

function TiempoEnAlmacen({ inv, cargando, moneda, onVer }: { inv: ReturnType<typeof useInventario>['datos']; cargando: boolean; moneda: string; onVer: () => void }) {
  const edad = inv?.edadAmazon ?? null
  // Con el informe de Amazon, sus 7 tramos; si no, los 5 que se estiman del libro
  const tramos: Array<{ texto: string; unidades: number; coste: number | null }> = edad
    ? edad.tramos.map((t) => ({ texto: t.texto, unidades: t.unidades, coste: t.coste }))
    : inv
      ? TRAMOS_EDAD.map((t) => ({ texto: t.texto, unidades: inv.resumen.porTramo[t.id] ?? 0, coste: null }))
      : []
  const total = Math.max(1, tramos.reduce((s, t) => s + t.unidades, 0))
  const viejas = edad ? edad.masDe180 : inv?.resumen.unidadesAntiguas ?? 0
  const colores = edad ? COLORES_EDAD : [COLORES_EDAD[0], COLORES_EDAD[2], COLORES_EDAD[3], COLORES_EDAD[5], COLORES_EDAD[6]]

  return (
    <div className={cx(TARJETA, 'h-full')}>
      <Cabecera
        icono={CalendarClock}
        color={COLOR_ESTADO.naranja}
        titulo="Tiempo en almacén"
        sub={edad ? `Según Amazon, foto del ${fechaCorta(edad.fecha)}` : 'Estimado con los movimientos del libro de Amazon'}
        accion={<VerMas onClick={onVer}>Stock</VerMas>}
      />
      {cargando && !inv ? (
        <div className="space-y-3 px-5 pb-5 pt-4">
          <Esqueleto className="h-4 w-full" />
          <Esqueleto className="h-16 w-full" />
        </div>
      ) : !inv || tramos.length === 0 ? (
        <p className="px-5 pb-5 pt-3 text-[13px] text-[var(--ls-t3)]">Todavía no se sabe la antigüedad del stock.</p>
      ) : (
        <div className="space-y-4 px-4 pb-4 pt-4 sm:px-5">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
            <div>
              <p className="text-[26px] font-semibold leading-none tabular-nums text-[var(--ls-t1)]">
                {inv.resumen.edadMediaDias != null ? <CifraAnimada valor={inv.resumen.edadMediaDias} formato={(n) => `${entero(n)} d`} /> : '—'}
              </p>
              <p className="mt-1 text-[11.5px] text-[var(--ls-t4)]">edad media del stock</p>
            </div>
            <div>
              <p className="text-[26px] font-semibold leading-none tabular-nums" style={{ color: viejas ? COLOR_ESTADO.naranja : 'var(--ls-t1)' }}>
                <CifraAnimada valor={viejas} />
              </p>
              <p className="mt-1 text-[11.5px] text-[var(--ls-t4)]">unidades con más de {edad ? 180 : 270} días</p>
            </div>
            {edad?.costeMes != null && (
              <div>
                <p className="text-[26px] font-semibold leading-none tabular-nums text-[var(--ls-t1)]">{dinero(edad.costeMes, edad.moneda ?? moneda)}</p>
                <p className="mt-1 text-[11.5px] text-[var(--ls-t4)]">almacenaje el mes que viene{edad.recargoMes > 0 ? ` (${dinero(edad.recargoMes, edad.moneda ?? moneda)} de recargo)` : ''}</p>
              </div>
            )}
          </div>
          <div className="flex h-3.5 w-full gap-[2px] overflow-hidden rounded-full bg-[var(--ls-sup2)]">
            {tramos.map((t, i) =>
              t.unidades > 0 ? (
                <motion.span
                  key={t.texto}
                  title={`${t.texto}: ${entero(t.unidades)} uds.`}
                  className="h-full first:rounded-l-full last:rounded-r-full"
                  style={{ width: `${(t.unidades / total) * 100}%`, background: colores[i] ?? COLORES_EDAD[6], transformOrigin: 'left' }}
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.55, delay: 0.2 + i * 0.07, ease: [0.22, 1, 0.36, 1] }}
                />
              ) : null
            )}
          </div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
            {tramos.map((t, i) => (
              <li key={t.texto} className={cx('flex min-w-0 items-center justify-between gap-2 text-[12px]', !t.unidades && 'opacity-45')}>
                <span className="flex min-w-0 items-center gap-1.5 text-[var(--ls-t2)]">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: colores[i] ?? COLORES_EDAD[6] }} />
                  <span className="truncate">{t.texto}</span>
                </span>
                <span className="tabular-nums text-[var(--ls-t1)]">{Math.round((t.unidades / total) * 100)} %</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/* ---------------- Ventas ---------------- */

function Ventas({ porDia, cargando, onVer }: { porDia: Array<{ fecha: string; vendidas: number }> | null; cargando: boolean; onVer: () => void }) {
  const semanas = useMemo(() => (porDia ? ventasPorSemana(porDia, 12) : []), [porDia])
  const max = Math.max(1, ...semanas.map((s) => s.vendidas))
  const ultima = semanas[semanas.length - 1]?.vendidas ?? 0
  const anterior = semanas[semanas.length - 2]?.vendidas ?? 0
  const cambio = anterior > 0 ? Math.round(((ultima - anterior) / anterior) * 100) : null
  const [sobre, setSobre] = useState<number | null>(null)

  return (
    <div className={cx(TARJETA, 'h-full')}>
      <Cabecera
        icono={BarChart3}
        color={COLOR_ESTADO.verde}
        titulo="Ventas, semana a semana"
        sub={
          semanas.length ? (
            <>
              Esta semana {entero(ultima)} uds.
              {cambio != null && (
                <b style={{ color: cambio >= 0 ? COLOR_ESTADO.verde : COLOR_ESTADO.rojo }}>
                  {' '}
                  {cambio >= 0 ? '▲' : '▼'} {Math.abs(cambio)} %
                </b>
              )}{' '}
              frente a la anterior
            </>
          ) : undefined
        }
        accion={<VerMas onClick={onVer}>Por producto</VerMas>}
      />
      {cargando && !porDia ? (
        <div className="px-5 pb-5 pt-4">
          <Esqueleto className="h-[150px] w-full" />
        </div>
      ) : semanas.length === 0 ? (
        <p className="px-5 pb-5 pt-3 text-[13px] text-[var(--ls-t3)]">Todavía no hay ventas leídas.</p>
      ) : (
        <div className="px-4 pb-4 pt-4 sm:px-5">
          <div className="flex h-[150px] items-end gap-1.5" onMouseLeave={() => setSobre(null)}>
            {semanas.map((s, i) => {
              const ultimaBarra = i === semanas.length - 1
              return (
                <div key={s.desde} className="relative flex h-full min-w-0 flex-1 flex-col justify-end" onMouseEnter={() => setSobre(i)}>
                  {sobre === i && (
                    <span className="absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-md border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-2 py-1 text-[11px] text-[var(--ls-t1)] shadow-lg">
                      {fechaCorta(s.desde)}–{fechaCorta(s.hasta)}: <b>{entero(s.vendidas)}</b>
                    </span>
                  )}
                  <motion.span
                    className="block w-full rounded-t-[5px]"
                    style={{
                      height: `${Math.max(2, (s.vendidas / max) * 100)}%`,
                      background: ultimaBarra ? COLOR_ESTADO.verde : sobre === i ? mezcla(COLOR_ESTADO.verde, 75) : mezcla(COLOR_ESTADO.verde, 38),
                      transformOrigin: 'bottom',
                    }}
                    initial={{ scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={{ duration: 0.5, delay: 0.15 + i * 0.04, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
              )
            })}
          </div>
          <div className="mt-1.5 flex justify-between text-[10.5px] text-[var(--ls-t4)]">
            <span>{fechaCorta(semanas[0].desde)}</span>
            <span>esta semana</span>
          </div>
        </div>
      )}
    </div>
  )
}

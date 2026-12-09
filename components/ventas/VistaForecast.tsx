'use client'

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Bar, Cell, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AlertTriangle, CalendarDays, Coins, Flag, Megaphone, Package, Pencil, RefreshCw, Sun, Target, Wand2 } from 'lucide-react'
import { Boton, PanelLateral, Segmentado } from '@/components/ui-ls'
import type { CuentaDelPanel } from '@/lib/ventas/panel-servidor'
import type { DatosForecast } from '@/lib/ventas/forecast-servidor'
import { diaDeSemana, diasDe, inicioDeMes, planDelMes, sugerirObjetivo, sumarMeses, type EstadoPlan, type MesFc, type Objetivo, type PlanDelMes } from '@/lib/ventas/forecast'
import { cifraEje, entero, euros, factorDelPanel, pct, ROJO, VERDE } from './piezas'
import { rutaVentas } from './api'

/**
 * VENTAS · LA PESTAÑA «FORECAST» DEL SELLERBOARD (9 dic 2026). Cómo cierra el mes (pronóstico con su horquilla), el objetivo del mes y si se va bien,
 * lo que hay que hacer HOY y cada día que queda para llegar, el mes día a día contra el objetivo, y los objetivos de cada mes del año con lo hecho.
 * Los cálculos (puros) en lib/ventas/forecast.ts; los datos, ya sumados por día y por mes, de /api/ventas?que=forecast (lib/ventas/forecast-servidor.ts).
 */

type Cifra = 'ventas' | 'neto' | 'unidades'
const NARANJA = '#FF8A3D'
const AMBAR = 'var(--ls-e-ambar)'
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const nombreMes = (mes: string, conAnio = false) => mayus(new Date(`${mes}T00:00:00Z`).toLocaleDateString('es-ES', { month: 'long', year: conAnio ? 'numeric' : undefined, timeZone: 'UTC' }))
const fmt = (c: Cifra, v: number | null | undefined) => (v == null ? '—' : c === 'unidades' ? entero(v) : euros(v))
const signo = (v: number) => (v >= 0 ? '+' : '−')
const pctCorto = (v: number) => `${signo(v)}${Math.round(Math.abs(v) * 100)} %`
const variacion = (a: number, b: number | null | undefined) => (b == null || !(Math.abs(b) > 0) ? null : a / b - 1)

const ESTADO: Record<EstadoPlan, { texto: string; color: string }> = {
  cumplido: { texto: 'Objetivo cumplido', color: VERDE },
  bien: { texto: 'Vas bien', color: VERDE },
  justo: { texto: 'Vas justo', color: AMBAR },
  mal: { texto: 'Vas por detrás', color: ROJO },
}

/** Lo que se escribe en un campo («10.000», «10.000,50», «10000.5», «12 %») a número; vacío = null */
export function leerNumero(texto: string): number | null {
  let t = texto.replace(/[\s€$£%]/g, '').replace(/[^\d.,-]/g, '')
  if (!t) return null
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const v = Number(t)
  return Number.isFinite(v) ? v : null
}

async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { cache: 'no-store', ...init })
  const j = (await r.json().catch(() => null)) as (T & { error?: string }) | null
  if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`)
  return j as T
}

export function VistaForecast({ cuenta, hoy }: { cuenta: CuentaDelPanel; hoy: string }) {
  const [datos, setDatos] = useState<{ de: string; d: DatosForecast } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [vuelta, setVuelta] = useState(0)
  const [cifra, setCifra] = useState<Cifra>('ventas')
  const [grafica, setGrafica] = useState<'dia' | 'acumulado'>('dia')
  const [anio, setAnio] = useState(Number(hoy.slice(0, 4)))
  const [editar, setEditar] = useState<string | null>(null)
  const [rellenando, setRellenando] = useState(false)

  useEffect(() => {
    let vivo = true
    setCargando(true)
    setError(null)
    pedir<DatosForecast>(rutaVentas(`?que=forecast&cuenta=${cuenta.id}`))
      .then((d) => vivo && setDatos({ de: cuenta.id, d }))
      .catch((e) => vivo && setError(e instanceof Error ? e.message : 'No se ha podido leer el forecast'))
      .finally(() => vivo && setCargando(false))
    return () => {
      vivo = false
    }
  }, [cuenta.id, vuelta])
  // Se relee solo cada 5 minutos con la pestaña a la vista (el servidor lo guarda 2 minutos)
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === 'visible' && setVuelta((v) => v + 1), 5 * 60_000)
    return () => clearInterval(t)
  }, [])

  const d = datos && datos.de === cuenta.id ? datos.d : null
  const mesActual = inicioDeMes(d?.hoy ?? hoy)
  const objDe = useCallback((mes: string): Objetivo | null => d?.objetivos.find((o) => o.mes === mes) ?? null, [d])
  const obj = objDe(mesActual)
  const planes = useMemo(() => {
    const plan = (c: Cifra): PlanDelMes | null => {
      const v = obj?.[c]
      return d && v != null && v > 0 ? planDelMes(d.dias, d.hoy, d.fraccion, d.factores.ventas, c, v, d.pronostico[c]) : null
    }
    return { ventas: plan('ventas'), neto: plan('neto'), unidades: plan('unidades') }
  }, [d, obj])
  const mesDe = useMemo(() => new Map((d?.meses ?? []).map((m) => [m.mes, m])), [d])
  const sugerido = useCallback(
    (mes: string, c: Cifra) => (d ? sugerirObjetivo(d.meses, mes, d.hoy, c, d.crecimiento[c], d.pronostico[c].pronostico) : null),
    [d],
  )

  const guardar = useCallback(
    async (objetivos: Objetivo[]): Promise<boolean> => {
      try {
        const j = await pedir<{ objetivos: Objetivo[] }>(rutaVentas(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'objetivos', cuenta: cuenta.id, objetivos }) })
        setDatos((x) => (x && x.de === cuenta.id ? { ...x, d: { ...x.d, objetivos: j.objetivos, sinTabla: false } } : x))
        return true
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'No se ha podido guardar el objetivo')
        return false
      }
    },
    [cuenta.id],
  )

  // Los meses del año elegido que aún no han pasado y no tienen objetivo de ventas: «Rellenar con lo sugerido»
  const vacios = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => `${anio}-${String(i + 1).padStart(2, '0')}-01`).filter((m) => m >= mesActual && objDe(m)?.ventas == null && sugerido(m, 'ventas') != null),
    [anio, mesActual, objDe, sugerido],
  )
  const rellenar = async () => {
    setRellenando(true)
    const lista: Objetivo[] = vacios.map((m) => {
      const o = objDe(m)
      return { mes: m, ventas: sugerido(m, 'ventas')?.valor ?? null, neto: o?.neto ?? sugerido(m, 'neto')?.valor ?? null, unidades: o?.unidades ?? sugerido(m, 'unidades')?.valor ?? null, tacosMax: o?.tacosMax ?? null, nota: o?.nota ?? null }
    })
    if (await guardar(lista)) toast.success(`Objetivo sugerido puesto en ${lista.length === 1 ? '1 mes' : `${lista.length} meses`}`)
    setRellenando(false)
  }

  if (error && !d)
    return (
      <div className="rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-5 text-[13px]" style={{ color: ROJO }}>
        {error}{' '}
        <button type="button" className="ml-2 underline" onClick={() => setVuelta((v) => v + 1)}>
          Reintentar
        </button>
      </div>
    )
  if (!d) return <Esqueleto />

  const p = d.pronostico
  const plan = planes.ventas
  const mesAp = mesDe.get(sumarMeses(mesActual, -12))
  const mesPasado = mesDe.get(sumarMeses(mesActual, -1))
  const diaHoy = Number(d.hoy.slice(8, 10))
  const diasMes = p.ventas.diasMes
  const quedan = diasMes - diaHoy
  const sugVentas = sugerido(mesActual, 'ventas')
  const tacosAhora = p.ventas.llevas > 0 ? p.publicidad.llevas / p.ventas.llevas : null
  const pubMax = obj?.tacosMax != null ? obj.tacosMax * (obj.ventas ?? p.ventas.pronostico) : null
  const pubPorDia = pubMax != null && p.publicidad.restantes > 0 ? Math.max(0, pubMax - p.publicidad.llevas) / p.publicidad.restantes : null

  return (
    <div className="space-y-4 sm:space-y-5">
      {d.sinTabla && (
        <div className="flex items-start gap-2 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 py-2 text-[12px] text-[var(--ls-t3)]">
          <AlertTriangle className="mt-[1px] h-[14px] w-[14px] shrink-0" style={{ color: AMBAR }} /> El pronóstico funciona ya; para guardar objetivos falta lanzar la migración 383 (ventas_objetivos) en Supabase.
        </div>
      )}

      {/* EL MES: cómo cierra y si se va bien */}
      <section
        className="relative overflow-hidden rounded-[22px] border p-4 sm:p-6"
        style={{
          borderColor: 'color-mix(in srgb, var(--ls-t1) 7%, var(--ls-linea))',
          background: `radial-gradient(120% 90% at 100% 0%, color-mix(in srgb, ${plan ? ESTADO[plan.estado].color : NARANJA} 13%, transparent) 0%, transparent 60%), linear-gradient(180deg, rgba(255,255,255,0.045), rgba(255,255,255,0) 42%), var(--ls-sup)`,
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.05), 0 10px 30px -18px rgba(0,0,0,0.6)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.08em] text-[var(--ls-t3)]">
              <CalendarDays className="h-[14px] w-[14px]" /> {nombreMes(mesActual, true)} · día {diaHoy} de {diasMes}
              {cargando && <RefreshCw className="h-[12px] w-[12px] animate-spin opacity-60" />}
            </p>
            <p className="mt-2 text-[13px] text-[var(--ls-t2)]">Cierras el mes en</p>
            <p className="text-[34px] font-semibold leading-tight tabular-nums text-[var(--ls-t1)] sm:text-[42px]">{euros(p.ventas.pronostico)}</p>
            <p className="mt-1 text-[12.5px] text-[var(--ls-t3)]" title="La horquilla: el pronóstico, el ritmo lineal del mes y la estacionalidad del año pasado">
              Entre {euros(p.ventas.bajo)} y {euros(p.ventas.alto)} · ganancia neta ~{euros(p.neto.pronostico)}
            </p>
          </div>
          <div className="flex flex-col items-start gap-2 sm:items-end">
            {plan ? (
              <>
                <span className="inline-flex items-center gap-2 rounded-full px-3 py-[5px] text-[13px] font-semibold" style={{ background: `color-mix(in srgb, ${ESTADO[plan.estado].color} 16%, transparent)`, color: ESTADO[plan.estado].color }}>
                  <span className="h-[7px] w-[7px] rounded-full" style={{ background: ESTADO[plan.estado].color, boxShadow: `0 0 10px ${ESTADO[plan.estado].color}` }} />
                  {ESTADO[plan.estado].texto}
                </span>
                <span className="text-[12.5px] text-[var(--ls-t2)]">
                  {plan.estado === 'cumplido' ? `Llevas el ${Math.round((p.ventas.llevas / plan.objetivo) * 100)} % del objetivo` : `Al ritmo de ahora llegas al ${Math.round(plan.cumplimiento * 100)} % del objetivo`}
                </span>
                <button type="button" onClick={() => setEditar(mesActual)} className="inline-flex items-center gap-1 text-[12px] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]">
                  <Target className="h-[13px] w-[13px]" /> Objetivo: {euros(plan.objetivo)} <Pencil className="h-[11px] w-[11px]" />
                </button>
              </>
            ) : (
              <>
                <span className="rounded-full bg-[var(--ls-sup2)] px-3 py-[5px] text-[13px] font-medium text-[var(--ls-t2)]">Sin objetivo este mes</span>
                <Boton variante="primario" tamano="sm" icono={Flag} onClick={() => setEditar(mesActual)}>
                  Poner objetivo
                </Boton>
                {sugVentas && <span className="max-w-[300px] text-right text-[11.5px] text-[var(--ls-t3)]">Sugerido: {euros(sugVentas.valor)} ({sugVentas.como})</span>}
              </>
            )}
          </div>
        </div>

        <BarraDelMes llevas={p.ventas.llevas} pronostico={p.ventas.pronostico} bajo={p.ventas.bajo} alto={p.ventas.alto} objetivo={plan?.objetivo ?? null} tocaba={plan?.tocaba ?? null} />

        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-[var(--ls-t3)]">
          <span>
            Llevas <b className="font-semibold text-[var(--ls-t1)]">{euros(p.ventas.llevas)}</b>
            {plan && plan.estado !== 'cumplido' && (
              <span style={{ color: plan.diferencia >= 0 ? VERDE : ROJO }}> · {euros(Math.abs(plan.diferencia))} {plan.diferencia >= 0 ? 'por delante' : 'por detrás'} de lo que tocaba hoy</span>
            )}
          </span>
          <span title="Un día «medio»: las 2 últimas semanas y lo que va de mes, sin picos y sin el efecto del día de la semana">Ritmo: {euros(p.ventas.ritmo)}/día</span>
          {mesPasado && (
            <span>
              {nombreMes(mesPasado.mes)}: {euros(mesPasado.ventas)} <Var v={variacion(p.ventas.pronostico, mesPasado.ventas)} />
            </span>
          )}
          {mesAp && !mesAp.parcial && (
            <span>
              {nombreMes(mesAp.mes, true)}: {euros(mesAp.ventas)} <Var v={variacion(p.ventas.pronostico, mesAp.ventas)} />
            </span>
          )}
        </div>
      </section>

      {/* QUÉ HAY QUE HACER */}
      <section>
        <h3 className="mb-2 px-1 text-[13px] font-semibold text-[var(--ls-t2)]">{plan || planes.neto || planes.unidades ? 'Qué hay que hacer para llegar' : 'Cómo va el mes'}</h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Ficha
            icono={Sun}
            titulo={`Hoy, ${DIAS[diaDeSemana(d.hoy)]}`}
            cifra={plan?.metaHoy != null ? euros(plan.metaHoy) : euros(p.ventas.hoy + p.ventas.ritmo * d.factores.ventas[diaDeSemana(d.hoy)] * (1 - d.fraccion))}
            nota={plan?.metaHoy != null ? `Llevas ${euros(p.ventas.hoy)} hoy · ${plan.metaHoy > p.ventas.hoy ? `faltan ${euros(plan.metaHoy - p.ventas.hoy)}` : 'hoy ya está'}` : `Lo previsto para hoy. Llevas ${euros(p.ventas.hoy)}`}
            color={plan?.metaHoy != null ? (p.ventas.hoy >= plan.metaHoy ? VERDE : NARANJA) : NARANJA}
          />
          <Ficha
            icono={Target}
            titulo={quedan > 0 ? `Cada día que queda (${quedan})` : 'Último día del mes'}
            cifra={plan?.necesarioPorDia != null ? `${euros(plan.necesarioPorDia)}/día` : `${euros(p.ventas.ritmo)}/día`}
            nota={
              plan
                ? plan.falta <= 0
                  ? 'Objetivo hecho: todo lo que entre es de más'
                  : plan.sobreRitmo != null
                    ? plan.sobreRitmo > 0.005
                      ? `Un ${Math.round(plan.sobreRitmo * 100)} % más que tu ritmo de ahora (${euros(p.ventas.ritmo)}/día)`
                      : `Tu ritmo de ahora (${euros(p.ventas.ritmo)}/día) ya llega`
                    : `Faltan ${euros(plan.falta)}`
                : 'Tu ritmo de un día medio. Pon un objetivo y verás lo que hace falta'
            }
            color={plan?.sobreRitmo != null ? (plan.sobreRitmo > 0.15 ? ROJO : plan.sobreRitmo > 0 ? AMBAR : VERDE) : NARANJA}
            detalle={plan?.necesarioPorDia != null && plan.falta > 0 ? `${DIAS.map((n, i) => `${n.slice(0, 3)} ${euros((plan.necesarioPorDia ?? 0) * d.factores.ventas[i])}`).join(' · ')}` : undefined}
          />
          <Ficha
            icono={Coins}
            titulo="Ganancia neta"
            cifra={planes.neto?.necesarioPorDia != null ? `${euros(planes.neto.necesarioPorDia)}/día` : euros(p.neto.pronostico)}
            nota={
              planes.neto
                ? planes.neto.falta <= 0
                  ? `Objetivo de ${euros(planes.neto.objetivo)} hecho`
                  : `Para llegar a ${euros(planes.neto.objetivo)} (al ritmo: ${euros(p.neto.pronostico)}, ${Math.round(planes.neto.cumplimiento * 100)} %)`
                : `Al cierre, con un margen del ${p.ventas.pronostico > 0 ? Math.round((p.neto.pronostico / p.ventas.pronostico) * 100) : 0} %. Llevas ${euros(p.neto.llevas)}`
            }
            color={planes.neto ? ESTADO[planes.neto.estado].color : VERDE}
          />
          {obj?.tacosMax != null ? (
            <Ficha
              icono={Megaphone}
              titulo={`Publicidad (TACOS máx. ${pct(obj.tacosMax, Number.isInteger(Math.round(obj.tacosMax * 1000) / 10) ? 0 : 1)})`}
              cifra={pubPorDia != null ? `${euros(pubPorDia)}/día` : '—'}
              nota={`Como mucho, para no pasar de ${euros(pubMax ?? 0)} en el mes. Llevas ${euros(p.publicidad.llevas)}${tacosAhora != null ? ` (TACOS ${pct(tacosAhora, 1)})` : ''}`}
              color={tacosAhora != null && tacosAhora > obj.tacosMax ? ROJO : VERDE}
            />
          ) : (
            <Ficha
              icono={Package}
              titulo="Unidades"
              cifra={planes.unidades?.necesarioPorDia != null ? `${entero(planes.unidades.necesarioPorDia)}/día` : entero(p.unidades.pronostico)}
              nota={
                planes.unidades
                  ? `Para llegar a ${entero(planes.unidades.objetivo)} uds (al ritmo: ${entero(p.unidades.pronostico)})`
                  : `Al cierre. Llevas ${entero(p.unidades.llevas)} · publicidad ${euros(p.publicidad.llevas)}${tacosAhora != null && p.publicidad.llevas > 0 ? ` (TACOS ${pct(tacosAhora, 1)})` : ''}`
              }
              color={planes.unidades ? ESTADO[planes.unidades.estado].color : '#60A5FA'}
            />
          )}
        </div>
      </section>

      {/* EL MES DÍA A DÍA */}
      <section className="rounded-[18px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-3 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[13px] font-semibold text-[var(--ls-t2)]">{nombreMes(mesActual)} día a día</h3>
          <div className="flex flex-wrap items-center gap-2">
            <Segmentado
              etiqueta="Cifra"
              tamano="sm"
              valor={cifra}
              onCambio={setCifra}
              opciones={[
                { id: 'ventas', texto: 'Ventas' },
                { id: 'neto', texto: 'Ganancia' },
                { id: 'unidades', texto: 'Unidades' },
              ]}
            />
            <Segmentado
              etiqueta="Gráfica"
              tamano="sm"
              valor={grafica}
              onCambio={setGrafica}
              opciones={[
                { id: 'dia', texto: 'Cada día' },
                { id: 'acumulado', texto: 'Acumulado' },
              ]}
            />
          </div>
        </div>
        <GraficaDelMes d={d} cifra={cifra} plan={planes[cifra]} modo={grafica} />
      </section>

      {/* LOS OBJETIVOS DE CADA MES */}
      <section className="rounded-[18px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-3 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[13px] font-semibold text-[var(--ls-t2)]">Objetivos de cada mes</h3>
            <p className="text-[11.5px] text-[var(--ls-t3)]">
              Pulsa un mes para ponerle o cambiarle el objetivo.
              {d.crecimiento.ventas != null && ` En los 3 últimos meses vendes un ${pctCorto(d.crecimiento.ventas)} que hace un año.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {vacios.length > 0 && !d.sinTabla && (
              <Boton variante="secundario" tamano="sm" icono={Wand2} cargando={rellenando} onClick={rellenar} title="Pone el objetivo sugerido (ventas, ganancia y unidades) en los meses que aún no han pasado y no tienen objetivo">
                Rellenar {vacios.length === 1 ? '1 mes' : `${vacios.length} meses`} con lo sugerido
              </Boton>
            )}
            <Segmentado
              etiqueta="Año"
              tamano="sm"
              valor={anio}
              onCambio={setAnio}
              opciones={[Number(mesActual.slice(0, 4)) - 1, Number(mesActual.slice(0, 4)), Number(mesActual.slice(0, 4)) + 1].map((a) => ({ id: a, texto: String(a) }))}
            />
          </div>
        </div>
        <TablaDeMeses anio={anio} mesActual={mesActual} d={d} objDe={objDe} mesDe={mesDe} sugerido={sugerido} onEditar={setEditar} />
      </section>

      <EditorDeObjetivo
        mes={editar}
        onCerrar={() => setEditar(null)}
        objetivo={editar ? objDe(editar) : null}
        sugerido={sugerido}
        actual={editar === mesActual ? d : null}
        sinTabla={d.sinTabla}
        guardar={guardar}
      />
    </div>
  )
}

function Var({ v }: { v: number | null }) {
  if (v == null) return null
  return <span style={{ color: v >= 0 ? VERDE : ROJO }}>({pctCorto(v)})</span>
}

function Ficha({ icono: Icono, titulo, cifra, nota, color, detalle }: { icono: typeof Sun; titulo: string; cifra: string; nota: string; color: string; detalle?: string }) {
  return (
    <div className="relative overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-4" title={detalle}>
      <div className="absolute inset-x-4 top-0 h-[2px] rounded-full" style={{ background: `linear-gradient(90deg, transparent, ${color}, transparent)`, opacity: 0.7 }} />
      <p className="flex items-center gap-2 text-[12px] font-medium text-[var(--ls-t3)]">
        <Icono className="h-[14px] w-[14px]" style={{ color }} /> {titulo}
      </p>
      <p className="mt-1 text-[22px] font-semibold tabular-nums text-[var(--ls-t1)]">{cifra}</p>
      <p className="mt-1 text-[12px] leading-snug text-[var(--ls-t3)]">{nota}</p>
    </div>
  )
}

/** La barra del mes: lo que se lleva (lleno), hasta el pronóstico (rayado), la horquilla, lo que tocaba hoy y el objetivo */
function BarraDelMes({ llevas, pronostico, bajo, alto, objetivo, tocaba }: { llevas: number; pronostico: number; bajo: number; alto: number; objetivo: number | null; tocaba: number | null }) {
  const max = Math.max(alto, objetivo ?? 0, pronostico, 1) * 1.06
  const x = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`
  return (
    <div className="relative mt-5 mb-7 h-[14px] rounded-full bg-[var(--ls-sup2)]">
      <div className="absolute inset-y-0 rounded-full opacity-25" style={{ left: x(bajo), width: `calc(${x(alto)} - ${x(bajo)})`, background: NARANJA }} title={`Horquilla: ${euros(bajo)} – ${euros(alto)}`} />
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: x(pronostico), background: `repeating-linear-gradient(135deg, color-mix(in srgb, ${NARANJA} 55%, transparent) 0 6px, color-mix(in srgb, ${NARANJA} 25%, transparent) 6px 12px)` }} title={`Pronóstico: ${euros(pronostico)}`} />
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: x(llevas), background: `linear-gradient(90deg, ${NARANJA}, #FFB36B)`, boxShadow: `0 0 14px -2px ${NARANJA}` }} title={`Llevas: ${euros(llevas)}`} />
      {tocaba != null && (
        <div className="absolute -top-[5px] h-[24px] w-[2px] rounded-full bg-[var(--ls-t2)]" style={{ left: x(tocaba) }} title={`Lo que tocaba llevar hoy: ${euros(tocaba)}`}>
          <span className="absolute left-1/2 top-[25px] -translate-x-1/2 whitespace-nowrap text-[10.5px] text-[var(--ls-t3)]">hoy tocaba</span>
        </div>
      )}
      {objetivo != null && (
        <div className="absolute -top-[7px] h-[28px] w-[3px] rounded-full" style={{ left: x(objetivo), background: 'var(--ls-t1)' }} title={`Objetivo: ${euros(objetivo)}`}>
          <span className={`absolute bottom-[29px] flex items-center gap-1 whitespace-nowrap text-[10.5px] font-medium text-[var(--ls-t2)] ${objetivo / max > 0.8 ? 'right-0' : objetivo / max < 0.2 ? 'left-0' : 'left-1/2 -translate-x-1/2'}`}>
            <Flag className="h-[10px] w-[10px]" /> {euros(objetivo)}
          </span>
        </div>
      )}
    </div>
  )
}

function GraficaDelMes({ d, cifra, plan, modo }: { d: DatosForecast; cifra: Cifra; plan: PlanDelMes | null; modo: 'dia' | 'acumulado' }) {
  const p = d.pronostico[cifra]
  const datos = useMemo(() => {
    const real = new Map(d.dias.map((x) => [x.dia, x[cifra]]))
    const f = d.factores.ventas
    const fr = Math.min(Math.max(d.fraccion, 0.05), 1)
    // Lo previsto de cada día que queda, escalado para que el mes acabe en el pronóstico (la ganancia se pronostica con las ventas, no con su ritmo)
    const k = p.ritmo > 0 && p.restantes > 0 ? (p.pronostico - p.llevas) / (p.ritmo * p.restantes) : 1
    let acReal = 0
    let acObj = 0
    let acAp = 0
    let acPrev = 0
    return diasDe(d.hoy).map((dia, i) => {
      const w = diaDeSemana(dia)
      const r = dia <= d.hoy ? (real.get(dia) ?? 0) : null
      const previsto = dia < d.hoy ? null : dia === d.hoy ? k * p.ritmo * f[w] * (1 - fr) : k * p.ritmo * f[w]
      const objetivo = plan ? plan.porDia[i].objetivo : null
      const ahora = plan && dia >= d.hoy ? plan.porDia[i].ahora : null
      const ap = cifra === 'ventas' && d.anioPasado ? (d.anioPasado[i] ?? null) : null
      if (r != null) acReal += r
      if (objetivo != null) acObj += objetivo
      if (ap != null) acAp += ap
      acPrev = dia < d.hoy ? acReal : (dia === d.hoy ? acReal : acPrev) + (previsto ?? 0)
      return {
        dia,
        etiqueta: String(i + 1),
        semana: DIAS[w],
        real: r,
        previsto,
        objetivo,
        ahora,
        ap,
        color: r == null ? NARANJA : objetivo == null ? NARANJA : r >= objetivo ? VERDE : dia === d.hoy ? NARANJA : r >= objetivo * 0.8 ? AMBAR : ROJO,
        acReal: r != null ? acReal : null,
        acObj: objetivo != null ? acObj : null,
        acPrev: dia >= d.hoy ? acPrev : null,
        acAp: ap != null ? acAp : null,
      }
    })
  }, [d, cifra, plan, p])
  const f = (v: number) => (cifra === 'unidades' ? entero(v) : euros(v))
  return (
    <div className="h-[260px] w-full sm:h-[300px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={datos} margin={{ top: 8, right: 6, left: 0, bottom: 0 }} barCategoryGap="18%">
          <XAxis dataKey="etiqueta" tick={{ fontSize: 10.5, fill: 'var(--ls-t3)' }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={6} />
          <YAxis tick={{ fontSize: 10.5, fill: 'var(--ls-t3)' }} tickLine={false} axisLine={false} width={44} tickFormatter={(v: number) => (cifra === 'unidades' ? String(Math.round(v)) : cifraEje(v))} />
          <Tooltip
            cursor={{ fill: 'color-mix(in srgb, var(--ls-t1) 5%, transparent)' }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const x = payload[0].payload as (typeof datos)[number]
              const linea = (t: string, v: number | null, c?: string) => (v == null ? null : <p key={t} className="flex justify-between gap-4"><span style={{ color: c ?? 'var(--ls-t3)' }}>{t}</span><b className="tabular-nums">{f(v)}</b></p>)
              return (
                <div className="min-w-[190px] rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-3 py-2 text-[12px] shadow-[var(--ls-sombra-2)]">
                  <p className="mb-1 font-semibold text-[var(--ls-t1)]">{mayus(x.semana)} {x.etiqueta}</p>
                  {modo === 'dia' ? (
                    <>
                      {linea(x.dia === d.hoy ? 'Hoy hasta ahora' : 'Hecho', x.real, x.color)}
                      {linea(x.dia === d.hoy ? 'Previsto lo que queda de hoy' : 'Previsto', x.previsto, NARANJA)}
                      {linea('Objetivo del día', x.objetivo)}
                      {x.ahora != null && linea('Hace falta (recalculado)', x.ahora, '#60A5FA')}
                      {linea('El año pasado', x.ap)}
                    </>
                  ) : (
                    <>
                      {linea('Llevas', x.acReal, NARANJA)}
                      {linea('Previsto', x.acPrev, NARANJA)}
                      {linea('Objetivo', x.acObj)}
                      {linea('El año pasado', x.acAp)}
                    </>
                  )}
                </div>
              )
            }}
          />
          {modo === 'dia' ? (
            <>
              <Bar dataKey="real" stackId="d" radius={[0, 0, 0, 0]} isAnimationActive={false}>
                {datos.map((x) => (
                  <Cell key={x.dia} fill={x.color} fillOpacity={x.dia === d.hoy ? 0.95 : 0.85} />
                ))}
              </Bar>
              <Bar dataKey="previsto" stackId="d" radius={[4, 4, 0, 0]} fill={NARANJA} fillOpacity={0.22} isAnimationActive={false} />
              {plan && <Line type="stepAfter" dataKey="objetivo" stroke="var(--ls-t2)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />}
              {plan && <Line type="stepAfter" dataKey="ahora" stroke="#60A5FA" strokeWidth={1.8} dot={false} isAnimationActive={false} connectNulls={false} />}
              {cifra === 'ventas' && d.anioPasado && <Line type="monotone" dataKey="ap" stroke="var(--ls-t3)" strokeOpacity={0.55} strokeWidth={1} dot={false} isAnimationActive={false} />}
            </>
          ) : (
            <>
              <Line type="monotone" dataKey="acReal" stroke={NARANJA} strokeWidth={2.6} dot={false} isAnimationActive={false} />
              <Line type="monotone" dataKey="acPrev" stroke={NARANJA} strokeDasharray="5 5" strokeWidth={2} dot={false} isAnimationActive={false} />
              {plan && <Line type="monotone" dataKey="acObj" stroke="var(--ls-t2)" strokeDasharray="4 4" strokeWidth={1.5} dot={false} isAnimationActive={false} />}
              {cifra === 'ventas' && d.anioPasado && <Line type="monotone" dataKey="acAp" stroke="var(--ls-t3)" strokeOpacity={0.6} strokeWidth={1} dot={false} isAnimationActive={false} />}
            </>
          )}
        </ComposedChart>
      </ResponsiveContainer>
      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 px-1 text-[11px] text-[var(--ls-t3)]">
        <Leyenda color={NARANJA}>{modo === 'dia' ? 'Hecho' : 'Llevas'}</Leyenda>
        <Leyenda color={NARANJA} tenue>{modo === 'dia' ? 'Previsto' : 'Previsto hasta fin de mes'}</Leyenda>
        {plan && <Leyenda color="var(--ls-t2)" rayas>Objetivo</Leyenda>}
        {plan && modo === 'dia' && <Leyenda color="#60A5FA">Lo que hace falta ahora</Leyenda>}
        {plan && modo === 'dia' && (
          <span>
            <span style={{ color: VERDE }}>■</span> llegó al objetivo del día · <span style={{ color: AMBAR }}>■</span> cerca · <span style={{ color: ROJO }}>■</span> lejos
          </span>
        )}
        {cifra === 'ventas' && d.anioPasado && <Leyenda color="var(--ls-t3)">El año pasado</Leyenda>}
      </div>
    </div>
  )
}

function Leyenda({ color, tenue, rayas, children }: { color: string; tenue?: boolean; rayas?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-[6px]">
      <span className="inline-block h-[3px] w-[14px] rounded-full" style={{ background: rayas ? `repeating-linear-gradient(90deg, ${color} 0 4px, transparent 4px 7px)` : color, opacity: tenue ? 0.35 : 1 }} />
      {children}
    </span>
  )
}

function TablaDeMeses({
  anio,
  mesActual,
  d,
  objDe,
  mesDe,
  sugerido,
  onEditar,
}: {
  anio: number
  mesActual: string
  d: DatosForecast
  objDe: (mes: string) => Objetivo | null
  mesDe: Map<string, MesFc>
  sugerido: (mes: string, c: Cifra) => { valor: number; como: string } | null
  onEditar: (mes: string) => void
}) {
  const meses = Array.from({ length: 12 }, (_, i) => `${anio}-${String(i + 1).padStart(2, '0')}-01`)
  const filas = meses.map((mes) => {
    const o = objDe(mes)
    const m = mesDe.get(mes)
    const actual = mes === mesActual
    const futuro = mes > mesActual
    const real = (c: Cifra) => (futuro ? null : actual ? d.pronostico[c].pronostico : (m?.[c] ?? null))
    return { mes, o, m, actual, futuro, real, ap: mesDe.get(sumarMeses(mes, -12)) ?? null, apEsActual: sumarMeses(mes, -12) === mesActual, sug: futuro || actual ? sugerido(mes, 'ventas') : null }
  })
  const suma = (xs: Array<number | null | undefined>) => (xs.some((x) => x != null) ? xs.reduce<number>((a, x) => a + (x ?? 0), 0) : null)
  const totObj = suma(filas.map((f) => f.o?.ventas))
  const totReal = suma(filas.map((f) => f.real('ventas')))
  // El cumplido del año, solo con los meses que tienen objetivo y ya han empezado (comparar el objetivo de 2 meses con las ventas de 12 no dice nada)
  const conObj = filas.filter((f) => f.o?.ventas != null && !f.futuro)
  const cumplidoAnio = conObj.length ? (suma(conObj.map((f) => f.real('ventas'))) ?? 0) / (suma(conObj.map((f) => f.o?.ventas)) || 1) : null
  const totObjNeto = suma(filas.map((f) => f.o?.neto))
  const totNeto = suma(filas.map((f) => f.real('neto')))
  const celda = 'px-3 py-[9px] text-right tabular-nums'
  const cumplido = (real: number | null, objetivo: number | null | undefined) => (real == null || objetivo == null || !(objetivo > 0) ? null : real / objetivo)
  return (
    <div className="-mx-3 overflow-x-auto sm:mx-0">
      <table className="w-full min-w-[860px] border-collapse text-[12.5px]">
        <thead>
          <tr className="border-b border-[var(--ls-linea)] text-[11px] uppercase tracking-[0.06em] text-[var(--ls-t3)]">
            <th className="px-3 py-2 text-left font-medium">Mes</th>
            <th className="px-3 py-2 text-right font-medium">Objetivo ventas</th>
            <th className="px-3 py-2 text-right font-medium">Ventas</th>
            <th className="px-3 py-2 text-left font-medium">Cumplido</th>
            <th className="px-3 py-2 text-right font-medium">Objetivo ganancia</th>
            <th className="px-3 py-2 text-right font-medium">Ganancia neta</th>
            <th className="px-3 py-2 text-right font-medium">Objetivo uds</th>
            <th className="px-3 py-2 text-right font-medium">Unidades</th>
            <th className="px-3 py-2 text-right font-medium">Año anterior</th>
            <th className="px-3 py-2 text-right font-medium">Sugerido</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const c = cumplido(f.real('ventas'), f.o?.ventas)
            const color = c == null ? 'var(--ls-t3)' : c >= 1 ? VERDE : c >= 0.95 ? AMBAR : ROJO
            return (
              <tr
                key={f.mes}
                onClick={() => onEditar(f.mes)}
                className={`cursor-pointer border-b border-[var(--ls-linea)] transition-colors hover:bg-[color-mix(in_srgb,var(--ls-t1)_4%,transparent)] ${f.actual ? 'bg-[color-mix(in_srgb,#FF8A3D_7%,transparent)]' : ''} ${f.futuro ? 'text-[var(--ls-t2)]' : ''}`}
              >
                <td className="px-3 py-[9px] font-medium text-[var(--ls-t1)]">
                  <span className="inline-flex items-center gap-2">
                    {nombreMes(f.mes)}
                    {f.actual && <span className="rounded-full px-[6px] py-[1px] text-[10px] font-semibold" style={{ background: 'color-mix(in srgb, #FF8A3D 18%, transparent)', color: NARANJA }}>en curso</span>}
                    {f.o?.nota && <span className="max-w-[160px] truncate text-[11px] font-normal text-[var(--ls-t3)]" title={f.o.nota}>· {f.o.nota}</span>}
                  </span>
                </td>
                <td className={celda}>{f.o?.ventas != null ? euros(f.o.ventas) : <span className="text-[var(--ls-t3)]">—</span>}</td>
                <td className={celda} title={f.actual ? `Pronóstico. Llevas ${euros(d.pronostico.ventas.llevas)}` : undefined}>
                  {f.real('ventas') == null ? <span className="text-[var(--ls-t3)]">—</span> : <>{f.actual && '≈ '}{euros(f.real('ventas'))}</>}
                </td>
                <td className="px-3 py-[9px]">
                  {c != null && (
                    <span className="flex items-center gap-2">
                      <span className="h-[6px] w-[64px] overflow-hidden rounded-full bg-[var(--ls-sup2)]">
                        <span className="block h-full rounded-full" style={{ width: `${Math.min(100, c * 100)}%`, background: color }} />
                      </span>
                      <span className="tabular-nums" style={{ color }}>{Math.round(c * 100)} %</span>
                    </span>
                  )}
                </td>
                <td className={celda}>{f.o?.neto != null ? euros(f.o.neto) : <span className="text-[var(--ls-t3)]">—</span>}</td>
                <td className={celda} style={{ color: f.o?.neto != null && f.real('neto') != null ? ((f.real('neto') ?? 0) >= f.o.neto ? VERDE : ROJO) : undefined }}>
                  {f.real('neto') == null ? <span className="text-[var(--ls-t3)]">—</span> : <>{f.actual && '≈ '}{euros(f.real('neto'))}</>}
                </td>
                <td className={celda}>{f.o?.unidades != null ? entero(f.o.unidades) : <span className="text-[var(--ls-t3)]">—</span>}</td>
                <td className={celda}>{f.real('unidades') == null ? <span className="text-[var(--ls-t3)]">—</span> : <>{f.actual && '≈ '}{entero(f.real('unidades'))}</>}</td>
                <td className={`${celda} text-[var(--ls-t3)]`} title={f.apEsActual ? 'El pronóstico del mes en curso' : undefined}>
                  {f.apEsActual ? `≈ ${euros(d.pronostico.ventas.pronostico)}` : f.ap && !f.ap.parcial ? euros(f.ap.ventas) : '—'}
                </td>
                <td className={`${celda} text-[var(--ls-t3)]`} title={f.sug?.como}>{f.sug ? euros(f.sug.valor) : ''}</td>
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          <tr className="text-[12.5px] font-semibold text-[var(--ls-t1)]">
            <td className="px-3 py-[10px]">Año {anio}</td>
            <td className={celda}>{totObj != null ? euros(totObj) : '—'}</td>
            <td className={celda}>{totReal != null ? euros(totReal) : '—'}</td>
            <td className="px-3 py-[10px] text-[11.5px] font-normal text-[var(--ls-t3)]">{cumplidoAnio != null ? `${Math.round(cumplidoAnio * 100)} % en ${conObj.length === 1 ? '1 mes con objetivo' : `${conObj.length} meses con objetivo`}` : ''}</td>
            <td className={celda}>{totObjNeto != null ? euros(totObjNeto) : '—'}</td>
            <td className={celda}>{totNeto != null ? euros(totNeto) : '—'}</td>
            <td colSpan={4} />
          </tr>
        </tfoot>
      </table>
    </div>
  )
}

function EditorDeObjetivo({
  mes,
  onCerrar,
  objetivo,
  sugerido,
  actual,
  sinTabla,
  guardar,
}: {
  mes: string | null
  onCerrar: () => void
  objetivo: Objetivo | null
  sugerido: (mes: string, c: Cifra) => { valor: number; como: string } | null
  /** Los datos si es el mes en curso (para «el pronóstico + 10 %») */
  actual: DatosForecast | null
  sinTabla: boolean
  guardar: (o: Objetivo[]) => Promise<boolean>
}) {
  const factor = factorDelPanel()
  const aTexto = (v: number | null | undefined, entera = false) => (v == null ? '' : entera ? String(Math.round(v)) : (Math.round(v * factor * 100) / 100).toLocaleString('es-ES', { maximumFractionDigits: 2 }))
  const [ventas, setVentas] = useState('')
  const [neto, setNeto] = useState('')
  const [unidades, setUnidades] = useState('')
  const [tacos, setTacos] = useState('')
  const [nota, setNota] = useState('')
  const [guardando, setGuardando] = useState(false)
  useEffect(() => {
    if (!mes) return
    setVentas(aTexto(objetivo?.ventas))
    setNeto(aTexto(objetivo?.neto))
    setUnidades(aTexto(objetivo?.unidades, true))
    setTacos(objetivo?.tacosMax != null ? String(Math.round(objetivo.tacosMax * 1000) / 10).replace('.', ',') : '')
    setNota(objetivo?.nota ?? '')
  }, [mes]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!mes) return null

  const enEuros = (t: string) => {
    const v = leerNumero(t)
    return v == null ? null : v / factor
  }
  const enviar = async (vaciar = false) => {
    setGuardando(true)
    const o: Objetivo = vaciar
      ? { mes, ventas: null, neto: null, unidades: null, tacosMax: null, nota: null }
      : { mes, ventas: enEuros(ventas), neto: enEuros(neto), unidades: leerNumero(unidades), tacosMax: leerNumero(tacos) != null ? (leerNumero(tacos) as number) / 100 : null, nota: nota.trim() || null }
    const ok = await guardar([o])
    setGuardando(false)
    if (ok) {
      toast.success(vaciar ? `Objetivo de ${nombreMes(mes).toLowerCase()} quitado` : `Objetivo de ${nombreMes(mes).toLowerCase()} guardado`)
      onCerrar()
    }
  }
  const pista = (c: Cifra, poner: (t: string) => void) => {
    const s = sugerido(mes, c)
    const pron = actual?.pronostico[c].pronostico
    return (
      <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-[var(--ls-t3)]">
        {s && (
          <button type="button" className="text-left hover:text-[var(--ls-t1)]" onClick={() => poner(aTexto(s.valor, c === 'unidades'))}>
            Sugerido: <b className="text-[var(--ls-t2)]">{fmt(c, s.valor)}</b> ({s.como}) · <u>usar</u>
          </button>
        )}
        {pron != null && pron > 0 && (
          <button type="button" className="hover:text-[var(--ls-t1)]" onClick={() => poner(aTexto(pron * 1.1, c === 'unidades'))}>
            Pronóstico {fmt(c, pron)} · <u>+10 %</u>
          </button>
        )}
      </div>
    )
  }
  const campo = 'mt-1 w-full rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-3 py-2 text-[14px] tabular-nums text-[var(--ls-t1)] outline-none focus:border-[#FF8A3D]'
  return (
    <PanelLateral
      abierto={Boolean(mes)}
      onCambio={(a) => !a && onCerrar()}
      titulo={`Objetivo de ${nombreMes(mes, true).toLowerCase()}`}
      descripcion="Lo que se quiere hacer en el mes. Cada cifra es opcional: con las ventas se reparte el mes por días y se ve lo que hace falta cada día."
      icono={Target}
      acento="marca"
      pie={
        <div className="flex items-center justify-between gap-2">
          {objetivo ? (
            <Boton variante="fantasma" tamano="sm" onClick={() => enviar(true)} disabled={guardando || sinTabla}>
              Quitar objetivo
            </Boton>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <Boton variante="secundario" tamano="sm" onClick={onCerrar}>
              Cancelar
            </Boton>
            <Boton variante="primario" tamano="sm" cargando={guardando} disabled={sinTabla} onClick={() => enviar()} title={sinTabla ? 'Falta lanzar la migración 383' : undefined}>
              Guardar
            </Boton>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <label className="block text-[12.5px] font-medium text-[var(--ls-t2)]">
          Ventas del mes (con IVA, como el tablero)
          <input className={campo} inputMode="decimal" value={ventas} onChange={(e) => setVentas(e.target.value)} placeholder="Ej.: 12.000" autoFocus />
        </label>
        {pista('ventas', setVentas)}
        <label className="block text-[12.5px] font-medium text-[var(--ls-t2)]">
          Ganancia neta
          <input className={campo} inputMode="decimal" value={neto} onChange={(e) => setNeto(e.target.value)} placeholder="Opcional" />
        </label>
        {pista('neto', setNeto)}
        <label className="block text-[12.5px] font-medium text-[var(--ls-t2)]">
          Unidades
          <input className={campo} inputMode="numeric" value={unidades} onChange={(e) => setUnidades(e.target.value)} placeholder="Opcional" />
        </label>
        {pista('unidades', setUnidades)}
        <label className="block text-[12.5px] font-medium text-[var(--ls-t2)]">
          TACOS máximo (%)
          <input className={campo} inputMode="decimal" value={tacos} onChange={(e) => setTacos(e.target.value)} placeholder="Opcional, p. ej. 12" />
          <span className="mt-1 block text-[11.5px] font-normal text-[var(--ls-t3)]">Con él se ve cuánto se puede gastar en publicidad cada día sin pasarse.</span>
        </label>
        <label className="block text-[12.5px] font-medium text-[var(--ls-t2)]">
          Nota
          <textarea className={`${campo} min-h-[70px] resize-y`} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Opcional: campaña de Navidad, lanzamiento…" maxLength={500} />
        </label>
      </div>
    </PanelLateral>
  )
}

function Esqueleto() {
  return (
    <div className="space-y-4">
      <div className="ventas-brillo h-[220px] rounded-[22px]" />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="ventas-brillo h-[120px] rounded-[16px]" />
        ))}
      </div>
      <div className="ventas-brillo h-[300px] rounded-[18px]" />
    </div>
  )
}

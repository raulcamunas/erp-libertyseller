'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CalendarDays, Check, ChevronLeft, ChevronRight, CircleAlert, FileChartColumn, LayoutGrid, ListChecks, Loader2, Mail, Plus, Search, Settings2, Tag, UsersRound } from 'lucide-react'
import { Boton, CabeceraDeModulo, EstadoVacio, Insignia, PanelLateral, Pestanas, Segmentado } from '@/components/ui-ls'
import { periodoPropuesto, planDelAnio, semanaDelAnio, tipoDeInformeDeLaSemana, type Cita } from '@/lib/informes-cliente/calendario'
import type { FichaInforme } from '@/lib/informes-cliente/servidor'
import { EXPLICA_ENFOQUE, NOMBRE_ENFOQUE, SECCIONES, modulosPorDefecto, type Enfoque, type Seccion, type TipoInforme } from '@/lib/informes-cliente/tipos'
import { ESTADO_CITA, fechaCorta, haceRato, NOMBRE_TIPO, nombreMes, pedir, periodoCorto, TONO_TIPO, type EstadoCita } from './comun'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { lunesDe } from '@/lib/cuentas/ciclo'

/**
 * INFORMES CLIENTES (Gestión de cuentas, 4 dic 2026). Tres pestañas:
 *   · Calendario: cada lunes, el informe que toca a cada cliente según su ciclo S1–S4. Un clic prepara el borrador (o lo abre si ya existe).
 *   · Informes: todos, con su estado; un clic abre el editor.
 *   · Accesos de clientes: qué clientes ve cada persona con rol «Cliente» en «Mis informes».
 */

interface ClienteFila {
  amazonClientId: string
  nombre: string
  slug: string
  cicloInicio: string | null
  responsable: string | null
  correoInformes: string | null
  enfoque?: Enfoque | null
}
interface Inicio {
  mes: string
  rejilla: string[]
  clientes: ClienteFila[]
  citas: Cita[]
  informes: FichaInforme[]
  /** Clientes sin cuenta de Amazon conectada: no salen en el calendario (su informe saldría vacío) */
  sinCuenta?: string[]
  falta307: boolean
  falta375: boolean
  esAdmin: boolean
  hoy: string
}
type Pestana = 'calendario' | 'informes' | 'config' | 'accesos'

const DIA = 86_400_000
const masDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10)
const mesMas = (mes: string, n: number) => {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1 + n, 1))
  return d.toISOString().slice(0, 7)
}
export const rutaDelInforme = (i: Pick<FichaInforme, 'id' | 'version'>) => (i.version === 2 ? `/dashboard/informes-clientes/${i.id}` : `/dashboard/cuentas/informe/${i.id}`)

function estadoDeCita(c: Cita, inf: FichaInforme | undefined, hoy: string): EstadoCita {
  if (inf) return inf.estado === 'publicado' ? 'publicado' : 'borrador'
  if (c.dia > hoy) return 'programado'
  return c.dia >= masDias(hoy, -2) ? 'pendiente' : 'atrasado'
}

export function InformesClientesApp() {
  const router = useRouter()
  const [pestana, setPestana] = useState<Pestana>('calendario')
  const [mes, setMes] = useState<string | null>(null)
  const [datos, setDatos] = useState<Inicio | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [nuevo, setNuevo] = useState<{ amazonClientId: string; tipo: TipoInforme; desde: string; hasta: string } | null>(null)
  const [preparando, setPreparando] = useState<string | null>(null)

  const cargar = useCallback(async (m: string | null) => {
    setCargando(true)
    try {
      const d = await pedir<Inicio>(`/api/informes-clientes${m ? `?mes=${m}` : ''}`)
      setDatos(d)
      setMes(d.mes)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setCargando(false)
    }
  }, [])
  useEffect(() => {
    void cargar(null)
  }, [cargar])

  /** Prepara el borrador (tarda unos segundos: el motor lee ventas, publicidad, mercado y competencia) y abre el editor */
  const preparar = useCallback(
    async (p: { amazonClientId: string; tipo: TipoInforme; desde: string; hasta: string }, clave: string) => {
      setPreparando(clave)
      try {
        const r = await pedir<{ id: string }>('/api/informes-clientes', { method: 'POST', body: JSON.stringify({ accion: 'crear', ...p }) })
        toast.success('Borrador preparado')
        router.push(`/dashboard/informes-clientes/${r.id}`)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : 'No se ha podido preparar')
        setPreparando(null)
      }
    },
    [router],
  )

  const abrirNuevo = (amazonClientId?: string) => {
    const hoy = datos?.hoy ?? new Date().toISOString().slice(0, 10)
    // Por defecto, el que toca esta semana del año
    const tipo: TipoInforme = tipoDeInformeDeLaSemana(lunesDe(hoy))
    setNuevo({ amazonClientId: amazonClientId ?? datos?.clientes[0]?.amazonClientId ?? '', tipo, ...periodoPropuesto(tipo, hoy) })
  }

  return (
    <div className="mx-auto w-full max-w-[1500px]">
      <CabeceraDeModulo
        icono={FileChartColumn}
        titulo="Informes Clientes"
        subtitulo="Cada semana del año, su informe: mensual el primer lunes del mes, quincenal la semana del 15 y semanal el resto. Se preparan, se editan y se publican aquí"
        acento="marca"
        acciones={
          <Boton variante="primario" icono={Plus} onClick={() => abrirNuevo()} disabled={!datos?.clientes.length}>
            Nuevo informe
          </Boton>
        }
        debajo={
          <Pestanas
            etiqueta="Secciones de Informes Clientes"
            valor={pestana}
            onCambio={setPestana}
            opciones={[
              { id: 'calendario', texto: 'Calendario', icono: CalendarDays },
              { id: 'informes', texto: 'Informes', icono: ListChecks, cuenta: datos?.informes.filter((i) => i.estado === 'borrador').length || undefined },
              { id: 'config', texto: 'Configuración', icono: Settings2 },
              { id: 'accesos', texto: 'Accesos de clientes', icono: UsersRound },
            ]}
          />
        }
      />

      {error && <p className="mb-4 rounded-[12px] border border-[var(--ls-linea)] px-4 py-3 text-[13px]" style={{ color: COLOR_ESTADO.rojo }}>{error}</p>}
      {datos?.falta375 && (
        <Aviso>
          Falta lanzar la <b>migración 375</b> en Supabase: sin ella se ve el calendario pero no se pueden preparar ni guardar los informes nuevos.
        </Aviso>
      )}
      {datos?.falta307 && <Aviso>Falta la migración 307 (Cuentas de clientes): sin ella no hay ciclos ni responsables.</Aviso>}
      {pestana === 'calendario' && datos?.sinCuenta && datos.sinCuenta.length > 0 && (
        <Aviso>
          Sin informe hasta que conecten su cuenta de Amazon: <b>{datos.sinCuenta.join(', ').replace(/, ([^,]*)$/, ' y $1')}</b>. Sin ella no hay ventas que contar y el informe saldría vacío.
        </Aviso>
      )}

      {!datos ? (
        <div className="flex items-center gap-2 py-16 text-[13px] text-[var(--ls-t3)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando el calendario…
        </div>
      ) : pestana === 'calendario' ? (
        <Calendario datos={datos} mes={mes ?? datos.mes} cargando={cargando} onMes={(m) => void cargar(m)} preparando={preparando} onPreparar={preparar} onAbrir={(i) => router.push(rutaDelInforme(i))} />
      ) : pestana === 'informes' ? (
        <ListaDeInformes informes={datos.informes} clientes={datos.clientes} onNuevo={abrirNuevo} />
      ) : pestana === 'config' ? (
        <Configuracion onCambio={() => void cargar(mes)} />
      ) : (
        <Accesos clientes={datos.clientes} />
      )}

      <PanelLateral abierto={nuevo != null} onCambio={(a) => !a && setNuevo(null)} titulo="Nuevo informe" descripcion="Se prepara un borrador con las cifras de ese periodo; lo revisas y lo publicas cuando quieras" icono={Plus} acento="marca" ancho={440}>
        {nuevo && datos && (
          <div className="flex flex-col gap-4">
            <Campo etiqueta="Cliente">
              <select value={nuevo.amazonClientId} onChange={(e) => setNuevo({ ...nuevo, amazonClientId: e.target.value })} className={CAMPO}>
                {datos.clientes.map((c) => (
                  <option key={c.amazonClientId} value={c.amazonClientId}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo etiqueta="Tipo">
              <Segmentado
                etiqueta="Tipo de informe"
                anchoCompleto
                valor={nuevo.tipo}
                onCambio={(tipo) => setNuevo({ ...nuevo, tipo, ...periodoPropuesto(tipo, datos.hoy) })}
                opciones={[
                  { id: 'semanal', texto: 'Semanal' },
                  { id: 'quincenal', texto: 'Quincenal' },
                  { id: 'mensual', texto: 'Mensual' },
                ]}
              />
              <p className="mt-2 text-[12px] leading-[1.45] text-[var(--ls-t3)]">
                {nuevo.tipo === 'semanal' ? 'Resumen corto que va en el propio correo, con el enlace al detalle.' : nuevo.tipo === 'quincenal' ? 'Informe con ventas, productos, trabajo, publicidad, mercado y competencia.' : 'El informe completo, con la evolución mes a mes. Del 1 al último día = se titula con el mes.'}
              </p>
            </Campo>
            <div className="grid grid-cols-2 gap-3">
              <Campo etiqueta="Desde">
                <input type="date" value={nuevo.desde} max={nuevo.hasta} onChange={(e) => e.target.value && setNuevo({ ...nuevo, desde: e.target.value })} className={CAMPO} />
              </Campo>
              <Campo etiqueta="Hasta">
                <input type="date" value={nuevo.hasta} min={nuevo.desde} max={datos.hoy} onChange={(e) => e.target.value && setNuevo({ ...nuevo, hasta: e.target.value })} className={CAMPO} />
              </Campo>
            </div>
            <Boton variante="primario" icono={FileChartColumn} cargando={preparando === 'nuevo'} disabled={!nuevo.amazonClientId || datos.falta375} onClick={() => void preparar(nuevo, 'nuevo')}>
              {preparando === 'nuevo' ? 'Preparando… (unos segundos)' : 'Preparar borrador'}
            </Boton>
          </div>
        )}
      </PanelLateral>
    </div>
  )
}

const CAMPO = 'h-10 w-full rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3 text-[13.5px] text-[var(--ls-t1)] outline-none focus:border-[color-mix(in_srgb,#F26212_55%,var(--ls-linea))]'

function Campo({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-[6px]">
      <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">{etiqueta}</span>
      {children}
    </label>
  )
}

function Aviso({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-start gap-2 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-3 text-[13px] text-[var(--ls-t2)]">
      <CircleAlert className="mt-[2px] h-4 w-4 shrink-0" style={{ color: COLOR_ESTADO.ambar }} />
      <span>{children}</span>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Calendario                                                          */
/* ------------------------------------------------------------------ */

type Celda = { clave: string; cliente: string; tipo: TipoInforme; estado: EstadoCita; periodo: string; responsable: string | null; enfoque?: Enfoque | null; accion: () => void }
const ORDEN_ESTADO: Record<EstadoCita, number> = { atrasado: 0, pendiente: 1, borrador: 2, publicado: 3, programado: 4 }

function Calendario({ datos, mes, cargando, onMes, preparando, onPreparar, onAbrir }: { datos: Inicio; mes: string; cargando: boolean; onMes: (m: string) => void; preparando: string | null; onPreparar: (p: { amazonClientId: string; tipo: TipoInforme; desde: string; hasta: string }, clave: string) => void; onAbrir: (i: FichaInforme) => void }) {
  const [buscar, setBuscar] = useState('')
  const responsableDe = useMemo(() => new Map(datos.clientes.map((c) => [c.amazonClientId, c.responsable])), [datos.clientes])
  const enfoqueDe = useMemo(() => new Map(datos.clientes.map((c) => [c.amazonClientId, c.enfoque ?? null])), [datos.clientes])
  const q = buscar.trim().toLowerCase()

  // Cada día de la rejilla con lo que toca: las citas del ciclo (con su informe si ya existe) y los informes hechos a mano, el día después de su `hasta`
  const porDia = useMemo(() => {
    const m = new Map<string, Celda[]>()
    const usados = new Set<string>()
    const poner = (dia: string, c: Celda) => m.set(dia, [...(m.get(dia) ?? []), c])
    for (const c of datos.citas) {
      if (q && !c.cliente.toLowerCase().includes(q)) continue
      const inf = datos.informes.find((i) => i.amazonClientId === c.amazonClientId && i.tipo === c.tipo && i.hasta === c.hasta)
      if (inf) usados.add(inf.id)
      const estado = estadoDeCita(c, inf, datos.hoy)
      const clave = `${c.amazonClientId}|${c.dia}`
      poner(c.dia, {
        clave,
        cliente: c.cliente,
        tipo: c.tipo,
        estado,
        periodo: periodoCorto(c.desde, c.hasta),
        responsable: responsableDe.get(c.amazonClientId) ?? null,
        enfoque: enfoqueDe.get(c.amazonClientId) ?? null,
        accion: () => (inf ? onAbrir(inf) : estado === 'programado' ? toast.info(`Se podrá preparar a partir del ${fechaCorta(c.dia)}: el periodo acaba el ${fechaCorta(c.hasta)}.`) : onPreparar({ amazonClientId: c.amazonClientId, tipo: c.tipo, desde: c.desde, hasta: c.hasta }, clave)),
      })
    }
    for (const i of datos.informes) {
      if (usados.has(i.id) || (q && !i.cliente.toLowerCase().includes(q))) continue
      const dia = masDias(i.hasta, 1)
      if (!datos.rejilla.includes(dia)) continue
      poner(dia, { clave: i.id, cliente: i.cliente, tipo: i.tipo, estado: i.estado === 'publicado' ? 'publicado' : 'borrador', periodo: periodoCorto(i.desde, i.hasta), responsable: responsableDe.get(i.amazonClientId) ?? null, accion: () => onAbrir(i) })
    }
    return m
  }, [datos, q, responsableDe, enfoqueDe, onAbrir, onPreparar])

  const semanas = datos.rejilla.filter((_, i) => i % 7 === 0)
  const porSemana = useMemo(() => {
    const m = new Map<string, Celda[]>()
    for (const [dia, cs] of porDia) {
      const dow = (new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7
      const lunes = masDias(dia, -dow)
      m.set(lunes, [...(m.get(lunes) ?? []), ...cs])
    }
    // Lo que pide atención primero: atrasados, por preparar, borradores, publicados y lo programado
    for (const cs of m.values()) cs.sort((a, b) => ORDEN_ESTADO[a.estado] - ORDEN_ESTADO[b.estado] || a.cliente.localeCompare(b.cliente, 'es'))
    return m
  }, [porDia])
  const todas = [...porDia.values()].flat()
  const cuenta = (e: EstadoCita) => todas.filter((c) => c.estado === e).length

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1 rounded-[13px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-1">
          <button type="button" aria-label="Mes anterior" onClick={() => onMes(mesMas(mes, -1))} className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[var(--ls-t2)] hover:bg-[var(--ls-sup2)]">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[150px] text-center text-[14px] font-semibold capitalize text-[var(--ls-t1)]">{nombreMes(mes)}</span>
          <button type="button" aria-label="Mes siguiente" onClick={() => onMes(mesMas(mes, 1))} className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[var(--ls-t2)] hover:bg-[var(--ls-sup2)]">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        {mes !== datos.hoy.slice(0, 7) && (
          <Boton tamano="sm" variante="fantasma" onClick={() => onMes(datos.hoy.slice(0, 7))}>
            Hoy
          </Boton>
        )}
        {cargando && <Loader2 className="h-4 w-4 animate-spin text-[var(--ls-t4)]" />}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {(['atrasado', 'pendiente', 'borrador', 'publicado', 'programado'] as EstadoCita[]).map((e) =>
            cuenta(e) ? (
              <Insignia key={e} tono={ESTADO_CITA[e].tono}>
                {cuenta(e)} {ESTADO_CITA[e].texto.toLowerCase()}
              </Insignia>
            ) : null,
          )}
          <label className="flex h-9 items-center gap-2 rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3">
            <Search className="h-[14px] w-[14px] text-[var(--ls-t4)]" />
            <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar cliente" className="w-[150px] bg-transparent text-[13px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)]" />
          </label>
        </div>
      </div>

      {/* El plan del año: las 52 semanas con su tipo. Un clic lleva al mes de esa semana */}
      <PlanDelAnio anio={Number(mes.slice(0, 4))} mes={mes} hoy={datos.hoy} onMes={onMes} />

      {/* Semana a semana: todo se prepara el lunes y TODOS los clientes reciben el mismo tipo esa semana */}
      <div className="flex flex-col gap-3">
        {semanas.map((lunes) => {
          const celdas = porSemana.get(lunes) ?? []
          const domingo = masDias(lunes, 6)
          const actual = datos.hoy >= lunes && datos.hoy <= domingo
          const tipo = tipoDeInformeDeLaSemana(lunes)
          const periodo = periodoPropuesto(tipo, lunes)
          return (
            <section key={lunes} className="rounded-[16px] border bg-[var(--ls-sup)] p-3 sm:p-4" style={{ borderColor: actual ? 'color-mix(in srgb, #F26212 45%, var(--ls-linea))' : 'var(--ls-linea)' }}>
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="rounded-[8px] bg-[var(--ls-sup2)] px-2 py-[2px] text-[11.5px] font-semibold tabular-nums text-[var(--ls-t2)]">Semana {semanaDelAnio(lunes)}</span>
                <h3 className="text-[14px] font-semibold text-[var(--ls-t1)]">
                  Del {fechaCorta(lunes)} al {fechaCorta(domingo)}
                </h3>
                <Insignia tono={TONO_TIPO[tipo]}>{TITULO_SEMANA[tipo]}</Insignia>
                {actual && <Insignia tono="naranja" variante="contorno">Esta semana</Insignia>}
                <span className="text-[12px] text-[var(--ls-t4)]">
                  {tipo === 'mensual' ? `${nombreMes(periodo.desde.slice(0, 7))} entero` : `${tipo === 'quincenal' ? '14' : '7'} días, del ${fechaCorta(periodo.desde)} al ${fechaCorta(periodo.hasta)}`} · se prepara el lunes {fechaCorta(lunes)}
                </span>
              </div>
              {celdas.length > 0 ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                  {celdas.map((c) => (
                    <ChipDeInforme key={c.clave} c={c} cargando={preparando === c.clave} />
                  ))}
                </div>
              ) : (
                <p className="text-[12.5px] text-[var(--ls-t4)]">Ningún cliente con ese nombre.</p>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}

const TITULO_SEMANA: Record<TipoInforme, string> = { mensual: 'Mensual', quincenal: 'Quincenal', semanal: 'Semanal' }

/** La tira de las semanas del año, cada una con el color de su informe: mensual el primer lunes del mes, quincenal la del 15, el resto semanal */
function PlanDelAnio({ anio, mes, hoy, onMes }: { anio: number; mes: string; hoy: string; onMes: (m: string) => void }) {
  const plan = useMemo(() => planDelAnio(anio), [anio])
  return (
    <div className="rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-3 sm:p-4">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <h3 className="text-[13px] font-semibold text-[var(--ls-t1)]">Plan de {anio} · {plan.length} semanas</h3>
        {(['mensual', 'quincenal', 'semanal'] as TipoInforme[]).map((t) => (
          <span key={t} className="inline-flex items-center gap-[6px] text-[12px] text-[var(--ls-t3)]">
            <span className="h-[10px] w-[10px] rounded-[3px]" style={{ background: COLOR_ESTADO[TONO_TIPO[t]] }} />
            {t === 'mensual' ? 'Mensual · primer lunes del mes' : t === 'quincenal' ? 'Quincenal · semana del 15' : 'Semanal · el resto'}
          </span>
        ))}
      </div>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${plan.length}, minmax(0, 1fr))` }}>
        {plan.map((w) => {
          const actual = hoy >= w.lunes && hoy <= masDias(w.lunes, 6)
          const delMes = w.lunes.slice(0, 7) === mes
          return (
            <button
              key={w.lunes}
              type="button"
              onClick={() => onMes(w.lunes.slice(0, 7))}
              title={`Semana ${w.semana} · lunes ${fechaCorta(w.lunes)} · ${TITULO_SEMANA[w.tipo]}`}
              aria-label={`Semana ${w.semana}, ${TITULO_SEMANA[w.tipo]}`}
              className="h-7 rounded-[4px] transition-opacity hover:opacity-100"
              style={{ background: COLOR_ESTADO[TONO_TIPO[w.tipo]], opacity: delMes ? 1 : 0.35, outline: actual ? '2px solid var(--ls-t1)' : undefined, outlineOffset: 1 }}
            />
          )
        })}
      </div>
      <div className="mt-1 grid text-[10.5px] text-[var(--ls-t4)]" style={{ gridTemplateColumns: 'repeat(12, minmax(0, 1fr))' }}>
        {['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'].map((m) => (
          <span key={m}>{m}</span>
        ))}
      </div>
    </div>
  )
}

function ChipDeInforme({ c, cargando }: { c: Celda; cargando: boolean }) {
  const tono = COLOR_ESTADO[TONO_TIPO[c.tipo]]
  const e = ESTADO_CITA[c.estado]
  const accion = c.estado === 'publicado' || c.estado === 'borrador' ? 'Abrir' : c.estado === 'programado' ? '' : 'Preparar'
  return (
    <button
      type="button"
      onClick={c.accion}
      disabled={cargando}
      className={`group flex w-full items-center gap-3 rounded-[12px] border px-3 py-[10px] text-left transition-colors hover:bg-[var(--ls-sup2)] ${c.estado === 'programado' ? 'border-dashed opacity-80' : ''}`}
      style={{ borderColor: c.estado === 'atrasado' ? `color-mix(in srgb, ${COLOR_ESTADO.rojo} 45%, var(--ls-linea))` : 'var(--ls-linea)' }}
    >
      <span className="h-9 w-[3px] shrink-0 rounded-full" style={{ background: tono }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-semibold text-[var(--ls-t1)]">{c.cliente}</span>
        <span className="block truncate text-[12px] text-[var(--ls-t3)]">
          <span style={{ color: tono }}>{NOMBRE_TIPO[c.tipo]}</span> · {c.periodo}
          {c.enfoque ? ` · ${c.enfoque === 'reventa' ? 'Reventa' : c.enfoque === 'marca_propia' ? 'Marca propia' : 'Mixto'}` : ''}
          {c.responsable ? ` · ${c.responsable.split(' ')[0]}` : ''}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {cargando ? <Loader2 className="h-4 w-4 animate-spin text-[var(--ls-t3)]" /> : <Insignia tono={e.tono} tamano="sm">{e.texto}</Insignia>}
        {accion && !cargando && <span className="text-[11px] text-[var(--ls-t4)] transition-colors group-hover:text-[#FF8A3D]">{accion} →</span>}
      </span>
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Lista                                                               */
/* ------------------------------------------------------------------ */

function ListaDeInformes({ informes, clientes, onNuevo }: { informes: FichaInforme[]; clientes: ClienteFila[]; onNuevo: (cliente?: string) => void }) {
  const router = useRouter()
  const [estado, setEstado] = useState<'todos' | 'borrador' | 'publicado'>('todos')
  const [buscar, setBuscar] = useState('')
  const q = buscar.trim().toLowerCase()
  const lista = informes.filter((i) => (estado === 'todos' || i.estado === estado) && (!q || i.cliente.toLowerCase().includes(q)))
  if (!informes.length)
    return <EstadoVacio icono={FileChartColumn} titulo="Todavía no hay informes" descripcion="Prepara el primero desde el calendario o con «Nuevo informe»." accion={{ texto: 'Nuevo informe', onClick: () => onNuevo(), icono: Plus }} acento="marca" />
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmentado
          etiqueta="Estado"
          tamano="sm"
          valor={estado}
          onCambio={setEstado}
          opciones={[
            { id: 'todos', texto: 'Todos', cuenta: informes.length },
            { id: 'borrador', texto: 'Borradores', cuenta: informes.filter((i) => i.estado === 'borrador').length },
            { id: 'publicado', texto: 'Publicados', cuenta: informes.filter((i) => i.estado === 'publicado').length },
          ]}
        />
        <label className="ml-auto flex h-9 items-center gap-2 rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3">
          <Search className="h-[14px] w-[14px] text-[var(--ls-t4)]" />
          <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder={`Buscar entre ${clientes.length} clientes`} className="w-[180px] bg-transparent text-[13px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)]" />
        </label>
      </div>
      <div className="overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
        {lista.map((i) => (
          <button key={i.id} type="button" onClick={() => router.push(rutaDelInforme(i))} className="flex w-full items-center gap-3 border-b border-[var(--ls-linea)] px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-[var(--ls-sup2)]">
            <span className="h-8 w-[3px] shrink-0 rounded-full" style={{ background: COLOR_ESTADO[TONO_TIPO[i.tipo]] }} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold text-[var(--ls-t1)]">{i.cliente}</span>
              <span className="block text-[12px] text-[var(--ls-t3)]">
                {NOMBRE_TIPO[i.tipo]} · {periodoCorto(i.desde, i.hasta)}
                {i.version === 1 ? ' · formato anterior' : ''}
              </span>
            </span>
            <span className="hidden text-right text-[11.5px] text-[var(--ls-t4)] sm:block">
              {i.estado === 'publicado' ? `Publicado ${haceRato(i.publicadoAt)}` : `Editado ${haceRato(i.actualizadoAt ?? i.creadoAt)}`}
              {i.enviadoA ? <span className="block truncate">Correo a {i.enviadoA}</span> : null}
            </span>
            <Insignia tono={ESTADO_CITA[i.estado].tono}>{ESTADO_CITA[i.estado].texto}</Insignia>
          </button>
        ))}
        {lista.length === 0 && <p className="px-4 py-8 text-center text-[13px] text-[var(--ls-t3)]">Ningún informe con ese filtro.</p>}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Accesos de clientes                                                 */
/* ------------------------------------------------------------------ */

interface UsuarioCliente {
  id: string
  nombre: string
  email: string | null
  clientes: string[]
}

function Accesos({ clientes }: { clientes: ClienteFila[] }) {
  const [usuarios, setUsuarios] = useState<UsuarioCliente[] | null>(null)
  const [esAdmin, setEsAdmin] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [falta, setFalta] = useState<string | null>(null)
  const [editando, setEditando] = useState<UsuarioCliente | null>(null)
  const [elegidos, setElegidos] = useState<Set<string>>(new Set())
  const [guardando, setGuardando] = useState(false)
  const nombre = useMemo(() => new Map(clientes.map((c) => [c.amazonClientId, c.nombre])), [clientes])

  const cargar = useCallback(() => {
    pedir<{ usuarios: UsuarioCliente[]; esAdmin: boolean; falta?: string | null }>('/api/informes-clientes/accesos')
      .then((r) => (setUsuarios(r.usuarios), setEsAdmin(r.esAdmin), setFalta(r.falta ?? null), setError(null)))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [])
  useEffect(cargar, [cargar])

  const guardar = async () => {
    if (!editando) return
    setGuardando(true)
    try {
      await pedir('/api/informes-clientes/accesos', { method: 'PUT', body: JSON.stringify({ usuario: editando.id, clientes: [...elegidos] }) })
      toast.success(`Accesos de ${editando.nombre} guardados`)
      setEditando(null)
      cargar()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido guardar')
    } finally {
      setGuardando(false)
    }
  }

  if (error) return <Aviso>{error}</Aviso>
  if (!usuarios)
    return (
      <div className="flex items-center gap-2 py-10 text-[13px] text-[var(--ls-t3)]">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
      </div>
    )
  return (
    <div className="flex flex-col gap-3">
      <p className="max-w-[760px] text-[13px] leading-[1.55] text-[var(--ls-t3)]">
        Cada persona con rol <b className="text-[var(--ls-t2)]">Cliente</b> entra al ERP con su correo y en «Mis informes» ve los informes <b className="text-[var(--ls-t2)]">publicados</b> de los clientes que le marques aquí, como una página interactiva y en PDF. La persona se crea en
        Gestión de Usuarios con el rol «Cliente» (la misma que usa Remesas a FBA).{!esAdmin && ' Los accesos los cambia un administrador.'}
      </p>
      {falta && <Aviso>{falta}</Aviso>}
      {usuarios.length === 0 ? (
        <EstadoVacio icono={UsersRound} titulo="Ningún usuario con rol Cliente" descripcion="Créalo en Gestión de Usuarios con el rol «Cliente» y vuelve aquí para darle sus informes." acento="marca" compacto />
      ) : (
        <div className="overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
          {usuarios.map((u) => (
            <div key={u.id} className="flex flex-wrap items-center gap-3 border-b border-[var(--ls-linea)] px-4 py-3 last:border-b-0">
              <span className="min-w-[200px] flex-1">
                <span className="block text-[13.5px] font-semibold text-[var(--ls-t1)]">{u.nombre}</span>
                <span className="block text-[12px] text-[var(--ls-t4)]">{u.email}</span>
              </span>
              <span className="flex flex-[2] flex-wrap gap-[6px]">
                {u.clientes.length ? u.clientes.map((c) => <Insignia key={c} tono="naranja">{nombre.get(c) ?? 'Cliente sin Amazon'}</Insignia>) : <span className="text-[12.5px] text-[var(--ls-t4)]">Sin informes</span>}
              </span>
              {esAdmin && (
                <Boton tamano="sm" onClick={() => (setEditando(u), setElegidos(new Set(u.clientes)))}>
                  Cambiar
                </Boton>
              )}
            </div>
          ))}
        </div>
      )}
      <PanelLateral abierto={editando != null} onCambio={(a) => !a && setEditando(null)} titulo={editando ? `Informes de ${editando.nombre}` : ''} descripcion="Marca los clientes cuyos informes publicados puede ver" icono={UsersRound} acento="marca" ancho={420}
        pie={
          <Boton variante="primario" cargando={guardando} onClick={() => void guardar()} className="w-full">
            Guardar
          </Boton>
        }
      >
        <div className="flex flex-col">
          {clientes.map((c) => {
            const on = elegidos.has(c.amazonClientId)
            return (
              <label key={c.amazonClientId} className="flex cursor-pointer items-center gap-3 border-b border-[var(--ls-linea)] py-[10px] text-[13.5px] text-[var(--ls-t1)] last:border-b-0">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => {
                    const s = new Set(elegidos)
                    if (on) s.delete(c.amazonClientId)
                    else s.add(c.amazonClientId)
                    setElegidos(s)
                  }}
                  className="h-4 w-4 accent-[#F26212]"
                />
                {c.nombre}
              </label>
            )
          })}
        </div>
      </PanelLateral>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Configuración                                                       */
/* ------------------------------------------------------------------ */

interface ConfigFila {
  amazonClientId: string
  nombre: string
  correoInformes: string
  config: { enfoque: Enfoque | null; enfoqueEfectivo: Enfoque; enfoqueDeLaCuenta: Enfoque; activo: boolean; semanal: boolean; quincenal: boolean; mensual: boolean; modulos: Seccion[] | null; modulosEfectivos: Seccion[] }
}

/**
 * LA CONFIGURACIÓN DE INFORMES (7 dic 2026, migración 377): desde qué buzón salen los correos y, cliente a cliente, el enfoque (marca propia, reventa o
 * mixto), qué informes recibe y a quién se mandan. Cada cambio se guarda al momento.
 */
function Configuracion({ onCambio }: { onCambio: () => void }) {
  const [d, setD] = useState<{ clientes: ConfigFila[]; remitente: string | null; buzones: Array<{ id: string; direccion: string }>; falta377: boolean; falta378?: boolean; esAdmin: boolean } | null>(null)
  const [panel, setPanel] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [buscar, setBuscar] = useState('')
  const cargar = useCallback(() => {
    pedir<NonNullable<typeof d>>('/api/informes-clientes?que=config')
      .then((x) => (setD(x), setError(null)))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [])
  useEffect(cargar, [cargar])

  const guardar = async (cuerpo: Record<string, unknown>, ok = 'Guardado') => {
    try {
      await pedir('/api/informes-clientes', { method: 'POST', body: JSON.stringify(cuerpo) })
      toast.success(ok)
      cargar()
      onCambio()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido guardar')
    }
  }
  const poner = (c: ConfigFila, cambio: Partial<ConfigFila['config']>) => {
    setD((x) => (x ? { ...x, clientes: x.clientes.map((y) => (y.amazonClientId === c.amazonClientId ? { ...y, config: { ...y.config, ...cambio } } : y)) } : x))
    void guardar({ accion: 'config', amazonClientId: c.amazonClientId, ...cambio })
  }

  if (error) return <Aviso>{error}</Aviso>
  if (!d)
    return (
      <div className="flex items-center gap-2 py-10 text-[13px] text-[var(--ls-t3)]">
        <Loader2 className="h-4 w-4 animate-spin" /> Cargando la configuración…
      </div>
    )
  const q = buscar.trim().toLowerCase()
  const lista = d.clientes.filter((c) => !q || c.nombre.toLowerCase().includes(q))
  const remitente = d.buzones.find((b) => b.id === d.remitente)

  return (
    <div className="flex flex-col gap-4">
      {d.falta377 && <Aviso>Falta lanzar la <b>migración 377</b> en Supabase: hasta entonces no se guarda la configuración y todos los clientes reciben los tres informes.</Aviso>}
      {!d.falta377 && d.falta378 && <Aviso>Falta lanzar la <b>migración 378</b> en Supabase: hasta entonces cada cliente lleva los módulos de su enfoque y no se pueden elegir.</Aviso>}

      {/* El buzón de los informes */}
      <section className="flex flex-wrap items-center gap-3 rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-[10px]" style={{ background: 'color-mix(in srgb, #F26212 14%, transparent)', color: '#F26212' }}>
          <Mail className="h-4 w-4" />
        </span>
        <div className="min-w-[220px] flex-1">
          <div className="text-[13.5px] font-semibold text-[var(--ls-t1)]">Buzón de los informes</div>
          <div className="text-[12.5px] text-[var(--ls-t3)]">Desde aquí salen todos los correos de los informes, los envíe quien los envíe. Sin elegir, sale desde el buzón de quien lo envía.</div>
        </div>
        {d.esAdmin ? (
          <select
            value={d.remitente ?? ''}
            onChange={(e) => void guardar({ accion: 'remitente', buzonId: e.target.value || null }, e.target.value ? 'Los informes saldrán desde ese buzón' : 'Los informes saldrán desde el buzón de quien los envía')}
            className={`${CAMPO} w-auto min-w-[260px]`}
          >
            <option value="">El de quien envía cada informe</option>
            {d.buzones.map((b) => (
              <option key={b.id} value={b.id}>
                {b.direccion}
              </option>
            ))}
          </select>
        ) : (
          <span className="text-[13px] font-medium text-[var(--ls-t1)]">{remitente?.direccion ?? 'El de quien envía cada informe'}</span>
        )}
        {d.esAdmin && !d.buzones.some((b) => /^informes@/i.test(b.direccion)) && <p className="w-full text-[12px] text-[var(--ls-t4)]">¿Aún no está informes@libertyseller.es? Conéctalo en Correo › Conectar buzón y luego elígelo aquí.</p>}
      </section>

      {/* Qué lleva cada enfoque */}
      <div className="grid gap-2 sm:grid-cols-3">
        {(['marca_propia', 'reventa', 'mixto'] as Enfoque[]).map((e) => (
          <div key={e} className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-3">
            <div className="text-[13px] font-semibold text-[var(--ls-t1)]">{NOMBRE_ENFOQUE[e]}</div>
            <div className="text-[12px] leading-[1.45] text-[var(--ls-t3)]">{EXPLICA_ENFOQUE[e]}. {e === 'reventa' ? 'Sin cuota de mercado ni competencia: el producto no es suyo.' : e === 'marca_propia' ? 'Con el ranking (BSR) de cada producto.' : 'Para quien revende y tiene marca: se eligen sus marcas propias y cada producto va con lo suyo.'}</div>
          </div>
        ))}
      </div>

      <div className="flex items-center">
        <label className="ml-auto flex h-9 items-center gap-2 rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3">
          <Search className="h-[14px] w-[14px] text-[var(--ls-t4)]" />
          <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar cliente" className="w-[160px] bg-transparent text-[13px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)]" />
        </label>
      </div>

      {/* Cliente a cliente */}
      <div className="overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
        {lista.map((c) => {
          const cf = c.config
          return (
            <div key={c.amazonClientId} className={`flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--ls-linea)] px-4 py-3 last:border-b-0 ${cf.activo ? '' : 'opacity-60'}`}>
              <div className="w-[170px] min-w-0">
                <div className="truncate text-[13.5px] font-semibold text-[var(--ls-t1)]">{c.nombre}</div>
                <div className="text-[11.5px] text-[var(--ls-t4)]">{cf.activo ? 'Recibe informes' : 'No recibe informes'}</div>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">Enfoque</span>
                <select value={cf.enfoque ?? ''} onChange={(e) => poner(c, { enfoque: (e.target.value || null) as Enfoque | null })} className={`${CAMPO} h-9 w-[230px]`} disabled={d.falta377}>
                  <option value="">Según la cuenta ({NOMBRE_ENFOQUE[cf.enfoqueDeLaCuenta]})</option>
                  {(['marca_propia', 'reventa', 'mixto'] as Enfoque[]).map((e) => (
                    <option key={e} value={e}>
                      {NOMBRE_ENFOQUE[e]}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-col gap-1">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">Recibe</span>
                <div className="flex flex-wrap gap-[6px]">
                  <Interruptor texto="Informes" on={cf.activo} onClick={() => poner(c, { activo: !cf.activo })} desactivado={d.falta377} />
                  {(['semanal', 'quincenal', 'mensual'] as const).map((t) => (
                    <Interruptor key={t} texto={NOMBRE_TIPO[t]} on={cf[t]} onClick={() => poner(c, { [t]: !cf[t] })} desactivado={d.falta377 || !cf.activo} />
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">Qué lleva</span>
                <button
                  type="button"
                  onClick={() => setPanel(c.amazonClientId)}
                  className="inline-flex h-9 items-center gap-2 rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-fondo)] px-3 text-[12.5px] font-medium text-[var(--ls-t1)] hover:border-[var(--ls-linea2)]"
                >
                  <LayoutGrid className="h-[14px] w-[14px] text-[var(--ls-t3)]" />
                  {cf.modulosEfectivos.length} módulos{cf.modulos ? '' : ' · los de su enfoque'}
                  {cf.enfoqueEfectivo === 'mixto' && <span className="text-[var(--ls-t4)]">· marcas</span>}
                </button>
              </div>
              <label className="flex min-w-[220px] flex-1 flex-col gap-1">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">Para (correos del cliente)</span>
                <input
                  defaultValue={c.correoInformes}
                  placeholder="cliente@empresa.com, otro@empresa.com"
                  onBlur={(e) => e.target.value.trim() !== (c.correoInformes ?? '').trim() && void guardar({ accion: 'config', amazonClientId: c.amazonClientId, correoInformes: e.target.value }, 'Destinatarios guardados')}
                  className={`${CAMPO} h-9`}
                />
              </label>
            </div>
          )
        })}
      </div>

      {(() => {
        const c = d.clientes.find((x) => x.amazonClientId === panel)
        return (
          <PanelLateral abierto={Boolean(c)} onCambio={(a) => !a && setPanel(null)} titulo={c ? `Informe de ${c.nombre}` : ''} descripcion={c ? `Enfoque: ${NOMBRE_ENFOQUE[c.config.enfoqueEfectivo]}` : undefined} icono={LayoutGrid} ancho={560}>
            {c && <PanelModulos c={c} esAdmin={d.esAdmin} bloqueado={Boolean(d.falta377 || d.falta378)} onGuardar={(modulos) => poner(c, { modulos, modulosEfectivos: modulos ?? modulosPorDefecto(c.config.enfoqueEfectivo) })} />}
          </PanelLateral>
        )
      })()}
    </div>
  )
}

const TIPOS_CORTOS: Record<TipoInforme, string> = { semanal: 'semanal', quincenal: 'quincenal', mensual: 'mensual' }

/** Los módulos del informe de un cliente y, si es mixto, cuáles de sus marcas son propias */
function PanelModulos({ c, esAdmin, bloqueado, onGuardar }: { c: ConfigFila; esAdmin: boolean; bloqueado: boolean; onGuardar: (m: Seccion[] | null) => void }) {
  const enfoque = c.config.enfoqueEfectivo
  const activos = new Set(c.config.modulosEfectivos)
  const porDefecto = modulosPorDefecto(enfoque)
  const cambiar = (id: Seccion) => {
    const sig = new Set(activos)
    if (sig.has(id)) sig.delete(id)
    else sig.add(id)
    // En el orden de siempre; si queda igual que los del enfoque, se guarda «los de su enfoque» (null) y sigue al enfoque si cambia
    const lista = SECCIONES.map((s) => s.id).filter((x) => sig.has(x))
    const igual = lista.length === porDefecto.length && lista.every((x) => porDefecto.includes(x))
    onGuardar(igual ? null : lista)
  }
  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-[13.5px] font-semibold text-[var(--ls-t1)]">Módulos del informe</h3>
          {c.config.modulos ? (
            <button type="button" onClick={() => onGuardar(null)} disabled={bloqueado} className="ml-auto text-[12px] font-medium text-[#F26212] hover:underline disabled:opacity-40">
              Volver a los de su enfoque
            </button>
          ) : (
            <span className="ml-auto text-[12px] text-[var(--ls-t4)]">Los de su enfoque</span>
          )}
        </div>
        <p className="text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">La primera página (las cifras y «Cómo ha ido») y el cierre van siempre. Cada módulo sale en los informes que le tocan y solo si tiene datos.</p>
        <div className="overflow-hidden rounded-[14px] border border-[var(--ls-linea)]">
          {SECCIONES.map((s) => {
            const on = activos.has(s.id)
            const tipos = s.tipos.filter((t) => !(s.soloMensualEn?.includes(enfoque) && t !== 'mensual'))
            return (
              <button
                key={s.id}
                type="button"
                disabled={bloqueado}
                onClick={() => cambiar(s.id)}
                aria-pressed={on}
                className="flex w-full items-start gap-3 border-b border-[var(--ls-linea)] px-3 py-[10px] text-left last:border-b-0 hover:bg-[var(--ls-fondo)] disabled:opacity-50"
              >
                <span
                  className="mt-[2px] flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] border"
                  style={on ? { background: '#F26212', borderColor: '#F26212', color: '#fff' } : { borderColor: 'var(--ls-linea2)' }}
                >
                  {on && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium text-[var(--ls-t1)]">
                    {s.nombre}
                    {!s.porDefecto.includes(enfoque) && <span className="ml-2 text-[11px] font-normal text-[var(--ls-t4)]">no suele ir en {NOMBRE_ENFOQUE[enfoque].toLowerCase()}</span>}
                  </span>
                  <span className="block text-[12px] leading-[1.45] text-[var(--ls-t3)]">{s.explica}</span>
                  <span className="mt-[2px] block text-[11px] text-[var(--ls-t4)]">En el {tipos.map((t) => TIPOS_CORTOS[t]).join(', ').replace(/, ([^,]*)$/, ' y $1')}</span>
                </span>
              </button>
            )
          })}
        </div>
      </section>
      {enfoque === 'mixto' && <MarcasPropias clienteId={c.amazonClientId} esAdmin={esAdmin} />}
    </div>
  )
}

interface MarcaFila {
  marca: string
  skus: number
  activos: number
  esPropia: boolean
  enCatalogo: boolean
}

/**
 * LAS MARCAS PROPIAS DE UN CLIENTE MIXTO (Raúl, 7 dic 2026: «que pueda elegir de las marcas con las que trabaja cuáles considerar marca privada»).
 * Es la lista de siempre de la plataforma (/api/plataforma/marcas, solo administradores): lo marcado como propio lleva PPC, SEO y ranking en el informe;
 * el resto, Buy Box y stock. Sin ninguna marcada, cuenta como propio lo que se anuncia.
 */
function MarcasPropias({ clienteId, esAdmin }: { clienteId: string; esAdmin: boolean }) {
  const [d, setD] = useState<{ marcas: MarcaFila[]; total: number; sinMarca: number; enriquecido: boolean } | null>(null)
  const [elegidas, setElegidas] = useState<Set<string> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [buscar, setBuscar] = useState('')
  useEffect(() => {
    if (!esAdmin) return
    setD(null)
    setElegidas(null)
    pedir<{ marcas: MarcaFila[]; total: number; sinMarca: number; enriquecido: boolean }>(`/api/plataforma/marcas?clientId=${clienteId}`)
      .then((x) => (setD(x), setElegidas(new Set(x.marcas.filter((m) => m.esPropia).map((m) => m.marca))), setError(null)))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [clienteId, esAdmin])
  const cambiado = d && elegidas ? d.marcas.some((m) => m.esPropia !== elegidas.has(m.marca)) : false
  const guardar = async () => {
    if (!elegidas) return
    setGuardando(true)
    try {
      const r = await pedir<{ mensaje?: string; marcas: MarcaFila[]; total: number; sinMarca: number; enriquecido: boolean }>('/api/plataforma/marcas', { method: 'PATCH', body: JSON.stringify({ clientId: clienteId, marcas: [...elegidas] }) })
      setD(r)
      setElegidas(new Set(r.marcas.filter((m) => m.esPropia).map((m) => m.marca)))
      toast.success(r.mensaje ?? 'Marcas guardadas')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se han podido guardar las marcas')
    } finally {
      setGuardando(false)
    }
  }
  const q = buscar.trim().toLowerCase()
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Tag className="h-[14px] w-[14px] text-[#F26212]" />
        <h3 className="text-[13.5px] font-semibold text-[var(--ls-t1)]">Marcas propias</h3>
      </div>
      <p className="text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">
        Las marcas que son del cliente: sus productos llevan en el informe publicidad, visibilidad y ranking; los demás, Buy Box y stock. Sin ninguna marcada, cuenta como propio lo que se anuncia.
      </p>
      {!esAdmin ? (
        <p className="rounded-[12px] bg-[var(--ls-fondo)] px-3 py-2 text-[12.5px] text-[var(--ls-t3)]">Las marcas propias las elige un administrador.</p>
      ) : error ? (
        <Aviso>{error}</Aviso>
      ) : !d || !elegidas ? (
        <div className="flex items-center gap-2 py-3 text-[12.5px] text-[var(--ls-t3)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Leyendo las marcas del catálogo…
        </div>
      ) : !d.marcas.length ? (
        <p className="rounded-[12px] bg-[var(--ls-fondo)] px-3 py-2 text-[12.5px] text-[var(--ls-t3)]">
          {d.total ? 'El catálogo todavía no tiene las marcas: las rellena el barrido semanal y aparecerán aquí.' : 'Todavía no hay catálogo de este cliente.'}
        </p>
      ) : (
        <>
          {d.marcas.length > 8 && (
            <label className="flex h-9 items-center gap-2 rounded-[11px] border border-[var(--ls-linea)] bg-[var(--ls-fondo)] px-3">
              <Search className="h-[14px] w-[14px] text-[var(--ls-t4)]" />
              <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar marca" className="w-full bg-transparent text-[13px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)]" />
            </label>
          )}
          <div className="max-h-[340px] overflow-y-auto rounded-[14px] border border-[var(--ls-linea)]">
            {d.marcas
              .filter((m) => !q || m.marca.toLowerCase().includes(q))
              .map((m) => {
                const on = elegidas.has(m.marca)
                return (
                  <button
                    key={m.marca}
                    type="button"
                    onClick={() => setElegidas((x) => {
                      const sig = new Set(x ?? [])
                      if (sig.has(m.marca)) sig.delete(m.marca)
                      else sig.add(m.marca)
                      return sig
                    })}
                    aria-pressed={on}
                    className="flex w-full items-center gap-3 border-b border-[var(--ls-linea)] px-3 py-2 text-left last:border-b-0 hover:bg-[var(--ls-fondo)]"
                  >
                    <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[6px] border" style={on ? { background: '#F26212', borderColor: '#F26212', color: '#fff' } : { borderColor: 'var(--ls-linea2)' }}>
                      {on && <Check className="h-3 w-3" strokeWidth={3} />}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--ls-t1)]">{m.marca}</span>
                    <span className="shrink-0 text-[11.5px] text-[var(--ls-t4)]">{m.enCatalogo ? `${m.skus} ref. · ${m.activos} a la venta` : 'ya no está en el catálogo'}</span>
                  </button>
                )
              })}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[12px] text-[var(--ls-t4)]">{elegidas.size === 0 ? 'Ninguna marcada' : `${elegidas.size} ${elegidas.size === 1 ? 'marca propia' : 'marcas propias'}`}</span>
            <Boton className="ml-auto" variante="primario" onClick={guardar} disabled={!cambiado || guardando}>
              {guardando ? 'Guardando…' : 'Guardar marcas'}
            </Boton>
          </div>
        </>
      )}
    </section>
  )
}

function Interruptor({ texto, on, onClick, desactivado }: { texto: string; on: boolean; onClick: () => void; desactivado?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desactivado}
      aria-pressed={on}
      className="inline-flex h-8 items-center gap-[6px] rounded-full border px-3 text-[12.5px] font-medium transition-colors disabled:opacity-40"
      style={on ? { borderColor: 'color-mix(in srgb, #F26212 55%, var(--ls-linea))', background: 'color-mix(in srgb, #F26212 14%, transparent)', color: 'var(--ls-t1)' } : { borderColor: 'var(--ls-linea)', color: 'var(--ls-t3)' }}
    >
      <span className="h-[7px] w-[7px] rounded-full" style={{ background: on ? '#F26212' : 'var(--ls-t4)' }} />
      {texto}
    </button>
  )
}

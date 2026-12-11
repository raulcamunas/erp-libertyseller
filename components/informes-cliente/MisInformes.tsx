'use client'

import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, BookOpenCheck, CalendarDays, ChevronLeft, ChevronRight, Download, Loader2 } from 'lucide-react'
import { Boton, CabeceraDeModulo, Insignia, Segmentado } from '@/components/ui-ls'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { diasDeLaRejilla, planDelAnio, semanaDelAnio } from '@/lib/informes-cliente/calendario'
import { periodoEnTexto, TITULO, type InformeCliente, type TipoInforme } from '@/lib/informes-cliente/tipos'
import type { FichaInforme } from '@/lib/informes-cliente/servidor'
import { InformeConPestanas } from './InformeConPestanas'
import { haceRato, imprimirInforme, NOMBRE_TIPO, pedir, TONO_TIPO } from './comun'

/**
 * «MIS INFORMES»: lo que ve un CLIENTE con su cuenta del ERP (rol 'cliente', migración 375). Sus informes publicados; al abrir uno se ve entero e
 * interactivo, y se descarga en PDF. Qué cuentas ve lo decide Informes Clientes › Accesos de clientes (y el filtro de /api/mis-informes).
 *
 * 11 dic 2026 (Raúl: «un calendario por semanas, interactivo y visual»): arriba el último informe en grande; debajo el CALENDARIO del mes, semana a semana,
 * con cada informe como una barra de su color sobre los días que cubre (el mensual, el mes entero; el quincenal, dos semanas; el semanal, una), y la tira
 * del año con una casilla por semana. Todo se pulsa: la barra abre el informe y la casilla lleva a su mes. Al final, la lista de siempre.
 */
export function MisInformes() {
  const [lista, setLista] = useState<{ informes: FichaInforme[]; clientes: Array<{ id: string; nombre: string }> } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tipo, setTipo] = useState<'todos' | TipoInforme>('todos')
  const [abierto, setAbierto] = useState<{ ficha: FichaInforme; d: InformeCliente | null; url: string } | null>(null)
  const [cargandoUno, setCargandoUno] = useState<string | null>(null)

  useEffect(() => {
    pedir<{ informes: FichaInforme[]; clientes: Array<{ id: string; nombre: string }> }>('/api/mis-informes')
      .then(setLista)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }, [])

  const abrir = async (f: FichaInforme) => {
    setCargandoUno(f.id)
    try {
      const r = await pedir<{ informe?: InformeCliente; antiguo?: boolean; url: string }>(`/api/mis-informes?id=${f.id}`)
      if (r.antiguo) {
        window.open(r.url, '_blank', 'noopener')
        return
      }
      setAbierto({ ficha: f, d: r.informe ?? null, url: r.url })
      window.scrollTo({ top: 0 })
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se ha podido abrir')
    } finally {
      setCargandoUno(null)
    }
  }

  const visibles = useMemo(() => (lista?.informes ?? []).filter((i) => tipo === 'todos' || i.tipo === tipo), [lista, tipo])
  const varias = (lista?.clientes.length ?? 0) > 1

  if (abierto?.d)
    return (
      <div className="mx-auto w-full max-w-[1000px]">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Boton variante="fantasma" icono={ArrowLeft} onClick={() => setAbierto(null)}>
            Mis informes
          </Boton>
          <Boton className="ml-auto" icono={Download} onClick={() => !imprimirInforme('mi-informe', `${abierto.ficha.cliente} · ${TITULO[abierto.ficha.tipo]} ${periodoEnTexto(abierto.ficha.desde, abierto.ficha.hasta)}`) && toast.error('El navegador ha bloqueado la ventana del PDF: permite las ventanas emergentes.')}>
            Descargar PDF
          </Boton>
        </div>
        <div className="rounded-[18px] p-2 sm:p-5" style={{ background: '#E7E2DA' }}>
          {/* «Informe» y «Acciones de marketing desglosadas»; «Descargar PDF» imprime #mi-informe, que es siempre el informe */}
          <InformeConPestanas d={abierto.d} excelHref={`/api/informes-clientes/acciones?id=${abierto.ficha.id}`} idDoc="mi-informe" />
        </div>
      </div>
    )

  const hoy = hoyLocal()
  const ultimo = visibles[0] ?? null

  return (
    <div className="mx-auto w-full max-w-[1080px] pb-10">
      <CabeceraDeModulo icono={BookOpenCheck} titulo="Mis informes" subtitulo="El resumen de cada semana, el informe quincenal y el mensual de tu cuenta de Amazon" acento="marca" />
      {error && <p className="mb-4 text-[13px]" style={{ color: COLOR_ESTADO.rojo }}>{error}</p>}
      {!lista ? (
        <div className="flex items-center gap-2 py-16 text-[13px] text-[var(--ls-t3)]">
          <Loader2 className="h-4 w-4 animate-spin" /> Cargando tus informes…
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {lista.informes.length > 0 && (
            <Segmentado
              etiqueta="Tipo de informe"
              tamano="sm"
              valor={tipo}
              onCambio={setTipo}
              opciones={[
                { id: 'todos', texto: 'Todos', cuenta: lista.informes.length },
                { id: 'mensual', texto: 'Mensuales', cuenta: lista.informes.filter((i) => i.tipo === 'mensual').length },
                { id: 'quincenal', texto: 'Quincenales', cuenta: lista.informes.filter((i) => i.tipo === 'quincenal').length },
                { id: 'semanal', texto: 'Semanales', cuenta: lista.informes.filter((i) => i.tipo === 'semanal').length },
              ]}
            />
          )}

          {ultimo ? (
            <Destacado f={ultimo} varias={varias} cargando={cargandoUno === ultimo.id} onAbrir={() => void abrir(ultimo)} />
          ) : (
            <div className="relative overflow-hidden rounded-[22px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-6 py-8 text-center">
              <span aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-[240px] w-[240px] -translate-x-1/2 rounded-full blur-[70px]" style={{ background: 'radial-gradient(circle, rgba(242,98,18,0.28), transparent 70%)' }} />
              <span className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-[15px]" style={{ background: 'color-mix(in srgb, #F26212 16%, transparent)', color: '#F26212' }}>
                <BookOpenCheck className="h-6 w-6" />
              </span>
              <p className="relative mt-3 text-[16px] font-semibold text-[var(--ls-t1)]">{lista.informes.length ? 'Ninguno de ese tipo todavía' : 'Todavía no tienes informes'}</p>
              <p className="relative mt-1 text-[13px] text-[var(--ls-t3)]">{lista.informes.length ? 'Prueba con otro tipo.' : 'En cuanto tu gestor publique el primero, aparecerá aquí y en el calendario.'}</p>
            </div>
          )}

          <Calendario informes={visibles} hoy={hoy} varias={varias} cargandoUno={cargandoUno} onAbrir={(f) => void abrir(f)} />

          {visibles.length > 0 && (
            <div>
              <h2 className="mb-2 px-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ls-t4)]">Todos tus informes</h2>
              <div className="overflow-hidden rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
                {visibles.map((i) => (
                  <button key={i.id} type="button" onClick={() => void abrir(i)} className="flex w-full items-center gap-3 border-b border-[var(--ls-linea)] px-4 py-3.5 text-left transition-colors last:border-b-0 hover:bg-[var(--ls-sup2)]">
                    <span className="h-9 w-[3px] shrink-0 rounded-full" style={{ background: COLOR_ESTADO[TONO_TIPO[i.tipo]] }} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[14px] font-semibold text-[var(--ls-t1)]">{TITULO[i.tipo]}</span>
                      <span className="block text-[12.5px] text-[var(--ls-t3)]">
                        {varias ? `${i.cliente} · ` : ''}
                        {periodoEnTexto(i.desde, i.hasta).replace(/^./, (x) => x.toUpperCase())} · publicado {haceRato(i.publicadoAt)}
                      </span>
                    </span>
                    <Insignia tono={TONO_TIPO[i.tipo]}>{NOMBRE_TIPO[i.tipo]}</Insignia>
                    {cargandoUno === i.id ? <Loader2 className="h-4 w-4 animate-spin text-[var(--ls-t4)]" /> : <ChevronRight className="h-4 w-4 text-[var(--ls-t4)]" />}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Fechas                                                               */
/* ------------------------------------------------------------------ */

const DIA = 86_400_000
const masDias = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DIA).toISOString().slice(0, 10)
const lunesDe = (d: string) => masDias(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7))
/** Hoy en la hora del cliente (AAAA-MM-DD) */
function hoyLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const corta = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '')
const nombreMes = (mes: string, conAnio = true) =>
  new Date(`${mes}-15T12:00:00Z`).toLocaleDateString('es-ES', { month: 'long', ...(conAnio ? { year: 'numeric' } : {}), timeZone: 'UTC' })
const otroMes = (mes: string, n: number) => {
  const [a, m] = mes.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1 + n, 15))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
/** El nombre corto del periodo de un informe: «noviembre» (mensual) o «1–7 dic» */
const etiquetaDe = (f: FichaInforme) =>
  f.tipo === 'mensual' && f.desde.slice(8) === '01' && f.desde.slice(0, 7) === f.hasta.slice(0, 7)
    ? nombreMes(f.desde.slice(0, 7), false)
    : f.desde.slice(0, 7) === f.hasta.slice(0, 7)
      ? `${Number(f.desde.slice(8))}–${corta(f.hasta)}`
      : `${corta(f.desde)} – ${corta(f.hasta)}`
const ORDEN_TIPO: Record<TipoInforme, number> = { mensual: 0, quincenal: 1, semanal: 2 }
const DIAS_SEMANA = ['L', 'M', 'X', 'J', 'V', 'S', 'D']

/* ------------------------------------------------------------------ */
/* El último informe, en grande                                         */
/* ------------------------------------------------------------------ */

function Destacado({ f, varias, cargando, onAbrir }: { f: FichaInforme; varias: boolean; cargando: boolean; onAbrir: () => void }) {
  const c = COLOR_ESTADO[TONO_TIPO[f.tipo]]
  return (
    <button
      type="button"
      onClick={onAbrir}
      className="group relative flex w-full flex-col gap-5 overflow-hidden rounded-[22px] border p-6 text-left transition-all duration-300 hover:-translate-y-[2px] sm:flex-row sm:items-center sm:p-7"
      style={{ borderColor: `color-mix(in srgb, ${c} 30%, var(--ls-linea))`, background: `linear-gradient(140deg, color-mix(in srgb, ${c} 18%, var(--ls-sup)) 0%, var(--ls-sup) 60%)` }}
    >
      <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[22px] opacity-0 transition-opacity duration-300 group-hover:opacity-100" style={{ boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 60%, transparent), 0 24px 60px -30px ${c}` }} />
      <BookOpenCheck aria-hidden className="pointer-events-none absolute -bottom-10 -right-6 h-[180px] w-[180px] opacity-[0.07] transition-transform duration-500 group-hover:-rotate-6" style={{ color: c }} strokeWidth={1.3} />
      <span className="relative flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-[18px] leading-none" style={{ background: `color-mix(in srgb, ${c} 18%, transparent)`, color: c, boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 35%, transparent)` }}>
        <span className="text-[10px] font-semibold uppercase tracking-[0.1em]">Sem</span>
        <span className="mt-1 text-[24px] font-bold tabular-nums">{semanaDelAnio(f.hasta)}</span>
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: c }}>
          Tu último informe
        </span>
        <span className="mt-1 block text-[22px] font-semibold tracking-[-0.02em] text-[var(--ls-t1)] sm:text-[24px]">{TITULO[f.tipo]}</span>
        <span className="mt-0.5 block text-[13.5px] text-[var(--ls-t3)]">
          {varias ? `${f.cliente} · ` : ''}
          {periodoEnTexto(f.desde, f.hasta).replace(/^./, (x) => x.toUpperCase())} · publicado {haceRato(f.publicadoAt)}
        </span>
      </span>
      <span className="relative inline-flex h-11 shrink-0 items-center gap-2 self-start rounded-[13px] px-5 text-[14px] font-semibold text-[#0E0E0E] shadow-[0_8px_24px_-10px_rgba(0,0,0,0.6)] transition-transform group-hover:scale-[1.03] sm:self-center" style={{ background: c }}>
        {cargando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
        Abrir el informe <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </span>
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* El calendario: el mes semana a semana y la tira del año              */
/* ------------------------------------------------------------------ */

function Calendario({ informes, hoy, varias, cargandoUno, onAbrir }: { informes: FichaInforme[]; hoy: string; varias: boolean; cargandoUno: string | null; onAbrir: (f: FichaInforme) => void }) {
  // Se abre en el mes del último informe (o en el de hoy, si no hay ninguno)
  const [mes, setMes] = useState(() => (informes[0]?.hasta ?? hoy).slice(0, 7))
  const dias = diasDeLaRejilla(mes)
  const semanas = Array.from({ length: dias.length / 7 }, (_, i) => dias.slice(i * 7, i * 7 + 7))
  const mesDeHoy = hoy.slice(0, 7)

  return (
    <div className="overflow-hidden rounded-[22px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
      {/* Cabecera: el mes y las flechas */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--ls-linea)] px-4 py-3 sm:px-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-[10px]" style={{ background: 'color-mix(in srgb, #F26212 15%, transparent)', color: '#F26212' }}>
          <CalendarDays className="h-[17px] w-[17px]" />
        </span>
        <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[var(--ls-t1)]">{nombreMes(mes).replace(/^./, (x) => x.toUpperCase())}</h2>
        <div className="ml-auto flex items-center gap-1">
          {mes !== mesDeHoy && (
            <button type="button" onClick={() => setMes(mesDeHoy)} className="mr-1 h-8 rounded-[9px] border border-[var(--ls-linea)] px-3 text-[12.5px] font-medium text-[var(--ls-t2)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]">
              Hoy
            </button>
          )}
          <button type="button" onClick={() => setMes(otroMes(mes, -1))} aria-label="Mes anterior" className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button type="button" onClick={() => setMes(otroMes(mes, 1))} aria-label="Mes siguiente" className="flex h-8 w-8 items-center justify-center rounded-[9px] text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Los días de la semana */}
      <div className="grid grid-cols-[52px_repeat(7,minmax(0,1fr))] border-b border-[var(--ls-linea)] px-2 py-2 sm:grid-cols-[64px_repeat(7,minmax(0,1fr))] sm:px-3">
        <span className="text-center text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--ls-t4)]">Sem</span>
        {DIAS_SEMANA.map((d, i) => (
          <span key={d} className={`text-center text-[11px] font-semibold ${i >= 5 ? 'text-[var(--ls-t4)]' : 'text-[var(--ls-t3)]'}`}>
            {d}
          </span>
        ))}
      </div>

      {/* Cada semana: sus días y, debajo, una barra por informe sobre los días que cubre */}
      <div className="px-2 pb-2 sm:px-3">
        {semanas.map((s) => {
          const ini = s[0]
          const fin = s[6]
          const esta = hoy >= ini && hoy <= fin
          // Cada informe, recortado a esta semana; los del mismo tipo que no se pisan comparten línea (el mensual de octubre y el de noviembre)
          const lineas: Array<{ tipo: TipoInforme; hasta: number }> = []
          const barras = informes
            .filter((f) => f.desde <= fin && f.hasta >= ini)
            .sort((a, b) => ORDEN_TIPO[a.tipo] - ORDEN_TIPO[b.tipo] || a.desde.localeCompare(b.desde) || a.cliente.localeCompare(b.cliente, 'es'))
            .map((f) => {
              const a = s.indexOf(f.desde > ini ? f.desde : ini)
              const b = s.indexOf(f.hasta < fin ? f.hasta : fin)
              let fila = lineas.findIndex((l) => l.tipo === f.tipo && l.hasta < a)
              if (fila < 0) fila = lineas.push({ tipo: f.tipo, hasta: b }) - 1
              else lineas[fila].hasta = b
              return { f, a, b, fila }
            })
          return (
            <div key={ini} className={`grid grid-cols-[52px_repeat(7,minmax(0,1fr))] gap-y-1 border-b border-[var(--ls-linea)] py-2 last:border-b-0 sm:grid-cols-[64px_repeat(7,minmax(0,1fr))] ${esta ? 'rounded-[14px] bg-[color-mix(in_srgb,#F26212_6%,transparent)]' : ''}`}>
              <span className="row-span-full flex flex-col items-center justify-start pt-1">
                <span className={`rounded-full px-2 py-[2px] text-[11px] font-bold tabular-nums ${esta ? 'bg-[#F26212] text-white' : 'bg-[var(--ls-sup2)] text-[var(--ls-t3)]'}`}>{semanaDelAnio(ini)}</span>
              </span>
              {s.map((d, i) => {
                const fuera = d.slice(0, 7) !== mes
                const esHoy = d === hoy
                return (
                  <span key={d} style={{ gridColumn: i + 2, gridRow: 1 }} className="flex justify-center">
                    <span
                      className={`flex h-7 w-7 items-center justify-center rounded-full text-[12.5px] tabular-nums ${
                        esHoy ? 'bg-[#F26212] font-bold text-white shadow-[0_0_0_4px_color-mix(in_srgb,#F26212_22%,transparent)]' : fuera ? 'text-[var(--ls-t4)] opacity-50' : i >= 5 ? 'text-[var(--ls-t3)]' : 'text-[var(--ls-t1)]'
                      }`}
                    >
                      {Number(d.slice(8))}
                    </span>
                  </span>
                )
              })}
              {barras.map(({ f, a, b, fila }) => {
                const c = COLOR_ESTADO[TONO_TIPO[f.tipo]]
                const empieza = f.desde >= ini
                const acaba = f.hasta <= fin
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => onAbrir(f)}
                    title={`${TITULO[f.tipo]} · ${periodoEnTexto(f.desde, f.hasta)}${varias ? ` · ${f.cliente}` : ''}`}
                    style={{
                      gridColumn: `${a + 2} / ${b + 3}`,
                      gridRow: fila + 2,
                      background: `linear-gradient(90deg, color-mix(in srgb, ${c} 30%, var(--ls-sup)) 0%, color-mix(in srgb, ${c} 18%, var(--ls-sup)) 100%)`,
                      boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${c} 45%, transparent)`,
                      borderRadius: `${empieza ? 9 : 3}px ${acaba ? 9 : 3}px ${acaba ? 9 : 3}px ${empieza ? 9 : 3}px`,
                    }}
                    className="group mx-[3px] flex h-[26px] min-w-0 items-center gap-1.5 px-2 text-left transition-all hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F26212]/70"
                  >
                    {cargandoUno === f.id ? <Loader2 className="h-3 w-3 shrink-0 animate-spin" style={{ color: c }} /> : <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c }} />}
                    <span className={`truncate text-[11.5px] font-semibold text-[var(--ls-t1)] ${b > a ? '' : 'hidden sm:inline'}`}>
                      {NOMBRE_TIPO[f.tipo]}
                      {/* En un trozo de un solo día no cabe más que el tipo */}
                      {b > a && (
                        <span className="font-normal text-[var(--ls-t2)]">
                          {' '}
                          · {etiquetaDe(f)}
                          {varias ? ` · ${f.cliente}` : ''}
                        </span>
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>

      {/* La leyenda */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[var(--ls-linea)] px-4 py-2.5 sm:px-5">
        {(['semanal', 'quincenal', 'mensual'] as const).map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--ls-t3)]">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: COLOR_ESTADO[TONO_TIPO[t]] }} />
            {NOMBRE_TIPO[t]}
          </span>
        ))}
        <span className="ml-auto text-[11.5px] text-[var(--ls-t4)]">Pulsa una barra para abrir el informe</span>
      </div>

      <TiraDelAnio anio={Number(mes.slice(0, 4))} informes={informes} hoy={hoy} mes={mes} onMes={setMes} />
    </div>
  )
}

/** Una casilla por semana del año: del color del informe que salió esa semana (el lunes siguiente a su último día). Pulsarla lleva a su mes */
function TiraDelAnio({ anio, informes, hoy, mes, onMes }: { anio: number; informes: FichaInforme[]; hoy: string; mes: string; onMes: (m: string) => void }) {
  const plan = planDelAnio(anio)
  const porLunes = new Map<string, FichaInforme>()
  for (const f of [...informes].sort((a, b) => ORDEN_TIPO[b.tipo] - ORDEN_TIPO[a.tipo])) porLunes.set(lunesDe(masDias(f.hasta, 1)), f)
  const lunesDeHoy = lunesDe(hoy)
  return (
    <div className="border-t border-[var(--ls-linea)] px-4 pb-4 pt-3 sm:px-5">
      <div className="mb-2 flex items-baseline gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--ls-t4)]">Tu {anio}, semana a semana</span>
        <span className="text-[11px] text-[var(--ls-t4)]">{[...porLunes.keys()].filter((l) => l.startsWith(String(anio))).length} informes</span>
      </div>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${plan.length}, minmax(0, 1fr))` }}>
        {plan.map((p) => {
          const f = porLunes.get(p.lunes)
          const c = f ? COLOR_ESTADO[TONO_TIPO[f.tipo]] : null
          const delMes = p.lunes.slice(0, 7) === mes || masDias(p.lunes, 6).slice(0, 7) === mes
          const actual = p.lunes === lunesDeHoy
          return (
            <button
              key={p.lunes}
              type="button"
              onClick={() => onMes((f ? f.hasta : p.lunes).slice(0, 7))}
              title={`Semana ${p.semana} · ${corta(p.lunes)}${f ? ` · ${TITULO[f.tipo]} ${periodoEnTexto(f.desde, f.hasta)}` : ''}`}
              className="h-6 rounded-[4px] transition-transform hover:scale-y-125"
              style={{
                background: c ?? 'var(--ls-sup2)',
                opacity: c ? 1 : delMes ? 0.9 : 0.55,
                boxShadow: actual ? '0 0 0 2px #F26212' : delMes ? 'inset 0 0 0 1px color-mix(in srgb, var(--ls-t3) 45%, transparent)' : undefined,
              }}
            />
          )
        })}
      </div>
      <div className="mt-1.5 grid text-[10px] text-[var(--ls-t4)]" style={{ gridTemplateColumns: `repeat(${plan.length}, minmax(0, 1fr))` }}>
        {plan.map((p, i) => (
          <span key={p.lunes} className="overflow-visible whitespace-nowrap capitalize">
            {/* El mes de cada semana es el de su jueves (la primera semana del año puede empezar en diciembre) */}
            {i === 0 || masDias(p.lunes, 3).slice(5, 7) !== masDias(plan[i - 1].lunes, 3).slice(5, 7) ? nombreMes(masDias(p.lunes, 3).slice(0, 7), false).slice(0, 3) : ''}
          </span>
        ))}
      </div>
    </div>
  )
}

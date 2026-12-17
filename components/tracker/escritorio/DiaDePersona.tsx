'use client'

import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { AppWindow, Camera, ChevronDown, Clock3, Coffee, Globe2, ImageOff, Laptop, Mouse, Keyboard } from 'lucide-react'
import { Avatar } from '@/components/ui-ls'
import { haceCuanto, mezcla } from '@/components/ui-ls/utilidades'
import { horaDeMs } from '@/lib/actividad/dia'
import type { RespuestaPersona } from '@/lib/tracker/lectura'
import { TRAMO_MS, type TramoDeDiez } from '@/lib/tracker/panel'
import { ACENTO, AnilloActividad, BarraActividad, BotonCerrarSesion, CAJA, colorActividad, Dato, dur, FONDO_CAJA, PildoraEstado, Titulo } from './piezas'
import { VisorDeCapturas } from './VisorDeCapturas'

/**
 * TRACKER · EL DÍA DE UNA PERSONA: cuánto trabajó y con qué actividad, la línea del día en tramos de 10 minutos, las
 * capturas de cada tramo (pulsar = en grande), los programas y webs con su tiempo, los ratos sin tocar el ordenador y
 * sus ordenadores.
 */

const HORA = 3_600_000
const entra = (i: number) => ({
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.45, delay: Math.min(i, 8) * 0.05, ease: [0.22, 1, 0.36, 1] as const },
})

/** El inicio de la hora (en la zona) que contiene ese instante. Vale para zonas de horas enteras (Colombia, España, Dubái) */
function inicioDeHora(ms: number, zona: string): number {
  const [, mm] = horaDeMs(ms, zona).split(':').map(Number)
  return Math.floor(ms / 60_000) * 60_000 - mm * 60_000
}

export function DiaDePersona({
  datos,
  zona,
  esHoy,
  esAdmin,
  onCerrarEquipo,
}: {
  datos: RespuestaPersona
  zona: string
  esHoy: boolean
  esAdmin: boolean
  onCerrarEquipo: (id: string) => Promise<void>
}) {
  const [visor, setVisor] = useState<number | null>(null)
  const { resumen, presencia, persona } = datos
  const capturas = datos.capturas
  const indiceDe = useMemo(() => new Map(capturas.map((c, i) => [c.id, i])), [capturas])

  const ahoraDelante = presencia.dominio ?? presencia.app
  const horario = resumen.primeroMs ? `${horaDeMs(resumen.primeroMs, zona)} – ${horaDeMs(resumen.ultimoMs ?? resumen.primeroMs, zona)}` : '—'
  const sumaEntrada = resumen.tecladoSeg + resumen.ratonSeg

  return (
    <div className="space-y-4">
      <motion.section {...entra(0)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
        <div aria-hidden className="pointer-events-none absolute -left-20 -top-24 h-64 w-64 rounded-full blur-3xl" style={{ background: mezcla(ACENTO, 14) }} />
        <div className="relative flex flex-wrap items-center gap-5">
          <Avatar nombre={persona.nombre} tamano={56} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-[22px] font-semibold tracking-[-0.02em] text-[var(--ls-t1)]">{persona.nombre}</h2>
              {esHoy && <PildoraEstado estado={presencia.estado} />}
            </div>
            <p className="mt-0.5 truncate text-[13px] text-[var(--ls-t3)]">
              {esHoy && (presencia.estado === 'trabajando' || presencia.estado === 'inactivo') && ahoraDelante ? (
                <>
                  Ahora en <b className="font-semibold text-[var(--ls-t2)]">{ahoraDelante}</b>
                  {presencia.titulo ? ` · ${presencia.titulo}` : ''}
                </>
              ) : presencia.ultimoContactoMs ? (
                `Última señal de la app ${haceCuanto(presencia.ultimoContactoMs, datos.ahora)}${presencia.equipo ? ` · ${presencia.equipo}` : ''}`
              ) : (
                persona.email
              )}
            </p>
          </div>
          <AnilloActividad pct={resumen.pct} lado={104} grosor={9} etiqueta="actividad" />
        </div>
        <div className="relative mt-5 grid grid-cols-2 gap-2.5 md:grid-cols-5">
          <Dato etiqueta="Trabajado" valor={dur(resumen.trabajadoSeg)} nota={`${dur(resumen.conectadoSeg)} con el contador en marcha`} />
          <Dato etiqueta="Inactivo" valor={dur(resumen.inactivoSeg)} nota={`${datos.inactividad.length} ${datos.inactividad.length === 1 ? 'rato' : 'ratos'} sin tocar nada`} color={resumen.inactivoSeg >= 1800 ? 'var(--ls-e-ambar)' : undefined} />
          <Dato etiqueta="Horario" valor={horario} nota="primera y última señal" />
          <Dato etiqueta="Capturas" valor={capturas.length} nota={capturas.length > 0 ? `última a las ${horaDeMs(capturas[capturas.length - 1].ms, zona)}` : 'ninguna'} />
          <Dato
            etiqueta="Teclado · ratón"
            valor={sumaEntrada > 0 ? `${Math.round((100 * resumen.tecladoSeg) / sumaEntrada)} · ${Math.round((100 * resumen.ratonSeg) / sumaEntrada)} %` : '—'}
            nota={
              <span className="inline-flex items-center gap-1">
                <Keyboard className="h-3 w-3" /> {dur(resumen.tecladoSeg)} <Mouse className="ml-1 h-3 w-3" /> {dur(resumen.ratonSeg)}
              </span>
            }
          />
        </div>
      </motion.section>

      {resumen.primeroMs === null && capturas.length === 0 ? (
        <section className={`${CAJA} flex flex-col items-center gap-2 px-6 py-12 text-center`} style={FONDO_CAJA}>
          <Coffee className="h-8 w-8 text-[var(--ls-t4)]" />
          <p className="text-[15px] font-semibold text-[var(--ls-t1)]">Sin horas {esHoy ? 'todavía hoy' : 'ese día'}</p>
          <p className="max-w-md text-[13px] text-[var(--ls-t3)]">El contador de la app no ha estado en marcha. En cuanto pulse «Empezar», aquí salen sus minutos y sus capturas.</p>
        </section>
      ) : (
        <>
          <motion.section {...entra(1)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
            <Titulo icono={Clock3} sub="Cada barra son 10 minutos: más verde, más actividad; ámbar, inactivo. Los puntos son capturas.">
              La línea del día
            </Titulo>
            <LineaDelDia tramos={datos.tramos} capturas={capturas.map((c) => c.ms)} zona={zona} ahora={datos.ahora} />
          </motion.section>

          <motion.section {...entra(2)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
            <Titulo icono={Camera} sub={capturas.length > 0 ? 'Pulsa una para verla en grande (← y → para pasar)' : 'No hay capturas ese día'}>
              Capturas cada 10 minutos
            </Titulo>
            <CapturasPorHora tramos={datos.tramos} zona={zona} ahora={datos.ahora} onAbrir={(id) => setVisor(indiceDe.get(id) ?? null)} />
          </motion.section>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <motion.section {...entra(3)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
              <Titulo icono={AppWindow} sub="Tiempo con cada programa o web delante (sin contar los ratos inactivos)">
                Programas y webs
              </Titulo>
              <ProgramasYWebs usos={datos.usos} />
            </motion.section>

            <div className="space-y-4">
              <motion.section {...entra(4)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
                <Titulo icono={Coffee} sub="Ratos sin tocar teclado ni ratón más largos que el aviso">
                  Inactividad
                </Titulo>
                {datos.inactividad.length === 0 ? (
                  <p className="mt-3 text-[13px] text-[var(--ls-t3)]">Ningún rato inactivo.</p>
                ) : (
                  <ul className="mt-3 space-y-1.5">
                    {datos.inactividad.map((p) => (
                      <li key={p.desdeMs} className="flex items-center justify-between gap-3 rounded-[10px] bg-[var(--ls-sup2)] px-3 py-2 text-[13px]">
                        <span className="tabular-nums text-[var(--ls-t2)]">
                          {horaDeMs(p.desdeMs, zona)} → {horaDeMs(p.hastaMs, zona)}
                        </span>
                        <span className="font-semibold tabular-nums" style={{ color: p.segundos >= 1800 ? 'var(--ls-e-ambar)' : 'var(--ls-t1)' }}>
                          {dur(p.segundos)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </motion.section>

              <motion.section {...entra(5)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
                <Titulo icono={Laptop} sub="Donde ha entrado con su cuenta">
                  Ordenadores
                </Titulo>
                <ul className="mt-3 space-y-1.5">
                  {datos.equipos.length === 0 && <li className="text-[13px] text-[var(--ls-t3)]">Nunca ha entrado en la app.</li>}
                  {datos.equipos.map((e) => (
                    <li key={e.id} className="flex min-w-0 items-center gap-3 rounded-[10px] bg-[var(--ls-sup2)] px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-[var(--ls-t1)]">
                          {e.nombre_equipo ?? 'Ordenador'}
                          {e.version_app ? <span className="font-normal text-[var(--ls-t4)]"> · v{e.version_app}</span> : null}
                        </p>
                        <p className="truncate text-[11.5px] text-[var(--ls-t3)]">
                          {e.revocado_at ? `Sesión cerrada ${haceCuanto(e.revocado_at, datos.ahora)}` : e.ultimo_contacto_at ? `Última señal ${haceCuanto(e.ultimo_contacto_at, datos.ahora)}` : 'Sin señal'}
                        </p>
                      </div>
                      {esAdmin && !e.revocado_at && <BotonCerrarSesion onCerrar={() => onCerrarEquipo(e.id)} />}
                    </li>
                  ))}
                </ul>
              </motion.section>
            </div>
          </div>
        </>
      )}

      {visor !== null && <VisorDeCapturas capturas={capturas} indice={visor} zona={zona} nombre={persona.nombre} onCambio={setVisor} onCerrar={() => setVisor(null)} />}
    </div>
  )
}

/** El color de un tramo de 10 minutos en la línea del día */
function colorDeTramo(t: TramoDeDiez | undefined): string {
  if (!t || t.conectadoSeg === 0) return 'transparent'
  if (t.inactivoSeg > t.trabajadoSeg) return mezcla('var(--ls-e-ambar)', 70)
  const p = t.pct ?? 0
  return mezcla('var(--ls-e-verde)', Math.round(28 + (72 * p) / 100))
}

function LineaDelDia({ tramos, capturas, zona, ahora }: { tramos: TramoDeDiez[]; capturas: number[]; zona: string; ahora: number }) {
  const conDatos = tramos.filter((t) => t.conectadoSeg > 0 || t.capturas.length > 0)
  if (conDatos.length === 0) return <p className="mt-3 text-[13px] text-[var(--ls-t3)]">Sin minutos ese día.</p>
  let inicio = inicioDeHora(conDatos[0].inicioMs, zona)
  let fin = inicioDeHora(conDatos[conDatos.length - 1].inicioMs, zona) + HORA
  // Como mínimo 6 horas, para que un día corto no salga con barras gordísimas
  if (fin - inicio < 6 * HORA) fin = inicio + 6 * HORA
  if (inicio > fin) inicio = fin - 6 * HORA
  const total = fin - inicio
  const porInicio = new Map(tramos.map((t) => [t.inicioMs, t]))
  const celdas: Array<{ ms: number; t: TramoDeDiez | undefined }> = []
  for (let ms = inicio; ms < fin; ms += TRAMO_MS) celdas.push({ ms, t: porInicio.get(ms) })
  const horas: number[] = []
  const paso = total > 12 * HORA ? 2 * HORA : HORA
  for (let ms = inicio; ms <= fin; ms += paso) horas.push(ms)

  return (
    <div className="mt-4">
      <div className="relative h-3">
        {capturas.map((ms) => (
          <span key={ms} className="absolute top-0.5 h-2 w-2 -translate-x-1/2 rounded-full" style={{ left: `${((ms - inicio) / total) * 100}%`, background: ACENTO, boxShadow: `0 0 0 2px var(--ls-sup)` }} />
        ))}
      </div>
      <div className="flex h-12 w-full overflow-hidden rounded-[10px] bg-[var(--ls-sup2)]">
        {celdas.map(({ ms, t }) => (
          <div
            key={ms}
            className="h-full flex-1 border-r border-[var(--ls-sup)] last:border-r-0"
            // Lo que aún no ha pasado (hoy), rayado tenue: no es «contador parado», es que todavía no ha llegado
            style={{ background: ms > ahora ? 'repeating-linear-gradient(135deg, transparent 0 4px, var(--ls-sup3) 4px 5px)' : colorDeTramo(t) }}
            title={
              t && t.conectadoSeg > 0
                ? `${horaDeMs(ms, zona)} · ${dur(t.trabajadoSeg)} trabajado · ${t.pct == null ? 'sin actividad' : `${t.pct} % de actividad`}${t.inactivoSeg > 0 ? ` · ${dur(t.inactivoSeg)} inactivo` : ''}${t.principal ? ` · ${t.principal}` : ''}`
                : ms > ahora
                  ? `${horaDeMs(ms, zona)} · todavía no`
                  : `${horaDeMs(ms, zona)} · sin el contador en marcha`
            }
          />
        ))}
      </div>
      <div className="relative mt-1.5 h-4">
        {horas.map((ms) => (
          <span key={ms} className="absolute -translate-x-1/2 text-[10.5px] tabular-nums text-[var(--ls-t4)] first:translate-x-0 last:-translate-x-full" style={{ left: `${((ms - inicio) / total) * 100}%` }}>
            {horaDeMs(ms, zona)}
          </span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-4 text-[11.5px] text-[var(--ls-t3)]">
        <Leyenda color={mezcla('var(--ls-e-verde)', 95)} texto="Mucha actividad" />
        <Leyenda color={mezcla('var(--ls-e-verde)', 40)} texto="Poca actividad" />
        <Leyenda color={mezcla('var(--ls-e-ambar)', 70)} texto="Inactivo" />
        <Leyenda color="var(--ls-sup2)" texto="Contador parado" borde />
      </div>
    </div>
  )
}

function Leyenda({ color, texto, borde = false }: { color: string; texto: string; borde?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: color, boxShadow: borde ? 'inset 0 0 0 1px var(--ls-linea)' : undefined }} />
      {texto}
    </span>
  )
}

function CapturasPorHora({ tramos, zona, ahora, onAbrir }: { tramos: TramoDeDiez[]; zona: string; ahora: number; onAbrir: (id: string) => void }) {
  const horas = useMemo(() => {
    const m = new Map<number, Map<number, TramoDeDiez>>()
    for (const t of tramos) {
      if (t.conectadoSeg === 0 && t.capturas.length === 0) continue
      const h = inicioDeHora(t.inicioMs, zona)
      if (!m.has(h)) m.set(h, new Map())
      m.get(h)!.set(Math.round((t.inicioMs - h) / TRAMO_MS), t)
    }
    return [...m.entries()].sort((a, b) => a[0] - b[0])
  }, [tramos, zona])

  if (horas.length === 0) return null
  return (
    <div className="mt-4 space-y-4">
      {horas.map(([h, porPosicion]) => (
        <div key={h} className="grid grid-cols-[52px_minmax(0,1fr)] gap-3">
          <p className="pt-1 text-[13px] font-semibold tabular-nums text-[var(--ls-t2)]">{horaDeMs(h, zona)}</p>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {[0, 1, 2, 3, 4, 5].map((pos) => {
              const t = porPosicion.get(pos)
              const ms = h + pos * TRAMO_MS
              // El tramo en curso sin nada todavía y los que vienen: hueco vacío (no son «parado»)
              if (ms + TRAMO_MS > ahora && !t) return <div key={pos} />
              return <CeldaDeTramo key={pos} t={t} etiqueta={`${horaDeMs(ms, zona)} – ${horaDeMs(ms + TRAMO_MS, zona)}`} onAbrir={onAbrir} />
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

function CeldaDeTramo({ t, etiqueta, onAbrir }: { t: TramoDeDiez | undefined; etiqueta: string; onAbrir: (id: string) => void }) {
  if (!t || (t.conectadoSeg === 0 && t.capturas.length === 0)) {
    return (
      <div className="flex aspect-[16/12] flex-col items-center justify-center rounded-[12px] border border-dashed border-[var(--ls-linea)] text-[11px] text-[var(--ls-t4)]">
        <span className="tabular-nums">{etiqueta.split(' – ')[0]}</span>
        <span>parado</span>
      </div>
    )
  }
  const captura = t.capturas[0]
  const inactivo = t.inactivoSeg > t.trabajadoSeg
  return (
    <div className="min-w-0 overflow-hidden rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)]">
      {captura ? (
        <button type="button" onClick={() => onAbrir(captura.id)} className="group relative block aspect-video w-full overflow-hidden bg-[var(--ls-sup3)]" title="Ver en grande">
          {captura.mini ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={captura.mini} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
          ) : (
            <ImageOff className="m-auto h-5 w-5 text-[var(--ls-t4)]" />
          )}
          {t.capturas.length > 1 && <span className="absolute right-1.5 top-1.5 rounded-full bg-black/60 px-1.5 text-[10px] font-semibold text-white">+{t.capturas.length - 1}</span>}
        </button>
      ) : (
        <div className="flex aspect-video w-full items-center justify-center text-[10.5px]" style={{ background: inactivo ? mezcla('var(--ls-e-ambar)', 14) : 'var(--ls-sup3)', color: inactivo ? 'var(--ls-e-ambar)' : 'var(--ls-t4)' }}>
          {inactivo ? 'Inactivo' : 'Sin captura'}
        </div>
      )}
      <div className="space-y-1 px-2 py-1.5">
        <div className="flex items-center justify-between gap-1 text-[11px]">
          <span className="tabular-nums text-[var(--ls-t3)]">{etiqueta.split(' – ')[0]}</span>
          <span className="font-semibold tabular-nums" style={{ color: colorActividad(t.pct) }}>
            {t.pct == null ? '—' : `${t.pct} %`}
          </span>
        </div>
        <BarraActividad pct={t.pct} alto={3} />
        <p className="truncate text-[10.5px] text-[var(--ls-t4)]" title={t.principal ?? undefined}>
          {t.principal ?? (inactivo ? 'Sin tocar nada' : '—')}
        </p>
      </div>
    </div>
  )
}

function ProgramasYWebs({ usos }: { usos: RespuestaPersona['usos'] }) {
  const [todos, setTodos] = useState(false)
  const [abierto, setAbierto] = useState<string | null>(null)
  const total = usos.reduce((s, u) => s + u.segundos, 0)
  if (usos.length === 0) return <p className="mt-3 text-[13px] text-[var(--ls-t3)]">Sin programas ni webs ese día.</p>
  const lista = todos ? usos : usos.slice(0, 12)
  const max = usos[0]?.segundos ?? 1
  return (
    <div className="mt-3">
      <ul className="space-y-1">
        {lista.map((u) => {
          const Icono = u.esWeb ? Globe2 : AppWindow
          const abiertoEste = abierto === u.clave
          return (
            <li key={u.clave} className="rounded-[12px] transition-colors hover:bg-[var(--ls-sup2)]">
              <button type="button" onClick={() => setAbierto(abiertoEste ? null : u.clave)} className="flex w-full min-w-0 items-center gap-3 px-2.5 py-2 text-left">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px]" style={{ background: mezcla(u.esWeb ? 'var(--ls-mod-seo)' : ACENTO, 14), color: u.esWeb ? 'var(--ls-mod-seo)' : ACENTO }}>
                  <Icono className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="truncate text-[13px] font-semibold text-[var(--ls-t1)]">
                      {u.nombre}
                      {u.esWeb && <span className="font-normal text-[var(--ls-t4)]"> · {u.app}</span>}
                    </p>
                    <p className="shrink-0 text-[12.5px] font-semibold tabular-nums text-[var(--ls-t1)]">
                      {dur(u.segundos)}
                      <span className="ml-1.5 font-normal text-[var(--ls-t4)]">{total > 0 ? Math.round((100 * u.segundos) / total) : 0} %</span>
                    </p>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--ls-sup3)]">
                    <div className="h-full rounded-full" style={{ width: `${(100 * u.segundos) / max}%`, background: u.esWeb ? 'var(--ls-mod-seo)' : ACENTO }} />
                  </div>
                </div>
                <ChevronDown className={`h-4 w-4 shrink-0 text-[var(--ls-t4)] transition-transform ${abiertoEste ? 'rotate-180' : ''}`} />
              </button>
              {abiertoEste && (
                <ul className="space-y-0.5 px-2.5 pb-2 pl-[50px]">
                  {u.titulos.map((t) => (
                    <li key={t.titulo} className="flex min-w-0 items-center justify-between gap-3 text-[12px]">
                      {t.url ? (
                        <a href={t.url} target="_blank" rel="noreferrer" className="truncate text-[var(--ls-t2)] hover:underline" title={t.url}>
                          {t.titulo}
                        </a>
                      ) : (
                        <span className="truncate text-[var(--ls-t2)]">{t.titulo}</span>
                      )}
                      <span className="shrink-0 tabular-nums text-[var(--ls-t4)]">{dur(t.segundos)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>
      {usos.length > 12 && (
        <button type="button" onClick={() => setTodos(!todos)} className="mt-2 text-[12.5px] font-semibold" style={{ color: ACENTO }}>
          {todos ? 'Ver menos' : `Ver los ${usos.length}`}
        </button>
      )}
    </div>
  )
}

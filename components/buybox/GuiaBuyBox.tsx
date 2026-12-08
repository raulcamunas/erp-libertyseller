'use client'

import { useEffect, useMemo, useState } from 'react'
import { BookOpen, GitCommitHorizontal, Lightbulb, ListTree, Map as MapaIcono, Search, Sparkles, X } from 'lucide-react'
import { Boton } from '@/components/ui-ls/Boton'
import { PanelLateral } from '@/components/ui-ls/PanelLateral'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import { casa, FUNCIONES, GLOSARIO, LIMITES, normalizar, NOVEDADES, PREGUNTAS, sinVer, TIPOS_NOVEDAD, TUTORIAL, type Novedad, type TipoNovedad } from '@/lib/buybox/guia'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { mezcla } from '@/components/ui-ls/utilidades'
import { cx, Pastilla } from './piezas'

/**
 * BUY BOX · EL BOTÓN «GUÍA» (arriba a la derecha, junto al cliente) y su panel: novedades (el registro de cambios, como una línea de tiempo),
 * todas las funciones del módulo, el tutorial con las preguntas de siempre, y el glosario. El contenido está en lib/buybox/guia.ts.
 *
 * El punto del botón cuenta las novedades que no se han visto en este navegador (localStorage); se dan por vistas al abrir el panel.
 */

type Seccion = 'novedades' | 'funciones' | 'tutorial' | 'glosario'
const CLAVE_VISTA = 'buybox:guia:ultima-novedad'

const fechaLarga = (f: string) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

export function GuiaBuyBox({ compacto = false }: { compacto?: boolean }) {
  const [abierto, setAbierto] = useState(false)
  const [seccion, setSeccion] = useState<Seccion>('novedades')
  const [q, setQ] = useState('')
  const [pendientes, setPendientes] = useState(0)
  /** Las que eran nuevas al abrir (se marcan «Nuevo para ti» mientras el panel está abierto) */
  const [nuevasAlAbrir, setNuevasAlAbrir] = useState<Set<string>>(new Set())

  // localStorage solo en el navegador (si no, el servidor y el cliente pintarían distinto)
  useEffect(() => {
    try { setPendientes(sinVer(localStorage.getItem(CLAVE_VISTA))) } catch { setPendientes(0) }
  }, [])

  function abrir() {
    let vista: string | null = null
    try { vista = localStorage.getItem(CLAVE_VISTA) } catch { /* modo privado */ }
    const n = sinVer(vista)
    setNuevasAlAbrir(new Set(NOVEDADES.slice(0, n).map((x) => x.id)))
    setSeccion('novedades')
    setAbierto(true)
    try { localStorage.setItem(CLAVE_VISTA, NOVEDADES[0].id) } catch { /* modo privado */ }
    setPendientes(0)
  }

  // Lo que casa con la búsqueda, en cada sección (para los contadores de las pestañas)
  const t = q.trim()
  const novedades = useMemo(() => NOVEDADES.filter((n) => casa(t, n.titulo, n.resumen, ...(n.puntos ?? []), n.commit, TIPOS_NOVEDAD[n.tipo].texto)), [t])
  const areas = useMemo(() => FUNCIONES.map((a) => ({ ...a, funciones: a.funciones.filter((f) => casa(t, a.titulo, f.titulo, f.texto, f.donde)) })).filter((a) => a.funciones.length > 0), [t])
  const limites = useMemo(() => LIMITES.filter((l) => casa(t, l)), [t])
  const pasos = useMemo(() => TUTORIAL.map((p, i) => ({ ...p, n: i + 1 })).filter((p) => casa(t, p.titulo, ...p.texto, p.consejo)), [t])
  const preguntas = useMemo(() => PREGUNTAS.filter((x) => casa(t, x.p, x.r)), [t])
  const glosario = useMemo(() => GLOSARIO.filter((g) => casa(t, g.termino, g.def)).sort((a, b) => normalizar(a.termino).localeCompare(normalizar(b.termino), 'es')), [t])
  const cuentas: Record<Seccion, number> = {
    novedades: novedades.length,
    funciones: areas.reduce((a, x) => a + x.funciones.length, 0) + limites.length,
    tutorial: pasos.length + preguntas.length,
    glosario: glosario.length,
  }

  return (
    <>
      <span className="relative inline-flex">
        <Boton icono={BookOpen} soloIcono={compacto} onClick={abrir} aria-label="Guía de Buy Box: novedades, funciones y tutorial" title="Novedades, todas las funciones, tutorial y glosario de Buy Box">
          {compacto ? null : 'Guía'}
        </Boton>
        {pendientes > 0 && (
          <span aria-label={pendientes === 1 ? '1 novedad sin ver' : `${pendientes} novedades sin ver`} className="pointer-events-none absolute -right-1.5 -top-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10.5px] font-bold leading-none text-white shadow" style={{ background: 'var(--ls-mod-marketing)' }}>
            {pendientes > 9 ? '9+' : pendientes}
          </span>
        )}
      </span>

      <PanelLateral
        abierto={abierto}
        onCambio={(a) => { setAbierto(a); if (!a) setQ('') }}
        titulo="Buy Box · Guía"
        descripcion="Lo que se ha ido haciendo, todo lo que hace el módulo, cómo se usa y qué significa cada palabra."
        icono={BookOpen}
        acento="marketing"
        ancho={880}
      >
        <div className="sticky -top-4 z-10 -mx-5 -mt-4 mb-4 space-y-2 border-b border-[var(--ls-linea)] bg-[var(--ls-sup)] px-5 pb-3 pt-4">
          <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
            <Segmentado
              etiqueta="Secciones de la guía"
              tamano="sm"
              valor={seccion}
              onCambio={setSeccion}
              opciones={[
                { id: 'novedades', texto: 'Novedades', icono: Sparkles, cuenta: t ? cuentas.novedades : undefined },
                { id: 'funciones', texto: 'Funciones', icono: ListTree, cuenta: t ? cuentas.funciones : undefined },
                { id: 'tutorial', texto: 'Tutorial', icono: MapaIcono, cuenta: t ? cuentas.tutorial : undefined },
                { id: 'glosario', texto: 'Glosario', icono: Lightbulb, cuenta: t ? cuentas.glosario : undefined },
              ]}
            />
          </div>
          <label className="relative flex items-center">
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[var(--ls-t4)]" aria-hidden />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); setQ('') } }}
              placeholder="Buscar en la guía (suelo, reparto, freno, FOEP…)"
              aria-label="Buscar en la guía"
              className="h-9 w-full rounded-[10px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] pl-9 pr-8 text-[13px] text-[var(--ls-t1)] placeholder:text-[var(--ls-t4)]"
            />
            {q && <button type="button" onClick={() => setQ('')} aria-label="Borrar la búsqueda" className="absolute right-2 grid h-5 w-5 place-items-center rounded-full text-[var(--ls-t4)] hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)]"><X className="h-3.5 w-3.5" /></button>}
          </label>
        </div>

        {cuentas[seccion] === 0 ? (
          <p className="py-10 text-center text-[13px] text-[var(--ls-t3)]">
            Nada con «{t}» en esta sección.
            {(Object.keys(cuentas) as Seccion[]).filter((s) => s !== seccion && cuentas[s] > 0).map((s) => (
              <button key={s} type="button" onClick={() => setSeccion(s)} className="ml-2 text-[var(--ls-acc)] hover:underline">{cuentas[s]} en {s}</button>
            ))}
          </p>
        ) : seccion === 'novedades' ? (
          <Novedades lista={novedades} nuevas={nuevasAlAbrir} filtrando={!!t} />
        ) : seccion === 'funciones' ? (
          <Funciones areas={areas} limites={limites} />
        ) : seccion === 'tutorial' ? (
          <Tutorial pasos={pasos} preguntas={preguntas} abiertas={!!t} />
        ) : (
          <dl className="grid gap-2 sm:grid-cols-2">
            {glosario.map((g) => (
              <div key={g.termino} className="rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3.5 py-3">
                <dt className="text-[13px] font-semibold text-[var(--ls-t1)]">{g.termino}</dt>
                <dd className="mt-1 text-[12.5px] leading-[1.5] text-[var(--ls-t2)]">{g.def}</dd>
              </div>
            ))}
          </dl>
        )}
      </PanelLateral>
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Novedades: la línea de tiempo                                        */
/* ------------------------------------------------------------------ */

function Novedades({ lista, nuevas, filtrando }: { lista: Novedad[]; nuevas: Set<string>; filtrando: boolean }) {
  const [tipo, setTipo] = useState<TipoNovedad | 'todas'>('todas')
  const visibles = lista.filter((n) => tipo === 'todas' || n.tipo === tipo)
  const porDia = useMemo(() => {
    const m = new Map<string, Novedad[]>()
    for (const n of visibles) m.set(n.fecha, [...(m.get(n.fecha) ?? []), n])
    return [...m.entries()]
  }, [visibles])
  const cuenta = (k: TipoNovedad) => lista.filter((n) => n.tipo === k).length
  const primera = NOVEDADES[NOVEDADES.length - 1]?.fecha
  const dias = new Set(NOVEDADES.map((n) => n.fecha)).size

  return (
    <div className="min-w-0 space-y-4">
      {!filtrando && (
        <p className="text-[12.5px] leading-[1.5] text-[var(--ls-t3)]">
          <b className="text-[var(--ls-t1)]">{NOVEDADES.length} cambios</b> en {dias} días de trabajo desde el {primera ? new Date(`${primera}T12:00:00Z`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}: del monitor de Buy Box al motor de precios con sus blindajes. Lo más nuevo, arriba.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" onClick={() => setTipo('todas')} className={cx('rounded-full border px-2.5 py-1 text-[12px] transition-colors', tipo === 'todas' ? 'border-[var(--ls-mod-marketing)] text-[var(--ls-t1)]' : 'border-[var(--ls-linea2)] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]')} aria-pressed={tipo === 'todas'}>
          Todas · {lista.length}
        </button>
        {(Object.keys(TIPOS_NOVEDAD) as TipoNovedad[]).map((k) => (
          <button key={k} type="button" onClick={() => setTipo(tipo === k ? 'todas' : k)} aria-pressed={tipo === k} disabled={cuenta(k) === 0}
            className={cx('rounded-full border px-2.5 py-1 text-[12px] transition-colors disabled:opacity-40', tipo === k ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:text-[var(--ls-t1)]')}
            style={{ borderColor: tipo === k ? COLOR_ESTADO[TIPOS_NOVEDAD[k].tono] : 'var(--ls-linea2)' }}>
            <span className="mr-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: COLOR_ESTADO[TIPOS_NOVEDAD[k].tono] }} aria-hidden />
            {TIPOS_NOVEDAD[k].texto} · {cuenta(k)}
          </button>
        ))}
      </div>

      <ol className="relative min-w-0">
        {porDia.map(([fecha, items]) => (
          <li key={fecha} className="relative pb-5 pl-7">
            {/* el hilo de la línea de tiempo */}
            <span aria-hidden className="absolute bottom-0 left-[9px] top-2 w-px bg-[var(--ls-linea2)]" />
            <span aria-hidden className="absolute left-[3px] top-[5px] h-[13px] w-[13px] rounded-full border-2 border-[var(--ls-sup)]" style={{ background: 'var(--ls-mod-marketing)', boxShadow: `0 0 0 3px ${mezcla('var(--ls-mod-marketing)', 22)}` }} />
            <h4 className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--ls-t3)] first-letter:uppercase">{fechaLarga(fecha)}</h4>
            <div className="mt-2 space-y-2">
              {items.map((n) => {
                const c = COLOR_ESTADO[TIPOS_NOVEDAD[n.tipo].tono]
                const nueva = nuevas.has(n.id)
                return (
                  <article key={n.id} className="relative min-w-0 overflow-hidden rounded-[12px] border bg-[var(--ls-sup2)] px-3.5 py-3" style={{ borderColor: nueva ? mezcla(c, 45) : 'var(--ls-linea)' }}>
                    <span aria-hidden className="absolute inset-y-0 left-0 w-[3px]" style={{ background: c }} />
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <Pastilla tono={TIPOS_NOVEDAD[n.tipo].tono}>{TIPOS_NOVEDAD[n.tipo].texto}</Pastilla>
                      {nueva && <Pastilla tono="naranja"><Sparkles className="h-3 w-3" aria-hidden />Nuevo para ti</Pastilla>}
                      {n.hora && <span className="text-[11.5px] tabular-nums text-[var(--ls-t4)]">{n.hora}</span>}
                      {n.commit && <span className="ml-auto inline-flex items-center gap-1 font-mono text-[11px] text-[var(--ls-t4)]" title="Commit en el repositorio"><GitCommitHorizontal className="h-3.5 w-3.5" aria-hidden />{n.commit}</span>}
                    </div>
                    <h5 className="mt-1.5 text-[13.5px] font-semibold leading-[1.35] text-[var(--ls-t1)]">{n.titulo}</h5>
                    <p className="mt-1 text-[12.5px] leading-[1.55] text-[var(--ls-t2)]">{n.resumen}</p>
                    {n.puntos && n.puntos.length > 0 && (
                      <ul className="mt-1.5 space-y-1 text-[12.5px] leading-[1.5] text-[var(--ls-t2)]">
                        {n.puntos.map((p, i) => <li key={i} className="relative pl-3.5 before:absolute before:left-0 before:top-[0.55em] before:h-1.5 before:w-1.5 before:rounded-full before:bg-[var(--ls-t4)]">{p}</li>)}
                      </ul>
                    )}
                  </article>
                )
              })}
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Funciones                                                            */
/* ------------------------------------------------------------------ */

function Funciones({ areas, limites }: { areas: typeof FUNCIONES; limites: string[] }) {
  const ir = (id: string) => document.getElementById(`guia-area-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  return (
    <div className="min-w-0 space-y-4">
      <nav aria-label="Áreas del módulo" className="flex flex-wrap gap-1.5">
        {areas.map((a) => (
          <button key={a.id} type="button" onClick={() => ir(a.id)} className="rounded-full border border-[var(--ls-linea2)] px-2.5 py-1 text-[12px] text-[var(--ls-t2)] hover:border-[var(--ls-mod-marketing)] hover:text-[var(--ls-t1)]">
            {a.titulo.split(':')[0]} <span className="text-[var(--ls-t4)]">· {a.funciones.length}</span>
          </button>
        ))}
      </nav>
      {areas.map((a) => (
        <section key={a.id} id={`guia-area-${a.id}`} className="min-w-0 scroll-mt-28 rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)]">
          <header className="border-b border-[var(--ls-linea)] px-4 py-3">
            <h4 className="text-[14px] font-semibold text-[var(--ls-t1)]">{a.titulo}</h4>
            <p className="mt-0.5 text-[12px] text-[var(--ls-t3)]">{a.resumen}</p>
          </header>
          <ul className="divide-y divide-[var(--ls-linea)]">
            {a.funciones.map((f) => (
              <li key={f.titulo} className="px-4 py-2.5">
                <p className="flex flex-wrap items-center gap-2 text-[13px] font-semibold text-[var(--ls-t1)]">
                  {f.titulo}
                  {f.donde && <span className="rounded-full border border-[var(--ls-linea2)] px-2 py-[1px] text-[10.5px] font-medium text-[var(--ls-t3)]">{f.donde}</span>}
                </p>
                <p className="mt-0.5 text-[12.5px] leading-[1.55] text-[var(--ls-t2)]">{f.texto}</p>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {limites.length > 0 && (
        <section className="rounded-[14px] border px-4 py-3" style={{ borderColor: mezcla(COLOR_ESTADO.ambar, 35), background: mezcla(COLOR_ESTADO.ambar, 7) }}>
          <h4 className="text-[14px] font-semibold text-[var(--ls-t1)]">Lo que no hace (o no puede hacer) hoy</h4>
          <ul className="mt-1.5 space-y-1 text-[12.5px] leading-[1.5] text-[var(--ls-t2)]">
            {limites.map((l) => <li key={l} className="relative pl-3.5 before:absolute before:left-0 before:top-[0.55em] before:h-1.5 before:w-1.5 before:rounded-full before:bg-[var(--ls-e-ambar)]">{l}</li>)}
          </ul>
        </section>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Tutorial                                                             */
/* ------------------------------------------------------------------ */

function Tutorial({ pasos, preguntas, abiertas }: { pasos: Array<(typeof TUTORIAL)[number] & { n: number }>; preguntas: typeof PREGUNTAS; abiertas: boolean }) {
  return (
    <div className="min-w-0 space-y-5">
      {pasos.length > 0 && (
        <ol className="space-y-3">
          {pasos.map((p) => (
            <li key={p.n} className="flex min-w-0 gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-bold" style={{ background: mezcla('var(--ls-mod-marketing)', 16), color: 'var(--ls-mod-marketing)', border: `1px solid ${mezcla('var(--ls-mod-marketing)', 35)}` }}>{p.n}</span>
              <div className="min-w-0 flex-1 pt-1">
                <h4 className="text-[14px] font-semibold text-[var(--ls-t1)]">{p.titulo}</h4>
                {p.texto.map((x, i) => <p key={i} className="mt-1 text-[12.5px] leading-[1.6] text-[var(--ls-t2)]">{x}</p>)}
                {p.consejo && (
                  <p className="mt-2 flex gap-2 rounded-[10px] border px-3 py-2 text-[12.5px] leading-[1.5] text-[var(--ls-t2)]" style={{ borderColor: mezcla(COLOR_ESTADO.azul, 30), background: mezcla(COLOR_ESTADO.azul, 7) }}>
                    <Lightbulb className="mt-[1px] h-4 w-4 shrink-0" style={{ color: COLOR_ESTADO.azul }} aria-hidden />
                    {p.consejo}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {preguntas.length > 0 && (
        <section>
          <h4 className="mb-2 text-[14px] font-semibold text-[var(--ls-t1)]">Preguntas de siempre</h4>
          <div className="space-y-1.5">
            {preguntas.map((x) => (
              <details key={x.p} open={abiertas} className="group rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3.5 py-2.5">
                <summary className="cursor-pointer list-none text-[13px] font-semibold text-[var(--ls-t1)] marker:hidden">
                  <span className="mr-1.5 inline-block text-[var(--ls-t4)] transition-transform group-open:rotate-90">›</span>{x.p}
                </summary>
                <p className="mt-1.5 pl-4 text-[12.5px] leading-[1.6] text-[var(--ls-t2)]">{x.r}</p>
              </details>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

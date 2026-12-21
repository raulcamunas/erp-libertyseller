'use client'
/**
 * SOP'S · la portada: los manuales, el glosario y para qué sirve cada herramienta, en tres pestañas de una misma página (?v=glosario), con un buscador que mira en las tres a la vez.
 */
import Link from 'next/link'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BookOpen, BookText, LayoutGrid, Library, Search, X } from 'lucide-react'
import { Boton, CabeceraDeModulo, EstadoVacio, FOCO, Pestanas } from '@/components/ui-ls'
import { apps } from '@/lib/config/apps'
import { cn } from '@/lib/utils'
import { GLOSARIO, TEMAS } from '@/lib/sops/glosario'
import type { GrupoDeHerramientas } from '@/lib/sops/herramientas'
import { POR_ID } from '@/lib/sops/herramientas'
import { buscar, contiene, normal, recorte, type FichaDeBusqueda } from '@/lib/sops/texto'
import type { AreaDeSop, TemaDelGlosario, Termino } from '@/lib/sops/tipos'
import { leidasDe, ultimaDe } from './progreso'

export type Vista = 'manuales' | 'glosario' | 'herramientas'
export interface ResumenDeManual {
  id: string; area: AreaDeSop; titulo: string; corto: string; entradilla: string; para: string; version: string; min: number
  /** Id de la captura que hace de portada */
  portada?: string
  partes: { titulo: string; sub: string; min: number; s: { id: string; n: string; titulo: string; min: number }[] }[]
}
const APP = new Map(apps.map((a) => [a.id, a]))
const VISTAS = [
  { id: 'manuales' as const, texto: 'Manuales', icono: Library },
  { id: 'glosario' as const, texto: 'Glosario', icono: BookText },
  { id: 'herramientas' as const, texto: 'Herramientas', icono: LayoutGrid },
]
const tiempo = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ''}`.trim())

/* ------------------------------------------------------------------ Manuales */
function TarjetaDeManual({ m }: { m: ResumenDeManual }) {
  const total = m.partes.reduce((a, p) => a + p.s.length, 0)
  const [progreso, setProgreso] = useState<{ leidas: Set<string>; ultima: string | null }>({ leidas: new Set(), ultima: null })
  useEffect(() => setProgreso({ leidas: new Set(leidasDe(m.id)), ultima: ultimaDe(m.id) }), [m.id])
  const secciones = m.partes.flatMap((p) => p.s)
  const hechas = secciones.filter((s) => progreso.leidas.has(s.id)).length
  const primera = secciones[0]
  const seguir = secciones.find((s) => s.id === progreso.ultima)
  const empezado = Boolean(seguir) && (hechas > 0 || seguir?.id !== primera.id)
  return (
    <section aria-label={m.titulo} className="overflow-hidden rounded-[18px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)] lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex flex-col p-6 sm:p-8">
        <h3 className="text-[24px] font-semibold leading-[1.18] tracking-[-0.028em] text-[var(--ls-t1)] [text-wrap:balance] sm:text-[28px]">{m.titulo}</h3>
        <p className="mt-3 text-[15px] leading-[1.6] text-[var(--ls-t2)]">{m.entradilla}</p>
        <dl className="mt-5 space-y-1.5 text-[13.5px] text-[var(--ls-t3)]">
          <div className="flex gap-2"><dt className="w-[4.6rem] shrink-0 text-[var(--ls-t4)]">Para</dt><dd>{m.para}</dd></div>
          <div className="flex gap-2"><dt className="w-[4.6rem] shrink-0 text-[var(--ls-t4)]">Se lee en</dt><dd>{tiempo(m.min)}, {total} secciones</dd></div>
          <div className="flex gap-2"><dt className="w-[4.6rem] shrink-0 text-[var(--ls-t4)]">Al día en</dt><dd className="lowercase first-letter:lowercase">{m.version}</dd></div>
        </dl>
        <div className="pt-7">
          {empezado && (
            <div className="mb-4">
              <div className="mb-2 flex justify-between gap-3 text-[13px] text-[var(--ls-t3)]"><span className="truncate">Ibas por la {seguir?.n}: {seguir?.titulo}</span><span className="shrink-0 tabular-nums">{hechas} de {total}</span></div>
              <div className="h-[3px] overflow-hidden rounded-full bg-[var(--ls-sup3)]" role="progressbar" aria-label="Secciones leídas" aria-valuemin={0} aria-valuemax={total} aria-valuenow={hechas}><div className="h-full rounded-full bg-[var(--ls-acc-graf)]" style={{ width: `${(hechas / total) * 100}%` }} /></div>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Boton asChild variante="primario" iconoDerecha={ArrowRight}><Link href={`/dashboard/sops/${m.id}?s=${(empezado ? seguir : primera)?.id}`}>{empezado ? 'Seguir leyendo' : 'Empezar a leer'}</Link></Boton>
            {empezado && seguir?.id !== primera.id && <Boton asChild variante="fantasma"><Link href={`/dashboard/sops/${m.id}?s=${primera.id}`}>Desde el principio</Link></Boton>}
          </div>
        </div>
        {/* La portada llena lo que sobra debajo; si la lista de partes es corta, no cabe y no se enseña */}
        {m.portada && m.partes.length > 5 && (
          <div aria-hidden className="relative mt-8 hidden min-h-[11rem] flex-1 overflow-hidden rounded-t-[14px] border border-b-0 border-[var(--ls-linea2)] bg-[#101215] lg:-mb-8 lg:block">
            {/* eslint-disable-next-line @next/next/no-img-element -- sale de una ruta con sesión; next/image no la puede pedir */}
            <img src={`/api/sops/captura/${m.portada}`} alt="" loading="lazy" className="absolute left-0 top-0 h-full w-full object-cover object-left-top" />
          </div>
        )}
      </div>
      <ol className="divide-y divide-[var(--ls-linea)] border-t border-[var(--ls-linea)] bg-[var(--ls-sup2)] lg:border-l lg:border-t-0">
        {m.partes.map((p, i) => {
          const n = p.s.filter((s) => progreso.leidas.has(s.id)).length
          return (
            <li key={p.titulo}>
              <Link href={`/dashboard/sops/${m.id}?s=${p.s[0].id}`} className={cn('group flex items-start gap-4 px-5 py-3.5 transition-colors hover:bg-[var(--ls-sup3)] sm:px-6', FOCO, 'focus-visible:ring-inset focus-visible:ring-offset-0')}>
                <span className="w-4 shrink-0 text-[15px] font-semibold tabular-nums leading-[1.4] text-[var(--ls-acc)]">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold leading-[1.4] text-[var(--ls-t1)]">{p.titulo}</span>
                  <span className="block text-[13.5px] leading-[1.45] text-[var(--ls-t3)]">{p.sub}</span>
                </span>
                <span className="shrink-0 pt-[2px] text-[12.5px] tabular-nums text-[var(--ls-t4)]">{n === p.s.length ? 'Leída' : n > 0 ? `${n}/${p.s.length}` : `${p.min} min`}</span>
              </Link>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export interface PasoListo { texto: string; sub: string; href: string }
function Caminos({ caminos, irA }: { caminos: { id: string; titulo: string; texto: string; pasos: PasoListo[] }[]; irA: (v: Vista) => void }) {
  return (
    <section aria-labelledby="por-donde">
      <h2 id="por-donde" className="text-[19px] font-semibold tracking-[-0.018em] text-[var(--ls-t1)]">Por dónde empezar</h2>
      <div className="mt-4 grid gap-x-10 gap-y-9 md:grid-cols-3">
        {caminos.map((c) => (
          <div key={c.id} className="border-t border-[var(--ls-linea2)] pt-4">
            <h3 className="text-[16px] font-semibold text-[var(--ls-t1)]">{c.titulo}</h3>
            <p className="mt-1 text-[14px] leading-[1.5] text-[var(--ls-t3)]">{c.texto}</p>
            <ol className="mt-3">
              {c.pasos.map((p, i) => (
                <li key={p.href}>
                  <Link
                    href={p.href}
                    onClick={(e) => { const v = new URL(p.href, window.location.href).searchParams.get('v'); if (v && !e.metaKey && !e.ctrlKey) { e.preventDefault(); irA(v as Vista) } }}
                    className={cn('-mx-2 flex gap-3 rounded-[9px] px-2 py-2 text-[14.5px] leading-[1.4] text-[var(--ls-t2)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]', FOCO)}
                  >
                    <span className="w-3 shrink-0 tabular-nums text-[var(--ls-t4)]">{i + 1}</span>
                    <span className="min-w-0 flex-1">{p.texto}</span>
                    <span className="shrink-0 text-[12.5px] leading-[1.6] text-[var(--ls-t4)]">{p.sub}</span>
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Glosario */
function DefinicionDeTermino({ t, donde }: { t: Termino; donde: Record<string, string> }) {
  return (
    <div className="grid gap-x-8 gap-y-1 border-t border-[var(--ls-linea)] py-4 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
      <dt>
        <span className="text-[16px] font-semibold leading-snug text-[var(--ls-t1)]">{t.t}</span>
        <span className="block text-[12.5px] text-[var(--ls-t4)]">{TEMAS.find((x) => x.id === t.tema)?.texto}</span>
      </dt>
      <dd className="max-w-[620px]">
        <p className="text-[15px] leading-[1.6] text-[var(--ls-t2)]">{t.d}</p>
        {t.ej && <p className="mt-1.5 text-[14.5px] leading-[1.55] text-[var(--ls-t3)]">{t.ej}</p>}
        {t.ver && donde[t.ver] && (
          <Link href={`/dashboard/sops/${t.ver.replace('/', '?s=')}`} className={cn('mt-2 inline-flex items-center gap-1.5 rounded-[4px] text-[13.5px] font-medium text-[var(--ls-acc)] hover:underline', FOCO)}>
            {donde[t.ver]} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </dd>
    </div>
  )
}

const ORDENADO = [...GLOSARIO].sort((a, b) => a.t.localeCompare(b.t, 'es', { sensitivity: 'base' }))
const letraDe = (t: Termino) => normal(t.t)[0].toUpperCase()
const chip = (activo: boolean) => cn('shrink-0 rounded-[9px] border px-3 py-1.5 text-[13.5px] transition-colors [@media(pointer:coarse)]:min-h-[44px]', FOCO, activo ? 'border-[var(--ls-t1)] bg-[var(--ls-t1)] font-semibold text-[var(--ls-fondo)]' : 'border-[var(--ls-linea2)] text-[var(--ls-t2)] hover:bg-[var(--ls-sup2)]')

function Glosario({ donde }: { donde: Record<string, string> }) {
  const [tema, setTema] = useState<TemaDelGlosario | 'todo'>('todo')
  const vistos = tema === 'todo' ? ORDENADO : ORDENADO.filter((t) => t.tema === tema)
  const letras = [...new Set(vistos.map(letraDe))]
  return (
    <div>
      <div className="ls-sin-barra -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Tema">
        <button type="button" aria-pressed={tema === 'todo'} onClick={() => setTema('todo')} className={chip(tema === 'todo')}>Todo</button>
        {TEMAS.map((t) => <button key={t.id} type="button" aria-pressed={tema === t.id} onClick={() => setTema(t.id)} className={chip(tema === t.id)}>{t.texto}</button>)}
      </div>
      <nav aria-label="Ir a una letra" className="mt-5 flex flex-wrap gap-x-1 gap-y-0.5">
        {letras.map((l) => <a key={l} href={`#letra-${l}`} onClick={(e) => { e.preventDefault(); document.getElementById(`letra-${l}`)?.scrollIntoView({ block: 'start' }) }} className={cn('flex h-8 w-8 items-center justify-center rounded-[8px] text-[14px] font-medium text-[var(--ls-t3)] hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)] [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:w-10', FOCO)}>{l}</a>)}
      </nav>
      <div className="mt-6 max-w-[900px] space-y-9">
        {letras.map((l) => (
          <section key={l} id={`letra-${l}`} aria-label={l} className="scroll-mt-20 lg:scroll-mt-6">
            <h2 className="mb-2 text-[26px] font-semibold tracking-[-0.03em] text-[var(--ls-acc)]">{l}</h2>
            <dl>{vistos.filter((t) => letraDe(t) === l).map((t) => <DefinicionDeTermino key={t.t} t={t} donde={donde} />)}</dl>
          </section>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Herramientas */
function FichaDeHerramienta({ id, tiene, manuales }: { id: string; tiene: boolean; manuales: ResumenDeManual[] }) {
  const a = APP.get(id), h = POR_ID.get(id)
  if (!a || !h) return null
  const Icono = a.icon
  const manual = manuales.find((m) => m.id === h.manual)
  return (
    <article id={`h-${id}`} className="scroll-mt-20 gap-x-10 border-t border-[var(--ls-linea)] py-7 md:grid md:grid-cols-[13.5rem_minmax(0,1fr)] lg:scroll-mt-6">
      <div className="flex items-start gap-3 md:block">
        <Icono className="mt-0.5 h-5 w-5 shrink-0 text-[var(--ls-acc)] md:mb-3 md:mt-0" strokeWidth={1.9} aria-hidden />
        <div>
          <h3 className="text-[17px] font-semibold leading-snug tracking-[-0.012em] text-[var(--ls-t1)]">{a.name}</h3>
          {tiene && id !== 'sops'
            ? <Link href={a.route} className={cn('mt-1 inline-flex items-center gap-1.5 rounded-[4px] text-[13.5px] font-medium text-[var(--ls-acc)] hover:underline', FOCO)}>Abrir <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>
            : !tiene && <p className="mt-1 text-[13px] text-[var(--ls-t4)]">No la tienes en tu menú</p>}
        </div>
      </div>
      <div className="mt-3 max-w-[640px] md:mt-0">
        <p className="text-[16px] font-medium leading-[1.55] text-[var(--ls-t1)]">{h.para}</p>
        <ul className="mt-3 space-y-1.5">
          {h.haces.map((x) => <li key={x} className="relative pl-5 text-[15px] leading-[1.55] text-[var(--ls-t2)]"><span aria-hidden className="absolute left-0.5 top-[0.62em] h-[5px] w-[5px] rounded-full bg-[var(--ls-t4)]" />{x}</li>)}
        </ul>
        <p className="mt-3 text-[14.5px] leading-[1.55] text-[var(--ls-t3)]"><span className="font-semibold text-[var(--ls-t2)]">Cuándo.</span> {h.cuando}</p>
        {manual && <Link href={`/dashboard/sops/${manual.id}`} className={cn('mt-3 inline-flex items-center gap-1.5 rounded-[4px] text-[14px] font-medium text-[var(--ls-acc)] hover:underline', FOCO)}><BookOpen className="h-4 w-4" aria-hidden /> Leer el manual: {manual.titulo}</Link>}
      </div>
    </article>
  )
}

function Herramientas({ grupos, tiene, manuales, soloMias, onSoloMias }: { grupos: GrupoDeHerramientas[]; tiene: Set<string>; manuales: ResumenDeManual[]; soloMias: boolean; onSoloMias: (v: boolean) => void }) {
  const faltan = grupos.some((g) => g.ids.some((id) => !tiene.has(id)))
  const vistos = grupos.map((g) => ({ ...g, ids: soloMias ? g.ids.filter((id) => tiene.has(id)) : g.ids })).filter((g) => g.ids.length)
  return (
    <div className="lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-14">
      <nav aria-label="Grupos de herramientas" className="ls-sin-barra -mx-4 mb-6 flex gap-2 overflow-x-auto px-4 lg:sticky lg:top-6 lg:mx-0 lg:mb-0 lg:block lg:space-y-0.5 lg:self-start lg:px-0">
        {vistos.map((g) => (
          <a key={g.id} href={`#g-${g.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`g-${g.id}`)?.scrollIntoView({ block: 'start' }) }} className={cn('flex shrink-0 items-center justify-between gap-3 rounded-[9px] px-3 py-2 text-[14px] text-[var(--ls-t2)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)] max-lg:border max-lg:border-[var(--ls-linea2)] [@media(pointer:coarse)]:min-h-[44px]', FOCO)}>
            {g.nombre}<span className="text-[12.5px] tabular-nums text-[var(--ls-t4)]">{g.ids.length}</span>
          </a>
        ))}
        {faltan && (
          <label className="hidden cursor-pointer items-center gap-2.5 px-3 pt-5 text-[13.5px] text-[var(--ls-t3)] lg:flex">
            <input type="checkbox" checked={soloMias} onChange={(e) => onSoloMias(e.target.checked)} className="h-4 w-4 accent-[#FF6600]" /> Solo las de mi menú
          </label>
        )}
      </nav>
      <div className="max-w-[900px] space-y-12">
        {vistos.map((g) => (
          <section key={g.id} id={`g-${g.id}`} aria-label={g.nombre} className="scroll-mt-20 lg:scroll-mt-6">
            <h2 className="mb-4 text-[22px] font-semibold tracking-[-0.024em] text-[var(--ls-t1)]">{g.nombre}</h2>
            {g.ids.map((id) => <FichaDeHerramienta key={id} id={id} tiene={tiene.has(id)} manuales={manuales} />)}
          </section>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Resultados */
function Resultados({ q, fichas, grupos, donde, irAHerramienta }: { q: string; fichas: FichaDeBusqueda[]; grupos: GrupoDeHerramientas[]; donde: Record<string, string>; irAHerramienta: (id: string) => void }) {
  const { secciones, terminos, tools } = useMemo(() => {
    const n = normal(q.trim())
    const peso = (t: Termino) => (normal(t.t) === n ? 0 : normal(t.t).startsWith(n) || t.alias?.some((a) => normal(a) === n) ? 1 : normal(t.t).includes(n) ? 2 : 3)
    const ids = grupos.flatMap((g) => g.ids)
    return {
      secciones: buscar(fichas, q, 14),
      terminos: ORDENADO.filter((t) => contiene([t.t, ...(t.alias ?? []), t.d].join(' '), q)).sort((a, b) => peso(a) - peso(b)).slice(0, 6),
      tools: ids.filter((id) => { const h = POR_ID.get(id), a = APP.get(id); return h && a && contiene([a.name, h.para, ...h.haces].join(' '), q) }).slice(0, 6),
    }
  }, [q, fichas, grupos])
  if (!secciones.length && !terminos.length && !tools.length) {
    return <EstadoVacio icono={Search} titulo={`Nada con «${q.trim()}»`} descripcion="Prueba con menos palabras o con otra forma de decirlo. Si crees que debería estar, dilo: se escribe y se añade." />
  }
  const h2 = 'mb-1 text-[17px] font-semibold tracking-[-0.015em] text-[var(--ls-t1)]'
  return (
    <div className="max-w-[900px] space-y-10" aria-live="polite">
      {terminos.length > 0 && <section aria-label="En el glosario"><h2 className={cn(h2, 'mb-3')}>En el glosario</h2><dl>{terminos.map((t) => <DefinicionDeTermino key={t.t} t={t} donde={donde} />)}</dl></section>}
      {secciones.length > 0 && (
        <section aria-label="En los manuales">
          <h2 className={h2}>En los manuales</h2>
          <ul>
            {secciones.map((s) => (
              <li key={`${s.manual}-${s.id}`}>
                <Link href={`/dashboard/sops/${s.manual}?s=${s.id}`} className={cn('-mx-3 block rounded-[12px] px-3 py-3 hover:bg-[var(--ls-sup2)]', FOCO)}>
                  <span className="block text-[12.5px] text-[var(--ls-t4)]">{s.donde}</span>
                  <span className="block text-[16px] font-semibold leading-snug text-[var(--ls-t1)]">{s.titulo}</span>
                  <span className="mt-0.5 block text-[14px] leading-[1.5] text-[var(--ls-t3)]">{recorte(s.texto, q, 170)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {tools.length > 0 && (
        <section aria-label="Herramientas">
          <h2 className={h2}>Herramientas</h2>
          <ul>
            {tools.map((id) => (
              <li key={id}>
                <button type="button" onClick={() => irAHerramienta(id)} className={cn('-mx-3 block w-[calc(100%+1.5rem)] rounded-[12px] px-3 py-3 text-left hover:bg-[var(--ls-sup2)]', FOCO)}>
                  <span className="block text-[16px] font-semibold leading-snug text-[var(--ls-t1)]">{APP.get(id)?.name}</span>
                  <span className="mt-0.5 block text-[14px] leading-[1.5] text-[var(--ls-t3)]">{POR_ID.get(id)?.para}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ La página */
export function AppSops({ inicial, areas, manuales, fichas, grupos, tiene, caminos, donde }: {
  inicial: Vista
  areas: { id: AreaDeSop; texto: string; que: string }[]
  manuales: ResumenDeManual[]
  fichas: FichaDeBusqueda[]
  grupos: GrupoDeHerramientas[]
  /** Ids de las aplicaciones que esta persona tiene en su menú */
  tiene: string[]
  caminos: { id: string; titulo: string; texto: string; pasos: PasoListo[] }[]
  /** «manual/sección» → «PPC, sección 07» */
  donde: Record<string, string>
}) {
  const [vista, setVista] = useState<Vista>(inicial)
  const [q, setQ] = useState('')
  const [soloMias, setSoloMias] = useState(false)
  const buscado = useDeferredValue(q)
  const campo = useRef<HTMLInputElement>(null)
  const mias = useMemo(() => new Set(tiene), [tiene])
  const direccion = (v: Vista) => (v === 'manuales' ? '/dashboard/sops' : `/dashboard/sops?v=${v}`)
  const irA = (v: Vista) => {
    setQ('')
    if (v !== vista) window.history.pushState(null, '', direccion(v))
    setVista(v)
    window.scrollTo({ top: 0 })
  }
  useEffect(() => {
    const alVolver = () => { const v = new URLSearchParams(window.location.search).get('v'); setVista(v === 'glosario' || v === 'herramientas' ? v : 'manuales') }
    // «/» lleva al buscador
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || (e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      e.preventDefault()
      campo.current?.focus()
    }
    window.addEventListener('popstate', alVolver)
    document.addEventListener('keydown', tecla)
    return () => { window.removeEventListener('popstate', alVolver); document.removeEventListener('keydown', tecla) }
  }, [])
  const irAHerramienta = (id: string) => {
    irA('herramientas')
    setSoloMias(false)
    window.setTimeout(() => document.getElementById(`h-${id}`)?.scrollIntoView({ block: 'start' }), 60)
  }
  const buscando = buscado.trim().length > 1
  return (
    <div className="sop pb-16">
      <CabeceraDeModulo
        icono={BookOpen}
        titulo="SOP's"
        subtitulo="Cómo se hacen las cosas aquí: los manuales, el glosario y para qué sirve cada herramienta."
        debajo={<Pestanas etiqueta="Apartados" opciones={VISTAS} valor={vista} onCambio={irA} />}
      />
      <label className="mb-9 flex h-[52px] max-w-[700px] items-center gap-3 rounded-[14px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-4 shadow-[var(--ls-sombra-1)] focus-within:border-[var(--ls-acc-graf)]">
        <Search className="h-5 w-5 shrink-0 text-[var(--ls-t4)]" aria-hidden />
        <input ref={campo} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQ('') }} placeholder="Busca una palabra, una duda o una herramienta" aria-label="Buscar en los manuales, el glosario y las herramientas" className="min-w-0 flex-1 bg-transparent text-[16px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)]" />
        {q
          ? <button type="button" onClick={() => { setQ(''); campo.current?.focus() }} aria-label="Borrar la búsqueda" className={cn('rounded-full p-1.5 text-[var(--ls-t4)] hover:text-[var(--ls-t1)]', FOCO)}><X className="h-[18px] w-[18px]" aria-hidden /></button>
          : <kbd className="hidden sm:inline-block">/</kbd>}
      </label>
      {buscando ? <Resultados q={buscado} fichas={fichas} grupos={grupos} donde={donde} irAHerramienta={irAHerramienta} />
        : vista === 'glosario' ? <Glosario donde={donde} />
        : vista === 'herramientas' ? <Herramientas grupos={grupos} tiene={mias} manuales={manuales} soloMias={soloMias} onSoloMias={setSoloMias} />
        : (
          <div className="max-w-[1180px] space-y-14">
            <Caminos caminos={caminos} irA={irA} />
            {areas.map((a) => {
              const deEsta = manuales.filter((m) => m.area === a.id)
              return deEsta.length > 0 && (
                <section key={a.id} aria-labelledby={`area-${a.id}`}>
                  <h2 id={`area-${a.id}`} className="text-[19px] font-semibold tracking-[-0.018em] text-[var(--ls-t1)]">{a.texto}</h2>
                  <p className="mb-4 mt-0.5 text-[14px] text-[var(--ls-t3)]">{a.que}</p>
                  <div className="space-y-5">{deEsta.map((m) => <TarjetaDeManual key={m.id} m={m} />)}</div>
                </section>
              )
            })}
          </div>
        )}
    </div>
  )
}

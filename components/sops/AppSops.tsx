'use client'
/**
 * SOP'S · la portada: los manuales y el glosario, en dos pestañas de una misma página (?v=glosario), con un buscador que mira en las dos a la vez.
 */
import Link from 'next/link'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BookOpen, BookText, Check, ClipboardCheck, GraduationCap, Library, List, Lock, Search, X } from 'lucide-react'
import { Boton, EstadoVacio, FOCO, PanelLateral, Pestanas } from '@/components/ui-ls'
import { cn } from '@/lib/utils'
import { GLOSARIO, TEMAS } from '@/lib/sops/glosario'
import { buscar, contiene, normal, recorte, type FichaDeBusqueda } from '@/lib/sops/texto'
import type { AreaDeSop, TemaDelGlosario, Termino } from '@/lib/sops/tipos'
import { BotonDeBloqueo, cuandoYQuien, type EstadoDeBloqueo } from './Bloqueo'
import type { NotaPrevia } from './ExamenDeManual'
import { BotonDeHoja, useHoja, type Hoja } from './Hoja'
import { PanelDeExamenes, type DatosDeExamenes } from './PanelDeExamenes'
import { leidasDe, recienteDe, ultimaDe } from './progreso'

export type Vista = 'manuales' | 'glosario' | 'examenes'
export interface ResumenDeManual {
  id: string; area: AreaDeSop; titulo: string; corto: string; entradilla: string; para: string; version: string; min: number
  /** Id de la captura que hace de portada */
  portada?: string
  partes: { titulo: string; sub: string; min: number; s: { id: string; n: string; titulo: string; min: number }[] }[]
  /** Bloqueado mientras se revisa (lib/sops/bloqueos.ts): el equipo lo ve en gris y no lo abre */
  bloqueo?: EstadoDeBloqueo | null
  /** El examen del final (lib/sops/examen.ts) y lo que lleva hecho quien mira */
  examen?: { preguntas: number; nota: NotaPrevia | null } | null
}
const VISTAS = [
  { id: 'manuales' as const, texto: 'Manuales', icono: Library },
  { id: 'glosario' as const, texto: 'Glosario', icono: BookText },
]
/** «Exámenes» solo la ven los administradores */
const VISTAS_DE_ADMIN = [...VISTAS, { id: 'examenes' as const, texto: 'Exámenes', icono: ClipboardCheck }]
const diaLargo = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })

/** En la tarjeta del manual: el examen del final, y si ya está aprobado */
function LineaDeExamen({ m }: { m: ResumenDeManual }) {
  if (!m.examen) return null
  const n = m.examen.nota
  return (
    <div className="mb-4 flex items-center gap-3 rounded-[12px] border border-[var(--ls-linea)] px-3.5 py-2.5">
      {n?.aprobado ? <Check className="h-4 w-4 shrink-0 text-[var(--ls-e-verde)]" aria-hidden /> : <GraduationCap className="h-4 w-4 shrink-0 text-[var(--ls-t3)]" aria-hidden />}
      <span className="min-w-0 flex-1 text-[13.5px] leading-[1.45] text-[var(--ls-t2)]">
        {n?.aprobado
          ? <>Examen aprobado el {diaLargo(n.aprobado)} <span className="text-[var(--ls-t4)]">· {n.mejor.aciertos} de {n.mejor.total}</span></>
          : n ? <>Examen sin aprobar <span className="text-[var(--ls-t4)]">· {n.intentos === 1 ? '1 intento' : `${n.intentos} intentos`}, mejor nota {n.mejor.aciertos} de {n.mejor.total}</span></>
          : <>Examen del final <span className="text-[var(--ls-t4)]">· {m.examen.preguntas} preguntas</span></>}
      </span>
      <Link href={`/dashboard/sops/${m.id}/examen`} className={cn('flex shrink-0 items-center gap-1 rounded-[4px] text-[13.5px] font-medium text-[var(--ls-acc)] hover:underline', FOCO)}>
        {n?.aprobado ? 'Repetir' : n ? 'Otra vez' : 'Hacerlo'}<ArrowRight className="h-3.5 w-3.5" aria-hidden />
      </Link>
    </div>
  )
}
const tiempo = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ''}`.trim())

/* ------------------------------------------------------------------ Manuales */
function useProgreso(m: ResumenDeManual) {
  const [progreso, setProgreso] = useState<{ leidas: Set<string>; ultima: string | null }>({ leidas: new Set(), ultima: null })
  useEffect(() => setProgreso({ leidas: new Set(leidasDe(m.id)), ultima: ultimaDe(m.id) }), [m.id])
  const secciones = m.partes.flatMap((p) => p.s)
  const hechas = secciones.filter((s) => progreso.leidas.has(s.id)).length
  const primera = secciones[0]
  const seguir = secciones.find((s) => s.id === progreso.ultima)
  const empezado = Boolean(seguir) && (hechas > 0 || seguir?.id !== primera.id)
  return { leidas: progreso.leidas, total: secciones.length, hechas, primera, seguir, empezado }
}

function Barra({ hechas, total, className }: { hechas: number; total: number; className?: string }) {
  return (
    <div className={cn('h-[3px] overflow-hidden rounded-full bg-[var(--ls-sup3)]', className)} role="progressbar" aria-label="Secciones leídas" aria-valuemin={0} aria-valuemax={total} aria-valuenow={hechas}>
      <div className="sop-barra-entra h-full rounded-full bg-[var(--ls-acc-graf)]" style={{ width: `${(hechas / total) * 100}%` }} />
    </div>
  )
}

/** Las partes y las secciones de un manual, en el panel de la derecha, para ir directo a una */
function Contenido({ m, abierto, onCambio }: { m: ResumenDeManual; abierto: boolean; onCambio: (a: boolean) => void }) {
  const { leidas } = useProgreso(m)
  return (
    <PanelLateral abierto={abierto} onCambio={onCambio} titulo={m.titulo} descripcion={`${m.partes.reduce((a, p) => a + p.s.length, 0)} secciones · ${tiempo(m.min)}`} icono={List}>
      <ol className="space-y-6">
        {m.partes.map((p, i) => (
          <li key={p.titulo}>
            <p className="sop-rotulo flex items-baseline gap-2"><span className="tabular-nums text-[var(--ls-acc)]">{String(i + 1).padStart(2, '0')}</span>{p.titulo}</p>
            <p className="mt-1 text-[13px] text-[var(--ls-t3)]">{p.sub}</p>
            <ol className="mt-2 space-y-px">
              {p.s.map((s) => (
                <li key={s.id}>
                  <Link href={`/dashboard/sops/${m.id}?s=${s.id}`} className={cn('flex gap-3 rounded-[8px] px-2 py-2 text-[14px] leading-[1.4] text-[var(--ls-t2)] hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)]', FOCO)}>
                    <span className="w-6 shrink-0 tabular-nums text-[var(--ls-t4)]">{s.n}</span>
                    <span className="min-w-0 flex-1">{s.titulo}</span>
                    {leidas.has(s.id) ? <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ls-t4)]" aria-label="Leída" /> : <span className="shrink-0 text-[12px] tabular-nums text-[var(--ls-t4)]">{s.min} min</span>}
                  </Link>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ol>
    </PanelLateral>
  )
}

/** Un manual bloqueado, para quien no es administrador: en gris, sin abrirse */
function TarjetaEnRevision({ m, n, retraso }: { m: ResumenDeManual; n: number; retraso: number }) {
  return (
    <article aria-label={`${m.titulo} (en revisión)`} className="sop-entra flex flex-col overflow-hidden rounded-[20px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] opacity-70" style={{ ['--d' as string]: `${retraso}ms` }}>
      <div className="sop-portada relative block h-[172px] overflow-hidden border-b border-[var(--ls-linea)] bg-[var(--ls-sup3)] sm:h-[196px]">
        {m.portada && (
          // eslint-disable-next-line @next/next/no-img-element -- sale de una ruta con sesión; next/image no la puede pedir
          <img src={`/api/sops/captura/${m.portada}`} alt="" loading="lazy" decoding="async" className="absolute left-7 top-7 w-[680px] max-w-none rounded-[10px] border border-[var(--ls-linea2)] opacity-60 grayscale sm:left-8 sm:top-8" />
        )}
        <span className="absolute right-4 top-3.5 rounded-[6px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums tracking-[0.06em] text-[var(--ls-t3)]">{String(n).padStart(2, '0')}</span>
      </div>
      <div className="flex flex-1 flex-col p-6 sm:p-7">
        <p className="sop-rotulo flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" aria-hidden />En revisión</p>
        <h3 className="mt-2 text-[22px] font-semibold leading-[1.2] tracking-[-0.026em] text-[var(--ls-t2)] [text-wrap:balance] sm:text-[24px]">{m.titulo}</h3>
        <p className="mt-2.5 text-[14.5px] leading-[1.6] text-[var(--ls-t3)]">Lo estamos revisando y ahora mismo no se puede abrir. Vuelve a estar disponible en cuanto acabemos.</p>
      </div>
    </article>
  )
}

function TarjetaDeManual({ m, n, retraso, esAdmin }: { m: ResumenDeManual; n: number; retraso: number; esAdmin: boolean }) {
  const { total, hechas, primera, seguir, empezado } = useProgreso(m)
  const [contenido, setContenido] = useState(false)
  const leer = `/dashboard/sops/${m.id}?s=${(empezado ? seguir : primera)?.id}`
  return (
    <article aria-label={m.titulo} className="sop-entra sop-tarjeta group flex flex-col overflow-hidden rounded-[20px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]" style={{ ['--d' as string]: `${retraso}ms` }}>
      {/* La portada: la pantalla de la que habla el manual, asomando por la esquina */}
      <Link href={leer} tabIndex={-1} aria-hidden className="sop-portada relative block h-[172px] overflow-hidden border-b border-[var(--ls-linea)] bg-[var(--ls-sup3)] sm:h-[196px]">
        {m.portada && (
          // eslint-disable-next-line @next/next/no-img-element -- sale de una ruta con sesión; next/image no la puede pedir
          <img src={`/api/sops/captura/${m.portada}`} alt="" loading="lazy" decoding="async" className="sop-asoma absolute left-7 top-7 w-[680px] max-w-none rounded-[10px] border border-[var(--ls-linea2)] shadow-[var(--ls-sombra-2)] sm:left-8 sm:top-8" />
        )}
        <span className="absolute right-4 top-3.5 rounded-[6px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-2 py-0.5 text-[11.5px] font-semibold tabular-nums tracking-[0.06em] text-[var(--ls-t3)]">{String(n).padStart(2, '0')}</span>
      </Link>
      <div className="flex flex-1 flex-col p-6 sm:p-7">
        <p className="sop-rotulo">{tiempo(m.min)} · {total} secciones</p>
        <h3 className="mt-2 text-[22px] font-semibold leading-[1.2] tracking-[-0.026em] text-[var(--ls-t1)] [text-wrap:balance] sm:text-[24px]">
          <Link href={leer} className={cn('rounded-[4px] hover:text-[var(--ls-acc)]', FOCO)}>{m.titulo}</Link>
        </h3>
        <p className="mt-2.5 text-[14.5px] leading-[1.6] text-[var(--ls-t2)]">{m.entradilla}</p>
        <p className="mt-3 text-[13px] leading-[1.5] text-[var(--ls-t3)]"><span className="text-[var(--ls-t4)]">Para </span>{m.para.charAt(0).toLowerCase() + m.para.slice(1)}<span className="text-[var(--ls-t4)]"> · al día en </span><span className="lowercase">{m.version}</span></p>
        <div className="mt-auto pt-6">
          {esAdmin && m.bloqueo && (
            <p className="mb-4 flex items-start gap-2 text-[13px] leading-[1.5] text-[var(--ls-t2)]">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ls-acc)]" aria-hidden />
              <span><b className="font-semibold text-[var(--ls-t1)]">Bloqueado para el equipo</b> {cuandoYQuien(m.bloqueo)}. Solo lo ven los administradores.</span>
            </p>
          )}
          <LineaDeExamen m={m} />
          {empezado && (
            <div className="mb-4">
              <div className="mb-2 flex justify-between gap-3 text-[13px] text-[var(--ls-t3)]"><span className="truncate">Ibas por la {seguir?.n}: {seguir?.titulo}</span><span className="shrink-0 tabular-nums">{hechas} de {total}</span></div>
              <Barra hechas={hechas} total={total} />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Boton asChild variante="primario"><Link href={leer}>{empezado ? 'Seguir leyendo' : 'Empezar a leer'}<ArrowRight className="sop-flecha h-4 w-4" aria-hidden /></Link></Boton>
            {empezado && seguir?.id !== primera.id && <Boton asChild variante="fantasma"><Link href={`/dashboard/sops/${m.id}?s=${primera.id}`}>Desde el principio</Link></Boton>}
            <Boton variante="fantasma" icono={List} className="ml-auto" aria-haspopup="dialog" onClick={() => setContenido(true)}>Contenido</Boton>
            {esAdmin && <BotonDeBloqueo manual={m.id} titulo={m.corto} bloqueado={Boolean(m.bloqueo)} />}
          </div>
        </div>
      </div>
      <Contenido m={m} abierto={contenido} onCambio={setContenido} />
    </article>
  )
}

/** Arriba del todo, si ya se ha leído algo: un clic para volver a donde se quedó */
function SeguirDondeLoDejaste({ manuales }: { manuales: ResumenDeManual[] }) {
  const [donde, setDonde] = useState<{ m: ResumenDeManual; s: ResumenDeManual['partes'][number]['s'][number]; parte: string; hechas: number; total: number } | null>(null)
  useEffect(() => {
    const m = manuales.find((x) => x.id === recienteDe())
    const id = m && ultimaDe(m.id)
    const parte = m?.partes.find((p) => p.s.some((s) => s.id === id))
    const s = parte?.s.find((x) => x.id === id)
    if (!m || !parte || !s) return
    const leidas = new Set(leidasDe(m.id))
    const todas = m.partes.flatMap((p) => p.s)
    setDonde({ m, s, parte: parte.titulo, hechas: todas.filter((x) => leidas.has(x.id)).length, total: todas.length })
  }, [manuales])
  if (!donde) return null
  return (
    <Link href={`/dashboard/sops/${donde.m.id}?s=${donde.s.id}`} className={cn('sop-entra sop-tarjeta group mb-12 flex items-center gap-5 rounded-[18px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-5 shadow-[var(--ls-sombra-1)] sm:p-6', FOCO)}>
      <span aria-hidden className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] sm:flex"><BookOpen className="h-5 w-5 text-[var(--ls-acc)]" /></span>
      <span className="min-w-0 flex-1">
        <span className="sop-rotulo block">Seguir donde lo dejaste</span>
        <span className="mt-1 block truncate text-[17px] font-semibold tracking-[-0.015em] text-[var(--ls-t1)]">{donde.s.n} · {donde.s.titulo}</span>
        <span className="mt-0.5 block truncate text-[13.5px] text-[var(--ls-t3)]">{donde.m.titulo} · {donde.parte}</span>
        <Barra hechas={donde.hechas} total={donde.total} className="mt-3 max-w-[420px]" />
      </span>
      <span className="flex shrink-0 items-center gap-1.5 text-[14px] font-semibold text-[var(--ls-acc)]"><span className="hidden sm:inline">Seguir</span><ArrowRight className="sop-flecha h-[18px] w-[18px]" aria-hidden /></span>
    </Link>
  )
}

/* ------------------------------------------------------------------ Glosario */
function DefinicionDeTermino({ t, donde }: { t: Termino; donde: Record<string, string> }) {
  return (
    <div className="grid content-start gap-x-8 gap-y-1 border-t border-[var(--ls-linea)] py-4 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
      <dt>
        <span className="text-[16px] font-semibold leading-snug text-[var(--ls-t1)]">{t.t}</span>
        <span className="block text-[12.5px] text-[var(--ls-t4)]">{TEMAS.find((x) => x.id === t.tema)?.texto}</span>
      </dt>
      <dd className="min-w-0">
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

/** Con pantalla ancha, las palabras van en dos columnas */
const DOS = '2xl:grid 2xl:grid-cols-2 2xl:gap-x-14'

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
      <div className="mt-6 space-y-9">
        {letras.map((l) => (
          <section key={l} id={`letra-${l}`} aria-label={l} className="scroll-mt-20 lg:scroll-mt-6">
            <h2 className="mb-2 text-[26px] font-semibold tracking-[-0.03em] text-[var(--ls-acc)]">{l}</h2>
            <dl className={DOS}>{vistos.filter((t) => letraDe(t) === l).map((t) => <DefinicionDeTermino key={t.t} t={t} donde={donde} />)}</dl>
          </section>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Resultados */
function Resultados({ q, fichas, donde }: { q: string; fichas: FichaDeBusqueda[]; donde: Record<string, string> }) {
  const { secciones, terminos } = useMemo(() => {
    const n = normal(q.trim())
    const peso = (t: Termino) => (normal(t.t) === n ? 0 : normal(t.t).startsWith(n) || t.alias?.some((a) => normal(a) === n) ? 1 : normal(t.t).includes(n) ? 2 : 3)
    return {
      secciones: buscar(fichas, q, 14),
      terminos: ORDENADO.filter((t) => contiene([t.t, ...(t.alias ?? []), t.d].join(' '), q)).sort((a, b) => peso(a) - peso(b)).slice(0, 6),
    }
  }, [q, fichas])
  if (!secciones.length && !terminos.length) {
    return <EstadoVacio icono={Search} titulo={`Nada con «${q.trim()}»`} descripcion="Prueba con menos palabras o con otra forma de decirlo. Si crees que debería estar, dilo: se escribe y se añade." />
  }
  const h2 = 'mb-1 text-[17px] font-semibold tracking-[-0.015em] text-[var(--ls-t1)]'
  return (
    <div className="space-y-10" aria-live="polite">
      {terminos.length > 0 && <section aria-label="En el glosario"><h2 className={cn(h2, 'mb-3')}>En el glosario</h2><dl className={DOS}>{terminos.map((t) => <DefinicionDeTermino key={t.t} t={t} donde={donde} />)}</dl></section>}
      {secciones.length > 0 && (
        <section aria-label="En los manuales">
          <h2 className={h2}>En los manuales</h2>
          <ul className={DOS}>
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
    </div>
  )
}

/* ------------------------------------------------------------------ La página */
export function AppSops({ inicial, areas, manuales, fichas, donde, hoja: hojaInicial, esAdmin = false, examenes }: {
  inicial: Vista
  areas: { id: AreaDeSop; texto: string; que: string }[]
  manuales: ResumenDeManual[]
  fichas: FichaDeBusqueda[]
  /** «manual/sección» → «PPC, sección 07» */
  donde: Record<string, string>
  hoja?: Hoja
  /** Los administradores bloquean y desbloquean manuales (lib/sops/bloqueos.ts) */
  esAdmin?: boolean
  /** Solo administradores: quién ha hecho cada examen y qué ha fallado */
  examenes?: DatosDeExamenes | null
}) {
  const [vista, setVista] = useState<Vista>(inicial === 'examenes' && !examenes ? 'manuales' : inicial)
  const [q, setQ] = useState('')
  const buscado = useDeferredValue(q)
  const campo = useRef<HTMLInputElement>(null)
  const hoja = useHoja(hojaInicial)
  const direccion = (v: Vista) => (v === 'manuales' ? '/dashboard/sops' : `/dashboard/sops?v=${v}`)
  const irA = (v: Vista) => {
    setQ('')
    if (v !== vista) window.history.pushState(null, '', direccion(v))
    setVista(v)
    window.scrollTo({ top: 0 })
  }
  useEffect(() => {
    const alVolver = () => { const v = new URLSearchParams(window.location.search).get('v'); setVista(v === 'glosario' || (v === 'examenes' && examenes) ? v : 'manuales') }
    // «/» lleva al buscador
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || (e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      e.preventDefault()
      campo.current?.focus()
    }
    window.addEventListener('popstate', alVolver)
    document.addEventListener('keydown', tecla)
    return () => { window.removeEventListener('popstate', alVolver); document.removeEventListener('keydown', tecla) }
  }, [examenes])
  const buscando = buscado.trim().length > 1
  const abiertos = useMemo(() => (esAdmin ? manuales : manuales.filter((m) => !m.bloqueo)), [esAdmin, manuales])
  let n = 0
  return (
    <div className={cn('sop pb-16', hoja.clase)}>
      <header className="sop-cabecera sop-entra mb-10">
        <div className="flex items-start justify-between gap-4">
          <p className="sop-rotulo pt-1">Liberty Seller · Manuales del equipo</p>
          <BotonDeHoja {...hoja} />
        </div>
        <h1 className="mt-4 text-[44px] font-semibold leading-[1] tracking-[-0.045em] text-[var(--ls-t1)] sm:text-[60px]">SOP&apos;s</h1>
        <div className="sop-regla mt-5" />
        <label className="mt-8 flex h-[56px] max-w-[760px] items-center gap-3 rounded-[16px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-4 shadow-[var(--ls-sombra-1)] transition-[border-color,box-shadow] focus-within:border-[var(--ls-acc-graf)] focus-within:shadow-[0_0_0_4px_var(--ls-acc-suave)]">
          <Search className="h-5 w-5 shrink-0 text-[var(--ls-t4)]" aria-hidden />
          <input ref={campo} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQ('') }} placeholder="Busca una palabra o una duda" aria-label="Buscar en los manuales y el glosario" className="min-w-0 flex-1 bg-transparent text-[16px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)]" />
          {q
            ? <button type="button" onClick={() => { setQ(''); campo.current?.focus() }} aria-label="Borrar la búsqueda" className={cn('rounded-full p-1.5 text-[var(--ls-t4)] hover:text-[var(--ls-t1)]', FOCO)}><X className="h-[18px] w-[18px]" aria-hidden /></button>
            : <kbd className="hidden sm:inline-block">/</kbd>}
        </label>
        <div className="mt-7"><Pestanas etiqueta="Apartados" opciones={examenes ? VISTAS_DE_ADMIN : VISTAS} valor={vista} onCambio={irA} /></div>
      </header>
      <div key={buscando ? 'buscar' : vista} className="sop-entra">
        {buscando ? <Resultados q={buscado} fichas={fichas} donde={donde} />
          : vista === 'glosario' ? <Glosario donde={donde} />
          : vista === 'examenes' && examenes ? <PanelDeExamenes datos={examenes} />
          : (
            <>
              <SeguirDondeLoDejaste manuales={abiertos} />
              <div className="space-y-14">
                {areas.map((a) => {
                  const deEsta = manuales.filter((m) => m.area === a.id)
                  return deEsta.length > 0 && (
                    <section key={a.id} aria-labelledby={`area-${a.id}`}>
                      <div className="mb-5 flex items-end justify-between gap-4 border-b border-[var(--ls-linea)] pb-3">
                        <div>
                          <h2 id={`area-${a.id}`} className="text-[21px] font-semibold tracking-[-0.022em] text-[var(--ls-t1)]">{a.texto}</h2>
                          <p className="mt-0.5 text-[14px] text-[var(--ls-t3)]">{a.que}</p>
                        </div>
                        <p className="shrink-0 text-[13px] tabular-nums text-[var(--ls-t4)]">{deEsta.length} {deEsta.length === 1 ? 'manual' : 'manuales'}</p>
                      </div>
                      <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">{deEsta.map((m, i) => { n += 1; return m.bloqueo && !esAdmin ? <TarjetaEnRevision key={m.id} m={m} n={n} retraso={Math.min(i, 5) * 70} /> : <TarjetaDeManual key={m.id} m={m} n={n} retraso={Math.min(i, 5) * 70} esAdmin={esAdmin} /> })}</div>
                    </section>
                  )
                })}
              </div>
            </>
          )}
      </div>
    </div>
  )
}

'use client'
/**
 * EXÁMENES · solo administradores (Raúl, 22 dic 2026: «que haya un apartado de admins para ver qué ha fallado la gente y cuántas veces»).
 * Por persona: qué exámenes ha aprobado, cuántas veces ha suspendido cada uno y qué preguntas ha fallado (con lo que contestó). Abajo, las
 * preguntas que más se fallan en todo el equipo, que suelen decir qué sección del manual no se entiende.
 */
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { ArrowRight, Check, ChevronDown, ClipboardCheck, X } from 'lucide-react'
import { Avatar, EstadoVacio, FOCO } from '@/components/ui-ls'
import { cn } from '@/lib/utils'
import type { FichaDePersona, NotaDeManual, PanelDeExamenes as Panel, PreguntaFallada } from '@/lib/sops/examen'

export interface DatosDeExamenes {
  panel: Omit<Panel, 'preguntas'> & { preguntas: (PreguntaFallada & { donde: string })[] }
  migracion407: boolean
  /** Los manuales que tienen examen, en el orden de la portada */
  manuales: { id: string; corto: string }[]
}

const PUESTOS: Record<string, string> = { gestion_administrativa: 'Gestión administrativa', comercial: 'Comercial', manager_comercial: 'Manager comercial', comercial_autonomo: 'Comercial autónomo' }
const dia = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
const diaYHora = (iso: string) => new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const veces = (n: number) => (n === 1 ? '1 vez' : `${n} veces`)
const chip = (activo: boolean) => cn('shrink-0 rounded-[9px] border px-3 py-1.5 text-[13.5px] transition-colors [@media(pointer:coarse)]:min-h-[44px]', FOCO, activo ? 'border-[var(--ls-t1)] bg-[var(--ls-t1)] font-semibold text-[var(--ls-fondo)]' : 'border-[var(--ls-linea2)] text-[var(--ls-t2)] hover:bg-[var(--ls-sup2)]')
const ficha = 'rounded-[20px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]'

function Cifra({ titulo, valor, pie }: { titulo: string; valor: number; pie?: string }) {
  return (
    <div className={cn(ficha, 'p-5')}>
      <p className="sop-rotulo">{titulo}</p>
      <p className="mt-2 text-[32px] font-semibold leading-none tracking-[-0.035em] text-[var(--ls-t1)] tabular-nums">{valor}</p>
      {pie && <p className="mt-1.5 text-[13px] text-[var(--ls-t3)]">{pie}</p>}
    </div>
  )
}

/** Cada intento, un punto: verde si aprobó, rojo si no. Al pasar por encima, el día y la nota */
function Intentos({ n }: { n: NotaDeManual }) {
  return (
    <span className="flex flex-wrap items-center gap-1" aria-label={n.historial.map((h) => `${diaYHora(h.fecha)}: ${h.aciertos} de ${h.total}, ${h.aprobado ? 'aprobado' : 'suspendido'}`).join('; ')}>
      {n.historial.map((h, i) => (
        <span key={i} title={`${diaYHora(h.fecha)} · ${h.aciertos} de ${h.total}`} className={cn('flex h-5 w-5 items-center justify-center rounded-full border', h.aprobado ? 'border-[var(--ls-e-verde)] text-[var(--ls-e-verde)]' : 'border-[var(--ls-e-rojo)] text-[var(--ls-e-rojo)]')}>
          {h.aprobado ? <Check className="h-3 w-3" aria-hidden /> : <X className="h-3 w-3" aria-hidden />}
        </span>
      ))}
    </span>
  )
}

function DetalleDeManual({ corto, manual, n }: { corto: string; manual: string; n: NotaDeManual | undefined }) {
  return (
    <div className="border-t border-[var(--ls-linea)] py-4">
      <div className="grid items-center gap-x-5 gap-y-2 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto]">
        <p className="text-[14.5px] font-semibold text-[var(--ls-t1)]">{corto}</p>
        {n ? (
          <p className="text-[13.5px] leading-[1.5] text-[var(--ls-t2)]">
            {n.aprobado
              ? <><span className="font-medium text-[var(--ls-e-verde)]">Aprobado</span> el {dia(n.aprobado)}{n.suspensos > 0 && <> · antes suspendió {veces(n.suspensos)}</>}</>
              : <><span className="font-medium text-[var(--ls-e-rojo)]">Sin aprobar</span> · {n.suspensos === 1 ? '1 suspenso' : `${n.suspensos} suspensos`}</>}
            <span className="text-[var(--ls-t4)]"> · mejor nota {n.mejor.aciertos} de {n.mejor.total}</span>
          </p>
        ) : <p className="text-[13.5px] text-[var(--ls-t4)]">Sin hacer</p>}
        {n && <Intentos n={n} />}
      </div>
      {n && n.falladas.length > 0 && (
        <ul className="mt-3 space-y-2.5 sm:pl-[calc(11rem+1.25rem)]">
          {n.falladas.map((f) => (
            <li key={f.id} className="text-[13.5px] leading-[1.5]">
              <span className="mr-2 inline-block min-w-[3.2rem] rounded-[6px] border border-[var(--ls-linea2)] px-1.5 text-center text-[12px] font-semibold tabular-nums text-[var(--ls-t2)]">×{f.veces}</span>
              <span className="text-[var(--ls-t1)]">{f.pregunta}</span>
              {f.elegidas.length > 0 && <span className="block pl-[calc(3.2rem+0.5rem)] text-[var(--ls-t3)]">Contestó: {f.elegidas.join(' · ')}</span>}
              <Link href={`/dashboard/sops/${manual}?s=${f.seccion}`} className={cn('ml-[calc(3.2rem+0.5rem)] inline-flex items-center gap-1 rounded-[4px] text-[12.5px] font-medium text-[var(--ls-acc)] hover:underline', FOCO)}>Dónde se explica <ArrowRight className="h-3 w-3" aria-hidden /></Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function TarjetaDePersona({ p, manuales }: { p: FichaDePersona; manuales: { id: string; corto: string }[] }) {
  const [abierta, setAbierta] = useState(false)
  const notas = new Map(p.manuales.map((m) => [m.manual, m]))
  const id = `persona-${p.id}`
  return (
    <li className={ficha}>
      <button type="button" aria-expanded={abierta} aria-controls={id} onClick={() => setAbierta((a) => !a)} className={cn('flex w-full items-center gap-4 rounded-[20px] p-5 text-left sm:px-6', FOCO)}>
        <Avatar nombre={p.nombre} tamano={40} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[16px] font-semibold text-[var(--ls-t1)]">{p.nombre}</span>
          <span className="block truncate text-[13px] text-[var(--ls-t3)]">{[p.puesto && PUESTOS[p.puesto], p.ultimo ? `último examen el ${dia(p.ultimo)}` : 'no ha hecho ninguno'].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="hidden shrink-0 text-right sm:block">
          <span className="block text-[15px] font-semibold tabular-nums text-[var(--ls-t1)]">{p.aprobados} de {manuales.length} aprobados</span>
          <span className="block text-[13px] tabular-nums text-[var(--ls-t3)]">{p.intentos === 1 ? '1 intento' : `${p.intentos} intentos`} · <span className={p.suspensos ? 'text-[var(--ls-e-rojo)]' : undefined}>{p.suspensos === 1 ? '1 suspenso' : `${p.suspensos} suspensos`}</span></span>
        </span>
        <ChevronDown className={cn('h-5 w-5 shrink-0 text-[var(--ls-t4)] transition-transform', abierta && 'rotate-180')} aria-hidden />
      </button>
      {abierta && (
        <div id={id} className="px-5 pb-3 sm:px-6">
          <p className="mb-1 text-[13px] tabular-nums text-[var(--ls-t3)] sm:hidden">{p.aprobados} de {manuales.length} aprobados · {p.intentos} intentos · {p.suspensos} suspensos</p>
          {manuales.map((m) => <DetalleDeManual key={m.id} corto={m.corto} manual={m.id} n={notas.get(m.id)} />)}
        </div>
      )}
    </li>
  )
}

export function PanelDeExamenes({ datos }: { datos: DatosDeExamenes }) {
  const [filtro, setFiltro] = useState<string>('todos')
  const [todas, setTodas] = useState(false)
  const manuales = filtro === 'todos' ? datos.manuales : datos.manuales.filter((m) => m.id === filtro)
  const personas = useMemo(() => datos.panel.personas.map((p) => {
    if (filtro === 'todos') return p
    const suyos = p.manuales.filter((m) => m.manual === filtro)
    const ultimo = suyos[0]?.ultimo ?? null
    return { ...p, manuales: suyos, intentos: suyos.reduce((a, m) => a + m.intentos, 0), suspensos: suyos.reduce((a, m) => a + m.suspensos, 0), aprobados: suyos.filter((m) => m.aprobado).length, ultimo }
  }), [datos.panel.personas, filtro])
  const preguntas = filtro === 'todos' ? datos.panel.preguntas : datos.panel.preguntas.filter((q) => q.manual === filtro)
  const corto = new Map(datos.manuales.map((m) => [m.id, m.corto]))
  const t = datos.panel.totales

  if (!datos.migracion407) {
    return <EstadoVacio icono={ClipboardCheck} titulo="Falta lanzar la migración 407" descripcion="Sin la tabla sops_examenes_intentos los exámenes no se guardan. En cuanto esté, aquí sale quién ha hecho cada uno y qué ha fallado." />
  }
  return (
    <div className="space-y-12">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Cifra titulo="Entregados" valor={t.intentos} pie={t.personas === 1 ? 'de 1 persona' : `de ${t.personas} personas`} />
        <Cifra titulo="Aprobados" valor={t.aprobados} />
        <Cifra titulo="Suspensos" valor={t.suspensos} />
        <Cifra titulo="Manuales con examen" valor={datos.manuales.length} />
      </div>

      <div className="ls-sin-barra -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Manual">
        <button type="button" aria-pressed={filtro === 'todos'} onClick={() => setFiltro('todos')} className={chip(filtro === 'todos')}>Todos</button>
        {datos.manuales.map((m) => <button key={m.id} type="button" aria-pressed={filtro === m.id} onClick={() => setFiltro(m.id)} className={chip(filtro === m.id)}>{m.corto}</button>)}
      </div>

      <section aria-labelledby="por-persona">
        <div className="mb-4 flex items-end justify-between gap-4 border-b border-[var(--ls-linea)] pb-3">
          <div>
            <h2 id="por-persona" className="text-[21px] font-semibold tracking-[-0.022em] text-[var(--ls-t1)]">Por persona</h2>
            <p className="mt-0.5 text-[14px] text-[var(--ls-t3)]">Pulsa en una para ver cada examen, sus intentos y las preguntas que ha fallado.</p>
          </div>
        </div>
        {personas.length === 0
          ? <EstadoVacio icono={ClipboardCheck} titulo="Todavía nadie ha hecho un examen" descripcion="Cada manual tiene su examen al final. En cuanto alguien entregue uno, sale aquí." compacto />
          : <ul className="space-y-3">{personas.map((p) => <TarjetaDePersona key={p.id} p={p} manuales={manuales} />)}</ul>}
      </section>

      <section aria-labelledby="mas-falladas">
        <div className="mb-4 border-b border-[var(--ls-linea)] pb-3">
          <h2 id="mas-falladas" className="text-[21px] font-semibold tracking-[-0.022em] text-[var(--ls-t1)]">Las preguntas que más se fallan</h2>
          <p className="mt-0.5 text-[14px] text-[var(--ls-t3)]">Si una la falla casi todo el mundo, suele ser que esa sección del manual no se explica bien.</p>
        </div>
        {preguntas.length === 0
          ? <p className="text-[14.5px] text-[var(--ls-t3)]">Ninguna fallada{filtro === 'todos' ? '' : ' en este examen'}.</p>
          : (
            <ol className={cn(ficha, 'px-5 sm:px-6')}>
              {preguntas.slice(0, todas ? 200 : 12).map((q) => (
                <li key={`${q.manual}/${q.id}`} className="grid gap-x-5 gap-y-1.5 border-t border-[var(--ls-linea)] py-4 first:border-t-0 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
                  <div>
                    <p className="text-[15px] font-semibold tabular-nums text-[var(--ls-t1)]">{q.falladas} de {q.preguntadas}</p>
                    <div className="mt-1.5 h-[3px] w-24 overflow-hidden rounded-full bg-[var(--ls-sup3)]" aria-hidden><div className="h-full rounded-full bg-[var(--ls-e-rojo)]" style={{ width: `${(q.falladas / q.preguntadas) * 100}%` }} /></div>
                    <p className="mt-1 text-[12.5px] text-[var(--ls-t4)]">{q.personas === 1 ? '1 persona' : `${q.personas} personas`}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[15px] leading-[1.5] text-[var(--ls-t1)]">{q.pregunta}</p>
                    <Link href={`/dashboard/sops/${q.manual}?s=${q.seccion}`} className={cn('mt-1 inline-flex items-center gap-1.5 rounded-[4px] text-[13px] text-[var(--ls-t3)] hover:text-[var(--ls-acc)]', FOCO)}>
                      {corto.get(q.manual) ?? q.manual}{q.donde && <> · {q.donde}</>} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                  </div>
                </li>
              ))}
              {preguntas.length > 12 && (
                <li className="border-t border-[var(--ls-linea)] py-3">
                  <button type="button" onClick={() => setTodas((x) => !x)} className={cn('rounded-[6px] text-[13.5px] font-medium text-[var(--ls-t2)] hover:text-[var(--ls-acc)]', FOCO)}>
                    {todas ? 'Ver solo las 12 primeras' : `Ver las ${Math.min(preguntas.length, 200)}`}
                  </button>
                </li>
              )}
            </ol>
          )}
      </section>
    </div>
  )
}

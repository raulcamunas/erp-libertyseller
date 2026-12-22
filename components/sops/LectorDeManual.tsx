'use client'
/**
 * EL LECTOR: el manual entero llega de una vez y se lee sección a sección, sin esperas al pasar de una a otra. La sección va en la dirección (?s=auto): se puede mandar un enlace y
 * «atrás» funciona. Flechas ← → para pasar página. Lo leído y por dónde ibas se recuerdan en este navegador (progreso.ts).
 */
import Link from 'next/link'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronDown, ExternalLink, List, Search, X } from 'lucide-react'
import { Boton, FOCO, PanelLateral } from '@/components/ui-ls'
import { cn } from '@/lib/utils'
import { contiene, minutosDe, plano, recorte, seccionesDe, textosDe } from '@/lib/sops/texto'
import type { Manual, MedidaDeCaptura, Seccion } from '@/lib/sops/tipos'
import { Bloques } from './Bloques'
import { AvisoDeBloqueo, BotonDeBloqueo, type EstadoDeBloqueo } from './Bloqueo'
import { BotonDeHoja, useHoja, type Hoja } from './Hoja'
import { guardarUltima, useLeidas } from './progreso'
import { clicLimpio, ContextoDelManual } from './Texto'

interface PropsDelIndice { manual: Manual; actual: string; leidas: Set<string>; irA: (id: string) => void; className?: string }

function Indice({ manual, actual, leidas, irA, className }: PropsDelIndice) {
  const [q, setQ] = useState('')
  const parteActual = manual.partes.findIndex((p) => p.s.some((s) => s.id === actual))
  const [abiertas, setAbiertas] = useState<Set<number>>(new Set([parteActual]))
  useEffect(() => setAbiertas((p) => (p.has(parteActual) ? p : new Set(p).add(parteActual))), [parteActual])
  const fila = useRef<HTMLAnchorElement>(null)
  const caja = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLOListElement>(null)
  const [marca, setMarca] = useState<{ y: number; h: number } | null>(null)
  // La raya naranja va a la fila de la sección en la que estás (si su parte está cerrada, se esconde)
  useLayoutEffect(() => {
    const f = fila.current, l = lista.current
    if (!f || !l || !l.contains(f)) { setMarca(null); return }
    // Se suma por la cadena de padres: mientras una parte se despliega, su lista es la referencia de la fila y no la lista de fuera
    let y = 0
    for (let e: HTMLElement | null = f; e && e !== l; e = e.offsetParent as HTMLElement | null) y += e.offsetTop
    setMarca({ y: y + 6, h: f.offsetHeight - 12 })
  }, [actual, abiertas, q])
  // La sección en la que estás, siempre a la vista dentro del índice (sin mover la página)
  useEffect(() => {
    const f = fila.current, c = caja.current
    if (!f || !c) return
    const a = f.getBoundingClientRect(), b = c.getBoundingClientRect()
    if (a.top < b.top + 8 || a.bottom > b.bottom - 24) c.scrollTop += a.top - b.top - b.height / 2.6
  }, [actual, abiertas])
  const textos = useMemo(() => new Map(seccionesDe(manual).map((s) => [s.id, `${s.titulo} · ${s.b.flatMap(textosDe).map((t) => plano(t)).join(' ')}`])), [manual])
  const busca = q.trim().length > 1
  const halladas = busca ? seccionesDe(manual).filter((s) => contiene(textos.get(s.id) ?? '', q)) : []
  const enlace = (s: Seccion, extra?: string) => {
    const activa = s.id === actual
    return (
      <a
        ref={activa && !extra ? fila : undefined}
        href={`/dashboard/sops/${manual.id}?s=${s.id}`}
        aria-current={activa ? 'page' : undefined}
        onClick={(e) => { if (clicLimpio(e)) { e.preventDefault(); irA(s.id) } }}
        className={cn(
          'flex gap-2.5 rounded-[9px] px-2.5 py-[7px] text-[13.5px] leading-[1.4] transition-colors [@media(pointer:coarse)]:py-2.5', FOCO,
          activa ? 'sop-indice-activa bg-[var(--ls-sup3)] font-semibold text-[var(--ls-t1)]' : 'text-[var(--ls-t3)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]',
        )}
      >
        <span className={cn('w-[1.35rem] shrink-0 tabular-nums', activa ? 'text-[var(--ls-acc)]' : 'text-[var(--ls-t4)]')}>{s.n}</span>
        <span className="min-w-0 flex-1">
          {s.titulo}
          {extra && <span className="mt-0.5 block text-[12.5px] font-normal leading-[1.45] text-[var(--ls-t4)]">{extra}</span>}
        </span>
        {leidas.has(s.id) && <Check className="sop-check mt-[3px] h-3.5 w-3.5 shrink-0 text-[var(--ls-t4)]" aria-label="Leída" />}
      </a>
    )
  }
  return (
    <nav aria-label="Índice del manual" className={cn('flex min-h-0 flex-col', className)}>
      <div className="shrink-0 pb-3">
        <label className="flex h-10 items-center gap-2 rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-3 focus-within:border-[var(--ls-acc-graf)]">
          <Search className="h-4 w-4 shrink-0 text-[var(--ls-t4)]" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQ('') }} placeholder="Buscar en este manual" aria-label="Buscar en este manual" className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)] [@media(pointer:coarse)]:text-[16px]" />
          {q && <button type="button" onClick={() => setQ('')} aria-label="Borrar la búsqueda" className="text-[var(--ls-t4)] hover:text-[var(--ls-t1)]"><X className="h-4 w-4" aria-hidden /></button>}
        </label>
      </div>
      <div ref={caja} className="sop-indice min-h-0 flex-1 lg:overflow-y-auto lg:overscroll-contain lg:pb-6 lg:pr-1">
      {busca ? (
        halladas.length
          ? <ul className="space-y-0.5">{halladas.map((s) => <li key={s.id}>{enlace(s, recorte((textos.get(s.id) ?? '').slice(s.titulo.length + 3), q, 90))}</li>)}</ul>
          : <p className="px-2.5 py-3 text-[13.5px] text-[var(--ls-t3)]">No sale en este manual. Prueba con otra palabra o búscala en el <Link href="/dashboard/sops?v=glosario" className="sop-enlace">glosario</Link>.</p>
      ) : (
        <ol ref={lista} className="sop-indice-lista relative space-y-1 pl-2.5">
          <span aria-hidden className="sop-marca-indice pointer-events-none absolute left-0 top-0 w-[2px] rounded-full bg-[var(--ls-acc-graf)]" style={{ transform: `translateY(${marca?.y ?? 0}px)`, height: marca?.h ?? 0, opacity: marca ? 1 : 0 }} />
          {manual.partes.map((p, i) => {
            const abierta = abiertas.has(i)
            const hechas = p.s.filter((s) => leidas.has(s.id)).length
            return (
              <li key={p.titulo}>
                <button
                  type="button"
                  aria-expanded={abierta}
                  onClick={() => setAbiertas((x) => { const n = new Set(x); if (n.has(i)) n.delete(i); else n.add(i); return n })}
                  className={cn('flex w-full items-center gap-2 rounded-[9px] px-2.5 py-2 text-left text-[13.5px] font-semibold text-[var(--ls-t1)] hover:bg-[var(--ls-sup2)] [@media(pointer:coarse)]:py-3', FOCO)}
                >
                  <span className="min-w-0 flex-1">{p.titulo}</span>
                  <span className="text-[12px] font-normal tabular-nums text-[var(--ls-t4)]">{hechas > 0 ? `${hechas}/${p.s.length}` : p.s.length}</span>
                  <ChevronDown className={cn('h-4 w-4 shrink-0 text-[var(--ls-t4)] transition-transform', !abierta && '-rotate-90')} aria-hidden />
                </button>
                {abierta && <ol className="sop-despliega mb-2 mt-0.5 space-y-px">{p.s.map((s) => <li key={s.id}>{enlace(s)}</li>)}</ol>}
              </li>
            )
          })}
        </ol>
      )}
      </div>
    </nav>
  )
}

/** Los bloques entran al bajar (sops.css, `.sop-revela`): los que se ven al abrir la sección, uno detrás de otro; los demás, cuando llegan a la pantalla */
function useRevelar(caja: React.RefObject<HTMLElement>, clave: string) {
  useEffect(() => {
    const el = caja.current
    if (!el || typeof IntersectionObserver === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let primera = true
    const obs = new IntersectionObserver((entradas) => {
      let orden = 0
      for (const e of entradas) {
        if (!e.isIntersecting) continue
        const b = e.target as HTMLElement
        b.style.setProperty('--d', primera ? `${Math.min(orden++, 7) * 60}ms` : '0ms')
        b.classList.add('sop-visto')
        obs.unobserve(b)
      }
      primera = false
    }, { rootMargin: '0px 0px -6% 0px' })
    el.querySelectorAll('.sop-revela').forEach((b) => obs.observe(b))
    el.classList.add('sop-anima')
    return () => obs.disconnect()
  }, [caja, clave])
}

const tiempo = (min: number) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ''}`.trim())

export function LectorDeManual({ manual, capturas, inicial, app, hoja: hojaInicial, esAdmin = false, bloqueo = null, examen = null }: {
  manual: Manual
  /** Los administradores pueden bloquearlo mientras se revisa (lib/sops/bloqueos.ts) */
  esAdmin?: boolean
  bloqueo?: EstadoDeBloqueo | null
  capturas: Record<string, MedidaDeCaptura>
  inicial: string
  /** La aplicación de la que habla el manual, si quien lee la tiene */
  app: { nombre: string; ruta: string } | null
  hoja?: Hoja
  /** Cuántas preguntas tiene su examen; sin examen, null. Al acabar la última sección se ofrece hacerlo */
  examen?: number | null
}) {
  const todas = useMemo(() => seccionesDe(manual), [manual])
  const [actual, setActual] = useState(inicial)
  const [sentido, setSentido] = useState<'adelante' | 'atras' | ''>('')
  const [avance, setAvance] = useState(0)
  const hoja = useHoja(hojaInicial)
  const cuerpo = useRef<HTMLDivElement>(null)
  const [panel, setPanel] = useState(false)
  const { leidas, marcar } = useLeidas(manual.id)
  const articulo = useRef<HTMLElement>(null)
  const pie = useRef<HTMLDivElement>(null)

  const i = Math.max(0, todas.findIndex((s) => s.id === actual))
  const s = todas[i]
  const parte = manual.partes.find((p) => p.s.includes(s)) ?? manual.partes[0]
  const antes = todas[i - 1], sigue = todas[i + 1]

  const numeros = useMemo(() => new Map(todas.map((x) => [x.id, x.n])), [todas])
  const numero = useCallback((id: string) => numeros.get(id), [numeros])

  /** Al principio de la sección, por debajo de la cabecera del módulo. Solo si esa línea ha quedado por encima */
  const subir = useCallback(() => {
    const a = articulo.current
    if (!a) return
    const y = a.getBoundingClientRect().top + window.scrollY - (window.innerWidth < 1024 ? 84 : 28)
    if (window.scrollY > y) window.scrollTo({ top: Math.max(0, y) })
  }, [])
  const irA = useCallback((id: string) => {
    setPanel(false)
    if (!numeros.has(id)) return
    if (id !== actual) window.history.pushState(null, '', `/dashboard/sops/${manual.id}?s=${id}`)
    setSentido(todas.findIndex((x) => x.id === id) < todas.findIndex((x) => x.id === actual) ? 'atras' : 'adelante')
    setActual(id)
    requestAnimationFrame(subir)
  }, [actual, manual.id, numeros, subir, todas])

  // «Atrás» y «adelante» del navegador
  useEffect(() => {
    const alVolver = () => {
      const id = new URLSearchParams(window.location.search).get('s')
      setActual(id && numeros.has(id) ? id : todas[0].id)
      requestAnimationFrame(subir)
    }
    window.addEventListener('popstate', alVolver)
    return () => window.removeEventListener('popstate', alVolver)
  }, [numeros, subir, todas])

  useEffect(() => guardarUltima(manual.id, s.id), [manual.id, s.id])
  useRevelar(cuerpo, s.id)

  // La barra de arriba: por qué sección vas y cuánto llevas de esta
  useEffect(() => {
    let marco = 0
    const medir = () => {
      marco = 0
      const a = articulo.current
      if (!a) return
      const r = a.getBoundingClientRect()
      const recorrido = r.height - window.innerHeight * 0.6
      setAvance(recorrido > 0 ? Math.min(1, Math.max(0, -r.top / recorrido)) : 1)
    }
    const alMover = () => { if (!marco) marco = requestAnimationFrame(medir) }
    medir()
    window.addEventListener('scroll', alMover, { passive: true })
    window.addEventListener('resize', alMover)
    return () => { cancelAnimationFrame(marco); window.removeEventListener('scroll', alMover); window.removeEventListener('resize', alMover) }
  }, [s.id])

  // Leída: cuando el final de la sección lleva cuatro segundos a la vista (una corta cabe entera en la pantalla y no por eso está leída nada más abrirla)
  useEffect(() => {
    const el = pie.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    let t = 0
    const obs = new IntersectionObserver(([e]) => { window.clearTimeout(t); if (e.isIntersecting) t = window.setTimeout(() => marcar(s.id), 4000) })
    obs.observe(el)
    return () => { window.clearTimeout(t); obs.disconnect() }
  }, [s.id, marcar])

  const siguiente = useCallback(() => { if (sigue) { marcar(s.id); irA(sigue.id) } else marcar(s.id) }, [irA, marcar, s.id, sigue])
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.defaultPrevented) return
      const el = e.target as HTMLElement | null
      if (el?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [role="tablist"]') || document.querySelector('[data-sop-grande], [role="dialog"]')) return
      if (e.key === 'ArrowRight' && sigue) { e.preventDefault(); siguiente() }
      if (e.key === 'ArrowLeft' && antes) { e.preventDefault(); irA(antes.id) }
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [antes, irA, sigue, siguiente])

  const contexto = useMemo(() => ({ manual: manual.id, numero, irA }), [manual.id, numero, irA])
  const pasar = 'sop-pasar group flex min-w-0 flex-1 flex-col gap-1.5 rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-5 py-4 text-left shadow-[var(--ls-sombra-1)] transition-[border-color,box-shadow] hover:border-[var(--ls-linea2)] hover:shadow-[var(--ls-sombra-2)] sm:px-6 sm:py-5'
  const indice = { manual, actual: s.id, leidas, irA }

  const migas = 'rounded-[4px] hover:text-[var(--ls-t1)]'
  return (
    <ContextoDelManual.Provider value={contexto}>
      <div className={cn('sop', hoja.clase)}>
        <header className="sop-cabecera sop-entra mb-9 lg:mb-11">
          <nav aria-label="Migas" className="flex items-center gap-2 text-[13px] text-[var(--ls-t3)]">
            <Link href="/dashboard/sops" className={cn(migas, FOCO)}>SOP&apos;s</Link><span aria-hidden className="text-[var(--ls-t4)]">/</span><span className="truncate text-[var(--ls-t2)]">{manual.corto}</span>
          </nav>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
            <div className="min-w-0">
              <p className="text-[24px] font-semibold leading-[1.15] tracking-[-0.03em] text-[var(--ls-t1)] [text-wrap:balance] sm:text-[30px]">{manual.titulo}</p>
              <p className="mt-1.5 text-[13.5px] text-[var(--ls-t3)]">{todas.length} secciones · {tiempo(minutosDe(todas))} · {manual.version}</p>
            </div>
            <div className="sop-no-imprimir flex flex-wrap gap-2">
              <Boton icono={List} className="lg:hidden" onClick={() => setPanel(true)}>Índice</Boton>
              <BotonDeHoja {...hoja} />
              {esAdmin && !bloqueo && <BotonDeBloqueo manual={manual.id} titulo={manual.corto} bloqueado={false} />}
              {app && <Boton asChild icono={ExternalLink}><Link href={app.ruta}>Abrir {app.nombre}</Link></Boton>}
            </div>
          </div>
        </header>
        {esAdmin && bloqueo && <AvisoDeBloqueo manual={manual.id} titulo={manual.corto} bloqueo={bloqueo} />}
        <div className="lg:grid lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-12">
          <Indice {...indice} className="sop-no-imprimir sticky top-6 hidden max-h-[calc(100vh-3rem)] self-start lg:flex" />
          <article ref={articulo} aria-labelledby="titulo-de-la-seccion" className="sop-ancho min-w-0 pb-16">
            {/* Pegada arriba mientras se lee: la sección en la que vas y lo que llevas de ella */}
            <div className="sop-barra-pegada sop-no-imprimir sticky top-[var(--cab-hueco,0px)] z-10 -mt-2 bg-[var(--ls-fondo)] py-2 lg:top-0">
              <div className="h-[3px] overflow-hidden rounded-full bg-[var(--ls-sup3)]" role="progressbar" aria-label="Por dónde vas en el manual" aria-valuemin={1} aria-valuemax={todas.length} aria-valuenow={i + 1}>
                <div className="sop-lectura h-full rounded-full bg-[var(--ls-acc-graf)]" style={{ width: `${((i + avance) / todas.length) * 100}%` }} />
              </div>
            </div>
            <div key={s.id} ref={cuerpo}>
              <div className={cn('sop-titular', sentido === 'adelante' ? 'sop-adelante' : sentido === 'atras' ? 'sop-atras' : 'sop-entra')}>
                <p className="sop-rotulo mt-7 flex flex-wrap items-center gap-x-2"><span className="tabular-nums text-[var(--ls-acc)]">{s.n}</span><span aria-hidden className="text-[var(--ls-t4)]">·</span>{parte.titulo}<span aria-hidden className="text-[var(--ls-t4)]">·</span><span className="tabular-nums">{minutosDe([s])} min</span></p>
                <h1 id="titulo-de-la-seccion" className="mt-3 text-[31px] font-semibold leading-[1.1] tracking-[-0.035em] text-[var(--ls-t1)] [text-wrap:balance] sm:text-[42px]">{s.titulo}</h1>
                <div className="sop-regla mb-8 mt-5" />
              </div>
              <Bloques seccion={s} capturas={capturas} />
            </div>
            <div ref={pie} className="sop-no-imprimir mt-14 flex flex-col-reverse gap-3 sm:flex-row">
              {antes && (
                <button type="button" onClick={() => irA(antes.id)} className={cn(pasar, FOCO)}>
                  <span className="flex items-center gap-1.5 text-[13px] text-[var(--ls-t4)]"><ArrowLeft className="sop-flecha-atras h-3.5 w-3.5" aria-hidden /> Anterior</span>
                  <span className="text-[15.5px] font-semibold leading-snug text-[var(--ls-t1)]">{antes.titulo}</span>
                </button>
              )}
              {sigue ? (
                <button type="button" onClick={siguiente} className={cn(pasar, FOCO, 'sm:items-end sm:text-right')}>
                  <span className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--ls-acc)]">Siguiente <ArrowRight className="sop-flecha h-3.5 w-3.5" aria-hidden /></span>
                  <span className="text-[15.5px] font-semibold leading-snug text-[var(--ls-t1)]">{sigue.titulo}</span>
                </button>
              ) : (
                <Link href={examen ? `/dashboard/sops/${manual.id}/examen` : '/dashboard/sops'} onClick={() => marcar(s.id)} className={cn(pasar, FOCO, 'sm:items-end sm:text-right')}>
                  <span className="flex items-center gap-1.5 text-[13px] font-medium text-[var(--ls-acc)]">Has llegado al final{examen && <ArrowRight className="sop-flecha h-3.5 w-3.5" aria-hidden />}</span>
                  <span className="text-[15.5px] font-semibold text-[var(--ls-t1)]">{examen ? `Hacer el examen · ${examen} preguntas` : 'Volver a los manuales'}</span>
                </Link>
              )}
            </div>
            <p className="mt-4 hidden text-[13px] text-[var(--ls-t4)] lg:block">También puedes pasar de sección con las flechas <kbd>←</kbd> <kbd>→</kbd> del teclado.</p>
            {/* En el móvil, abajo y siempre a mano: atrás, el índice y adelante */}
            <div className="sop-no-imprimir sticky bottom-[calc(var(--barra-hueco,0px)+12px)] z-10 mt-8 flex items-center gap-2 rounded-[16px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] p-1.5 shadow-[var(--ls-sombra-3)] lg:hidden">
              <button type="button" disabled={!antes} onClick={() => antes && irA(antes.id)} aria-label="Sección anterior" className={cn('flex h-11 w-11 items-center justify-center rounded-[11px] text-[var(--ls-t2)] disabled:opacity-35', FOCO)}><ArrowLeft className="h-5 w-5" aria-hidden /></button>
              <button type="button" onClick={() => setPanel(true)} className={cn('flex h-11 min-w-0 flex-1 items-center justify-center gap-2 rounded-[11px] text-[14px] font-medium text-[var(--ls-t1)]', FOCO)}><List className="h-4 w-4 shrink-0" aria-hidden /><span className="truncate">Índice · {i + 1} de {todas.length}</span></button>
              <button type="button" disabled={!sigue} onClick={siguiente} aria-label="Sección siguiente" className={cn('flex h-11 w-11 items-center justify-center rounded-[11px] bg-[var(--ls-acc-relleno)] text-[var(--ls-acc-tinta)] disabled:opacity-35', FOCO)}><ArrowRight className="h-5 w-5" aria-hidden /></button>
            </div>
          </article>
        </div>
        <PanelLateral abierto={panel} onCambio={setPanel} titulo="Índice" descripcion={manual.titulo} icono={List}>
          <Indice {...indice} />
        </PanelLateral>
      </div>
    </ContextoDelManual.Provider>
  )
}

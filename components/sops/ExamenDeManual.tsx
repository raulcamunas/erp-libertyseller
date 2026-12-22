'use client'
/**
 * EL EXAMEN DE UN MANUAL (Raúl, 22 dic 2026). Llegan las preguntas barajadas y sin la respuesta buena; al entregar, corrige el servidor
 * (app/api/sops/examen) y devuelve la nota. Repetir pide al servidor otra tanda (router.refresh): la página cambia la `key` y esto empieza de cero.
 */
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useTransition } from 'react'
import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from 'lucide-react'
import { Boton, FOCO } from '@/components/ui-ls'
import { cn } from '@/lib/utils'
import type { PreguntaParaHacer, Resultado } from '@/lib/sops/examen'
import { BotonDeHoja, useHoja, type Hoja } from './Hoja'

export interface NotaPrevia { intentos: number; aprobado: string | null; mejor: { aciertos: number; total: number } }

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })

function Opcion({ nombre, id, texto, elegida, onElegir, letra }: { nombre: string; id: string; texto: string; elegida: boolean; onElegir: () => void; letra: string }) {
  return (
    <label className={cn(
      'group flex cursor-pointer items-start gap-3.5 rounded-[14px] border px-4 py-3.5 transition-[border-color,background-color] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--ls-acc-graf)] [@media(pointer:coarse)]:min-h-[48px]',
      elegida ? 'border-[var(--ls-acc-borde)] bg-[var(--ls-acc-suave)]' : 'border-[var(--ls-linea)] hover:border-[var(--ls-linea2)] hover:bg-[var(--ls-sup2)]',
    )}>
      <input type="radio" name={nombre} value={id} checked={elegida} onChange={onElegir} className="sr-only" />
      <span aria-hidden className={cn(
        'mt-[1px] flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[12px] font-semibold tabular-nums transition-colors',
        elegida ? 'border-[var(--ls-acc)] bg-[var(--ls-acc)] text-[var(--ls-acc-tinta)]' : 'border-[var(--ls-linea2)] text-[var(--ls-t3)]',
      )}>{letra}</span>
      <span className={cn('text-[15.5px] leading-[1.5]', elegida ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t2)]')}>{texto}</span>
    </label>
  )
}

function Corregido({ manual, r, repetir, repitiendo }: { manual: string; r: Resultado; repetir: () => void; repitiendo: boolean }) {
  const pleno = r.falladas.length === 0
  return (
    <div className="space-y-5">
      <section aria-live="polite" className="sop-entra rounded-[24px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-7 shadow-[var(--ls-sombra-1)] sm:p-9">
        <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
          <span aria-hidden className={cn('flex h-14 w-14 shrink-0 items-center justify-center rounded-full border', r.aprobado ? 'border-[var(--ls-e-verde)] text-[var(--ls-e-verde)]' : 'border-[var(--ls-linea2)] text-[var(--ls-t2)]')}>
            {r.aprobado ? <Check className="h-7 w-7" /> : <RotateCcw className="h-6 w-6" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="sop-rotulo">{r.aprobado ? 'Aprobado' : 'Todavía no'}</p>
            <p className="mt-1.5 text-[40px] font-semibold leading-none tracking-[-0.04em] text-[var(--ls-t1)] tabular-nums">{r.aciertos} <span className="text-[22px] font-medium tracking-[-0.02em] text-[var(--ls-t3)]">de {r.total}</span></p>
          </div>
        </div>
        <p className="mt-5 max-w-[620px] text-[15.5px] leading-[1.6] text-[var(--ls-t2)]">
          {r.aprobado
            ? pleno ? 'Sin un solo fallo. Queda apuntado.' : 'Queda apuntado. Abajo tienes las que fallaste, con la respuesta buena y dónde se explica.'
            : `Hacen falta ${r.hacenFalta}. Repasa las secciones de las que has fallado y vuelve a intentarlo: las preguntas salen en otro orden y alguna cambia.`}
        </p>
        <div className="mt-7 flex flex-wrap gap-2">
          {r.aprobado
            ? <><Boton asChild variante="primario" icono={ArrowLeft}><Link href="/dashboard/sops">Volver a los SOP&apos;s</Link></Boton><Boton icono={RotateCcw} cargando={repitiendo} onClick={repetir}>Hacerlo otra vez</Boton></>
            : <><Boton variante="primario" icono={RotateCcw} cargando={repitiendo} onClick={repetir}>Repetir el examen</Boton><Boton asChild icono={ArrowLeft}><Link href={`/dashboard/sops/${manual}`}>Volver al manual</Link></Boton></>}
        </div>
      </section>
      {!pleno && (
        <section aria-labelledby="falladas" className="sop-entra rounded-[24px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-7 shadow-[var(--ls-sombra-1)] sm:p-9" style={{ ['--d' as string]: '90ms' }}>
          <h2 id="falladas" className="text-[19px] font-semibold tracking-[-0.02em] text-[var(--ls-t1)]">{r.falladas.length === 1 ? 'La que fallaste' : `Las ${r.falladas.length} que fallaste`}</h2>
          <ol className="mt-4">
            {r.falladas.map((f) => (
              <li key={f.id} className="border-t border-[var(--ls-linea)] py-5 first:border-t-0 first:pt-2">
                <p className="text-[16px] font-semibold leading-[1.45] text-[var(--ls-t1)]">{f.pregunta}</p>
                <p className="mt-2.5 flex items-start gap-2 text-[14.5px] leading-[1.5] text-[var(--ls-t2)]">
                  <X className="mt-[3px] h-4 w-4 shrink-0 text-[var(--ls-e-rojo)]" aria-hidden />
                  <span><span className="text-[var(--ls-t4)]">Contestaste: </span>{f.elegida ?? 'nada'}</span>
                </p>
                {f.correcta && (
                  <p className="mt-1.5 flex items-start gap-2 text-[14.5px] leading-[1.5] text-[var(--ls-t1)]">
                    <Check className="mt-[3px] h-4 w-4 shrink-0 text-[var(--ls-e-verde)]" aria-hidden />
                    <span><span className="text-[var(--ls-t4)]">La buena: </span>{f.correcta}{f.por && <span className="text-[var(--ls-t3)]"> {f.por}</span>}</span>
                  </p>
                )}
                {f.donde && (
                  <Link href={`/dashboard/sops/${manual}?s=${f.seccion}`} className={cn('mt-3 inline-flex items-center gap-1.5 rounded-[4px] text-[13.5px] font-medium text-[var(--ls-acc)] hover:underline', FOCO)}>
                    Repásalo: {f.donde} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Link>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  )
}

export function ExamenDeManual({ manual, preguntas, hacenFalta, nota, hoja: hojaInicial }: {
  manual: { id: string; titulo: string; corto: string }
  preguntas: PreguntaParaHacer[]
  hacenFalta: number
  nota: NotaPrevia | null
  hoja?: Hoja
}) {
  const hoja = useHoja(hojaInicial)
  const router = useRouter()
  const [elegidas, setElegidas] = useState<Record<string, string>>({})
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [resultado, setResultado] = useState<Resultado | null>(null)
  const [repitiendo, empezarDeNuevo] = useTransition()
  const inicio = useRef(Date.now())
  useEffect(() => { inicio.current = Date.now() }, [])

  const hechas = preguntas.filter((p) => elegidas[p.id]).length
  const listo = hechas === preguntas.length

  const entregar = async () => {
    if (!listo || enviando) return
    setEnviando(true)
    setError(null)
    try {
      const r = await fetch('/api/sops/examen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ manual: manual.id, preguntas: preguntas.map((p) => p.id), respuestas: elegidas, segundos: (Date.now() - inicio.current) / 1000 }),
      })
      const d = (await r.json().catch(() => null)) as { resultado?: Resultado; error?: string } | null
      if (!r.ok || !d?.resultado) { setError(d?.error ?? 'No se ha podido entregar. Vuelve a probar en un momento.'); return }
      setResultado(d.resultado)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setError('Sin conexión: no se ha podido entregar. Tus respuestas siguen aquí; vuelve a probar.')
    } finally {
      setEnviando(false)
    }
  }
  const repetir = () => empezarDeNuevo(() => { window.scrollTo({ top: 0 }); router.refresh() })

  const antes = nota?.aprobado
    ? `Ya lo aprobaste el ${fecha(nota.aprobado)}. Tu mejor nota: ${nota.mejor.aciertos} de ${nota.mejor.total}.`
    : nota ? `${nota.intentos === 1 ? 'Llevas 1 intento' : `Llevas ${nota.intentos} intentos`}. Tu mejor nota: ${nota.mejor.aciertos} de ${nota.mejor.total}.` : null

  return (
    <div className={cn('sop pb-16', hoja.clase)}>
      <header className="sop-cabecera sop-entra mb-9">
        <nav aria-label="Migas" className="flex items-center gap-2 text-[13px] text-[var(--ls-t3)]">
          <Link href="/dashboard/sops" className={cn('rounded-[4px] hover:text-[var(--ls-t1)]', FOCO)}>SOP&apos;s</Link><span aria-hidden className="text-[var(--ls-t4)]">/</span>
          <Link href={`/dashboard/sops/${manual.id}`} className={cn('truncate rounded-[4px] hover:text-[var(--ls-t1)]', FOCO)}>{manual.corto}</Link><span aria-hidden className="text-[var(--ls-t4)]">/</span>
          <span className="text-[var(--ls-t2)]">Examen</span>
        </nav>
        <div className="mt-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <p className="sop-rotulo">Examen</p>
            <h1 className="mt-2 text-[28px] font-semibold leading-[1.12] tracking-[-0.035em] text-[var(--ls-t1)] [text-wrap:balance] sm:text-[36px]">{manual.titulo}</h1>
            <p className="mt-2 text-[14px] leading-[1.55] text-[var(--ls-t3)]">{preguntas.length} preguntas · apruebas con {hacenFalta} · lo puedes repetir las veces que haga falta{antes ? <><br className="sm:hidden" /><span className="hidden sm:inline"> · </span><span className="text-[var(--ls-t2)]">{antes}</span></> : null}</p>
          </div>
          <BotonDeHoja {...hoja} />
        </div>
      </header>

      <div className="mx-auto max-w-[820px]">
        {resultado ? <Corregido manual={manual.id} r={resultado} repetir={repetir} repitiendo={repitiendo} /> : (
          <>
            <ol className="space-y-5">
              {preguntas.map((p, i) => (
                <li key={p.id} className="sop-entra" style={{ ['--d' as string]: `${Math.min(i, 4) * 60}ms` }}>
                  <fieldset className="rounded-[24px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-6 shadow-[var(--ls-sombra-1)] sm:p-8">
                    <legend className="sr-only">Pregunta {i + 1} de {preguntas.length}</legend>
                    <p aria-hidden className="sop-rotulo flex items-center gap-2"><span className="tabular-nums text-[var(--ls-acc)]">{String(i + 1).padStart(2, '0')}</span><span className="text-[var(--ls-t4)]">de {preguntas.length}</span></p>
                    <p className="mt-2.5 text-[18px] font-semibold leading-[1.4] tracking-[-0.012em] text-[var(--ls-t1)] [text-wrap:pretty]">{p.t}</p>
                    <div role="radiogroup" aria-label={p.t} className="mt-5 grid gap-2.5">
                      {p.opciones.map((o, j) => (
                        <Opcion key={o.id} nombre={`p-${p.id}`} id={o.id} texto={o.t} letra={'ABCD'[j]} elegida={elegidas[p.id] === o.id} onElegir={() => setElegidas((x) => ({ ...x, [p.id]: o.id }))} />
                      ))}
                    </div>
                  </fieldset>
                </li>
              ))}
            </ol>
            {/* Abajo y siempre a la vista: cuántas llevas y entregar */}
            <div className="sticky bottom-[calc(var(--barra-hueco,0px)+16px)] z-10 mt-8 rounded-[18px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] p-3 pl-5 shadow-[var(--ls-sombra-3)]">
              <div className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-medium text-[var(--ls-t1)] tabular-nums">{hechas} de {preguntas.length} contestadas</p>
                  <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-[var(--ls-sup3)]" role="progressbar" aria-label="Preguntas contestadas" aria-valuemin={0} aria-valuemax={preguntas.length} aria-valuenow={hechas}>
                    <div className="h-full rounded-full bg-[var(--ls-acc-graf)] transition-[width] duration-300" style={{ width: `${(hechas / preguntas.length) * 100}%` }} />
                  </div>
                </div>
                <Boton variante="primario" disabled={!listo} cargando={enviando} onClick={entregar} title={listo ? undefined : 'Contesta todas para entregar'}>Entregar</Boton>
              </div>
              {error && <p role="alert" className="mt-2.5 text-[13.5px] leading-[1.5] text-[var(--ls-e-rojo)]">{error}</p>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

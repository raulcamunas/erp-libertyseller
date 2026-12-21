'use client'
/** El texto de los manuales: negrita, cursiva, código, resaltado, subrayado, enlaces a otra sección y términos del glosario que se abren al pulsarlos */
import Link from 'next/link'
import { createContext, Fragment, useContext, useMemo, type MouseEvent, type ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { GLOSARIO, TEMAS } from '@/lib/sops/glosario'
import { piezas, type Pieza } from '@/lib/sops/texto'

interface Contexto { manual: string; numero: (id: string) => string | undefined; irA: (id: string) => void }
export const ContextoDelManual = createContext<Contexto>({ manual: '', numero: () => undefined, irA: () => {} })

const DE = new Map(GLOSARIO.map((t) => [t.t, t]))
/** Un clic normal cambia de sección sin recargar; con Cmd/Ctrl o la rueda, el navegador abre otra pestaña */
export const clicLimpio = (e: MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey

export function EnlaceASeccion({ id, children, className }: { id: string; children: ReactNode; className?: string }) {
  const { manual, irA } = useContext(ContextoDelManual)
  return (
    <a href={`/dashboard/sops/${manual}?s=${id}`} className={className ?? 'sop-enlace'} onClick={(e) => { if (clicLimpio(e)) { e.preventDefault(); irA(id) } }}>
      {children}
    </a>
  )
}

function TerminoConDefinicion({ termino, children }: { termino: string; children: ReactNode }) {
  const { manual, numero, irA } = useContext(ContextoDelManual)
  const t = DE.get(termino)
  if (!t) return <>{children}</>
  const [m, s] = t.ver?.split('/') ?? []
  const clase = 'mt-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--ls-acc)] hover:underline'
  return (
    <Popover>
      <PopoverTrigger asChild><button type="button" className="sop-termino">{children}</button></PopoverTrigger>
      <PopoverContent align="start" sideOffset={8} collisionPadding={12} className="w-[19rem] rounded-[14px] border-[var(--ls-linea2)] bg-[var(--ls-sup)] p-4 text-[var(--ls-t1)] shadow-[var(--ls-sombra-3)]">
        <p className="text-[11.5px] text-[var(--ls-t4)]">{TEMAS.find((x) => x.id === t.tema)?.texto}</p>
        <p className="mt-0.5 text-[15.5px] font-semibold tracking-[-0.01em]">{t.t}</p>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--ls-t2)]">{t.d}</p>
        {t.ej && <p className="mt-2 text-[13px] leading-relaxed text-[var(--ls-t3)]">{t.ej}</p>}
        {s && (m === manual
          ? <button type="button" className={clase} onClick={() => irA(s)}>Se explica en la sección {numero(s)} <ArrowRight className="h-3.5 w-3.5" aria-hidden /></button>
          : <Link href={`/dashboard/sops/${m}?s=${s}`} className={clase}>Leer dónde se explica <ArrowRight className="h-3.5 w-3.5" aria-hidden /></Link>)}
      </PopoverContent>
    </Popover>
  )
}

export function Piezas({ de }: { de: Pieza[] }) {
  return (
    <>
      {de.map((p, i) => {
        let x: ReactNode = p.t
        if (p.c) x = <code>{x}</code>
        if (p.i) x = <em>{x}</em>
        if (p.n) x = <strong>{x}</strong>
        if (p.g) x = <TerminoConDefinicion termino={p.g}>{x}</TerminoConDefinicion>
        if (p.a) x = <EnlaceASeccion id={p.a}>{x}</EnlaceASeccion>
        if (p.m) x = <Link href={`/dashboard/sops/${p.m.replace('/', '?s=')}`} className="sop-enlace">{x}</Link>
        if (p.u) x = <u>{x}</u>
        if (p.r) x = <mark>{x}</mark>
        return <Fragment key={i}>{x}</Fragment>
      })}
    </>
  )
}

/** Texto con marcas, sin glosario (títulos, tablas, pies) */
export function Texto({ t }: { t: string }) {
  const { numero } = useContext(ContextoDelManual)
  const ps = useMemo(() => piezas(t, numero), [t, numero])
  return <Piezas de={ps} />
}

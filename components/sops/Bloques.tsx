'use client'
/** Cada tipo de bloque de un manual (lib/sops/tipos.ts) pintado. Todo ocupa el ancho entero de la página (Raúl, 21 dic 2026); con sitio de sobra, sops.css sube la letra y pone las cosas en dos columnas */
import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronRight, Copy, Plus } from 'lucide-react'
import { Boton, FOCO } from '@/components/ui-ls'
import { cn } from '@/lib/utils'
import { GLOSARIO } from '@/lib/sops/glosario'
import { buscadorDeTerminos, conGlosario, piezas, type Pieza } from '@/lib/sops/texto'
import type { Bloque, MedidaDeCaptura, Seccion, Tabla } from '@/lib/sops/tipos'
import { CapturaDeSop } from './CapturaDeSop'
import { ContextoDelManual, Piezas, Texto } from './Texto'

const TERMINOS = buscadorDeTerminos(GLOSARIO)

function TablaDeSop({ b }: { b: Tabla }) {
  const cols = b.w.length
  const apilar = cols >= 3
  return (
    <div className="my-7">
      {/* En el móvil, una tabla de tres columnas o más se lee como fichas */}
      {apilar && (
        <ul className="space-y-3 sm:hidden">
          {b.rows.map((r, i) => (
            <li key={i} className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-4">
              <p className={cn('sop-texto !text-[15px] !leading-[1.45] font-semibold !text-[var(--ls-t1)]', b.naranja0 && 'tabular-nums !text-[var(--ls-acc)]')}><Texto t={r[0]} /></p>
              <dl className="mt-2.5 space-y-2.5">
                {r.slice(1).map((c, j) => c && (
                  <div key={j}>
                    {b.head?.[j + 1] && <dt className="text-[12px] text-[var(--ls-t4)]">{b.head[j + 1]}</dt>}
                    <dd className="sop-texto !text-[14.5px] !leading-[1.5]"><Texto t={c} /></dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
      <div className={cn('sop-tabla overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]', apilar && 'hidden sm:block')}>
        <table className="w-full table-fixed border-collapse text-left">
          <colgroup>{b.w.map((w, i) => <col key={i} style={{ width: `${w}%` }} />)}</colgroup>
          {b.head && (
            <thead>
              <tr className="bg-[var(--ls-sup2)]">
                {b.head.map((h, i) => <th key={i} scope="col" className="border-b border-[var(--ls-linea)] px-3.5 py-2.5 align-bottom text-[12.5px] font-semibold text-[var(--ls-t3)] sm:px-4"><Texto t={h} /></th>)}
              </tr>
            </thead>
          )}
          <tbody>
            {b.rows.map((r, i) => (
              <tr key={i} className={cn('transition-colors hover:bg-[var(--ls-sup2)] [&:not(:last-child)>td]:border-b [&>td]:border-[var(--ls-linea)]', b.fuerte?.includes(i) && 'bg-[var(--ls-sup2)]')}>
                {r.map((c, j) => (
                  <td key={j} className={cn(
                    'sop-texto sop-celda px-3.5 py-3 align-top !leading-[1.52] [overflow-wrap:break-word] sm:px-4',
                    j === 0 && 'font-semibold !text-[var(--ls-t1)]',
                    j === 0 && b.naranja0 && 'tabular-nums !text-[var(--ls-acc)]',
                    b.fuerte?.includes(i) && 'font-semibold !text-[var(--ls-t1)]',
                  )}><Texto t={c} /></td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function Preguntas({ l, oculta }: { l: string[][]; oculta?: boolean }) {
  if (!oculta) {
    return (
      <dl className="my-6 divide-y divide-[var(--ls-linea)] border-y border-[var(--ls-linea)]">
        {l.map(([p, r], i) => (
          <div key={i} className="sop-pregunta py-4">
            <dt className="text-[16px] font-semibold leading-snug text-[var(--ls-t1)]"><Texto t={p} /></dt>
            <dd className="sop-texto sop-caja mt-1.5"><Texto t={r} /></dd>
          </div>
        ))}
      </dl>
    )
  }
  return (
    <div className="my-6 divide-y divide-[var(--ls-linea)] border-y border-[var(--ls-linea)]">
      {l.map(([p, r], i) => (
        <details key={i} className="group">
          <summary className={cn('flex cursor-pointer list-none items-start justify-between gap-4 py-4 text-[16px] font-semibold leading-snug text-[var(--ls-t1)] [&::-webkit-details-marker]:hidden', FOCO)}>
            <span><Texto t={p} /></span>
            <Plus className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[var(--ls-t4)] transition-transform group-open:rotate-45" aria-hidden />
          </summary>
          <div className="sop-texto sop-caja pb-5 pr-8"><Texto t={r} /></div>
        </details>
      ))}
    </div>
  )
}

function ParaCopiar({ h, l }: { h: string; l: string[] }) {
  const [estado, setEstado] = useState<'' | 'copiado' | 'fallo'>('')
  const reloj = useRef<number>()
  useEffect(() => () => window.clearTimeout(reloj.current), [])
  const copiar = async () => {
    let ok = true
    try { await navigator.clipboard.writeText(l.join('\n')) } catch { ok = false }
    setEstado(ok ? 'copiado' : 'fallo')
    window.clearTimeout(reloj.current)
    reloj.current = window.setTimeout(() => setEstado(''), 2500)
  }
  return (
    <div className="sop-copiar my-7 overflow-hidden rounded-[14px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--ls-linea)] bg-[var(--ls-sup2)] py-2 pl-5 pr-2.5">
        <p className="text-[14px] font-semibold text-[var(--ls-t1)]">{h}</p>
        <Boton tamano="sm" icono={estado === 'copiado' ? Check : Copy} onClick={copiar}>{estado === 'copiado' ? 'Copiado' : estado === 'fallo' ? 'Selecciónalo a mano' : 'Copiar'}</Boton>
      </div>
      <div className="space-y-0 px-5 py-4 text-[15px] leading-[1.65] text-[var(--ls-t2)]">
        {/* Lo que va entre corchetes es lo que hay que cambiar */}
        {l.map((x, i) => x === '' ? <div key={i} className="h-3" /> : (
          <p key={i}>{x.split(/(\[[^\]]+\])/g).map((t, j) => t.startsWith('[') ? <span key={j} className="font-medium text-[var(--ls-acc)]">{t}</span> : t)}</p>
        ))}
      </div>
    </div>
  )
}

function Comprobaciones({ l }: { l: string[] }) {
  const [hechas, setHechas] = useState<Set<number>>(new Set())
  const alternar = (i: number) => setHechas((p) => { const n = new Set(p); if (n.has(i)) n.delete(i); else n.add(i); return n })
  return (
    <div className="my-6">
      <ul className="sop-lista-check overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
        {l.map((x, i) => (
          <li key={i} className="[&:not(:last-child)]:border-b border-[var(--ls-linea)]">
            <label className="flex cursor-pointer items-start gap-3.5 px-4 py-3 hover:bg-[var(--ls-sup2)]">
              <input type="checkbox" checked={hechas.has(i)} onChange={() => alternar(i)} className="mt-[4px] h-[17px] w-[17px] shrink-0 accent-[#FF6600]" />
              <span className={cn('sop-texto !text-[15px] !leading-[1.55]', hechas.has(i) && 'opacity-55')}><Texto t={x} /></span>
            </label>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[13px] text-[var(--ls-t4)]" aria-live="polite">{hechas.size === l.length ? 'Todo comprobado.' : `${hechas.size} de ${l.length}. Las marcas no se guardan: son para repasar ahora.`}</p>
    </div>
  )
}

function UnBloque({ b, marcado, capturas }: { b: Bloque; marcado: Pieza[][] | undefined; capturas: Record<string, MedidaDeCaptura> }) {
  switch (b.k) {
    case 'p':
      return <p className="sop-texto my-[1.05em]"><Piezas de={marcado?.[0] ?? []} /></p>
    case 'h2':
      return <h2 className="mb-3 mt-11 text-[21px] font-semibold leading-snug tracking-[-0.018em] text-[var(--ls-t1)] [text-wrap:balance]"><Texto t={b.t} /></h2>
    case 'ul':
      return (
        <ul className="sop-texto my-5 space-y-2.5">
          {b.l.map((_, i) => <li key={i} className="relative pl-6"><span aria-hidden className="absolute left-1 top-[0.72em] h-[6px] w-[6px] rounded-full bg-[var(--sop-o)]" /><Piezas de={marcado?.[i] ?? []} /></li>)}
        </ul>
      )
    case 'ol':
      return (
        <ol className="sop-texto my-6 space-y-3.5">
          {b.l.map((_, i) => (
            <li key={i} className="relative pl-10">
              <span aria-hidden className="sop-paso absolute left-0 top-[0.14em] flex h-[26px] w-[26px] items-center justify-center rounded-full bg-[var(--ls-t1)] text-[12.5px] font-semibold leading-none tabular-nums text-[var(--ls-sup)]">{i + 1}</span>
              <Piezas de={marcado?.[i] ?? []} />
            </li>
          ))}
        </ol>
      )
    case 't':
      return <TablaDeSop b={b} />
    case 'box':
      return (
        <aside className="sop-caja-nota my-7 rounded-[14px] border border-[var(--ls-linea)] border-l-[3px] border-l-[var(--ls-acc-graf)] bg-[var(--ls-sup)] px-5 py-4 shadow-[var(--ls-sombra-1)] sm:px-6 sm:py-5">
          <p className="text-[15.5px] font-semibold text-[var(--ls-t1)]"><Texto t={b.h} /></p>
          {b.t.map((x, i) => <p key={i} className="sop-texto sop-caja mt-1.5"><Texto t={x} /></p>)}
        </aside>
      )
    case 'black':
      return (
        <aside className="sop-caja-negra my-8 rounded-[16px] border border-[var(--sop-negro-linea)] bg-[var(--sop-negro)] px-5 py-5 shadow-[var(--ls-sombra-2)] sm:px-7 sm:py-6">
          <p className="text-[17px] font-semibold tracking-[-0.01em] text-[#FF8A3D]"><Texto t={b.h} /></p>
          {b.t.map((x, i) => <p key={i} className="sop-texto sop-caja mt-2 !text-[#DDE1E7] [&_mark]:!bg-none [&_mark]:!text-white [&_strong]:!text-white [&_u]:!text-white"><Texto t={x} /></p>)}
        </aside>
      )
    case 'flow':
      return (
        <ol className="my-7 flex flex-wrap items-center gap-x-2 gap-y-2.5">
          {b.l.map((x, i) => (
            <li key={i} className="flex items-center gap-2">
              {i > 0 && <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ls-t4)]" aria-hidden />}
              <span className="sop-paso-flujo rounded-[9px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-3 py-1.5 text-[14px] font-medium text-[var(--ls-t1)] shadow-[var(--ls-sombra-1)]">{x}</span>
            </li>
          ))}
        </ol>
      )
    case 'kpi':
      return (
        <dl className="my-7 grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
          {b.l.map(([v, n], i) => (
            <div key={i} className="sop-cifra flex flex-col-reverse rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-3.5 shadow-[var(--ls-sombra-1)]">
              <dt className="mt-1 text-[13px] leading-snug text-[var(--ls-t3)]">{n}</dt>
              <dd className="text-[26px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ls-t1)]">{v}</dd>
            </div>
          ))}
        </dl>
      )
    case 'fig':
      return (
        <figure className="my-9">
          <div className="sop-marco overflow-x-auto rounded-[16px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-5 shadow-[var(--ls-sombra-1)] sm:p-7">
            {/* SVG nuestro, dibujado en el servidor (lib/sops/figuras.ts): no lleva nada que haya escrito un usuario */}
            <div className="sop-figura mx-auto min-w-[560px]" dangerouslySetInnerHTML={{ __html: b.svg ?? '' }} />
          </div>
          {b.cap && <figcaption className="mt-3 text-[14px] leading-relaxed text-[var(--ls-t3)]"><Texto t={b.cap} /></figcaption>}
        </figure>
      )
    case 'cita':
      return (
        <blockquote className="sop-cita my-10 border-l-[3px] border-[var(--ls-acc-graf)] pl-6 text-[22px] font-medium leading-[1.4] tracking-[-0.02em] text-[var(--ls-t1)] [text-wrap:balance] sm:text-[26px]">
          <Texto t={b.t} />
        </blockquote>
      )
    case 'cap':
      return <CapturaDeSop b={b} medida={capturas[b.id]} />
    case 'qa':
      return <Preguntas l={b.l} oculta={b.oculta} />
    case 'copiar':
      return <ParaCopiar h={b.h} l={b.l} />
    case 'check':
      return <Comprobaciones l={b.l} />
  }
}

export function Bloques({ seccion, capturas }: { seccion: Seccion; capturas: Record<string, MedidaDeCaptura> }) {
  const { manual, numero } = useContext(ContextoDelManual)
  // Los términos del glosario se marcan una vez por sección, la primera vez que salen en texto corrido
  const marcados = useMemo(() => {
    const usados = new Set<string>()
    const aqui = `${manual}/${seccion.id}`
    return seccion.b.map((b) => (b.k === 'p' ? [b.t] : b.k === 'ul' || b.k === 'ol' ? b.l : null)?.map((t) => conGlosario(piezas(t, numero), TERMINOS, usados, aqui)))
  }, [manual, numero, seccion])
  return <>{seccion.b.map((b, i) => <div key={`${seccion.id}-${i}`} className="sop-revela"><UnBloque b={b} marcado={marcados[i]} capturas={capturas} /></div>)}</>
}

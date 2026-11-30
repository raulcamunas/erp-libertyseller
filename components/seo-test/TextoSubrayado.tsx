'use client'

import { forwardRef, useImperativeHandle, useLayoutEffect, useMemo, useRef } from 'react'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import type { NivelDePalabra, TrozoSubrayado } from '@/lib/seo/analisis-ia'

/**
 * UN CAMPO DE LA FICHA CON SUBRAYADO DE COLORES (Raúl, 30 nov 2026: «un subrayador verde, amarillo o rojo impulsado por IA que diga si son buenas palabras»).
 *
 * El texto se escribe en un <textarea> normal (cursor, selección, deshacer… los de siempre) con el fondo transparente, y DEBAJO, en la misma caja y con la misma
 * letra, se pinta el mismo texto invisible con cada palabra marcada: así el color queda justo detrás de cada palabra mientras se escribe. El alto crece con el
 * texto (sin barra de desplazamiento que descuadre las dos capas). Debajo, las palabras rojas y amarillas con su porqué; pulsar una la selecciona en el campo.
 */

export const COLOR_DE_NIVEL: Record<NivelDePalabra, string> = { verde: COLOR_ESTADO.verde, amarillo: COLOR_ESTADO.ambar, rojo: COLOR_ESTADO.rojo }

export interface TextoSubrayadoProps {
  value: string
  onChange: (v: string) => void
  onFocus?: (e: React.FocusEvent<HTMLTextAreaElement>) => void
  trozos: readonly TrozoSubrayado[]
  placeholder?: string
  mono?: boolean
  /** Sin saltos de línea (título, highlights, viñetas, backend) */
  unaLinea?: boolean
  minFilas?: number
  /** La lista de rojas y amarillas debajo (por defecto, sí) */
  leyenda?: boolean
  etiquetaAria?: string
}

export interface TextoSubrayadoRef {
  seleccionar: (inicio: number, fin: number) => void
  el: HTMLTextAreaElement | null
}

const CAJA = 'w-full rounded-[10px] border px-3 py-2 leading-[1.5] [@media(pointer:coarse)]:text-[16px]'

export const TextoSubrayado = forwardRef<TextoSubrayadoRef, TextoSubrayadoProps>(function TextoSubrayado({ value, onChange, onFocus, trozos, placeholder, mono, unaLinea, minFilas, leyenda = true, etiquetaAria }, ref) {
  const filas = minFilas ?? (unaLinea ? 1 : 2)
  const area = useRef<HTMLTextAreaElement>(null)
  const fondo = useRef<HTMLDivElement>(null)
  const letra = mono ? 'font-mono text-[12.5px]' : 'text-[13.5px]'

  useImperativeHandle(ref, () => ({
    seleccionar: (inicio, fin) => {
      const el = area.current
      if (!el) return
      el.focus()
      el.setSelectionRange(inicio, fin)
    },
    get el() {
      return area.current
    },
  }))

  // El alto sigue al texto: las dos capas miden siempre lo mismo y no hay que sincronizar desplazamientos
  useLayoutEffect(() => {
    const el = area.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight + 2}px`
  }, [value, mono])

  const partes = useMemo(() => {
    const salida: Array<{ texto: string; trozo: TrozoSubrayado | null }> = []
    let i = 0
    for (const t of [...trozos].sort((a, b) => a.inicio - b.inicio)) {
      if (t.inicio < i || t.fin > value.length) continue
      if (t.inicio > i) salida.push({ texto: value.slice(i, t.inicio), trozo: null })
      salida.push({ texto: value.slice(t.inicio, t.fin), trozo: t })
      i = t.fin
    }
    if (i < value.length) salida.push({ texto: value.slice(i), trozo: null })
    return salida
  }, [value, trozos])

  // Las rojas y amarillas, agrupadas por motivo: diez palabras repetidas en el backend son UN aviso con las diez, no diez avisos iguales
  const avisos = useMemo(() => {
    const grupos = new Map<string, { nivel: TrozoSubrayado['nivel']; motivo: string; trozos: TrozoSubrayado[] }>()
    for (const t of trozos) {
      if (t.nivel === 'verde') continue
      const k = `${t.nivel}|${t.motivo}`
      const g = grupos.get(k) ?? { nivel: t.nivel, motivo: t.motivo, trozos: [] }
      if (!g.trozos.some((x) => x.texto.toLowerCase() === t.texto.toLowerCase())) g.trozos.push(t)
      grupos.set(k, g)
    }
    return [...grupos.values()].sort((a, b) => (a.nivel === b.nivel ? a.trozos[0].inicio - b.trozos[0].inicio : a.nivel === 'rojo' ? -1 : 1))
  }, [trozos])
  const verdes = useMemo(() => new Set(trozos.filter((t) => t.nivel === 'verde').map((t) => t.texto.toLowerCase())).size, [trozos])

  return (
    <div className="flex flex-col gap-[5px]">
      <div className="relative rounded-[10px] bg-[var(--ls-sup2)]">
        <div ref={fondo} aria-hidden className={`${CAJA} ${letra} pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words border-transparent text-transparent`}>
          {partes.map((p, k) =>
            p.trozo ? (
              <span key={k} className="rounded-[3px]" style={{ background: `color-mix(in srgb, ${COLOR_DE_NIVEL[p.trozo.nivel]} ${p.trozo.nivel === 'verde' ? 16 : 24}%, transparent)`, boxShadow: `inset 0 -2px 0 ${COLOR_DE_NIVEL[p.trozo.nivel]}` }}>
                {p.texto}
              </span>
            ) : (
              <span key={k}>{p.texto}</span>
            ),
          )}
          {'​'}
        </div>
        <textarea
          ref={area}
          value={value}
          aria-label={etiquetaAria}
          onChange={(e) => onChange(unaLinea ? e.target.value.replace(/\n/g, ' ') : e.target.value)}
          onFocus={onFocus}
          rows={filas}
          placeholder={placeholder}
          spellCheck={false}
          className={`${CAJA} ${letra} relative block resize-none overflow-hidden border-[var(--ls-linea)] bg-transparent text-[var(--ls-t1)] outline-none transition-colors placeholder:text-[var(--ls-t4)] focus:border-[var(--ls-acc-graf)]`}
        />
      </div>
      {leyenda && (avisos.length > 0 || verdes > 0) && (
        <div className="flex flex-wrap items-center gap-[5px] text-[11.5px]">
          {avisos.slice(0, 6).map((g) => {
            const primero = g.trozos[0]
            const palabras = g.trozos.map((x) => x.texto)
            return (
              <button
                key={`${g.nivel}|${g.motivo}`}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  area.current?.focus()
                  area.current?.setSelectionRange(primero.inicio, primero.fin)
                }}
                title={`${palabras.join(', ')}: ${g.motivo}`}
                className="inline-flex max-w-full items-center gap-[5px] rounded-full border px-[8px] py-[1px] text-left transition-colors hover:brightness-110"
                style={{ borderColor: `color-mix(in srgb, ${COLOR_DE_NIVEL[g.nivel]} 45%, transparent)`, background: `color-mix(in srgb, ${COLOR_DE_NIVEL[g.nivel]} 9%, transparent)` }}
              >
                <span className="h-[7px] w-[7px] shrink-0 rounded-full" style={{ background: COLOR_DE_NIVEL[g.nivel] }} />
                <span className="shrink-0 font-semibold" style={{ color: COLOR_DE_NIVEL[g.nivel] }}>
                  {palabras.length > 4 ? `${palabras.slice(0, 4).join(', ')} y ${palabras.length - 4} más` : palabras.join(', ')}
                </span>
                <span className="truncate text-[var(--ls-t3)]">{g.motivo}</span>
              </button>
            )
          })}
          {avisos.length > 6 && <span className="text-[var(--ls-t4)]">y {avisos.length - 6} avisos más</span>}
          {verdes > 0 && (
            <span className="inline-flex items-center gap-[5px] text-[var(--ls-t4)]">
              <span className="h-[7px] w-[7px] rounded-full" style={{ background: COLOR_DE_NIVEL.verde }} />
              {verdes} {verdes === 1 ? 'palabra buena' : 'palabras buenas'}
            </span>
          )}
        </div>
      )}
    </div>
  )
})

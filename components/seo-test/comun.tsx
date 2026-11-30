'use client'

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { toast } from 'sonner'
import { ArrowRight, Check, ChevronDown, Copy, Search, X } from 'lucide-react'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import { puntuarListing } from '@/lib/seo/puntuacion'
import { resumenDeProducto } from '@/lib/seo/resumen'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import type { ConsultaAnterior, ConsultaGuardada, FichaGuardada, ProductoSeguido, PuntoDeEvolucion } from '@/lib/seo/datos'
import { cuotasDe, diagnosticarTodas, embudoDelProducto, ETAPAS, NOMBRE_DE_ETAPA, RESPONSABLE, RESPONSABLE_INFRAEXPUESTA, type BusquedaDiagnosticada, type ContextoDeEmbudo, type Etapa, type FilaDeEmbudo, type Veredicto } from '@/lib/seo/embudo'
import { consultasDelProducto } from '@/lib/seo/tareas'
import { marcaDelTitulo } from '@/lib/seo/marcas'
import type { DatosSeo } from './useCuentaSeo'

/** Las búsquedas de un producto en el periodo pedido (o, si no hay del mes, las de la semana) */
export function consultasDe(datos: DatosSeo, asin: string, periodo: 'MONTH' | 'WEEK'): ConsultaGuardada[] {
  return datos.consultas[periodo].filter((c) => c.asin === asin)
}

export function fichaDe(datos: DatosSeo, asin: string): FichaGuardada | null {
  return datos.fichas.find((f) => f.asin === asin) ?? null
}

/**
 * El nombre de un producto en SEO: el TÍTULO DE AMAZON de su ficha. El `nombre` guardado al seguirlo es el corto de Marketing Test o de Sellerboard («OPINAS PLACA
 * RESENAS») y parecía el de un ASIN padre (Raúl, 30 nov 2026: «¿por qué salen los ASIN padre?»; B0GV4HNVYG es el producto que se vende). Solo si aún no se ha leído
 * la ficha, el guardado.
 */
export const nombreDe = (p: ProductoSeguido, ficha: FichaGuardada | null) => ficha?.titulo?.trim() || p.nombre || p.asin

/**
 * Un <select> pequeño que en el móvil no se sale de la pantalla. Un select mide lo que su opción más larga (70 letras de título), y con solo un
 * `max-w-[420px]` en un móvil de 375 px se salía por la derecha y quedaba cortado; aquí, por debajo de sm, ocupa la fila y se encoge (min-w-0). Al
 * dedo, 44 px de alto y letra de 16 px: con menos, Safari del iPhone amplía la página al tocarlo y se queda ampliada (la pantalla «se mueve sola»).
 */
export const SELECT_PEQUENO =
  'h-[30px] min-w-0 flex-1 rounded-[9px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2 text-[12.5px] text-[var(--ls-t1)] outline-none focus:border-[var(--ls-acc-graf)] sm:flex-none [@media(pointer:coarse)]:h-[44px] [@media(pointer:coarse)]:text-[16px]'

/**
 * EL SELECTOR DE PRODUCTO de Ficha, Búsquedas, Competencia y Helium 10 (Raúl, 30 nov 2026: «un panel más bonito para elegir producto»). Un botón con la foto y el
 * título del elegido que abre un panel con buscador (título, ASIN o SKU) y una fila por producto: foto, título, ASIN · SKU, la nota del listing, las compras
 * de sus búsquedas en Brand Analytics y su cuota. Con el teclado: ↑ ↓ para moverse, Intro para elegir y Esc para cerrar.
 */
export function SelectorDeProducto({ productos, datos, asin, setAsin }: { productos: ProductoSeguido[]; datos: DatosSeo; asin: string | null; setAsin: (a: string) => void }) {
  const [abierto, setAbierto] = useState(false)
  const [texto, setTexto] = useState('')
  const [activo, setActivo] = useState(0)
  const caja = useRef<HTMLDivElement>(null)
  const lista = useRef<HTMLDivElement>(null)
  const elegido = productos.find((p) => p.asin === asin) ?? null
  const fichaElegida = elegido ? fichaDe(datos, elegido.asin) : null

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false)
    }
    window.addEventListener('mousedown', fuera)
    return () => window.removeEventListener('mousedown', fuera)
  }, [abierto])

  // Las cifras de cada producto solo se calculan con el panel abierto (son unas decenas, pero cada una diagnostica sus búsquedas)
  const filas = useMemo(() => {
    if (!abierto) return []
    const decisiones = decisionesDe(datos)
    return productos.map((p) => {
      const ficha = fichaDe(datos, p.asin)
      const mes = consultasDe(datos, p.asin, 'MONTH')
      const consultas = mes.length > 0 ? mes : consultasDe(datos, p.asin, 'WEEK')
      const r = consultas.length > 0 ? resumenDeProducto(consultas, ficha, datos.precios?.[p.asin] ?? null, decisiones) : null
      const nota = notaDeProducto(datos, p.asin)
      const compras = consultas.reduce((s, c) => s + (c.comprasAsin ?? 0), 0)
      return { p, ficha, nombre: nombreDe(p, ficha), nota, compras, cuota: r?.cuotaCompras ?? null, busquedas: r?.busquedas ?? 0 }
    })
  }, [abierto, productos, datos])

  const q = texto.trim().toLowerCase()
  const visibles = q ? filas.filter((f) => `${f.nombre} ${f.p.asin} ${f.p.sku ?? ''}`.toLowerCase().includes(q)) : filas

  useEffect(() => setActivo(Math.max(0, visibles.findIndex((f) => f.p.asin === asin))), [abierto, q]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    lista.current?.querySelector<HTMLElement>(`[data-i="${activo}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [activo])

  const elegir = (a: string) => {
    setAsin(a)
    setAbierto(false)
    setTexto('')
  }
  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') setAbierto(false)
    else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActivo((i) => Math.min(visibles.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActivo((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter' && visibles[activo]) {
      e.preventDefault()
      elegir(visibles[activo].p.asin)
    }
  }
  const colorNota = (n: number | null) => (n == null ? 'var(--ls-t4)' : n >= 80 ? COLOR_ESTADO.verde : n >= 60 ? COLOR_ESTADO.ambar : COLOR_ESTADO.rojo)

  return (
    <div ref={caja} className="relative w-full min-w-0 sm:w-auto">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        className="flex w-full min-w-0 items-center gap-[10px] rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] py-[6px] pl-[6px] pr-3 text-left transition-colors hover:border-[var(--ls-linea2)] hover:bg-[var(--ls-sup2)] sm:w-[480px] [@media(pointer:coarse)]:py-2"
      >
        <ImagenDeProducto asin={elegido?.asin ?? null} lado={36} redondeo={8} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-[var(--ls-t1)]">{elegido ? nombreDe(elegido, fichaElegida) : 'Elige un producto'}</span>
          <span className="block truncate text-[11.5px] text-[var(--ls-t4)]">{elegido ? `${elegido.asin}${elegido.sku ? ` · ${elegido.sku}` : ''} · ${productos.length} ${productos.length === 1 ? 'producto' : 'productos'}` : `${productos.length} productos seguidos`}</span>
        </span>
        <ChevronDown className="h-[15px] w-[15px] shrink-0 text-[var(--ls-t3)] transition-transform" style={{ transform: abierto ? 'rotate(180deg)' : undefined }} />
      </button>

      {abierto && (
        <div className="absolute left-0 top-[calc(100%+6px)] z-50 flex w-[min(620px,calc(100vw-24px))] flex-col overflow-hidden rounded-[14px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-3)]" onKeyDown={tecla}>
          <label className="flex items-center gap-2 border-b border-[var(--ls-linea)] px-3 py-[9px]">
            <Search className="h-[14px] w-[14px] shrink-0 text-[var(--ls-t4)]" />
            <input autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar por título, ASIN o SKU" className="min-w-0 flex-1 bg-transparent text-[13px] text-[var(--ls-t1)] outline-none placeholder:text-[var(--ls-t4)] [@media(pointer:coarse)]:text-[16px]" />
            <span className="shrink-0 text-[11px] tabular-nums text-[var(--ls-t4)]">{visibles.length}</span>
          </label>
          <div ref={lista} role="listbox" className="max-h-[min(440px,60vh)] overflow-y-auto p-[6px]">
            {visibles.length === 0 && <p className="px-3 py-6 text-center text-[12.5px] text-[var(--ls-t4)]">Ningún producto con «{texto}».</p>}
            {visibles.map((f, i) => {
              const sel = f.p.asin === asin
              return (
                <button
                  key={f.p.id}
                  type="button"
                  role="option"
                  aria-selected={sel}
                  data-i={i}
                  onMouseEnter={() => setActivo(i)}
                  onClick={() => elegir(f.p.asin)}
                  className="flex w-full items-center gap-3 rounded-[10px] px-2 py-[7px] text-left transition-colors"
                  style={{ background: i === activo ? 'var(--ls-sup3)' : sel ? 'var(--ls-sup2)' : undefined }}
                >
                  <ImagenDeProducto asin={f.p.asin} lado={44} redondeo={9} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[12.5px] font-medium leading-[1.35] text-[var(--ls-t1)]">{f.nombre}</span>
                    <span className="mt-[2px] block truncate text-[11px] text-[var(--ls-t4)]">
                      {f.p.asin}
                      {f.p.sku ? ` · ${f.p.sku}` : ''}
                      {!f.ficha ? ' · ficha sin leer' : ''}
                    </span>
                  </span>
                  <span className="hidden shrink-0 flex-col items-end gap-[2px] sm:flex">
                    <span className="text-[11px] tabular-nums text-[var(--ls-t3)]" title="Compras de sus búsquedas en Brand Analytics (las suyas)">{f.compras > 0 ? `${f.compras.toLocaleString('es-ES')} compras` : f.busquedas > 0 ? 'sin compras' : 'sin búsquedas'}</span>
                    {f.cuota != null && <span className="text-[10.5px] tabular-nums text-[var(--ls-t4)]">cuota {(f.cuota * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %</span>}
                  </span>
                  <span className="grid h-[30px] w-[38px] shrink-0 place-items-center rounded-[8px] text-[12.5px] font-semibold tabular-nums" title="Nota del listing (0-100)" style={{ color: colorNota(f.nota), background: `color-mix(in srgb, ${colorNota(f.nota)} 13%, transparent)` }}>
                    {f.nota ?? '—'}
                  </span>
                  {sel ? <Check className="h-[14px] w-[14px] shrink-0" style={{ color: COLOR_ESTADO.verde }} /> : <span className="w-[14px] shrink-0" />}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * La tira de cifras de SEO: en el ordenador, la misma que la de Marketing Test (todas en una fila); en el móvil, de dos en dos. Con 4 o 5 columnas en
 * 327 px cada cifra se quedaba en «1…» y «Vol…» (la de Marketing Test trunca y no se lee nada); la impar del final ocupa la fila entera.
 */
export function TiraDeCifrasSeo({ cifras }: { cifras: ReadonlyArray<{ etiqueta: string; valor: string; nota?: string; color?: string }> }) {
  const n = cifras.length
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] sm:[grid-template-columns:repeat(var(--cifras),minmax(0,1fr))]" style={{ ['--cifras' as string]: n }}>
      {cifras.map((c, i) => (
        <div
          key={c.etiqueta}
          className={[
            'min-w-0 px-4 py-3',
            // Móvil (2 columnas): raya a la izquierda en la segunda de cada fila y arriba desde la segunda fila. Ordenador (una fila): raya a la izquierda en todas menos la primera
            i % 2 === 1 ? 'border-l border-[var(--ls-linea)]' : i > 0 ? 'sm:border-l sm:border-[var(--ls-linea)]' : '',
            i >= 2 ? 'border-t border-[var(--ls-linea)] sm:border-t-0' : '',
            n % 2 === 1 && i === n - 1 ? 'col-span-2 sm:col-span-1' : '',
          ].join(' ')}
        >
          <div className="truncate text-[11px] font-semibold text-[var(--ls-t4)]">{c.etiqueta}</div>
          <div className="mt-[2px] truncate text-[19px] font-semibold leading-[1.2] tracking-[-0.02em] tabular-nums" style={{ color: c.color ?? 'var(--ls-t1)' }}>
            {c.valor}
          </div>
          {c.nota && <div className="truncate text-[11px] font-semibold text-[var(--ls-t4)]">{c.nota}</div>}
        </div>
      ))}
    </div>
  )
}

const ANCHO_ORDENADOR = '(min-width: 768px)'
const suscribirAncho = (avisar: () => void) => {
  const m = window.matchMedia(ANCHO_ORDENADOR)
  m.addEventListener('change', avisar)
  return () => m.removeEventListener('change', avisar)
}
/**
 * ¿Pantalla de ordenador (md, 768 px o más)? Para no montar lo que solo se ve en el otro tamaño (la tabla de 400 filas en el móvil). En el servidor y
 * en la hidratación es null: entonces se pinta todo y lo esconde el CSS, como antes.
 */
export function useEsOrdenador(): boolean | null {
  return useSyncExternalStore(suscribirAncho, () => window.matchMedia(ANCHO_ORDENADOR).matches, () => null)
}

/** Unos botones segmentados que no caben en el móvil (5 opciones con textos largos) se desplazan de lado dentro de su fila, sin ensanchar la página */
export function DeslizableEnMovil({ children }: { children: ReactNode }) {
  return <div className="ls-sin-barra -mx-1 min-w-0 max-w-[calc(100%+0.5rem)] overflow-x-auto px-1 sm:mx-0 sm:max-w-full sm:overflow-visible sm:px-0">{children}</div>
}

/** Una marca de «está» / «no está» para la cobertura en la ficha */
export function Marca({ si, texto }: { si: boolean; texto: string }) {
  return (
    <span className="inline-flex h-[20px] items-center gap-[3px] rounded-[5px] px-[5px] text-[10.5px] font-semibold" style={si ? { color: COLOR_ESTADO.verde, background: `color-mix(in srgb, ${COLOR_ESTADO.verde} 13%, transparent)` } : { color: 'var(--ls-t4)', background: 'var(--ls-sup2)' }} title={`${texto}: ${si ? 'está entera' : 'no está entera'}`}>
      {si ? <Check className="h-[10px] w-[10px]" /> : <X className="h-[10px] w-[10px]" />}
      {texto}
    </span>
  )
}

/** Una barra de cuota (0..1) con su porcentaje */
export function BarraDeCuota({ valor, color = COLOR_ESTADO.azul }: { valor: number | null; color?: string }) {
  if (valor == null) return <span className="text-[var(--ls-t4)]">—</span>
  const pct = Math.max(0, Math.min(1, valor))
  return (
    <div className="ml-auto flex w-[96px] items-center justify-end gap-2">
      <div className="h-[5px] flex-1 overflow-hidden rounded-full bg-[var(--ls-sup2)]">
        <div className="h-full rounded-full" style={{ width: `${Math.max(pct * 100, 2)}%`, background: color }} />
      </div>
      <span className="w-[42px] text-right tabular-nums">{(pct * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %</span>
    </div>
  )
}

/** La evolución de un producto en un tipo de periodo, de la más vieja a la más nueva */
export function serieDe(datos: DatosSeo, asin: string, periodo: 'MONTH' | 'WEEK'): PuntoDeEvolucion[] {
  return (datos.evolucion ?? []).filter((p) => p.asin === asin && p.periodo === periodo).sort((a, b) => a.desde.localeCompare(b.desde))
}

/** La misma búsqueda en el periodo anterior (por texto normalizado) */
export function mapaAnterior(datos: DatosSeo, asin: string, periodo: 'MONTH' | 'WEEK'): Map<string, ConsultaAnterior> {
  return new Map((datos.anteriores?.[periodo] ?? []).filter((c) => c.asin === asin).map((c) => [c.consulta.trim().toLowerCase(), c]))
}

/** Una variación en puntos porcentuales (cuotas): verde si sube, rojo si baja */
export function DeltaPuntos({ actual, anterior }: { actual: number | null; anterior: number | null | undefined }) {
  if (actual == null || anterior == null) return <span className="text-[var(--ls-t4)]">—</span>
  const d = (actual - anterior) * 100
  if (Math.abs(d) < 0.05) return <span className="text-[var(--ls-t4)]">=</span>
  const color = d > 0 ? COLOR_ESTADO.verde : COLOR_ESTADO.rojo
  return (
    <span className="tabular-nums font-medium" style={{ color }} title="Variación de la cuota de compras frente al periodo anterior, en puntos">
      {d > 0 ? '▲' : '▼'} {Math.abs(d).toLocaleString('es-ES', { maximumFractionDigits: 1 })} pt
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* El diagnóstico del embudo (lib/seo/embudo.ts) en pantalla           */
/* ------------------------------------------------------------------ */

export interface DiagnosticoDeProducto {
  periodo: 'MONTH' | 'WEEK'
  contexto: ContextoDeEmbudo
  busquedas: Array<BusquedaDiagnosticada<ConsultaGuardada>>
  porConsulta: Map<string, Veredicto>
  /** Las búsquedas sin datos que pueden ser de otro producto (chip «¿Ajena?») */
  posiblesAjenas: Set<string>
  producto: ReturnType<typeof embudoDelProducto<ConsultaGuardada>>
}

/** El diagnóstico de un producto con las búsquedas del periodo pedido (o, sin `periodo`, las del mes si hay y si no las de la semana) */
/**
 * LA NOTA SEO DE UN PRODUCTO, igual en las tarjetas, el selector y el editor: su ficha de Amazon contra sus búsquedas SIN las que su análisis con IA da por
 * ajenas, y con su marca (para el orden del título). Antes las tarjetas no quitaban las ajenas: el jamón de Montevalle salía 59 fuera y 80 en el editor.
 */
export function notaDeProducto(datos: DatosSeo, asin: string): number | null {
  const ficha = fichaDe(datos, asin)
  if (!ficha) return null
  const diag = diagnosticoDe(datos, asin)
  return puntuarListing({ titulo: ficha.titulo ?? '', highlights: ficha.highlights ?? '', bullets: ficha.bullets, descripcion: ficha.descripcion, backend: ficha.backend ?? '' }, diag.busquedas, { marca: marcaDelTitulo(ficha.titulo) }).total
}

export function diagnosticoDe(datos: DatosSeo, asin: string, periodo?: 'MONTH' | 'WEEK', extra?: { ajenas?: readonly string[] }): DiagnosticoDeProducto {
  const elegido = periodo ? { filas: consultasDe(datos, asin, periodo), periodo } : consultasDelProducto(datos.consultas, asin)
  const decisiones = decisionesDe(datos)
  // Las búsquedas que el análisis con IA de ESTE producto dice que son de otro producto o de otra marca (solo valen para él): las que se pasan (el editor, con el
  // análisis recién pedido) o, si no, las de su análisis guardado. Así todas las pantallas diagnostican y puntúan igual
  const propias = extra?.ajenas?.length ? extra.ajenas : (datos.ajenasIa?.[asin] ?? [])
  const { contexto, busquedas } = diagnosticarTodas(elegido.filas, datos.precios?.[asin] ?? null, { ficha: fichaDe(datos, asin), ...decisiones, ajenas: propias.length ? [...decisiones.ajenas, ...propias] : decisiones.ajenas })
  return {
    periodo: elegido.periodo,
    contexto,
    busquedas,
    porConsulta: new Map(busquedas.map((b) => [b.fila.consulta, b.veredicto])),
    posiblesAjenas: new Set(busquedas.filter((b) => b.posibleAjena).map((b) => b.fila.consulta)),
    producto: embudoDelProducto(busquedas, contexto),
  }
}

/** Las búsquedas decididas a mano en la cuenta (migración 333), para pasarlas al diagnóstico */
export function decisionesDe(datos: DatosSeo): { ajenas: string[]; nuestras: string[]; marcas: Array<{ clave: string; texto: string; origen: string }> } {
  return { ajenas: datos.decisiones?.ajenas ?? [], nuestras: datos.decisiones?.nuestras ?? [], marcas: datos.decisiones?.marcas ?? [] }
}

/** El color y el texto corto de cada veredicto */
export function estiloDeVeredicto(v: Veredicto): { texto: string; color: string; pista: string } {
  switch (v.tipo) {
    case 'ruido':
      return { texto: 'Ruido', color: 'var(--ls-t4)', pista: 'Sin intención de compra: no trabajarla' }
    case 'otro-precio':
      return { texto: 'Otro precio', color: 'var(--ls-t4)', pista: 'El sector compra a menos de la mitad: no es tu búsqueda' }
    case 'lider':
      return { texto: 'Lidera', color: COLOR_ESTADO.verde, pista: 'Ya se lleva una parte grande de las compras' }
    case 'infraexpuesta':
      return { texto: 'Infraexpuesta', color: COLOR_ESTADO.violeta, pista: 'PPC: convierte de sobra y sale poco' }
    case 'visibilidad':
      return { texto: 'Falta visibilidad', color: COLOR_ESTADO.azul, pista: 'Es SEO: falta salir más' }
    case 'fuga':
      return { texto: `Pierde en ${NOMBRE_DE_ETAPA[v.etapa].toLowerCase()}`, color: v.caida >= 0.7 ? COLOR_ESTADO.rojo : COLOR_ESTADO.ambar, pista: `${RESPONSABLE[v.etapa].quien} — no es SEO` }
    case 'sin-datos':
      return { texto: 'Pocos datos', color: 'var(--ls-t4)', pista: 'Sales tan poco que no se puede juzgar' }
    case 'ajena':
      return v.marca ? { texto: `Marca: ${v.marca}`, color: COLOR_ESTADO.magenta, pista: 'Marca de la competencia: no va en la ficha; en PPC, como mucho, ataque de marca' } : { texto: 'No es tuya', color: 'var(--ls-t4)', pista: 'Marcada como otro producto' }
  }
}

/** El chip «¿Ajena?»: búsqueda sin datos con palabras que no están en la ficha ni en las búsquedas habituales del producto. No cuenta para la ficha ni para las tareas */
export function ChipAjena({ compacto = false }: { compacto?: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-[5px] font-semibold ${compacto ? 'h-[18px] px-[5px] text-[10px]' : 'h-[20px] px-[6px] text-[10.5px]'}`}
      style={{ color: COLOR_ESTADO.ambar, background: `color-mix(in srgb, ${COLOR_ESTADO.ambar} 13%, transparent)` }}
      title="Puede ser otro producto o una marca ajena: lleva palabras que no están en tu ficha ni en tus búsquedas habituales. No cuenta para la ficha, las tareas ni la IA. Si no es tuya, márcala con «No es nuestro producto» y valora negativizarla en PPC."
    >
      ¿Ajena?
    </span>
  )
}

/** La etiqueta del diagnóstico de una búsqueda, con el porqué y qué hacer al pasar el ratón */
export function EtiquetaDeVeredicto({ v }: { v: Veredicto | undefined }) {
  if (!v) return <span className="text-[11px] text-[var(--ls-t4)]">—</span>
  const e = estiloDeVeredicto(v)
  const accion =
    v.tipo === 'fuga'
      ? RESPONSABLE[v.etapa].accion
      : v.tipo === 'visibilidad' || v.tipo === 'sin-datos'
        ? RESPONSABLE.impresiones.accion
        : v.tipo === 'infraexpuesta'
          ? RESPONSABLE_INFRAEXPUESTA.accion
          : v.tipo === 'ajena'
            ? 'Valora negativizarla en PPC.'
            : ''
  return (
    <span className="inline-flex flex-col items-start gap-[1px]" title={`${v.motivo}${accion ? `\n\nQué hacer: ${accion}` : ''}`}>
      <span className="inline-flex h-[20px] items-center rounded-[5px] px-[6px] text-[10.5px] font-semibold" style={{ color: e.color, background: `color-mix(in srgb, ${e.color} 13%, transparent)` }}>
        {e.texto}
      </span>
      <span className="text-[10.5px] text-[var(--ls-t4)]">{e.pista}</span>
    </span>
  )
}

const pctCorto = (x: number | null) => (x == null ? '—' : `${(x * 100).toLocaleString('es-ES', { maximumFractionDigits: x < 0.1 ? 1 : 0 })}%`)

/** Las cuatro cuotas de una búsqueda en una línea (impresiones › clics › carrito › compra), con el escalón donde se cae en su color */
export function EmbudoMini({ fila, v }: { fila: FilaDeEmbudo; v: Veredicto | undefined }) {
  const c = cuotasDe(fila)
  const cae: Etapa | null = v?.tipo === 'fuga' ? v.etapa : null
  return (
    <span className="inline-flex items-center gap-[3px] text-[11.5px] tabular-nums" title="Tu cuota en cada escalón: impresiones › clics › carrito › compras">
      {ETAPAS.map((e, i) => (
        <span key={e} className="inline-flex items-center gap-[3px]">
          {i > 0 && <span className="text-[var(--ls-t4)]">›</span>}
          <span className={e === cae ? 'rounded-[4px] px-[3px] font-semibold' : 'text-[var(--ls-t2)]'} style={e === cae ? { color: COLOR_ESTADO.rojo, background: `color-mix(in srgb, ${COLOR_ESTADO.rojo} 12%, transparent)` } : undefined}>
            {pctCorto(c[e])}
          </span>
        </span>
      ))}
    </span>
  )
}

/**
 * EL EMBUDO DEL PRODUCTO, grande: la cuota en cada escalón (sumando sus búsquedas relevantes), cuánto se conserva de un escalón al siguiente (por debajo de ×0,7 se cae) y el veredicto del SOP: dónde se cae y de quién es el
 * trabajo. Es la «puerta de salida»: si se cae en clics, carrito o compra, lo primero no es reescribir la ficha.
 */
export function TarjetaDeEmbudo({ d, compacta = false }: { d: DiagnosticoDeProducto; compacta?: boolean }) {
  const v = d.producto.veredicto
  const c = cuotasDe(d.producto.suma)
  const max = Math.max(...ETAPAS.map((e) => c[e] ?? 0), 0.0001)
  const e = v ? estiloDeVeredicto(v) : null
  const responsable = v?.tipo === 'fuga' ? RESPONSABLE[v.etapa] : v?.tipo === 'visibilidad' ? RESPONSABLE.impresiones : v?.tipo === 'infraexpuesta' ? RESPONSABLE_INFRAEXPUESTA : null
  return (
    <section className="min-w-0 overflow-hidden rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]">
      <header className="flex min-h-[46px] flex-wrap items-center gap-2 border-b border-[var(--ls-linea)] px-4 py-2">
        <h3 className="text-[13px] font-semibold text-[var(--ls-t1)]">Embudo del producto</h3>
        <span className="text-[11.5px] text-[var(--ls-t4)]">
          {d.producto.relevantes} búsquedas del producto · {d.producto.descartadas} descartadas (ruido, otro precio o ajenas) · {d.periodo === 'MONTH' ? 'último mes' : 'última semana'}
        </span>
        {e && (
          <span className="ml-auto inline-flex h-[22px] items-center rounded-full px-[9px] text-[11.5px] font-semibold" style={{ color: e.color, background: `color-mix(in srgb, ${e.color} 13%, transparent)` }}>
            {e.texto}
          </span>
        )}
      </header>
      <div className="px-4 py-[14px]">
        {!v ? (
          <p className="text-[12.5px] text-[var(--ls-t3)]">Sin búsquedas del producto que diagnosticar: todas son ruido, compran a otro precio o son de otro producto, o aún no han llegado.</p>
        ) : (
          <div className={`grid gap-4 ${compacta ? '' : 'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]'}`}>
            <div className="grid grid-cols-4 gap-2">
              {ETAPAS.map((etapa, i) => {
                const valor = c[etapa]
                const previa = i > 0 ? c[ETAPAS[i - 1]] : null
                const ratio = valor != null && previa != null && previa > 0 ? valor / previa : null
                const cae = v.tipo === 'fuga' && v.etapa === etapa
                const color = cae ? COLOR_ESTADO.rojo : etapa === 'impresiones' ? COLOR_ESTADO.cian : etapa === 'compra' ? COLOR_ESTADO.verde : COLOR_ESTADO.azul
                return (
                  <div key={etapa} className="flex min-w-0 flex-col gap-[6px]">
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="truncate text-[11px] text-[var(--ls-t4)]">{NOMBRE_DE_ETAPA[etapa]}</span>
                      {ratio != null && (
                        <span className="text-[10.5px] tabular-nums" style={{ color: ratio < 0.7 ? COLOR_ESTADO.rojo : ratio >= 1 ? COLOR_ESTADO.verde : 'var(--ls-t4)' }} title="Cuánto conserva frente al escalón anterior: por debajo de ×0,7 se cae (umbral estimado)">
                          ×{ratio.toLocaleString('es-ES', { maximumFractionDigits: 1 })}
                        </span>
                      )}
                    </div>
                    <div className="flex h-[54px] items-end rounded-[8px] bg-[var(--ls-sup2)] p-[3px]">
                      <div className="w-full rounded-[6px]" style={{ height: `${Math.max(6, ((valor ?? 0) / max) * 100)}%`, background: color, opacity: cae ? 1 : 0.75 }} />
                    </div>
                    <span className="text-[15px] font-semibold tabular-nums tracking-[-0.01em]" style={{ color: cae ? COLOR_ESTADO.rojo : 'var(--ls-t1)' }}>
                      {valor == null ? '—' : `${(valor * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`}
                    </span>
                  </div>
                )
              })}
            </div>
            <div className="flex min-w-0 flex-col gap-[6px] text-[12.5px] leading-[1.5]">
              <p className="text-[var(--ls-t2)]">{v.motivo}</p>
              {responsable && (
                <p className="text-[var(--ls-t3)]">
                  <span className="font-semibold text-[var(--ls-t1)]">De quién es: </span>
                  {responsable.quien}. {responsable.accion}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

/** Copiar un texto al portapapeles, con aviso. Lo pegan en Seller Central: el ERP no escribe la ficha por ellos */
export function BotonCopiar({ texto, etiqueta = 'Copiar', compacto = false }: { texto: string; etiqueta?: string; compacto?: boolean }) {
  const [hecho, setHecho] = useState(false)
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto)
      setHecho(true)
      setTimeout(() => setHecho(false), 1500)
    } catch {
      toast.error('El navegador no ha dejado copiar. Selecciona el texto y cópialo a mano.')
    }
  }
  return (
    <button type="button" onClick={copiar} disabled={!texto} className={`inline-flex shrink-0 items-center gap-[5px] rounded-[7px] font-medium text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)] disabled:opacity-40 ${compacto ? 'h-[22px] px-[6px] text-[11px]' : 'h-[26px] px-[8px] text-[11.5px]'}`} title="Copiar al portapapeles">
      {hecho ? <Check className="h-3 w-3" style={{ color: COLOR_ESTADO.verde }} /> : <Copy className="h-3 w-3" />}
      {hecho ? 'Copiado' : etiqueta}
    </button>
  )
}

/** Un enlace a otra pestaña, en pequeño */
export function IrA({ texto, onClick }: { texto: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="inline-flex h-[28px] shrink-0 items-center gap-[5px] rounded-[8px] px-[9px] text-[12px] font-medium text-[var(--ls-t2)] transition-colors hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]">
      {texto} <ArrowRight className="h-3 w-3" />
    </button>
  )
}

/** La casilla de la selección múltiple (mosaico y tabla) */
export function Casilla({ marcada }: { marcada: boolean }) {
  return (
    <span
      aria-hidden
      className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[5px] border transition-colors"
      style={marcada ? { background: 'var(--ls-acc)', borderColor: 'var(--ls-acc)' } : { borderColor: 'var(--ls-linea2)', background: 'var(--ls-sup)' }}
    >
      {marcada && <Check className="h-[12px] w-[12px] text-white" strokeWidth={3} />}
    </span>
  )
}

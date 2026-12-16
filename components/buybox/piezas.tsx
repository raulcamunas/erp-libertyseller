'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Crown, HelpCircle, Minus, Star, UserRound, type LucideIcon } from 'lucide-react'
import { COLOR_ESTADO, type TonoEstado } from '@/lib/estilo/denso'
import { mezcla } from '@/components/ui-ls/utilidades'
import { marketplaceById } from '@/lib/types/amazon'
import type { FilaBB, VendedorInfo } from '@/lib/buybox/tipos-ui'

export const cx = (...xs: Array<string | false | null | undefined>) => xs.filter(Boolean).join(' ')

const SIMBOLO: Record<string, string> = { EUR: '€', GBP: '£', USD: '$', SEK: 'kr', PLN: 'zł', TRY: '₺', MXN: '$', CAD: '$' }
/** es-ES no agrupa los números de 4 cifras («4513» al lado de «12.894»): aquí siempre con punto (16 dic 2026) */
export const conMiles = (s: string) => s.replace(/^(-?\d+)/, (m) => m.replace(/\B(?=(\d{3})+(?!\d))/g, '.'))
export function dinero(n: number | null | undefined, moneda = 'EUR', dec = 2): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return `${conMiles(n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec }))} ${SIMBOLO[moneda] ?? moneda}`
}
export const pct = (n: number | null | undefined, dec = 1) => (n == null || !Number.isFinite(n) ? '—' : `${n.toLocaleString('es-ES', { maximumFractionDigits: dec })} %`)
export const entero = (n: number | null | undefined) => (n == null ? '—' : conMiles(Math.round(n).toLocaleString('es-ES')))

export function hace(iso: string | null | undefined): string {
  if (!iso) return 'nunca'
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  if (m < 1) return 'ahora'
  if (m < 60) return `hace ${m} min`
  const h = Math.round(m / 60)
  if (h < 48) return `hace ${h} h`
  return `hace ${Math.round(h / 24)} d`
}

/** La bandera del país, de su código (dos letras → dos símbolos regionales). UK se escribe GB */
export const bandera = (mkt: string) => {
  const cc = (marketplaceById(mkt)?.countryCode ?? '').toUpperCase().replace('UK', 'GB')
  return /^[A-Z]{2}$/.test(cc) ? String.fromCodePoint(...[...cc].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65)) : '🌐'
}
export const paisCorto = (mkt: string) => marketplaceById(mkt)?.countryCode ?? mkt.slice(0, 2)
export const nombrePais = (mkt: string) => marketplaceById(mkt)?.label ?? mkt

const DOMINIO: Record<string, string> = { ES: 'amazon.es', DE: 'amazon.de', FR: 'amazon.fr', IT: 'amazon.it', GB: 'amazon.co.uk', UK: 'amazon.co.uk', NL: 'amazon.nl', SE: 'amazon.se', PL: 'amazon.pl', BE: 'amazon.com.be', IE: 'amazon.ie', TR: 'amazon.com.tr', US: 'amazon.com', CA: 'amazon.ca', MX: 'amazon.com.mx' }
export const dominio = (mkt: string) => DOMINIO[paisCorto(mkt)] ?? 'amazon.es'
export const urlProducto = (mkt: string, asin: string) => `https://www.${dominio(mkt)}/dp/${asin}`
export const urlVendedor = (mkt: string, vendedor: string) => `https://www.${dominio(mkt)}/sp?seller=${encodeURIComponent(vendedor)}`
export const urlOfertas = (mkt: string, asin: string) => `https://www.${dominio(mkt)}/gp/offer-listing/${asin}`

export function Pastilla({ tono, children, title, className }: { tono: TonoEstado; children: ReactNode; title?: string; className?: string }) {
  const c = COLOR_ESTADO[tono]
  return (
    <span title={title} className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-[9px] py-[3px] text-[12px] font-medium leading-none', className)} style={{ color: c, background: mezcla(c, 13), borderColor: mezcla(c, 28) }}>
      {children}
    </span>
  )
}

/** Quién tiene la Buy Box, en una pastilla */
export function EstadoBuyBox({ f }: { f: Pick<FilaBB, 'buybox' | 'vendedorBuybox' | 'canalBuybox' | 'compartida'> }) {
  if (f.buybox == null) return <Pastilla tono="gris">Sin leer</Pastilla>
  if (f.buybox === 'nuestra' && f.compartida)
    return <Pastilla tono="verde" title="Amazon la turna entre varios vendedores al mismo precio: unas veces sale la nuestra y otras la de otro"><Crown className="h-3 w-3" aria-hidden />Nuestra · compartida</Pastilla>
  if (f.buybox === 'nuestra') return <Pastilla tono="verde"><Crown className="h-3 w-3" aria-hidden />Nuestra</Pastilla>
  if (f.buybox === 'de_otro') return <Pastilla tono="rojo" title={f.vendedorBuybox ? `La tiene ${f.vendedorBuybox}` : undefined}><UserRound className="h-3 w-3" aria-hidden />De otro{f.canalBuybox ? ` · ${f.canalBuybox}` : ''}</Pastilla>
  if (f.buybox === 'nadie') return <Pastilla tono="ambar"><Minus className="h-3 w-3" aria-hidden />Nadie</Pastilla>
  return <Pastilla tono="gris"><HelpCircle className="h-3 w-3" aria-hidden />Sin dato</Pastilla>
}

export function MargenTexto({ importe, pctV, moneda, className }: { importe: number | null; pctV: number | null; moneda: string; className?: string }) {
  if (importe == null) return <span className={cx('text-[var(--ls-t4)]', className)} title="Falta el coste o las comisiones">—</span>
  const tono = importe < 0 ? COLOR_ESTADO.rojo : (pctV ?? 0) < 8 ? COLOR_ESTADO.ambar : COLOR_ESTADO.verde
  return (
    <span className={cx('tabular-nums', className)}>
      <span className="font-medium" style={{ color: tono }}>{dinero(importe, moneda)}</span>
      {pctV != null && <span className="ml-1 text-[11.5px] text-[var(--ls-t4)]">{pct(pctV, 0)}</span>}
    </span>
  )
}

export function Interruptor({ valor, onCambio, etiqueta, deshabilitado, tamano = 'md' }: { valor: boolean; onCambio: (v: boolean) => void; etiqueta: string; deshabilitado?: boolean; tamano?: 'sm' | 'md' }) {
  const w = tamano === 'sm' ? 32 : 40
  const h = tamano === 'sm' ? 18 : 22
  return (
    <button
      type="button"
      role="switch"
      aria-checked={valor}
      aria-label={etiqueta}
      title={etiqueta}
      disabled={deshabilitado}
      onClick={(e) => { e.stopPropagation(); onCambio(!valor) }}
      className="relative shrink-0 rounded-full transition-colors disabled:opacity-40"
      style={{ width: w, height: h, background: valor ? 'var(--ls-mod-marketing)' : 'var(--ls-linea2)' }}
    >
      <span className="absolute top-[2px] rounded-full bg-white shadow transition-all" style={{ width: h - 4, height: h - 4, left: valor ? w - h + 2 : 2 }} />
    </button>
  )
}

export function Seccion({ titulo, subtitulo, acciones, children, className }: { titulo: ReactNode; subtitulo?: ReactNode; acciones?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('min-w-0 rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]', className)}>
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2 border-b border-[var(--ls-linea)] px-4 py-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-[14px] font-semibold text-[var(--ls-t1)]">{titulo}</h3>
          {subtitulo && <p className="mt-[2px] text-[12px] leading-[1.45] text-[var(--ls-t3)]">{subtitulo}</p>}
        </div>
        {acciones && <div className="shrink-0">{acciones}</div>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Cifra: la tarjeta de un número                                       */
/* ------------------------------------------------------------------ */

export function Cifra({ etiqueta, valor, nota, tono, icono: Icono, i = 0 }: { etiqueta: string; valor: ReactNode; nota?: ReactNode; tono?: TonoEstado; icono?: LucideIcon; i?: number }) {
  const c = tono ? COLOR_ESTADO[tono] : 'var(--ls-mod-marketing)'
  return (
    <div
      className="ls-aparecer group relative min-w-0 overflow-hidden rounded-[16px] border p-4 shadow-[var(--ls-sombra-1)] transition-shadow hover:shadow-[var(--ls-sombra-2)]"
      style={{ ['--ls-i' as string]: i, borderColor: mezcla(c, 22), background: `radial-gradient(130% 150% at 100% 0%, ${mezcla(c, 15)} 0%, transparent 58%), var(--ls-sup)` }}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ls-t4)]">{etiqueta}</p>
        {Icono && (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border" style={{ background: mezcla(c, 14), borderColor: mezcla(c, 26), color: c }}>
            <Icono className="h-[18px] w-[18px]" aria-hidden />
          </span>
        )}
      </div>
      <p className="mt-1 truncate text-[30px] font-semibold leading-tight tracking-[-0.02em] tabular-nums" style={{ color: tono ? c : 'var(--ls-t1)' }}>{valor}</p>
      {nota && <p className="mt-1.5 text-[12px] leading-[1.45] text-[var(--ls-t3)]">{nota}</p>}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] opacity-80" style={{ background: `linear-gradient(90deg, ${c}, transparent 75%)` }} />
    </div>
  )
}

/** Un anillo de porcentaje (el % de Buy Box) */
export function Anillo({ pct: p, lado = 132, grosor = 12, children }: { pct: number; lado?: number; grosor?: number; children?: ReactNode }) {
  const r = (lado - grosor) / 2
  const largo = 2 * Math.PI * r
  const color = p >= 70 ? 'var(--ls-e-verde)' : p >= 40 ? 'var(--ls-e-ambar)' : 'var(--ls-e-rojo)'
  return (
    <span className="relative grid shrink-0 place-items-center" style={{ width: lado, height: lado }}>
      <svg width={lado} height={lado} className="-rotate-90" aria-hidden>
        <circle cx={lado / 2} cy={lado / 2} r={r} fill="none" stroke="var(--ls-sup3)" strokeWidth={grosor} />
        <circle cx={lado / 2} cy={lado / 2} r={r} fill="none" stroke={color} strokeWidth={grosor} strokeLinecap="round" strokeDasharray={`${(Math.max(0, Math.min(100, p)) / 100) * largo} ${largo}`} style={{ filter: `drop-shadow(0 0 6px ${mezcla(color, 45)})`, transition: 'stroke-dasharray .8s cubic-bezier(.22,1,.36,1)' }} />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-center">{children}</span>
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Vendedores: nombre (Keepa) y valoración                              */
/* ------------------------------------------------------------------ */

/**
 * Ancho real de un contenedor, en px. Las gráficas se dibujan a ese ancho (viewBox = ancho real) para que el texto mida siempre
 * lo mismo: con un viewBox fijo estirado a toda la pantalla, las letras crecían al doble o al triple.
 * Ref de función: funciona aunque el contenedor aparezca después (render condicional).
 */
export function useAncho<T extends HTMLElement = HTMLDivElement>(): [(el: T | null) => void, number] {
  const [el, setEl] = useState<T | null>(null)
  const [ancho, setAncho] = useState(0)
  useEffect(() => {
    if (!el) return
    const medir = () => {
      const w = Math.floor(el.getBoundingClientRect().width)
      setAncho((a) => (a === w ? a : w))
    }
    medir()
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', medir)
      return () => window.removeEventListener('resize', medir)
    }
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [el])
  return [setEl, ancho]
}

/** Marcas «redondas» para un eje que empieza en 0 (0, 20, 40, 60, 80 en vez de 0, 16, 32, 47, 63). Con `entero`, el paso mínimo es 1. */
export function marcasEje(max: number, n = 4, entero = true): { tope: number; marcas: number[] } {
  if (!Number.isFinite(max) || max <= 0) return { tope: 1, marcas: [0, 1] }
  const bruto = max / n
  const pot = 10 ** Math.floor(Math.log10(bruto))
  const candidatos = [1, 2, 2.5, 5, 10].map((m) => Math.round(m * pot * 1e9) / 1e9).filter((v) => !entero || Number.isInteger(v))
  let paso = candidatos.find((v) => v >= bruto - 1e-9) ?? 10 * pot
  if (entero) paso = Math.max(1, Math.round(paso))
  const tope = Math.ceil(max / paso - 1e-9) * paso
  const marcas: number[] = []
  for (let v = 0; v <= tope + 1e-9; v += paso) marcas.push(Math.round(v * 1e6) / 1e6)
  return { tope, marcas }
}

export const VendedoresCtx = createContext<Record<string, VendedorInfo>>({})
export const useVendedor = (id: string | null | undefined): VendedorInfo | null => {
  const m = useContext(VendedoresCtx)
  return id ? m[id] ?? null : null
}

/** El nombre de un vendedor si se sabe; si no, su ID */
export function NombreVendedor({ id, conId = false, className }: { id: string | null | undefined; conId?: boolean; className?: string }) {
  const v = useVendedor(id)
  if (!id) return null
  return (
    <span className={className} title={id}>
      {v?.nombre ?? <span className="font-mono">{id}</span>}
      {conId && v?.nombre && <span className="ml-1.5 font-mono text-[10.5px] text-[var(--ls-t4)]">{id}</span>}
    </span>
  )
}

export function Valoracion({ v }: { v: VendedorInfo | null }) {
  if (!v || v.valoracion == null) return null
  const tono = v.valoracion >= 95 ? 'var(--ls-e-verde)' : v.valoracion >= 85 ? 'var(--ls-e-ambar)' : 'var(--ls-e-rojo)'
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--ls-t3)]" title="Valoraciones positivas del último año (Keepa)">
      <Star className="h-3 w-3" style={{ color: tono, fill: tono }} aria-hidden />
      <b className="font-semibold" style={{ color: tono }}>{Math.round(v.valoracion)} %</b>
      {v.valoraciones != null && <span>· {v.valoraciones.toLocaleString('es-ES')} val.</span>}
    </span>
  )
}

/** Iniciales con un color estable por vendedor */
export function AvatarVendedor({ id, nombre }: { id: string; nombre: string | null }) {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const tonos = ['var(--ls-e-azul)', 'var(--ls-e-violeta)', 'var(--ls-e-cian)', 'var(--ls-e-magenta)', 'var(--ls-e-naranja)', 'var(--ls-e-verde)']
  const c = tonos[h % tonos.length]
  const ini = (nombre ?? id).replace(/[^\p{L}\p{N} ]/gu, '').split(' ').filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || '?'
  return <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold" style={{ background: mezcla(c, 18), color: c, border: `1px solid ${mezcla(c, 35)}` }}>{ini}</span>
}

/* ------------------------------------------------------------------ */
/* Horas fuertes: a qué horas tiene la Buy Box, con hover               */
/* ------------------------------------------------------------------ */

export function HorasFuertes({ horas }: { horas: number[] }) {
  const [sobre, setSobre] = useState<number | null>(null)
  const total = horas.reduce((a, b) => a + (b ?? 0), 0)
  const max = Math.max(1, ...horas)
  const pico = total > 0 ? horas.indexOf(Math.max(...horas)) : null
  return (
    <span className="relative inline-flex flex-col gap-1" onMouseLeave={() => setSobre(null)}>
      <span className="flex h-7 items-end gap-[2px]" role="img" aria-label={pico != null ? `Más fuerte entre las ${pico} y las ${pico + 1}` : 'Sin datos'}>
        {Array.from({ length: 24 }, (_, h) => {
          const v = horas[h] ?? 0
          const alto = v ? Math.max(18, (v / max) * 100) : 12
          return (
            <span
              key={h}
              onMouseEnter={() => setSobre(h)}
              className="w-[6px] cursor-default rounded-[2px] transition-[opacity,transform]"
              style={{ height: `${alto}%`, background: v ? `color-mix(in srgb, var(--ls-mod-marketing) ${35 + (v / max) * 65}%, transparent)` : 'var(--ls-linea2)', opacity: sobre != null && sobre !== h ? 0.45 : 1, transform: sobre === h ? 'scaleY(1.08)' : undefined }}
            />
          )
        })}
      </span>
      <span className="flex justify-between text-[9.5px] tabular-nums text-[var(--ls-t4)]"><span>0 h</span><span>12</span><span>23</span></span>
      {sobre != null && (
        <span className="pointer-events-none absolute -top-9 z-10 whitespace-nowrap rounded-[8px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-2 py-1 text-[11.5px] text-[var(--ls-t1)] shadow-[var(--ls-sombra-2)]" style={{ left: Math.min(sobre * 8, 120) }}>
          {sobre}:00–{sobre + 1}:00 · <b>{horas[sobre] ?? 0}</b> {horas[sobre] === 1 ? 'vez' : 'veces'} con la Buy Box
        </span>
      )}
      <span className="text-[10.5px] text-[var(--ls-t3)]">{pico != null ? <>pico <b className="text-[var(--ls-t1)]">{pico}–{pico + 1} h</b></> : 'aún sin Buy Box'}</span>
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Los textos del motor, legibles                                      */
/* ------------------------------------------------------------------ */

/**
 * El motor escribe sus motivos con punto decimal («a 18.99») y con el ID del vendedor («la tiene A3BKS9EW0YQ1XR»). Al pintarlos: coma decimal y
 * el NOMBRE de la tienda si se sabe (el ID queda en el hover). Vale también para los motivos ya guardados.
 */
export function useTextoMotor() {
  const vendedores = useContext(VendedoresCtx)
  return (texto: string | null | undefined): string => {
    if (!texto) return ''
    return texto
      .replace(/(\d)\.(\d{1,2})(?!\d)/g, '$1,$2')
      .replace(/\b(A[0-9A-Z]{9,16})\b/g, (id) => vendedores[id]?.nombre ?? id)
  }
}

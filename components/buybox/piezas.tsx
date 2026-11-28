'use client'

import type { ReactNode } from 'react'
import { Crown, HelpCircle, Minus, UserRound } from 'lucide-react'
import { COLOR_ESTADO, type TonoEstado } from '@/lib/estilo/denso'
import { mezcla } from '@/components/ui-ls/utilidades'
import { marketplaceById } from '@/lib/types/amazon'
import type { FilaBB } from '@/lib/buybox/tipos-ui'

export const cx = (...xs: Array<string | false | null | undefined>) => xs.filter(Boolean).join(' ')

const SIMBOLO: Record<string, string> = { EUR: '€', GBP: '£', USD: '$', SEK: 'kr', PLN: 'zł', TRY: '₺', MXN: '$', CAD: '$' }
export function dinero(n: number | null | undefined, moneda = 'EUR', dec = 2): string {
  if (n == null || !Number.isFinite(n)) return '—'
  return `${n.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec })} ${SIMBOLO[moneda] ?? moneda}`
}
export const pct = (n: number | null | undefined, dec = 1) => (n == null || !Number.isFinite(n) ? '—' : `${n.toLocaleString('es-ES', { maximumFractionDigits: dec })} %`)
export const entero = (n: number | null | undefined) => (n == null ? '—' : Math.round(n).toLocaleString('es-ES'))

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
export function EstadoBuyBox({ f }: { f: Pick<FilaBB, 'buybox' | 'vendedorBuybox' | 'canalBuybox'> }) {
  if (f.buybox == null) return <Pastilla tono="gris">Sin leer</Pastilla>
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

export function Cifra({ etiqueta, valor, nota, tono }: { etiqueta: string; valor: ReactNode; nota?: ReactNode; tono?: TonoEstado }) {
  return (
    <div className="min-w-0 rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-4 shadow-[var(--ls-sombra-1)]">
      <p className="truncate text-[12px] text-[var(--ls-t4)]">{etiqueta}</p>
      <p className="mt-1 truncate text-[24px] font-semibold tabular-nums leading-tight" style={{ color: tono ? COLOR_ESTADO[tono] : 'var(--ls-t1)' }}>{valor}</p>
      {nota && <p className="mt-1 text-[12px] leading-[1.4] text-[var(--ls-t3)]">{nota}</p>}
    </div>
  )
}

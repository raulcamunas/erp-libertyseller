'use client'

import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, ChevronDown, LogOut, TriangleAlert } from 'lucide-react'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { CAJA } from '@/components/marketing-test/piezas'
import { entero } from '@/components/marketing-test/formato'
import type { Movimientos, Mov } from '@/lib/seo/movimientos'
import type { GastoSemanal } from '@/lib/seo/periodo-mostrado'
import { frasesSinVentas, sinVentasEnPeriodo, type TramoSinVentas } from '@/lib/seo/sin-stock'

/**
 * «MOVIMIENTOS DE LA SEMANA» (encima de las tareas de Qué hacer hoy). Un bloque por producto:
 *   ▲ N suben · ▼ N bajan · N salen del informe, y las 3 búsquedas que más pesan con su cambio en puntos (pulsar abre la búsqueda).
 * La regla está en lib/seo/movimientos.ts (última semana frente a la media de las 4 anteriores, solo búsquedas relevantes con volumen).
 * CAÍDA GENERAL: si más de la mitad de las búsquedas de un producto bajan o salen a la vez, banner rojo con el gasto PPC de esas semanas: suele ser publicidad, stock o
 * supresión, no SEO.
 */

const pt = (d: number | null) => (d == null ? 'ya no sale' : `${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d).toLocaleString('es-ES', { maximumFractionDigits: 1 })} pt`)

export function FranjaDeMovimientos({
  porProducto,
  nombreDe,
  gastoSemanal,
  sinVentas = null,
  verBusqueda,
  mkt = null,
}: {
  porProducto: ReadonlyArray<{ asin: string; mov: Movimientos }>
  nombreDe: (asin: string) => string
  gastoSemanal: GastoSemanal[] | null
  /** Por ASIN, los tramos sin ventas en FBA (lib/seo/sin-stock.ts): si la semana tuvo días sin stock, el banner lo dice */
  sinVentas?: Record<string, TramoSinVentas[]> | null
  verBusqueda: (asin: string, consulta: string) => void
  /** El país de la cuenta, para la foto del producto */
  mkt?: string | null
}) {
  if (porProducto.length === 0) return null
  const semanas = Math.max(...porProducto.map((p) => p.mov.semanasLeidas))
  if (semanas < 5) {
    return (
      <div className={`${CAJA} px-4 py-3 text-[12.5px] text-[var(--ls-t3)]`}>
        <b className="font-semibold text-[var(--ls-t2)]">Movimientos de la semana:</b> salen con 5 semanas de historial de Brand Analytics (hay {semanas}).
      </div>
    )
  }
  return <ListaDeMovimientos porProducto={porProducto} nombreDe={nombreDe} gastoSemanal={gastoSemanal} sinVentas={sinVentas} verBusqueda={verBusqueda} mkt={mkt} />
}

/** Cuántos productos se ven de entrada: el resto, con «Ver todos» (con 20 productos la lista empujaba las tareas fuera de la pantalla) */
const DE_ENTRADA = 6

function ListaDeMovimientos({ porProducto, nombreDe, gastoSemanal, sinVentas, verBusqueda, mkt }: {
  porProducto: ReadonlyArray<{ asin: string; mov: Movimientos }>
  nombreDe: (asin: string) => string
  gastoSemanal: GastoSemanal[] | null
  sinVentas: Record<string, TramoSinVentas[]> | null
  verBusqueda: (asin: string, consulta: string) => void
  mkt: string | null
}) {
  const [todos, setTodos] = useState(false)
  // Primero las caídas generales y después lo que más se ha movido (antes iban en el orden de la lista de productos)
  const conAlgo = porProducto
    .filter((p) => p.mov.suben.length + p.mov.bajan.length + p.mov.salen.length > 0)
    .sort((a, b) => Number(b.mov.caidaGeneral) - Number(a.mov.caidaGeneral) || (b.mov.bajan.length + b.mov.salen.length) - (a.mov.bajan.length + a.mov.salen.length) || b.mov.suben.length - a.mov.suben.length)
  const enPantalla = todos ? conAlgo : conAlgo.slice(0, DE_ENTRADA)
  const resumen = conAlgo.reduce((r, p) => ({ suben: r.suben + p.mov.suben.length, bajan: r.bajan + p.mov.bajan.length, salen: r.salen + p.mov.salen.length }), { suben: 0, bajan: 0, salen: 0 })
  return (
    <section className={`${CAJA} px-4 py-3`} aria-label="Movimientos de la semana">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-[var(--ls-t1)]">Movimientos de la semana</h3>
        {conAlgo.length > 0 && (
          <span className="text-[12px] tabular-nums text-[var(--ls-t3)]" title="Búsquedas que se han movido más del 40 % frente a la media de las 4 semanas anteriores, sumando todos los productos">
            {conAlgo.length} {conAlgo.length === 1 ? 'producto' : 'productos'} · <span style={{ color: COLOR_ESTADO.verde }}>▲ {resumen.suben}</span> · <span style={{ color: COLOR_ESTADO.rojo }}>▼ {resumen.bajan}</span> · {resumen.salen} ya no salen
          </span>
        )}
      </div>
      <p className="mt-0.5 text-[12px] leading-[1.45] text-[var(--ls-t4)]">
        Cómo le ha ido a cada producto en sus búsquedas en la última semana de Brand Analytics{semanaDe(porProducto)}, frente a la media de las 4 anteriores. <span style={{ color: COLOR_ESTADO.verde }}>▲ Sube</span> o{' '}
        <span style={{ color: COLOR_ESTADO.rojo }}>▼ baja</span>: su parte de las impresiones de esa búsqueda ha cambiado un 40 % o más. <b className="font-semibold text-[var(--ls-t3)]">Ya no sale</b>: antes aparecía en esa búsqueda y esta semana no (o muy abajo). Pulsa una búsqueda para verla.
      </p>
      {conAlgo.length === 0 ? (
        <p className="mt-1 text-[12.5px] text-[var(--ls-t3)]">Semana estable: ninguna búsqueda se ha movido más del 40 %.</p>
      ) : (
        <ul className="mt-2 flex flex-col divide-y divide-[var(--ls-linea)]">
          {enPantalla.map(({ asin, mov }) => {
            const top = [...mov.suben, ...mov.bajan, ...mov.salen].sort((a, b) => b.comprasTotalMedia - a.comprasTotalMedia).slice(0, 3)
            const gasto = gastoSemanal ? semanasDeGasto(gastoSemanal, asin, mov.semana) : null
            const sv = sinVentas?.[asin] && mov.semana ? sinVentasEnPeriodo(sinVentas[asin], mov.semana, new Date(Date.parse(`${mov.semana}T00:00:00Z`) + 6 * 86_400_000).toISOString().slice(0, 10)) : null
            const sinStock = sv != null && sv.dias >= 3
            return (
              <li key={asin} className="flex min-w-0 gap-3 py-2.5 first:pt-1">
                <ImagenDeProducto asin={asin} mkt={mkt} lado={38} redondeo={8} titulo={nombreDe(asin)} />
                <div className="min-w-0 flex-1">
                {mov.caidaGeneral && (
                  <p className="mb-1.5 flex items-start gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[12.5px]" style={{ color: COLOR_ESTADO.rojo, background: `color-mix(in srgb, ${COLOR_ESTADO.rojo} 10%, transparent)` }}>
                    <TriangleAlert className="mt-[2px] h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span>
                      {sinStock
                        ? `Caen a la vez más de la mitad de sus búsquedas y esa semana se quedó sin stock: ${frasesSinVentas(sv.tramos)} No es SEO.`
                        : 'Caen a la vez más de la mitad de sus búsquedas: probablemente no es SEO, revisa campañas, stock o supresión.'}
                      {gasto && gasto.length > 1 ? ` Gasto PPC: ${gasto.map((g) => entero(g)).join(' → ')}.` : ''}
                    </span>
                  </p>
                )}
                <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-[12.5px]">
                  <span className="min-w-0 truncate font-semibold text-[var(--ls-t1)]" title={nombreDe(asin)}>{nombreDe(asin)}</span>
                  <span className="font-mono text-[11px] text-[var(--ls-t4)]">{asin}</span>
                  <span className="tabular-nums text-[var(--ls-t3)]">
                    <span style={{ color: COLOR_ESTADO.verde }}>▲ {mov.suben.length}</span> suben · <span style={{ color: COLOR_ESTADO.rojo }}>▼ {mov.bajan.length}</span> bajan · {mov.salen.length} ya no {mov.salen.length === 1 ? 'sale' : 'salen'}
                  </span>
                </p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {top.map((m) => (
                    <ChipDeMovimiento key={m.consulta} m={m} tipo={mov.suben.includes(m) ? 'sube' : mov.bajan.includes(m) ? 'baja' : 'sale'} onClick={() => verBusqueda(asin, m.consulta)} />
                  ))}
                </div>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {conAlgo.length > DE_ENTRADA && (
        <button type="button" onClick={() => setTodos((t) => !t)} className="mt-1 inline-flex items-center gap-1 text-[12px] text-[var(--ls-acc)] hover:underline">
          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${todos ? 'rotate-180' : ''}`} aria-hidden />
          {todos ? 'Ver menos' : `Ver los ${conAlgo.length} productos`}
        </button>
      )}
    </section>
  )
}

function ChipDeMovimiento({ m, tipo, onClick }: { m: Mov; tipo: 'sube' | 'baja' | 'sale'; onClick: () => void }) {
  const color = tipo === 'sube' ? COLOR_ESTADO.verde : tipo === 'baja' ? COLOR_ESTADO.rojo : COLOR_ESTADO.gris
  const Icono = tipo === 'sube' ? ArrowUpRight : tipo === 'baja' ? ArrowDownRight : LogOut
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Cuota de impresiones: ${m.cuotaAhora == null ? 'esta semana no sale en esta búsqueda' : `${m.cuotaAhora.toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`} frente a una media de ${m.cuotaMedia.toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`}
      className="inline-flex max-w-full items-center gap-1 rounded-full border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-2 py-0.5 text-[12px] hover:bg-[var(--ls-sup2)] [@media(pointer:coarse)]:min-h-[36px]"
    >
      <Icono className="h-3 w-3 shrink-0" style={{ color }} aria-hidden />
      <span className="max-w-[220px] truncate text-[var(--ls-t2)]">{m.consulta}</span>
      <span className="shrink-0 font-semibold tabular-nums" style={{ color }}>
        {pt(m.deltaPt)}
      </span>
    </button>
  )
}

/** « (semana del 16 al 22 nov)»: la semana que se mira, la más reciente de los productos */
function semanaDe(porProducto: ReadonlyArray<{ mov: Movimientos }>): string {
  const s = porProducto.map((p) => p.mov.semana).filter((x): x is string => !!x).sort().at(-1)
  if (!s) return ''
  const d = new Date(`${s}T00:00:00Z`)
  const h = new Date(d.getTime() + 6 * 86_400_000)
  const f = (x: Date, mes: boolean) => x.toLocaleDateString('es-ES', { day: 'numeric', ...(mes ? { month: 'short' } : {}), timeZone: 'UTC' })
  return ` (semana del ${f(d, d.getUTCMonth() !== h.getUTCMonth())} al ${f(h, true)})`
}

/** El gasto PPC de las 5 semanas que se miran (las 4 anteriores y la de ahora), en orden */
function semanasDeGasto(gasto: GastoSemanal[], asin: string, semana: string | null): number[] | null {
  if (!semana) return null
  const delAsin = gasto.filter((g) => g.asin === asin)
  if (delAsin.length === 0) return null
  // La semana de Brand Analytics empieza en domingo, igual que el gasto semanal
  const desde = new Date(Date.parse(`${semana}T00:00:00Z`) - 28 * 86_400_000).toISOString().slice(0, 10)
  return delAsin.filter((g) => g.desde >= desde && g.desde <= semana).sort((a, b) => a.desde.localeCompare(b.desde)).map((g) => Math.round(g.gasto))
}

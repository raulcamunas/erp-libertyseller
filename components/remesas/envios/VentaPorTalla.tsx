'use client'

import { useMemo } from 'react'
import { ChevronDown, Ruler } from 'lucide-react'
import type { RemesaDePanel } from '@/lib/fba/datos'
import { ventaPorTalla, type FilaTalla } from '@/lib/fba/tallas'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { TACTIL } from '@/components/ui-ls'
import { cx } from '../comun/ui'
import { VIZ } from '../comun/graficos'
import { entero } from '../formato'
import { ventasDeLinea } from './reglas'

/**
 * VENTA POR TALLA, SUMANDO TODOS LOS ENVÍOS (solo agencia, 18 dic 2026).
 *
 * Plegada encima de la lista: de cada talla, cuánto de lo que llegó se ha vendido, cuánto se devuelve, cuánto queda y para cuántos días al ritmo de
 * los últimos 30. Las tallas que se venden bastante menos que la media salen en ámbar: son las que hay que mandar menos. Sin tallas (menos del 80 %
 * de lo que llegó la lleva en la variante o al final del SKU) no sale. El cálculo está en lib/fba/tallas.ts.
 */
export function VentaPorTalla({ envios, hoy, className }: { envios: RemesaDePanel[]; hoy: string; className?: string }) {
  const filas = useMemo(
    () => ventaPorTalla(envios.map((r) => ({ lineas: r.lineas.map((l) => ({ ...l, vendidas: ventasDeLinea(l).ventas })) })), hoy),
    [envios, hoy]
  )
  if (!filas) return null

  const llegaron = filas.reduce((s, f) => s + f.llegaron, 0)
  const vendidas = filas.reduce((s, f) => s + f.vendidas, 0)
  const media = llegaron > 0 ? vendidas / llegaron : 0
  // «Se vende menos»: 15 puntos o más por debajo de la media de todas las tallas
  const flojas = filas.filter((f) => f.pctVendido !== null && f.llegaron >= 5 && f.pctVendido < media - 0.15)

  return (
    <details className={cx('group rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]', className)}>
      <summary className={cx('flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 [&::-webkit-details-marker]:hidden', TACTIL)}>
        <Ruler className="h-4 w-4 text-[var(--ls-t3)]" aria-hidden />
        <span className="text-[13.5px] font-semibold text-[var(--ls-t1)]">Venta por talla</span>
        <span className="text-[12px] text-[var(--ls-t3)]">
          {Math.round(media * 100)} % vendido de media
          {flojas.length > 0 && (
            <>
              {' · '}
              <span style={{ color: COLOR_ESTADO.ambar }}>
                se {flojas.length === 1 ? 'vende' : 'venden'} menos la {flojas.map((f) => f.talla).join(', ')} ({flojas.map((f) => `${Math.round((f.pctVendido ?? 0) * 100)} %`).join(', ')})
              </span>
            </>
          )}
        </span>
        <span className="ml-auto inline-flex items-center gap-2 text-[11px] text-[var(--ls-t4)]">
          Solo lo ve el equipo
          <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden />
        </span>
      </summary>
      <div className="overflow-x-auto border-t border-[var(--ls-linea)] px-2 pb-3 pt-1">
        <table className="w-full min-w-[640px] border-separate border-spacing-0 text-[12.5px]">
          <thead>
            <tr className="text-[11px] font-semibold text-[var(--ls-t4)]">
              <th className="h-8 px-2 text-left">Talla</th>
              <th className="px-2 text-right">Llegaron</th>
              <th className="px-2 text-right">Vendidas</th>
              <th className="w-[30%] px-2 text-left">De lo que llegó</th>
              <th className="px-2 text-right" title="De cada 100 que salen, cuántas vuelven">Devoluciones</th>
              <th className="px-2 text-right">Quedan</th>
              <th className="px-2 text-right" title="Lo que se ha vendido de la talla por día en los últimos 30 días, sumando todos los envíos">Ud/día (30 d)</th>
              <th className="px-2 text-right" title="Lo que queda entre el ritmo de los últimos 30 días">Días de stock</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <Fila key={f.talla} f={f} floja={flojas.includes(f)} />
            ))}
          </tbody>
        </table>
        <p className="px-2 pt-2 text-[11.5px] text-[var(--ls-t4)]">
          Todos los envíos juntos. Vendidas en neto de devoluciones; la talla sale de la variante o del final del SKU.
        </p>
      </div>
    </details>
  )
}

function Fila({ f, floja }: { f: FilaTalla; floja: boolean }) {
  const pct = f.pctVendido === null ? null : Math.round(f.pctVendido * 100)
  const dev = f.pctDevuelto === null ? null : Math.round(f.pctDevuelto * 100)
  const dias = f.diasDeStock === null ? null : Math.round(f.diasDeStock)
  return (
    <tr className="hover:[&>td]:bg-[var(--ls-sup2)]">
      <td className="h-8 border-t border-[var(--ls-linea)] px-2 font-semibold text-[var(--ls-t1)]">{f.talla}</td>
      <td className="border-t border-[var(--ls-linea)] px-2 text-right tabular-nums text-[var(--ls-t2)]">{entero(f.llegaron)}</td>
      <td className="border-t border-[var(--ls-linea)] px-2 text-right tabular-nums text-[var(--ls-t2)]">{entero(f.vendidas)}</td>
      <td className="border-t border-[var(--ls-linea)] px-2">
        <div className="flex items-center gap-2">
          <div className="h-[6px] flex-1 overflow-hidden rounded-full bg-[var(--ls-sup3)]">
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, pct ?? 0)}%`, background: floja ? COLOR_ESTADO.ambar : VIZ.vendidas }} />
          </div>
          <span className={cx('w-[38px] shrink-0 text-right tabular-nums', floja ? 'font-semibold' : 'text-[var(--ls-t2)]')} style={floja ? { color: COLOR_ESTADO.ambar } : undefined}>
            {pct === null ? '—' : `${pct} %`}
          </span>
        </div>
      </td>
      <td className="border-t border-[var(--ls-linea)] px-2 text-right tabular-nums text-[var(--ls-t2)]">{dev === null ? '—' : `${dev} %`}</td>
      <td className="border-t border-[var(--ls-linea)] px-2 text-right tabular-nums text-[var(--ls-t1)]">{entero(f.quedan)}</td>
      <td className="border-t border-[var(--ls-linea)] px-2 text-right tabular-nums text-[var(--ls-t2)]">{f.ritmo > 0 ? f.ritmo.toLocaleString('es-ES', { maximumFractionDigits: 1 }) : '—'}</td>
      <td className="border-t border-[var(--ls-linea)] px-2 text-right tabular-nums text-[var(--ls-t2)]">
        {f.quedan === 0 ? <span className="text-[var(--ls-t4)]">agotada</span> : dias === null ? <span className="text-[var(--ls-t4)]">sin ventas</span> : dias > 365 ? '+365' : entero(dias)}
      </td>
    </tr>
  )
}

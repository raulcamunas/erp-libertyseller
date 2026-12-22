'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react'
import type { LecturaDelAlmacen } from '@/lib/almacen-dantec/servidor'
import { CLIENTE_ABRIL } from '@/lib/almacen-dantec/stock'

/**
 * ALMACÉN DANTEC: el stock real de Abril Store en el almacén de Dantec (BYA Platform). La lectura se hace en el servidor al abrir la página;
 * «Volver a leer» la repite. La regla de cajas → unidades está en lib/almacen-dantec/stock.ts.
 */

const n = (x: number) => x.toLocaleString('es-ES')
const hora = (iso: string) => new Date(iso).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Madrid' })
const BOTON = 'inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[var(--ls-linea)] px-2.5 text-[12.5px] font-medium text-[var(--ls-t2)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)] disabled:opacity-50'
const FICHA = 'rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)]'
const MULTIPLOS = `/dashboard/remesas?cliente=${CLIENTE_ABRIL}`

function Cifra({ titulo, valor, pie }: { titulo: string; valor: string; pie: string }) {
  return (
    <div className={`${FICHA} px-4 py-3`}>
      <p className="text-[11.5px] font-medium uppercase tracking-wide text-[var(--ls-t4)]">{titulo}</p>
      <p className="mt-1 text-[24px] font-semibold tabular-nums text-[var(--ls-t1)]">{valor}</p>
      <p className="mt-0.5 text-[12px] text-[var(--ls-t3)]">{pie}</p>
    </div>
  )
}

export function AlmacenDantec({ lectura }: { lectura: LecturaDelAlmacen }) {
  const router = useRouter()
  const [leyendo, empezar] = useTransition()
  const releer = () => empezar(() => router.refresh())

  return (
    <div className="mx-auto flex max-w-[1100px] flex-col gap-5 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-[var(--ls-t1)]">Almacén Dantec</h1>
          <p className="mt-1 max-w-[760px] text-[13px] text-[var(--ls-t3)]">
            El stock real de Abril Store en el almacén de Dantec{lectura.ok ? ` («${lectura.almacen}»)` : ''}, leído de BYA al abrir esta página. BYA cuenta los cojines y la bañera por cajas
            cerradas: cada caja lleva lo mismo que su caja de serie, o sea el múltiplo del producto en{' '}
            <Link href={MULTIPLOS} className="underline decoration-[var(--ls-linea)] underline-offset-2 hover:text-[var(--ls-t1)]">Remesas → Múltiplos</Link>.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {lectura.ok && <span className="text-[12px] text-[var(--ls-t4)]">Leído el {hora(lectura.leidoEn)}</span>}
          <button type="button" className={BOTON} onClick={releer} disabled={leyendo}>
            {leyendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Volver a leer
          </button>
        </div>
      </header>

      {!lectura.ok ? (
        <section className={`${FICHA} flex items-start gap-3 p-4`}>
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ls-t3)]" />
          {lectura.sinClave ? (
            <div className="text-[13px] text-[var(--ls-t2)]">
              <p className="font-semibold text-[var(--ls-t1)]">Falta la clave de BYA</p>
              <p className="mt-1 text-[var(--ls-t3)]">
                Añade la variable <code className="font-mono text-[12px]">BYA_API_KEY</code> con la clave de Dantec en las variables de entorno del ERP en Easypanel y vuelve a
                desplegar. La clave no se guarda ni en el código ni en la base.
              </p>
            </div>
          ) : (
            <div className="text-[13px] text-[var(--ls-t2)]">
              <p className="font-semibold text-[var(--ls-t1)]">No se ha podido leer el almacén</p>
              <p className="mt-1 text-[var(--ls-t3)]">{lectura.mensaje}</p>
            </div>
          )}
        </section>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Cifra titulo="Unidades en el almacén" valor={n(lectura.stock.unidades)} pie={lectura.stock.sinMultiplo.length ? 'Sin contar los productos sin múltiplo' : 'Cajas pasadas a unidades'} />
            <Cifra titulo="Cajas cerradas" valor={n(lectura.stock.cajas)} pie="Lo que BYA cuenta por cajas" />
            <Cifra titulo="Productos" valor={n(lectura.stock.filas.length)} pie={`${n(lectura.stock.filas.filter((f) => f.cantidad > 0).length)} con stock`} />
          </div>

          <section className={`${FICHA} overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px]">
                <thead className="bg-[var(--ls-sup2)] text-left text-[11px] uppercase tracking-wide text-[var(--ls-t4)]">
                  <tr>
                    <th className="px-4 py-2 font-medium">Producto</th>
                    <th className="px-3 py-2 font-medium">SKU en Amazon</th>
                    <th className="px-3 py-2 text-right font-medium">En BYA</th>
                    <th className="px-3 py-2 text-right font-medium">Unidades por caja</th>
                    <th className="px-4 py-2 text-right font-medium">Unidades</th>
                  </tr>
                </thead>
                <tbody>
                  {lectura.stock.filas.map((f) => (
                    <tr key={f.productoId} className="border-t border-[var(--ls-linea)]">
                      <td className="px-4 py-2.5">
                        <p className="text-[var(--ls-t1)]">{f.nombre}</p>
                        <p className="font-mono text-[11.5px] text-[var(--ls-t4)]">{f.skuBya}</p>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[12.5px] text-[var(--ls-t2)]">{f.skuAmazon ?? <span className="font-sans text-[var(--ls-t4)]">Sin equivalencia</span>}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[var(--ls-t2)]">{n(f.cantidad)} {f.enCajas ? (f.cantidad === 1 ? 'caja' : 'cajas') : 'ud'}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-[var(--ls-t3)]">
                        {!f.enCajas ? 'Por unidades' : f.unidadesPorCaja ? n(f.unidadesPorCaja) : <Link href={MULTIPLOS} className="underline underline-offset-2">Falta el múltiplo</Link>}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[14px] font-semibold tabular-nums text-[var(--ls-t1)]">{f.unidades === null ? '—' : n(f.unidades)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-[var(--ls-linea)] bg-[var(--ls-sup2)]">
                    <td className="px-4 py-2.5 font-semibold text-[var(--ls-t1)]" colSpan={2}>Total</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-[var(--ls-t2)]">{n(lectura.stock.cajas)} cajas</td>
                    <td />
                    <td className="px-4 py-2.5 text-right text-[14px] font-semibold tabular-nums text-[var(--ls-t1)]">{n(lectura.stock.unidades)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {(lectura.stock.sinMultiplo.length > 0 || lectura.stock.sinEquivalencia.length > 0) && (
            <section className={`${FICHA} p-4 text-[12.5px] text-[var(--ls-t3)]`}>
              {lectura.stock.sinMultiplo.length > 0 && <p>Sin múltiplo, sus cajas no se pueden pasar a unidades: {lectura.stock.sinMultiplo.join(', ')}. Ponlo en Remesas → Múltiplos.</p>}
              {lectura.stock.sinEquivalencia.length > 0 && <p className={lectura.stock.sinMultiplo.length ? 'mt-1' : ''}>Productos de BYA sin SKU de Amazon (hay que añadir la equivalencia): {lectura.stock.sinEquivalencia.join(', ')}.</p>}
            </section>
          )}
        </>
      )}
    </div>
  )
}

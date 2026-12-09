'use client'

import { useState } from 'react'
import Link from 'next/link'
import { FileText, Plus, Trash2 } from 'lucide-react'
import type { TreasuryExtra } from '@/lib/types/treasury'
import { BotonEstado, campoEnLinea, campoNumero, dinero } from './piezas'

/**
 * LOS SUBENCARGOS DE UN CLIENTE EN UN MES, DESPLEGADOS DEBAJO DE SU FILA EN TESORERÍA.
 *
 * Creatividades, packaging, un estudio… Cada uno con su concepto y lo que nos paga el cliente por él. Suma en el total del
 * cliente y en los ingresos del mes, y se factura aparte desde Facturación (una factura por subencargo). Enviado y cobrado
 * los pone Facturación al enviar y cobrar en Zoho; aquí se pueden marcar a mano, como las del mes.
 *
 * Las columnas son las de la tabla de clientes: concepto (cliente, día y fee), importe (comisión), total, factura y acción.
 */

const celda = 'px-1 py-1'

export function FilasDeSubencargos({
  subencargos,
  moneda,
  onGuardar,
  onAnadir,
  onBorrar,
}: {
  subencargos: TreasuryExtra[]
  /** La del cliente: los de Portico van en dólares */
  moneda?: string | null
  onGuardar: (id: string, cambio: Partial<TreasuryExtra>) => void
  onAnadir: (concepto: string, importe: number) => Promise<boolean>
  onBorrar: (x: TreasuryExtra) => void
}) {
  const [concepto, setConcepto] = useState('')
  const [importe, setImporte] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function anadir() {
    const n = Number(importe.replace(',', '.'))
    if (!concepto.trim() || !(n > 0)) return
    setGuardando(true)
    const ok = await onAnadir(concepto.trim(), Math.round(n * 100) / 100)
    setGuardando(false)
    if (ok) {
      setConcepto('')
      setImporte('')
    }
  }

  return (
    <>
      {subencargos.map((x) => (
        <tr key={x.id} className="group border-b border-[var(--ls-linea)] bg-[var(--ls-sup2)]">
          <td className={`${celda} pl-14`} colSpan={4}>
            <span className="flex items-center gap-1.5">
              <span className="-mt-2 h-3 w-3 shrink-0 rounded-bl border-b border-l border-[var(--ls-linea2)]" aria-hidden />
              <input
                defaultValue={x.concept}
                key={`c-${x.id}`}
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v && v !== x.concept) onGuardar(x.id, { concept: v })
                  else e.target.value = x.concept
                }}
                className={`${campoEnLinea} w-full text-[12px] text-[var(--ls-t2)]`}
                title="Concepto: es lo que sale en la factura"
              />
              {x.zoho_invoice_id ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[var(--ls-t3)]" title="Ya tiene su factura en Zoho">
                  <FileText className="h-3 w-3" /> Facturado
                </span>
              ) : (
                <Link href="/dashboard/facturacion" className="shrink-0 text-[11px] text-[var(--ls-acc)] hover:underline" title="Se factura aparte: en Facturación sale como una fila propia">
                  Facturar →
                </Link>
              )}
            </span>
          </td>
          <td className={celda}>
            <input
              defaultValue={String(x.amount).replace('.', ',')}
              key={`a-${x.id}`}
              inputMode="decimal"
              onBlur={(e) => {
                const n = Number(e.target.value.trim().replace(',', '.'))
                if (!(n >= 0) || Number.isNaN(n)) {
                  e.target.value = String(x.amount)
                  return
                }
                if (n !== Number(x.amount)) onGuardar(x.id, { amount: Math.round(n * 100) / 100 })
              }}
              className={`${campoNumero} w-full text-[12px]`}
              title="Lo que nos paga el cliente por él, sin IVA"
            />
          </td>
          <td className="px-2 py-1 text-right text-[12px] tabular-nums text-[var(--ls-t2)]">{dinero(Number(x.amount), { moneda })}</td>
          <td className="px-2 py-1">
            <span className="flex items-center gap-1">
              <BotonEstado activo={x.invoice_sent} tono="ambar" onClick={() => onGuardar(x.id, { invoice_sent: !x.invoice_sent })} title={x.invoice_sent ? 'Factura enviada' : 'Marcar como enviada'}>
                Enviada
              </BotonEstado>
              <BotonEstado activo={x.paid} tono="verde" onClick={() => onGuardar(x.id, { paid: !x.paid })} title={x.paid ? 'Cobrado' : 'Marcar como cobrado'}>
                Cobrada
              </BotonEstado>
            </span>
          </td>
          <td className="px-1 py-1 text-center">
            <button
              type="button"
              onClick={() => onBorrar(x)}
              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ls-t4)] transition-colors hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-e-rojo)]"
              title={x.zoho_invoice_id ? 'Quitar de Tesorería (la factura de Zoho se queda)' : 'Quitar este subencargo'}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </td>
        </tr>
      ))}
      <tr className="border-b border-[var(--ls-linea)] bg-[var(--ls-sup2)]">
        <td className={`${celda} pl-14`} colSpan={4}>
          <span className="flex items-center gap-1.5">
            <Plus className="h-3 w-3 shrink-0 text-[var(--ls-t4)]" />
            <input
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void anadir()}
              placeholder="Nuevo subencargo: creatividades, packaging, estudio…"
              className={`${campoEnLinea} w-full text-[12px]`}
            />
          </span>
        </td>
        <td className={celda}>
          <input
            value={importe}
            onChange={(e) => setImporte(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void anadir()}
            inputMode="decimal"
            placeholder={moneda === 'USD' ? '$' : '€'}
            className={`${campoNumero} w-full text-[12px]`}
          />
        </td>
        <td className="px-2 py-1" colSpan={3}>
          <button
            type="button"
            disabled={guardando || !concepto.trim() || !(Number(importe.replace(',', '.')) > 0)}
            onClick={() => void anadir()}
            className="rounded-lg px-2.5 py-1 text-[11.5px] font-semibold text-[var(--ls-acc)] transition-colors hover:bg-[var(--ls-acc-suave)] disabled:opacity-35 disabled:hover:bg-transparent"
          >
            Añadir
          </button>
        </td>
      </tr>
    </>
  )
}

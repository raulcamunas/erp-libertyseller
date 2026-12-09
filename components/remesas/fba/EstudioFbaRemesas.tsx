'use client'

import { toast } from 'sonner'
import { EstudioFba } from '@/components/buybox/EstudioFba'
import { marketplaceById } from '@/lib/types/amazon'
import { leerRespuesta } from '../comun/errores'
import type { CallbacksRemesas, ClienteRemesas } from '../comun/tipos-ui'
import { invalidarRemesas } from '../comun/useAgencia'
import { entero, fechaCorta } from '../formato'

/**
 * REMESAS › «MANDAR A FBA» (9 dic 2026). Raúl: «un estudio de productos posibles para FBA por cada cuenta de arbitraje, en Remesas, que tenga en
 * cuenta las impresiones, la Buy Box, el precio de compra… y que los que van bien por FBM se puedan migrar».
 *
 * Es el mismo estudio de Buy Box › FBA o FBM (lib/buybox/estudio-fba.ts: visitas y sesiones del informe de Ventas y tráfico de Amazon, Keepa,
 * quién tiene la Buy Box y con qué canal, coste de compra, comisión y tarifa FBA, stock del almacén), con una cosa más: se marcan los productos y
 * «Crear propuesta» hace el borrador de la remesa con sus unidades y lo abre en Propuestas. Solo la agencia y solo en las cuentas que vigila la
 * Buy Box (ClienteRemesas.estudioFba).
 *
 * Las líneas llevan el SKU por FBA si el ASIN ya tiene uno (reponer); si no, el de FBM: al hacer el envío en Seller Central ese SKU se pasa a FBA
 * (o se crea uno nuevo y se cambia en la propuesta).
 */
export function EstudioFbaRemesas({ cliente, callbacks }: { cliente: ClienteRemesas; callbacks: CallbacksRemesas }) {
  const crear = async (lineas: Parameters<NonNullable<Parameters<typeof EstudioFba>[0]['envio']>['crear']>[0]): Promise<boolean> => {
    const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
    // Dos SKU de FBM del mismo ASIN acaban en el mismo SKU por FBA: una línea con la suma
    const porSku = new Map<string, { sku: string; unidades: number; nombre: string | null; asin: string | null }>()
    for (const { fila, unidades } of lineas) {
      const sku = fila.skuFba ?? fila.sku
      const x = porSku.get(sku)
      if (x) x.unidades += unidades
      else porSku.set(sku, { sku, unidades, nombre: fila.titulo, asin: fila.asin })
    }
    const deFbm = lineas.filter(({ fila }) => !fila.skuFba).length
    try {
      const res = await fetch('/api/fba/remesas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clienteId: cliente.id,
          marketplaceId: cliente.mercadoRemesa,
          nombre: `Mandar a FBA ${fechaCorta(hoy)}`,
          fechaEnvio: hoy,
          referenciaEnvio: null,
          nota:
            deFbm > 0
              ? `Del estudio «Mandar a FBA». ${deFbm} ${deFbm === 1 ? 'producto va' : 'productos van'} hoy por FBM con su SKU: al crear el envío en Seller Central hay que pasarlo a FBA (o crear un SKU nuevo y cambiarlo aquí).`
              : 'Del estudio «Mandar a FBA».',
          lineas: [...porSku.values()].map((l) => ({ sku: l.sku, unidades: l.unidades, nombre: l.nombre, variante: null, fnsku: null, asin: l.asin, referencia: null })),
        }),
      })
      const r = await leerRespuesta<{ id: string }>(res, 'No se ha podido crear la propuesta')
      if (!r.ok) {
        toast.error(r.error)
        return false
      }
      const uds = [...porSku.values()].reduce((a, l) => a + l.unidades, 0)
      toast.success(`Propuesta creada: ${entero(porSku.size)} productos, ${entero(uds)} unidades`)
      invalidarRemesas(cliente.id)
      callbacks.onIrA('cliente', 'propuestas', { cliente: cliente.id, remesa: r.datos.id })
      return true
    } catch {
      toast.error('Se ha cortado la conexión con el servidor: no se ha creado nada.')
      return false
    }
  }

  return (
    <div className="min-w-0 space-y-3">
      <p className="text-[12px] leading-[1.5] text-[var(--ls-t4)]">
        Las remesas de {cliente.nombre} entran por {marketplaceById(cliente.mercadoRemesa)?.label ?? cliente.mercadoRemesa}. Van marcados los «Mándalo» de ese país;
        los de otros países de la UE también se pueden marcar, pero para venderse allí con Prime el producto tiene que estar en Pan-EU.
      </p>
      <EstudioFba cliente={cliente.id} cuenta="todas" url="/api/fba/estudio-fba" envio={{ mercado: cliente.mercadoRemesa, crear }} />
    </div>
  )
}

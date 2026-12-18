'use client'

import type { DineroDeSku } from '@/lib/fba/dinero-envio'
import { useAgencia } from '../comun/useAgencia'

/** Precio, beneficio y coste medios de cada referencia del cliente (12 meses). SOLO AGENCIA: sin `activo` no se pide nada */
export interface DineroDeEnvios {
  porSku: Record<string, DineroDeSku> | null
  cargando: boolean
  error: string | null
  desde: string | null
  moneda: string
}

export function useDineroDeEnvios(clienteId: string, activo: boolean): DineroDeEnvios {
  const r = useAgencia<{ porSku: Record<string, DineroDeSku>; desde: string; hasta: string; moneda?: string }>(activo ? `/api/fba/dinero?cliente=${clienteId}` : null, {
    que: 'el dinero de los envíos',
  })
  return { porSku: r.datos?.porSku ?? null, cargando: r.cargando, error: r.error, desde: r.datos?.desde ?? null, moneda: r.datos?.moneda ?? 'EUR' }
}

'use client'

import { useCallback, useMemo } from 'react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import type { CrmClient, CrmClientWithDetails } from '@/lib/types/crm'
import { ESTADO_EN_LA_TABLA, nombreDeLaFila } from '@/lib/crm/tabla'

/**
 * GUARDAR DESDE LA TABLA, EL CALENDARIO O EL TABLERO, SIN ABRIR LA FICHA.
 * =======================================================================
 * El mismo UPDATE de `crm_clients` que la ficha, con la sesión de quien lo hace: la RLS (212, 261) decide. `.select('id')` para saber si de verdad se tocó la fila (una política
 * que no deja actualizar no da error, deja 0 filas). Un cambio de estado lleva su «Deshacer»; la base anota el historial de fases y sella el cierre sola (disparadores 258 y 082).
 */
export function useEdicionRapida(onPatched: (id: string, patch: Partial<CrmClientWithDetails>) => void) {
  const supabase = useMemo(() => createClient(), [])

  const escribir = useCallback(
    async (id: string, campos: Partial<CrmClient>): Promise<boolean> => {
      const { data, error } = await supabase.from('crm_clients').update(campos).eq('id', id).select('id')
      if (error) {
        console.error('No se pudo guardar el cliente:', error)
        toast.error('No se pudo guardar el cambio')
        return false
      }
      if (!data || data.length === 0) {
        toast.error('No se ha guardado: tu usuario no puede cambiar este cliente.')
        return false
      }
      onPatched(id, campos)
      return true
    },
    [supabase, onPatched]
  )

  const guardar = useCallback(
    async (c: CrmClientWithDetails, campos: Partial<CrmClient>): Promise<boolean> => {
      const ok = await escribir(c.id, campos)
      if (ok && campos.stage && campos.stage !== c.stage) {
        const anterior = c.stage
        toast(`${nombreDeLaFila(c).titulo} pasa a «${ESTADO_EN_LA_TABLA[campos.stage]}»`, {
          action: { label: 'Deshacer', onClick: () => void escribir(c.id, { stage: anterior }) },
        })
      }
      return ok
    },
    [escribir]
  )

  return { guardar }
}

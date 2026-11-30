'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'

/**
 * EL TÍTULO DE LOS HUECOS DE GOOGLE Y LAS NOTAS DE TODO EL DÍA (migración 365). La tabla solo la pueden leer Mario y Raúl (su política en la base): para el resto
 * la consulta no trae nada y todo sigue como siempre («Ocupado», sin notas). Sin la migración, tampoco.
 */
export interface NotaDelDia {
  id: string
  titulo: string
  /** Primer día y el siguiente al último («2026-11-30», «2026-12-01») */
  desde: string
  hasta: string
}

export function useDetalleGoogle(idsExternos: readonly string[], desde: string, hasta: string) {
  const [titulos, setTitulos] = useState<ReadonlyMap<string, string>>(new Map())
  const [notas, setNotas] = useState<NotaDelDia[]>([])
  const clave = useMemo(() => [...idsExternos].sort().join('|'), [idsExternos])

  useEffect(() => {
    let vivo = true
    const supabase = createClient()
    const ids = clave ? clave.split('|') : []
    ;(async () => {
      const mapa = new Map<string, string>()
      for (let i = 0; i < ids.length; i += 100) {
        const { data, error } = await supabase.from('agenda_google_detalle').select('google_event_id, titulo').in('google_event_id', ids.slice(i, i + 100))
        if (error) break
        for (const r of (data ?? []) as Array<{ google_event_id: string; titulo: string | null }>) if (r.titulo?.trim()) mapa.set(r.google_event_id, r.titulo.trim())
      }
      const { data: dias, error } = await supabase.from('agenda_google_detalle').select('google_event_id, titulo, dia_inicio, dia_fin').eq('dia_completo', true).lt('dia_inicio', hasta).gt('dia_fin', desde)
      if (!vivo) return
      setTitulos(mapa)
      setNotas(
        error
          ? []
          : ((dias ?? []) as Array<{ google_event_id: string; titulo: string | null; dia_inicio: string; dia_fin: string }>)
              .filter((r) => r.titulo?.trim())
              .map((r) => ({ id: r.google_event_id, titulo: (r.titulo ?? '').trim(), desde: r.dia_inicio, hasta: r.dia_fin })),
      )
    })().catch(() => undefined)
    return () => {
      vivo = false
    }
  }, [clave, desde, hasta])

  return { titulos, notas }
}

'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { FilaSbSd } from '@/lib/ads/sbsd-calculo'
import type { CampanaSbSd } from '@/lib/ads/sbsd-sincronizar'
import { llamar } from './llamar'
import { consultaDePeriodo, type Periodo } from './piezas'

export interface DatosSbSd {
  /** Las campañas de Brands y Display: en vivo (estado y presupuesto de ahora) más las que solo salen en los informes */
  campanas: CampanaSbSd[]
  /** Sus cifras diarias del periodo */
  actual: FilaSbSd[]
  sincronizando: boolean
}

/**
 * Lo que se enseña de Brands y Display. Sin la migración 379, o si la lectura no ha salido nunca, no hay nada que pintar y la pantalla sigue como siempre: solo una línea discreta con el porqué.
 * Las notas de la lectura (un informe que Amazon no ha dado) no se enseñan: son cosa del proceso.
 */
export type EstadoSbSd = { fase: 'cargando' } | { fase: 'listo'; datos: DatosSbSd } | { fase: 'nada'; motivo: string | null }

interface Respuesta {
  sinMigracion: boolean
  hayDatos: boolean
  sincronizando: boolean
  error: string | null
  actual: FilaSbSd[]
  campanas: CampanaSbSd[]
}

const PREFIJO_NOTA = 'Nota: '
/** La lista en vivo, por cuenta: 15 min, como la de Products */
const CACHE_VIVAS = new Map<string, { campanas: CampanaSbSd[]; en: number }>()
const VIGENCIA_MS = 15 * 60_000
const ESPERA_SIN_DATOS_MS = 10_000
const ESPERA_CON_DATOS_MS = 30_000
const MAX_PREGUNTAS = 60

/** Las de la respuesta, con el estado y el presupuesto de la lista en vivo encima */
function mezclar(deInformes: readonly CampanaSbSd[], vivas: readonly CampanaSbSd[]): CampanaSbSd[] {
  const por = new Map<string, CampanaSbSd>(deInformes.map((c) => [c.campaignId, c]))
  for (const v of vivas) por.set(v.campaignId, v)
  return [...por.values()]
}

/** Las campañas de Sponsored Brands y Sponsored Display de una cuenta, con sus cifras del periodo (solo lectura). Va aparte de useRendimiento: si esto falla, Products se ve igual */
export function useSbSd(perfilId: string, periodo: Periodo) {
  const consulta = consultaDePeriodo(periodo)
  const [estado, setEstado] = useState<EstadoSbSd>({ fase: 'cargando' })
  const generacion = useRef(0)

  const cargar = useCallback(
    async (forzar: boolean) => {
      const mia = ++generacion.current
      const vigente = () => generacion.current === mia
      try {
        if (forzar) await llamar('/api/ads/cuenta/sbsd', { metodo: 'POST', cuerpo: { perfilId, accion: 'actualizar' } }).catch(() => undefined)
        for (let i = 0; i < MAX_PREGUNTAS; i++) {
          if (!vigente()) return
          const cache = CACHE_VIVAS.get(perfilId)
          const conVivo = forzar ? i === 0 : !cache || Date.now() - cache.en >= VIGENCIA_MS
          const r = await llamar<Respuesta>(`/api/ads/cuenta/sbsd?perfilId=${perfilId}&${consulta}${conVivo ? '' : '&vivo=0'}`)
          if (!vigente()) return
          if (r.sinMigracion) {
            setEstado({ fase: 'nada', motivo: 'Brands y Display: falta lanzar la migración 379.' })
            return
          }
          if (conVivo) CACHE_VIVAS.set(perfilId, { campanas: r.campanas, en: Date.now() })
          const vivas = conVivo ? [] : (CACHE_VIVAS.get(perfilId)?.campanas ?? [])
          const errorReal = r.error && !r.error.startsWith(PREFIJO_NOTA) ? r.error : null
          if (r.hayDatos) setEstado({ fase: 'listo', datos: { campanas: mezclar(r.campanas, vivas), actual: r.actual, sincronizando: r.sincronizando } })
          else if (!r.sincronizando) {
            // Ni datos ni lectura en marcha: o la cuenta no tiene Brands ni Display, o la lectura ha fallado
            setEstado(errorReal ? { fase: 'nada', motivo: `Brands y Display no se han podido leer: ${errorReal}` } : { fase: 'nada', motivo: null })
            return
          }
          if (r.hayDatos && !r.sincronizando) return
          await new Promise((res) => setTimeout(res, r.hayDatos ? ESPERA_CON_DATOS_MS : ESPERA_SIN_DATOS_MS))
        }
      } catch (e) {
        if (vigente()) setEstado((prev) => (prev.fase === 'listo' ? prev : { fase: 'nada', motivo: `Brands y Display no se han podido leer: ${e instanceof Error ? e.message : 'error desconocido'}` }))
      }
    },
    [perfilId, consulta]
  )

  useEffect(() => {
    void cargar(false)
    return () => {
      generacion.current++
    }
  }, [cargar])

  return { sbsd: estado, actualizarSbSd: () => cargar(true) }
}

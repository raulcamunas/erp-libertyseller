'use client'

import { useEffect, useRef } from 'react'
import { esReciente, vueltasQueSaltar } from '@/lib/fba/pulso'

/**
 * LA PANTALLA DE PEDIDOS SE PONE AL DÍA SOLA (17 dic 2026, Raúl: «ahora hay que refrescar cada vez que pasa eso»).
 *
 * Pregunta a /api/fba/remesas/pulso cada 12 s mientras se ve, al volver a la pestaña y al recuperar el foco o la red. La primera respuesta
 * es la referencia; cuando la firma cambia (el cliente acepta, cambia cantidades, encaja, termina… o lo hace un compañero) llama a
 * `onCambio` con lo último que ha pasado. Con la pestaña oculta no pregunta. Si falla, espera cada vez más (1, 2, 4… vueltas, hasta 10).
 *
 *   usePulsoDeRemesas(clienteId | null, (cambio, { primero }) => …)
 *     · clienteId null = apagado (el cliente de fuera, o la sección no está a la vista).
 *     · `primero`: la pantalla acaba de abrirse y el último cambio es de hace menos de 90 s (lo pintado puede venir de la caché de Next):
 *       hay que releer, pero no contarlo como nuevo.
 */

export interface CambioDeRemesas {
  remesaId: string
  accion: string
  actor: 'agencia' | 'cliente' | 'enlace' | 'sistema'
  at: string
  quien: string
  que: string
}

const CADA_MS = 12_000

export function usePulsoDeRemesas(clienteId: string | null, onCambio: (cambio: CambioDeRemesas | null, info: { primero: boolean }) => void): void {
  const avisar = useRef(onCambio)
  avisar.current = onCambio

  useEffect(() => {
    if (!clienteId) return
    let parado = false
    let enCurso = false
    let firma: string | null = null
    let fallos = 0
    let saltar = 0
    const url = `/api/fba/remesas/pulso?cliente=${encodeURIComponent(clienteId)}`

    const consultar = async (deUnaVuelta: boolean) => {
      if (parado || enCurso || document.visibilityState === 'hidden') return
      if (deUnaVuelta && saltar > 0) {
        saltar--
        return
      }
      enCurso = true
      try {
        const res = await fetch(url, { cache: 'no-store' })
        if (!res.ok) throw new Error(String(res.status))
        const p = (await res.json()) as { firma?: string; ultimo?: CambioDeRemesas | null }
        if (parado || typeof p.firma !== 'string') return
        fallos = 0
        if (firma === null) {
          firma = p.firma
          if (p.ultimo && esReciente(p.ultimo.at, Date.now())) avisar.current(p.ultimo, { primero: true })
        } else if (p.firma !== firma) {
          firma = p.firma
          avisar.current(p.ultimo ?? null, { primero: false })
        }
      } catch {
        fallos++
        saltar = vueltasQueSaltar(fallos)
      } finally {
        enCurso = false
      }
    }

    const alVolver = () => {
      if (document.visibilityState === 'visible') void consultar(false)
    }
    void consultar(false)
    const t = window.setInterval(() => void consultar(true), CADA_MS)
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    window.addEventListener('online', alVolver)
    return () => {
      parado = true
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
      window.removeEventListener('online', alVolver)
    }
  }, [clienteId])
}

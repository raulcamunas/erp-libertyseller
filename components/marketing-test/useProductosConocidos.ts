'use client'

import { useEffect, useState } from 'react'
import type { ProductoDeAds } from '@/lib/ads/cuenta'
import { margenDeProducto, pujaBaseSugerida } from '@/lib/ads/margen'
import { llamar } from './llamar'

export interface ProductoConocido {
  /** El id del producto en Marketing Test (para cargarle el Helium 10) */
  id: string
  /** La puja base que sale de su precio y su ACoS objetivo, o null si falta alguno */
  pujaBase: number | null
  resumen: string
  /** ACoS de equilibrio como fracción (0,243 = 24,3 %), o null si al producto le falta el precio o el coste */
  equilibrio: number | null
  /** El ACoS objetivo que ha fijado una persona, como fracción, o null si no lo ha fijado */
  objetivo: number | null
}

/** Los productos ya dados de alta en la cuenta (pestaña «Productos»), por ASIN: su nombre y su ACoS de equilibrio, para ponerlos junto a las cifras de sus campañas */
export function useProductosConocidos(perfilId: string): ReadonlyMap<string, ProductoConocido> {
  const [mapa, setMapa] = useState<ReadonlyMap<string, ProductoConocido>>(new Map())
  useEffect(() => {
    let vivo = true
    llamar<{ productos: ProductoDeAds[] }>(`/api/ads/cuenta/productos?perfilId=${perfilId}&ligero=1`)
      .then((r) => {
        if (!vivo) return
        setMapa(
          new Map(
            r.productos.map((p) => {
              const m = margenDeProducto(p)
              return [p.asin.toUpperCase(), { id: p.id, pujaBase: pujaBaseSugerida(p.precio, p.acosObjetivoPct), resumen: p.resumen, equilibrio: m && m.acosEquilibrioPct > 0 ? m.acosEquilibrioPct / 100 : null, objetivo: p.acosObjetivoPct == null ? null : p.acosObjetivoPct / 100 }]
            })
          )
        )
      })
      .catch(() => undefined) // sin la 292 o sin productos, simplemente no hay nombres ni equilibrios que mostrar
    return () => {
      vivo = false
    }
  }, [perfilId])
  return mapa
}

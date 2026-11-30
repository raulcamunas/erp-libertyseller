'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { AnalisisDeProducto, PalabraAnalizada } from '@/lib/seo/analisis-ia'

/**
 * EL ANÁLISIS CON IA DE UN PRODUCTO, en la pantalla (lib/seo/analisis-ia*.ts). Al abrir la ficha:
 *   1. se enseña al momento el guardado (si lo hay);
 *   2. se pide al servidor que lo haga o lo confirme: si lo que vio la IA sigue igual y tiene menos de 21 días, devuelve el mismo sin gastar nada.
 * `revisar(palabras)` pregunta por palabras nuevas escritas en el editor y las añade al léxico (las ya preguntadas no se repiten).
 */
export type EstadoDelAnalisis = 'cargando' | 'analizando' | 'listo' | 'sin-migracion' | 'error'

export function useAnalisisIa(cuentaId: string, asin: string | null, activo = true) {
  const [analisis, setAnalisis] = useState<AnalisisDeProducto | null>(null)
  const [estado, setEstado] = useState<EstadoDelAnalisis>('cargando')
  const [error, setError] = useState<string | null>(null)
  const [revisando, setRevisando] = useState(false)
  const preguntadas = useRef(new Set<string>())
  const vivo = useRef(0)

  const analizar = useCallback(
    async (forzar: boolean) => {
      if (!asin) return
      const yo = vivo.current
      setEstado('analizando')
      setError(null)
      try {
        const r = await fetch('/api/seo/analisis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cuenta: cuentaId, asin, accion: 'analizar', forzar }) })
        const j = (await r.json().catch(() => ({}))) as { analisis?: AnalisisDeProducto; error?: string }
        if (yo !== vivo.current) return
        if (r.status === 409) return setEstado('sin-migracion')
        if (!r.ok || !j.analisis) throw new Error(j.error ?? 'No se ha podido analizar con la IA.')
        setAnalisis(j.analisis)
        setEstado('listo')
      } catch (e) {
        if (yo !== vivo.current) return
        setError(e instanceof Error ? e.message : 'No se ha podido analizar con la IA.')
        setEstado('error')
      }
    },
    [cuentaId, asin],
  )

  useEffect(() => {
    vivo.current++
    const yo = vivo.current
    preguntadas.current = new Set()
    setAnalisis(null)
    setError(null)
    if (!asin || !activo) return
    setEstado('cargando')
    void (async () => {
      try {
        const r = await fetch(`/api/seo/analisis?cuenta=${encodeURIComponent(cuentaId)}&asin=${asin}`, { cache: 'no-store' })
        const j = (await r.json().catch(() => ({}))) as { analisis?: AnalisisDeProducto | null; disponible?: boolean }
        if (yo !== vivo.current) return
        if (j.disponible === false) return setEstado('sin-migracion')
        if (j.analisis) {
          setAnalisis(j.analisis)
          setEstado('listo')
        }
      } catch {
        // se intenta igual al pedir el análisis
      }
      if (yo === vivo.current) await analizar(false)
    })()
  }, [cuentaId, asin, activo, analizar])

  const revisar = useCallback(
    async (palabras: readonly string[]) => {
      if (!asin || !analisis) return
      const nuevas = palabras.filter((p) => !preguntadas.current.has(p))
      if (nuevas.length === 0) return
      for (const p of nuevas) preguntadas.current.add(p)
      const yo = vivo.current
      setRevisando(true)
      try {
        const r = await fetch('/api/seo/analisis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cuenta: cuentaId, asin, accion: 'palabras', palabras: nuevas }) })
        const j = (await r.json().catch(() => ({}))) as { palabras?: Record<string, PalabraAnalizada> }
        if (yo !== vivo.current || !r.ok || !j.palabras) return
        setAnalisis((a) => (a ? { ...a, palabras: { ...a.palabras, ...j.palabras } } : a))
      } catch {
        // sin color para esas palabras: no pasa nada
      } finally {
        if (yo === vivo.current) setRevisando(false)
      }
    },
    [cuentaId, asin, analisis],
  )

  return { analisis, estado, error, revisando, revisar, reanalizar: () => analizar(true) }
}

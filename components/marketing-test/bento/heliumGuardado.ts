'use client'

/* MARKETING TEST · BALDOSAS · QUÉ HELIUM 10 HAY YA SUBIDO DE CADA PRODUCTO (Cerebro y ASIN Grabber), sea desde aquí o desde SEO: es el mismo almacén (lib/ads/helium-guardado.ts).
   Una lectura por cuenta, compartida por los iconos de Campañas y el panel; al abrir el panel se vuelve a mirar, por si se acaba de subir algo en SEO. */
import { useEffect, useSyncExternalStore } from 'react'
import type { HeliumDelProducto } from '@/lib/ads/helium-guardado'
import { llamar } from '../llamar'

interface Subidos { sePuede: boolean; porAsin: Record<string, HeliumDelProducto> }
const SUBIDOS = new Map<string, Subidos & { at: number }>()
const EN_VUELO = new Map<string, Promise<void>>()
const subs = new Set<() => void>()
const avisar = () => subs.forEach((s) => s())
const FRESCO_MS = 60_000

/** Lee lo subido de la cuenta (como mucho una vez por minuto, salvo `forzar`). Si falla, se queda lo que hubiera: el panel sigue funcionando sin ello */
export function cargarSubidos(perfilId: string, forzar = false): Promise<void> {
  const ya = EN_VUELO.get(perfilId)
  if (ya) return ya
  const g = SUBIDOS.get(perfilId)
  if (g && !forzar && Date.now() - g.at < FRESCO_MS) return Promise.resolve()
  const p = llamar<Subidos>(`/api/ads/cuenta/semillas?perfilId=${encodeURIComponent(perfilId)}`)
    .then((r) => {
      // Si mientras tanto se ha subido o quitado algo desde aquí, lo leído ya es viejo
      if (SUBIDOS.get(perfilId) === g) { SUBIDOS.set(perfilId, { ...r, at: Date.now() }); avisar() }
    })
    .catch(() => {})
    .finally(() => { EN_VUELO.delete(perfilId) })
  EN_VUELO.set(perfilId, p)
  return p
}

/** Lo que queda subido de un producto después de guardar o quitar */
export function ponerSubido(perfilId: string, asin: string, producto: HeliumDelProducto) {
  const g = SUBIDOS.get(perfilId)
  SUBIDOS.set(perfilId, { sePuede: true, porAsin: { ...g?.porAsin, [asin.toUpperCase()]: producto }, at: g?.at ?? 0 })
  avisar()
}

export const subidoDe = (perfilId: string, asin: string | null | undefined): HeliumDelProducto => (asin ? SUBIDOS.get(perfilId)?.porAsin[asin.toUpperCase()] : undefined) ?? NADA
const NADA: HeliumDelProducto = {}

export function useSubido(perfilId: string, asin: string | null | undefined): HeliumDelProducto {
  useEffect(() => { if (perfilId) void cargarSubidos(perfilId) }, [perfilId])
  return useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb) } }, () => subidoDe(perfilId, asin), () => NADA)
}

/** «14 dic» (con el año si no es de este) */
export const diaCorto = (iso: string) => {
  const d = new Date(iso)
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })
}

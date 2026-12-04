'use client'

import type { TonoEstado } from '@/lib/estilo/denso'
import type { TipoInforme } from '@/lib/informes-cliente/tipos'

/** Piezas comunes de Informes Clientes (la app de la agencia) y de «Mis informes» (la del cliente) */

export const TONO_TIPO: Record<TipoInforme, TonoEstado> = { semanal: 'azul', quincenal: 'violeta', mensual: 'naranja' }
export const NOMBRE_TIPO: Record<TipoInforme, string> = { semanal: 'Semanal', quincenal: 'Quincenal', mensual: 'Mensual' }

export type EstadoCita = 'programado' | 'pendiente' | 'atrasado' | 'borrador' | 'publicado'
export const ESTADO_CITA: Record<EstadoCita, { tono: TonoEstado; texto: string }> = {
  programado: { tono: 'cian', texto: 'Programado' },
  pendiente: { tono: 'ambar', texto: 'Por preparar' },
  atrasado: { tono: 'rojo', texto: 'Atrasado' },
  borrador: { tono: 'gris', texto: 'Borrador' },
  publicado: { tono: 'verde', texto: 'Publicado' },
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const fechaCorta = (d: string) => `${Number(d.slice(8, 10))} ${MESES[Number(d.slice(5, 7)) - 1].slice(0, 3)}`
export const nombreMes = (mes: string) => `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`
export const periodoCorto = (desde: string, hasta: string) => (desde.slice(0, 7) === hasta.slice(0, 7) ? `${Number(desde.slice(8, 10))}–${fechaCorta(hasta)}` : `${fechaCorta(desde)} – ${fechaCorta(hasta)}`)
export function haceRato(iso: string | null): string {
  if (!iso) return ''
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000))
  if (s < 60) return 'hace un momento'
  if (s < 3600) return `hace ${Math.round(s / 60)} min`
  if (s < 86_400) return `hace ${Math.round(s / 3600)} h`
  return `el ${fechaCorta(iso.slice(0, 10))}`
}

export async function pedir<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { cache: 'no-store', ...init, headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) } })
  const j = (await r.json().catch(() => null)) as (T & { error?: string }) | null
  if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`)
  return j as T
}

/**
 * EL PDF: abre una ventana solo con el informe (el mismo HTML que se ve, con su CSS dentro) y lanza la impresión del navegador, donde se elige
 * «Guardar como PDF». El CSS del informe ya trae el A4, los saltos de página y los colores de impresión.
 */
export function imprimirInforme(nodoId: string, titulo: string): boolean {
  const nodo = document.getElementById(nodoId)
  if (!nodo) return false
  const w = window.open('', '_blank')
  if (!w) return false
  w.document.open()
  w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${titulo.replace(/</g, '')}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@400;600;700&display=swap">
<style>body{margin:0;background:#fff}.lsi{box-shadow:none!important;max-width:none!important;border-radius:0!important}</style></head><body>${nodo.outerHTML}</body></html>`)
  w.document.close()
  const lanzar = () => setTimeout(() => (w.focus(), w.print()), 400)
  // Espera a las fuentes y a las fotos para que el PDF no salga con la letra del sistema
  if (w.document.fonts?.ready) w.document.fonts.ready.then(lanzar).catch(lanzar)
  else w.addEventListener('load', lanzar)
  return true
}

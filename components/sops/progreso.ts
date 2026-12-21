'use client'
/** Lo leído de cada manual y por dónde iba cada uno. Vive en este navegador (localStorage): es una ayuda para quien lee, no un control de quién ha leído qué */
import { useCallback, useEffect, useState } from 'react'

const leer = (k: string): string | null => { try { return window.localStorage.getItem(k) } catch { return null } }
const escribir = (k: string, v: string) => { try { window.localStorage.setItem(k, v) } catch { /* modo privado o lleno: se lee igual, solo que no se recuerda */ } }
const lista = (v: string | null): string[] => { try { const x: unknown = JSON.parse(v ?? '[]'); return Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : [] } catch { return [] } }

export const leidasDe = (manual: string) => lista(leer(`sops:leido:${manual}`))
export const ultimaDe = (manual: string) => leer(`sops:ultima:${manual}`)
export const guardarUltima = (manual: string, seccion: string) => { escribir(`sops:ultima:${manual}`, seccion); escribir('sops:reciente', manual) }
/** El último manual que se abrió, para «Seguir donde lo dejaste» en la portada */
export const recienteDe = () => leer('sops:reciente')

export function useLeidas(manual: string) {
  const [leidas, setLeidas] = useState<Set<string>>(new Set())
  useEffect(() => setLeidas(new Set(leidasDe(manual))), [manual])
  const marcar = useCallback((id: string) => setLeidas((p) => {
    if (p.has(id)) return p
    const n = new Set(p).add(id)
    escribir(`sops:leido:${manual}`, JSON.stringify([...n]))
    return n
  }), [manual])
  return { leidas, marcar }
}

'use client'

import { useCallback, useEffect, useState } from 'react'
import { normalizarMenuPersonal, type MenuPersonal } from './menu-personal'

/**
 * EL MENÚ PROPIO DE QUIEN ESTÁ CONECTADO, en el navegador (barra lateral y botón «Editar menú» del Inicio).
 *   · Se pinta enseguida con lo último que se vio en este navegador y luego se confirma con el servidor (/api/menu-personal).
 *   · Al guardar se avisa por `window` (EVENTO_MENU_PERSONAL): la barra y el Inicio cambian a la vez sin recargar.
 */
export const EVENTO_MENU_PERSONAL = 'erp:menu-personal'
const claveDeCache = (usuario: string | null | undefined) => `erp:menu:personal:${usuario ?? 'yo'}`

function leerCache(usuario: string | null | undefined): MenuPersonal | null {
  try {
    const crudo = window.localStorage.getItem(claveDeCache(usuario))
    return crudo ? normalizarMenuPersonal(JSON.parse(crudo)) : null
  } catch {
    return null
  }
}
function escribirCache(usuario: string | null | undefined, menu: MenuPersonal | null) {
  try {
    if (menu) window.localStorage.setItem(claveDeCache(usuario), JSON.stringify(menu))
    else window.localStorage.removeItem(claveDeCache(usuario))
  } catch {
    // sin almacenamiento: se pinta el de siempre hasta que conteste el servidor
  }
}

export function useMenuPersonal(usuario: string | null | undefined, inicial?: MenuPersonal | null) {
  const [menu, setMenu] = useState<MenuPersonal | null>(inicial ?? null)

  useEffect(() => {
    // Si la página ya lo trae del servidor (el Inicio), no se vuelve a pedir
    if (!usuario || inicial !== undefined) return
    let vivo = true
    const cache = leerCache(usuario)
    if (cache) setMenu(cache)
    fetch('/api/menu-personal', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { menu?: unknown } | null) => {
        if (!vivo || !j) return
        const m = normalizarMenuPersonal(j.menu)
        setMenu(m)
        escribirCache(usuario, m)
      })
      .catch(() => undefined)
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usuario])

  useEffect(() => {
    const alCambiar = (e: Event) => setMenu(normalizarMenuPersonal((e as CustomEvent<unknown>).detail))
    window.addEventListener(EVENTO_MENU_PERSONAL, alCambiar)
    return () => window.removeEventListener(EVENTO_MENU_PERSONAL, alCambiar)
  }, [])

  /** Guarda (null = volver al menú de siempre). Si falla, lanza el error con el motivo */
  const guardar = useCallback(
    async (nuevo: MenuPersonal | null): Promise<MenuPersonal | null> => {
      const r = await fetch('/api/menu-personal', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ menu: nuevo }) })
      const j = (await r.json().catch(() => ({}))) as { menu?: unknown; error?: string }
      if (!r.ok) throw new Error(j.error || 'No se ha podido guardar el menú.')
      const m = normalizarMenuPersonal(j.menu)
      setMenu(m)
      escribirCache(usuario, m)
      window.dispatchEvent(new CustomEvent(EVENTO_MENU_PERSONAL, { detail: m }))
      return m
    },
    [usuario],
  )

  return { menu, guardar }
}

'use client'

import { useEffect, useState } from 'react'

/**
 * VENTAS («SELLERBOARD» PROPIO) · EL CLIENTE CON EL QUE SE ESTÁ TRABAJANDO, compartido entre las pestañas del módulo (Raúl, 1 dic 2026: estaba en el
 * tablero de Creative Toys, pasaba a «Flujo de caja» o «Productos» y le salía otro cliente: cada pantalla arrancaba con el primero de la lista).
 *
 *   · Cada pantalla que trabaja con UN cliente lo guarda al elegirlo (y lo deja en la dirección, ?cuenta=).
 *   · Al abrir una pestaña sin ?cuenta=, se coge el guardado.
 *   · La barra lateral, mientras se está DENTRO del módulo, lleva ese cliente en los enlaces de sus pestañas: el «Tablero de ventas» abre el suyo en vez
 *     de «Todas las cuentas». Entrando desde fuera del módulo, el tablero sigue abriendo «Todas las cuentas».
 *
 * Se guarda en sessionStorage (cada pestaña del navegador lleva su cliente; una nueva arranca limpia). Si el navegador no deja guardar, todo funciona
 * como antes (el primero de la lista).
 */

const CLAVE = 'ventas:cuenta-actual'
const EVENTO = 'ventas:cuenta-actual'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Las pestañas del módulo que trabajan con un cliente (Accesos y Configuración son de todas las cuentas a la vez) */
const PESTANAS_CON_CLIENTE = ['/dashboard/ventas', '/dashboard/ventas/productos', '/dashboard/ventas/envio', '/dashboard/ventas/flujo', '/dashboard/ventas/resenas']
const DENTRO_DEL_MODULO = /^\/dashboard\/ventas(\/|$)/

export const esCuentaValida = (id: unknown): id is string => typeof id === 'string' && UUID.test(id)

export function leerCuentaActual(): string | null {
  try {
    const id = window.sessionStorage.getItem(CLAVE)
    return esCuentaValida(id) ? id : null
  } catch {
    return null
  }
}

export function guardarCuentaActual(id: string | null | undefined): void {
  if (!esCuentaValida(id)) return
  try {
    if (window.sessionStorage.getItem(CLAVE) === id) return
    window.sessionStorage.setItem(CLAVE, id)
  } catch {
    return
  }
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: id }))
}

/** La cuenta con la que arranca una pantalla: la de la dirección, si no la guardada, si no la primera (siempre una de `ids`) */
export function cuentaDeArranque(ids: readonly string[], enUrl: string | null, guardada: string | null): string | null {
  if (enUrl && ids.includes(enUrl)) return enUrl
  if (guardada && ids.includes(guardada)) return guardada
  return ids[0] ?? null
}

/** El enlace de la barra lateral a una pestaña del módulo, con el cliente de trabajo si ya se está dentro del módulo. Puro */
export function rutaConCuenta(ruta: string, rutaActual: string | null | undefined, cuenta: string | null | undefined): string {
  if (!esCuentaValida(cuenta) || !rutaActual || !DENTRO_DEL_MODULO.test(rutaActual) || !PESTANAS_CON_CLIENTE.includes(ruta)) return ruta
  return `${ruta}?cuenta=${cuenta}`
}

/** El cliente de trabajo, al día (para la barra lateral) */
export function useCuentaActual(): string | null {
  const [id, setId] = useState<string | null>(null)
  useEffect(() => {
    setId(leerCuentaActual())
    const alCambiar = (e: Event) => setId(esCuentaValida((e as CustomEvent).detail) ? ((e as CustomEvent).detail as string) : leerCuentaActual())
    window.addEventListener(EVENTO, alCambiar)
    return () => window.removeEventListener(EVENTO, alCambiar)
  }, [])
  return id
}

/**
 * Lo que hace cada pantalla de un cliente al elegirlo (o al arrancar con él): lo guarda como cliente de trabajo y lo deja en la dirección (?cuenta=),
 * para que recargar o copiar el enlace abra el mismo. `null` (p. ej. el tablero que ve un cliente desde su enlace con clave) no hace nada.
 */
export function useRecordarCuenta(id: string | null | undefined): void {
  useEffect(() => {
    if (!esCuentaValida(id)) return
    guardarCuentaActual(id)
    const url = new URL(window.location.href)
    if (url.searchParams.get('cuenta') === id) return
    url.searchParams.set('cuenta', id)
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }, [id])
}

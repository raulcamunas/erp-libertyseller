import { esJuego, type JuegoId } from './catalogo'
import type { Persona } from './jugadores'

/**
 * LAS CLAVES DE LAS MESAS (mesa-servidor.ts), y la dirección de cada una. Sin nada de servidor: lo usan también la sala y las mesas del navegador.
 *   · «<juego>»: la de siempre de Raúl contra Mario
 *   · «maquina:<juego>:<persona>»: la de practicar de cada uno contra la máquina
 *   · «mesa:<juego>:<id>»: las montadas eligiendo quién se sienta
 */
export const claveDePractica = (juego: JuegoId, persona: Persona) => `maquina:${juego}:${persona}`

/** El juego de una clave de mesa (o null si no es de una mesa) */
export function juegoDeLaClave(clave: string): JuegoId | null {
  if (esJuego(clave)) return clave
  const m = /^(?:maquina|mesa):([a-z]+):/.exec(clave)
  return m && esJuego(m[1]) ? m[1] : null
}

export const esClaveMontada = (clave: string) => /^mesa:[a-z]+:[a-z0-9]{4,24}$/.test(clave)
export const esClaveDePractica = (clave: string) => clave.startsWith('maquina:')

/** La pantalla de una mesa */
export function rutaDeLaMesa(clave: string): string {
  const juego = juegoDeLaClave(clave)
  if (!juego) return '/dashboard/juegos'
  if (esClaveDePractica(clave)) return `/dashboard/juegos/${juego}?contra=maquina`
  if (clave.startsWith('mesa:')) return `/dashboard/juegos/${juego}?mesa=${encodeURIComponent(clave)}`
  return `/dashboard/juegos/${juego}`
}

/** Las rutas que puede llevar un aviso de juegos (la campana y el móvil abren solo esto) */
export const esRutaDeJuegos = (x: unknown): x is string => typeof x === 'string' && /^\/dashboard\/juegos(\/[a-z]{3,12}(\?(contra=maquina|mesa=mesa%3A[a-z]{3,12}%3A[a-z0-9]{4,24}))?)?$/.test(x)

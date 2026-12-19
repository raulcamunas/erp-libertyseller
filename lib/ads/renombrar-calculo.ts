/**
 * EL NOMBRE DE UN PRODUCTO EN SUS CAMPAÑAS («ASIN | SKU | NOMBRE | TIPO»): qué nombre nuevo lleva cada campaña cuando se le cambia el nombre al producto. Sin llamadas
 * (lo usa lib/ads/renombrar.ts).
 */
import { resumenNormalizado } from './estructura'
import { partesDeNombre } from './reglas'

/** Lo más largo que Amazon admite en el nombre de una campaña (Products, Brands y Display) */
export const LARGO_MAXIMO_CAMPANA = 128
/** Lo más largo que se deja escribir como nombre del producto (al pasar de 128 la campaña, se recorta el nombre, nunca el ASIN ni el tipo) */
export const LARGO_MAXIMO_RESUMEN = 80

/** El nombre del producto tal como va en las campañas (en mayúsculas, sin «|») o el motivo por el que no vale */
export function resumenValido(texto: unknown): { ok: true; resumen: string } | { ok: false; error: string } {
  const resumen = resumenNormalizado(typeof texto === 'string' ? texto : '')
  if (!resumen) return { ok: false, error: 'Escribe el nombre del producto.' }
  if (resumen.length > LARGO_MAXIMO_RESUMEN) return { ok: false, error: `El nombre es demasiado largo (máximo ${LARGO_MAXIMO_RESUMEN} caracteres).` }
  return { ok: true, resumen }
}

/**
 * El nombre nuevo de una campaña del producto: se cambia SOLO la parte del nombre y se dejan el ASIN, el SKU y el tipo como estaban (de ellos depende reconocerla).
 * null = no es del producto (otro ASIN o sin la nomenclatura) o no cambia.
 */
export function nombreRenombrado(nombre: string, asin: string, resumen: string): string | null {
  const partes = partesDeNombre(nombre)
  if (!partes || partes.asin !== asin.trim().toUpperCase()) return null
  const trozos = nombre.split('|').map((t) => t.trim())
  const tipo = trozos[trozos.length - 1]
  const fijo = `${trozos[0]} | ${trozos[1]} |  | ${tipo}`.length
  const corto = resumen.slice(0, Math.max(1, LARGO_MAXIMO_CAMPANA - fijo)).trim()
  const nuevo = `${trozos[0]} | ${trozos[1]} | ${corto} | ${tipo}`
  return nuevo === nombre.trim() ? null : nuevo
}

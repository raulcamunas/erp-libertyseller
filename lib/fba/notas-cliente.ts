/**
 * LAS ANOTACIONES DE UN CLIENTE DE REMESAS (pestaña «Ficha», migración 399). Lo puro: limpiar el texto y ordenar.
 * La ruta es app/api/fba/notas/route.ts; la pantalla, components/remesas/ficha/NotasCliente.tsx.
 */

export interface NotaCliente {
  id: string
  texto: string
  fijada: boolean
  autorId: string | null
  autorNombre: string | null
  creadaAt: string
  editadaAt: string | null
}

export const MAX_NOTA = 4000

/** El texto de una nota: sin espacios a los lados, sin más de dos saltos seguidos y con su tope. null = vacía */
export function limpiarNota(texto: unknown): string | null {
  if (typeof texto !== 'string') return null
  const t = texto
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (!t) return null
  return t.slice(0, MAX_NOTA)
}

/** Las fijadas arriba; dentro de cada grupo, la más reciente primero */
export function ordenarNotas<T extends Pick<NotaCliente, 'fijada' | 'creadaAt'>>(notas: readonly T[]): T[] {
  return [...notas].sort((a, b) => (a.fijada === b.fijada ? b.creadaAt.localeCompare(a.creadaAt) : a.fijada ? -1 : 1))
}

/** ¿Puede tocar (editar, fijar, borrar) esta nota? Su autor o un administrador */
export function puedeTocarNota(nota: Pick<NotaCliente, 'autorId'>, usuarioId: string, esAdmin: boolean): boolean {
  return esAdmin || (!!nota.autorId && nota.autorId === usuarioId)
}

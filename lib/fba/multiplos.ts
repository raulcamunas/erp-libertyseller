/**
 * LOS MÚLTIPLOS DE ENVÍO (Raúl, 22 dic 2026): hay productos que solo se pueden mandar de N en N —las bandanas de Solter de 100 en 100,
 * los cascos de 15 en 15, Abril Store en cajas de 20—, ni más ni menos. El múltiplo de cada producto se guarda en
 * `fba_reposicion_sku.unidades_caja` (pestaña «Múltiplos» de Remesas) y el de todo el catálogo en `fba_reposicion_config.multiplo_caja`.
 *
 * Esta es la única regla para llevar una cantidad a su múltiplo: la usan el campo «Mandar» de Reponer, la revisión de la propuesta con IA
 * y las pruebas. El plan (`redondearACaja`, planificador.ts) y la propuesta a medida (`aLaCaja`, reposicion.ts) redondean con la suya,
 * que da siempre un múltiplo.
 */

/** El múltiplo que vale: un entero de 2 en adelante, o null si se manda de una en una */
export function multiploValido(k: number | null | undefined): number | null {
  if (typeof k !== 'number' || !Number.isFinite(k)) return null
  const r = Math.round(k)
  return r > 1 ? r : null
}

/** ¿Se puede mandar esta cantidad? 0 siempre se puede (no mandar) */
export function esMultiplo(n: number, k: number | null | undefined): boolean {
  const m = multiploValido(k)
  return m === null || n === 0 || n % m === 0
}

/**
 * La cantidad, al múltiplo más cercano. Lo que no es 0 nunca baja de un múltiplo: quien escribe 5 en un producto de 15 en 15 quiere
 * mandar algo, y lo menos que se puede es 15. A mitad de camino se sube (de 15 en 15, 22 → 15 y 23 → 30).
 */
export function alMultiplo(n: number, k: number | null | undefined): number {
  const v = Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0
  const m = multiploValido(k)
  if (m === null || v === 0) return v
  return Math.max(m, Math.round(v / m) * m)
}

/** «3 cajas de 15» · «1 caja de 100» · null si no hay múltiplo o no se manda nada */
export function textoDeCajas(n: number, k: number | null | undefined): string | null {
  const m = multiploValido(k)
  if (m === null || n <= 0) return null
  const cajas = n / m
  if (!Number.isInteger(cajas)) return `de ${m} en ${m}`
  return `${cajas.toLocaleString('es-ES')} caja${cajas === 1 ? '' : 's'} de ${m.toLocaleString('es-ES')}`
}

/** Los múltiplos guardados de cada producto, para la propuesta con IA: solo los que de verdad obligan (> 1) */
export function multiplosDeFilas(filas: ReadonlyArray<{ sku: string; unidades_caja: number | null }>): Record<string, number> {
  const r: Record<string, number> = {}
  for (const f of filas) {
    const m = multiploValido(f.unidades_caja)
    if (m !== null && f.sku) r[f.sku] = m
  }
  return r
}

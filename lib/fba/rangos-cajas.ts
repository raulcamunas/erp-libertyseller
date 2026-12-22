/**
 * Números de caja ↔ texto corto: [1,2,3,4,7,9,10] ↔ «1-4,7,9-10». Lo usan el embalaje por grupos de paquetes (la ruta lo manda en una cabecera)
 * y la pantalla (para decir qué cajas quedan sin plantilla). Puro.
 */
export function rangosDeCajas(numeros: number[]): string {
  const n = [...new Set(numeros.filter((x) => Number.isInteger(x) && x > 0))].sort((a, b) => a - b)
  const trozos: string[] = []
  for (let i = 0; i < n.length; ) {
    let j = i
    while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++
    trozos.push(i === j ? String(n[i]) : `${n[i]}-${n[j]}`)
    i = j + 1
  }
  return trozos.join(',')
}

export function numerosDeRangos(texto: string | null | undefined): number[] {
  const fuera: number[] = []
  for (const t of (texto ?? '').split(',')) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/.exec(t)
    if (!m) continue
    const a = Number(m[1])
    const b = m[2] ? Number(m[2]) : a
    for (let x = a; x <= b && fuera.length < 5000; x++) fuera.push(x)
  }
  return fuera
}

/** Para leer: «1 a 31», «32 a 41», «1, 3 y 5 a 7» */
export function textoDeRangos(numeros: number[]): string {
  const r = rangosDeCajas(numeros).split(',').filter(Boolean).map((t) => t.replace('-', ' a '))
  return r.length <= 1 ? r.join('') : `${r.slice(0, -1).join(', ')} y ${r[r.length - 1]}`
}

/**
 * IMÁGENES DE LISTING · QUITAR EL FONDO BLANCO DE UNA FOTO DE PRODUCTO. PURO: lo usan el navegador (al subir las fotos, con un canvas) y el
 * servidor (la alternativa barata de la comparativa, con sharp).
 *
 * El fondo es lo blanco o casi blanco CONECTADO con el borde: lo blanco de dentro del producto (un brillo, una etiqueta) se queda. Una foto que
 * no está sobre blanco no se toca (se usa entera).
 */

/** ¿La foto está sobre fondo blanco? Se mira el borde (media alta y poca variación) */
export function tieneFondoBlanco(px: ArrayLike<number>, ancho: number, alto: number, canales = 4): boolean {
  let suma = 0, suma2 = 0, n = 0
  const mira = (x: number, y: number) => {
    const i = (y * ancho + x) * canales
    const v = (px[i] + px[i + 1] + px[i + 2]) / 3
    suma += v; suma2 += v * v; n++
  }
  for (let x = 0; x < ancho; x += 2) { mira(x, 0); mira(x, alto - 1) }
  for (let y = 0; y < alto; y += 2) { mira(0, y); mira(ancho - 1, y) }
  const media = suma / n
  const desv = Math.sqrt(Math.max(0, suma2 / n - media * media))
  return media > 225 && desv < 25
}

/**
 * La transparencia del recorte (255 = producto, 0 = fondo), por inundación desde el borde. `umbral`: lo que se considera «casi blanco»
 * (media de los tres canales) y `saturacion`: lo poco que puede tener de color.
 */
export function mascaraDeFondo(px: ArrayLike<number>, ancho: number, alto: number, canales = 4, umbral = 236, saturacion = 16): Uint8Array {
  const total = ancho * alto
  const esFondo = new Uint8Array(total)
  for (let p = 0; p < total; p++) {
    const i = p * canales
    const r = px[i], g = px[i + 1], b = px[i + 2]
    if ((r + g + b) / 3 > umbral && Math.max(r, g, b) - Math.min(r, g, b) < saturacion) esFondo[p] = 1
  }
  const visto = new Uint8Array(total)
  const cola = new Int32Array(total)
  let ini = 0, fin = 0
  const empuja = (p: number) => {
    if (esFondo[p] && !visto[p]) { visto[p] = 1; cola[fin++] = p }
  }
  for (let x = 0; x < ancho; x++) { empuja(x); empuja((alto - 1) * ancho + x) }
  for (let y = 0; y < alto; y++) { empuja(y * ancho); empuja(y * ancho + ancho - 1) }
  while (ini < fin) {
    const p = cola[ini++]
    const x = p % ancho, y = (p - x) / ancho
    if (x > 0) empuja(p - 1)
    if (x < ancho - 1) empuja(p + 1)
    if (y > 0) empuja(p - ancho)
    if (y < alto - 1) empuja(p + ancho)
  }
  const alfa = new Uint8Array(total)
  for (let p = 0; p < total; p++) alfa[p] = visto[p] ? 0 : 255
  return alfa
}

/** El borde del recorte suavizado un pelo (media 3×3) para que no quede dentado */
export function suavizarBorde(alfa: Uint8Array, ancho: number, alto: number): Uint8Array {
  const salida = new Uint8Array(alfa.length)
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      let s = 0, n = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy
          if (xx >= 0 && yy >= 0 && xx < ancho && yy < alto) { s += alfa[yy * ancho + xx]; n++ }
        }
      salida[y * ancho + x] = Math.round(s / n)
    }
  return salida
}

/** La caja que ocupa el producto (lo opaco) con un margen, o null si no hay nada */
export function cajaOpaca(alfa: Uint8Array, ancho: number, alto: number, margen = 0): { x: number; y: number; ancho: number; alto: number } | null {
  let x0 = ancho, y0 = alto, x1 = -1, y1 = -1
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++)
      if (alfa[y * ancho + x] > 16) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
  if (x1 < 0) return null
  x0 = Math.max(0, x0 - margen); y0 = Math.max(0, y0 - margen); x1 = Math.min(ancho - 1, x1 + margen); y1 = Math.min(alto - 1, y1 + margen)
  return { x: x0, y: y0, ancho: x1 - x0 + 1, alto: y1 - y0 + 1 }
}

/** Dónde cortar una imagen de tres viñetas: por sus dos separadores blancos (cerca de 1/3 y 2/3); si no los encuentra, en tres partes iguales */
export function cortesDeTriptico(px: ArrayLike<number>, ancho: number, alto: number, canales = 3): Array<[number, number]> {
  const media = new Float64Array(ancho), desv = new Float64Array(ancho)
  for (let x = 0; x < ancho; x++) {
    let s = 0, s2 = 0
    for (let y = 0; y < alto; y += 2) {
      const i = (y * ancho + x) * canales
      const v = (px[i] + px[i + 1] + px[i + 2]) / 3
      s += v; s2 += v * v
    }
    const n = Math.ceil(alto / 2)
    media[x] = s / n
    desv[x] = Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2))
  }
  const separadores: Array<[number, number]> = []
  for (const centro of [ancho / 3, (2 * ancho) / 3]) {
    let mejor: [number, number] | null = null
    let ini = -1
    for (let x = Math.floor(centro - 0.12 * ancho); x <= Math.ceil(centro + 0.12 * ancho) + 1; x++) {
      const claro = x < ancho && media[x] > 225 && desv[x] < 22
      if (claro && ini < 0) ini = x
      if (!claro && ini >= 0) {
        if (!mejor || x - 1 - ini > mejor[1] - mejor[0]) mejor = [ini, x - 1]
        ini = -1
      }
    }
    separadores.push(mejor ?? [Math.round(centro) - 2, Math.round(centro) + 2])
  }
  const m = 4
  return [
    [m, separadores[0][0] - m],
    [separadores[0][1] + 1 + m, separadores[1][0] - m],
    [separadores[1][1] + 1 + m, ancho - m],
  ]
}

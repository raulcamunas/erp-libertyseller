/**
 * IMÁGENES DE LISTING · QUITAR EL FONDO BLANCO DE UNA FOTO DE PRODUCTO. PURO: lo usan el navegador (al subir las fotos, con un canvas) y el
 * servidor (la alternativa barata de la comparativa, con sharp).
 *
 * El fondo es lo blanco o casi blanco CONECTADO con el borde que no está separado de él por un canto: lo blanco de dentro del producto (un
 * brillo, una etiqueta) y un producto blanco sobre blanco se quedan. Una foto que no está sobre blanco no se toca (se usa entera).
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
 * La transparencia del recorte (255 = producto, 0 = fondo), por inundación desde el borde.
 *
 * UN PRODUCTO BLANCO SOBRE BLANCO (2 dic 2026, tubos de solárium): el fondo era 253 y los tubos 236-246, y antes era fondo todo lo de más de
 * 236 conectado con el borde, así que se comía los tubos (y entraba por el borde derecho, que tocaban). Ahora:
 *   · el color del fondo y su ruido se miden en el borde;
 *   · la inundación EMPIEZA solo en el borde que es de ese color (un producto que toca el borde no es semilla);
 *   · y AVANZA por lo casi blanco (`umbral`, `saturacion`) solo si es del color del fondo o si cambia poco a poco (una sombra suave, un
 *     degradado): el canto de un producto es un salto de tono y ahí se para;
 *   · por degradado, como mucho un 5 % del lado de la foto desde lo que es fondo de verdad: los tubos se difuminaban a blanco en el borde
 *     derecho y, una vez dentro, el borrado recorría el cuerpo entero (que también cambia de tono poco a poco). Una sombra sí cabe.
 * Los tonos se comparan suavizados 3×3 para que el ruido del JPEG no corte el fondo en trozos.
 */
export function mascaraDeFondo(px: ArrayLike<number>, ancho: number, alto: number, canales = 4, umbral = 236, saturacion = 16): Uint8Array {
  const total = ancho * alto
  const tono = new Float32Array(total)
  const casiBlanco = new Uint8Array(total)
  for (let p = 0; p < total; p++) {
    const i = p * canales
    const r = px[i], g = px[i + 1], b = px[i + 2]
    tono[p] = (r + g + b) / 3
    if (tono[p] > umbral && Math.max(r, g, b) - Math.min(r, g, b) < saturacion) casiBlanco[p] = 1
  }
  const suave = suavizar3(tono, ancho, alto)

  // El fondo: la mediana de lo casi blanco del borde, y su ruido (desviación absoluta mediana)
  const borde: number[] = []
  const bordeDe = (p: number) => { if (casiBlanco[p]) borde.push(suave[p]) }
  for (let x = 0; x < ancho; x++) { bordeDe(x); bordeDe((alto - 1) * ancho + x) }
  for (let y = 1; y < alto - 1; y++) { bordeDe(y * ancho); bordeDe(y * ancho + ancho - 1) }
  if (!borde.length) return new Uint8Array(total).fill(255)
  const fondo = mediana(borde)
  const ruido = mediana(borde.map((v) => Math.abs(v - fondo)))
  // Del color del fondo (semilla y paso libre) y cuánto puede cambiar el tono de un píxel al de al lado sin ser un canto
  const tolFondo = Math.max(4, 4 * ruido + 2)
  const paso = Math.max(1.5, 2 * ruido + 1)
  const delFondo = (p: number) => Math.abs(suave[p] - fondo) <= tolFondo
  const maxDegradado = Math.max(8, Math.round(0.05 * Math.max(ancho, alto)))

  const visto = new Uint8Array(total)
  // Píxeles recorridos por degradado desde el último que era fondo de verdad
  const lejos = new Uint16Array(total)
  const cola = new Int32Array(total)
  let ini = 0, fin = 0
  const semilla = (p: number) => {
    if (casiBlanco[p] && !visto[p] && delFondo(p)) { visto[p] = 1; cola[fin++] = p }
  }
  for (let x = 0; x < ancho; x++) { semilla(x); semilla((alto - 1) * ancho + x) }
  for (let y = 0; y < alto; y++) { semilla(y * ancho); semilla(y * ancho + ancho - 1) }
  const empuja = (desde: number, p: number) => {
    if (visto[p] || !casiBlanco[p]) return
    if (!delFondo(p)) {
      if (Math.abs(suave[p] - suave[desde]) > paso || lejos[desde] >= maxDegradado) return
      lejos[p] = lejos[desde] + 1
    }
    visto[p] = 1
    cola[fin++] = p
  }
  while (ini < fin) {
    const p = cola[ini++]
    const x = p % ancho, y = (p - x) / ancho
    if (x > 0) empuja(p, p - 1)
    if (x < ancho - 1) empuja(p, p + 1)
    if (y > 0) empuja(p, p - ancho)
    if (y < alto - 1) empuja(p, p + ancho)
  }
  const alfa = new Uint8Array(total)
  for (let p = 0; p < total; p++) alfa[p] = visto[p] ? 0 : 255
  // El hilo claro del contorno (el antialias entre el producto y el fondo): lo casi blanco pegado al fondo se va. Sin esto, sobre una franja
  // oscura el producto salía con un filo blanco
  for (let p = 0; p < total; p++) {
    if (visto[p] || !casiBlanco[p]) continue
    const x = p % ancho
    if ((x > 0 && visto[p - 1]) || (x < ancho - 1 && visto[p + 1]) || (p >= ancho && visto[p - ancho]) || (p + ancho < total && visto[p + ancho])) alfa[p] = 0
  }
  return alfa
}

/** Media 3×3 (en dos pasadas: filas y columnas) */
function suavizar3(v: Float32Array, ancho: number, alto: number): Float32Array {
  const h = new Float32Array(v.length)
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      const p = y * ancho + x
      const a = x > 0 ? v[p - 1] : v[p], b = x < ancho - 1 ? v[p + 1] : v[p]
      h[p] = (a + v[p] + b) / 3
    }
  const s = new Float32Array(v.length)
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      const p = y * ancho + x
      const a = y > 0 ? h[p - ancho] : h[p], b = y < alto - 1 ? h[p + ancho] : h[p]
      s[p] = (a + h[p] + b) / 3
    }
  return s
}

function mediana(xs: number[]): number {
  const o = [...xs].sort((a, b) => a - b)
  const m = Math.floor(o.length / 2)
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2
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

/**
 * LA RECETA ENTERA DEL RECORTE DE UNA FOTO (la misma al subirla en el navegador y al rehacerla en el servidor): si está sobre blanco, la
 * transparencia (sin el fondo, el borde suavizado) y la caja del producto con un margen del 1,2 %. Si casi todo es «fondo» (menos del 3 % de
 * la foto), no se recorta: mejor la foto entera que un trozo. `alfa` null = no se recorta.
 */
export function recortarFoto(px: ArrayLike<number>, ancho: number, alto: number, canales = 4): { alfa: Uint8Array | null; caja: { x: number; y: number; ancho: number; alto: number } } {
  const entera = { alfa: null, caja: { x: 0, y: 0, ancho, alto } }
  if (!tieneFondoBlanco(px, ancho, alto, canales)) return entera
  const alfa = suavizarBorde(mascaraDeFondo(px, ancho, alto, canales), ancho, alto)
  const caja = cajaOpaca(alfa, ancho, alto, Math.round(0.012 * Math.max(ancho, alto)))
  if (!caja || caja.ancho * caja.alto <= 0.03 * ancho * alto) return entera
  return { alfa, caja }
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

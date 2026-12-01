/**
 * IMÁGENES DE LISTING · VECTORIZAR UN LOGO. PURO (se prueba en vector.prueba.ts).
 * ==============================================================================
 * De la transparencia de un logo ya sin fondo (0–255) a un trazado SVG de UN color, para poder pintarlo del color que se quiera y a cualquier
 * tamaño sin pixelar: se encadenan los bordes de los píxeles opacos en contornos cerrados (los huecos de una «o» salen con la regla evenodd),
 * se dejan solo las esquinas y se simplifica con Douglas–Peucker (con tolerancia ~1 px la escalera de una diagonal se vuelve una recta y las
 * esquinas de verdad se quedan). Se trabaja con el logo a ~1200 px: a ese tamaño los polígonos de las curvas no se notan.
 */

/** Douglas–Peucker iterativo sobre una polilínea (x, y alternos); devuelve los índices que se quedan */
function simplificar(px: number[], tol: number): number[] {
  const n = px.length / 2
  if (n <= 2) return Array.from({ length: n }, (_, i) => i)
  const quedan = new Uint8Array(n)
  quedan[0] = quedan[n - 1] = 1
  const pila: Array<[number, number]> = [[0, n - 1]]
  const t2 = tol * tol
  while (pila.length) {
    const [a, b] = pila.pop()!
    const ax = px[a * 2], ay = px[a * 2 + 1], bx = px[b * 2], by = px[b * 2 + 1]
    const dx = bx - ax, dy = by - ay
    const l2 = dx * dx + dy * dy
    let peor = -1, idx = -1
    for (let i = a + 1; i < b; i++) {
      const x = px[i * 2], y = px[i * 2 + 1]
      let d2: number
      if (l2 === 0) d2 = (x - ax) ** 2 + (y - ay) ** 2
      else {
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2))
        d2 = (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2
      }
      if (d2 > peor) { peor = d2; idx = i }
    }
    if (peor > t2 && idx > 0) {
      quedan[idx] = 1
      pila.push([a, idx], [idx, b])
    }
  }
  const salida: number[] = []
  for (let i = 0; i < n; i++) if (quedan[i]) salida.push(i)
  return salida
}

const r1 = (n: number) => Math.round(n * 10) / 10

/**
 * Un polígono cerrado a trazado suave: en los vértices de giro suave (lo que era una curva, <55°) una curva cuadrática entre los puntos medios
 * de sus lados; en las esquinas de verdad (la de una «L»), esquina. Los lados rectos siguen rectos.
 */
function curvas(p: Array<[number, number]>): string {
  const n = p.length
  const medio = (i: number): [number, number] => {
    const a = p[i], b = p[(i + 1) % n]
    return [r1((a[0] + b[0]) / 2), r1((a[1] + b[1]) / 2)]
  }
  const suave = (i: number) => {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n]
    const ang1 = Math.atan2(b[1] - a[1], b[0] - a[0]), ang2 = Math.atan2(c[1] - b[1], c[0] - b[0])
    let giro = Math.abs(ang2 - ang1)
    if (giro > Math.PI) giro = 2 * Math.PI - giro
    return giro < (55 * Math.PI) / 180
  }
  const inicio = medio(n - 1)
  let d = `M${inicio[0]} ${inicio[1]}`
  for (let i = 0; i < n; i++) {
    const m = medio(i)
    d += suave(i) ? `Q${p[i][0]} ${p[i][1]} ${m[0]} ${m[1]}` : `L${p[i][0]} ${p[i][1]}L${m[0]} ${m[1]}`
  }
  return `${d}Z`
}

export interface LogoVector {
  /** El trazado (para <path d=… fill-rule="evenodd">) */
  d: string
  ancho: number
  alto: number
  contornos: number
}

/**
 * Vectoriza la transparencia de un logo. `umbral`: desde qué opacidad un píxel es logo; `tol`: cuánto se puede separar el trazado de los
 * bordes de los píxeles (px); `minimo`: los contornos con menos superficie que esto (px²) se tiran (motas de la compresión).
 */
export function vectorizar(alfaOriginal: ArrayLike<number>, ancho: number, alto: number, umbral = 128, tol = 1.15, minimo = 6): LogoVector {
  // El borde suavizado antes de cortar (media 3×3): el antialias deja escalones irregulares que el trazado copiaba
  const alfa = new Uint8Array(ancho * alto)
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      let s = 0, n = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy
          if (xx >= 0 && yy >= 0 && xx < ancho && yy < alto) { s += alfaOriginal[yy * ancho + xx]; n++ }
        }
      alfa[y * ancho + x] = s / n
    }
  const dentro = (x: number, y: number) => x >= 0 && y >= 0 && x < ancho && y < alto && alfa[y * ancho + x] >= umbral
  const W1 = ancho + 1
  // Las aristas del borde, orientadas (lo de dentro siempre a la derecha), guardadas por su vértice de salida
  const salen = new Map<number, number[]>()
  const arista = (x0: number, y0: number, x1: number, y1: number) => {
    const a = y0 * W1 + x0
    const l = salen.get(a)
    if (l) l.push(y1 * W1 + x1)
    else salen.set(a, [y1 * W1 + x1])
  }
  for (let y = 0; y < alto; y++)
    for (let x = 0; x < ancho; x++) {
      if (!dentro(x, y)) continue
      if (!dentro(x, y - 1)) arista(x, y, x + 1, y)
      if (!dentro(x + 1, y)) arista(x + 1, y, x + 1, y + 1)
      if (!dentro(x, y + 1)) arista(x + 1, y + 1, x, y + 1)
      if (!dentro(x - 1, y)) arista(x, y + 1, x, y)
    }
  const trozos: string[] = []
  let contornos = 0
  for (const [inicio, lista] of salen) {
    while (lista.length) {
      // Un contorno cerrado: se sigue de arista en arista hasta volver al principio
      const vertices: number[] = []
      let v = inicio
      for (let guarda = 0; guarda < 50_000_000; guarda++) {
        vertices.push(v)
        const l = salen.get(v)
        if (!l || !l.length) break
        v = l.pop()!
        if (v === inicio) break
      }
      if (vertices.length < 4) continue
      // Solo las esquinas (donde cambia la dirección)
      const pts: number[] = []
      const n = vertices.length
      for (let i = 0; i < n; i++) {
        const p = vertices[(i - 1 + n) % n], c = vertices[i], s = vertices[(i + 1) % n]
        const dx1 = (c % W1) - (p % W1), dy1 = Math.floor(c / W1) - Math.floor(p / W1)
        const dx2 = (s % W1) - (c % W1), dy2 = Math.floor(s / W1) - Math.floor(c / W1)
        if (dx1 !== dx2 || dy1 !== dy2) pts.push(c % W1, Math.floor(c / W1))
      }
      if (pts.length < 6) continue
      // Superficie (fórmula del lazo) y perímetro: fuera las motas y las líneas de 1 px (restos del antialias de un borde)
      let area = 0, perimetro = 0
      for (let i = 0, m = pts.length / 2; i < m; i++) {
        const j = (i + 1) % m
        area += pts[i * 2] * pts[j * 2 + 1] - pts[j * 2] * pts[i * 2 + 1]
        perimetro += Math.abs(pts[j * 2] - pts[i * 2]) + Math.abs(pts[j * 2 + 1] - pts[i * 2 + 1])
      }
      area = Math.abs(area) / 2
      if (area < minimo || area / Math.max(1, perimetro) < 0.9) continue
      const cerrado = [...pts, pts[0], pts[1]]
      const idx = simplificar(cerrado, tol)
      const sim = idx.slice(0, -1)
      if (sim.length < 3) continue
      trozos.push(curvas(sim.map((i) => [cerrado[i * 2], cerrado[i * 2 + 1]] as [number, number])))
      contornos++
    }
  }
  return { d: trozos.join(''), ancho, alto, contornos }
}

/**
 * La transparencia de un logo con fondo: el color de fondo es el del borde (la mediana) y todo lo que se le parece desaparece, también lo de
 * dentro (el ojo de una «o», el texto blanco de una etiqueta de color), con el borde suavizado. Si el logo ya trae transparencia, se usa la suya.
 */
export function quitarFondoDeLogo(px: Uint8ClampedArray | Uint8Array, ancho: number, alto: number): { alfa: Uint8Array; teniaTransparencia: boolean } {
  const n = ancho * alto
  const alfa = new Uint8Array(n)
  let transparentes = 0, borde = 0
  const muestras: number[][] = []
  const mira = (x: number, y: number) => {
    const i = (y * ancho + x) * 4
    borde++
    if (px[i + 3] < 200) transparentes++
    else muestras.push([px[i], px[i + 1], px[i + 2]])
  }
  for (let x = 0; x < ancho; x += 2) { mira(x, 0); mira(x, alto - 1) }
  for (let y = 0; y < alto; y += 2) { mira(0, y); mira(ancho - 1, y) }
  if (transparentes > borde * 0.6 || !muestras.length) {
    for (let p = 0; p < n; p++) alfa[p] = px[p * 4 + 3]
    return { alfa, teniaTransparencia: true }
  }
  const mediana = (k: number) => muestras.map((m) => m[k]).sort((a, b) => a - b)[Math.floor(muestras.length / 2)]
  const [fr, fg, fb] = [mediana(0), mediana(1), mediana(2)]
  for (let p = 0; p < n; p++) {
    const i = p * 4
    const d = Math.sqrt((px[i] - fr) ** 2 + (px[i + 1] - fg) ** 2 + (px[i + 2] - fb) ** 2)
    const a = d <= 32 ? 0 : d >= 80 ? 255 : Math.round(((d - 32) / 48) * 255)
    alfa[p] = Math.min(a, px[i + 3])
  }
  return { alfa, teniaTransparencia: false }
}

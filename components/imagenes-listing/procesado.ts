'use client'
/**
 * IMÁGENES DE LISTING · LO QUE SE HACE CON LAS FOTOS EN EL NAVEGADOR (canvas), SIN GASTAR NADA:
 *   - al soltar una foto: reducirla (lado largo ≤ 2400 px) y quitarle el fondo blanco (recorte con transparencia, ajustado al producto)
 *   - al componer: miniaturas de una pieza, el producto inclinado si es muy alargado y los puntos opacos (para que las líneas acaben en el producto)
 */
import { cajaOpaca, mascaraDeFondo, suavizarBorde, tieneFondoBlanco } from '@/lib/imagenes-listing/recorte'

export interface FotoPreparada {
  original: Blob
  recorte: Blob
  datos: { nombre: string; ancho: number; alto: number; anchoRecorte: number; altoRecorte: number; recortada: boolean; cajaRecorte: [number, number, number, number] }
}

const lienzo = (ancho: number, alto: number) => {
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(ancho))
  c.height = Math.max(1, Math.round(alto))
  const ctx = c.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('El navegador no deja dibujar imágenes')
  return { c, ctx }
}

const aBlob = (c: HTMLCanvasElement, tipo: string, calidad?: number) =>
  new Promise<Blob>((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('No se ha podido preparar la imagen'))), tipo, calidad))

/** Una imagen como bitmap (respeta la orientación EXIF de las fotos de móvil) */
async function leerArchivo(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    if (/heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) throw new Error(`«${file.name}» es HEIC: expórtala a JPG desde el móvil o Fotos`)
    throw new Error(`«${file.name}» no es una imagen que el navegador sepa leer`)
  }
}

/** La foto lista para subir: la original reducida en JPEG y su recorte sin el fondo blanco (WebP con transparencia, o PNG si el navegador no hace WebP) */
export async function prepararFoto(file: File): Promise<FotoPreparada> {
  const bmp = await leerArchivo(file)
  const esc = Math.min(1, 2400 / Math.max(bmp.width, bmp.height))
  const W = Math.round(bmp.width * esc), H = Math.round(bmp.height * esc)
  const o = lienzo(W, H)
  o.ctx.fillStyle = '#ffffff'
  o.ctx.fillRect(0, 0, W, H)
  o.ctx.drawImage(bmp, 0, 0, W, H)
  const original = await aBlob(o.c, 'image/jpeg', 0.9)

  // El recorte se calcula a 1600 px como mucho (de sobra para componer y mucho más rápido)
  const e2 = Math.min(1, 1600 / Math.max(W, H))
  const w = Math.round(W * e2), h = Math.round(H * e2)
  const r = lienzo(w, h)
  r.ctx.drawImage(o.c, 0, 0, w, h)
  const img = r.ctx.getImageData(0, 0, w, h)
  let recortada = false
  let caja = { x: 0, y: 0, ancho: w, alto: h }
  if (tieneFondoBlanco(img.data, w, h)) {
    const alfa = suavizarBorde(mascaraDeFondo(img.data, w, h), w, h)
    const c = cajaOpaca(alfa, w, h, Math.round(0.012 * Math.max(w, h)))
    // Si casi todo es «fondo» (un producto blanco sobre blanco), no se recorta: mejor la foto entera que un trozo
    if (c && c.ancho * c.alto > 0.03 * w * h) {
      for (let i = 0; i < alfa.length; i++) img.data[i * 4 + 3] = alfa[i]
      r.ctx.putImageData(img, 0, 0)
      caja = c
      recortada = true
    }
  }
  const t = lienzo(caja.ancho, caja.alto)
  t.ctx.drawImage(r.c, caja.x, caja.y, caja.ancho, caja.alto, 0, 0, caja.ancho, caja.alto)
  let recorte = await aBlob(t.c, 'image/webp', 0.9)
  if (recorte.type !== 'image/webp') recorte = await aBlob(t.c, 'image/png')
  bmp.close()
  return {
    original,
    recorte,
    datos: {
      nombre: file.name, ancho: W, alto: H, anchoRecorte: caja.ancho, altoRecorte: caja.alto, recortada,
      cajaRecorte: [caja.x / w, caja.y / h, (caja.x + caja.ancho) / w, (caja.y + caja.alto) / h],
    },
  }
}

/* ======================================================================================================================= AL COMPONER */
const cacheImagenes = new Map<string, Promise<HTMLImageElement>>()

/** Carga una imagen con CORS (los enlaces firmados de Storage lo permiten), para poder leer sus píxeles */
export function cargarImagen(url: string): Promise<HTMLImageElement> {
  let p = cacheImagenes.get(url)
  if (!p) {
    p = new Promise((ok, mal) => {
      const i = new Image()
      i.crossOrigin = 'anonymous'
      i.decoding = 'async'
      i.onload = () => ok(i)
      i.onerror = () => mal(new Error('No se ha podido cargar una imagen'))
      i.src = url
    })
    p.catch(() => cacheImagenes.delete(url))
    cacheImagenes.set(url, p)
  }
  return p
}

const cacheDerivadas = new Map<string, Promise<string>>()
const derivada = (clave: string, hacer: () => Promise<string>) => {
  let p = cacheDerivadas.get(clave)
  if (!p) {
    p = hacer()
    p.catch(() => cacheDerivadas.delete(clave))
    cacheDerivadas.set(clave, p)
  }
  return p
}

/** Un trozo cuadrado de la foto alrededor de una pieza (caja en fracciones de la foto), con margen y fondo blanco: para las píldoras */
export function miniatura(url: string, caja: number[], lado = 320): Promise<string> {
  return derivada(`mini|${url.split('?')[0]}|${caja.map((n) => n.toFixed(3)).join(',')}|${lado}`, async () => {
    const img = await cargarImagen(url)
    const [x0, y0, x1, y1] = caja.length === 4 ? caja : [0, 0, 1, 1]
    const cx = ((x0 + x1) / 2) * img.naturalWidth, cy = ((y0 + y1) / 2) * img.naturalHeight
    const l = Math.max((x1 - x0) * img.naturalWidth, (y1 - y0) * img.naturalHeight, 40) * 1.18
    const { c, ctx } = lienzo(lado, lado)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, lado, lado)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, cx - l / 2, cy - l / 2, l, l, 0, 0, lado, lado)
    return URL.createObjectURL(await aBlob(c, 'image/jpeg', 0.92))
  })
}

/** ¿Es muy alargado? (un fuet, una botella alta, una chaira…): en un cuadrado se queda diminuto */
export const esAlargado = (ancho: number, alto: number) => Math.max(ancho, alto) / Math.max(1, Math.min(ancho, alto)) >= 2.3

/** El producto girado en diagonal para que ocupe el espacio (como hacen los diseñadores). `blanco`: un render con fondo blanco (se rellena de blanco) */
export function inclinada(url: string, blanco: boolean): Promise<{ url: string; ancho: number; alto: number }> {
  return derivada(`inc|${url.split('?')[0]}|${blanco}`, async () => {
    const img = await cargarImagen(url)
    const w = img.naturalWidth, h = img.naturalHeight
    const ang = ((h > w ? -40 : 50) * Math.PI) / 180
    const W = Math.abs(w * Math.cos(ang)) + Math.abs(h * Math.sin(ang)), H = Math.abs(w * Math.sin(ang)) + Math.abs(h * Math.cos(ang))
    const { c, ctx } = lienzo(W, H)
    if (blanco) {
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, c.width, c.height)
    }
    ctx.imageSmoothingQuality = 'high'
    ctx.translate(c.width / 2, c.height / 2)
    ctx.rotate(-ang)
    ctx.drawImage(img, -w / 2, -h / 2)
    const b = blanco ? await aBlob(c, 'image/jpeg', 0.93) : await aBlob(c, 'image/png')
    return JSON.stringify({ url: URL.createObjectURL(b), ancho: c.width, alto: c.height })
  }).then((s) => JSON.parse(s) as { url: string; ancho: number; alto: number })
}

const cachePuntos = new Map<string, Promise<Float32Array>>()
/**
 * Los puntos del producto (lo opaco del recorte, o lo no blanco de un render), en fracciones, muestreados en una rejilla de ~160 px:
 * para que una línea acabe SOBRE la pieza aunque el producto vaya en diagonal o tenga huecos (lección de la chaira, 1 dic 2026)
 */
export function puntosDelProducto(url: string, render: boolean): Promise<Float32Array> {
  const clave = `${url.split('?')[0]}|${render}`
  let p = cachePuntos.get(clave)
  if (!p) {
    p = (async () => {
      const img = await cargarImagen(url)
      const esc = Math.min(1, 160 / Math.max(img.naturalWidth, img.naturalHeight))
      const w = Math.max(1, Math.round(img.naturalWidth * esc)), h = Math.max(1, Math.round(img.naturalHeight * esc))
      const { ctx } = lienzo(w, h)
      ctx.drawImage(img, 0, 0, w, h)
      const d = ctx.getImageData(0, 0, w, h).data
      const salida: number[] = []
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4
          const dentro = render ? (d[i] + d[i + 1] + d[i + 2]) / 3 < 240 : d[i + 3] > 128
          if (dentro) salida.push((x + 0.5) / w, (y + 0.5) / h)
        }
      return new Float32Array(salida)
    })()
    p.catch(() => cachePuntos.delete(clave))
    cachePuntos.set(clave, p)
  }
  return p
}

/** El punto del producto más cercano a (x, y) dentro de la caja (o en todo el producto si la caja no tiene producto). Todo en fracciones */
export function puntoSobreElProducto(puntos: Float32Array | null | undefined, x: number, y: number, caja: number[]): [number, number] {
  if (!puntos || puntos.length < 2) return [x, y]
  const [x0, y0, x1, y1] = caja
  const buscar = (soloCaja: boolean): [number, number] | null => {
    let mejor = Infinity, bx = 0, by = 0
    for (let i = 0; i < puntos.length; i += 2) {
      const px = puntos[i], py = puntos[i + 1]
      if (soloCaja && (px < x0 || px > x1 || py < y0 || py > y1)) continue
      const dd = (px - x) ** 2 + (py - y) ** 2
      if (dd < mejor) { mejor = dd; bx = px; by = py }
    }
    return mejor < Infinity ? [bx, by] : null
  }
  return buscar(true) ?? buscar(false) ?? [x, y]
}

/* ======================================================================================================================= EL LOGO */
export interface LogoPreparado {
  png: Blob
  ancho: number
  alto: number
  vector: { d: string; ancho: number; alto: number } | null
}

/** Una imagen cualquiera (también SVG, que createImageBitmap no abre) dibujable en un canvas */
async function abrirLogo(file: File): Promise<{ fuente: CanvasImageSource; ancho: number; alto: number; cerrar: () => void }> {
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    const url = URL.createObjectURL(file)
    const img = await new Promise<HTMLImageElement>((ok, mal) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => mal(new Error('No se ha podido leer el SVG'))
      i.src = url
    })
    // Un SVG sin tamaño propio se dibuja a 1200 de ancho
    const ancho = img.naturalWidth || 1200, alto = img.naturalHeight || Math.round(1200 * 0.4)
    return { fuente: img, ancho, alto, cerrar: () => URL.revokeObjectURL(url) }
  }
  const bmp = await leerArchivo(file)
  return { fuente: bmp, ancho: bmp.width, alto: bmp.height, cerrar: () => bmp.close() }
}

/**
 * El logo listo para guardar: a ~1200 px (se amplía si es pequeño, así el vector sale suave), sin fondo (lo que se parece al color del borde,
 * también por dentro), recortado a lo que ocupa y vectorizado en un color.
 */
export async function prepararLogo(file: File): Promise<LogoPreparado> {
  const { quitarFondoDeLogo, vectorizar } = await import('@/lib/imagenes-listing/vector')
  const o = await abrirLogo(file)
  const esc = 1200 / Math.max(o.ancho, o.alto)
  const W = Math.max(1, Math.round(o.ancho * esc)), H = Math.max(1, Math.round(o.alto * esc))
  const a = lienzo(W, H)
  a.ctx.imageSmoothingQuality = 'high'
  a.ctx.drawImage(o.fuente, 0, 0, W, H)
  o.cerrar()
  const img = a.ctx.getImageData(0, 0, W, H)
  const { alfa } = quitarFondoDeLogo(img.data, W, H)
  for (let p = 0; p < alfa.length; p++) img.data[p * 4 + 3] = alfa[p]
  a.ctx.putImageData(img, 0, 0)
  const caja = cajaOpaca(alfa, W, H, Math.round(0.02 * Math.max(W, H)))
  if (!caja || caja.ancho * caja.alto < 0.002 * W * H) throw new Error('No se distingue el logo del fondo: prueba con un PNG transparente o con otra imagen')
  const t = lienzo(caja.ancho, caja.alto)
  t.ctx.drawImage(a.c, caja.x, caja.y, caja.ancho, caja.alto, 0, 0, caja.ancho, caja.alto)
  const png = await aBlob(t.c, 'image/png')
  const recorte = new Uint8Array(caja.ancho * caja.alto)
  for (let y = 0; y < caja.alto; y++) for (let x = 0; x < caja.ancho; x++) recorte[y * caja.ancho + x] = alfa[(y + caja.y) * W + x + caja.x]
  const v = vectorizar(recorte, caja.ancho, caja.alto)
  return { png, ancho: caja.ancho, alto: caja.alto, vector: v.d && v.d.length <= 600_000 ? { d: v.d, ancho: v.ancho, alto: v.alto } : null }
}

/* ======================================================================================================================= NITIDEZ */
/**
 * Una foto pequeña (la del móvil, recortada) ampliada con buena interpolación y un enfoque suave (máscara de enfoque), para que no se vea
 * borrosa cuando ocupa media imagen de 2000 px. Lo hacía el motor de fuera del ERP (`amp`). Conserva la transparencia.
 */
export function nitida(url: string, ancho: number, alto: number): Promise<{ url: string; ancho: number; alto: number }> {
  const k = Math.min(2.5, 1800 / Math.max(ancho, alto))
  if (k < 1.15) return Promise.resolve({ url, ancho, alto })
  return derivada(`nit|${url.split('?')[0]}`, async () => {
    const img = await cargarImagen(url)
    const W = Math.round(img.naturalWidth * k), H = Math.round(img.naturalHeight * k)
    const { c, ctx } = lienzo(W, H)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, 0, 0, W, H)
    const datos = ctx.getImageData(0, 0, W, H)
    const px = datos.data
    // Desenfoque de caja 3×3 dos veces (casi gaussiano) y original + 0,6 × (original − desenfocado), solo en el color
    const desenfocar = (src: Uint8ClampedArray) => {
      const out = new Uint8ClampedArray(src.length)
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          let r = 0, g = 0, b = 0, n = 0
          for (let dy = -1; dy <= 1; dy++) {
            const yy = Math.min(H - 1, Math.max(0, y + dy))
            for (let dx = -1; dx <= 1; dx++) {
              const i = (yy * W + Math.min(W - 1, Math.max(0, x + dx))) * 4
              r += src[i]; g += src[i + 1]; b += src[i + 2]; n++
            }
          }
          const o = (y * W + x) * 4
          out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = src[o + 3]
        }
      return out
    }
    const borroso = desenfocar(desenfocar(px))
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] === 0) continue
      for (let k2 = 0; k2 < 3; k2++) px[i + k2] = px[i + k2] + 0.6 * (px[i + k2] - borroso[i + k2])
    }
    ctx.putImageData(datos, 0, 0)
    return JSON.stringify({ url: URL.createObjectURL(await aBlob(c, 'image/png')), ancho: W, alto: H })
  }).then((s) => JSON.parse(s) as { url: string; ancho: number; alto: number })
}

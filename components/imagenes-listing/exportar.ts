'use client'
/**
 * IMÁGENES DE LISTING · EXPORTAR Y OPTIMIZAR (en el navegador, sin coste).
 * =======================================================================
 * Cada imagen se pinta desde su maqueta (html-to-image) al tamaño final y se guarda en JPEG con la CALIDAD JUSTA: se busca (búsqueda binaria)
 * la calidad más alta que cabe en el peso objetivo del perfil, sin bajar de su mínimo. Así una imagen sencilla pesa poco sin perder nada y una
 * cargada de detalle no se queda en 3 MB. Amazon: JPEG en sRGB, imágenes del listing de 1600–2000 px (zoom), A+ de 970 × 600 y menos de 2 MB.
 *
 * Las tipografías se incrustan en la imagen (solo los alfabetos latinos de la pareja elegida, en base64) para que salgan igual que en pantalla.
 */
import { toCanvas } from 'html-to-image'
import { zipSync } from 'fflate'
import { enlaceDeFuentes } from '@/lib/imagenes-listing/estilos'

export interface PerfilDePeso {
  id: 'maxima' | 'equilibrado' | 'ligero'
  nombre: string
  detalle: string
  /** KB objetivo para una imagen de 2000 × 2000 (se escala por píxeles para otros tamaños) */
  objetivoKB: number
  calidadMin: number
  calidadMax: number
}

export const PERFILES: readonly PerfilDePeso[] = [
  { id: 'maxima', nombre: 'Máxima calidad', detalle: 'Hasta ~1,5 MB por foto', objetivoKB: 1500, calidadMin: 0.9, calidadMax: 0.95 },
  { id: 'equilibrado', nombre: 'Equilibrado', detalle: '~500–700 KB, sin diferencia a la vista', objetivoKB: 650, calidadMin: 0.8, calidadMax: 0.92 },
  { id: 'ligero', nombre: 'Ligero', detalle: '~300 KB, para webs y redes', objetivoKB: 320, calidadMin: 0.68, calidadMax: 0.86 },
]

const cacheFuentes = new Map<string, Promise<string>>()

const aBase64 = (b: Blob) => new Promise<string>((ok, mal) => {
  const r = new FileReader()
  r.onload = () => ok(String(r.result))
  r.onerror = () => mal(new Error('No se ha podido leer una tipografía'))
  r.readAsDataURL(b)
})

/** El CSS de la pareja con sus fuentes dentro (latin y latin-ext): lo que necesita html-to-image para pintar las letras de verdad */
export function cssDeFuentes(pareja: string): Promise<string> {
  let p = cacheFuentes.get(pareja)
  if (!p) {
    p = (async () => {
      const css = await (await fetch(enlaceDeFuentes([pareja]))).text()
      // Google separa cada familia por alfabetos con un comentario delante: solo hacen falta los latinos
      const bloques = css.split(/(?=\/\*\s*[\w-]+\s*\*\/)/).filter((b) => /\/\*\s*latin(-ext)?\s*\*\//.test(b))
      const fuera = await Promise.all((bloques.length ? bloques : [css]).map(async (b) => {
        const urls = [...b.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1])
        let salida = b
        for (const u of urls) salida = salida.replace(u, await aBase64(await (await fetch(u)).blob()))
        return salida
      }))
      return fuera.join('\n')
    })()
    p.catch(() => cacheFuentes.delete(pareja))
    cacheFuentes.set(pareja, p)
  }
  return p
}

/** Espera a que las fuentes de la pareja estén cargadas en la página (si no, la maqueta se mide y se pinta con la de respaldo) */
export async function esperarFuentes(familias: string[]) {
  await Promise.all(familias.flatMap((f) => [document.fonts.load(`400 60px "${f}"`), document.fonts.load(`700 60px "${f}"`)]).map((p) => p.catch(() => undefined)))
  await document.fonts.ready
}

const aBlob = (c: HTMLCanvasElement, calidad: number) =>
  new Promise<Blob>((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('No se ha podido guardar la imagen'))), 'image/jpeg', calidad))

/** La calidad más alta que cabe en el objetivo (búsqueda binaria de 6 pasos), sin bajar del mínimo del perfil */
export async function jpegOptimo(c: HTMLCanvasElement, perfil: PerfilDePeso): Promise<{ blob: Blob; calidad: number }> {
  const objetivo = perfil.objetivoKB * 1024 * ((c.width * c.height) / 4_000_000) ** 0.85
  const arriba = await aBlob(c, perfil.calidadMax)
  if (arriba.size <= objetivo) return { blob: arriba, calidad: perfil.calidadMax }
  let lo = perfil.calidadMin, hi = perfil.calidadMax
  let mejor: { blob: Blob; calidad: number } | null = null
  for (let i = 0; i < 6; i++) {
    const q = (lo + hi) / 2
    const b = await aBlob(c, q)
    if (b.size <= objetivo) { mejor = { blob: b, calidad: q }; lo = q } else hi = q
  }
  return mejor ?? { blob: await aBlob(c, perfil.calidadMin), calidad: perfil.calidadMin }
}

/** Pinta un nodo de maqueta (a su tamaño de maqueta) en un canvas del tamaño de salida */
export async function pintar(nodo: HTMLElement, ancho: number, alto: number, salidaAncho: number, salidaAlto: number, fontEmbedCSS: string): Promise<HTMLCanvasElement> {
  return toCanvas(nodo, {
    width: ancho, height: alto, canvasWidth: salidaAncho, canvasHeight: salidaAlto, pixelRatio: 1, backgroundColor: '#ffffff', fontEmbedCSS, cacheBust: false,
    style: { transform: 'none', margin: '0' },
  })
}

export const descargarBlob = (blob: Blob, nombre: string) => {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

/** Un ZIP sin recomprimir (los JPEG ya van comprimidos) */
export async function zip(archivos: Array<{ nombre: string; blob: Blob }>): Promise<Blob> {
  const entrada: Record<string, [Uint8Array, { level: 0 }]> = {}
  for (const a of archivos) entrada[a.nombre] = [new Uint8Array(await a.blob.arrayBuffer()), { level: 0 }]
  return new Blob([zipSync(entrada)], { type: 'application/zip' })
}

export const nombreDeArchivo = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 60) || 'listing'

export const formatoPeso = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(2).replace('.', ',')} MB` : `${Math.round(bytes / 1024)} KB`)

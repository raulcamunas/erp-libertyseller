'use client'
/**
 * IMÁGENES DE LISTING · LA PRESENTACIÓN EN PDF para enviar al cliente o enseñar (en el navegador, sin coste).
 * =========================================================================================================
 * Horizontal 16:9, con la identidad de Liberty Seller (negro, naranja, Sora e Inter): portada, una página por imagen (número, qué es, para qué
 * sirve y su mensaje) y el set completo al final. Cada página es su fondo con los textos (pintado con html-to-image, pesa poco) y ENCIMA la imagen
 * del listing a calidad de descarga, para que se pueda ampliar sin pixelar. Sin vocabulario interno (lo ve el cliente).
 */
import { toCanvas } from 'html-to-image'
import type { IdImagen } from '@/lib/imagenes-listing/tipos'

export interface PaginaDeImagen {
  id: IdImagen
  numero: number
  nombre: string
  grupo: 'listing' | 'aplus'
  /** El mensaje principal de la imagen (su titular) */
  mensaje?: string
  jpeg: Blob
  ancho: number
  alto: number
}

const W = 1920, H = 1080
const NEGRO = '#0E0E0E', NARANJA = '#F26212', CREMA = '#EDE6DC', GRIS = '#9C9289'
const FUENTES = 'https://fonts.googleapis.com/css2?family=Sora:wght@500;600;700;800&family=Inter:wght@400;500;600&display=block'

/** Para qué sirve cada imagen, contado al cliente */
const PARA_QUE: Record<IdImagen, string> = {
  principal: 'La foto que aparece en la búsqueda: el producto solo, sobre fondo blanco puro y ocupando el encuadre, como exige Amazon. Es la que decide el clic.',
  beneficio: 'El beneficio principal de un vistazo: el producto en uso y sus ventajas clave en iconos, para entenderlo en dos segundos.',
  detalles: 'Cada parte del producto, señalada y explicada, con los datos que más pesan en la decisión de compra.',
  lifestyle: 'El producto en su contexto real, para que el comprador se imagine usándolo.',
  comparativa: 'Por qué este y no la alternativa barata: las diferencias, punto por punto.',
  uso: 'Cómo se usa, en tres pasos claros. Quita la duda de «¿sabré usarlo?».',
  cierre: 'Lo que llega en la caja y para quién es ideal: resuelve las últimas dudas antes de comprar.',
  aplus1: 'La cabecera del contenido A+: la marca y las cifras que la respaldan.',
  aplus2: 'Las piezas del producto, una a una, unidas a su sitio en la foto.',
  aplus3: 'Una escena panorámica con los argumentos de compra.',
  aplus4: 'Las preguntas frecuentes respondidas y el sello de la marca.',
}

/** El nombre de cada imagen para el cliente */
const NOMBRE: Record<IdImagen, string> = {
  principal: 'Imagen principal', beneficio: 'El beneficio clave', detalles: 'Los detalles', lifestyle: 'En su contexto', comparativa: 'La comparativa',
  uso: 'Cómo se usa', cierre: 'Lo que recibes', aplus1: 'Cabecera de marca', aplus2: 'Las piezas, una a una', aplus3: 'Escena panorámica', aplus4: 'Preguntas frecuentes',
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string)

let cssFuentes: Promise<string> | null = null
/** Las fuentes de la presentación dentro del CSS (latin), para que html-to-image las pinte igual */
function fuentesIncrustadas(): Promise<string> {
  if (!cssFuentes) {
    cssFuentes = (async () => {
      const css = await (await fetch(FUENTES)).text()
      const bloques = css.split(/(?=\/\*\s*[\w-]+\s*\*\/)/).filter((b) => /\/\*\s*latin(-ext)?\s*\*\//.test(b))
      const fuera = await Promise.all(bloques.map(async (b) => {
        let salida = b
        for (const u of [...b.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1])) {
          const blob = await (await fetch(u)).blob()
          const data = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(blob) })
          salida = salida.replace(u, data)
        }
        return salida
      }))
      return fuera.join('\n')
    })()
    cssFuentes.catch(() => { cssFuentes = null })
  }
  return cssFuentes
}

async function cargarFuentesEnLaPagina() {
  if (!document.querySelector(`link[href="${FUENTES}"]`)) {
    const l = document.createElement('link')
    l.rel = 'stylesheet'
    l.href = FUENTES
    document.head.appendChild(l)
    await new Promise((ok) => { l.onload = ok; l.onerror = ok })
  }
  await Promise.all(['500 40px Sora', '800 40px Sora', '400 20px Inter', '600 20px Inter'].map((f) => document.fonts.load(f).catch(() => undefined)))
}

/** Pinta una página (HTML de 1920 × 1080) en un canvas */
async function pintarPagina(html: string, css: string): Promise<HTMLCanvasElement> {
  const caja = document.createElement('div')
  caja.style.cssText = 'position:fixed;left:-30000px;top:0;pointer-events:none;'
  caja.innerHTML = `<div style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:${NEGRO};font-family:'Inter',sans-serif;color:#fff;-webkit-font-smoothing:antialiased;text-align:left;line-height:1.3">${html}</div>`
  document.body.appendChild(caja)
  try {
    await Promise.all([...caja.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((ok) => { i.onload = ok; i.onerror = ok }))))
    return await toCanvas(caja.firstElementChild as HTMLElement, { width: W, height: H, pixelRatio: 1, fontEmbedCSS: css, backgroundColor: NEGRO, cacheBust: false })
  } finally {
    caja.remove()
  }
}

const aDataUrl = (b: Blob) => new Promise<string>((ok, mal) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => mal(new Error('No se ha podido leer una imagen')); r.readAsDataURL(b) })

/** El sitio de la imagen en su página: lo más grande que quepa a la derecha */
function hueco(p: PaginaDeImagen) {
  const x0 = 820, y0 = 90, w = W - x0 - 90, h = H - 180
  const k = Math.min(w / p.ancho, h / p.alto)
  const ancho = Math.round(p.ancho * k), alto = Math.round(p.alto * k)
  return { x: x0 + Math.round((w - ancho) / 2), y: y0 + Math.round((h - alto) / 2), ancho, alto }
}

const cabecera = (texto: string) => `
  <div style="position:absolute;left:90px;top:70px;display:flex;align-items:center;gap:22px">
    <img src="/logos/logo.png" style="height:34px;width:auto" />
    <span style="width:1px;height:26px;background:rgba(255,255,255,.25)"></span>
    <span style="font-family:'Sora';font-weight:600;font-size:15px;letter-spacing:.22em;color:${GRIS}">${esc(texto)}</span>
  </div>`

export async function crearPresentacion(o: { producto: string; marca: string; paginas: PaginaDeImagen[]; alAvanzar?: (hecho: number, total: number) => void; version?: string }): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  await cargarFuentesEnLaPagina()
  const css = await fuentesIncrustadas().catch(() => '')
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'px', format: [W, H], hotfixes: ['px_scaling'], compress: true })
  const total = o.paginas.length + 2
  const fecha = new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
  const datos = await Promise.all(o.paginas.map((p) => aDataUrl(p.jpeg)))
  const nListing = o.paginas.filter((p) => p.grupo === 'listing').length, nAplus = o.paginas.length - nListing

  // PORTADA: el producto y la foto principal
  const primera = o.paginas[0]
  const hp = primera ? { ...hueco(primera), x: 1060, y: 140, ancho: 770, alto: 770 } : null
  if (hp && primera) {
    const k = Math.min(770 / primera.ancho, 770 / primera.alto)
    hp.ancho = Math.round(primera.ancho * k)
    hp.alto = Math.round(primera.alto * k)
    hp.y = Math.round((H - hp.alto) / 2)
  }
  let c = await pintarPagina(`
    <div style="position:absolute;inset:0;background:radial-gradient(60% 70% at 78% 50%, #2A1A10 0%, ${NEGRO} 70%)"></div>
    <div style="position:absolute;left:0;top:0;width:12px;height:100%;background:${NARANJA}"></div>
    ${cabecera('PROPUESTA DE IMÁGENES')}
    <div style="position:absolute;left:90px;top:300px;width:880px">
      <div style="font-family:'Sora';font-weight:600;font-size:22px;letter-spacing:.2em;color:${NARANJA}">${esc((o.marca || 'IMÁGENES DE LISTING').toUpperCase())}</div>
      <div style="font-family:'Sora';font-weight:800;font-size:78px;line-height:1.05;margin-top:22px;color:#fff">${esc(o.producto)}</div>
      ${o.version ? `<div style="display:inline-block;margin-top:26px;padding:8px 18px;border:2px solid ${NARANJA};border-radius:999px;font-family:'Sora';font-weight:600;font-size:20px;letter-spacing:.12em;color:${NARANJA}">${esc(o.version.toUpperCase())}</div>` : ''}
      <div style="width:120px;height:8px;background:${NARANJA};border-radius:4px;margin:44px 0 34px"></div>
      <div style="font-size:28px;color:${CREMA};line-height:1.45">${nListing} imágenes de listing${nAplus ? ` y ${nAplus} módulos de contenido A+` : ''}, listas para subir a Amazon.</div>
      <div style="font-size:20px;color:${GRIS};margin-top:26px">${esc(fecha)}</div>
    </div>
    ${hp ? `<div style="position:absolute;left:${hp.x - 24}px;top:${hp.y - 24}px;width:${hp.ancho + 48}px;height:${hp.alto + 48}px;border-radius:28px;background:#fff;box-shadow:0 40px 90px rgba(0,0,0,.55)"></div>` : ''}`, css)
  pdf.addImage(c, 'JPEG', 0, 0, W, H, undefined, 'FAST')
  if (hp && primera) pdf.addImage(datos[0], 'JPEG', hp.x, hp.y, hp.ancho, hp.alto, undefined, 'NONE')
  o.alAvanzar?.(1, total)

  // UNA PÁGINA POR IMAGEN
  for (const [i, p] of o.paginas.entries()) {
    const h = hueco(p)
    const etiqueta = p.grupo === 'listing' ? `LISTING · ${p.numero} DE ${nListing}` : `CONTENIDO A+ · MÓDULO ${p.numero - nListing} DE ${nAplus}`
    pdf.addPage([W, H], 'landscape')
    c = await pintarPagina(`
      <div style="position:absolute;inset:0;background:radial-gradient(55% 70% at 72% 50%, #1D1D1D 0%, ${NEGRO} 75%)"></div>
      ${cabecera(etiqueta)}
      <div style="position:absolute;left:90px;top:230px;width:640px">
        <div style="font-family:'Sora';font-weight:800;font-size:170px;line-height:.9;color:${NARANJA}">${String(p.numero).padStart(2, '0')}</div>
        <div style="font-family:'Sora';font-weight:700;font-size:50px;line-height:1.1;margin-top:34px;color:#fff">${esc(NOMBRE[p.id] ?? p.nombre)}</div>
        <div style="font-size:25px;line-height:1.5;color:${CREMA};margin-top:26px">${esc(PARA_QUE[p.id])}</div>
        ${p.mensaje ? `<div style="margin-top:40px;padding:22px 26px;border-left:5px solid ${NARANJA};background:rgba(255,255,255,.05);border-radius:0 14px 14px 0">
          <div style="font-family:'Sora';font-weight:600;font-size:14px;letter-spacing:.2em;color:${GRIS}">MENSAJE</div>
          <div style="font-family:'Sora';font-weight:600;font-size:26px;line-height:1.3;color:#fff;margin-top:8px">«${esc(p.mensaje)}»</div></div>` : ''}
      </div>
      <div style="position:absolute;left:${h.x - 18}px;top:${h.y - 18}px;width:${h.ancho + 36}px;height:${h.alto + 36}px;border-radius:24px;background:#fff;box-shadow:0 36px 80px rgba(0,0,0,.6)"></div>
      <div style="position:absolute;right:90px;bottom:46px;font-size:15px;color:${GRIS}">${i + 2} / ${total}</div>`, css)
    pdf.addImage(c, 'JPEG', 0, 0, W, H, undefined, 'FAST')
    pdf.addImage(datos[i], 'JPEG', h.x, h.y, h.ancho, h.alto, undefined, 'NONE')
    o.alAvanzar?.(i + 2, total)
  }

  // EL SET COMPLETO
  pdf.addPage([W, H], 'landscape')
  const listing = o.paginas.filter((p) => p.grupo === 'listing'), aplus = o.paginas.filter((p) => p.grupo === 'aplus')
  const ladoL = Math.min(220, Math.floor((W - 180 - (listing.length - 1) * 22) / Math.max(1, listing.length)))
  const anchoA = Math.min(390, Math.floor((W - 180 - (aplus.length - 1) * 22) / Math.max(1, aplus.length)))
  const huecos: Array<{ i: number; x: number; y: number; w: number; h: number }> = []
  listing.forEach((p, k) => huecos.push({ i: o.paginas.indexOf(p), x: 90 + k * (ladoL + 22), y: 300, w: ladoL, h: ladoL }))
  aplus.forEach((p, k) => huecos.push({ i: o.paginas.indexOf(p), x: 90 + k * (anchoA + 22), y: 300 + ladoL + 120, w: anchoA, h: Math.round((anchoA * p.alto) / p.ancho) }))
  c = await pintarPagina(`
    ${cabecera('EL SET COMPLETO')}
    <div style="position:absolute;left:90px;top:160px;font-family:'Sora';font-weight:800;font-size:56px;color:#fff">${esc(o.producto)}</div>
    <div style="position:absolute;left:90px;top:262px;font-family:'Sora';font-weight:600;font-size:16px;letter-spacing:.2em;color:${GRIS}">LISTING</div>
    ${aplus.length ? `<div style="position:absolute;left:90px;top:${300 + ladoL + 82}px;font-family:'Sora';font-weight:600;font-size:16px;letter-spacing:.2em;color:${GRIS}">CONTENIDO A+</div>` : ''}
    ${huecos.map((q) => `<div style="position:absolute;left:${q.x - 6}px;top:${q.y - 6}px;width:${q.w + 12}px;height:${q.h + 12}px;border-radius:12px;background:#fff"></div>
      <div style="position:absolute;left:${q.x}px;top:${q.y + q.h + 14}px;font-family:'Sora';font-weight:700;font-size:18px;color:${NARANJA}">${String(o.paginas[q.i].numero).padStart(2, '0')} <span style="color:${CREMA};font-weight:500">${esc(NOMBRE[o.paginas[q.i].id] ?? o.paginas[q.i].nombre)}</span></div>`).join('')}
    <div style="position:absolute;left:0;bottom:0;width:100%;height:10px;background:${NARANJA}"></div>`, css)
  pdf.addImage(c, 'JPEG', 0, 0, W, H, undefined, 'FAST')
  for (const q of huecos) pdf.addImage(datos[q.i], 'JPEG', q.x, q.y, q.w, q.h, undefined, 'FAST')
  o.alAvanzar?.(total, total)
  return pdf.output('blob')
}

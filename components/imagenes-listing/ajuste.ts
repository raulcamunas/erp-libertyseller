'use client'
/**
 * IMÁGENES DE LISTING · QUE LOS TEXTOS QUEPAN Y LLENEN SU SITIO (el mismo sistema probado con el motor fuera del ERP):
 *
 *   data-ajustar="N" data-fs="PX"   la letra baja de 2 en 2 desde PX hasta que el texto quepa en su ancho y en N líneas (N = 1: una sola línea)
 *   data-llenar="MAX"               la letra del bloque (y todo lo que va en `em` dentro) CRECE hasta llenar su caja sin salirse, como mucho MAX px;
 *                                   lo que sobre de alto se reparte (space-evenly). Así 3 datos o textos cortos no dejan huecos
 *   .una (dentro de un bloque)      una línea que no puede partirse: si no cabe, el bloque baja la letra
 *
 * Las medidas son de maqueta (scrollWidth / clientWidth), así que funciona aunque la imagen se vea escalada con transform.
 */
function llenar(el: HTMLElement) {
  let lo = 6, hi = Number(el.dataset.llenar) || 60, mejor = lo
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2
    el.style.fontSize = `${mid}px`
    let ok = el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1
    if (ok) el.querySelectorAll<HTMLElement>('.una').forEach((c) => { if (c.scrollWidth > c.clientWidth + 1) ok = false })
    if (ok) { mejor = mid; lo = mid } else hi = mid
  }
  el.style.fontSize = `${mejor}px`
}

function ajustar(el: HTMLElement) {
  const n = Number(el.dataset.ajustar) || 1
  let fs = Number(el.dataset.fs) || parseFloat(getComputedStyle(el).fontSize)
  el.style.fontSize = `${fs}px`
  const sobra = () => {
    if (el.scrollWidth > el.clientWidth + 1) return true
    if (n > 1) {
      let lh = parseFloat(getComputedStyle(el).lineHeight)
      if (Number.isNaN(lh)) lh = fs * 1.15
      return el.scrollHeight > lh * n * 1.1 + 8
    }
    return false
  }
  for (let i = 0; i < 300 && fs > 12 && sobra(); i++) {
    fs -= 2
    el.style.fontSize = `${fs}px`
  }
}

export function ajustarTextos(raiz: HTMLElement | null) {
  if (!raiz) return
  raiz.querySelectorAll<HTMLElement>('[data-llenar]').forEach(llenar)
  raiz.querySelectorAll<HTMLElement>('[data-ajustar]').forEach(ajustar)
}

/**
 * LOS AVISOS DE CALIDAD de una imagen ya ajustada (por código, sin IA): lo que conviene mirar antes de descargarla.
 * Se miden en la maqueta: textos que se han encogido mucho o que no caben, bloques con demasiado texto, una foto de producto pequeña que se va a
 * ver borrosa y una escena de la IA que falta.
 */
export function revisarMaqueta(raiz: HTMLElement | null): string[] {
  if (!raiz) return []
  const avisos = new Set<string>()
  const corto = (t: string | null) => {
    const s = (t ?? '').trim().replace(/\s+/g, ' ')
    return s.length > 38 ? `${s.slice(0, 36)}…` : s
  }
  raiz.querySelectorAll<HTMLElement>('[data-ajustar]').forEach((el) => {
    if (!el.textContent?.trim()) return
    const fs = parseFloat(el.style.fontSize) || 0, fs0 = Number(el.dataset.fs) || fs
    if (el.scrollWidth > el.clientWidth + 2) avisos.add(`No cabe: «${corto(el.textContent)}». Acórtalo.`)
    else if (fs0 >= 30 && fs < fs0 * 0.55) avisos.add(`Texto muy encogido para caber: «${corto(el.textContent)}». Acórtalo para que se lea mejor.`)
  })
  raiz.querySelectorAll<HTMLElement>('[data-llenar]').forEach((el) => {
    const fs = parseFloat(el.style.fontSize) || 0
    if (fs > 0 && fs < 20 && el.textContent?.trim()) avisos.add('Hay demasiado texto en un bloque: quita o acorta alguna línea.')
  })
  raiz.querySelectorAll<HTMLImageElement>('img[data-producto]').forEach((img) => {
    if (img.naturalWidth && img.clientWidth && img.naturalWidth < img.clientWidth * 0.55 && img.naturalHeight < img.clientHeight * 0.55) {
      avisos.add('La foto del producto es pequeña y puede verse borrosa: haz el render de estudio o sube una foto más grande.')
    }
  })
  if (raiz.querySelector('[data-falta="escena"]')) avisos.add('Falta la escena de la IA: ahora sale el producto sobre un degradado.')
  return [...avisos]
}

/**
 * LA FOTO DE UNA FACTURA, LISTA PARA ZOHO (solo en el navegador).
 *
 * Desde el móvil la factura suele ser una foto: pesa 3–12 MB, el iPhone puede darla en HEIC (Zoho no lo admite) y Android a veces sin
 * extensión. Antes de subirla se redibuja en JPEG a un tamaño que se lee bien (2.400 px el lado largo) y pesa poco. Un PDF, o una foto
 * JPG/PNG que ya es ligera, va tal cual.
 */

/** Lo que se ofrece en el selector: PDF y cualquier imagen (en el móvil abre cámara y galería) */
export const ACEPTA_FACTURA = 'application/pdf,.pdf,image/*'

const LADO_MAXIMO = 2400
const LIGERA = 2.5 * 1024 * 1024

const esPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
const esImagen = (f: File) => f.type.startsWith('image/') || /\.(jpe?g|png|heic|heif|webp|gif|bmp|tiff?)$/i.test(f.name)

function cargar(f: File): Promise<HTMLImageElement> {
  return new Promise((ok, mal) => {
    const url = URL.createObjectURL(f)
    const img = new Image()
    // La orientación de la cámara (EXIF) la aplica el propio navegador al dibujar
    img.onload = () => {
      URL.revokeObjectURL(url)
      ok(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      mal(new Error('No se puede leer esa foto. Prueba a hacerla otra vez o súbela en JPG o PDF.'))
    }
    img.src = url
  })
}

export async function prepararFactura(f: File): Promise<File> {
  if (esPdf(f)) return f
  if (!esImagen(f)) throw new Error('Tiene que ser un PDF o una foto.')
  if ((f.type === 'image/jpeg' || f.type === 'image/png') && /\.(jpe?g|png)$/i.test(f.name) && f.size <= LIGERA) return f

  const img = await cargar(f)
  const escala = Math.min(1, LADO_MAXIMO / Math.max(img.naturalWidth, img.naturalHeight))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.max(1, Math.round(img.naturalWidth * escala))
  lienzo.height = Math.max(1, Math.round(img.naturalHeight * escala))
  const ctx = lienzo.getContext('2d')
  if (!ctx) throw new Error('El navegador no deja preparar la foto.')
  // Fondo blanco: un PNG con transparencia saldría negro en JPEG
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, lienzo.width, lienzo.height)
  ctx.drawImage(img, 0, 0, lienzo.width, lienzo.height)
  const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/jpeg', 0.85))
  if (!blob) throw new Error('No se ha podido preparar la foto.')
  const base = f.name.replace(/\.[^.]+$/, '').replace(/[^\w\- ]/g, '_').slice(0, 80) || 'factura'
  return new File([blob], `${base}.jpg`, { type: 'image/jpeg' })
}

/**
 * LEER UN FORMULARIO multipart/form-data A MANO.
 *
 * Hace falta por la app de Windows del tracker: .NET (MultipartFormDataContent) escribe las cabeceras de cada parte sin
 * comillas — `Content-Disposition: form-data; name=imagen; filename=captura.jpg; filename*=utf-8''captura.jpg` — y el
 * lector de formularios de Node 20 en producción (undici 6) exige `name="…"` entre comillas y no acepta `filename*`:
 * `req.formData()` falla y la captura volvía con 400 «Petición mal formada». Este lector acepta las dos formas.
 *
 * Sin Buffer (vale también en el navegador). Devuelve null si el cuerpo no es un multipart que se entienda.
 */

export interface ParteMultipart {
  nombre: string
  archivo: string | null
  tipo: string | null
  datos: Uint8Array
}

const CR = 0x0d
const LF = 0x0a
const GUION = 0x2d

/** El separador (boundary) de la cabecera Content-Type, con o sin comillas */
export function separadorMultipart(contentType: string | null | undefined): string | null {
  if (!contentType || !/^\s*multipart\/form-data/i.test(contentType)) return null
  const m = /;\s*boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentType)
  const b = m ? (m[1] ?? m[2]) : null
  return b && b.length <= 200 ? b : null
}

function buscar(cuerpo: Uint8Array, aguja: Uint8Array, desde: number): number {
  const primero = aguja[0]
  const ultimo = cuerpo.length - aguja.length
  for (let i = Math.max(0, desde); i <= ultimo; i++) {
    if (cuerpo[i] !== primero) continue
    let j = 1
    while (j < aguja.length && cuerpo[i + j] === aguja[j]) j++
    if (j === aguja.length) return i
  }
  return -1
}

/** El valor de un parámetro de Content-Disposition (`name`, `filename`), con o sin comillas */
function parametro(cabecera: string, clave: string): string | null {
  const m = new RegExp(`(?:^|;)\\s*${clave}\\s*=\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|([^;]*))`, 'i').exec(cabecera)
  if (!m) return null
  const v = m[1] !== undefined ? m[1].replace(/\\(.)/g, '$1') : (m[2] ?? '').trim()
  return v
}

export function leerMultipart(cuerpo: Uint8Array, contentType: string | null | undefined): Map<string, ParteMultipart> | null {
  const separador = separadorMultipart(contentType)
  if (!separador) return null
  const enc = new TextEncoder()
  const dec = new TextDecoder()
  const marca = enc.encode(`--${separador}`)
  const marcaConSalto = enc.encode(`\r\n--${separador}`)
  const finCabeceras = enc.encode('\r\n\r\n')

  const partes = new Map<string, ParteMultipart>()
  let pos = buscar(cuerpo, marca, 0)
  if (pos < 0) return null
  pos += marca.length

  for (let vueltas = 0; vueltas < 50; vueltas++) {
    // «--» tras la marca = se acabó
    if (cuerpo[pos] === GUION && cuerpo[pos + 1] === GUION) return partes
    // espacios de relleno permitidos antes del salto de línea
    while (cuerpo[pos] === 0x20 || cuerpo[pos] === 0x09) pos++
    if (cuerpo[pos] !== CR || cuerpo[pos + 1] !== LF) return null
    pos += 2

    const fin = buscar(cuerpo, finCabeceras, pos)
    if (fin < 0) return null
    const cabeceras = dec.decode(cuerpo.subarray(pos, fin)).split('\r\n')
    const inicioDatos = fin + finCabeceras.length
    const siguiente = buscar(cuerpo, marcaConSalto, inicioDatos)
    if (siguiente < 0) return null

    let nombre: string | null = null
    let archivo: string | null = null
    let tipo: string | null = null
    for (const linea of cabeceras) {
      const dos = linea.indexOf(':')
      if (dos < 0) continue
      const clave = linea.slice(0, dos).trim().toLowerCase()
      const valor = linea.slice(dos + 1).trim()
      if (clave === 'content-disposition') {
        nombre = parametro(valor, 'name')
        archivo = parametro(valor, 'filename')
      } else if (clave === 'content-type') {
        tipo = valor
      }
    }
    if (nombre && !partes.has(nombre)) partes.set(nombre, { nombre, archivo, tipo, datos: cuerpo.subarray(inicioDatos, siguiente) })
    pos = siguiente + marcaConSalto.length
  }
  return null
}

/**
 * El cuerpo entero, pero sin pasar de `max` aunque no traiga Content-Length (un envío por trozos podría si no llenar la
 * memoria del VPS). 'grande' si se pasa.
 */
export async function leerBytesConTope(req: Request, max: number): Promise<Uint8Array | 'grande' | null> {
  if (!req.body) return null
  const lector = req.body.getReader()
  const trozos: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await lector.read()
      if (done) break
      total += value.byteLength
      if (total > max) {
        await lector.cancel().catch(() => {})
        return 'grande'
      }
      trozos.push(value)
    }
  } catch {
    return null
  }
  const todo = new Uint8Array(total)
  let o = 0
  for (const t of trozos) {
    todo.set(t, o)
    o += t.byteLength
  }
  return todo
}

/**
 * Las tres partes del formulario de una captura (imagen, mini, datos). Primero con el lector de Node y, si no lo entiende, con el nuestro: la app de Windows
 * (.NET) manda `name=imagen` sin comillas y `filename*=…`, y el lector de Node 20 en producción lo rechaza.
 */
export async function leerFormularioCaptura(cuerpo: Uint8Array, tipo: string | null): Promise<{ imagen: Uint8Array | null; mini: Uint8Array | null; datosTexto: string | null } | null> {
  const buffer = cuerpo.buffer.slice(cuerpo.byteOffset, cuerpo.byteOffset + cuerpo.byteLength) as ArrayBuffer
  try {
    const form = await new Response(buffer, { headers: { 'content-type': tipo ?? '' } }).formData()
    const imagen = form.get('imagen')
    const mini = form.get('mini')
    const datos = form.get('datos')
    return {
      imagen: imagen instanceof Blob ? new Uint8Array(await imagen.arrayBuffer()) : null,
      mini: mini instanceof Blob ? new Uint8Array(await mini.arrayBuffer()) : null,
      datosTexto: typeof datos === 'string' ? datos : datos instanceof Blob ? await datos.text() : null,
    }
  } catch {
    const partes = leerMultipart(cuerpo, tipo)
    if (!partes) return null
    const datos = partes.get('datos')
    return {
      // copias: lo que se sube al almacén no debe ser una vista sobre el cuerpo entero
      imagen: partes.get('imagen')?.datos.slice() ?? null,
      mini: partes.get('mini')?.datos.slice() ?? null,
      datosTexto: datos ? new TextDecoder().decode(datos.datos) : null,
    }
  }
}

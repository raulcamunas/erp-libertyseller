import { createHash, createPublicKey, verify as verificarFirma, type KeyObject } from 'node:crypto'

/**
 * ¿LO HA MANDADO PAYSET DE VERDAD? LA FIRMA DKIM DE UN CORREO — SOLO SERVIDOR.
 * ==========================================================================
 * Cualquiera puede escribir a pagos@ un correo que diga «You received 5.000 EUR» y poner «Payset <transaction@payset.io>» de remitente.
 * Lo que no puede falsificar es la firma DKIM: Payset firma cada aviso con su clave privada, y la pública está en su DNS
 * (`<selector>._domainkey.payset.io`). Si la firma cuadra con el correo tal como ha llegado, el correo es de Payset y nadie lo ha tocado.
 *
 * El reenvío automático de Gmail (un filtro, no «Reenviar» a mano) deja el mensaje como estaba y solo añade cabeceras ENCIMA, así que la
 * firma sigue valiendo. Reenviarlo a mano la rompe: ese correo se queda para revisar.
 *
 * Es la RFC 6376 sin más: canonicalización «simple» y «relaxed» de cabeceras y cuerpo, el hash del cuerpo (bh=), y la firma (b=) sobre las
 * cabeceras de h= más la propia DKIM-Signature con b= vacío. rsa-sha256, rsa-sha1 y ed25519-sha256. Se comprueba con dkim.prueba.ts, que
 * firma correos con nodemailer y con los ejemplos de la propia RFC.
 *
 * El DNS se pasa desde fuera (`buscarTxt`) para poder probarlo sin red.
 */

export type BuscarTxt = (nombre: string) => Promise<string[][]>

export type ResultadoDkim =
  | { valida: true; dominio: string; selector: string }
  | { valida: false; motivo: string; dominio?: string }

/** Un fallo del DNS que no es «no existe»: no se puede decir que la firma sea falsa, se vuelve a probar más tarde */
export class ErrorDnsTemporal extends Error {}

interface Cabecera {
  nombre: string
  /** La cabecera entera tal como vino, con sus líneas de continuación y SIN el CRLF final */
  cruda: string
}

/** Todo con CRLF: el servidor de correo puede entregar LF sueltos, y la firma se calcula siempre sobre CRLF */
function aCrlf(s: string): string {
  return s.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n/g, '\r\n')
}

/** Separa cabeceras y cuerpo por la primera línea vacía */
export function partirMensaje(fuente: Buffer | string): { cabeceras: Cabecera[]; cuerpo: string } {
  const texto = aCrlf(typeof fuente === 'string' ? fuente : fuente.toString('latin1'))
  const corte = texto.indexOf('\r\n\r\n')
  const bloque = corte >= 0 ? texto.slice(0, corte) : texto
  const cuerpo = corte >= 0 ? texto.slice(corte + 4) : ''
  const cabeceras: Cabecera[] = []
  for (const linea of bloque.split('\r\n')) {
    if (/^[ \t]/.test(linea) && cabeceras.length > 0) cabeceras[cabeceras.length - 1].cruda += '\r\n' + linea
    else if (linea.includes(':')) cabeceras.push({ nombre: linea.slice(0, linea.indexOf(':')).trim(), cruda: linea })
  }
  return { cabeceras, cuerpo }
}

/** Las etiquetas «v=1; a=rsa-sha256; …» de una DKIM-Signature o de un registro DNS */
export function leerEtiquetas(valor: string): Map<string, string> {
  const m = new Map<string, string>()
  for (const parte of valor.split(';')) {
    const igual = parte.indexOf('=')
    if (igual < 0) continue
    const k = parte.slice(0, igual).replace(/\s+/g, '').toLowerCase()
    if (k && !m.has(k)) m.set(k, parte.slice(igual + 1).trim())
  }
  return m
}

export function canonCuerpo(cuerpo: string, modo: 'simple' | 'relaxed'): string {
  let c = aCrlf(cuerpo)
  if (modo === 'relaxed') {
    c = c
      .split('\r\n')
      .map((l) => l.replace(/[ \t]+/g, ' ').replace(/ $/, ''))
      .join('\r\n')
  }
  // Las líneas vacías del final no cuentan
  c = c.replace(/(\r\n)+$/, '')
  if (c.length === 0) return modo === 'simple' ? '\r\n' : ''
  return c + '\r\n'
}

export function canonCabecera(cruda: string, modo: 'simple' | 'relaxed'): string {
  if (modo === 'simple') return cruda
  const dos = cruda.indexOf(':')
  const nombre = cruda.slice(0, dos).trim().toLowerCase()
  const valor = cruda
    .slice(dos + 1)
    .replace(/\r\n(?=[ \t])/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
  return `${nombre}:${valor}`
}

/** La DKIM-Signature con el valor de b= vacío (lo que se firmó), respetando bh= */
function sinFirma(cruda: string): string {
  const dos = cruda.indexOf(':')
  const nombre = cruda.slice(0, dos + 1)
  const valor = cruda.slice(dos + 1)
  return nombre + valor.replace(/(^|;)([ \t\r\n]*b[ \t\r\n]*=)[^;]*/i, '$1$2')
}

function hash(alg: 'sha256' | 'sha1', datos: string | Buffer): Buffer {
  return createHash(alg).update(typeof datos === 'string' ? Buffer.from(datos, 'latin1') : datos).digest()
}

function clavePublica(p: string, k: string): KeyObject {
  const der = Buffer.from(p.replace(/\s+/g, ''), 'base64')
  if (k === 'ed25519') {
    // La clave ed25519 del DNS son 32 bytes a pelo: se envuelve en un SPKI
    return createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), der]), format: 'der', type: 'spki' })
  }
  try {
    return createPublicKey({ key: der, format: 'der', type: 'spki' })
  } catch {
    return createPublicKey({ key: der, format: 'der', type: 'pkcs1' })
  }
}

async function buscarClave(buscarTxt: BuscarTxt, selector: string, dominio: string): Promise<Map<string, string> | null> {
  let registros: string[][]
  try {
    registros = await buscarTxt(`${selector}._domainkey.${dominio}`)
  } catch (e) {
    const codigo = (e as { code?: string }).code
    if (codigo === 'ENOTFOUND' || codigo === 'ENODATA' || codigo === 'NXDOMAIN') return null
    throw new ErrorDnsTemporal(`No se ha podido preguntar al DNS por la clave de ${dominio}`)
  }
  for (const partes of registros) {
    const etiquetas = leerEtiquetas(partes.join(''))
    if (etiquetas.has('p') && (!etiquetas.has('v') || etiquetas.get('v') === 'DKIM1')) return etiquetas
  }
  return null
}

/** Comprueba UNA firma. Lanza ErrorDnsTemporal si el DNS no contesta */
async function comprobarUna(cab: Cabecera, cabeceras: Cabecera[], cuerpo: string, buscarTxt: BuscarTxt): Promise<ResultadoDkim> {
  const t = leerEtiquetas(cab.cruda.slice(cab.cruda.indexOf(':') + 1))
  const dominio = (t.get('d') ?? '').toLowerCase()
  const selector = t.get('s') ?? ''
  const a = (t.get('a') ?? '').toLowerCase()
  if (t.get('v') !== '1') return { valida: false, motivo: 'Versión de DKIM desconocida', dominio }
  if (!dominio || !selector || !t.get('b') || !t.get('bh') || !t.get('h')) return { valida: false, motivo: 'Firma DKIM incompleta', dominio }
  const algoritmo = a === 'rsa-sha256' || a === 'ed25519-sha256' ? 'sha256' : a === 'rsa-sha1' ? 'sha1' : null
  if (!algoritmo) return { valida: false, motivo: `Algoritmo de firma desconocido (${a})`, dominio }

  const [cCab, cCuerpo = 'simple'] = (t.get('c') ?? 'simple/simple').toLowerCase().split('/') as Array<'simple' | 'relaxed'>
  if (!['simple', 'relaxed'].includes(cCab) || !['simple', 'relaxed'].includes(cCuerpo)) return { valida: false, motivo: 'Canonicalización desconocida', dominio }

  // 1 · El cuerpo
  const canon = canonCuerpo(cuerpo, cCuerpo)
  const l = t.get('l')
  if (l != null) {
    const n = Number(l)
    if (!Number.isInteger(n) || n < 0 || n > Buffer.byteLength(canon, 'latin1')) return { valida: false, motivo: 'Longitud de cuerpo (l=) imposible', dominio }
    // Con l= menor que el cuerpo, lo de después NO está firmado: alguien podría añadir un importe al final. Para casar cobros solos, no vale
    if (n < Buffer.byteLength(canon, 'latin1')) return { valida: false, motivo: 'La firma solo cubre una parte del correo (l=)', dominio }
  }
  if (!hash(algoritmo, canon).equals(Buffer.from((t.get('bh') ?? '').replace(/\s+/g, ''), 'base64'))) {
    return { valida: false, motivo: 'El cuerpo del correo no es el que se firmó', dominio }
  }

  // 2 · Las cabeceras firmadas: por cada nombre de h=, la última que quede sin usar (de abajo arriba)
  const nombres = (t.get('h') ?? '').split(':').map((n) => n.trim().toLowerCase()).filter(Boolean)
  if (!nombres.includes('from')) return { valida: false, motivo: 'La firma no cubre el remitente', dominio }
  const usadas = new Set<number>()
  const lineas: string[] = []
  for (const n of nombres) {
    for (let i = cabeceras.length - 1; i >= 0; i--) {
      if (usadas.has(i) || cabeceras[i].nombre.toLowerCase() !== n) continue
      usadas.add(i)
      lineas.push(canonCabecera(cabeceras[i].cruda, cCab) + '\r\n')
      break
    }
  }
  const datos = lineas.join('') + canonCabecera(sinFirma(cab.cruda), cCab)

  // 3 · La clave pública de su DNS, y la firma
  const registro = await buscarClave(buscarTxt, selector, dominio)
  if (!registro) return { valida: false, motivo: `No hay clave pública en el DNS de ${dominio}`, dominio }
  const p = registro.get('p') ?? ''
  if (!p) return { valida: false, motivo: 'La clave de esa firma está revocada', dominio }
  const tipoClave = (registro.get('k') ?? 'rsa').toLowerCase()
  if ((tipoClave === 'ed25519') !== a.startsWith('ed25519')) return { valida: false, motivo: 'La clave del DNS no es del tipo de la firma', dominio }

  let bien = false
  try {
    const clave = clavePublica(p, tipoClave)
    const firma = Buffer.from((t.get('b') ?? '').replace(/\s+/g, ''), 'base64')
    bien =
      tipoClave === 'ed25519'
        ? verificarFirma(null, hash('sha256', datos), clave, firma)
        : verificarFirma(algoritmo === 'sha256' ? 'RSA-SHA256' : 'RSA-SHA1', Buffer.from(datos, 'latin1'), clave, firma)
  } catch {
    return { valida: false, motivo: 'La clave pública del DNS no se puede leer', dominio }
  }
  return bien ? { valida: true, dominio, selector } : { valida: false, motivo: 'La firma no cuadra con el correo', dominio }
}

/** ¿El dominio de la firma es el esperado (o un subdominio suyo)? */
export function esDelDominio(dominio: string, esperado: string): boolean {
  const d = dominio.toLowerCase()
  const e = esperado.toLowerCase()
  return d === e || d.endsWith(`.${e}`)
}

/**
 * La firma DKIM del correo vale y es de `dominio` (o de un subdominio suyo). Si hay varias firmas, basta una buena del dominio pedido: Gmail
 * y otros añaden la suya al reenviar y esas no cuentan. Lanza ErrorDnsTemporal si el DNS no contesta (se vuelve a probar luego).
 */
export async function verificarDkim(fuente: Buffer | string, dominio: string, buscarTxt: BuscarTxt): Promise<ResultadoDkim> {
  const { cabeceras, cuerpo } = partirMensaje(fuente)
  const firmas = cabeceras.filter((c) => c.nombre.toLowerCase() === 'dkim-signature')
  if (firmas.length === 0) return { valida: false, motivo: 'El correo no viene firmado' }
  const delDominio = firmas.filter((f) => esDelDominio(leerEtiquetas(f.cruda.slice(f.cruda.indexOf(':') + 1)).get('d') ?? '', dominio))
  if (delDominio.length === 0) return { valida: false, motivo: `Ninguna firma es de ${dominio}` }
  let ultimo: ResultadoDkim = { valida: false, motivo: 'La firma no cuadra con el correo' }
  for (const f of delDominio) {
    const r = await comprobarUna(f, cabeceras, cuerpo, buscarTxt)
    if (r.valida) return r
    ultimo = r
  }
  return ultimo
}

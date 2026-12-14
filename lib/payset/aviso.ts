import { COMISION, decidir, nombreNormalizado, type Aprendido, type FacturaAbierta } from '@/lib/facturacion/extracto'

/**
 * EL CORREO DE AVISO DE PAYSET: QUÉ DICE Y QUÉ ES.
 * ===============================================
 * PURO: se comprueba con aviso.prueba.ts. Dos piezas:
 *
 *   1. `leerAviso`   del correo («New transaction to/from your account») saca el movimiento: entra o sale, importe, moneda, quién, la
 *                    cuenta (últimas cifras), la fecha, el concepto y el número de operación (TX-…).
 *   2. `clasificar`  qué es ese movimiento para el ERP:
 *        · entra dinero de un cliente    → el cobro de su factura abierta (las mismas reglas que el extracto: lib/facturacion/extracto.ts),
 *                                          o «revisar» con el porqué si no se sabe de cuál;
 *        · entra o sale hacia «Liberty Seller…» → un envío entre vuestras cuentas (a Wio);
 *        · sale con «Liquidacion», «salary»… o hacia un empleado → sueldo;
 *        · sale hacia Payset (comisión) → comisión;
 *        · lo demás que sale → un pago, apuntado.
 *
 * Así son los avisos (diciembre de 2026):
 *
 *   Asunto «New transaction to your account»
 *     You received 523.85 EUR from GFY LOGISTIC, S.L.
 *     Amount 523.85 EUR · From GFY LOGISTIC, S.L. · To … · Date/Time Dec 4, 2026 at 12:51 PM (GMT) · Description/reference … · Transaction ID TX-…
 *   Asunto «New transaction from your account»
 *     43462.00 AED is en route to LIBERTY SELLER MARKETING MANAGEMENT.
 *     Amount 43462.00 AED · From AED account ending in ...0052 · To LIBERTY SELLER MARKETING MANAGEMENT · Date/Time Dec 1, 2026 at 11:25 AM (GMT)
 *     · Description/reference November · Transaction ID TX-1795464626345497
 *
 * Los cambios de moneda (EUR → USD, EUR → AED) NO mandan correo: esos solo llegan con el extracto mensual.
 */

export interface AvisoPayset {
  tx: string
  sentido: 'entra' | 'sale'
  importe: number
  moneda: string
  /** «…0052», si el correo dice qué cuenta */
  cuenta: string | null
  contraparte: string
  concepto: string
  /** ISO */
  fecha: string
}

export interface CorreoDeAviso {
  asunto: string
  texto: string
  html: string | null
  /** La fecha del correo: de reserva si el cuerpo no trae la de la operación */
  fecha: Date
}

const ENTIDADES: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", hellip: '…', euro: '€', middot: '·', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘' }

/** El HTML de un correo, en líneas de texto (cada celda, párrafo o salto, una línea) */
export function lineasDeHtml(html: string): string[] {
  const texto = html
    .replace(/<(head|style|script|title)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|td|th|tr|li|h[1-6]|table|tbody|section|article|header|footer|center|span)\s*>/gi, (m, tag: string) => (tag.toLowerCase() === 'span' ? ' ' : '\n'))
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTIDADES[n.toLowerCase()] ?? m)
  return lineasDeTexto(texto)
}

export function lineasDeTexto(texto: string): string[] {
  return texto
    .split(/\r?\n/)
    .map((l) => l.replace(/[ ​‌‍͏﻿]/g, ' ').replace(/\s+/g, ' ').trim())
    .filter(Boolean)
}

/** «43,462.00» → 43462; «523.85» → 523.85; «1.234,56» → 1234.56; «75,00» → 75 */
export function numeroPayset(s: string): number | null {
  const t = s.replace(/[^\d.,]/g, '')
  if (!t) return null
  let limpio: string
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) limpio = t.replace(/,/g, '')
  else if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) limpio = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d+,\d{1,2}$/.test(t)) limpio = t.replace(',', '.')
  else limpio = t.replace(/,/g, '')
  const n = Number(limpio)
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null
}

const SIMBOLOS: Record<string, string> = { '€': 'EUR', $: 'USD', '£': 'GBP' }

/** «43462.00 AED», «AED 43,462.00», «€523.85» → importe y moneda */
export function importeYMoneda(s: string): { importe: number; moneda: string } | null {
  const a = s.match(/([\d][\d.,]*)\s*([A-Z]{3})\b/)
  if (a) {
    const n = numeroPayset(a[1])
    if (n != null) return { importe: n, moneda: a[2] }
  }
  const b = s.match(/\b([A-Z]{3})\s*([\d][\d.,]*)/)
  if (b) {
    const n = numeroPayset(b[2])
    if (n != null) return { importe: n, moneda: b[1] }
  }
  const c = s.match(/([€$£])\s*([\d][\d.,]*)/) ?? s.match(/([\d][\d.,]*)\s*([€$£])/)
  if (c) {
    const [simbolo, cifra] = /[€$£]/.test(c[1]) ? [c[1], c[2]] : [c[2], c[1]]
    const n = numeroPayset(cifra)
    if (n != null) return { importe: n, moneda: SIMBOLOS[simbolo] }
  }
  return null
}

const MESES: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }

/** «Dec 1, 2026 at 11:25 AM (GMT)» → ISO en UTC. null si no se entiende */
export function fechaDeAviso(s: string): string | null {
  const m = s.match(/\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})(?:,?\s+(?:at\s+)?(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?(?:\s*\(?\s*(?:GMT|UTC)\s*([+-]\d{1,2})?(?::?(\d{2}))?\s*\)?)?/i)
  if (!m) return null
  const mes = MESES[m[1].toLowerCase()]
  if (mes == null) return null
  let hora = m[4] ? Number(m[4]) : 12
  const minuto = m[5] ? Number(m[5]) : 0
  const segundo = m[6] ? Number(m[6]) : 0
  if (m[7]) {
    const pm = m[7].toUpperCase() === 'PM'
    if (hora === 12) hora = pm ? 12 : 0
    else if (pm) hora += 12
  }
  const desfase = m[8] ? Number(m[8]) * 60 + Math.sign(Number(m[8]) || 1) * (m[9] ? Number(m[9]) : 0) : 0
  const ms = Date.UTC(Number(m[3]), mes, Number(m[2]), hora, minuto, segundo) - desfase * 60_000
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null
}

type Etiqueta = 'importe' | 'de' | 'para' | 'fecha' | 'concepto' | 'tx'

const ETIQUETAS: Array<[Etiqueta, RegExp]> = [
  ['importe', /^amount$/i],
  ['de', /^from$/i],
  ['para', /^to$/i],
  ['fecha', /^date\s*\/\s*time$|^date$/i],
  ['concepto', /^description\s*\/\s*reference$|^reference$|^description$/i],
  ['tx', /^transaction\s*id$/i],
]

const etiquetaDe = (linea: string): Etiqueta | null => {
  const limpia = linea.replace(/[\s.:…·]+$/, '').trim()
  for (const [e, re] of ETIQUETAS) if (re.test(limpia)) return e
  return null
}

/** Los «Transfer details»: cada etiqueta con su valor, esté en la línea siguiente o en la misma («Amount: 523.85 EUR») */
function detalles(lineas: string[]): Partial<Record<Etiqueta, string>> {
  const d: Partial<Record<Etiqueta, string>> = {}
  for (let i = 0; i < lineas.length; i++) {
    const sola = etiquetaDe(lineas[i])
    if (sola) {
      const siguiente = lineas[i + 1]
      if (d[sola] === undefined) d[sola] = siguiente && !etiquetaDe(siguiente) ? siguiente : ''
      continue
    }
    const enLinea = lineas[i].match(/^(Amount|From|To|Date\s*\/\s*Time|Description\s*\/\s*reference|Transaction\s*ID)\s*(?::|\.{2,}|…|\s{2,}|\t)\s*(.+)$/i)
    if (enLinea) {
      const e = etiquetaDe(enLinea[1])
      if (e && d[e] === undefined) d[e] = enLinea[2].trim()
    }
  }
  return d
}

/** «GFY LOGISTIC, S.L.» se queda con su punto; «LIBERTY SELLER MARKETING MANAGEMENT.» lo pierde */
function sinPuntoFinal(s: string): string {
  const t = s.trim()
  return /\b[A-Z]\.$/.test(t) ? t : t.replace(/[.\s]+$/, '')
}

const esCuentaPropia = (s: string) => /account\s+ending|ending\s+in\s*[.…]*\s*\d/i.test(s)

export function leerAviso(c: CorreoDeAviso): { ok: true; aviso: AvisoPayset } | { ok: false; motivo: string } {
  const lineas = c.html ? lineasDeHtml(c.html) : lineasDeTexto(c.texto)
  if (lineas.length === 0 && c.texto) lineas.push(...lineasDeTexto(c.texto))
  const todo = lineas.join('\n')
  const d = detalles(lineas)

  const entraTitular = todo.match(/you(?:'ve| have)?\s+received\s+([€$£]?\s*[\d][\d.,]*\s*[A-Z]{0,3})\s+from\s+([^\n]+)/i)
  const saleTitular = todo.match(/([€$£]?\s*[\d][\d.,]*\s*[A-Z]{0,3})\s+(?:is|are|was|has been)\s+(?:en\s+route|on\s+(?:its|the)\s+way|sent)\s+to\s+([^\n]+)/i)

  let sentido: 'entra' | 'sale' | null = null
  if (/\bto your account\b/i.test(c.asunto)) sentido = 'entra'
  else if (/\bfrom your account\b/i.test(c.asunto)) sentido = 'sale'
  else if (entraTitular) sentido = 'entra'
  else if (saleTitular) sentido = 'sale'
  if (!sentido) return { ok: false, motivo: 'No dice si el dinero entra o sale' }

  const titular = sentido === 'entra' ? entraTitular : saleTitular
  const cantidad = (d.importe ? importeYMoneda(d.importe) : null) ?? (titular ? importeYMoneda(titular[1]) : null)
  if (!cantidad || cantidad.importe <= 0) return { ok: false, motivo: 'No se encuentra el importe' }

  const tx = (d.tx?.match(/\bTX-\d{6,}\b/i)?.[0] ?? todo.match(/\bTX-\d{6,}\b/i)?.[0] ?? '').toUpperCase()
  if (!tx) return { ok: false, motivo: 'No trae número de operación (TX-…)' }

  // Quién: si entra, el «From» (o el nombre del titular); si sale, el «To». Una de NUESTRAS cuentas («USD account ending in …») no es la contraparte
  const delTitular = titular ? sinPuntoFinal(titular[2].replace(/\s+(?:to|into)\s+(?:the|your)\b.*$/i, '')) : ''
  const delDetalle = sentido === 'entra' ? d.de : d.para
  const contraparte = (delDetalle && !esCuentaPropia(delDetalle) ? delDetalle.trim() : delTitular).slice(0, 200)

  const deCuenta = [sentido === 'entra' ? d.para : d.de, d.de, d.para, todo].map((s) => s?.match(/ending\s+in\s*[.…]*\s*(\d{3,6})/i)?.[1]).find(Boolean)
  const fecha = (d.fecha ? fechaDeAviso(d.fecha) : null) ?? fechaDeAviso(todo) ?? c.fecha.toISOString()

  return {
    ok: true,
    aviso: {
      tx,
      sentido,
      importe: cantidad.importe,
      moneda: cantidad.moneda.toUpperCase(),
      cuenta: deCuenta ? `…${deCuenta}` : null,
      contraparte,
      concepto: (d.concepto ?? '').slice(0, 300),
      fecha,
    },
  }
}

// ======================================================================
//   QUÉ ES
// ======================================================================

/** Una factura que se puede cobrar: la de Zoho (por su reflejo en el ERP) o un subencargo de Tesorería */
export interface FacturaCandidata extends FacturaAbierta {
  zohoInvoiceId: string | null
  treasuryClientId: string | null
  treasuryExtraId: string | null
  /** El mes de Tesorería ('yyyy-MM-01') */
  periodo: string | null
}

export interface ContextoDeAviso {
  facturas: FacturaCandidata[]
  /** Quién paga por quién (clienteId = treasury_client_id) */
  aprendido: Aprendido[]
  /** Los nombres del equipo (employees.name: «Daniela», «Jose»…) */
  empleados: string[]
}

export type TipoDeMovimiento = 'cobro' | 'sueldo' | 'envio_propio' | 'comision' | 'pago' | 'desconocido'

export interface Clasificacion {
  tipo: TipoDeMovimiento
  estado: 'aplicado' | 'revisar'
  porque: string
  factura: FacturaCandidata | null
}

const SUELDO = /liquidaci|sueldo|salari|n[oó]mina|salary|payroll|wage|paga\b/i
const PROPIA = /liberty\s*seller/i

/** ¿Es alguien del equipo? Basta el nombre de pila: «Yasury Tamayo» y «Yasury» */
export function esDelEquipo(contraparte: string, empleados: readonly string[]): string | null {
  const palabras = new Set(nombreNormalizado(contraparte).split(' ').filter((w) => w.length >= 3))
  for (const e of empleados) {
    const nombre = nombreNormalizado(e).split(' ')[0]
    if (nombre && nombre.length >= 3 && palabras.has(nombre)) return e
  }
  return null
}

const dinero = (n: number, moneda: string) => `${n.toFixed(2)} ${moneda}`

export function clasificar(a: AvisoPayset, ctx: ContextoDeAviso): Clasificacion {
  if (a.sentido === 'sale') {
    if (PROPIA.test(a.contraparte)) return { tipo: 'envio_propio', estado: 'aplicado', porque: `Envío a vuestra cuenta (Wio) en ${a.moneda}`, factura: null }
    if (COMISION.test(a.concepto) || /pay ?set/i.test(a.contraparte)) return { tipo: 'comision', estado: 'aplicado', porque: 'Comisión de Payset', factura: null }
    const empleado = esDelEquipo(a.contraparte, ctx.empleados)
    if (SUELDO.test(a.concepto) || empleado) {
      const que = /liquidaci/i.test(a.concepto) ? 'Liquidación' : 'Sueldo'
      return { tipo: 'sueldo', estado: 'aplicado', porque: `${que} de ${a.contraparte || empleado}`, factura: null }
    }
    return { tipo: 'pago', estado: 'aplicado', porque: `Pago a ${a.contraparte || 'alguien'}`, factura: null }
  }

  // Entra
  if (PROPIA.test(a.contraparte)) return { tipo: 'envio_propio', estado: 'aplicado', porque: 'Dinero de otra cuenta vuestra', factura: null }

  const acciones = decidir(
    [{ id: a.tx, cuentaId: 'payset', moneda: a.moneda, fecha: a.fecha.slice(0, 10), importe: a.importe, entrada: true, payee: a.contraparte, concepto: a.concepto }],
    { cuentas: [{ id: 'payset', nombre: 'Payset', moneda: a.moneda, esPayset: true }], facturas: ctx.facturas, aprendido: ctx.aprendido, patas: [], cuentaComisiones: '' }
  )
  const accion = acciones[0]
  if (accion?.tipo === 'cobro') {
    const factura = ctx.facturas.find((f) => f.id === accion.factura.id) ?? null
    return { tipo: 'cobro', estado: 'aplicado', porque: accion.porque, factura }
  }
  return { tipo: 'cobro', estado: 'revisar', porque: accion?.porque ?? `No se sabe de quién es este cobro de ${dinero(a.importe, a.moneda)}`, factura: null }
}

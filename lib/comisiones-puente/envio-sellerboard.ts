import * as XLSX from 'xlsx'

/**
 * EL ENVÍO DE UN MES, SACADO DEL «TABLERO DE PRODUCTOS» DE SELLERBOARD.
 *
 * Shoplamp paga el 5 % de lo que su facturación neta del mes supera 3.500 €. Desde noviembre de 2026 (lo pidió Raúl) a esa facturación
 * neta se le resta antes lo que le ha costado el envío ese mes, que el tax report de Amazon no trae y Sellerboard sí: la columna
 * «Shipping» del export por producto, en negativo, una fila por SKU. Su suma es el «Envío» del panel de Sellerboard (octubre de 2026:
 * −1.941,06 €, comprobado contra la captura).
 *
 * Pura: recibe los bytes y devuelve el número. Lee XLSX, XLS y CSV con la misma librería. No guarda nada del fichero.
 *
 * Las filas sin ASIN ni SKU no se cuentan: si Sellerboard algún día añade una fila de totales al final, sumarla duplicaría el envío.
 *
 * SIN EL ENVÍO DE ESPAÑA (Raúl, 4 dic 2026). Sellerboard pone envío a TODOS los pedidos (3,60 € a los de Amazon.es, 13,14 € a los de
 * Francia e Italia), y en España además el cliente paga el envío aparte, que ya entra en la facturación del tax report. Solo se resta el
 * envío de los pedidos de fuera de España, así que el Tablero se baja FILTRADO SIN AMAZON.ES. El export suma todos los mercados en la
 * misma fila de producto y no dice de cuál es cada unidad: por eso se comprueba por las unidades (ver `sellerboardConEspana`).
 */

export interface EnvioDeSellerboard {
  /** Lo que cuesta el envío del mes, en positivo y redondeado a céntimos */
  total: number
  /** Cuántas filas de producto tenían envío */
  filasConEnvio: number
  /** Cómo se llamaba la columna en el fichero */
  columna: string
  /** Las unidades del fichero (columna «Units»), para saber si lleva Amazon.es. null si no trae la columna */
  unidades: number | null
}

const ES_ENVIO = /^(shipping|env[ií]o|gastos de env[ií]o)$/i
const ES_ID = /^(asin|sku)$/i
const ES_UNIDADES = /^(units|unidades)$/i

function numero(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  if (typeof v !== 'string') return 0
  const t = v.trim().replace(/[€\s]/g, '')
  if (!t || t === '-') return 0
  // «1.941,06», «1,941.06» o «-1941.06»: el separador que va el último es el de los decimales
  const decimalComa = t.lastIndexOf(',') > t.lastIndexOf('.')
  const normal = decimalComa ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  const n = Number(normal)
  return Number.isFinite(n) ? n : 0
}

export function envioDeSellerboard(datos: ArrayBuffer | Uint8Array): EnvioDeSellerboard {
  // raw: en un CSV deja el texto tal cual («-1.941,06»); si no, la librería lo lee como -1,941 en formato inglés
  const libro = XLSX.read(datos instanceof Uint8Array ? datos : new Uint8Array(datos), { type: 'array', raw: true })
  const hoja = libro.Sheets[libro.SheetNames[0]]
  if (!hoja) throw new Error('El fichero de Sellerboard está vacío.')
  const filas = XLSX.utils.sheet_to_json<unknown[]>(hoja, { header: 1, raw: true, defval: null })

  // La cabecera es la primera fila (en las primeras diez) que tenga una columna de envío
  let cabecera = -1
  let iEnvio = -1
  for (let i = 0; i < Math.min(10, filas.length); i++) {
    const j = (filas[i] ?? []).findIndex((c) => typeof c === 'string' && ES_ENVIO.test(c.trim()))
    if (j >= 0) {
      cabecera = i
      iEnvio = j
      break
    }
  }
  if (cabecera < 0) {
    throw new Error(
      'El fichero de Sellerboard no tiene la columna «Shipping». Tiene que ser el export del «Tablero de productos» (Dashboard → Products → Excel).'
    )
  }

  const titulos = filas[cabecera] as unknown[]
  const iIds = titulos.map((c, j) => (typeof c === 'string' && ES_ID.test(c.trim()) ? j : -1)).filter((j) => j >= 0)

  const iUnidades = titulos.findIndex((c) => typeof c === 'string' && ES_UNIDADES.test(c.trim()))

  let suma = 0
  let filasConEnvio = 0
  let unidades = 0
  for (const fila of filas.slice(cabecera + 1)) {
    if (!fila) continue
    if (iIds.length > 0 && iIds.every((j) => fila[j] == null || String(fila[j]).trim() === '')) continue
    if (iUnidades >= 0) unidades += numero(fila[iUnidades])
    const v = numero(fila[iEnvio])
    if (v === 0) continue
    suma += v
    filasConEnvio++
  }

  return {
    total: Math.round(Math.abs(suma) * 100) / 100,
    filasConEnvio,
    columna: String(titulos[iEnvio]).trim(),
    unidades: iUnidades >= 0 ? unidades : null,
  }
}

/** Las unidades enviadas del tax report: todas y las que van a España (envíos, una vez por transacción) */
export function unidadesDelTaxReport(filas: Record<string, unknown>[]): { total: number; espana: number } {
  const vistas = new Set<string>()
  let total = 0
  let espana = 0
  for (const f of filas) {
    if (String(f['Transaction Type'] ?? '').trim().toUpperCase() !== 'SHIPMENT') continue
    const id = String(f['Transaction ID'] ?? '') || `${f['Order ID'] ?? ''}|${f['SKU'] ?? ''}|${f['Shipment ID'] ?? ''}`
    if (vistas.has(id)) continue
    vistas.add(id)
    const q = numero(f['Quantity'])
    total += q
    if (String(f['Ship To Country'] ?? '').trim().toUpperCase() === 'ES') espana += q
  }
  return { total, espana }
}

/**
 * ¿ESTE SELLERBOARD LLEVA TAMBIÉN AMAZON.ES? Sus unidades tienen que parecerse a las de fuera de España del tax report, no al total.
 * Noviembre 2026: el fichero sin filtrar trae 617 unidades; el tax report, 614 en total y 281 fuera de España. Las fechas no son las
 * mismas (Sellerboard va por pedido y el tax report por envío), así que no se pide que cuadren exactas: se mira a cuál se parece más.
 */
export function sellerboardConEspana(unidadesSellerboard: number | null, tax: { total: number; espana: number }): boolean {
  if (unidadesSellerboard == null || tax.espana <= 0) return false
  const fuera = tax.total - tax.espana
  return Math.abs(unidadesSellerboard - tax.total) < Math.abs(unidadesSellerboard - fuera)
}

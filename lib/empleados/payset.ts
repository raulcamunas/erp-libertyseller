/**
 * EL PAGO MASIVO EN PAYSET: de lo que toca pagar a cada persona y de sus datos de pago, las filas de la plantilla «Bulk payment» de Payset.
 *
 * Raúl, 15 dic 2026: «podemos subir esto al Payset para pagar a la gente, por eso todos tienen la cuenta bancaria vinculada al ERP». Payset solo acepta
 * su plantilla tal cual (ver «Bulk payment reference file.pdf»): columnas fijas, sin acentos, nombre y apellidos de 2 a 17 letras, el concepto de 18
 * como mucho, los países en inglés y escritos como en su lista, la dirección partida en calle y número… Aquí se traduce y se comprueba TODO antes de
 * descargar: una fila que Payset rechazaría sale con su problema y no entra en el fichero.
 *
 * PURO: lo usan la ruta (que es la única que ve las cuentas enteras) y las pruebas.
 */

import { cuentaEnSuMoneda, monedaDeLaCuenta, rutaValida, type DatosDePago, type MonedaDePago } from './datos-de-pago'
import { ESTADOS, PAISES_DEL_BANCO, PAISES_DEL_BENEFICIARIO, PROPOSITOS } from './payset-listas'

export { PROPOSITOS } from './payset-listas'

export const COLUMNAS = [
  'First name',
  'Last name',
  'Company name',
  'Beneficiary type',
  'Amount',
  'Currency',
  'IBAN/Account number',
  'BIC/SWIFT',
  'Bank code',
  'Payment description',
  'Payment purpose',
  'Priority transaction',
  'Bank name',
  'Bank country',
  'Bank address',
  'Beneficiary Payset ID',
  'Beneficiary country',
  'Beneficiary state',
  'Beneficiary city',
  'Beneficiary street',
  'Beneficiary building',
  'Beneficiary ZIP / Postal Code',
] as const
export type Columna = (typeof COLUMNAS)[number]
export type FilaPayset = Record<Columna, string>

/**
 * Un fichero por cartera: Payset exige que todo el lote vaya en la moneda de la cartera de la que sale. Las cuentas de EE. UU. van en el de dólares y
 * las europeas (IBAN) en el de euros, con su salario pasado a euros (Raúl, 15 dic 2026: «cada 15, 2 Excel, uno en USD y otro en EUR»).
 */
export const MONEDAS: readonly MonedaDePago[] = ['USD', 'EUR']
export const PROPOSITO_POR_DEFECTO = 'Salary'
export const MAX_CONCEPTO = 18

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
/** «Pago dic 2026»: lo que sale en el extracto de Payset para cuadrarlo */
export function conceptoPorDefecto(periodo: string): string {
  const [y, m] = periodo.split('-').map(Number)
  return `Pago ${MESES[(m || 1) - 1]} ${y}`
}

// ---------- Limpieza de texto (lo que Payset deja escribir en cada columna) ----------

export const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')
const plano = (s: unknown) => sinAcentos(String(s ?? '')).toLowerCase().replace(/[.,/()]/g, ' ').replace(/\s+/g, ' ').trim()

const NOMBRE = /[0-9A-Za-z .'-]/
const CONCEPTO = /[0-9A-Za-z .'():+?\\/-]/
const BANCO = /[0-9A-Za-z .,'()-]/
const DIRECCION = /[0-9A-Za-z .'-]/
const CALLE = /[0-9A-Za-z .']/
const POSTAL = /[0-9A-Za-z -]/

/** Quita acentos, cambia lo que no está permitido por un espacio, junta espacios y corta a `max` (sin dejar un espacio al final) */
export function limpiar(s: unknown, permitidos: RegExp, max: number): string {
  const t = [...sinAcentos(String(s ?? '')).replace(/[‘’´`]/g, "'")]
    .map((c) => (permitidos.test(c) ? c : ' '))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
  return t.length > max ? t.slice(0, max).trim() : t
}

/** Quita palabras del final hasta que quepa en `max` (el segundo nombre, el segundo apellido); una sola palabra larga se corta */
function caber(palabras: string[], max: number): string {
  const p = [...palabras]
  while (p.length > 1 && p.join(' ').length > max) p.pop()
  return p.join(' ').slice(0, max).trim()
}

/**
 * Nombre y apellidos para Payset (2 a 17 caracteres cada uno), del titular tal y como está en el banco. Con 2 o 3 palabras, la primera es el nombre
 * («Jhanna Carrizales», «Ana Pérez López»); con 4 o más, las dos primeras («María Fernanda López García»).
 */
export function partirNombre(titular: string): { nombre: string; apellidos: string } | null {
  const p = limpiar(titular, NOMBRE, 200).split(' ').filter(Boolean)
  if (p.length < 2) return null
  const n = p.length >= 4 ? 2 : 1
  const nombre = caber(p.slice(0, n), 17)
  const apellidos = caber(p.slice(n), 17)
  return nombre.length >= 2 && apellidos.length >= 2 ? { nombre, apellidos } : null
}

/**
 * Calle y número por separado (Payset los pide en dos columnas y la calle no admite guiones). «Calle 45 # 12-34 Apto 301» → «Calle 45» + «12-34 Apto 301»;
 * «Carrera 7 No. 45-10» → «Carrera 7» + «45-10»; «1234 Main St Apt 5» (EE. UU.) → «Main St Apt 5» + «1234»; «Calle Mayor 12» → «Calle Mayor» + «12».
 * Sin número, «SN» (sin número).
 */
export function partirDireccion(direccion: string): { calle: string; numero: string } {
  const t = sinAcentos(String(direccion ?? '')).replace(/\s+/g, ' ').trim()
  const marca = t.match(/^(.*?\S)\s*(?:#|\bNo\.?(?=\s|\d)|\bN[°º]|\bNum(?:ero)?\.?(?=\s|\d))\s*(.+)$/i)
  if (marca && /\d/.test(marca[2])) return { calle: marca[1], numero: marca[2] }
  const delante = t.match(/^(\d+[A-Za-z]?)\s+(\D.*)$/)
  if (delante) return { calle: delante[2], numero: delante[1] }
  // La primera palabra con número es la de la vía («Calle 45»); si hay otra después, de ahí en adelante es el número de la casa («12-34 Apto 301»)
  const palabras = t.split(' ')
  const j = palabras.findIndex((x) => /\d/.test(x))
  if (j > 0) {
    const k = palabras.findIndex((x, i) => i > j && /\d/.test(x))
    const corte = k > 0 ? k : j
    return { calle: palabras.slice(0, corte).join(' '), numero: palabras.slice(corte).join(' ') }
  }
  return { calle: t, numero: 'SN' }
}

// ---------- Países, estados y bancos ----------

/** Lo que la gente escribe en español (o abreviado) → como lo escribe Payset */
const ALIAS_DE_PAIS: Record<string, string> = {
  'estados unidos': 'United States',
  'estados unidos de america': 'United States',
  eeuu: 'United States',
  'ee uu': 'United States',
  usa: 'United States',
  us: 'United States',
  'u s a': 'United States',
  'u s': 'United States',
  'united states of america': 'United States',
  mexico: 'Mexico',
  espana: 'Spain',
  'reino unido': 'United Kingdom',
  inglaterra: 'United Kingdom',
  alemania: 'Germany',
  francia: 'France',
  italia: 'Italy',
  'paises bajos': 'Netherlands',
  holanda: 'Netherlands',
  belgica: 'Belgium',
  suiza: 'Switzerland',
  irlanda: 'Ireland',
  canada: 'Canada',
  brasil: 'Brazil',
  peru: 'Peru',
  panama: 'Panama',
  'republica dominicana': 'Dominican Republic',
  polonia: 'Poland',
  suecia: 'Sweden',
  noruega: 'Norway',
  dinamarca: 'Denmark',
  finlandia: 'Finland',
  grecia: 'Greece',
  turquia: 'Turkey',
  'republica checa': 'Czech Republic',
  chequia: 'Czech Republic',
  japon: 'Japan',
  'emiratos arabes unidos': 'United Arab Emirates',
  marruecos: 'Morocco',
  filipinas: 'Philippines',
  'nueva zelanda': 'New Zealand',
  sudafrica: 'South Africa',
  rumania: 'Romania',
  hungria: 'Hungary',
}

/** Código ISO de 2 letras (el de un SWIFT o un IBAN) → país de Payset */
const PAIS_ISO: Record<string, string> = {
  CO: 'Colombia', US: 'United States', MX: 'Mexico', ES: 'Spain', GB: 'United Kingdom', AR: 'Argentina', CL: 'Chile', PE: 'Peru', EC: 'Ecuador',
  PA: 'Panama', BR: 'Brazil', DE: 'Germany', FR: 'France', IT: 'Italy', PT: 'Portugal', NL: 'Netherlands', BE: 'Belgium', IE: 'Ireland', CA: 'Canada',
  CH: 'Switzerland', UY: 'Uruguay', PY: 'Paraguay', BO: 'Bolivia', CR: 'Costa Rica', DO: 'Dominican Republic', GT: 'Guatemala', HN: 'Honduras',
  SV: 'El Salvador', AT: 'Austria', PL: 'Poland', LT: 'Lithuania', LU: 'Luxembourg', BG: 'Bulgaria', RO: 'Romania', SE: 'Sweden', DK: 'Denmark',
  FI: 'Finland', NO: 'Norway', GR: 'Greece', CZ: 'Czech Republic', HU: 'Hungary', AE: 'United Arab Emirates', PH: 'Philippines', PR: 'Puerto Rico',
}

/** El país escrito por la persona, como lo escribe Payset en `lista`; null si no está en su lista */
export function paisDePayset(texto: unknown, lista: readonly string[]): string | null {
  const p = plano(texto)
  if (!p) return null
  const alias = ALIAS_DE_PAIS[p]
  if (alias && lista.includes(alias)) return alias
  return lista.find((x) => plano(x) === p) ?? null
}

const paisIso = (codigo: string, lista: readonly string[]) => {
  const p = PAIS_ISO[codigo.toUpperCase()]
  return p && lista.includes(p) ? p : null
}

const ESTADOS_EEUU: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL',
  georgia: 'GA', hawaii: 'HI', hawai: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
  luisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', misisipi: 'MS', missouri: 'MO',
  misuri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'nuevo hampshire': 'NH', 'new jersey': 'NJ', 'nueva jersey': 'NJ',
  'new mexico': 'NM', 'nuevo mexico': 'NM', 'new york': 'NY', 'nueva york': 'NY', 'north carolina': 'NC', 'carolina del norte': 'NC', 'north dakota': 'ND',
  'dakota del norte': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', pensilvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'carolina del sur': 'SC', 'south dakota': 'SD', 'dakota del sur': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA',
  washington: 'WA', 'west virginia': 'WV', 'virginia occidental': 'WV', wisconsin: 'WI', wyoming: 'WY', 'district of columbia': 'DC', 'distrito de columbia': 'DC',
  'puerto rico': 'PR',
}

/** El estado de EE. UU. con sus 2 letras («Carolina del Norte / NC» → NC, «Illinois» → IL); null si no se reconoce */
export function estadoDeEeuu(texto: unknown): string | null {
  const t = sinAcentos(String(texto ?? ''))
  const sigla = t.match(/\b([A-Z]{2})\b/g)?.find((x) => x !== 'US' && ESTADOS.includes(x))
  if (sigla) return sigla
  const p = plano(t)
  if (ESTADOS_EEUU[p]) return ESTADOS_EEUU[p]
  const encontrado = Object.keys(ESTADOS_EEUU)
    .sort((a, b) => b.length - a.length)
    .find((k) => new RegExp(`\\b${k}\\b`).test(p))
  return encontrado ? ESTADOS_EEUU[encontrado] : null
}

/** El SWIFT de los bancos de Colombia más comunes, para quien no lo puso (es público y es siempre el mismo para todo el banco) */
const SWIFT_POR_BANCO_CO: Array<[RegExp, string]> = [
  [/bancolombia/, 'COLOCOBM'],
  [/davivienda/, 'CAFECOBB'],
  [/banco de bogota/, 'BBOGCOBB'],
  [/bbva/, 'GEROCOBB'],
]

/** La sede de los bancos que usa el equipo (Payset pide la dirección del banco), por las 4 letras del SWIFT y su país */
const SEDE_DEL_BANCO: Record<string, string> = {
  COLOCO: 'Carrera 48 26-85 Medellin',
  CAFECO: 'Avenida El Dorado 68C-61 Bogota',
  BBOGCO: 'Calle 36 7-47 Bogota',
  BOFAUS: '100 North Tryon Street Charlotte NC',
  TRWIUS: '30 W 26th Street Sixth Floor New York NY',
}

// ---------- La fila ----------

export interface EntradaDePago {
  /** El nombre en el ERP (para los avisos) */
  nombre: string
  /** Lo que toca pagar, en dólares (a las cuentas en euros se les pasa con «cambio») */
  importe: number
  datos: DatosDePago | null
}

export interface OpcionesDePago {
  concepto: string
  proposito: string
  /** Euros por cada dólar, para pagar en euros a las cuentas europeas (el del ERP: 360 $ × 0,8889 = 320 €) */
  cambio?: number
}

export interface FilaRevisada {
  /** null si hay algún problema: esa persona no entra en el fichero */
  fila: FilaPayset | null
  /** Lo que impide meterla (sin datos, falta el SWIFT, un país que Payset no acepta…) */
  problemas: string[]
  /** Lo que se ha deducido o adaptado y conviene mirar (el SWIFT sacado del banco, la dirección del banco que no tenemos…) */
  avisos: string[]
  /** En qué fichero va: el de la cartera en dólares o el de la cartera en euros */
  moneda: MonedaDePago
  /** Lo que le llega, en su moneda (en euros, ya pasado al cambio) */
  importePagado: number
}

const dinero = (n: number) => (Math.round(n * 100) / 100).toFixed(2)

export function filaDePayset(e: EntradaDePago, o: OpcionesDePago): FilaRevisada {
  const problemas: string[] = []
  const avisos: string[] = []
  const d = e.datos
  const moneda = d ? monedaDeLaCuenta(d.tipo) : 'USD'
  const cambio = Number(o.cambio)
  const importePagado = Math.round((moneda === 'EUR' ? e.importe * (cambio > 0 ? cambio : 0) : e.importe) * 100) / 100
  if (!(e.importe > 0)) problemas.push('No tiene nada que cobrar este mes')
  if (!d) return { fila: null, problemas: [...problemas, 'No ha enviado sus datos de pago (pídeselos desde «Datos de pago»)'], avisos, moneda, importePagado }
  if (moneda === 'EUR' && !(cambio > 0)) problemas.push('Falta el cambio de dólares a euros')

  // Pagamos en dólares: una cuenta en pesos (o cualquier otra moneda) no entra hasta que la persona dé una en USD
  if (!cuentaEnSuMoneda(d))
    problemas.push(`Su cuenta es en ${String(d.moneda || 'otra moneda').toUpperCase()} y le pagamos en ${moneda}: pídele una cuenta en ${moneda === 'EUR' ? 'euros' : 'dólares'} desde «Datos de pago»`)

  // Titular
  const nombre = partirNombre(d.titular)
  if (!nombre) problemas.push('El titular de la cuenta tiene que llevar nombre y apellidos')

  // Cuenta
  const cuenta = String(d.iban ?? d.clabe ?? d.numeroCuenta ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  if (!cuenta) problemas.push('Falta el número de cuenta')

  // Banco: el SWIFT manda (dice el país del banco de verdad: una cuenta de Wise de EE. UU. aunque la persona viva en Colombia)
  let swift = String(d.swift ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase()
  const paisEscrito = paisDePayset(d.paisBanco, PAISES_DEL_BANCO)
  if (!swift && (paisEscrito === 'Colombia' || plano(d.paisBanco) === 'colombia')) {
    const conocido = SWIFT_POR_BANCO_CO.find(([re]) => re.test(plano(d.banco)))
    if (conocido) {
      swift = conocido[1]
      avisos.push(`SWIFT sacado del banco (${limpiar(d.banco, BANCO, 40)}: ${swift})`)
    }
  }
  if (!swift) problemas.push('Falta el SWIFT/BIC del banco (Payset lo pide siempre)')
  const paisPorCodigo = swift.length >= 6 ? paisIso(swift.slice(4, 6), PAISES_DEL_BANCO) : d.iban ? paisIso(d.iban.slice(0, 2), PAISES_DEL_BANCO) : null
  const paisBanco = paisPorCodigo ?? paisEscrito
  if (!paisBanco) problemas.push(`Payset no acepta bancos de «${d.paisBanco || 'sin país'}»`)
  else if (paisPorCodigo && paisEscrito && paisPorCodigo !== paisEscrito) avisos.push(`Banco de ${paisPorCodigo} por su SWIFT (en sus datos pone ${d.paisBanco})`)
  const banco = limpiar(d.banco, BANCO, 60)
  if (banco.length < 2) problemas.push('Falta el nombre del banco')
  const sede = swift.length >= 6 ? SEDE_DEL_BANCO[swift.slice(0, 6)] : undefined
  const direccionBanco = sede ?? limpiar(paisBanco ?? d.paisBanco, DIRECCION, 60)
  if (!sede && paisBanco) avisos.push('No tenemos la dirección del banco: va solo el país')
  const codigoBanco = paisBanco === 'United States' ? String(d.numeroRuta ?? '').replace(/\D/g, '') : ''
  // Sin el routing number, Payset paga a un banco de EE. UU. por SWIFT, y Wise le quita 6,11 $ a la persona (15 dic 2026: les pasó a Alejandro y Daniela)
  if (paisBanco === 'United States' && !rutaValida(codigoBanco)) problemas.push('Le falta el routing number (ACH): sin él Payset paga por SWIFT y Wise le quita 6,11 $. Pídele los datos de nuevo')

  // Dirección de la persona
  const pais = paisDePayset(d.pais, PAISES_DEL_BENEFICIARIO)
  if (!pais) problemas.push(`Payset no acepta «${d.pais || 'sin país'}» como país de la persona`)
  let estado = 'Not USA'
  if (pais === 'United States') {
    const e2 = estadoDeEeuu(d.estado)
    if (e2) estado = e2
    else problemas.push(`No reconozco el estado «${d.estado || 'vacío'}» de EE. UU.`)
  }
  const ciudad = limpiar(d.ciudad, DIRECCION, 60)
  if (ciudad.length < 3) problemas.push('La ciudad tiene que tener al menos 3 letras')
  const partes = partirDireccion(d.calle)
  const calle = limpiar(partes.calle, CALLE, 60)
  const numero = limpiar(partes.numero, DIRECCION, 60) || 'SN'
  if (!calle) problemas.push('Falta la calle')
  if (numero === 'SN') avisos.push('Su dirección no tiene número: va «SN»')
  const postal = limpiar(d.codigoPostal, POSTAL, 8)
  if (!postal) problemas.push('Falta el código postal')
  else if (String(d.codigoPostal).replace(/\s/g, '').length > 8) avisos.push('Código postal cortado a 8 caracteres (lo que admite Payset)')

  const concepto = limpiar(o.concepto, CONCEPTO, MAX_CONCEPTO)
  if (!concepto) problemas.push('Falta el concepto del pago')
  const proposito = PROPOSITOS.includes(o.proposito) ? o.proposito : null
  if (!proposito) problemas.push('Propósito del pago no válido')

  if (problemas.length || !nombre) return { fila: null, problemas, avisos, moneda, importePagado }
  return {
    fila: {
      'First name': nombre.nombre,
      'Last name': nombre.apellidos,
      'Company name': '',
      'Beneficiary type': 'Individual',
      Amount: dinero(importePagado),
      Currency: moneda,
      'IBAN/Account number': cuenta,
      'BIC/SWIFT': swift,
      'Bank code': codigoBanco,
      'Payment description': concepto,
      'Payment purpose': proposito!,
      'Priority transaction': 'No',
      'Bank name': banco,
      'Bank country': paisBanco!,
      'Bank address': direccionBanco,
      'Beneficiary Payset ID': '',
      'Beneficiary country': pais!,
      'Beneficiary state': estado,
      'Beneficiary city': ciudad,
      'Beneficiary street': calle,
      'Beneficiary building': numero,
      'Beneficiary ZIP / Postal Code': postal,
    },
    problemas,
    avisos,
    moneda,
    importePagado,
  }
}

// ---------- Los ficheros ----------

const celdaCsv = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

/** El CSV de Payset: su cabecera tal cual y una línea por persona (las comas del propósito van entre comillas) */
export function csvDePayset(filas: FilaPayset[]): string {
  return [COLUMNAS.join(','), ...filas.map((f) => COLUMNAS.map((c) => celdaCsv(f[c])).join(','))].join('\n') + '\n'
}

/** Las hojas del Excel de Payset: «Bulk Transactions» (el importe como número) y «Data» (sus listas, como en la plantilla) */
export function hojasDePayset(filas: FilaPayset[]): { transacciones: Array<Array<string | number>>; data: string[][] } {
  const transacciones: Array<Array<string | number>> = [[...COLUMNAS], ...filas.map((f) => COLUMNAS.map((c) => (c === 'Amount' ? Number(f[c]) : f[c])))]
  const largo = Math.max(PAISES_DEL_BENEFICIARIO.length, PAISES_DEL_BANCO.length, PROPOSITOS.length, ESTADOS.length)
  const data: string[][] = [['Countries beneficiaries', 'Countries Bank', 'Payment Purpose', 'USA States']]
  for (let i = 0; i < largo; i++) data.push([PAISES_DEL_BENEFICIARIO[i] ?? '', PAISES_DEL_BANCO[i] ?? '', PROPOSITOS[i] ?? '', ESTADOS[i] ?? ''])
  return { transacciones, data }
}

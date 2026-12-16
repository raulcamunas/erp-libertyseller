/**
 * LOS DATOS DE PAGO DE UN EMPLEADO: QUÉ SE PIDE SEGÚN EL PAÍS Y CÓMO SE COMPRUEBA.
 *
 * PURO (lo usan el formulario público, para avisar al escribir, y el servidor, que es quien manda). Se comprueban los dígitos de control que tienen
 * dígito de control —CLABE, IBAN, número de ruta de EE. UU.—: un número mal copiado se para aquí y no en un pago devuelto a fin de mes.
 */

import { NOMBRE_DEL_ESTADO, estadoDeEeuu, estadoPorCodigoPostal } from './estados-eeuu'

export const TIPOS_DE_CUENTA = ['us', 'mx', 'co', 'iban', 'otro'] as const
export type TipoDeCuenta = (typeof TIPOS_DE_CUENTA)[number]

/**
 * Lo que se puede elegir al dar los datos (Raúl, 15 dic 2026): una cuenta de EE. UU. —con su routing number, para que Payset pague por ACH y no por
 * SWIFT, que en Wise cuesta 6,11 US$ por cobro— o una europea con IBAN. México, Colombia y «otro país» siguen en TIPOS_DE_CUENTA solo para leer lo
 * que se guardó antes.
 */
export const TIPOS_QUE_SE_PIDEN = ['us', 'iban'] as const satisfies readonly TipoDeCuenta[]
export const tipoQueSePide = (t: string): boolean => (TIPOS_QUE_SE_PIDEN as readonly string[]).includes(t)

export const NOMBRE_DEL_TIPO: Record<TipoDeCuenta, string> = {
  us: 'Estados Unidos',
  mx: 'México',
  co: 'Colombia',
  iban: 'Europa (IBAN)',
  otro: 'Otro país',
}

/**
 * Pagamos SIEMPRE en dólares (sale de la cartera en USD de Payset). Raúl, 15 dic 2026: la cuenta tiene que ser en USD, y la persona lo confirma al
 * enviar (antes elegía la moneda y tres cuentas llegaron en pesos colombianos).
 */
export const MONEDA_DE_PAGO = 'USD'

/** ¿Es una cuenta en la que podemos pagar? (las de antes del 15 dic pueden tener otra moneda: hay que volver a pedírselas) */
export const cuentaEnDolares = (d: Pick<DatosDePago, 'moneda'>) => String(d.moneda ?? '').trim().toUpperCase() === MONEDA_DE_PAGO

/**
 * En qué moneda se le paga a cada cuenta (Raúl, 15 dic 2026): a las de EE. UU. en dólares, desde la cartera en USD de Payset; a las europeas (IBAN)
 * en euros, desde la cartera en EUR, con el salario pasado a euros al cambio del día. Las de México, Colombia y «otro país» (de antes) en dólares.
 */
export type MonedaDePago = 'USD' | 'EUR'
export const monedaDeLaCuenta = (tipo: TipoDeCuenta | string): MonedaDePago => (tipo === 'iban' ? 'EUR' : 'USD')
export const NOMBRE_DE_LA_MONEDA: Record<MonedaDePago, string> = { USD: 'dólares (USD)', EUR: 'euros (EUR)' }
/** ¿La cuenta está en la moneda en la que le pagamos? */
export const cuentaEnSuMoneda = (d: Pick<DatosDePago, 'moneda' | 'tipo'>) => String(d.moneda ?? '').trim().toUpperCase() === monedaDeLaCuenta(d.tipo)

/** Por qué hay que volver a pedirle los datos a alguien (null si su cuenta vale para pagar) */
export function motivoParaPedirDeNuevo(d: Pick<DatosDePago, 'moneda' | 'tipo'>): string | null {
  if (!cuentaEnSuMoneda(d)) return `en ${String(d.moneda || 'otra moneda').toUpperCase()}, no en ${monedaDeLaCuenta(d.tipo)}`
  if (!tipoQueSePide(d.tipo)) return `dada como cuenta de ${NOMBRE_DEL_TIPO[d.tipo] ?? d.tipo}, sin routing number`
  return null
}

export interface DatosDePago {
  tipo: TipoDeCuenta
  titular: string
  // Dirección del titular
  calle: string
  ciudad: string
  estado: string
  codigoPostal: string
  pais: string
  // Banco
  banco: string
  paisBanco: string
  /** Siempre USD desde el 15 dic 2026 (las anteriores pueden tener COP, MXN…) */
  moneda: string
  /** La persona marcó «Mi cuenta recibe dólares (USD)» al enviar */
  /** La persona confirmó que la cuenta está en la moneda en la que le pagamos (USD o EUR) */
  confirmaMoneda?: boolean
  /** Lo mismo, de antes de que hubiera cuentas en euros */
  confirmaUsd?: boolean
  swift?: string
  // Según el tipo
  numeroCuenta?: string
  numeroRuta?: string
  tipoCuentaBancaria?: 'corriente' | 'ahorros'
  clabe?: string
  documento?: string
  iban?: string
}

const soloDigitos = (s: unknown) => String(s ?? '').replace(/[\s.-]/g, '')
const texto = (s: unknown, max = 120) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)

/** CLABE: 18 dígitos y el último es de control (pesos 3, 7, 1) */
export function clabeValida(c: string): boolean {
  if (!/^\d{18}$/.test(c)) return false
  const pesos = [3, 7, 1]
  let suma = 0
  for (let i = 0; i < 17; i++) suma += (Number(c[i]) * pesos[i % 3]) % 10
  return (10 - (suma % 10)) % 10 === Number(c[17])
}

/** IBAN: módulo 97 */
export function ibanValido(iban: string): boolean {
  const i = iban.replace(/\s+/g, '').toUpperCase()
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(i)) return false
  const reordenado = i.slice(4) + i.slice(0, 4)
  let resto = 0
  for (const ch of reordenado) {
    const v = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch
    for (const d of v) resto = (resto * 10 + Number(d)) % 97
  }
  return resto === 1
}

/** Número de ruta (ABA) de EE. UU.: 9 dígitos con su suma de control 3-7-1 */
export function rutaValida(r: string): boolean {
  if (!/^\d{9}$/.test(r)) return false
  const d = r.split('').map(Number)
  return (3 * (d[0] + d[3] + d[6]) + 7 * (d[1] + d[4] + d[7]) + (d[2] + d[5] + d[8])) % 10 === 0
}

export const swiftValido = (s: string) => /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(s)

/** Comprueba y limpia lo que llega del formulario. Los errores van por campo, para enseñarlos al lado de cada uno */
export function validarDatos(entrada: Record<string, unknown>): { ok: true; datos: DatosDePago } | { ok: false; errores: Record<string, string> } {
  const e: Record<string, string> = {}
  const tipo = String(entrada.tipo ?? '') as TipoDeCuenta
  if (!tipoQueSePide(tipo)) e.tipo = 'Elige Estados Unidos o Europa (IBAN)'

  const d: DatosDePago = {
    tipo,
    titular: texto(entrada.titular),
    calle: texto(entrada.calle, 160),
    ciudad: texto(entrada.ciudad),
    estado: texto(entrada.estado),
    codigoPostal: texto(entrada.codigoPostal, 20),
    pais: texto(entrada.pais, 60),
    banco: texto(entrada.banco),
    paisBanco: texto(entrada.paisBanco, 60),
    moneda: monedaDeLaCuenta(tipo),
  }
  if (d.titular.length < 4 || !d.titular.includes(' ')) e.titular = 'Pon nombre y apellidos, como en el banco'
  if (d.calle.length < 4) e.calle = 'Falta la calle y el número'
  if (d.ciudad.length < 2) e.ciudad = 'Falta la ciudad'
  if (d.codigoPostal.length < 3) e.codigoPostal = 'Falta el código postal'
  if (d.pais.length < 2) e.pais = 'Falta el país'
  // El estado solo si vive en EE. UU. (con una cuenta de Wise de EE. UU. se puede vivir en Colombia)
  if (/^(estados unidos|ee\.? ?uu\.?|usa|us|united states)$/i.test(d.pais.trim())) {
    // Un estado de verdad, no la ciudad (16 dic 2026: Jhanna puso «Orlando»). Si no lo reconocemos, se le propone el de su código postal
    const porZip = estadoPorCodigoPostal(d.codigoPostal)
    if (d.estado.length < 2) e.estado = porZip ? `En EE. UU. hace falta el estado: por tu código postal, ${NOMBRE_DEL_ESTADO[porZip]} (${porZip})` : 'En EE. UU. hace falta el estado'
    else if (!estadoDeEeuu(d.estado))
      e.estado = porZip ? `«${d.estado}» no es un estado de EE. UU. Por tu código postal, pon ${NOMBRE_DEL_ESTADO[porZip]} (${porZip})` : `«${d.estado}» no es un estado de EE. UU. Pon el estado, por ejemplo Florida o FL`
  }
  if (d.banco.length < 2) e.banco = 'Falta el nombre del banco'
  if (d.paisBanco.length < 2) e.paisBanco = 'Falta el país del banco'
  const moneda = texto(entrada.moneda, 10).toUpperCase()
  const suya = monedaDeLaCuenta(tipo)
  if (moneda && moneda !== suya) e.moneda = `A esta cuenta te pagamos en ${NOMBRE_DE_LA_MONEDA[suya]}: la cuenta tiene que ser en ${suya}`
  const si = (x: unknown) => x === true || x === 'si'
  if (si(entrada.confirmaMoneda) || si(entrada.confirmaUsd)) d.confirmaMoneda = true
  else e.confirmaMoneda = `Confirma que tu cuenta recibe ${NOMBRE_DE_LA_MONEDA[suya]}. Si es en otra moneda, no nos sirve.`

  const swift = soloDigitos(entrada.swift).toUpperCase()
  if (swift) {
    if (swiftValido(swift)) d.swift = swift
    else e.swift = 'El SWIFT/BIC tiene 8 u 11 letras y números (p. ej. BOFAUS3N)'
  } else if (tipoQueSePide(tipo)) e.swift = 'Falta el SWIFT/BIC: tu banco te lo da junto a los datos de la cuenta'

  if (tipo === 'us') {
    d.numeroRuta = soloDigitos(entrada.numeroRuta)
    d.numeroCuenta = soloDigitos(entrada.numeroCuenta)
    const t = String(entrada.tipoCuentaBancaria ?? '')
    if (!rutaValida(d.numeroRuta)) e.numeroRuta = 'El número de ruta (routing / ABA) tiene 9 dígitos: revísalo'
    if (!/^\d{4,17}$/.test(d.numeroCuenta)) e.numeroCuenta = 'El número de cuenta tiene entre 4 y 17 dígitos'
    if (t === 'corriente' || t === 'ahorros') d.tipoCuentaBancaria = t
    else e.tipoCuentaBancaria = 'Elige corriente (checking) o ahorros (savings)'
  } else if (tipo === 'mx') {
    d.clabe = soloDigitos(entrada.clabe)
    if (!clabeValida(d.clabe)) e.clabe = 'La CLABE tiene 18 dígitos y esta no cuadra: cópiala otra vez de tu banco'
  } else if (tipo === 'co') {
    d.numeroCuenta = soloDigitos(entrada.numeroCuenta)
    d.documento = soloDigitos(entrada.documento)
    const t = String(entrada.tipoCuentaBancaria ?? '')
    if (!/^\d{6,20}$/.test(d.numeroCuenta)) e.numeroCuenta = 'El número de cuenta tiene entre 6 y 20 dígitos'
    if (!/^\d{5,12}$/.test(d.documento)) e.documento = 'Pon tu número de cédula, solo los dígitos'
    if (t === 'corriente' || t === 'ahorros') d.tipoCuentaBancaria = t
    else e.tipoCuentaBancaria = 'Elige ahorros o corriente'
  } else if (tipo === 'iban') {
    d.iban = String(entrada.iban ?? '').replace(/\s+/g, '').toUpperCase()
    if (!ibanValido(d.iban)) e.iban = 'El IBAN no es válido: revisa que esté completo'
  } else if (tipo === 'otro') {
    d.numeroCuenta = String(entrada.numeroCuenta ?? '').replace(/\s+/g, '').toUpperCase().slice(0, 40)
    if (d.numeroCuenta.length < 4) e.numeroCuenta = 'Falta el número de cuenta'
    if (!d.swift) e.swift = 'Para otros países hace falta el SWIFT/BIC del banco'
  }

  return Object.keys(e).length ? { ok: false, errores: e } : { ok: true, datos: d }
}

/** Las 4 últimas cifras de la cuenta, para enseñarla sin enseñarla */
export function cuentaResumida(d: DatosDePago): string {
  const n = d.iban ?? d.clabe ?? d.numeroCuenta ?? ''
  return n ? `…${n.slice(-4)}` : ''
}

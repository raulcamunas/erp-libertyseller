/**
 * RECOGIDA DE UPS (22 dic 2026, Raúl: «pon en el ERP el link de UPS, que copie y pegue la tabla de Amazon y que el ERP me devuelva todos los
 * datos para copiar y pegar; y en la ficha, los datos del cliente»).
 *
 * El envío con transportista asociado (UPS) se crea en Seller Central. Después hay que pedir a UPS que pase a recogerlo, en
 * https://wwwapps.ups.com/apps/pickup/request?loc=es_ES, un formulario sin API que se rellena a mano. Aquí:
 *
 *   leerTablaDeAmazon(texto)   la tabla «Números de seguimiento» de Seller Central, copiada desde el «1» de la primera caja hasta la última
 *                              dimensión, tal cual sale al pegarla (tabuladores, y el «Confirmado» en su propia línea por el icono)
 *   tandasDeRecogida(cajas)    UPS admite 30 paquetes y 30 números de seguimiento por recogida: si hay más, en tandas de 30
 *   limpiarDatosRecogida(x)    lo que se guarda en la ficha del cliente, con los límites de caracteres del formulario de UPS
 *   horaUps('18:00')           «6:00 PM»: el formulario pide la hora en desplegables de 12 h con AM/PM
 *
 * Puro: sin red ni base. Pruebas en recogida-ups.prueba.ts.
 */

export const URL_RECOGIDA_UPS = 'https://wwwapps.ups.com/apps/pickup/request?loc=es_ES'

/** UPS no deja más por recogida (el desplegable de paquetes llega a 30 y el cuadro de números de seguimiento también) */
export const MAX_PAQUETES_UPS = 30

/** Por encima, el formulario pregunta «¿Algún artículo pesa más de 32 kg?» */
export const KG_PESADO_UPS = 32

/** Los `maxlength` de cada campo del formulario de UPS (leídos de la página el 22 dic 2026). Lo que pase de ahí, UPS lo corta */
export const LIMITES_UPS = {
  empresa: 27,
  contacto: 22,
  direccion1: 73,
  direccion2: 8,
  direccion3: 3,
  otrosDatos: 50,
  ciudad: 30,
  codigoPostal: 10,
  telefono: 15,
  extension: 4,
  referencia: 35,
  instrucciones: 57,
  correo: 50,
} as const

/** UPS deja cinco correos de aviso */
export const MAX_CORREOS_UPS = 5

/** Las opciones de «Punto de recogida preferido» del formulario (se puede escribir otra) */
export const PUNTOS_DE_RECOGIDA_UPS = ['Puerta principal', 'Puerta trasera', 'Puerta lateral', 'Envío', 'Recibir', 'Recepción', 'Oficina'] as const

/* ------------------------------------------------------------------ */
/* La tabla de Amazon                                                  */
/* ------------------------------------------------------------------ */

export interface CajaUps {
  /** El «N.º de caja» de Amazon (si no viene, su posición) */
  numero: number
  /** «FBA15N4M89Q4U000001» */
  etiqueta: string | null
  /** «1ZK4574F6866595372» */
  seguimiento: string
  pesoKg: number | null
  /** «36 x 60 x 60» */
  medidas: string | null
}

export interface TablaUps {
  cajas: CajaUps[]
  /** Los números de envío de Amazon («FBA15N4M89Q4»), sacados de las etiquetas de caja */
  envios: string[]
  /** Números de seguimiento que venían repetidos (se cuentan una vez) */
  repetidos: number
}

const SEGUIMIENTO = /^1Z[0-9A-Z]{16}$/
const ETIQUETA = /^FBA[0-9A-Z]{6,14}U\d{6}$/
const NUMERO = /^\d{1,4}(?:[.,]\d{1,3})?$/
const ENTERO = /^\d{1,4}$/
const MEDIDAS = /^\d+(?:[.,]\d+)?x\d+(?:[.,]\d+)?x\d+(?:[.,]\d+)?$/

const aNumero = (s: string) => Number(s.replace(',', '.'))

/**
 * Lee la tabla tal y como se pega. Cada caja se ancla en su número de seguimiento (lo único que no puede faltar): la etiqueta y el n.º de
 * caja van justo antes; el peso es el primer número después (pasado el estado, «Confirmado»), y las medidas, el «36 x 60 x 60» que sigue.
 * Un número pegado a la etiqueta de la caja siguiente es su n.º de caja, no un peso: así una caja sin peso no se queda con el de la otra.
 */
export function leerTablaDeAmazon(texto: string): TablaUps {
  const limpio = (texto ?? '')
    .replace(/\u00a0/g, ' ')
    // «36 x 60 x 60» en una sola pieza, para que no se lea como tres números sueltos
    .replace(/(\d+(?:[.,]\d+)?)\s*[x×X*]\s*(\d+(?:[.,]\d+)?)\s*[x×X*]\s*(\d+(?:[.,]\d+)?)/g, '$1x$2x$3')
  const piezas = limpio.split(/\s+/).filter(Boolean)
  const esSeg = (p: string | undefined) => !!p && SEGUIMIENTO.test(p.toUpperCase())
  const esEtq = (p: string | undefined) => !!p && ETIQUETA.test(p.toUpperCase())

  const cajas: CajaUps[] = []
  const vistos = new Set<string>()
  let repetidos = 0

  piezas.forEach((p, i) => {
    if (!esSeg(p)) return
    const seguimiento = p.toUpperCase()
    if (vistos.has(seguimiento)) {
      repetidos++
      return
    }
    vistos.add(seguimiento)

    // Hacia atrás: la etiqueta de caja y, antes, el n.º de caja
    let etiqueta: string | null = null
    let numero: number | null = null
    let j = i - 1
    if (esEtq(piezas[j])) {
      etiqueta = piezas[j].toUpperCase()
      j--
    }
    if (j >= 0 && ENTERO.test(piezas[j])) numero = Number(piezas[j])

    // Hacia delante, hasta la caja siguiente: el peso y las medidas
    let pesoKg: number | null = null
    let medidas: string | null = null
    for (let k = i + 1; k < piezas.length; k++) {
      const q = piezas[k]
      if (esSeg(q) || esEtq(q)) break
      if (MEDIDAS.test(q)) {
        if (medidas === null) medidas = q.split('x').join(' x ')
        break
      }
      if (NUMERO.test(q)) {
        // El n.º de la caja siguiente va pegado a su etiqueta o a su seguimiento
        if (esEtq(piezas[k + 1]) || esSeg(piezas[k + 1])) break
        if (pesoKg === null) pesoKg = aNumero(q)
      }
    }

    cajas.push({ numero: numero ?? cajas.length + 1, etiqueta, seguimiento, pesoKg: pesoKg !== null && pesoKg > 0 ? pesoKg : null, medidas })
  })

  const envios = Array.from(new Set(cajas.map((c) => c.etiqueta?.replace(/U\d{6}$/, '') ?? '').filter(Boolean)))
  return { cajas, envios, repetidos }
}

/* ------------------------------------------------------------------ */
/* Lo que se pega en UPS                                               */
/* ------------------------------------------------------------------ */

export interface TandaUps {
  /** 1, 2… */
  indice: number
  cajas: CajaUps[]
  /** «1ZK…,1ZK…»: sin espacios y separados por comas, como pide el cuadro de UPS */
  seguimientos: string
  paquetes: number
  /** La suma, redondeada hacia arriba (el campo de UPS es un número de kilos; mejor pasarse que quedarse corto) */
  pesoTotalKg: number
  /** Si alguna suma llevaba decimales (para decir que se ha redondeado) */
  redondeado: boolean
  /** Cajas sin peso: el total no las cuenta */
  sinPeso: number[]
  /** «¿Algún artículo pesa más de 32 kg?» */
  hayPesadas: boolean
}

export function tandasDeRecogida(cajas: CajaUps[]): TandaUps[] {
  const tandas: TandaUps[] = []
  for (let i = 0; i < cajas.length; i += MAX_PAQUETES_UPS) {
    const trozo = cajas.slice(i, i + MAX_PAQUETES_UPS)
    const suma = trozo.reduce((s, c) => s + (c.pesoKg ?? 0), 0)
    const exacto = Math.round(suma * 1000) / 1000
    tandas.push({
      indice: tandas.length + 1,
      cajas: trozo,
      seguimientos: trozo.map((c) => c.seguimiento).join(','),
      paquetes: trozo.length,
      pesoTotalKg: Math.ceil(exacto),
      redondeado: !Number.isInteger(exacto),
      sinPeso: trozo.filter((c) => c.pesoKg === null).map((c) => c.numero),
      hayPesadas: trozo.some((c) => (c.pesoKg ?? 0) > KG_PESADO_UPS),
    })
  }
  return tandas
}

/** La referencia de la recogida: el número del envío de Amazon (o los de varios, si se pegaron juntos), dentro de los 35 caracteres */
export function referenciaDeRecogida(envios: string[]): string {
  return envios.join(' ').slice(0, LIMITES_UPS.referencia).trim()
}

/** '18:05' → '6:05 PM'; '09:00' → '9:00 AM'; '00:30' → '12:30 AM'. Vacío si no es una hora */
export function horaUps(hhmm: string | null | undefined): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm ?? '').trim())
  if (!m) return ''
  const h = Number(m[1])
  const min = Number(m[2])
  if (h > 23 || min > 59) return ''
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}

/* ------------------------------------------------------------------ */
/* Los datos del cliente (ficha)                                       */
/* ------------------------------------------------------------------ */

export interface DatosRecogidaUps {
  empresa: string
  contacto: string
  direccion1: string
  direccion2: string
  direccion3: string
  otrosDatos: string
  ciudad: string
  codigoPostal: string
  telefono: string
  extension: string
  domicilioParticular: boolean
  /** 'HH:MM', 24 h: desde cuándo está listo el paquete */
  horaLista: string
  /** 'HH:MM', 24 h: la última hora a la que pueden pasar */
  horaCierre: string
  puntoRecogida: string
  instrucciones: string
  /** Hasta cinco, separados por comas */
  correos: string
}

export const RECOGIDA_VACIA: DatosRecogidaUps = {
  empresa: '',
  contacto: '',
  direccion1: '',
  direccion2: '',
  direccion3: '',
  otrosDatos: '',
  ciudad: '',
  codigoPostal: '',
  telefono: '',
  extension: '',
  domicilioParticular: false,
  horaLista: '',
  horaCierre: '',
  puntoRecogida: '',
  instrucciones: '',
  correos: '',
}

/** Los correos de aviso, uno a uno */
export function correosDe(texto: string | null | undefined): string[] {
  return (texto ?? '')
    .split(/[\s,;]+/)
    .map((c) => c.trim())
    .filter(Boolean)
}

const CORREO = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

const OBLIGATORIOS: Array<[keyof DatosRecogidaUps, string]> = [
  ['empresa', 'la empresa o el nombre'],
  ['direccion1', 'la dirección'],
  ['ciudad', 'la ciudad'],
  ['codigoPostal', 'el código postal'],
  ['telefono', 'el teléfono'],
]

/** Lo que llega del formulario de la ficha, limpio y dentro de los límites de UPS. O qué falta */
export function limpiarDatosRecogida(x: unknown): { ok: true; datos: DatosRecogidaUps } | { ok: false; error: string } {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
  const txt = (k: keyof typeof LIMITES_UPS | 'puntoRecogida' | 'horaLista' | 'horaCierre' | 'correos', max = 200) =>
    (typeof o[k] === 'string' ? (o[k] as string) : '').replace(/\s+/g, ' ').trim().slice(0, max)

  const datos: DatosRecogidaUps = {
    empresa: txt('empresa', LIMITES_UPS.empresa),
    contacto: txt('contacto', LIMITES_UPS.contacto),
    direccion1: txt('direccion1', LIMITES_UPS.direccion1),
    direccion2: txt('direccion2', LIMITES_UPS.direccion2),
    direccion3: txt('direccion3', LIMITES_UPS.direccion3),
    otrosDatos: txt('otrosDatos', LIMITES_UPS.otrosDatos),
    ciudad: txt('ciudad', LIMITES_UPS.ciudad),
    codigoPostal: txt('codigoPostal', LIMITES_UPS.codigoPostal).toUpperCase(),
    // Los espacios y guiones de copiarlo de una ficha fuera: en UPS caben 15
    telefono: txt('telefono', 40).replace(/[\s.()-]/g, '').slice(0, LIMITES_UPS.telefono),
    extension: txt('extension', LIMITES_UPS.extension).replace(/\D/g, ''),
    domicilioParticular: o.domicilioParticular === true,
    horaLista: txt('horaLista', 5),
    horaCierre: txt('horaCierre', 5),
    puntoRecogida: txt('puntoRecogida', 40),
    instrucciones: txt('instrucciones', LIMITES_UPS.instrucciones),
    correos: '',
  }

  for (const [k, nombre] of OBLIGATORIOS) if (!datos[k]) return { ok: false, error: `Falta ${nombre}: UPS no deja pedir la recogida sin él` }
  if (!/^\+?\d{6,15}$/.test(datos.telefono)) return { ok: false, error: 'El teléfono solo puede llevar números (y un + delante)' }
  if (datos.horaLista && !HORA.test(datos.horaLista)) return { ok: false, error: 'La hora a la que está listo no es una hora' }
  if (datos.horaCierre && !HORA.test(datos.horaCierre)) return { ok: false, error: 'La última hora de recogida no es una hora' }
  if (datos.horaLista && datos.horaCierre && datos.horaLista >= datos.horaCierre) return { ok: false, error: 'La última hora de recogida tiene que ser después de la hora a la que está listo' }

  const correos = correosDe(typeof o.correos === 'string' ? o.correos : '')
  if (correos.length > MAX_CORREOS_UPS) return { ok: false, error: `UPS deja ${MAX_CORREOS_UPS} correos de aviso como mucho` }
  const malo = correos.find((c) => !CORREO.test(c) || c.length > LIMITES_UPS.correo)
  if (malo) return { ok: false, error: `«${malo}» no parece un correo` }
  datos.correos = correos.join(', ')

  return { ok: true, datos }
}

/** Fila de la base ↔ datos */
export interface FilaRecogidaUps {
  empresa: string | null
  contacto: string | null
  direccion1: string | null
  direccion2: string | null
  direccion3: string | null
  otros_datos: string | null
  ciudad: string | null
  codigo_postal: string | null
  telefono: string | null
  extension: string | null
  domicilio_particular: boolean | null
  hora_lista: string | null
  hora_cierre: string | null
  punto_recogida: string | null
  instrucciones: string | null
  correos: string | null
}

export function datosDeFila(f: FilaRecogidaUps): DatosRecogidaUps {
  return {
    empresa: f.empresa ?? '',
    contacto: f.contacto ?? '',
    direccion1: f.direccion1 ?? '',
    direccion2: f.direccion2 ?? '',
    direccion3: f.direccion3 ?? '',
    otrosDatos: f.otros_datos ?? '',
    ciudad: f.ciudad ?? '',
    codigoPostal: f.codigo_postal ?? '',
    telefono: f.telefono ?? '',
    extension: f.extension ?? '',
    domicilioParticular: f.domicilio_particular === true,
    horaLista: f.hora_lista ?? '',
    horaCierre: f.hora_cierre ?? '',
    puntoRecogida: f.punto_recogida ?? '',
    instrucciones: f.instrucciones ?? '',
    correos: f.correos ?? '',
  }
}

export function filaDeDatos(d: DatosRecogidaUps): FilaRecogidaUps {
  const n = (s: string) => (s ? s : null)
  return {
    empresa: n(d.empresa),
    contacto: n(d.contacto),
    direccion1: n(d.direccion1),
    direccion2: n(d.direccion2),
    direccion3: n(d.direccion3),
    otros_datos: n(d.otrosDatos),
    ciudad: n(d.ciudad),
    codigo_postal: n(d.codigoPostal),
    telefono: n(d.telefono),
    extension: n(d.extension),
    domicilio_particular: d.domicilioParticular,
    hora_lista: n(d.horaLista),
    hora_cierre: n(d.horaCierre),
    punto_recogida: n(d.puntoRecogida),
    instrucciones: n(d.instrucciones),
    correos: n(d.correos),
  }
}

/**
 * La primera vez, lo que ya sabemos del cliente: la dirección «Enviar desde» que se guardó para Amazon (fba_direcciones). Se enseña en el
 * formulario para revisarla, no se guarda sola. Recortada a los límites de UPS (la empresa, 27 caracteres; el contacto, 22).
 */
export function sugerenciaDesdeAmazon(d: { nombre?: string | null; empresa?: string | null; linea1?: string | null; linea2?: string | null; ciudad?: string | null; codigo_postal?: string | null; telefono?: string | null; email?: string | null }): DatosRecogidaUps {
  const corta = (s: string | null | undefined, max: number) => (s ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
  return {
    ...RECOGIDA_VACIA,
    empresa: corta(d.empresa || d.nombre, LIMITES_UPS.empresa),
    contacto: corta(d.nombre, LIMITES_UPS.contacto),
    direccion1: corta([d.linea1, d.linea2].filter(Boolean).join(', '), LIMITES_UPS.direccion1),
    ciudad: corta(d.ciudad, LIMITES_UPS.ciudad),
    codigoPostal: corta(d.codigo_postal, LIMITES_UPS.codigoPostal),
    telefono: corta(d.telefono, 40).replace(/[\s.()-]/g, '').slice(0, LIMITES_UPS.telefono),
    correos: corta(d.email, LIMITES_UPS.correo),
  }
}

import type { EnvioInbound } from './inbound'
import { ESTADOS_DE_ENVIO_YA_SALIDO } from './inbound'

/**
 * QUÉ ENVÍOS DE AMAZON FALTAN POR IMPORTAR — la parte PURA (se comprueba con envios-nuevos.prueba.ts). La que habla con Amazon está en envios-nuevos-servidor.ts.
 *
 * Un envío es «nuevo» si Amazon lo tiene en la cuenta del cliente, ya ha salido, y ninguna remesa del ERP lleva su número. Se queda fuera:
 *   · lo que ya está en el ERP (dos remesas para el mismo envío contarían sus ventas dos veces),
 *   · los borradores y los cancelados (no traen unidades fiables).
 */

export interface EnvioNuevo {
  shipmentId: string
  nombre: string | null
  estado: string
  centro: string | null
  mercadoId: string
  mercadoNombre: string
  /** 'YYYY-MM-DD' leído del nombre del envío, si lo lleva (es la mejor fecha de envío que hay) */
  diaCreacion: string | null
  /** Qué pasa con él: se importa solo, es historial del cliente o hay que mirarlo a mano (ver `destinoDeEnvio`) */
  destino?: DestinoDeEnvio
  /**
   * La propuesta abierta del ERP que es casi seguro este envío (lleva al menos la mitad de sus referencias): creada en el ERP, el envío se
   * hizo en Seller Central y nadie la enlazó. No se importa (saldría dos veces): «Importar pedidos» la enlaza con un botón. Solo lo que enciende el «+N».
   */
  propuesta?: PropuestaQueSeParece
}

export interface PropuestaQueSeParece {
  id: string
  nombre: string
  /** Su fase en el ERP (borrador, encajando, lista…): la que se manda como `desde` al marcarla enviada */
  estado: string
  /** Cuántas referencias del envío lleva la propuesta, de cuántas tiene el envío */
  coinciden: number
  total: number
}

/**
 * LA IMPORTACIÓN AUTOMÁTICA (16 dic 2026, Raúl: «que se importen automáticamente sin darle tú»). El cron `fba-importar` trae solo, cada media
 * hora, los envíos nuevos de cada cliente. No todos:
 *   · 'solo'       lleva fecha en el nombre y es del periodo que el ERP ya sigue: desde la remesa más antigua del cliente o, si no tiene
 *                  ninguna, desde el día que se encendió esto. Se importa solo.
 *   · 'historial'  es de antes: el cliente tiene envíos de hace meses que nunca se trajeron (Farmacia Garrachon, 142). Meterlos de golpe
 *                  cambiaría su stock y su FIFO de un día para otro: se dejan en «Importar pedidos» para quien los quiera, y no encienden el «+N».
 *   · 'a_mano'     no lleva fecha en el nombre (un envío creado a mano con nombre propio): importado solo nacería con la fecha de hoy y sus
 *                  ventas contarían mal (pasó el 11 dic con «ENVIO - BAÑERAS BEBE - 30pcs - 05/05»). Se queda en el «+N» para mirarlo.
 * Y aparte, al importar, el que se parece a una propuesta abierta (`propuestaParecida`) no se importa solo: es casi seguro esa propuesta,
 * creada a mano en Seller Central, y hay que enlazarla para no tenerla dos veces.
 */
export type DestinoDeEnvio = 'solo' | 'historial' | 'a_mano'

/** El día en que se encendió la importación automática */
export const IMPORTAR_SOLO_DESDE = '2026-12-16'

/** Desde qué día se importan solos los envíos de un cliente: su remesa enviada más antigua o, si no tiene ninguna, desde que se encendió */
export function corteDeImportacion(remesaMasAntigua: string | null | undefined): string {
  const r = (remesaMasAntigua ?? '').slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(r) && r < IMPORTAR_SOLO_DESDE ? r : IMPORTAR_SOLO_DESDE
}

export function destinoDeEnvio(e: Pick<EnvioNuevo, 'diaCreacion'>, corte: string): DestinoDeEnvio {
  if (!e.diaCreacion) return 'a_mano'
  return e.diaCreacion >= corte ? 'solo' : 'historial'
}

/** Lo que enciende el «+N»: lo que no es historial (lo que se va a importar solo en la próxima pasada y lo que hay que mirar a mano) */
export const cuentanEnElAviso = (nuevos: ReadonlyArray<Pick<EnvioNuevo, 'destino'>>): number => nuevos.filter((e) => e.destino !== 'historial').length

/** Una propuesta abierta se parece al envío si tiene al menos la mitad de sus referencias. Devuelve su nombre, o null */
export function propuestaParecida(skusDelEnvio: readonly string[], propuestas: ReadonlyArray<{ nombre: string; skus: ReadonlySet<string> }>): string | null {
  return propuestaQueSeParece(skusDelEnvio, propuestas)?.propuesta.nombre ?? null
}

/** La propuesta que más se parece al envío (al menos la mitad de sus referencias), con cuántas coinciden; null si ninguna */
export function propuestaQueSeParece<P extends { skus: ReadonlySet<string> }>(skusDelEnvio: readonly string[], propuestas: readonly P[]): { propuesta: P; coinciden: number; total: number } | null {
  const skus = [...new Set(skusDelEnvio)]
  if (skus.length === 0) return null
  let mejor: { propuesta: P; coinciden: number } | null = null
  for (const p of propuestas) {
    const coinciden = skus.filter((s) => p.skus.has(s)).length
    if (coinciden / skus.length >= 0.5 && (!mejor || coinciden > mejor.coinciden)) mejor = { propuesta: p, coinciden }
  }
  return mejor ? { ...mejor, total: skus.length } : null
}

export const FORMATO_FBA = /^FBA[0-9A-Z]{6,20}$/

/** De lo que dice Amazon, lo que falta por importar. Sin repetidos (el mismo envío puede salir en dos mercados de la cuenta) y los más recientes primero por nombre/día */
export function soloNuevos<T extends Pick<EnvioInbound, 'shipmentId' | 'estado'>>(enAmazon: readonly T[], yaImportados: ReadonlySet<string>): T[] {
  const vistos = new Set<string>()
  const salida: T[] = []
  for (const e of enAmazon) {
    const id = e.shipmentId.trim().toUpperCase()
    if (!FORMATO_FBA.test(id) || vistos.has(id) || yaImportados.has(id)) continue
    if (!ESTADOS_DE_ENVIO_YA_SALIDO.includes(e.estado)) continue
    vistos.add(id)
    salida.push(e)
  }
  return salida
}

/**
 * Un envío por número. En Europa Amazon devuelve LOS MISMOS envíos al preguntar por España y por Italia (la lista es de la
 * cuenta, no del país); antes ganaba la última copia y todo lo de Abril Store entraba como «Italia» (16 dic 2026). Se queda
 * el de `preferido` (España: allí se dan de alta los envíos de Europa) y, si no está, el primero que llegó.
 */
export function unEnvioPorNumero<T extends Pick<EnvioNuevo, 'shipmentId' | 'mercadoId'>>(lista: readonly T[], preferido: string): T[] {
  const porNumero = new Map<string, T>()
  for (const e of lista) {
    const ya = porNumero.get(e.shipmentId)
    if (!ya || (e.mercadoId === preferido && ya.mercadoId !== preferido)) porNumero.set(e.shipmentId, e)
  }
  return [...porNumero.values()]
}

/** Más recientes primero: por el día del nombre y, a igualdad, por el número (los FBA nuevos «crecen») */
export function ordenarNuevos<T extends Pick<EnvioNuevo, 'diaCreacion' | 'shipmentId'>>(lista: readonly T[]): T[] {
  return [...lista].sort((a, b) => (b.diaCreacion ?? '').localeCompare(a.diaCreacion ?? '') || b.shipmentId.localeCompare(a.shipmentId))
}

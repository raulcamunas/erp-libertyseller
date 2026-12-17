/**
 * EL PULSO DE LAS PROPUESTAS DE UN CLIENTE: ¿HA CAMBIADO ALGO QUE YO NO HE HECHO? PURO (se prueba en pulso.prueba.ts).
 * ==================================================================================================================
 * Raúl (17 dic 2026): «que se actualice solo en cada paso de remesas al cliente… ahora hay que refrescar cada vez que pasa eso».
 *
 * La pantalla de Pedidos pregunta cada pocos segundos por el ÚLTIMO apunte del historial (fba_remesa_historial, migración 309) de los envíos
 * en curso del cliente que no haya hecho quien mira. Todo lo que cambia un envío deja ahí su apunte —el cliente desde su enlace o su usuario,
 * un compañero, el sistema— y los guardados automáticos actualizan su fila (hora y `veces`), así que la firma cambia también a cada guardado
 * del cliente. Si cambia, la pantalla se relee. Por qué así y no con Realtime: la Agenda aprendió que un aviso de Realtime perdido no vuelve
 * (pestaña dormida, red cortada), la 265 sacó tablas de Realtime por el disco, y esto son dos lecturas pequeñas con índice (remesa_id, at).
 */

export const ESTADOS_EN_CURSO = ['borrador', 'aprobada', 'encajando', 'lista'] as const

/** Lo que no cambia nada que se vea en Pedidos: ni se relee ni se avisa */
export const ACCIONES_QUE_NO_CUENTAN = ['enlace_abierto'] as const

export interface ApunteDelPulso {
  id: string
  at: string
  veces: number | null
}

export function firmaDelPulso(a: ApunteDelPulso | null): string {
  return a ? `${a.id}:${a.at}:${a.veces ?? 1}` : 'nada'
}

/** Los guardados que se repiten a cada tecla: como mucho un aviso cada tanto por envío */
const AUTOGUARDADOS = new Set(['cajas', 'propuesta_cliente'])
/** Lo que se relee pero no merece un aviso en pantalla (descargas, el enlace) */
const SIN_AVISO = new Set(['etiquetas', 'manifiesto', 'embalaje', 'enlace_creado', 'enlace_revocado', 'enlace_abierto'])
export const AUTOGUARDADO_CADA_MS = 5 * 60_000

/**
 * ¿Se cuenta en pantalla («Solter: aceptó la propuesta»)? Los hitos siempre; los guardados automáticos, una vez cada 5 minutos por envío y
 * acción (`vistos` guarda cuándo se contó cada uno y se actualiza aquí); las descargas, nunca.
 */
export function tocaContarlo(c: { remesaId: string; accion: string }, vistos: Map<string, number>, ahoraMs: number): boolean {
  if (SIN_AVISO.has(c.accion)) return false
  if (!AUTOGUARDADOS.has(c.accion)) return true
  const clave = `${c.remesaId}:${c.accion}`
  const antes = vistos.get(clave)
  if (antes !== undefined && ahoraMs - antes < AUTOGUARDADO_CADA_MS) return false
  vistos.set(clave, ahoraMs)
  return true
}

/**
 * Al abrir la pantalla, la primera firma es la referencia y no relee nada. Salvo que el último cambio sea de hace muy poco: lo que pinta la
 * página puede venir de la caché del navegador de Next (hasta 30 s) y ese cambio no estaría. Entonces se relee una vez, sin contarlo.
 */
export function esReciente(at: string, ahoraMs: number, margenMs = 90_000): boolean {
  const t = Date.parse(at)
  return Number.isFinite(t) && ahoraMs - t < margenMs
}

/** Tras `fallos` lecturas fallidas seguidas, cuántas vueltas se salta (1, 2, 4, 8, como mucho 10): un servidor caído no recibe una cada 12 s */
export function vueltasQueSaltar(fallos: number): number {
  return fallos <= 0 ? 0 : Math.min(10, 2 ** (fallos - 1))
}

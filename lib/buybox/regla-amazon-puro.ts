/**
 * BUY BOX · EL PRECIO AUTOMÁTICO DE AMAZON («Automatizar precios»), LA PARTE PURA. Sirve al servidor y a la pantalla.
 *
 * Amazon dice por API en qué regla de «Automatizar precios» está cada oferta (el atributo `automated_pricing_merchandising_rule_plan`
 * de `purchasable_offer`). Si un producto está en una regla de Amazon y en el dinámico del motor, los dos mueven el precio y se pisan.
 * Por eso: se lee la regla de cada producto, el motor no escribe en los que la tienen, y el botón «Pasar al motor» se la quita, espera a
 * que Amazon confirme que ya no está y entonces enciende el dinámico.
 *
 *   · nombreRegla()     el rule_id de Amazon («328182282407-COMPETITIVE_BUYBOX») en palabras.
 *   · pasoPendiente()   qué hacer con un producto al que se le pidió quitar la regla: confirmar, esperar, reenviar o rendirse.
 */

/** Cada cuánto se vuelve a leer la regla de un producto (alguien puede volver a meterlo en Seller Central) */
export const REGLA_RELEER_MS = 24 * 3_600_000
/** Quitar la regla: reenviarla si Amazon no la ha quitado en 10 min (una vez), y rendirse a los 45 */
export const QUITAR_REGLA = { reenviarTrasMs: 10 * 60_000, rendirseTrasMs: 45 * 60_000, maxIntentos: 2 } as const

/** El tipo de regla que va detrás del número de cuenta en el rule_id («…-COMPETITIVE_BUYBOX») */
export function tipoRegla(id: string | null | undefined): string | null {
  if (!id) return null
  const m = /-([A-Z][A-Z0-9_]+)$/.exec(id.trim())
  return m ? m[1] : null
}

/** El rule_id en palabras, para la pantalla */
export function nombreRegla(id: string | null | undefined): string {
  const tipo = tipoRegla(id)
  if (!tipo) return id ? 'Una regla propia de Automatizar precios' : 'Ninguna'
  if (/BUY_?BOX/.test(tipo)) return 'Precio competitivo con la Buy Box'
  if (/LOWEST/.test(tipo)) return 'Precio más bajo'
  if (/EXTERNAL/.test(tipo)) return 'Precio competitivo externo'
  if (/SALES/.test(tipo)) return 'Precio según ventas'
  if (/CROSS_?BORDER|GLOBAL|INTERNATIONAL/.test(tipo)) return 'Precio internacional (sigue a otro país)'
  return `Regla de Amazon (${tipo.toLowerCase().replace(/_/g, ' ')})`
}

export type PasoPendiente =
  | { tipo: 'confirmado' }
  | { tipo: 'esperar' }
  | { tipo: 'reenviar' }
  | { tipo: 'rendirse'; motivo: string }

/**
 * Qué hacer con un producto al que se pidió a Amazon quitar su regla.
 * `regla`: lo que dice la lectura de ahora. null = Amazon ya no lo tiene en ninguna regla; undefined = no se ha podido leer.
 */
export function pasoPendiente(p: { desde: number; intentos: number }, regla: string | null | undefined, ahora: number): PasoPendiente {
  if (regla === null) return { tipo: 'confirmado' }
  const pasado = ahora - p.desde
  if (pasado >= QUITAR_REGLA.rendirseTrasMs) {
    return {
      tipo: 'rendirse',
      motivo: regla === undefined
        ? `Amazon no ha devuelto este producto en ${Math.round(pasado / 60_000)} min: no se ha podido comprobar que su precio automático esté quitado`
        : `Amazon sigue teniéndolo en su precio automático después de ${Math.round(pasado / 60_000)} min`,
    }
  }
  if (regla !== undefined && p.intentos < QUITAR_REGLA.maxIntentos && pasado >= QUITAR_REGLA.reenviarTrasMs * p.intentos) return { tipo: 'reenviar' }
  return { tipo: 'esperar' }
}

/** Una lectura de la regla vale si es de las últimas 24 h (más vieja, «sin leer») */
export function reglaVigente(regla: string | null | undefined, leidaAt: string | null | undefined, ahora = Date.now()): string | null | undefined {
  if (!leidaAt) return undefined
  const t = Date.parse(leidaAt)
  if (!Number.isFinite(t) || ahora - t > 2 * REGLA_RELEER_MS) return undefined
  return regla ?? null
}

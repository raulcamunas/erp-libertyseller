/**
 * ¿ESTÁ TERMINADO UN ENVÍO? Lo puro (se comprueba con fin-de-envio.prueba.ts).
 *
 * 16 dic 2026, Raúl: «envíos que se quedan atrasados de hace mucho tiempo: habría que darles salida para que no aparezcan ahí, porque se quedan
 * en el limbo». Hasta hoy un envío seguía «vivo» mientras al reparto FIFO le quedara UNA unidad, y había 29 envíos cerrados con un 10 % o menos
 * colgando, algunos desde hace un año. Tres casos, mirados uno a uno en los datos reales:
 *
 *   · 'inservibles'   solo quedan unidades que no se pueden vender: devoluciones que volvieron rotas (DEFECTIVE, CUSTOMER_DAMAGED…). Se
 *                     quedan en el envío más antiguo para siempre, porque Amazon no las vende y casi nunca las retira. Es el caso de Abril:
 *                     «ENVIO - BAÑERAS BEBE - 30pcs - 05/05» con 1 que queda, y 0 vendibles.
 *   · 'sin_stock'     las que quedan son de referencias de las que Amazon ya no tiene NINGUNA (su stock real es 0): la cuenta del libro dice
 *                     que hay y no hay. Da igual de qué envío se pensara que eran.
 *   · 'restos'        quedan muy pocas (como mucho 3, o el 5 % de lo que llegó) y llevan más de 60 días sin venderse una, en un envío que
 *                     llegó hace más de 60 días. Existen, pero ya no son un envío que seguir: son sueltas.
 *
 * 18 dic 2026, Raúl (ShoesF: «13 envíos vivos» cuando 77 de sus 360 pares estaban en 8 envíos de hace meses): los restos se miran TALLA A
 * TALLA. Un envío de calzado lleva decenas de tallas y las de los extremos se quedan; y una devolución que vuelve y se revende «despertaba» un
 * envío entero. Ahora son restos si queda como mucho el 10 % (o 3) y, o bien el envío lleva 60 días sin vender nada (lo de antes), o bien al
 * menos la mitad de lo que queda está en tallas que llevan 60 días sin venderse en ningún envío o que Amazon ya no tiene.
 *
 * Ninguno toca los números: lo que queda sigue contando en el stock y en la pestaña Almacén. Solo cambia dónde sale el envío: en
 * «Terminados» y no en «Vivos», y en el tablero detrás de «Ver agotados». Y se decide cada vez que se mira: si llegan unidades nuevas, una
 * devolución vendible o una venta, vuelve solo a «Vivos».
 */

export type MotivoDeFin = 'agotado' | 'inservibles' | 'sin_stock' | 'restos'

export interface FinDeEnvio {
  motivo: MotivoDeFin
  /** Lo que sigue en el reparto (las sueltas). 0 si está agotado */
  quedan: number
  /** Una línea para la tarjeta: «Solo quedan 2 inservibles» */
  texto: string
}

/** Días sin venderse una para que unas pocas sean «restos», y días desde que llegó */
export const DIAS_PARADO_RESTOS = 60
/** «Pocas»: como mucho tantas unidades… */
export const RESTOS_MAX_UDS = 3
/** …o esta parte de lo que llegó, si es más (era el 5 % hasta el 18 dic 2026) */
export const RESTOS_MAX_PARTE = 0.1

export interface EnvioParaFin {
  quedan: number
  /** La llegada confirmada o, si no, el envío ('YYYY-MM-DD') */
  cuentaDesde: string
  ventasPorDia: ReadonlyArray<{ fecha: string; vendidas: number }>
  lineas: ReadonlyArray<{ sku: string; enviadas: number; recibidas: number | null; quedan: number; quedanVendibles: number }>
}

const DIA_MS = 86_400_000
const dias = (desde: string, hasta: string): number => Math.round((Date.parse(`${hasta.slice(0, 10)}T00:00:00Z`) - Date.parse(`${desde.slice(0, 10)}T00:00:00Z`)) / DIA_MS)
const plural = (n: number, uno: string, varios: string) => `${n.toLocaleString('es-ES')} ${n === 1 ? uno : varios}`

/**
 * EL ÚLTIMO DÍA QUE SE VENDIÓ CADA TALLA, en cualquier envío: el último día con salida neta positiva de su línea (una devolución resta y no
 * cuenta como venta). Es lo que necesita `finDeEnvio` para mirar los restos talla a talla.
 */
export function ultimaVentaPorTalla(remesas: ReadonlyArray<{ lineas: ReadonlyArray<{ sku: string; porDia?: Readonly<Record<string, number>> }> }>): Map<string, string> {
  const m = new Map<string, string>()
  for (const r of remesas) {
    for (const l of r.lineas) {
      for (const [fecha, n] of Object.entries(l.porDia ?? {})) {
        if (n <= 0) continue
        const antes = m.get(l.sku)
        if (!antes || fecha > antes) m.set(l.sku, fecha)
      }
    }
  }
  return m
}

/**
 * null = sigue vivo. `stockReal(sku)` es lo que Amazon dice que hay ahora (null si no se sabe: entonces no se da por agotado en Amazon).
 * `ultimaVentaDeTalla(sku)` es el último día que se vendió esa talla en cualquier envío (`ultimaVentaPorTalla`; null = nunca). Sin ella, cada
 * talla cuenta con la última venta del envío entero.
 */
export function finDeEnvio(
  r: EnvioParaFin,
  stockReal: (sku: string) => number | null | undefined,
  hoy: string,
  ultimaVentaDeTalla?: (sku: string) => string | null | undefined
): FinDeEnvio | null {
  if (r.quedan <= 0) return { motivo: 'agotado', quedan: 0, texto: 'Agotado' }

  const conResto = r.lineas.filter((l) => l.quedan > 0)
  const vendibles = conResto.reduce((s, l) => s + Math.max(0, l.quedanVendibles), 0)
  // Las vendibles que Amazon de verdad puede tener: las de una referencia con stock real 0 no existen
  const vendiblesQueExisten = conResto.reduce((s, l) => s + (stockReal(l.sku) === 0 ? 0 : Math.max(0, l.quedanVendibles)), 0)

  if (vendibles === 0) return { motivo: 'inservibles', quedan: r.quedan, texto: `Solo ${r.quedan === 1 ? 'queda' : 'quedan'} ${plural(r.quedan, 'inservible', 'inservibles')}` }
  if (vendiblesQueExisten === 0) return { motivo: 'sin_stock', quedan: r.quedan, texto: 'Amazon ya no tiene ninguna' }

  const base = r.lineas.reduce((s, l) => s + Math.max(0, l.recibidas ?? l.enviadas), 0)
  const pocas = vendiblesQueExisten <= Math.max(RESTOS_MAX_UDS, Math.floor(base * RESTOS_MAX_PARTE))
  const ultimaVenta = [...r.ventasPorDia].reverse().find((d) => d.vendidas > 0)?.fecha ?? null
  const llegoHace = dias(r.cuentaDesde, hoy)
  const paradoHace = ultimaVenta ? dias(ultimaVenta, hoy) : llegoHace
  if (!pocas || llegoHace < DIAS_PARADO_RESTOS) return null
  if (paradoHace >= DIAS_PARADO_RESTOS) {
    return { motivo: 'restos', quedan: r.quedan, texto: `${plural(vendiblesQueExisten, 'suelta', 'sueltas')}, sin ventas en ${paradoHace} días` }
  }

  // Talla a talla: lo que queda en tallas paradas (60 días sin venderse en ningún envío; sin venderse nunca, desde que llegó este) o que Amazon
  // ya no tiene. Si es al menos la mitad de lo que queda, el envío ya solo guarda sueltas.
  const ultimaDe = (sku: string): string | null => (ultimaVentaDeTalla ? (ultimaVentaDeTalla(sku) ?? null) : ultimaVenta)
  const enTallasParadas = conResto.reduce((s, l) => {
    const v = Math.max(0, l.quedanVendibles)
    if (stockReal(l.sku) === 0) return s + v
    return dias(ultimaDe(l.sku) ?? r.cuentaDesde, hoy) >= DIAS_PARADO_RESTOS ? s + v : s
  }, 0)
  if (enTallasParadas * 2 >= vendibles) {
    return { motivo: 'restos', quedan: r.quedan, texto: `${plural(vendiblesQueExisten, 'suelta', 'sueltas')} de tallas que no se venden` }
  }
  return null
}

/** ¿Sigue vivo? Lo que decide «Vivos» y «Terminados» */
export const sigueVivo = (r: EnvioParaFin, stockReal: (sku: string) => number | null | undefined, hoy: string): boolean => finDeEnvio(r, stockReal, hoy) === null

/* ------------------------------------------------------------------ */
/* Las tallas paradas de un envío (solo agencia, 18 dic 2026)          */
/* ------------------------------------------------------------------ */

export interface TallaParada {
  sku: string
  /** Vendibles de esta talla que siguen en este envío */
  quedan: number
  /** La última venta de la talla en cualquier envío ('YYYY-MM-DD'), o null si no se ha vendido nunca */
  ultimaVenta: string | null
  /** Días sin venderse (desde la última venta o, si nunca, desde que llegó este envío). null = Amazon ya no tiene ninguna */
  diasParada: number | null
}

/**
 * LO QUE QUEDA DE UN ENVÍO EN TALLAS QUE NO SE VENDEN: las referencias con vendibles que llevan DIAS_PARADO_RESTOS días sin venderse en ningún envío (o,
 * sin venderse nunca, desde que llegó este) o que Amazon ya no tiene. La misma cuenta que usa finDeEnvio para los «restos», línea a línea, para decidir
 * qué bajar de precio o retirar. Sin la última venta por talla, no dice nada (una talla no se puede juzgar con las ventas del envío entero).
 */
export function tallasParadas(
  r: Pick<EnvioParaFin, 'cuentaDesde' | 'lineas'>,
  stockReal: (sku: string) => number | null | undefined,
  hoy: string,
  ultimaVentaDeTalla: (sku: string) => string | null | undefined
): { unidades: number; lineas: TallaParada[] } {
  const lineas: TallaParada[] = []
  if (dias(r.cuentaDesde, hoy) < DIAS_PARADO_RESTOS) return { unidades: 0, lineas }
  for (const l of r.lineas) {
    const v = Math.max(0, l.quedanVendibles)
    if (v === 0) continue
    const ultima = ultimaVentaDeTalla(l.sku) ?? null
    if (stockReal(l.sku) === 0) {
      lineas.push({ sku: l.sku, quedan: v, ultimaVenta: ultima, diasParada: null })
      continue
    }
    const d = dias(ultima ?? r.cuentaDesde, hoy)
    if (d >= DIAS_PARADO_RESTOS) lineas.push({ sku: l.sku, quedan: v, ultimaVenta: ultima, diasParada: d })
  }
  lineas.sort((a, b) => b.quedan - a.quedan || (b.diasParada ?? 9999) - (a.diasParada ?? 9999))
  return { unidades: lineas.reduce((s, l) => s + l.quedan, 0), lineas }
}

/**
 * AMAZON ADS · LOS AVISOS DE UNA CUENTA (Marketing Test). PURO: de los datos a la lista de avisos, cada uno con su gravedad y una frase. Lo que lee y junta los datos está en avisos.ts.
 *
 *   · Amazon dice que algo va mal con la CUENTA (fallo de pago, sin saldo, suspendida, rechazada): grave, afecta a todo.
 *   · Una campaña activa SE HA QUEDADO SIN PRESUPUESTO hoy: deja de salir el resto del día.
 *   · Una campaña activa está INCOMPLETA (sin anuncio o sin segmentación): no sale.
 *   · Una campaña activa GASTA SIN VENDER: en los últimos 7 días, gasto ≥ el umbral y ni una venta.
 *   · Un producto anunciado SIN STOCK: tiene campañas activas y no se puede vender (el anuncio deja de salir o, peor, se paga por clics que no compran).
 *   · Un ANUNCIO SUSPENDIDO POR AMAZON (sus políticas): el producto no sale en sus campañas y la campaña no lo dice (su estado sigue «activa»). Solo se ve en el
 *     anuncio (`extendedData.servingStatus` = AD_POLICING_SUSPENDED). Se pidió el 7 dic 2026 tras pasar 2 semanas sin enterarnos de uno. Además de la barra,
 *     va a la campana (anuncios-suspendidos.ts).
 */

export type GravedadDeAviso = 'grave' | 'atencion' | 'info'

export interface Aviso {
  tipo: 'cuenta' | 'sin-presupuesto' | 'incompleta' | 'gasto-sin-ventas' | 'sin-stock' | 'anuncio-suspendido'
  gravedad: GravedadDeAviso
  titulo: string
  detalle: string
  campaignId?: string
  asin?: string
}

const PROBLEMAS_DE_CUENTA: Record<string, string> = {
  ADVERTISER_PAYMENT_FAILURE: 'Amazon no ha podido cobrar la publicidad (fallo en el método de pago)',
  ACCOUNT_OUT_OF_BUDGET: 'La cuenta se ha quedado sin presupuesto',
  ADVERTISER_OUT_OF_BUDGET: 'La cuenta se ha quedado sin presupuesto',
  ADVERTISER_EXCEED_SPENDS_LIMIT: 'La cuenta ha superado su límite de gasto',
  ADVERTISER_POLICING_SUSPENDED: 'Amazon ha suspendido la publicidad de la cuenta',
  ADVERTISER_POLICING_PENDING_REVIEW: 'Amazon está revisando la cuenta de publicidad',
  REJECTED: 'Amazon ha rechazado la campaña',
}

export interface CampanaParaAvisos {
  campaignId: string
  nombre: string
  estado: string
  servicio: string | null
  presupuesto: number | null
  gasto7: number
  ventas7: number
}

export interface ProductoParaAvisos {
  asin: string
  nombre: string
  campanasActivas: number
  /** Unidades vendibles ahora (FBA o propias). null = no se sabe */
  stock: number | null
}

/** Un anuncio de Products (product ad) ACTIVO, con su estado de servicio */
export interface AnuncioParaAvisos {
  campaignId: string
  asin: string
  /** `extendedData.servingStatus`: AD_STATUS_LIVE, AD_POLICING_SUSPENDED… null = no viene */
  servicio: string | null
}

/** Un producto con su anuncio suspendido por Amazon en alguna de sus campañas activas */
export interface ProductoSuspendido {
  asin: string
  nombre: string
  /** Las campañas activas donde su anuncio está suspendido (la primera es la que abre «Ver») */
  campanasSuspendidas: string[]
  /** Todas las campañas activas con un anuncio activo de ese ASIN */
  campanasConAnuncio: number
}

/** Los estados de servicio de un anuncio que quieren decir «Amazon lo ha suspendido por sus políticas» */
const ANUNCIO_SUSPENDIDO: ReadonlySet<string> = new Set(['AD_POLICING_SUSPENDED'])

/** El nombre del producto que va en el nombre de la campaña («ASIN | SKU | Nombre | TIPO»), para cuando no está en Marketing Test */
function nombreEnCampana(nombreCampana: string): string | null {
  const partes = nombreCampana.split('|').map((x) => x.trim())
  return partes.length >= 4 && partes[2] ? partes[2] : null
}

/**
 * PURO. Los productos con el anuncio suspendido, de los anuncios activos de la cuenta. Solo cuentan las campañas ACTIVAS (una pausada no sale de todas formas).
 * `nombres`: ASIN (en mayúsculas) → nombre corto en Marketing Test; sin él, el del nombre de la campaña; sin él, el ASIN.
 */
export function suspendidosDe(anuncios: readonly AnuncioParaAvisos[], campanas: readonly Pick<CampanaParaAvisos, 'campaignId' | 'nombre' | 'estado'>[], nombres: ReadonlyMap<string, string>): ProductoSuspendido[] {
  const activas = new Map(campanas.filter((c) => c.estado === 'ENABLED').map((c) => [c.campaignId, c.nombre] as const))
  const porAsin = new Map<string, { con: Set<string>; suspendidas: Set<string>; nombreCampana: string | null }>()
  for (const a of anuncios) {
    const asin = a.asin.trim().toUpperCase()
    const nombreCampana = activas.get(a.campaignId)
    if (!asin || nombreCampana == null) continue
    const x = porAsin.get(asin) ?? { con: new Set<string>(), suspendidas: new Set<string>(), nombreCampana: null }
    x.con.add(a.campaignId)
    if (ANUNCIO_SUSPENDIDO.has(a.servicio ?? '')) {
      x.suspendidas.add(a.campaignId)
      x.nombreCampana ??= nombreEnCampana(nombreCampana)
    }
    porAsin.set(asin, x)
  }
  const salida: ProductoSuspendido[] = []
  for (const [asin, x] of porAsin) {
    if (x.suspendidas.size === 0) continue
    salida.push({ asin, nombre: nombres.get(asin) || x.nombreCampana || asin, campanasSuspendidas: [...x.suspendidas], campanasConAnuncio: x.con.size })
  }
  return salida.sort((a, b) => a.asin.localeCompare(b.asin))
}

/** La frase del aviso de un producto suspendido: la misma en la barra y en la campana */
export function detalleDeSuspendido(p: ProductoSuspendido): string {
  const quien = p.nombre === p.asin ? p.asin : `${p.nombre} (${p.asin})`
  const s = p.campanasSuspendidas.length
  const n = p.campanasConAnuncio
  const donde = s >= n ? (n === 1 ? 'no sale en su campaña activa' : `no sale en ninguna de sus ${n} campañas activas`) : `no sale en ${s} de sus ${n} campañas activas`
  return `${quien}: Amazon ha suspendido su anuncio por sus políticas y ${donde}. El motivo está en la consola de Amazon Ads, en la campaña → Anuncios.`
}

const euros = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/**
 * `opciones.anuncios`: los anuncios activos con su estado de servicio, para el aviso de anuncio suspendido. null o sin pasar = no se han podido leer (ese aviso no sale; los demás sí).
 * `opciones.nombres`: ASIN → nombre corto del producto en Marketing Test.
 */
export function avisosDe(campanas: readonly CampanaParaAvisos[], productos: readonly ProductoParaAvisos[], opciones: { gastoSinVentas: number; anuncios?: readonly AnuncioParaAvisos[] | null; nombres?: ReadonlyMap<string, string> }): Aviso[] {
  const avisos: Aviso[] = []
  const deCuenta = new Set<string>()
  for (const c of campanas) {
    if (c.estado !== 'ENABLED') continue
    const s = c.servicio ?? ''
    if (PROBLEMAS_DE_CUENTA[s] && !deCuenta.has(s)) {
      deCuenta.add(s)
      avisos.push({ tipo: 'cuenta', gravedad: 'grave', titulo: PROBLEMAS_DE_CUENTA[s], detalle: 'Afecta a todas las campañas de la cuenta: hay que mirarlo en la consola de Amazon Ads.' })
      continue
    }
    if (s === 'CAMPAIGN_OUT_OF_BUDGET') avisos.push({ tipo: 'sin-presupuesto', gravedad: 'atencion', titulo: 'Sin presupuesto hoy', detalle: `${c.nombre}: ha gastado sus ${c.presupuesto == null ? '' : euros(c.presupuesto) + ' '}diarios y no sale lo que queda de día.`, campaignId: c.campaignId })
    else if (s === 'CAMPAIGN_INCOMPLETE') avisos.push({ tipo: 'incompleta', gravedad: 'atencion', titulo: 'Campaña incompleta', detalle: `${c.nombre}: está activa pero no sale (le falta un anuncio o una segmentación).`, campaignId: c.campaignId })
    if (c.gasto7 >= opciones.gastoSinVentas && c.ventas7 === 0) avisos.push({ tipo: 'gasto-sin-ventas', gravedad: 'atencion', titulo: 'Gasta sin vender', detalle: `${c.nombre}: ${euros(c.gasto7)} en los últimos 7 días y ninguna venta.`, campaignId: c.campaignId })
  }
  for (const p of productos) {
    if (p.campanasActivas > 0 && p.stock === 0) avisos.push({ tipo: 'sin-stock', gravedad: 'grave', titulo: 'Anunciado sin stock', detalle: `${p.nombre} (${p.asin}) tiene ${p.campanasActivas} ${p.campanasActivas === 1 ? 'campaña activa' : 'campañas activas'} y 0 unidades a la venta: se paga por clics que no pueden comprar.`, asin: p.asin })
  }
  for (const p of opciones.anuncios ? suspendidosDe(opciones.anuncios, campanas, opciones.nombres ?? new Map()) : []) {
    avisos.push({ tipo: 'anuncio-suspendido', gravedad: 'grave', titulo: 'Anuncio suspendido por Amazon', detalle: detalleDeSuspendido(p), campaignId: p.campanasSuspendidas[0], asin: p.asin })
  }
  const peso: Record<GravedadDeAviso, number> = { grave: 0, atencion: 1, info: 2 }
  return avisos.sort((a, b) => peso[a.gravedad] - peso[b.gravedad])
}

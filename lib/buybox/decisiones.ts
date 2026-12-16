/**
 * BUY BOX · PARA DECIDIR. PURO: lo usan la pestaña «Decisiones», los filtros de Productos, Competencia y decisiones.prueba.ts.
 *
 * 8 dic 2026, Raúl: «añade muchas más funciones nuevas que sean buenas para analizar competencia, toma de decisiones y todo eso».
 *
 * Todo sale de las filas que ya tiene la pantalla (FilaBB): no pide nada a Amazon ni a la base, y usa las mismas cuentas que el motor (margenA).
 *
 *   · pasaFiltro()      los filtros de Productos, compartidos con las tarjetas de «Qué hacer ahora» (un solo criterio en toda la app)
 *   · noEsElPrecio()    sin la Buy Box y ya más baratos que el precio de ganar: bajar no la traería (no cuenta como ganable)
 *   · huecoSubida()     con la Buy Box y el rival más barato bastante por encima: hasta dónde se podría subir sin perderla
 *   · cuotaDia()        en cuántas lecturas de hoy ha sido nuestra; enReparto() = Amazon la turna (entre el 20 y el 80 %)
 *   · distanciaPct()    cuánto más caros vamos que quien la tiene, PUESTO EN CASA (precio + envío por los dos lados)
 *   · tramosDistancia() cuántos productos hay a cada distancia de la Buy Box
 *   · curvaMargen()     cuántas Buy Box se podrían ganar con cada margen mínimo (el «¿y si bajo el mínimo?»)
 *   · porRival()        a quién se le pierde más: productos, ganables y margen en juego
 *   · porPais()         la matriz de decisión por país
 *   · acciones()        lo que conviene hacer ahora, por orden de urgencia
 *
 * Los euros se suman en EUROS: cada fila va en la moneda de su país y `porEuro` (unidades de cada moneda por 1 €) la convierte.
 * Sin tipo de cambio de una moneda, sus importes no se suman (se cuentan los productos, pero no su dinero).
 */
import { FOEP_NO_ELEGIBLE, margenA, type Margen } from './motor'
import type { FilaBB } from './tipos-ui'

export type FiltroBB =
  | 'todos' | 'nuestra' | 'otro' | 'ganables' | 'sin_remedio' | 'dinamicos' | 'sin_coste' | 'revisar'
  // Amazon les mueve el precio con «Automatizar precios» (9 dic 2026, migración 381)
  | 'amazon'
  // Para decidir (8 dic 2026)
  | 'hueco' | 'reparto' | 'perdiendo' | 'ganables_apagados' | 'no_es_precio'
  // Los tramos del mapa de «Hoy» que no tenían filtro exacto (16 dic 2026): al pulsar un tramo, Productos cuenta lo mismo que la barra
  | 'mapa_sin_stock' | 'mapa_sin_coste' | 'mapa_sin_precio' | 'sin_ofertas'

export const FILTROS_BASICOS: FiltroBB[] = ['todos', 'nuestra', 'otro', 'ganables', 'sin_remedio', 'dinamicos', 'sin_coste', 'revisar', 'amazon']
export const FILTROS_DECIDIR: FiltroBB[] = ['ganables_apagados', 'hueco', 'reparto', 'perdiendo', 'no_es_precio']
/** Solo se ven en Productos cuando se llega desde el mapa de «Hoy» */
export const FILTROS_MAPA: FiltroBB[] = ['mapa_sin_stock', 'mapa_sin_coste', 'mapa_sin_precio', 'sin_ofertas']
export const TODOS_LOS_FILTROS: FiltroBB[] = [...FILTROS_BASICOS, ...FILTROS_DECIDIR, ...FILTROS_MAPA]
export const esFiltro = (x: unknown): x is FiltroBB => typeof x === 'string' && (TODOS_LOS_FILTROS as string[]).includes(x)

export const TEXTO_FILTRO: Record<FiltroBB, string> = {
  todos: 'Todos',
  nuestra: 'La tenemos',
  otro: 'La tiene otro',
  ganables: 'Ganables con margen',
  sin_remedio: 'Sin remedio',
  dinamicos: 'Dinámicos',
  sin_coste: 'Sin coste',
  revisar: 'Dato raro',
  amazon: 'Precio automático de Amazon',
  ganables_apagados: 'Ganables sin dinámico',
  hueco: 'Puede subir sin perderla',
  reparto: 'Se la reparte',
  perdiendo: 'Con pérdidas',
  no_es_precio: 'No es el precio',
  mapa_sin_stock: 'Perdidas sin stock',
  mapa_sin_coste: 'Perdidas sin coste',
  mapa_sin_precio: 'Sin precio para ganar',
  sin_ofertas: 'Amazon no dice de quién es',
}

type F = FilaBB

export const sinLaBuyBox = (f: Pick<F, 'buybox'>) => f.buybox === 'de_otro' || f.buybox === 'nadie'

/** Medio céntimo: por debajo, dos precios son el mismo */
const MISMO_PRECIO = 0.005

/** «Para ganar» está POR ENCIMA de nuestro precio: ya vamos más baratos, y el motor nunca sube para ganarla (motor.ts) */
const ganarPorEncima = (f: Pick<F, 'precio' | 'precioGanar'>) => f.precio != null && f.precioGanar != null && f.precioGanar > f.precio + MISMO_PRECIO

/**
 * Sin la Buy Box y NO es por precio: o «Para ganar» queda por encima de nuestro precio (p. ej., nadie la tiene y somos ya los más
 * baratos), o la tiene otro y vamos más baratos puestos en casa (el motor no da precio: «Prime, métricas o plazo de entrega»).
 * Bajar no la traería. Antes contaban como «ganables» con el margen de un precio más alto que el nuestro (8 dic 2026: ShoesF 161, ARGI 19,
 * con márgenes de 25–35 €/ud que no existen).
 */
/** Amazon (al pedirle el FOEP) dice que esta oferta no puede ser la destacada a ningún precio */
export const noElegible = (f: { foepEstado?: string | null }) => Boolean(f.foepEstado && FOEP_NO_ELEGIBLE.has(f.foepEstado))

export function noEsElPrecio(f: Pick<F, 'buybox' | 'precio' | 'precioGanar' | 'precioBuybox' | 'envioBuybox' | 'calc' | 'foepEstado'>): boolean {
  if (!sinLaBuyBox(f) || f.precio == null || !(f.precio > 0)) return false
  if (noElegible(f)) return true
  if (f.precioGanar != null) return ganarPorEncima(f)
  if (f.buybox !== 'de_otro') return false
  const d = distanciaPct(f)
  return d != null && d < 0
}

/** Por qué no es el precio: Amazon no devuelve nuestra oferta (precio sacado del listing), nadie la tiene, o la tiene otro más caro */
export type PorQueNoEsPrecio = 'no_elegible' | 'no_aparece' | 'nadie' | 'otro'
export function porQueNoEsPrecio(f: Pick<F, 'buybox' | 'precioOrigen'> & { foepEstado?: string | null }): PorQueNoEsPrecio {
  // Lo dice Amazon: manda sobre lo que se deduce de las ofertas
  if (noElegible(f)) return 'no_elegible'
  if (f.precioOrigen === 'listing') return 'no_aparece'
  return f.buybox === 'nadie' ? 'nadie' : 'otro'
}
/** El texto corto en minúscula para ir detrás de otro («no es el precio · amazon…» no: «Amazon» se queda con mayúscula) */
export const cortoEnLinea = (p: PorQueNoEsPrecio) => { const c = TEXTO_POR_QUE[p].corto; return c.startsWith('Amazon') ? c : c.charAt(0).toLowerCase() + c.slice(1) }
export const TEXTO_POR_QUE: Record<PorQueNoEsPrecio, { corto: string; largo: string }> = {
  no_elegible: {
    corto: 'Amazon dice que no puede ser la destacada',
    largo: 'Al pedirle el precio para ganar (FOEP), Amazon contesta que esta oferta no puede ser la destacada a ningún precio: suele ser una oferta inactiva o sin unidades vendibles, o un producto que no admite Buy Box. Míralo en Seller Central.',
  },
  no_aparece: {
    corto: 'Amazon no enseña nuestra oferta',
    largo: 'Amazon no devuelve nuestra oferta entre las de ese país aunque vamos más baratos (el precio sale del listing): suele ser una oferta inactiva o una plantilla de envío que no llega a ese país. Míralo en Seller Central.',
  },
  nadie: { corto: 'Nadie tiene la Buy Box', largo: 'Amazon no destaca ninguna oferta aunque somos los más baratos: suele ser el precio de referencia de la ficha o la propia ficha.' },
  otro: { corto: 'La tiene otro más caro', largo: 'La tiene otro yendo más caro puesto en casa: gana por Prime, valoraciones o plazo de entrega. Revisa el plazo y la plantilla de envío, o el estudio «Mándalo a FBA».' },
}

/**
 * Con stock, la tiene otro (o nadie) y se gana BAJANDO (o quedándose) a «Para ganar», sin pasar del suelo y con margen positivo.
 * Sin stock no hay oferta que ganar (8 dic 2026: en ShoesF eran 546 de 1.735 y la mitad del dinero «en juego»).
 */
export const esGanable = (f: Pick<F, 'buybox' | 'stock' | 'precio' | 'precioGanar' | 'suelo' | 'margenGanar' | 'foepEstado'>) =>
  f.stock > 0 && sinLaBuyBox(f) && f.precioGanar != null && f.suelo != null && f.precioGanar >= f.suelo && (f.margenGanar ?? -1) > 0 && !ganarPorEncima(f) && !noElegible(f)

/** La tiene otro y para ganarla habría que bajar del suelo */
export const esSinRemedio = (f: Pick<F, 'buybox' | 'precio' | 'precioGanar' | 'suelo' | 'foepEstado'>) =>
  sinLaBuyBox(f) && f.precioGanar != null && f.suelo != null && f.precioGanar < f.suelo && !ganarPorEncima(f) && !noElegible(f)

/** Con stock y un precio de hoy que pierde dinero */
export const conPerdidas = (f: Pick<F, 'stock' | 'precio' | 'margenActual'>) =>
  f.stock > 0 && f.precio != null && f.margenActual != null && f.margenActual < 0

/** El margen de esta fila a cualquier precio, con las mismas cuentas que el motor (IVA del país, comisiones, FBA, tasa digital, envío) */
export function margenDe(f: Pick<F, 'calc' | 'feeRefPct' | 'feeFba' | 'feeFbaSiFba' | 'canal'>, precio: number | null): Margen | null {
  return margenA(
    precio,
    f.calc.costeLocal,
    { refPct: f.feeRefPct, fba: f.feeFba, fbaSiFba: f.feeFbaSiFba, otras: f.calc.otras },
    { ivaPct: f.calc.ivaPct, comisionesConIva: f.calc.comisionesConIva, envioFbm: f.calc.envioFbm, tasaDigital: f.calc.tasaDigital ?? 0 },
    f.canal,
    'actual',
    f.calc.envioCobrado ?? null,
  )
}

/* ------------------------------------------------------------------ */
/* Hueco de subida                                                      */
/* ------------------------------------------------------------------ */

/** Subida mínima para que cuente como hueco: 1 % del precio y al menos 5 céntimos (menos es ruido) */
export const HUECO_MIN_PCT = 1
export const HUECO_MIN_IMPORTE = 0.05

export interface Hueco {
  /** Hasta dónde se puede subir (precio de listing, en la moneda del país) */
  hasta: number
  subida: number
  subidaPct: number
  /** Qué lo limita: el rival más barato, el FOEP de Amazon o nuestro techo */
  limite: 'rival' | 'foep' | 'techo'
  margenAhora: number | null
  margenNuevo: number | null
  /** Lo que se gana de más por unidad, en la moneda del país (null sin coste o sin comisiones) */
  ganancia: number | null
  /** El motor ya lo está subiendo solo (dinámico con una estrategia que sube) */
  yaLoSube: boolean
}

/**
 * Con la Buy Box (no compartida) y el rival más barato por encima: hasta dónde se puede subir sin dejar de ser los más baratos.
 *   · Si Amazon da el FOEP y está por encima, manda el FOEP (Amazon dice que hasta ahí sigue siendo nuestra).
 *   · Si no, el rival más barato menos un céntimo, MENOS NUESTRO ENVÍO: su precio de listing es lo mínimo que paga el comprador por él (su envío
 *     no se sabe y se toma como 0), así que comparar puesto en casa así es prudente.
 *   · Nunca por encima del techo.
 * Sin rivales no hay hueco medible (el motor, en dinámico, ya sube solo hasta el techo).
 */
export function huecoSubida(f: F): Hueco | null {
  if (f.buybox !== 'nuestra' || f.compartida || f.precio == null || !(f.precio > 0)) return null
  const envio = Math.max(0, f.calc.envioCobrado ?? 0)
  let hasta: number | null = null
  let limite: Hueco['limite'] = 'rival'
  if (f.foep != null && f.foep > f.precio) { hasta = f.foep; limite = 'foep' }
  else if (f.precioMinRival != null && f.precioMinRival > 0) hasta = f.precioMinRival - 0.01 - envio
  if (hasta == null) return null
  if (f.techo != null && f.techo > 0 && hasta > f.techo) { hasta = f.techo; limite = 'techo' }
  hasta = Math.floor(hasta * 100 + 1e-6) / 100
  const subida = Math.round((hasta - f.precio) * 100) / 100
  if (!(subida >= HUECO_MIN_IMPORTE) || !((subida / f.precio) * 100 >= HUECO_MIN_PCT)) return null
  const ahora = margenDe(f, f.precio)
  const nuevo = margenDe(f, hasta)
  return {
    hasta, subida, subidaPct: Math.round((subida / f.precio) * 1000) / 10, limite,
    margenAhora: ahora?.importe ?? null, margenNuevo: nuevo?.importe ?? null,
    ganancia: ahora && nuevo ? Math.round((nuevo.importe - ahora.importe) * 100) / 100 : null,
    yaLoSube: f.dinamico && f.estrategia !== 'igualar',
  }
}

/* ------------------------------------------------------------------ */
/* Reparto del día                                                      */
/* ------------------------------------------------------------------ */

export const REPARTO_MIN_LECTURAS = 4
export const REPARTO_DESDE = 0.2
export const REPARTO_HASTA = 0.8

/** En qué parte de las lecturas de hoy ha sido nuestra (0–1). null con menos de 4 lecturas hoy */
export function cuotaDia(f: Pick<F, 'diaLecturas' | 'diaGanadas'>): number | null {
  const n = Number(f.diaLecturas ?? 0)
  if (!(n >= REPARTO_MIN_LECTURAS)) return null
  return Math.max(0, Math.min(1, Number(f.diaGanadas ?? 0) / n))
}
/** Amazon la turna: hoy ha sido nuestra entre el 20 y el 80 % de las veces */
export const enReparto = (f: Pick<F, 'diaLecturas' | 'diaGanadas'>) => {
  const c = cuotaDia(f)
  return c != null && c >= REPARTO_DESDE && c <= REPARTO_HASTA
}

/* ------------------------------------------------------------------ */
/* Distancia a la Buy Box                                               */
/* ------------------------------------------------------------------ */

/** Cuánto más caros (en %) vamos que la Buy Box, puesto en casa por los dos lados. Negativo = más baratos. null sin datos */
export function distanciaPct(f: Pick<F, 'precio' | 'precioBuybox' | 'envioBuybox' | 'calc'>): number | null {
  if (f.precio == null || f.precioBuybox == null || !(f.precioBuybox > 0)) return null
  const bb = f.precioBuybox + Math.max(0, f.envioBuybox ?? 0)
  const nos = f.precio + Math.max(0, f.calc?.envioCobrado ?? 0)
  return ((nos - bb) / bb) * 100
}

export const TRAMOS = [
  { id: 'iguales', texto: 'Igual o más baratos', hasta: 0.05, nota: 'El precio no es lo que falla: Prime, valoraciones o plazo de entrega' },
  { id: 'd2', texto: 'Hasta un 2 % más caros', hasta: 2, nota: 'Se ganan con un toque de precio' },
  { id: 'd5', texto: 'Del 2 al 5 %', hasta: 5, nota: 'Bajada pequeña' },
  { id: 'd10', texto: 'Del 5 al 10 %', hasta: 10, nota: 'Bajada seria: mira el margen' },
  { id: 'd20', texto: 'Del 10 al 20 %', hasta: 20, nota: 'Lejos: suele no compensar' },
  { id: 'mas', texto: 'Más de un 20 %', hasta: Infinity, nota: 'Otro coste u otro canal: revisa el coste o el estudio FBA' },
] as const
export type IdTramo = (typeof TRAMOS)[number]['id']

export function tramoDe(d: number): IdTramo {
  for (const t of TRAMOS) if (d <= t.hasta) return t.id
  return 'mas'
}

/** Los productos sin la Buy Box, por distancia a ella (y cuántos de cada tramo se podrían ganar con margen) */
export function tramosDistancia(filas: readonly F[]): Array<{ id: IdTramo; texto: string; nota: string; n: number; ganables: number }> {
  const r = new Map<IdTramo, { n: number; ganables: number }>(TRAMOS.map((t) => [t.id, { n: 0, ganables: 0 }]))
  for (const f of filas) {
    if (!sinLaBuyBox(f)) continue
    const d = distanciaPct(f)
    if (d == null) continue
    const a = r.get(tramoDe(d))!
    a.n++
    if (esGanable(f)) a.ganables++
  }
  return TRAMOS.map((t) => ({ id: t.id, texto: t.texto, nota: t.nota, ...r.get(t.id)! }))
}

/* ------------------------------------------------------------------ */
/* Euros                                                                */
/* ------------------------------------------------------------------ */

/** Un importe de la moneda del país, en euros. null si no se sabe el cambio */
export function aEuros(importe: number | null | undefined, moneda: string, porEuro: Readonly<Record<string, number>> | undefined): number | null {
  if (importe == null || !Number.isFinite(importe)) return null
  if (moneda === 'EUR') return importe
  const fx = porEuro?.[moneda]
  return fx != null && fx > 0 ? importe / fx : null
}

const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

/* ------------------------------------------------------------------ */
/* Curva de margen: ¿y si cambio el mínimo?                             */
/* ------------------------------------------------------------------ */

export interface PuntoCurva { umbral: number; n: number; margenMedioEur: number | null }
export interface Curva { modo: 'pct' | 'eur'; puntos: PuntoCurva[]; candidatos: number; ganablesHoy: number }

/**
 * Cuántas de las Buy Box que tiene otro se podrían ganar si el mínimo fuese cada valor: en % de margen (0–30) o en euros por unidad (0–10).
 * Cuenta las que tienen stock, «Para ganar» y su margen a ese precio, y sin dato raro (ni las que ya van más baratas: no es el precio).
 * `ganablesHoy` = las que se ganan con los mínimos de hoy.
 */
export function curvaMargen(filas: readonly F[], modo: 'pct' | 'eur', porEuro?: Readonly<Record<string, number>>): Curva {
  const cand = filas.filter((f) => sinLaBuyBox(f) && f.stock > 0 && !f.dudoso && f.precioGanar != null && f.margenGanar != null && f.margenGanarPct != null && !ganarPorEncima(f))
  const valores = cand.map((f) => ({ pct: f.margenGanarPct as number, eur: aEuros(f.margenGanar, f.moneda, porEuro) }))
  const umbrales = modo === 'pct' ? Array.from({ length: 31 }, (_, i) => i) : Array.from({ length: 21 }, (_, i) => i / 2)
  const puntos = umbrales.map((u) => {
    const pasan = valores.filter((v) => (modo === 'pct' ? v.pct >= u && (v.eur ?? 0.01) > 0 : v.eur != null && v.eur >= Math.max(u, 0.01)))
    const eur = pasan.map((v) => v.eur).filter((x): x is number => x != null)
    return { umbral: u, n: pasan.length, margenMedioEur: media(eur) }
  })
  return { modo, puntos, candidatos: cand.length, ganablesHoy: cand.filter(esGanable).length }
}

/* ------------------------------------------------------------------ */
/* Por rival                                                            */
/* ------------------------------------------------------------------ */

export interface ImpactoRival {
  mkt: string
  vendedor: string
  /** Productos nuestros en los que tiene ahora la Buy Box */
  productos: number
  ganables: number
  sinRemedio: number
  /** Nos la quita aunque vamos más baratos: no es el precio (Prime, valoraciones, plazo de entrega) */
  noEsPrecio: number
  /** Margen medio por unidad si ganamos los ganables, en euros */
  margenMedioEur: number | null
  /** La suma del margen por unidad de los ganables, en euros (para ordenar por dinero en juego) */
  margenEnJuegoEur: number
  /** Distancia media de nuestro precio al suyo (%, puesto en casa) */
  distanciaMedia: number | null
  fba: number
  fbm: number
}

export function porRival(filas: readonly F[], porEuro?: Readonly<Record<string, number>>): ImpactoRival[] {
  const m = new Map<string, ImpactoRival & { _d: number[]; _m: number[] }>()
  for (const f of filas) {
    if (f.buybox !== 'de_otro' || !f.vendedorBuybox) continue
    const k = `${f.mkt}|${f.vendedorBuybox}`
    const a = m.get(k) ?? { mkt: f.mkt, vendedor: f.vendedorBuybox, productos: 0, ganables: 0, sinRemedio: 0, noEsPrecio: 0, margenMedioEur: null, margenEnJuegoEur: 0, distanciaMedia: null, fba: 0, fbm: 0, _d: [], _m: [] }
    a.productos++
    if (f.canalBuybox === 'FBA') a.fba++
    else if (f.canalBuybox === 'FBM' || f.canalBuybox === 'SFP') a.fbm++
    if (esGanable(f)) {
      a.ganables++
      const e = aEuros(f.margenGanar, f.moneda, porEuro)
      if (e != null) { a._m.push(e); a.margenEnJuegoEur += e }
    }
    if (esSinRemedio(f)) a.sinRemedio++
    if (noEsElPrecio(f)) a.noEsPrecio++
    const d = distanciaPct(f)
    if (d != null) a._d.push(d)
    m.set(k, a)
  }
  return [...m.values()]
    .map(({ _d, _m, ...a }) => ({ ...a, margenEnJuegoEur: Math.round(a.margenEnJuegoEur * 100) / 100, margenMedioEur: media(_m), distanciaMedia: media(_d) }))
    .sort((a, b) => b.productos - a.productos || b.margenEnJuegoEur - a.margenEnJuegoEur)
}

/* ------------------------------------------------------------------ */
/* Por país                                                             */
/* ------------------------------------------------------------------ */

export interface FilaPais {
  mkt: string
  vigilados: number
  leidos: number
  nuestras: number
  pctBuyBox: number | null
  ganables: number
  sinRemedio: number
  hueco: number
  reparto: number
  perdiendo: number
  dinamicos: number
  sinCoste: number
  margenMedioPct: number | null
}

export function porPais(filas: readonly F[]): FilaPais[] {
  const m = new Map<string, FilaPais & { _m: number[] }>()
  for (const f of filas) {
    const a = m.get(f.mkt) ?? { mkt: f.mkt, vigilados: 0, leidos: 0, nuestras: 0, pctBuyBox: null, ganables: 0, sinRemedio: 0, hueco: 0, reparto: 0, perdiendo: 0, dinamicos: 0, sinCoste: 0, margenMedioPct: null, _m: [] }
    a.vigilados++
    if (f.buybox != null) a.leidos++
    if (f.buybox === 'nuestra') a.nuestras++
    if (esGanable(f)) a.ganables++
    if (esSinRemedio(f)) a.sinRemedio++
    if (huecoSubida(f)) a.hueco++
    if (enReparto(f)) a.reparto++
    if (conPerdidas(f)) a.perdiendo++
    if (f.dinamico) a.dinamicos++
    if (f.coste == null) a.sinCoste++
    if (f.buybox != null && f.margenActualPct != null) a._m.push(f.margenActualPct)
    m.set(f.mkt, a)
  }
  return [...m.values()]
    .map(({ _m, ...a }) => ({ ...a, pctBuyBox: a.leidos ? Math.round((a.nuestras / a.leidos) * 1000) / 10 : null, margenMedioPct: media(_m) }))
    .sort((a, b) => b.vigilados - a.vigilados)
}

/* ------------------------------------------------------------------ */
/* Filtros (Productos y «Qué hacer ahora»)                              */
/* ------------------------------------------------------------------ */

/**
 * EL MAPA DEL CATÁLOGO de «Hoy» (16 dic 2026): cada producto en UN tramo. El orden importa: «la tenemos»; las lecturas que no dicen de quién
 * es la destacada (buybox 'desconocido': sin ofertas o sin destacada; ficha inactiva, suprimida, sin stock allí o Buy Box retirada); y de las que tiene otro, primero lo que se puede
 * ganar. «Se gana bajando», «No es el precio» y «Bajo nuestro suelo» no se pisan entre sí y son EXACTAMENTE sus filtros de siempre; los
 * demás tienen su filtro «mapa_…», así al pulsar un tramo Productos enseña los mismos que cuenta la barra (hoy.prueba.ts lo comprueba).
 */
export type TramoMapa = 'nuestra' | 'ganable' | 'no_es_precio' | 'sin_remedio' | 'sin_coste' | 'sin_stock' | 'sin_precio' | 'sin_ofertas' | 'sin_leer'

export function tramoDelMapa(f: F): TramoMapa {
  if (f.buybox == null) return 'sin_leer'
  if (f.buybox === 'nuestra') return 'nuestra'
  if (!sinLaBuyBox(f)) return 'sin_ofertas'
  if (esGanable(f)) return 'ganable'
  if (noEsElPrecio(f) && f.stock > 0) return 'no_es_precio'
  if (esSinRemedio(f)) return 'sin_remedio'
  if (f.stock <= 0) return 'sin_stock'
  if (f.coste == null) return 'sin_coste'
  return 'sin_precio'
}

export function pasaFiltro(f: F, filtro: FiltroBB): boolean {
  switch (filtro) {
    case 'nuestra': return f.buybox === 'nuestra'
    case 'otro': return sinLaBuyBox(f)
    case 'ganables': return esGanable(f)
    case 'sin_remedio': return esSinRemedio(f)
    case 'dinamicos': return f.dinamico
    case 'sin_coste': return f.coste == null
    case 'revisar': return f.dudoso != null || f.decision === 'revisar'
    case 'amazon': return Boolean(f.reglaAmazon) || Boolean(f.reglaQuitandoDesde)
    case 'ganables_apagados': return esGanable(f) && !f.dinamico
    case 'hueco': return huecoSubida(f) != null
    case 'reparto': return enReparto(f)
    case 'perdiendo': return conPerdidas(f)
    case 'no_es_precio': return noEsElPrecio(f) && f.stock > 0
    case 'mapa_sin_stock': return tramoDelMapa(f) === 'sin_stock'
    case 'mapa_sin_coste': return tramoDelMapa(f) === 'sin_coste'
    case 'mapa_sin_precio': return tramoDelMapa(f) === 'sin_precio'
    case 'sin_ofertas': return tramoDelMapa(f) === 'sin_ofertas'
    default: return true
  }
}

/* ------------------------------------------------------------------ */
/* Qué hacer ahora                                                      */
/* ------------------------------------------------------------------ */

export type TonoAccion = 'rojo' | 'ambar' | 'verde' | 'azul' | 'violeta' | 'gris'
export interface AccionBB {
  id: 'perdiendo' | 'revisar' | 'ganables_apagados' | 'hueco' | 'sin_coste' | 'reparto' | 'no_es_precio' | 'sin_remedio'
  tono: TonoAccion
  titulo: string
  detalle: string
  n: number
  /** Una cifra de apoyo ya escrita («margen medio si se ganan: 3,20 €/ud») */
  cifra: string | null
  filtro: FiltroBB
  /** Otra pestaña que ayuda (el estudio FBA para los sin remedio) */
  otra?: { pestana: 'canales' | 'ajustes'; texto: string }
}

const eur = (n: number | null) => (n == null ? null : `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`)

/** Lo que conviene hacer ahora, de lo más urgente (se pierde dinero) a lo que es solo una oportunidad. Solo lo que tiene algún producto */
export function acciones(filas: readonly F[], porEuro?: Readonly<Record<string, number>>): AccionBB[] {
  const perdiendo = filas.filter(conPerdidas)
  const revisar = filas.filter((f) => pasaFiltro(f, 'revisar'))
  const apagados = filas.filter((f) => pasaFiltro(f, 'ganables_apagados'))
  const huecos = filas.map((f) => ({ f, h: huecoSubida(f) })).filter((x): x is { f: F; h: Hueco } => x.h != null)
  const huecosParados = huecos.filter((x) => !x.h.yaLoSube)
  const sinCoste = filas.filter((f) => f.coste == null && f.stock > 0)
  const reparto = filas.filter(enReparto)
  const sinRemedio = filas.filter(esSinRemedio)
  const noEsPrecio = filas.filter((f) => pasaFiltro(f, 'no_es_precio'))
  const r: AccionBB[] = []

  const perdidaMedia = media(perdiendo.map((f) => aEuros(f.margenActual, f.moneda, porEuro)).filter((x): x is number => x != null))
  if (perdiendo.length) r.push({
    id: 'perdiendo', tono: 'rojo', n: perdiendo.length, filtro: 'perdiendo',
    titulo: 'Se venden con pérdidas',
    detalle: 'Tienen stock y su precio de hoy pierde dinero en cada venta. Súbelos, revisa su coste o enciende el dinámico: el motor nunca baja del suelo.',
    cifra: perdidaMedia != null ? `pierden de media ${eur(Math.abs(perdidaMedia))} por unidad` : null,
  })
  if (revisar.length) r.push({
    id: 'revisar', tono: 'ambar', n: revisar.length, filtro: 'revisar',
    titulo: 'Datos raros: el motor no los toca',
    detalle: 'Un coste, una comisión, una tarifa FBA o un suelo no cuadra (o la barrera final paró el precio). Hasta que se corrija, el motor lee pero no cambia el precio.',
    cifra: null,
  })
  const margenApagados = media(apagados.map((f) => aEuros(f.margenGanar, f.moneda, porEuro)).filter((x): x is number => x != null))
  if (apagados.length) r.push({
    id: 'ganables_apagados', tono: 'verde', n: apagados.length, filtro: 'ganables_apagados',
    titulo: 'Buy Box que se pueden ganar y nadie está peleando',
    detalle: 'La tiene otro, se gana bajando a «Para ganar» sin pasar del margen mínimo, y el dinámico está apagado. Márcalos todos y pulsa «Activar».',
    cifra: margenApagados != null ? `margen medio si se ganan: ${eur(margenApagados)} por unidad` : null,
  })
  const subidaMedia = media(huecosParados.map((x) => x.h.subidaPct))
  const gananciaMedia = media(huecosParados.map((x) => aEuros(x.h.ganancia, x.f.moneda, porEuro)).filter((y): y is number => y != null))
  if (huecosParados.length) r.push({
    id: 'hueco', tono: 'azul', n: huecosParados.length, filtro: 'hueco',
    titulo: 'Se puede subir sin perder la Buy Box',
    detalle: 'Son nuestras y el rival más barato va bastante por encima: hay margen que se está regalando. Mejor con el dinámico en «Ganar y subir», que sube un 2 % cada vez y como mucho un 10 % al día: un salto grande de golpe puede hacer que Amazon deje de destacar la oferta.',
    cifra: subidaMedia != null ? `subida media de un ${subidaMedia.toLocaleString('es-ES', { maximumFractionDigits: 1 })} %${gananciaMedia != null ? ` · +${eur(gananciaMedia)} de margen por unidad` : ''}` : null,
  })
  if (sinCoste.length) r.push({
    id: 'sin_coste', tono: 'ambar', n: sinCoste.length, filtro: 'sin_coste',
    titulo: 'Sin coste: no se sabe si ganan o pierden',
    detalle: 'Sin coste no hay margen ni suelo y el motor no los toca. Pon el coste en Ventas › Productos (o en la ficha del producto).',
    cifra: null,
  })
  if (reparto.length) r.push({
    id: 'reparto', tono: 'violeta', n: reparto.length, filtro: 'reparto',
    titulo: 'La Buy Box se la reparten',
    detalle: 'Hoy Amazon nos la ha dado entre el 20 y el 80 % de las veces. Ahí manda algo más que el precio: el motor no baja si el otro va casi igual (bajar solo haría que baje él).',
    cifra: null,
  })
  const porQue: Record<PorQueNoEsPrecio, number> = { no_elegible: 0, no_aparece: 0, nadie: 0, otro: 0 }
  for (const f of noEsPrecio) porQue[porQueNoEsPrecio(f)]++
  if (noEsPrecio.length) r.push({
    id: 'no_es_precio', tono: 'gris', n: noEsPrecio.length, filtro: 'no_es_precio',
    titulo: 'Ya somos los más baratos y no la tenemos',
    detalle: 'Bajar no la traería (y el motor no lo hace). Si Amazon dice que la oferta no puede ser la destacada, o no la enseña en ese país, suele estar inactiva o la plantilla de envío no llega allí: míralo en Seller Central. Si nadie la tiene, suele ser el precio de referencia o la ficha. Si la tiene otro más caro, gana por Prime, valoraciones o plazo de entrega: revisa el envío o el estudio FBA.',
    cifra: [
      porQue.no_elegible ? `${porQue.no_elegible} que Amazon dice que no pueden ser la destacada` : null,
      porQue.no_aparece ? `${porQue.no_aparece} con la oferta que Amazon no enseña` : null,
      porQue.otro ? `${porQue.otro} la tiene otro más caro` : null,
      porQue.nadie ? `${porQue.nadie} sin Buy Box de nadie` : null,
    ].filter(Boolean).join(' · ') || null,
    otra: { pestana: 'canales', texto: 'Estudio FBA' },
  })
  if (sinRemedio.length) r.push({
    id: 'sin_remedio', tono: 'gris', n: sinRemedio.length, filtro: 'sin_remedio',
    titulo: 'Sin remedio con el margen de hoy',
    detalle: 'Para ganarlas habría que bajar del suelo. Mira la curva de margen (¿cuántas entrarían con un mínimo más bajo?) o el estudio «Mándalo a FBA» si quien la tiene va por FBA.',
    cifra: null,
    otra: { pestana: 'canales', texto: 'Estudio FBA' },
  })
  return r
}

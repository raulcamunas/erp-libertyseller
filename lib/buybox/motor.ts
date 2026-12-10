/**
 * BUY BOX · EL MOTOR DE PRECIOS DINÁMICOS. PURO: sin base de datos, sin red, sin reloj (la hora entra por parámetro). Se prueba con motor.prueba.ts.
 *
 * Por cada SKU y país decide UNA cosa: a qué precio ponerlo ahora, o dejarlo como está, y POR QUÉ (el motivo va al registro tal cual).
 *
 * ============ EL DINERO DE UNA VENTA (el mismo criterio que el análisis FBM/FBA de la plataforma) ============
 *
 *   margen = precio / (1 + IVA)            el IVA no es nuestro (en EE. UU. el precio no lo lleva: IVA 0)
 *            − coste                       el COGS de la ficha de Productos (Sellerboard), en la moneda del país
 *            − comisión de referencia      un % del precio CON IVA (Amazon la cobra así)
 *            − tarifa FBA                  si lo envía Amazon
 *            − otras tarifas
 *            − envío propio                si lo envía el cliente (FBM) y se ha puesto cuánto cuesta
 *   + el envío que paga el comprador (FBM: el de la plantilla de envío de la cuenta, leído en nuestra oferta), que lleva su IVA y su comisión
 *     como el precio (Raúl, 7 dic 2026: un producto a 6,90 € + 3,50 € de envío salía en pérdidas porque solo se restaba el envío)
 *   (las comisiones se dividen por 1 + IVA solo si la cuenta dice que llevan IVA dentro)
 *
 * SIN COSTE O SIN COMISIONES NO HAY MARGEN NI SUELO: el motor no toca un precio que no sabe si pierde dinero.
 *
 * ============ SUELO Y TECHO ============
 *
 *   suelo automático = el precio al que el margen es exactamente el margen mínimo (se despeja de la fórmula de arriba)
 *   techo automático = el mayor de (suelo, Buy Box, nuestro precio, máximo de la Buy Box en 30 días) + un % de holgura
 *   A mano manda lo que ponga una persona. Nunca se escribe un precio fuera de [suelo, techo].
 *
 * ============ A QUÉ PRECIO SE GANA ============
 *
 *   · La tenemos           el precio actual; y el FOEP (si Amazon lo da) es hasta dónde se puede SUBIR sin perderla.
 *   · No la tenemos + FOEP el FOEP: Amazon dice que a ese precio de listing (o menos) la oferta destacada sería la nuestra.
 *   · Sin FOEP             el precio puesto en casa de la Buy Box − un paso, menos nuestro envío. Si nosotros vamos con Prime y
 *                          quien la tiene no, se permite ir por encima un % («ventaja Prime»). Es una estimación y se dice.
 *
 * ============ CÓMO SE MUEVE (para no entrar en guerras ni llamar la atención de Amazon) ============
 *
 *   · Como mucho un cambio cada `esperaCambioMin` por SKU, y las subidas cada `esperaSubidaMin`.
 *   · Una bajada como mucho de `maxCambioPct` de golpe (si hace falta más, se llega en varios pasos).
 *   · Subir: solo con la Buy Box en la mano, de `pasoSubidaPct` en `pasoSubidaPct`, hasta el FOEP, el techo o justo por debajo del
 *     siguiente rival. Si al subir se pierde, la siguiente lectura la recupera bajando a lo que ya funcionaba, y ese día no se vuelve a
 *     subir. Si el FOEP no está por encima de nuestro precio, no se sube (Amazon dice que más arriba la perdemos).
 *   · Un precio mandado se espera `PLAZO_APLICAR_MIN` a que Amazon lo enseñe, sin mandar otro encima.
 *   · Amazon vendiendo en el ASIN (si se sabe) y «no competir con Amazon»: no se baja.
 */

export type Canal = 'FBA' | 'SFP' | 'FBM' | 'desconocido'
export type EstadoBuyBox = 'nuestra' | 'de_otro' | 'nadie' | 'desconocido'
export type Estrategia = 'ganar' | 'agresiva' | 'igualar' | 'solo_subir' | 'margen'

export const ESTRATEGIAS: Record<Estrategia, { nombre: string; explicacion: string }> = {
  ganar: { nombre: 'Ganar y subir', explicacion: 'Baja lo justo para ganar la Buy Box y, con ella, sube poco a poco hasta donde se pueda sin perderla.' },
  agresiva: { nombre: 'Agresiva', explicacion: 'Como «Ganar y subir», pero baja un 1 % más por debajo del rival para asegurar la Buy Box.' },
  igualar: { nombre: 'Igualar', explicacion: 'Se pone al precio de la Buy Box, sin bajar de él. No sube cuando la gana.' },
  solo_subir: { nombre: 'Solo subir', explicacion: 'Nunca baja. Si tiene la Buy Box, sube hasta donde se pueda. Para productos que se venden solos.' },
  margen: { nombre: 'Proteger margen', explicacion: 'Compite, pero con el suelo al doble del margen mínimo: prefiere vender menos a vender sin margen.' },
}

export interface Oferta {
  /** Vendedor */
  v: string
  /** Precio de listing, sin envío */
  p: number | null
  /** Envío */
  e: number | null
  c: Canal
  /** ¿Es la destacada? */
  g: boolean
  /** ¿Es la nuestra? */
  n: boolean
}

export interface Reglas {
  margenMinPct: number
  techoExtraPct: number
  pasoBajada: number
  pasoSubidaPct: number
  maxCambioPct: number
  esperaCambioMin: number
  esperaSubidaMin: number
  siNoAlcanza: 'mantener' | 'suelo'
  ventajaPrimePct: number
  noCompetirAmazon: boolean
  vendedoresIgnorados: readonly string[]
  comisionesConIva: boolean
  /** Lo que cuesta mandar un pedido propio (FBM), en la moneda del país. null = no se ha puesto */
  envioFbm: number | null
  /** Tasa digital que Amazon suma a sus tarifas en el país (0,03 en España, Francia e Italia; 0,02 en Reino Unido). Sin ella, 0 */
  tasaDigital?: number
  /** Ganancia mínima por unidad del suelo automático, en la moneda del país (la de la cuenta). Si está, manda sobre `margenMinPct` */
  margenMinEur?: number | null
  /** IVA del país, en % (0 si el precio no lo lleva) */
  ivaPct: number
  /** BLINDAJE · Cuántas bajadas como mucho al día por producto (freno a las guerras de precio) */
  maxBajadasDia: number
  /** BLINDAJE · Cuánto puede bajar en total en el día, en % sobre el precio más alto de hoy */
  bajadaMaxDiaPct: number
  /** BLINDAJE · Con este stock o menos no se baja (las últimas unidades no se malvenden) */
  stockMinimo: number
}

export const REGLAS_POR_DEFECTO: Omit<Reglas, 'ivaPct' | 'envioFbm'> = {
  margenMinPct: 10,
  techoExtraPct: 25,
  pasoBajada: 0.01,
  pasoSubidaPct: 2,
  maxCambioPct: 15,
  esperaCambioMin: 10,
  esperaSubidaMin: 45,
  siNoAlcanza: 'mantener',
  ventajaPrimePct: 0,
  noCompetirAmazon: true,
  vendedoresIgnorados: [],
  comisionesConIva: false,
  maxBajadasDia: 6,
  bajadaMaxDiaPct: 25,
  // 9 dic 2026, Raúl: «aunque haya poco stock, hay que seguir poniendo precios dinámicos». De partida sin freno (antes, 2)
  stockMinimo: 0,
}

export interface Producto {
  sku: string
  dinamico: boolean
  estrategia: Estrategia
  suelo: number | null
  techo: number | null
  sueloAuto: boolean
  techoAuto: boolean
  margenMinPct: number | null
  /** Ganancia mínima por unidad de este producto (moneda del país). Manda sobre su % y sobre lo de la cuenta */
  margenMinEur?: number | null
  /** Coste por unidad en la moneda del país. null = sin coste */
  coste: number | null
}

export interface Lectura {
  precioNuestro: number | null
  envioNuestro: number | null
  canalNuestro: Canal
  hayOferta: boolean
  buybox: EstadoBuyBox
  precioBuybox: number | null
  envioBuybox: number | null
  canalBuybox: Canal | null
  vendedorBuybox: string | null
  /** La destacada se la turnan varios al mismo precio, nosotros entre ellos (lib/plataforma/buybox/lectura.ts) */
  compartida?: boolean
  ofertas: readonly Oferta[]
  /** FOEP de Amazon (precio de listing). Con la Buy Box es hasta dónde subir; sin ella, a cuánto bajar. Solo si está vigente (ver `foepVigente`) */
  foep: number | null
  /** El FOEP tiene más de `FOEP_VIGENCIA.dinamicoMs`: vale para analizar, pero nunca para ponerse más caro que lo que dicen los rivales de ahora */
  foepViejo?: boolean
  /** Amazon, al pedirle el FOEP (hace menos de `FOEP_VIGENCIA.restoMs`), dijo que esta oferta no puede ser la destacada a ningún precio */
  foepNoElegible?: boolean
  amazonVende: 'si' | 'no' | 'indeterminado'
  buyboxMax30: number | null
  /** Unidades a la venta. null = no se sabe */
  stock?: number | null
  /** De dónde sale nuestro precio: de la respuesta de Amazon o del listing (si nuestra oferta no está entre las 20 que devuelve Amazon) */
  precioOrigen?: 'amazon' | 'listing'
  /** Varias ofertas nuestras en el producto y no se sabe cuál es la de este SKU (lib/plataforma/buybox/lectura.ts) */
  propiaAmbigua?: boolean
  /** La Buy Box la tiene OTRA oferta nuestra del mismo producto */
  otraPropiaGana?: boolean
  /** El precio de este producto lo lleva otro SKU nuestro (el que está a la venta, o el elegido entre los del mismo canal): este no se toca (hermanos.ts) */
  llevaOtroSku?: string | null
}

export interface Comisiones {
  /** Comisión de referencia como fracción del precio con IVA (0,15 = 15 %) */
  refPct: number | null
  /** Tarifa FBA del canal actual (null si no es FBA o no se sabe) */
  fba: number | null
  /** Tarifa FBA si se mandara por FBA (para comparar FBA y FBM) */
  fbaSiFba: number | null
  otras: number | null
}

export interface Tiempos {
  ahora: number
  cambiadoAt: number | null
  subidoAt: number | null
  /** Cuántas veces ha bajado hoy */
  bajadasHoy?: number
  /** El precio más alto que ha tenido hoy (para la bajada máxima del día) */
  precioMaxHoy?: number | null
  /** El precio más bajo que ha tenido hoy (para la subida máxima del día) */
  precioMinHoy?: number | null
  /** Lecturas de hoy antes de esta, y en cuántas la Buy Box era nuestra (para saber si Amazon la está repartiendo) */
  lecturasHoy?: number
  ganadasHoy?: number
  /** Desde cuándo está la Buy Box como en esta lectura (nuestra / de otro). Si lleva horas igual, ya no se está repartiendo */
  buyboxEstadoDesde?: number | null
  /** El precio al que hoy, justo después de subirlo, perdimos la Buy Box: hasta mañana no se vuelve a subir */
  subidaPerdida?: number | null
}

/**
 * Cuánto se espera a que Amazon enseñe un precio mandado (10 dic 2026). Con 20 min, en Shoplamp saltaron 627 avisos de «no aplicado» falsos en
 * un día y el motor volvía a mandar el mismo precio (cada vez, una bajada más del tope del día). Medido ese día, de mandarlo a verlo en las
 * ofertas: mediana 24 min, p90 55, p95 59. Mientras tanto no se manda otro precio encima.
 */
export const PLAZO_APLICAR_MIN = 75

/** En un día, con la Buy Box, no se sube más de esto sobre el precio más bajo de hoy (8 dic 2026: sin tope, un producto sin rivales subía de 20 a 324 € en 4 días) */
export const SUBIDA_MAX_DIA_PCT = 10

/**
 * REPARTO DE LA BUY BOX (8 dic 2026). Amazon turna la Buy Box entre ofertas parecidas: en ShoesF, con un rival un 1–2 % más barato (y con
 * repricer), la tenía la mitad de las lecturas SIN bajar. Bajar para quedársela solo hace que el repricer del rival baje detrás (guerra), y
 * subir mientras se reparte con alguien más barato la pierde más veces. Se mira con las lecturas de hoy, solo si hoy no ha cambiado el precio y
 * si la Buy Box ha cambiado de manos hace menos de `horasSeguidas` (si el otro la lleva horas seguidas, ya no es reparto: la ha ganado).
 *   · sin la Buy Box («Ganar y subir» y «Proteger margen»): no se baja si hoy ha sido nuestra en ≥ `cuotaParaNoBajarPct` % de las lecturas y
 *     quien la tiene ahora está como mucho un `difMaxPct` % más barato (puesto en casa);
 *   · con la Buy Box: no se sube si hoy ha sido nuestra en menos del `cuotaParaSubirPct` % y hay un rival más barato (salvo que Amazon diga,
 *     con el FOEP, que se mantiene más arriba).
 */
export const REPARTO = { minLecturas: 4, cuotaParaNoBajarPct: 30, cuotaParaSubirPct: 80, difMaxPct: 3, horasSeguidas: 3 } as const

/** Qué parte de las lecturas de hoy ha sido nuestra la Buy Box AL PRECIO DE AHORA. null si no hay base (pocas lecturas, el precio ha cambiado hoy o la Buy Box lleva horas sin cambiar de manos) */
export function cuotaHoy(t: Pick<Tiempos, 'ahora' | 'lecturasHoy' | 'ganadasHoy' | 'precioMinHoy' | 'precioMaxHoy' | 'buyboxEstadoDesde'>, actual: number): number | null {
  const n = t.lecturasHoy ?? 0
  if (t.buyboxEstadoDesde == null || !(t.ahora - t.buyboxEstadoDesde < REPARTO.horasSeguidas * 3_600_000)) return null
  if (!(n >= REPARTO.minLecturas)) return null
  if (t.precioMinHoy == null || t.precioMaxHoy == null) return null
  if (Math.abs(t.precioMinHoy - actual) >= 0.01 || Math.abs(t.precioMaxHoy - actual) >= 0.01) return null
  return Math.max(0, Math.min(1, (t.ganadasHoy ?? 0) / n))
}

/* ------------------------------------------------------------------ */
/* Céntimos: todo se redondea aquí                                      */
/* ------------------------------------------------------------------ */

const c = (x: number) => Math.round(x * 100)
const e = (cent: number) => cent / 100
const redondear = (x: number) => e(c(x))
const arribaCent = (x: number) => e(Math.ceil(x * 100 - 1e-6))
const abajoCent = (x: number) => e(Math.floor(x * 100 + 1e-6))
const esPrime = (canal: Canal | null) => canal === 'FBA' || canal === 'SFP'

/* ------------------------------------------------------------------ */
/* Margen                                                              */
/* ------------------------------------------------------------------ */

export interface Margen { importe: number; pct: number }

export type Escenario = 'actual' | 'fba' | 'fbm'

/** El margen a un precio. null si falta el coste o la comisión: sin dato no hay número */
/** El envío que paga el comprador y cuenta en el margen: solo cuando lo envía el vendedor (en FBA el envío es de Amazon) */
const envioQuePaga = (envioCobrado: number | null | undefined, enviaElVendedor: boolean) => (enviaElVendedor && envioCobrado != null && envioCobrado > 0 ? envioCobrado : 0)

/** El margen a un precio. null si falta el coste o la comisión: sin dato no hay número. `envioCobrado`: lo que paga el comprador de envío (nuestra oferta) */
export function margenA(precio: number | null, coste: number | null, com: Comisiones, reglas: Pick<Reglas, 'ivaPct' | 'comisionesConIva' | 'envioFbm' | 'tasaDigital'>, canal: Canal, escenario: Escenario = 'actual', envioCobrado: number | null = null): Margen | null {
  if (precio == null || !(precio > 0) || coste == null || com.refPct == null) return null
  const k = 1 / (1 + reglas.ivaPct / 100)
  // La tasa digital va encima de las tarifas de Amazon (comisión y logística): la cobra en cada pedido
  const f = (reglas.comisionesConIva ? k : 1) * (1 + (reglas.tasaDigital ?? 0))
  const enviaElVendedor = escenario === 'fbm' || (escenario === 'actual' && (canal === 'FBM' || canal === 'SFP'))
  // Lo que paga el comprador: el precio y, si lo envía el vendedor, su envío. Los dos llevan IVA y comisión
  const total = precio + envioQuePaga(envioCobrado, enviaElVendedor)
  const base = total * k
  const fba = escenario === 'fba' ? com.fbaSiFba : escenario === 'fbm' ? 0 : canal === 'FBA' ? com.fba : 0
  if (fba == null) return null
  const envio = enviaElVendedor ? (reglas.envioFbm ?? 0) : 0
  const importe = base - coste - com.refPct * total * f - fba * f - (com.otras ?? 0) * f - envio
  return { importe: redondear(importe), pct: Math.round((importe / base) * 1000) / 10 }
}

/** El precio al que el margen es exactamente `margenPct`. null si no se puede (falta un dato o las comisiones se lo comen todo) */
export function precioParaMargen(margenPct: number, coste: number | null, com: Comisiones, reglas: Pick<Reglas, 'ivaPct' | 'comisionesConIva' | 'envioFbm' | 'tasaDigital'>, canal: Canal, envioCobrado: number | null = null): number | null {
  if (coste == null || com.refPct == null) return null
  const k = 1 / (1 + reglas.ivaPct / 100)
  const f = (reglas.comisionesConIva ? k : 1) * (1 + (reglas.tasaDigital ?? 0))
  const fba = canal === 'FBA' ? com.fba : 0
  if (fba == null) return null
  const envio = canal === 'FBM' || canal === 'SFP' ? (reglas.envioFbm ?? 0) : 0
  const fijos = coste + fba * f + (com.otras ?? 0) * f + envio
  const den = k * (1 - margenPct / 100) - com.refPct * f
  if (!(den > 0)) return null
  // (precio + envío que paga el comprador) × den = fijos: el precio es lo que falta tras su envío
  return arribaCent(fijos / den - envioQuePaga(envioCobrado, canal === 'FBM' || canal === 'SFP'))
}

/** El precio al que cada unidad deja exactamente `ganancia` (en dinero, no en %). null si falta un dato o las comisiones se lo comen todo */
export function precioParaGanancia(ganancia: number, coste: number | null, com: Comisiones, reglas: Pick<Reglas, 'ivaPct' | 'comisionesConIva' | 'envioFbm' | 'tasaDigital'>, canal: Canal, envioCobrado: number | null = null): number | null {
  if (coste == null || com.refPct == null) return null
  const k = 1 / (1 + reglas.ivaPct / 100)
  const f = (reglas.comisionesConIva ? k : 1) * (1 + (reglas.tasaDigital ?? 0))
  const fba = canal === 'FBA' ? com.fba : 0
  if (fba == null) return null
  const envio = canal === 'FBM' || canal === 'SFP' ? (reglas.envioFbm ?? 0) : 0
  const den = k - com.refPct * f
  if (!(den > 0)) return null
  return arribaCent((ganancia + coste + fba * f + (com.otras ?? 0) * f + envio) / den - envioQuePaga(envioCobrado, canal === 'FBM' || canal === 'SFP'))
}

/**
 * QUÉ SUELO DE GANANCIA MANDA EN UN PRODUCTO (2 dic 2026, Enrique: «ganar 7 € por producto sin importar el precio»): el del producto en
 * euros; si no, su %; si no, el de la cuenta en euros; y si no, el % de la cuenta.
 */
export function gananciaMinima(p: Pick<Producto, 'margenMinPct' | 'margenMinEur'>, reglas: Pick<Reglas, 'margenMinPct' | 'margenMinEur'>): { tipo: 'eur' | 'pct'; valor: number; de: 'producto' | 'cuenta' } {
  if (p.margenMinEur != null) return { tipo: 'eur', valor: p.margenMinEur, de: 'producto' }
  if (p.margenMinPct != null) return { tipo: 'pct', valor: p.margenMinPct, de: 'producto' }
  if (reglas.margenMinEur != null) return { tipo: 'eur', valor: reglas.margenMinEur, de: 'cuenta' }
  return { tipo: 'pct', valor: reglas.margenMinPct, de: 'cuenta' }
}

/* ------------------------------------------------------------------ */
/* Suelo y techo                                                       */
/* ------------------------------------------------------------------ */

export interface Limites { suelo: number | null; techo: number | null; sueloAuto: boolean; techoAuto: boolean; sueloMotivo: string | null }

export function limites(pIn: Producto, l: Lectura, com: Comisiones, reglas: Reglas): Limites {
  // Un coste a cero o negativo es un dato mal puesto, no un producto gratis: sin él no hay suelo (si no, el suelo serían solo las comisiones)
  const p = pIn.coste != null && !(pIn.coste > 0) ? { ...pIn, coste: null } : pIn
  // La estrategia «margen» pide el doble del mínimo (sea % o euros)
  const min = gananciaMinima(p, reglas)
  const doble = p.estrategia === 'margen' ? 2 : 1
  let suelo: number | null = !p.sueloAuto
    ? p.suelo
    : min.tipo === 'eur'
      ? precioParaGanancia(min.valor * doble, p.coste, com, reglas, l.canalNuestro, l.envioNuestro)
      : precioParaMargen(min.valor * doble, p.coste, com, reglas, l.canalNuestro, l.envioNuestro)
  let sueloMotivo: string | null = null
  if (p.sueloAuto && suelo == null) sueloMotivo = pIn.coste != null && !(pIn.coste > 0) ? 'el coste está a cero (revísalo en Productos)' : p.coste == null ? 'falta el coste del producto' : com.refPct == null ? 'faltan las comisiones de Amazon' : 'las comisiones no dejan margen a ningún precio'
  // Un suelo a mano nunca puede quedar por debajo de perder dinero si se sabe el coste: se avisa, pero manda la persona
  if (!p.sueloAuto && suelo == null) sueloMotivo = 'no hay suelo puesto'
  let techo: number | null
  if (p.techoAuto) {
    const ref = Math.max(l.precioBuybox ?? 0, l.precioNuestro ?? 0, l.buyboxMax30 ?? 0)
    const base = Math.max(ref, suelo ?? 0)
    techo = base > 0 ? arribaCent(base * (1 + reglas.techoExtraPct / 100)) : null
  } else techo = p.techo
  if (suelo != null && techo != null && techo < suelo) techo = suelo
  if (suelo != null) suelo = redondear(suelo)
  return { suelo, techo, sueloAuto: p.sueloAuto, techoAuto: p.techoAuto, sueloMotivo }
}

/* ------------------------------------------------------------------ */
/* A qué precio se gana                                                */
/* ------------------------------------------------------------------ */

/**
 * VIGENCIA DEL FOEP (8 dic 2026). Desde hoy se pide también para los productos sin el dinámico que no tienen la Buy Box (para que «Para ganar»
 * sea el precio que da Amazon y no una estimación), así que hay FOEP de hace horas en la base. Para MOVER un precio solo vale uno reciente; para
 * analizar, uno de unas horas (y el motor no deja que uno viejo pida más caro que los rivales de ahora: ver `precioParaGanar`).
 */
export const FOEP_VIGENCIA = {
  /** Cada cuánto se vuelve a pedir: dinámicos y el resto */
  pedirDinamicoMs: 30 * 60_000,
  pedirRestoMs: 6 * 3_600_000,
  /** Hasta cuándo vale lo leído: para mover un precio y para analizar */
  dinamicoMs: 45 * 60_000,
  restoMs: 8 * 3_600_000,
} as const

/** Lo que contesta Amazon al FOEP cuando la oferta no puede ser la destacada a ningún precio (inactiva, sin unidades vendibles, ficha sin Buy Box) */
export const FOEP_NO_ELEGIBLE: ReadonlySet<string> = new Set(['OFFER_NOT_ELIGIBLE', 'OFFER_NOT_FOUND', 'ASIN_NOT_ELIGIBLE'])

/** El FOEP que se puede usar ahora: null si no hay o ya no vale; `viejo` si sirve para analizar pero no para mover precios */
export function foepVigente(foep: number | null | undefined, leidoMs: number | null | undefined, ahora: number, dinamico: boolean): { foep: number | null; viejo: boolean } {
  if (foep == null || !(foep > 0) || leidoMs == null || !Number.isFinite(leidoMs)) return { foep: null, viejo: false }
  const edad = ahora - leidoMs
  if (edad < -5 * 60_000) return { foep: null, viejo: false } // una fecha del futuro: no se fía
  if (edad <= FOEP_VIGENCIA.dinamicoMs) return { foep, viejo: false }
  if (dinamico || edad > FOEP_VIGENCIA.restoMs) return { foep: null, viejo: false }
  return { foep, viejo: true }
}

export type ComoSeGana = 'la_tenemos' | 'foep' | 'estimado' | 'no_es_precio' | 'sin_rivales' | 'sin_dato'

export interface PrecioGanar { precio: number | null; como: ComoSeGana; texto: string }

/** Las ofertas que cuentan como rivales: ni la nuestra, ni las ignoradas, ni sin precio */
export function rivales(l: Lectura, reglas: Pick<Reglas, 'vendedoresIgnorados'>): Oferta[] {
  const ign = new Set(reglas.vendedoresIgnorados)
  return l.ofertas.filter((o) => !o.n && o.p != null && !ign.has(o.v))
}

/** La oferta existe en el catálogo pero no está a la venta en el país (sin BUYABLE) y Amazon no la enseña (10 dic 2026) */
export const NO_A_LA_VENTA = 'Nuestra oferta no está a la venta en este país (Amazon no la enseña entre las ofertas): ningún precio ganaría la Buy Box. Mira en Seller Central por qué está inactiva'

export function precioParaGanar(l: Lectura, reglas: Reglas): PrecioGanar {
  if (!l.hayOferta && l.precioNuestro != null && l.buybox !== 'nuestra') return { precio: null, como: 'no_es_precio', texto: 'Nuestra oferta no está a la venta en este país' }
  if (l.buybox === 'nuestra' && l.precioNuestro != null) {
    if (l.compartida) return { precio: l.precioNuestro, como: 'la_tenemos', texto: 'La tenemos a ratos: Amazon la turna con otros vendedores al mismo precio' }
    return { precio: l.precioNuestro, como: 'la_tenemos', texto: l.foep != null && l.foep > l.precioNuestro ? `La tenemos; se podría subir hasta ${l.foep.toFixed(2)} sin perderla` : 'La tenemos' }
  }
  // BLINDAJE: si Amazon dice que la oferta no puede ser la destacada, bajar no sirve de nada (y el motor no debe hacerlo)
  if (l.foepNoElegible) return { precio: null, como: 'no_es_precio', texto: 'Amazon dice que esta oferta no puede ser la destacada a ningún precio (inactiva, sin unidades vendibles o ficha sin Buy Box)' }
  if (l.foep != null && l.foep > 0) {
    const porFoep: PrecioGanar = { precio: abajoCent(l.foep), como: 'foep', texto: `Amazon dice que se gana a ${l.foep.toFixed(2)} o menos` }
    if (!l.foepViejo) return porFoep
    // BLINDAJE: un FOEP de hace horas no sabe si un rival ha bajado desde entonces. Si lo de ahora pide un precio más bajo, manda lo de ahora
    const ahora = precioParaGanar({ ...l, foep: null, foepViejo: false }, reglas)
    if (ahora.precio != null && porFoep.precio != null && ahora.precio < porFoep.precio) return ahora
    return { ...porFoep, texto: `Amazon dijo hace unas horas que se gana a ${l.foep.toFixed(2)} o menos` }
  }
  const envioNuestro = l.envioNuestro ?? 0
  const ign = new Set(reglas.vendedoresIgnorados)
  if (l.precioBuybox != null && !(l.vendedorBuybox && ign.has(l.vendedorBuybox))) {
    const landed = l.precioBuybox + (l.envioBuybox ?? 0)
    const ventaja = esPrime(l.canalNuestro) && !esPrime(l.canalBuybox) ? reglas.ventajaPrimePct / 100 : 0
    const objetivo = ventaja > 0 ? landed * (1 + ventaja) - envioNuestro : landed - reglas.pasoBajada - envioNuestro
    // Ya somos más baratos puestos en casa y aun así no es nuestra: no se pierde por precio (Prime, métricas, plazo de entrega)
    if (l.precioNuestro != null && l.precioNuestro + envioNuestro < landed && ventaja === 0) {
      const porque = esPrime(l.canalBuybox) && !esPrime(l.canalNuestro) ? 'quien la tiene va con Prime y nosotros no' : 'Amazon la da por métricas o plazo de entrega'
      return { precio: null, como: 'no_es_precio', texto: `Ya somos más baratos y no la tenemos: ${porque}` }
    }
    return { precio: objetivo > 0 ? abajoCent(objetivo) : null, como: 'estimado', texto: `Estimado: ${reglas.pasoBajada.toFixed(2)} por debajo de la Buy Box puesta en casa` }
  }
  const rs = rivales(l, reglas)
  if (rs.length === 0) return { precio: null, como: 'sin_rivales', texto: 'No hay rivales: la Buy Box depende solo de nosotros' }
  const min = Math.min(...rs.map((o) => (o.p ?? 0) + (o.e ?? 0)))
  const objetivo = min - reglas.pasoBajada - envioNuestro
  return { precio: objetivo > 0 ? abajoCent(objetivo) : null, como: 'estimado', texto: 'Estimado: por debajo del rival más barato (nadie tiene la Buy Box)' }
}

/* ------------------------------------------------------------------ */
/* La decisión                                                          */
/* ------------------------------------------------------------------ */

export type Accion = 'mantener' | 'bajar' | 'subir'

export interface Decision {
  accion: Accion
  /** El precio que se manda (null si se mantiene) */
  precio: number | null
  motivo: string
  limites: Limites
  ganar: PrecioGanar
  /** BLINDAJE · Un dato no cuadra (coste, comisión, tarifa FBA): no se toca el precio hasta revisarlo. El texto dice cuál */
  dudoso?: string | null
}

/* ------------------------------------------------------------------ */
/* Blindaje: datos que no cuadran                                       */
/* ------------------------------------------------------------------ */

/** Un suelo automático más alto que esto × el precio de mercado es, casi siempre, un COGS mal puesto (por pack, con IVA de más…) */
export const SUELO_MAX_SOBRE_MERCADO = 1.6
/** Un coste por debajo de esta parte del precio sin IVA es, casi siempre, un COGS mal puesto (en céntimos, de otra unidad…) */
export const COSTE_MIN_SOBRE_PRECIO = 0.03
/** Las comisiones de referencia de Amazon van del ~5 % al ~20 % (45 % en algunas categorías). Fuera de esto, el dato está mal leído */
export const COMISION_MIN = 0.02
export const COMISION_MAX = 0.45

/**
 * ¿HAY UN DATO QUE NO CUADRA PARA MOVER ESTE PRECIO? (8 dic 2026, Raúl: «que el motor de Buy Box sea súper blindado»). Un COGS mal puesto,
 * una comisión rara o una tarifa FBA a cero mueven el SUELO, y con un suelo malo el motor bajaría a perder dinero o subiría un 80 % de golpe.
 * Si algo no cuadra, el motor no se fía y no toca el precio hasta que se revise (y lo dice). null = todo cuadra.
 * Solo mira lo automático: un suelo puesto a mano lo ha decidido una persona.
 */
export function datoDudoso(p: Producto, l: Lectura, com: Comisiones, reglas: Pick<Reglas, 'ivaPct'>, lim: Pick<Limites, 'suelo' | 'sueloAuto'>): string | null {
  if (!lim.sueloAuto) return null
  if (com.refPct != null && (com.refPct < COMISION_MIN || com.refPct > COMISION_MAX)) {
    return `la comisión de Amazon sale del ${(com.refPct * 100).toFixed(1)} % y no cuadra (se vuelve a leer)`
  }
  if (l.canalNuestro === 'FBA' && !(Number(com.fba) > 0)) return 'la oferta es FBA y falta su tarifa FBA (o vale 0): el suelo saldría más bajo de lo real'
  const mercado = Math.max(l.precioNuestro ?? 0, l.precioBuybox ?? 0)
  if (p.coste != null && p.coste > 0 && mercado > 0) {
    const sinIva = mercado / (1 + reglas.ivaPct / 100)
    if (p.coste < sinIva * COSTE_MIN_SOBRE_PRECIO) return `el coste (${p.coste.toFixed(2)}) es menos del ${Math.round(COSTE_MIN_SOBRE_PRECIO * 100)} % del precio sin IVA: parece mal puesto (¿en céntimos, de otra unidad?). Revísalo en Ventas › Productos`
  }
  if (lim.suelo != null && mercado > 0 && lim.suelo > mercado * SUELO_MAX_SOBRE_MERCADO) {
    return `el suelo (${lim.suelo.toFixed(2)}) sale un ${Math.round((lim.suelo / mercado - 1) * 100)} % por encima del precio de mercado (${mercado.toFixed(2)}): o el coste está mal puesto o a ese precio no hay margen. Revisa el coste antes de que el motor lo suba`
  }
  return null
}

/**
 * BARRERA FINAL ANTES DE ESCRIBIR (8 dic 2026). Independiente de `decidir`: vuelve a comprobar, con el precio que se va a mandar a Amazon, las
 * reglas que nunca se pueden romper. Si `decidir` tuviera un fallo (hoy o en un cambio futuro), aquí se para y no llega a la tienda del cliente.
 * Devuelve el motivo para no escribir, o null si se puede.
 *   · precio válido (número, > 0, céntimos) y moneda de la lectura = la del país;
 *   · con suelo y techo, el suelo por debajo del techo y el precio entre los dos;
 *   · coherente: «bajar» baja y «subir» sube;
 *   · dentro de los límites, ningún salto mayor que el cambio máximo de golpe (o el paso de subida, el mayor de los dos);
 *   · una bajada nunca deja el precio puesto en casa por debajo de la mitad del de la Buy Box (un rival a 1 € o un dato roto).
 * Las correcciones a los límites (estaba fuera del suelo o del techo) sí pueden saltar más: van a un sitio seguro.
 */
export function barreraEscritura(
  d: Pick<Decision, 'accion' | 'precio' | 'limites'>,
  l: Pick<Lectura, 'precioNuestro' | 'envioNuestro' | 'precioBuybox' | 'envioBuybox'>,
  reglas: Pick<Reglas, 'maxCambioPct' | 'pasoSubidaPct'>,
  monedas?: { lectura: string | null | undefined; pais: string },
): string | null {
  const precio = d.precio
  if (precio == null || d.accion === 'mantener') return null
  if (!Number.isFinite(precio) || precio <= 0) return `el precio a mandar (${precio}) no es válido`
  if (Math.abs(precio * 100 - Math.round(precio * 100)) > 1e-6) return `el precio a mandar (${precio}) tiene más de dos decimales`
  if (monedas?.lectura && monedas.lectura !== monedas.pais) return `Amazon ha devuelto los precios en ${monedas.lectura} y este país va en ${monedas.pais}`
  const { suelo, techo } = d.limites
  if (suelo == null || techo == null) return 'falta el suelo o el techo'
  if (suelo > techo + 0.005) return `el suelo (${suelo.toFixed(2)}) está por encima del techo (${techo.toFixed(2)})`
  if (precio < suelo - 0.005) return `${precio.toFixed(2)} está por debajo del suelo (${suelo.toFixed(2)})`
  if (precio > techo + 0.005) return `${precio.toFixed(2)} está por encima del techo (${techo.toFixed(2)})`
  const actual = l.precioNuestro
  if (actual == null || !(actual > 0)) return 'no se sabe el precio de ahora'
  if (d.accion === 'bajar' && !(precio < actual)) return `«bajar» a ${precio.toFixed(2)} no baja (está a ${actual.toFixed(2)})`
  if (d.accion === 'subir' && !(precio > actual)) return `«subir» a ${precio.toFixed(2)} no sube (está a ${actual.toFixed(2)})`
  const dentro = actual >= suelo - 0.005 && actual <= techo + 0.005
  if (dentro) {
    const salto = Math.abs(precio - actual) / actual
    const max = Math.max(reglas.maxCambioPct, reglas.pasoSubidaPct) / 100 + 0.011
    if (salto > max) return `salto de un ${(salto * 100).toFixed(1)} % de golpe (de ${actual.toFixed(2)} a ${precio.toFixed(2)}); el máximo es un ${Math.max(reglas.maxCambioPct, reglas.pasoSubidaPct)} %`
  }
  if (d.accion === 'bajar' && l.precioBuybox != null && l.precioBuybox > 0) {
    const nuestro = precio + (l.envioNuestro ?? 0)
    const bb = l.precioBuybox + (l.envioBuybox ?? 0)
    if (nuestro < bb * 0.5) return `bajaría a ${nuestro.toFixed(2)} puesto en casa, menos de la mitad de la Buy Box (${bb.toFixed(2)})`
  }
  return null
}

const minutos = (ms: number) => Math.round(ms / 60_000)

export function decidir(p: Producto, l: Lectura, com: Comisiones, reglas: Reglas, t: Tiempos): Decision {
  const lim = limites(p, l, com, reglas)
  const ganar = precioParaGanar(l, reglas)
  const mantener = (motivo: string): Decision => ({ accion: 'mantener', precio: null, motivo, limites: lim, ganar })

  if (!p.dinamico) return mantener('Precio dinámico apagado')
  // BLINDAJE (8 dic 2026): varios SKU nuestros en el mismo producto. Sin saber cuál es la oferta de este SKU, su precio y su Buy Box serían
  // los de otro; y si la Buy Box ya es de otra oferta nuestra, no se compite contra uno mismo
  if (l.propiaAmbigua) return mantener('Hay varias ofertas nuestras en este producto y no se sabe cuál es la de este SKU (mismo canal y precio): no se toca. Ponles precios distintos o deja una sola')
  if (l.otraPropiaGana) return mantener('La Buy Box la tiene otra oferta nuestra de este mismo producto: no se compite contra uno mismo')
  // BLINDAJE (10 dic 2026): varios SKU nuestros en el producto. Lo lleva uno solo; los demás leerían su oferta y se pisarían con él
  if (l.llevaOtroSku) return mantener(`Este producto lo lleva otro SKU nuestro (${l.llevaOtroSku}): este no se toca, para no pisarse ni competir contra nosotros mismos`)
  if (!l.hayOferta && l.precioNuestro != null) return mantener(NO_A_LA_VENTA)
  if (!l.hayOferta || l.precioNuestro == null) return mantener('No tenemos oferta activa en este país')
  if (lim.suelo == null) return mantener(`Sin suelo no se toca: ${lim.sueloMotivo ?? 'falta el suelo'}`)
  if (lim.techo == null) return mantener('Sin techo no se toca')
  // BLINDAJE: con un dato que no cuadra no se mueve nada (ni la corrección al suelo: un suelo malo subiría el precio a lo loco)
  const dudoso = datoDudoso(p, l, com, reglas, lim)
  if (dudoso) return { ...mantener(`No se toca hasta revisarlo: ${dudoso}`), dudoso }

  const actual = l.precioNuestro
  const desdeCambio = t.cambiadoAt != null ? t.ahora - t.cambiadoAt : Infinity
  const desdeSubida = t.subidoAt != null ? t.ahora - t.subidoAt : Infinity

  // Fuera de los límites (alguien lo cambió a mano, o el suelo ha subido porque subió el coste): se corrige primero, sin esperas
  if (actual < lim.suelo) return { accion: 'subir', precio: lim.suelo, motivo: `Estaba por debajo del suelo (${lim.suelo.toFixed(2)}): se sube al suelo`, limites: lim, ganar }
  if (actual > lim.techo) return { accion: 'bajar', precio: lim.techo, motivo: `Estaba por encima del techo (${lim.techo.toFixed(2)}): se baja al techo`, limites: lim, ganar }

  if (desdeCambio < reglas.esperaCambioMin * 60_000) return mantener(`Esperando: el último cambio fue hace ${minutos(desdeCambio)} min`)

  /* ---------- con la Buy Box: subir con cuidado ---------- */
  if (l.buybox === 'nuestra') {
    if (p.estrategia === 'igualar') return mantener('Tenemos la Buy Box (estrategia «Igualar»: no sube)')
    // Compartida al mismo precio: subir un céntimo la deja entera al otro, y bajar para quedársela empieza una guerra de precios
    if (l.compartida) return mantener('Tenemos la Buy Box a ratos, empatados en precio con otro vendedor: subir la perdería y bajar empezaría una guerra de precios')
    // BLINDAJE: repartida con alguien más barato (hoy no siempre ha sido nuestra): subir la perdería más veces
    {
      const cuota = cuotaHoy(t, actual)
      const masBarato = rivales(l, reglas).some((o) => (o.p ?? 0) + (o.e ?? 0) < actual + (l.envioNuestro ?? 0) - 0.005)
      if (cuota != null && cuota * 100 < REPARTO.cuotaParaSubirPct && masBarato && !(l.foep != null && l.foep > actual)) {
        return mantener(`Tenemos la Buy Box a ratos: hoy ha sido nuestra en ${t.ganadasHoy ?? 0} de ${t.lecturasHoy} lecturas (${Math.round(cuota * 100)} %) y hay un rival más barato; subir la perdería más veces`)
      }
    }
    // BLINDAJE (10 dic 2026): hoy ya la perdimos al subir. Volver a subir la pierde otra vez, y recuperarla gasta una de las bajadas del día: en
    // Shoplamp, 30 productos se pasaron la noche subiendo, perdiéndola y bajando, hasta agotar las bajadas y quedarse sin ella el resto del día.
    // Si ahora la tenemos a ese precio o más (el rival ha subido), lo de antes ya no vale
    if (t.subidaPerdida != null && actual < t.subidaPerdida) return mantener(`Tenemos la Buy Box; hoy ya la perdimos al subir a ${t.subidaPerdida.toFixed(2)}: no se vuelve a subir hasta mañana`)
    // BLINDAJE (10 dic 2026): con la Buy Box, el FOEP es hasta dónde nos la mantiene Amazon. Si no está por encima de nuestro precio, subir la pierde
    if (l.foep != null && !l.foepViejo && l.foep < actual + 0.01) return mantener(`Tenemos la Buy Box y Amazon dice que nos la mantiene hasta ${l.foep.toFixed(2)}: subir la perdería`)
    if (desdeSubida < reglas.esperaSubidaMin * 60_000) return mantener(`Tenemos la Buy Box; la próxima subida en ${reglas.esperaSubidaMin - minutos(desdeSubida)} min`)
    // El siguiente rival por encima, puesto en casa: no pasarse de él
    const envioNuestro = l.envioNuestro ?? 0
    const todos = rivales(l, reglas).map((o) => (o.p ?? 0) + (o.e ?? 0) - envioNuestro)
    const porEncima = todos.filter((x) => x > actual)
    const foepArriba = l.foep != null && l.foep > actual
    let tope = lim.techo
    let porque = 'el techo'
    if (foepArriba && l.foep! < tope) { tope = abajoCent(l.foep!); porque = 'el precio hasta el que Amazon nos la mantiene' }
    if (porEncima.length > 0) {
      const siguiente = abajoCent(Math.min(...porEncima) - reglas.pasoBajada)
      if (siguiente < tope) { tope = siguiente; porque = 'justo por debajo del siguiente rival' }
    }
    // BLINDAJE (8 dic 2026): sin nadie por encima ni el FOEP de Amazon, el techo AUTOMÁTICO se mueve con nuestro propio precio («el mayor de los
    // precios + 25 %»), así que subir hasta él no tiene fin: simulado, de 20 a 324 € en 4 días. Hace falta una referencia del mercado: el rival
    // más caro + el extra del techo; y si nadie más vende, no se sube solo (con un techo puesto a mano, sí: hasta él)
    if (porEncima.length === 0 && !foepArriba && lim.techoAuto) {
      if (todos.length === 0) return mantener('Tenemos la Buy Box y nadie más vende: sin nadie con quien compararse no se sube solo (pon un techo a mano si quieres que suba hasta él)')
      const refMercado = abajoCent(Math.max(...todos) * (1 + reglas.techoExtraPct / 100))
      if (refMercado < tope) { tope = refMercado; porque = `un ${reglas.techoExtraPct} % por encima del rival más caro` }
    }
    // BLINDAJE: en un día no sube más de un SUBIDA_MAX_DIA_PCT sobre el precio más bajo de hoy
    if (t.precioMinHoy != null && t.precioMinHoy > 0) {
      const maxDia = abajoCent(t.precioMinHoy * (1 + SUBIDA_MAX_DIA_PCT / 100))
      if (maxDia < tope) { tope = maxDia; porque = `la subida máxima del día (${SUBIDA_MAX_DIA_PCT} % sobre ${t.precioMinHoy.toFixed(2)})` }
    }
    const unPaso = arribaCent(actual * (1 + reglas.pasoSubidaPct / 100))
    const nuevo = Math.min(tope, unPaso)
    if (nuevo - actual < 0.01) return mantener(`Tenemos la Buy Box y no hay hueco para subir (tope: ${porque})`)
    return { accion: 'subir', precio: redondear(nuevo), motivo: `Tenemos la Buy Box: se sube un paso (hasta ${porque})`, limites: lim, ganar }
  }

  /* ---------- sin la Buy Box ---------- */
  if (l.amazonVende === 'si' && reglas.noCompetirAmazon) return mantener('Amazon vende en este producto: no se compite con él (Ajustes)')
  if (l.buybox === 'de_otro' && l.vendedorBuybox && reglas.vendedoresIgnorados.includes(l.vendedorBuybox)) return mantener('La Buy Box la tiene un vendedor que se ignora (Ajustes)')
  if (p.estrategia === 'solo_subir') return mantener('No tenemos la Buy Box (estrategia «Solo subir»: no baja)')
  // BLINDAJE: las últimas unidades no se malvenden, y una guerra de precios no se alimenta
  if (reglas.stockMinimo > 0 && l.stock != null && l.stock <= reglas.stockMinimo) return mantener(`Quedan ${l.stock} ${l.stock === 1 ? 'unidad' : 'unidades'}: con tan poco stock no se baja`)
  if ((t.bajadasHoy ?? 0) >= reglas.maxBajadasDia) return mantener(`Freno a la guerra de precios: ya ha bajado ${t.bajadasHoy} veces hoy (máx. ${reglas.maxBajadasDia}); mañana sigue`)
  // BLINDAJE: Amazon ya nos la está dando a ratos a este precio y el otro está casi igual: bajar solo haría que baje él (guerra de precios)
  if ((p.estrategia === 'ganar' || p.estrategia === 'margen') && l.buybox === 'de_otro' && l.precioBuybox != null) {
    const cuota = cuotaHoy(t, actual)
    const suyo = l.precioBuybox + (l.envioBuybox ?? 0)
    const nuestro = actual + (l.envioNuestro ?? 0)
    const dif = nuestro > 0 ? ((nuestro - suyo) / nuestro) * 100 : Infinity
    if (cuota != null && cuota * 100 >= REPARTO.cuotaParaNoBajarPct && dif >= 0 && dif <= REPARTO.difMaxPct) {
      return mantener(`La Buy Box se reparte: hoy ha sido nuestra en ${t.ganadasHoy ?? 0} de ${t.lecturasHoy} lecturas (${Math.round(cuota * 100)} %) a este precio, y quien la tiene ahora está solo un ${dif.toFixed(1)} % más barato. Bajar solo haría que baje él también`)
    }
  }

  // BLINDAJE (8 dic 2026): Amazon dice que esta oferta no puede ser la destacada a ningún precio: ni bajar para ganar ni igualar sirven
  if (l.foepNoElegible) return mantener(`${ganar.texto}: bajar no serviría`)

  let objetivo: number | null
  let motivo: string
  if (p.estrategia === 'igualar') {
    objetivo = l.precioBuybox
    motivo = 'Se iguala el precio de la Buy Box'
  } else {
    objetivo = ganar.precio
    motivo = ganar.como === 'foep' ? 'Se baja al precio al que Amazon dice que se gana' : 'Se baja a lo justo para ganar la Buy Box'
    if (objetivo != null && p.estrategia === 'agresiva') {
      objetivo = abajoCent(objetivo * 0.99)
      motivo += ' (agresiva: un 1 % más)'
    }
  }
  if (objetivo == null) {
    if (ganar.como === 'no_es_precio') return mantener(`${ganar.texto}: bajar no la traería`)
    if (ganar.como === 'sin_rivales') {
      // Nadie compite y aun así no es nuestra (p. ej., Amazon no destaca ninguna): se prueba a subir si hay hueco
      return mantener('Sin rivales y sin Buy Box: Amazon no destaca ninguna oferta (revisar precio de referencia o la ficha)')
    }
    return mantener('No se sabe a qué precio se gana')
  }
  if (objetivo < lim.suelo) {
    if (!(reglas.siNoAlcanza === 'suelo' && actual > lim.suelo)) return mantener(`Para ganar habría que bajar a ${objetivo.toFixed(2)}, por debajo del suelo (${lim.suelo.toFixed(2)}): no se baja`)
    // «Ponerse en el suelo»: sigue el MISMO camino que el resto, con el freno de la bajada máxima del día (antes salía directo y se lo saltaba:
    // lo encontró la prueba a fuerza bruta, motor.azar.prueba.ts)
    motivo = `Para ganar habría que bajar a ${objetivo.toFixed(2)}, por debajo del suelo: se queda en el suelo (${lim.suelo.toFixed(2)})`
    objetivo = lim.suelo
  }
  objetivo = Math.min(objetivo, lim.techo)
  // BLINDAJE: en un día no baja más del X % sobre el precio más alto de hoy (un dato malo o una guerra no lo hunden en una tarde)
  let notaDia = ''
  if (t.precioMaxHoy != null && t.precioMaxHoy > 0 && objetivo < actual) {
    const minDia = arribaCent(t.precioMaxHoy * (1 - reglas.bajadaMaxDiaPct / 100))
    if (objetivo < minDia) {
      if (minDia >= actual) return mantener(`Ya ha bajado hoy el máximo del día (${reglas.bajadaMaxDiaPct} % desde ${t.precioMaxHoy.toFixed(2)}); mañana sigue`)
      objetivo = Math.max(minDia, lim.suelo)
      notaDia = ` (limitado a la bajada máxima del día, ${reglas.bajadaMaxDiaPct} %)`
    }
  }
  if (Math.abs(objetivo - actual) < 0.01) return mantener('Ya está al precio para ganar; esperando a que Amazon la dé')
  // Sin la Buy Box nunca se SUBE para «ganarla»: si el precio de ganar está por encima, ya somos baratos y lo que falta no es precio
  if (objetivo > actual && p.estrategia !== 'igualar') return mantener(`Ya estamos por debajo del precio de ganar (${objetivo.toFixed(2)}): no se pierde por precio`)
  return paso(actual, objetivo, reglas, lim, ganar, motivo + notaDia)
}

/** Va hacia `objetivo` respetando el cambio máximo de golpe */
function paso(actual: number, objetivo: number, reglas: Reglas, lim: Limites, ganar: PrecioGanar, motivo: string): Decision {
  const max = reglas.maxCambioPct / 100
  let precio = objetivo
  let nota = ''
  if (objetivo < actual && objetivo < actual * (1 - max)) {
    precio = arribaCent(actual * (1 - max))
    nota = ` (por pasos: como mucho un ${reglas.maxCambioPct} % de golpe)`
  } else if (objetivo > actual && objetivo > actual * (1 + max)) {
    precio = abajoCent(actual * (1 + max))
    nota = ` (por pasos: como mucho un ${reglas.maxCambioPct} % de golpe)`
  }
  if (lim.suelo != null) precio = Math.max(precio, lim.suelo)
  if (lim.techo != null) precio = Math.min(precio, lim.techo)
  precio = redondear(precio)
  return { accion: precio < actual ? 'bajar' : precio > actual ? 'subir' : 'mantener', precio: precio === actual ? null : precio, motivo: motivo + nota, limites: lim, ganar }
}

/* ------------------------------------------------------------------ */
/* FBA o FBM                                                           */
/* ------------------------------------------------------------------ */

export interface ComparacionCanal {
  /** El precio de referencia: el de ganar o, si se tiene, el actual */
  precio: number | null
  fba: Margen | null
  fbm: Margen | null
  /** Qué canal deja más margen al precio de ganar. null = no se puede decir */
  mejor: 'FBA' | 'FBM' | null
  /** ¿Puede ganar una oferta sin Prime? Solo si la Buy Box la tiene alguien sin Prime o no hay rivales con Prime */
  fbmPuedeGanar: boolean
  texto: string
}

export function compararCanales(l: Lectura, ganar: PrecioGanar, p: Producto, com: Comisiones, reglas: Reglas): ComparacionCanal {
  const precio = ganar.precio ?? l.precioBuybox ?? l.precioNuestro
  const fba = margenA(precio, p.coste, com, reglas, 'FBA', 'fba')
  // En FBM, el envío que paga el comprador es el de nuestra oferta si ya vamos por FBM (si vamos por FBA no se sabe cuál cobraría la plantilla)
  const fbm = margenA(precio, p.coste, com, { ...reglas, envioFbm: reglas.envioFbm ?? 0 }, 'FBM', 'fbm', l.canalNuestro === 'FBA' ? null : l.envioNuestro)
  const rs = rivales(l, reglas)
  // Amazon dio un FOEP para NUESTRA oferta FBM: a ese precio la destacada sería la nuestra sin Prime. Es la prueba que manda sobre «van todos con Prime»
  const foepFbm = l.canalNuestro === 'FBM' && ganar.como === 'foep' && ganar.precio != null
  const fbmPuedeGanar = foepFbm || (l.canalBuybox != null && !esPrime(l.canalBuybox)) || !rs.some((o) => esPrime(o.c))
  let mejor: ComparacionCanal['mejor'] = null
  if (fba && fbm) mejor = fbm.importe > fba.importe && fbmPuedeGanar ? 'FBM' : 'FBA'
  else if (fba) mejor = 'FBA'
  else if (fbm && fbmPuedeGanar) mejor = 'FBM'
  // Si el canal elegido no deja dinero a ese precio, no hay «mejor»: no compensa en ninguno
  const margenMejor = mejor === 'FBA' ? fba?.importe : mejor === 'FBM' ? fbm?.importe : null
  const sinMargen = mejor != null && (margenMejor ?? 0) <= 0
  if (sinMargen) mejor = null
  const texto =
    sinMargen
      ? `A ${precio?.toFixed(2) ?? '?'} no deja margen en ningún canal (FBA ${fba ? fba.importe.toFixed(2) : '—'}, FBM ${fbm ? fbm.importe.toFixed(2) : '—'})`
      : mejor == null
      ? 'Falta el coste o las comisiones para comparar'
      : mejor === 'FBM'
        ? `${foepFbm ? `Amazon dice que por FBM se gana a ${ganar.precio!.toFixed(2)}: ` : 'Con FBM se gana y '}deja ${fbm!.importe.toFixed(2)} por unidad (FBA ${fba ? fba.importe.toFixed(2) : '—'})`
        : fbmPuedeGanar
          ? `FBA deja más (${fba!.importe.toFixed(2)} frente a ${fbm ? fbm.importe.toFixed(2) : '—'} con FBM)`
          : `Los rivales van con Prime: sin FBA es difícil ganar. FBA deja ${fba ? fba.importe.toFixed(2) : '—'}`
  return { precio, fba, fbm, mejor, fbmPuedeGanar, texto }
}

/* ------------------------------------------------------------------ */
/* Cada cuánto se vuelve a leer                                         */
/* ------------------------------------------------------------------ */

export interface Frecuencias { disputadosMin: number; ganadosMin: number; restoMin: number; sinStockMin: number }

/** Lo disputado (dinámico y sin Buy Box, o con rivales pegados) cada pocos minutos; lo ganado y estable, menos; lo que no se vende, poco */
export function proximaLectura(dinamico: boolean, l: Pick<Lectura, 'buybox' | 'hayOferta'>, conStock: boolean, f: Frecuencias, ahora: number): number {
  if (!conStock || !l.hayOferta) return ahora + f.sinStockMin * 60_000
  if (!dinamico) return ahora + f.restoMin * 60_000
  if (l.buybox === 'nuestra') return ahora + f.ganadosMin * 60_000
  return ahora + f.disputadosMin * 60_000
}

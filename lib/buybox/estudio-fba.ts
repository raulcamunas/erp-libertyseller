/**
 * BUY BOX · EL ESTUDIO «MÁNDALO A FBA». PURO (lo usan el servidor, la pantalla y las pruebas).
 *
 * 8 dic 2026, Raúl: «que el apartado de FBA me haga un estudio de ventas de esos ASIN potenciales y me diga: manda esto a FBA porque vas a ganar
 * la Buy Box y además vas a poder ganar X, porque este listing tiene X visitas y tú te llevarías X».
 *
 * Para cada producto que hoy va por FBM y tiene stock en el almacén:
 *   1. A QUÉ PRECIO SE GANA CON FBA: la oferta Prime más barata puesta en casa menos un paso (con FBA el envío es gratis). Si quien tiene la Buy Box
 *      no es Prime, a su precio. Ese precio tiene que estar por encima del SUELO con FBA (coste + llevarlo a Amazon + comisión + tarifa FBA + el
 *      margen mínimo de la cuenta).
 *   2. QUÉ PARTE DE LA BUY BOX TE LLEVARÍAS: Amazon la reparte entre las ofertas Prime que van a precio parecido (±2 %). Si un rival tiene
 *      repricer (reacciona a nuestras bajadas) os la repartís; si vende Amazon, casi nada. Keepa dice qué parte se llevaron las ofertas FBA en
 *      los últimos 30 días: si es poca, el Prime no decide este listing y se rebaja.
 *   3. CUÁNTO SE VENDE EN EL LISTING: visitas al mes (informe de Ventas y tráfico de Amazon) × conversión (la tuya cuando tienes la Buy Box, o la
 *      de la cuenta). Si Amazon dice «X comprados el mes pasado», como mínimo eso. Sin visitas, lo de Keepa (caídas del ranking ≈ pedidos).
 *   4. CUÁNTO GANARÍAS: unidades al mes con FBA × margen por unidad con FBA, frente a lo que te deja hoy por FBM. La diferencia, al mes.
 *   5. CUÁNTAS MANDAR: lo que venderías en `coberturaDias`, sin pasar del stock del almacén.
 * Todo con sus razones en frases, y un veredicto: «manda», «prueba con pocas», «no compensa» o «faltan datos».
 */
import { margenA, precioParaGanancia, precioParaMargen, gananciaMinima, type Canal, type Comisiones, type Oferta, type Producto, type Reglas } from './motor'

export type Veredicto = 'manda' | 'prueba' | 'no_compensa' | 'sin_datos'
export type Confianza = 'alta' | 'media' | 'baja'

export interface TraficoAsin {
  /** Días que cubre el informe */
  dias: number
  visitas: number
  sesiones: number
  /** % de las visitas con la Buy Box nuestra (0–100). null = no viene */
  buyboxPct: number | null
  unidades: number
}

export interface MercadoKeepa {
  /** «X comprados el mes pasado» (Amazon). null = no lo enseña */
  ventasMes: number | null
  /** Caídas del ranking en 30 días (≈ pedidos, por lo bajo) */
  caidas30: number | null
  /** Qué parte de la Buy Box de 30 días se llevaron ofertas FBA (0–100) */
  cuotaFba30: number | null
  amazonVende: boolean | null
}

export interface PerfilRival { reacciones: number; buyboxPct: number }

export interface EntradaEstudio {
  precioNuestro: number | null
  envioNuestro: number | null
  /** Unidades en el almacén (FBM) que se podrían mandar */
  stock: number
  /** Coste por unidad en la moneda del país (null = sin coste) */
  coste: number | null
  com: Comisiones
  reglas: Reglas
  /** Lo que manda en el margen del producto (su % o sus euros) */
  producto: Pick<Producto, 'margenMinPct' | 'margenMinEur'>
  buybox: 'nuestra' | 'de_otro' | 'nadie' | 'desconocido' | null
  precioBuybox: number | null
  envioBuybox: number | null
  canalBuybox: Canal | null
  vendedorBuybox: string | null
  ofertas: readonly Oferta[]
  amazonVende: string | null
  /** Vendedores que son Amazon (además del que diga la lectura) */
  vendedoresAmazon: readonly string[]
  /** Hoy, de las lecturas del motor: qué parte de las veces la Buy Box era nuestra (0–1). null = sin lecturas hoy */
  cuotaLecturas: number | null
  trafico: TraficoAsin | null
  mercado: MercadoKeepa | null
  rivales: ReadonlyMap<string, PerfilRival>
  /** Unidades por visita con la Buy Box de la cuenta (mediana de sus productos). null = sin datos */
  conversionCuenta: number | null
  /** Lo que cuesta llevar una unidad a Amazon, en la moneda del país */
  costeLlevar: number
  coberturaDias: number
  /** Amazon (FOEP) dice que NUESTRA oferta FBM gana la Buy Box a este precio o menos. null = no lo dice o no se le ha preguntado */
  foepFbm?: number | null
}

export interface EstudioFba {
  veredicto: Veredicto
  confianza: Confianza
  /** El precio para ganar con FBA */
  precioFba: number | null
  /** El suelo con FBA (al margen mínimo de la cuenta) */
  sueloFba: number | null
  margenFbaUd: number | null
  margenHoyUd: number | null
  /** Parte de la Buy Box que te llevarías con FBA (0–1) y la de hoy */
  cuota: number
  cuotaHoy: number | null
  visitasMes: number | null
  conversion: number | null
  /** Unidades al mes del listing entero (todos los vendedores) y de dónde sale */
  demandaMes: number | null
  demandaFuente: 'visitas' | 'keepa_comprados' | 'keepa_ranking' | 'nuestras_ventas' | null
  udsMesFba: number
  udsMesHoy: number
  gananciaMesFba: number
  gananciaMesHoy: number
  /** Lo que ganarías de más al mes con FBA (puede ser negativo), SI SE MANTIENE CON STOCK: el potencial del listing */
  extraMes: number
  /** Unidades que mandar */
  mandar: number
  /** Lo que deja ESTE envío (las `mandar` unidades vendidas por FBA) y en cuántos días se vende; y cuánto tardarían por FBM al ritmo de hoy */
  gananciaEnvio: number
  diasEnVender: number | null
  diasEnVenderHoy: number | null
  /** No hay stock para cubrir los días de venta: el potencial al mes es mayor que lo que da este envío */
  limitadoPorStock: boolean
  /** Las razones, en frases, para enseñar tal cual */
  razones: string[]
  /** Lo que puede salir mal */
  riesgos: string[]
  /** La otra forma de ganarla: por FBM al precio que da Amazon (FOEP), si deja margen. Contra esto se compara FBA (y no contra lo de hoy) */
  fbmAmazon?: { precio: number; margenUd: number; udsMes: number; gananciaMes: number } | null
}

const esPrime = (c: Canal | null | undefined) => c === 'FBA' || c === 'SFP'
const r2 = (x: number) => Math.round(x * 100) / 100
const abajoCent = (x: number) => Math.floor(x * 100 + 1e-6) / 100
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const dinero = (x: number) => x.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const entero = (x: number) => Math.round(x).toLocaleString('es-ES')

/** Una conversión fuera de esto es un dato malo (o un listing rarísimo): se recorta */
export const CONVERSION_MIN = 0.005
export const CONVERSION_MAX = 0.35
/** Sin nada mejor: 5 unidades por cada 100 visitas con la Buy Box */
export const CONVERSION_POR_DEFECTO = 0.05
/** Por debajo de esto al mes no merece el viaje a Amazon (en la moneda del país) */
export const EXTRA_MINIMO_MES = 25
/** Cuánto se lleva cada oferta Prime a menos de un 2 % de la tuya (siendo tú la más barata): con una, te quedas ~63 %; con dos, ~50 % */
export const PESO_PRIME_CERCA = 0.35
/** Si las ofertas FBA no se llevaron ni esto de la Buy Box en 30 días, el Prime no la decide aquí */
export const CUOTA_FBA_BAJA = 40

/** La conversión de un ASIN con la Buy Box: unidades ÷ visitas en las que la Buy Box era nuestra. null si hay poca muestra */
export function conversionDe(t: TraficoAsin | null): number | null {
  if (!t || t.buyboxPct == null || t.buyboxPct < 10 || t.unidades < 3) return null
  const visitasBB = t.visitas * (t.buyboxPct / 100)
  if (!(visitasBB >= 20)) return null
  return clamp(t.unidades / visitasBB, CONVERSION_MIN, CONVERSION_MAX)
}

/** La conversión de referencia de una cuenta: la mediana de sus ASIN con muestra. null si hay menos de 3 */
export function conversionDeCuenta(traficos: ReadonlyArray<TraficoAsin>): number | null {
  const xs = traficos.map(conversionDe).filter((x): x is number => x != null).sort((a, b) => a - b)
  if (xs.length < 3) return null
  const m = xs.length >> 1
  return xs.length % 2 ? xs[m] : (xs[m - 1] + xs[m]) / 2
}

/** A qué precio se gana la Buy Box yendo por FBA. null = no hay a quién ganar (o no se sabe) */
export function precioParaGanarConFba(e: Pick<EntradaEstudio, 'ofertas' | 'precioBuybox' | 'envioBuybox' | 'canalBuybox' | 'vendedorBuybox' | 'precioNuestro' | 'reglas'>): { precio: number | null; texto: string } {
  const ign = new Set(e.reglas.vendedoresIgnorados)
  const rivales = e.ofertas.filter((o) => !o.n && o.p != null && !ign.has(o.v))
  const primes = rivales.filter((o) => esPrime(o.c)).map((o) => (o.p ?? 0) + (o.e ?? 0))
  const paso = e.reglas.pasoBajada
  const candidatos: Array<{ precio: number; texto: string }> = []
  if (primes.length > 0) {
    const min = Math.min(...primes)
    candidatos.push({ precio: abajoCent(min - paso), texto: `la oferta Prime más barata está a ${dinero(min)}` })
  }
  if (e.precioBuybox != null && !esPrime(e.canalBuybox) && !(e.vendedorBuybox && ign.has(e.vendedorBuybox))) {
    // Quien la tiene no va con Prime: con Prime se gana a su precio puesto en casa (o algo más con la ventaja Prime de Ajustes)
    const landed = e.precioBuybox + (e.envioBuybox ?? 0)
    const vp = e.reglas.ventajaPrimePct / 100
    candidatos.push({ precio: abajoCent(vp > 0 ? landed * (1 + vp) : landed - paso), texto: `la Buy Box la tiene una oferta sin Prime a ${dinero(landed)} con envío` })
  }
  if (candidatos.length === 0) {
    if (rivales.length === 0 && e.precioNuestro != null) return { precio: e.precioNuestro, texto: 'no hay rivales: la Buy Box sería tuya a tu precio' }
    return { precio: null, texto: 'no se sabe a qué precio se gana' }
  }
  const mejor = candidatos.reduce((a, b) => (b.precio < a.precio ? b : a))
  return mejor.precio > 0 ? mejor : { precio: null, texto: 'no se sabe a qué precio se gana' }
}

/** Qué parte de la Buy Box te llevarías con FBA a `precio`, y por qué (0–1) */
export function cuotaConFba(e: Pick<EntradaEstudio, 'ofertas' | 'reglas' | 'rivales' | 'mercado' | 'amazonVende' | 'vendedoresAmazon' | 'vendedorBuybox'>, precio: number): { cuota: number; razones: string[]; riesgos: string[] } {
  const razones: string[] = []
  const riesgos: string[] = []
  const ign = new Set(e.reglas.vendedoresIgnorados)
  const amazon = new Set(e.vendedoresAmazon)
  const rivales = e.ofertas.filter((o) => !o.n && o.p != null && !ign.has(o.v))
  const amazonEsta = e.amazonVende === 'si' || rivales.some((o) => amazon.has(o.v)) || (e.vendedorBuybox != null && amazon.has(e.vendedorBuybox)) || e.mercado?.amazonVende === true
  if (amazonEsta) {
    riesgos.push('Amazon vende este producto: casi siempre se queda la Buy Box')
    return { cuota: 0.08, razones, riesgos }
  }
  // Siendo la Prime más barata te la llevas casi siempre, pero las Prime a menos de un 2 % se llevan algo (Amazon la turna entre ofertas parecidas)
  const cerca = rivales.filter((o) => esPrime(o.c) && Math.abs((o.p ?? 0) + (o.e ?? 0) - precio) / precio <= 0.02)
  let cuota = 0.85 / (1 + PESO_PRIME_CERCA * cerca.length)
  if (cerca.length === 0) razones.push('serías la única oferta Prime a ese precio')
  else razones.push(`serías la oferta Prime más barata, con ${cerca.length} ${cerca.length === 1 ? 'otra' : 'otras'} a menos de un 2 % (se llevarán algo a ratos)`)
  const conRepricer = rivales.filter((o) => esPrime(o.c) && (e.rivales.get(o.v)?.reacciones ?? 0) >= 3)
  if (conRepricer.length > 0 && cerca.length === 0) {
    cuota = Math.min(cuota, 0.5)
    riesgos.push(`${conRepricer.length === 1 ? 'Un rival Prime tiene' : `${conRepricer.length} rivales Prime tienen`} repricer: bajará tras de ti y os la repartiréis`)
  }
  const fba30 = e.mercado?.cuotaFba30
  if (fba30 != null) {
    if (fba30 >= 70) razones.push(`en los últimos 30 días las ofertas FBA se llevaron el ${Math.round(fba30)} % de la Buy Box`)
    else if (fba30 < CUOTA_FBA_BAJA) {
      cuota *= 0.6
      riesgos.push(`en 30 días las ofertas FBA solo se llevaron el ${Math.round(fba30)} % de la Buy Box: aquí el Prime no lo decide todo`)
    }
  }
  return { cuota: clamp(cuota, 0.03, 0.9), razones, riesgos }
}

export function estudiarFba(e: EntradaEstudio): EstudioFba {
  const razones: string[] = []
  const riesgos: string[] = []
  const vacio = (veredicto: Veredicto, motivo: string, extra: Partial<EstudioFba> = {}): EstudioFba => ({
    veredicto, confianza: 'baja', precioFba: null, sueloFba: null, margenFbaUd: null, margenHoyUd: null, cuota: 0, cuotaHoy: null, visitasMes: null, conversion: null,
    demandaMes: null, demandaFuente: null, udsMesFba: 0, udsMesHoy: 0, gananciaMesFba: 0, gananciaMesHoy: 0, extraMes: 0, mandar: 0,
    gananciaEnvio: 0, diasEnVender: null, diasEnVenderHoy: null, limitadoPorStock: false, razones: [motivo], riesgos: [], ...extra,
  })
  if (e.coste == null || !(e.coste > 0)) return vacio('sin_datos', 'Falta el coste del producto (Ventas › Productos)')
  if (e.com.refPct == null) return vacio('sin_datos', 'Faltan las comisiones de Amazon (llegan con las lecturas)')
  if (!(Number(e.com.fbaSiFba) > 0)) return vacio('sin_datos', 'Falta la tarifa FBA de este producto (llega con las lecturas)')
  if (!(e.stock > 0)) return vacio('sin_datos', 'No hay stock en el almacén para mandar')

  // ---------- 1. precio para ganar con FBA y suelo con FBA ----------
  const costeFba = e.coste + e.costeLlevar
  const comFba: Comisiones = { ...e.com, fba: e.com.fbaSiFba }
  const min = gananciaMinima(e.producto, e.reglas)
  const sueloFba = min.tipo === 'eur' ? precioParaGanancia(min.valor, costeFba, comFba, e.reglas, 'FBA') : precioParaMargen(min.valor, costeFba, comFba, e.reglas, 'FBA')
  const ganar = precioParaGanarConFba(e)
  const precioFba = ganar.precio
  // Hoy, por FBM, a tu precio
  const margenHoy = margenA(e.precioNuestro, e.coste, e.com, e.reglas, 'FBM', 'actual', e.envioNuestro)
  const margenHoyUd = margenHoy?.importe ?? null
  if (precioFba == null) return vacio('sin_datos', 'No se sabe a qué precio se gana la Buy Box (sin rivales leídos)', { sueloFba, margenHoyUd })
  const mFba = margenA(precioFba, costeFba, comFba, e.reglas, 'FBA', 'fba')
  const margenFbaUd = mFba?.importe ?? null

  // ---------- 2. la parte de la Buy Box ----------
  const q = cuotaConFba(e, precioFba)
  const traficoBB = e.trafico?.buyboxPct != null ? e.trafico.buyboxPct / 100 : null
  const cuotaHoy = traficoBB ?? e.cuotaLecturas
  // Con FBA no te llevarías menos de lo que ya te llevas por FBM
  const cuota = Math.max(q.cuota, cuotaHoy ?? 0)

  // ---------- 3. la demanda del listing ----------
  const visitasMes = e.trafico && e.trafico.dias > 0 ? Math.round((e.trafico.visitas * 30) / e.trafico.dias) : null
  const propia = conversionDe(e.trafico)
  const conversion = propia ?? e.conversionCuenta ?? (visitasMes != null ? CONVERSION_POR_DEFECTO : null)
  let demandaMes: number | null = null
  let demandaFuente: EstudioFba['demandaFuente'] = null
  if (visitasMes != null && visitasMes > 0 && conversion != null) {
    demandaMes = visitasMes * conversion
    demandaFuente = 'visitas'
  }
  const km = e.mercado
  if (km?.ventasMes != null && km.ventasMes > 0 && (demandaMes == null || km.ventasMes > demandaMes)) {
    demandaMes = km.ventasMes
    demandaFuente = 'keepa_comprados'
  }
  if (demandaMes == null && km?.caidas30 != null && km.caidas30 > 0) {
    demandaMes = km.caidas30
    demandaFuente = 'keepa_ranking'
  }
  // Lo que ya vendes tú es lo mínimo que vende el listing
  const udsMesHoy = e.trafico && e.trafico.dias > 0 ? (e.trafico.unidades * 30) / e.trafico.dias : 0
  if (udsMesHoy > 0 && cuotaHoy != null && cuotaHoy > 0.1) {
    const porTi = udsMesHoy / cuotaHoy
    if (demandaMes == null || porTi > demandaMes) { demandaMes = porTi; demandaFuente = 'nuestras_ventas' }
  }

  const base = { precioFba, sueloFba, margenFbaUd, margenHoyUd, cuota, cuotaHoy, visitasMes, conversion, demandaMes: demandaMes != null ? Math.round(demandaMes * 10) / 10 : null, demandaFuente }

  // ---------- por qué no ----------
  if (sueloFba != null && precioFba < sueloFba) {
    return { ...vacio('no_compensa', `Para ganar con FBA habría que ponerlo a ${dinero(precioFba)} y tu suelo con FBA es ${dinero(sueloFba)} (${ganar.texto})`), ...base, riesgos: q.riesgos }
  }
  if (margenFbaUd == null || margenFbaUd <= 0) {
    return { ...vacio('no_compensa', `A ${dinero(precioFba)} con FBA no deja margen (${margenFbaUd != null ? dinero(margenFbaUd) : '—'} por unidad)`), ...base, riesgos: q.riesgos }
  }
  if (demandaMes == null) {
    return { ...vacio('sin_datos', 'Sin visitas ni ventas del listing todavía (llegan con el informe de Ventas y tráfico y con Keepa)'), ...base, riesgos: q.riesgos }
  }

  // ---------- 4. el dinero ----------
  const udsMesFba = demandaMes * cuota
  const gananciaMesFba = udsMesFba * margenFbaUd
  const gananciaMesHoy = udsMesHoy * Math.max(0, margenHoyUd ?? 0)
  // La otra forma de ganarla: Amazon dice a qué precio gana nuestra oferta FBM. Si deja margen (y no baja del suelo con FBM), FBA se compara
  // contra eso y no contra lo de hoy. Con la misma parte de la Buy Box que con FBA: es prudente (la destacada sería la nuestra)
  let fbmAmazon: EstudioFba['fbmAmazon'] = null
  if (e.foepFbm != null && e.foepFbm > 0) {
    const precioFbm = abajoCent(e.foepFbm)
    const m = margenA(precioFbm, e.coste, e.com, e.reglas, 'FBM', 'actual', e.envioNuestro)
    const sueloFbm = min.tipo === 'eur' ? precioParaGanancia(min.valor, e.coste, e.com, e.reglas, 'FBM', e.envioNuestro) : precioParaMargen(min.valor, e.coste, e.com, e.reglas, 'FBM', e.envioNuestro)
    if (m && m.importe > 0 && (sueloFbm == null || precioFbm >= sueloFbm - 0.005)) {
      const udsMes = demandaMes * Math.max(cuota, cuotaHoy ?? 0)
      fbmAmazon = { precio: precioFbm, margenUd: r2(m.importe), udsMes: r2(udsMes), gananciaMes: r2(udsMes * m.importe) }
    }
  }
  const alternativaMes = Math.max(gananciaMesHoy, fbmAmazon?.gananciaMes ?? 0)
  const extraMes = gananciaMesFba - alternativaMes
  const necesarias = Math.ceil((udsMesFba / 30) * e.coberturaDias)
  const mandar = Math.max(1, Math.min(e.stock, necesarias))
  const limitadoPorStock = e.stock < necesarias
  const gananciaEnvio = mandar * margenFbaUd
  const diasEnVender = udsMesFba > 0 ? Math.max(1, Math.round(mandar / (udsMesFba / 30))) : null
  const diasEnVenderHoy = udsMesHoy > 0 ? Math.round(mandar / (udsMesHoy / 30)) : null

  // ---------- las razones, en orden ----------
  const quien = e.buybox === 'nuestra' ? 'Hoy la Buy Box es tuya a ratos' : e.precioBuybox != null ? `Hoy la Buy Box la tiene ${esPrime(e.canalBuybox) ? 'una oferta Prime' : 'una oferta sin Prime'} a ${dinero(e.precioBuybox + (e.envioBuybox ?? 0))}` : 'Hoy nadie tiene la Buy Box'
  // Si quien tiene la Buy Box es la Prime más barata, el paréntesis repetiría su precio
  const repetido = e.precioBuybox != null && ganar.texto.includes(dinero(e.precioBuybox + (e.envioBuybox ?? 0)))
  razones.push(`${quien}. Con FBA a ${dinero(precioFba)}${repetido ? '' : ` (${ganar.texto})`} ${q.razones[0] ?? 'competirías con Prime'}${sueloFba != null ? `; tu suelo con FBA es ${dinero(sueloFba)}` : ''}.`)
  for (const r of q.razones.slice(1)) razones.push(r.charAt(0).toUpperCase() + r.slice(1) + '.')
  if (visitasMes != null) razones.push(`El listing tiene ~${entero(visitasMes)} visitas al mes y convierte ~${((conversion ?? 0) * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} % ${propia != null ? '(lo tuyo cuando tienes la Buy Box)' : e.conversionCuenta != null ? '(la media de la cuenta)' : '(estimado)'}.`)
  if (km?.ventasMes != null) razones.push(`Amazon dice que se compraron ${entero(km.ventasMes)}+ el mes pasado.`)
  else if (demandaFuente === 'keepa_ranking') razones.push(`Keepa ve ${entero(km?.caidas30 ?? 0)} caídas del ranking en 30 días (≈ pedidos, por lo bajo).`)
  razones.push(`Te llevarías ~${Math.round(cuota * 100)} % de la Buy Box: ~${entero(udsMesFba)} uds/mes a ${dinero(margenFbaUd)} = ${dinero(gananciaMesFba)} al mes${gananciaMesHoy > 0 ? ` (hoy por FBM, ${dinero(gananciaMesHoy)})` : ''}.`)
  // Va la segunda (la tarjeta enseña dos sin abrirla): cambia la decisión
  if (fbmAmazon) {
    razones.splice(1, 0, fbmAmazon.gananciaMes >= gananciaMesFba
      ? `Amazon dice que por FBM también ganas la Buy Box bajando a ${dinero(fbmAmazon.precio)}: dejarías ${dinero(fbmAmazon.margenUd)} por unidad (con FBA, ${dinero(margenFbaUd)}). Mejor bajar el precio (o encender el dinámico) que mandarlo.`
      : `Amazon dice que por FBM también la ganarías bajando a ${dinero(fbmAmazon.precio)} (${dinero(fbmAmazon.margenUd)} por unidad, ~${dinero(fbmAmazon.gananciaMes)} al mes); con FBA dejas ${dinero(margenFbaUd)} por unidad, ~${dinero(extraMes)} más al mes.`)
  }
  if (diasEnVender != null) razones.push(`Este envío (${entero(mandar)} ${mandar === 1 ? 'unidad' : 'unidades'}) deja ${dinero(gananciaEnvio)} y se vende en ~${entero(diasEnVender)} ${diasEnVender === 1 ? 'día' : 'días'}${diasEnVenderHoy != null ? `; por FBM, al ritmo de hoy, tardarías ~${diasEnVenderHoy >= 60 ? `${entero(diasEnVenderHoy / 30)} meses` : `${entero(diasEnVenderHoy)} días`}` : ''}.`)
  riesgos.push(...q.riesgos)
  if (limitadoPorStock) riesgos.push(`Solo tienes ${entero(e.stock)} ${e.stock === 1 ? 'unidad' : 'unidades'} en el almacén: lo de «al mes» es reponiéndolo`)
  if (e.costeLlevar === 0) riesgos.push('No cuenta lo que cuesta llevarlo a Amazon ni el almacenaje (ponlo en Ajustes)')

  // ---------- 5. confianza y veredicto ----------
  const conVisitas = visitasMes != null && visitasMes >= 60
  const conKeepa = km != null && (km.cuotaFba30 != null || km.ventasMes != null || km.caidas30 != null)
  const confianza: Confianza = conVisitas && (conKeepa || propia != null) ? 'alta' : conVisitas || conKeepa ? 'media' : 'baja'
  const veredicto: Veredicto = extraMes <= 0 || cuota < 0.15
    ? 'no_compensa'
    : extraMes >= EXTRA_MINIMO_MES && cuota >= 0.35 && confianza !== 'baja'
      ? 'manda'
      : 'prueba'
  if (veredicto === 'no_compensa' && extraMes <= 0) {
    razones.push(fbmAmazon && fbmAmazon.gananciaMes > gananciaMesHoy
      ? `Con FBA ganarías ${dinero(gananciaMesFba)} al mes, no más que por FBM al precio que da Amazon (${dinero(fbmAmazon.gananciaMes)}): no compensa.`
      : `Con FBA ganarías ${dinero(gananciaMesFba)} al mes, no más que hoy por FBM: no compensa.`)
  }
  return {
    veredicto, confianza, ...base, udsMesFba: r2(udsMesFba), udsMesHoy: r2(udsMesHoy), gananciaMesFba: r2(gananciaMesFba), gananciaMesHoy: r2(gananciaMesHoy), extraMes: r2(extraMes), mandar,
    gananciaEnvio: r2(gananciaEnvio), diasEnVender, diasEnVenderHoy, limitadoPorStock, razones, riesgos, fbmAmazon,
  }
}

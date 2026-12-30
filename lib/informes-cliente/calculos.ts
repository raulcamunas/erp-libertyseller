/**
 * CÁLCULOS PUROS DEL INFORME AL CLIENTE (se prueban sin base de datos: informes.prueba.ts). Los usa lib/informes-cliente/datos-servidor.ts.
 */
import type { ResultadoDelCambio } from '@/lib/seo/resultado-cambio'
import { entero, porcentaje, type BusquedaMercado, type ProductoInforme } from './tipos'

const n = (v: unknown) => Number(v ?? 0) || 0
const sumarDias = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10)

/** PURO. El domingo que empieza la última semana de Brand Analytics (de domingo a sábado) que acaba como tarde en `hasta` */
export function ultimaSemanaEntera(hasta: string): string {
  const dia = new Date(`${hasta}T00:00:00Z`).getUTCDay() // 0 = domingo … 6 = sábado
  // Hasta el último sábado (0 días si ya lo es) y de ahí, 6 atrás
  return sumarDias(hasta, -(((dia + 1) % 7) + 6))
}

/** PURO. El día 1 del último mes natural que acaba como tarde en `hasta` */
export function ultimoMesEntero(hasta: string): string {
  const esFinDeMes = sumarDias(hasta, 1).slice(8, 10) === '01'
  return esFinDeMes ? `${hasta.slice(0, 7)}-01` : `${sumarDias(`${hasta.slice(0, 7)}-01`, -1).slice(0, 7)}-01`
}

/**
 * LO QUE GASTABAN SIN VENDER LAS BÚSQUEDAS EXCLUIDAS, cada una con SU gasto: el de la búsqueda en esa campaña en la última foto de 30 días del informe de búsquedas
 * (ads_terminos_semana) que acaba antes de excluirla, y solo si no había traído ningún pedido. Cada búsqueda una vez por campaña.
 *
 * Antes salía de ads_efectos, cuyo «antes» de una exclusión son las cifras de TODA la campaña: con 12 exclusiones en la misma campaña se sumaba 12 veces su gasto
 * (Solter, noviembre 2026: «152 € cada dos semanas» con 203 € de inversión en todo el mes).
 */
export function ahorroDeExclusiones(
  exclusiones: ReadonlyArray<{ campaignId: string; termino: string; fecha: string }>,
  fotos: ReadonlyArray<{ campaign_id: string | number | null; termino: string; semana: string; hasta: string; gasto: number; pedidos: number }>,
): { gasto: number; busquedas: number } | null {
  const porClave = new Map<string, typeof fotos[number][]>()
  for (const f of fotos) {
    const k = `${String(f.campaign_id ?? '')}|${f.termino.trim().toLowerCase()}`
    porClave.set(k, [...(porClave.get(k) ?? []), f])
  }
  const vistas = new Set<string>()
  let gasto = 0
  let busquedas = 0
  for (const x of exclusiones) {
    const k = `${x.campaignId}|${x.termino.trim().toLowerCase()}`
    if (vistas.has(k)) continue
    vistas.add(k)
    const previa = (porClave.get(k) ?? []).filter((f) => f.hasta < x.fecha).sort((a, b) => b.semana.localeCompare(a.semana))[0]
    if (!previa || n(previa.pedidos) > 0 || !(n(previa.gasto) > 0)) continue
    gasto += n(previa.gasto)
    busquedas++
  }
  return gasto >= 1 ? { gasto: Math.round(gasto * 100) / 100, busquedas } : null
}

/**
 * PURO. EL PRECIO COMO ARGUMENTO: en las búsquedas que ganamos o donde convertimos por encima de la media, nuestro precio medio frente a la mediana del mercado,
 * ponderados por las compras de cada búsqueda. Solo si somos un 3 % más baratos o más; si no, null (no se dice nada).
 */
export function precioFrenteAlMercado(
  busquedas: readonly BusquedaMercado[],
): { busquedas: number; nuestro: number; mercado: number; ventaja: number; masBaratas: number } | null {
  const xs = busquedas.filter((b) => (b.etiqueta === 'Búsqueda ganada' || b.etiqueta === 'Convierte por encima de la media') && (b.precioSector ?? 0) > 0 && (b.precioNuestro ?? 0) > 0)
  if (!xs.length) return null
  const peso = (b: BusquedaMercado) => Math.max(1, b.comprasSector ?? 0)
  const total = xs.reduce((a, b) => a + peso(b), 0)
  const nuestro = xs.reduce((a, b) => a + peso(b) * b.precioNuestro!, 0) / total
  const mercado = xs.reduce((a, b) => a + peso(b) * b.precioSector!, 0) / total
  // La ventaja, búsqueda a búsqueda: con productos de 11 € y de 145 € en la misma cuenta, la media de precios no dice nada; la media de las diferencias, sí
  const ventaja = 1 - xs.reduce((a, b) => a + peso(b) * (b.precioNuestro! / b.precioSector!), 0) / total
  const masBaratas = xs.filter((b) => b.precioNuestro! < b.precioSector! * 0.99).length
  return ventaja >= 0.03
    ? { busquedas: xs.length, nuestro: Math.round(nuestro * 100) / 100, mercado: Math.round(mercado * 100) / 100, ventaja: Math.round(ventaja * 1000) / 1000, masBaratas }
    : null
}

/**
 * PURO. Un texto de la IA de SEO para el cliente: sin la primera persona («He dejado…» → «Se ha dejado…») y con los campos en su nombre de cliente
 * («highlights» → «aspectos destacados», «backend» → «palabras clave ocultas»).
 */
export function textoDeSeo(t: string | null | undefined): string | null {
  let x = (t ?? '').replace(/\s+/g, ' ').trim()
  if (!x) return null
  x = x.replace(/(^|[.:;]\s+)(?:He|Hemos)\s+(\p{L}+)/gu, (_, a: string, v: string) => `${a}Se ha ${v}`)
  x = x
    .replace(/\bItem Highlights\b/gi, 'aspectos destacados')
    .replace(/\bel highlight\b/gi, 'el apartado de aspectos destacados')
    .replace(/\bhighlights?\b/gi, 'aspectos destacados')
    .replace(/\bbackend\b/gi, 'palabras clave ocultas')
    .replace(/\bbullets\b/gi, 'viñetas')
  return x.charAt(0).toUpperCase() + x.slice(1)
}

/**
 * Frases de la IA de SEO que son su cocina, no algo que contar al cliente: las reglas que cumple («el término señalado», «las restricciones indicadas»,
 * «palabras prohibidas»), los datos que no tuvo («no hay búsquedas válidas que justifiquen…»), la técnica de posicionamiento («sin repetir palabras indexadas»)
 * y lo que habla en primera persona. Solter, diciembre 2026: 125 de 349 frases eran así.
 */
const FRASE_INTERNA =
  /señalad|objetad|restricci|elegible|justific|prohib|instrucci|\breglas?\b|incumpl|descartad|facilitad|aportad[ao]s?\b|confirmaci|correcci[oó]n|marcas? (ajena|rival)|repetir|repetici|indexa|cobertura|forzad|forzar|relleno|no hay (búsquedas|cifras|compras|un)|sin búsquedas|ninguna búsqueda|0 búsquedas|aconsej|registradas en las búsquedas|\bsolo \d|muestra (tan|demasiado|escasa|insuficiente)|demasiado pequeñ|no es posible|obligatori|no se aport|precios? sectorial|nota interna|proceso de redacción|hablaba de la ficha|^(así|no incluyo|reparto|traslado)(?!\p{L})/iu

/** La primera persona de la IA («mantengo», «dejé», «sustituí»…): la frase no sale (convertirla rompe la concordancia) */
const PRIMERA_PERSONA =
  /(?<!\p{L})(he|hemos) \p{L}+[ai]d[oa]s?(?!\p{L})|(?<!\p{L})(mantengo|incorporo|distribuyo|conservo|elimino|sustituyo|priorizo|reservo|agrego|reorganizo|añado|quito|incluyo|dejo|muevo|evito|prefiero|atiendo|dejé|pasé|conservé|sustituí|retiré|añadí|quité|incluí|moví|usé|prioricé|reservé|cambié|eliminé|incorporé|reorganicé|agregué|mantuve|puse|trasladé|repartí|distribuí|corregí)(?!\p{L})/iu

/** PURO. Un texto de la IA de SEO listo para el cliente: el de textoDeSeo y sin las frases internas. Si no queda nada, null */
export function textoSeoParaCliente(t: string | null | undefined): string | null {
  const x = textoDeSeo(t)
  if (!x) return null
  const frases: string[] = []
  let anteriorFuera = false
  for (const bruta of x.split(/(?<=[.;:])\s+/)) {
    // «la consulta válida "x"» es la jerga de la IA: la consulta, sin más. «297 de volumen» son 297 búsquedas
    const f = bruta
      .trim()
      .replace(/\s+válid[ao]s?(?=[\s.,;:]|$)/gi, '')
      .replace(/(\d[\d.]*) de volumen(?=[\s.,;:]|$)/gi, '$1 búsquedas')
    if (!f) continue
    // Un trozo que empieza en minúscula tras uno quitado es su continuación («…; quitarlas exigiría…»): fuera también
    const fuera: boolean = FRASE_INTERNA.test(f.replace(/^[«"(]+/, '')) || PRIMERA_PERSONA.test(f) || (anteriorFuera && /^\p{Ll}/u.test(f))
    anteriorFuera = fuera
    if (!fuera) frases.push(f)
  }
  if (!frases.length) return null
  const y = frases.join(' ').replace(/[;:,]\s*$/, '.')
  const z = /[.!?»)]$/.test(y) ? y : `${y}.`
  return z.charAt(0).toUpperCase() + z.slice(1)
}

/** PURO. ¿Un «qué se ha hecho» que en realidad no cambia nada? («Se conserva…», «Se mantienen…») */
export function seoSinCambio(que: string): boolean {
  return /^((también|además),? )?(se (ha |han )?(conserva|mantiene|mantuvo|mantuvieron|conservó|conservaron|conservado|mantenido)n?|no se|sin cambios)(?!\p{L})/iu.test(que.trim())
}

const pctCuota = (x: number) => porcentaje(x, x < 0.1 ? 1 : 0)

/** PURO. El resultado de un cambio de ficha en una frase para el cliente; solo si mejora */
export function textoDelResultadoSeo(r: Pick<ResultadoDelCambio, 'estado' | 'medida' | 'antes' | 'despues'>): string | null {
  if (r.estado !== 'mejora' || !r.medida) return null
  if (r.medida === 'compras' && r.antes.cuotaCompras != null && r.despues.cuotaCompras != null)
    return `En sus búsquedas, su parte de las compras pasa del ${pctCuota(r.antes.cuotaCompras)} al ${pctCuota(r.despues.cuotaCompras)} en las tres semanas siguientes.`
  if (r.medida === 'impresiones' && r.antes.cuotaImpresiones != null && r.despues.cuotaImpresiones != null)
    return `Sale en el ${pctCuota(r.despues.cuotaImpresiones)} de lo que Amazon enseña en sus búsquedas, frente al ${pctCuota(r.antes.cuotaImpresiones)} de antes del cambio.`
  return null
}


/**
 * LAS CIFRAS DEL PRODUCTO ESTRELLA (informe y correo dicen lo mismo): hasta cuatro, solo las que suman. Las unidades siempre; el crecimiento, el ranking, la nota,
 * la venta sin anuncio y la conversión frente al mercado solo si lucen (una nota de 3,6 o un 80 % de venta con anuncio no se enseñan).
 */
export function cifrasDeEstrella(p: ProductoInforme, etiquetaAnterior: string): Array<[string, string]> {
  const crece = p.ventasAntes > 0 && p.ventas > p.ventasAntes * 1.03 ? p.ventas / p.ventasAntes - 1 : null
  const t = p.busquedas
  const conv = t && t.clics > 0 ? t.compras / t.clics : null
  const convMercado = t && t.clicsMercado > 0 ? t.comprasMercado / t.clicsMercado : null
  const datos: Array<[string, string]> = [
    [entero(p.unidades), p.unidades === 1 ? 'unidad vendida' : 'unidades vendidas'],
    ...(crece != null ? [[`+${porcentaje(crece, 0)}`, `de ventas frente a ${etiquetaAnterior}`] as [string, string]] : []),
    ...(p.bsr ? [[`n.º ${entero(p.bsr)}`, p.bsrAntes && p.bsr < p.bsrAntes ? `en su categoría (sube ${entero(p.bsrAntes - p.bsr)} puestos)` : 'en su categoría de Amazon'] as [string, string]] : []),
    ...(p.valoracion != null && p.valoracion >= 4 && (p.numResenas ?? 0) > 0 ? [[`${p.valoracion.toFixed(1).replace('.', ',')} ★`, `con ${entero(p.numResenas)} ${p.numResenas === 1 ? 'reseña' : 'reseñas'}`] as [string, string]] : []),
    ...(p.pesoPublicidad != null && p.pesoPublicidad < 0.5 ? [[porcentaje(1 - p.pesoPublicidad, 0), 'de su venta llega sin anuncio'] as [string, string]] : []),
    ...(conv != null && convMercado != null && convMercado > 0 && conv > convMercado * 1.1
      ? [[`${(conv / convMercado).toFixed(1).replace('.', ',')}×`, 'la conversión media del mercado en sus búsquedas'] as [string, string]]
      : []),
  ]
  return datos.slice(0, 4)
}

/**
 * SEO · LOS DATOS DEL PRODUCTO QUE AMAZON YA TIENE, PARA LA IA QUE ESCRIBE LA FICHA. PURO (se prueba sin Amazon).
 *
 * La IA solo puede afirmar lo que esté en la ficha actual o aquí (edad, jugadores, pilas, medidas, materiales, qué trae la caja…). Antes del 30 nov 2026 solo
 * veía el título, las viñetas y la descripción: si la edad o las pilas no estaban escritas en el texto, no salían en la propuesta (Abuelita Voladora: 4+ y
 * pilas, que están en sus atributos y en la caja).
 *
 * Se convierten los atributos del listing (Listings API, includedData=attributes) en frases cortas «atributo: valor», sin lo que no describe el producto
 * (textos que se van a reescribir, fotos, cumplimiento normativo, precio, envío, identificadores).
 */

/** Los atributos que no son datos del producto: los textos que la IA reescribe, las fotos, el cumplimiento, la oferta, el envío y los identificadores */
const NO_SON_DATOS = [
  /^item_name$/,
  /^bullet_point$/,
  /^product_description$/,
  /^generic_keyword$/,
  /^title_differentiation$/,
  /^item_highlights?$/,
  /image|locator|video/,
  /^compliance_|^gpsr_|safety|warning|regulat|hazmat|^ghs|dangerous|^supplier_declared|^cpsia|^eu_|^prop_65|certificat/,
  /^merchant_|^fulfillment_|^purchasable_offer$|price|^list_price$|^skip_offer$|^condition_|^max_order_quantity$|^product_tax_code$|^is_resale/,
  /^externally_assigned_product_identifier$|^supplier_|^part_number$|^model_number$|^gtin|^ean|^upc|^isbn|^asin/,
  /^recommended_browse_nodes$|^product_site_launch_date$|^parentage_level$|^child_parent_sku_relationship$|^variation_theme$|^item_type_keyword$|^item_package_quantity$/,
  /^rtip_|^contains_liquid_contents$|^is_oem_authorized$|^batteries_lithium|^lithium_battery|^external_product_information$/,
  /^country_of_origin$|^manufacturer_contact|^importer_contact|^responsible_person/,
]

const CLAVES_QUE_NO_SE_LEEN = new Set(['marketplace_id', 'language_tag'])
const MAX_DATOS = 45
const MAX_VALOR = 220

/** Un valor de atributo (anidado o no) en texto: «26.7 centimeters», «length 26.7 centimeters, width 8.5 centimeters», «sí» */
function aTexto(v: unknown, profundidad = 0): string {
  if (v === null || v === undefined || profundidad > 5) return ''
  if (typeof v === 'string') return v.replace(/\s+/g, ' ').trim()
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : ''
  if (typeof v === 'boolean') return v ? 'sí' : 'no'
  if (Array.isArray(v)) return [...new Set(v.map((x) => aTexto(x, profundidad + 1)).filter(Boolean))].join(', ')
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>
    if ('value' in o) {
      const valor = aTexto(o.value, profundidad + 1)
      if (!valor) return ''
      return typeof o.unit === 'string' && o.unit ? `${valor} ${o.unit.replace(/_/g, ' ')}` : valor
    }
    return Object.entries(o)
      .filter(([k]) => !CLAVES_QUE_NO_SE_LEEN.has(k) && k !== 'unit')
      .map(([k, x]) => {
        const t = aTexto(x, profundidad + 1)
        return t ? `${k.replace(/_/g, ' ')} ${t}` : ''
      })
      .filter(Boolean)
      .join(', ')
  }
  return ''
}

/**
 * Las cuentas que la IA va a escribir en español, dichas también así, para que la comprobación de cifras las encuentre: la edad en años (Amazon la da en meses),
 * las pilas («quantity 3» → «3 pilas») y los jugadores («4» → «4 jugadores»).
 */
function conCuentas(clave: string, valor: string): string {
  if (!valor) return valor
  const meses = /age/.test(clave) ? valor.match(/^(\d+) months?$/) : null
  if (meses && Number(meses[1]) % 12 === 0) return `${valor} (${Number(meses[1]) / 12} años)`
  const anos = /age/.test(clave) ? valor.match(/^(\d+)\+? years?$/) : null
  if (anos) return `${valor} (${anos[1]} años)`
  const pilas = /batter/.test(clave) ? valor.match(/quantity (\d+)/) : null
  if (pilas) return `${valor} (${pilas[1]} pilas)`
  if (/player/.test(clave) && /^\d+$/.test(valor)) return `${valor} jugadores`
  return valor
}

/**
 * Los datos del producto de los atributos de un listing, de ESTE marketplace (y en su idioma si el atributo viene en varios). Sin enlaces y con un tope
 * de largo por dato y de datos en total, para no llenar el mensaje de la IA.
 */
export function hechosDeAtributos(atributos: Record<string, unknown> | null | undefined, marketplaceId: string, languageTag?: string | null): Array<{ dato: string; valor: string }> {
  const salida: Array<{ dato: string; valor: string }> = []
  for (const [clave, crudo] of Object.entries(atributos ?? {})) {
    if (NO_SON_DATOS.some((r) => r.test(clave)) || !Array.isArray(crudo)) continue
    const delMercado = crudo.filter((x) => {
      const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
      return o.marketplace_id === undefined || o.marketplace_id === marketplaceId
    })
    const conIdioma = delMercado.filter((x) => typeof (x as Record<string, unknown>).language_tag === 'string')
    const enSuIdioma = languageTag ? conIdioma.filter((x) => (x as Record<string, unknown>).language_tag === languageTag) : []
    const elegidos = enSuIdioma.length > 0 ? [...delMercado.filter((x) => !conIdioma.includes(x)), ...enSuIdioma] : delMercado
    const valor = conCuentas(clave, aTexto(elegidos))
    if (!valor || /https?:\/\//i.test(valor)) continue
    salida.push({ dato: clave.replace(/_/g, ' '), valor: valor.length > MAX_VALOR ? `${valor.slice(0, MAX_VALOR - 1)}…` : valor })
    if (salida.length >= MAX_DATOS) break
  }
  return salida
}

/** Los datos en una sola línea de texto (para buscar cifras con unidad en ellos al vigilar la propuesta) */
export const textoDeHechos = (hechos: ReadonlyArray<{ dato: string; valor: string }> | null | undefined): string => (hechos ?? []).map((h) => `${h.dato}: ${h.valor}`).join(' \n ')

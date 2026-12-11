/**
 * VARIANTES DE UN PRODUCTO (otros colores o tallas del mismo producto). PURO.
 *
 * Raúl (11 dic 2026, Abril Store): «Haz que se puedan añadir varias variantes a una campaña». Las variantes comparten búsquedas, así que NO llevan su propia
 * estructura: van como anuncios dentro de las campañas del producto principal (el ASIN del nombre). Así los datos no se parten entre colores (la cosecha y
 * DOMINIO necesitan pedidos por búsqueda), los colores no pujan entre ellos en la misma subasta y, si se agota uno, la campaña sigue con los demás.
 *
 * El motor y el agente siguen pensando en el producto principal: el stock que cuenta es el de la FAMILIA (si queda un color, el producto no está sin stock) y
 * los ASIN de las variantes son propios (nunca se atacan en ATAQUE ASIN ni se usan como semilla).
 */

export interface Variante {
  asin: string
  sku: string
}

/** Tope de variantes por producto: un grupo de anuncios admite muchas más, pero más de esto es casi seguro un error de selección */
export const MAX_VARIANTES = 30

const ASIN = /^[A-Z0-9]{10}$/

/**
 * Lo que llega del formulario → la lista limpia: ASIN en mayúsculas, SKU recortado, sin repetidos (por ASIN o por SKU) y sin el propio producto.
 * `error` si alguna fila no se entiende (mejor decirlo que guardar a medias).
 */
export function variantesDesde(entrada: unknown, principal: { asin: string; sku: string }): { ok: true; variantes: Variante[] } | { ok: false; error: string } {
  if (entrada == null) return { ok: true, variantes: [] }
  if (!Array.isArray(entrada)) return { ok: false, error: 'Las variantes no tienen el formato esperado.' }
  const asinPrincipal = principal.asin.trim().toUpperCase()
  const skuPrincipal = principal.sku.trim()
  const vistosAsin = new Set<string>([asinPrincipal])
  const vistosSku = new Set<string>([skuPrincipal])
  const variantes: Variante[] = []
  for (const x of entrada) {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>
    const asin = typeof o.asin === 'string' ? o.asin.trim().toUpperCase() : ''
    const sku = typeof o.sku === 'string' ? o.sku.trim() : ''
    if (!asin && !sku) continue
    if (!ASIN.test(asin)) return { ok: false, error: `La variante «${sku || asin}» no tiene un ASIN válido (10 letras o números).` }
    if (!sku || sku.length > 120) return { ok: false, error: `A la variante ${asin} le falta el SKU.` }
    if (vistosAsin.has(asin) || vistosSku.has(sku)) continue
    vistosAsin.add(asin)
    vistosSku.add(sku)
    variantes.push({ asin, sku })
  }
  if (variantes.length > MAX_VARIANTES) return { ok: false, error: `Como mucho ${MAX_VARIANTES} variantes por producto.` }
  return { ok: true, variantes }
}

/** Lo guardado en la base (jsonb) → la lista; lo que no se entienda se descarta */
export function variantesDeFila(v: unknown): Variante[] {
  if (!Array.isArray(v)) return []
  return v
    .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {}))
    .filter((o) => typeof o.asin === 'string' && typeof o.sku === 'string' && ASIN.test(o.asin.trim().toUpperCase()) && o.sku.trim() !== '')
    .map((o) => ({ asin: (o.asin as string).trim().toUpperCase(), sku: (o.sku as string).trim() }))
}

/** Todos los ASIN propios de la cuenta: los de los productos y los de sus variantes (en mayúsculas) */
export function asinsPropios(productos: ReadonlyArray<{ asin: string; variantes?: readonly Variante[] }>): Set<string> {
  const s = new Set<string>()
  for (const p of productos) {
    s.add(p.asin.trim().toUpperCase())
    for (const v of p.variantes ?? []) s.add(v.asin.trim().toUpperCase())
  }
  return s
}

export interface StockDeFamilia {
  stock: number | null
  actualizadoAt: string | null
  fuente: string
  enCamino?: number | null
}

const msDe = (iso: string | null): number | null => {
  if (!iso) return null
  const t = Date.parse(iso)
  return Number.isFinite(t) ? t : null
}

/**
 * EL STOCK DE LA FAMILIA bajo el ASIN principal: la suma del principal y sus variantes. Quien decide con el stock (posturas, subidas, pausas de campaña) mira el
 * ASIN del nombre de la campaña; si solo viera el del color principal, frenaría el producto entero cuando se agota ese color aunque queden los demás.
 *
 * - Sin número en ningún miembro: se deja lo que hubiera (null).
 * - La fecha es la MÁS VIEJA de los miembros con número (la lectura vale lo que su parte más antigua).
 * - Lo que está en camino se suma.
 * - Los ASIN de las variantes siguen en el mapa con su stock propio (la pausa de un anuncio concreto lo usa).
 */
export function stockDeFamilias<T extends StockDeFamilia>(porAsin: ReadonlyMap<string, T>, productos: ReadonlyArray<{ asin: string; variantes?: readonly Variante[] }>): Map<string, T | StockDeFamilia> {
  const salida = new Map<string, T | StockDeFamilia>(porAsin)
  for (const p of productos) {
    const vs = p.variantes ?? []
    if (vs.length === 0) continue
    const principal = p.asin.trim().toUpperCase()
    const miembros = [principal, ...vs.map((v) => v.asin.trim().toUpperCase())].map((a) => ({ asin: a, s: porAsin.get(a) })).filter((m) => m.s != null) as Array<{ asin: string; s: T }>
    const conNumero = miembros.filter((m) => m.s.stock != null)
    if (conNumero.length === 0) continue
    const stock = conNumero.reduce((x, m) => x + (m.s.stock as number), 0)
    let actualizadoAt: string | null = null
    for (const m of conNumero) {
      const t = msDe(m.s.actualizadoAt)
      if (t == null) continue
      if (actualizadoAt == null || t < (msDe(actualizadoAt) as number)) actualizadoAt = m.s.actualizadoAt
    }
    const enCaminoLista = miembros.map((m) => m.s.enCamino).filter((n): n is number => typeof n === 'number' && n > 0)
    const enCamino = enCaminoLista.length ? enCaminoLista.reduce((a, b) => a + b, 0) : null
    const base = porAsin.get(principal)
    const fuentes = Array.from(new Set(conNumero.map((m) => m.s.fuente)))
    salida.set(principal, {
      ...(base ?? {}),
      stock,
      actualizadoAt,
      enCamino,
      fuente: `${fuentes.join(' / ')} · suma de ${conNumero.length} variante${conNumero.length === 1 ? '' : 's'}`,
    })
  }
  return salida
}

/**
 * Qué anuncios faltan en cada grupo: las variantes (y el principal) que no están anunciadas en él. Una cuenta de vendedor anuncia por SKU; una de proveedor, por
 * ASIN. Los anuncios ARCHIVADOS no cuentan (Amazon deja volver a crearlos); los PAUSADOS sí (alguien los pausó a propósito: no se duplican).
 */
export function anunciosQueFaltan(
  grupos: ReadonlyArray<{ campaignId: string; adGroupId: string }>,
  anuncios: ReadonlyArray<{ adGroupId: string; asin: string | null; sku: string | null; estado: string | null }>,
  familia: readonly Variante[],
  tipoDeCuenta: string | null,
): Array<{ campaignId: string; adGroupId: string; variante: Variante }> {
  const porVendor = tipoDeCuenta === 'vendor'
  const salida: Array<{ campaignId: string; adGroupId: string; variante: Variante }> = []
  for (const g of grupos) {
    const vivos = anuncios.filter((a) => a.adGroupId === g.adGroupId && (a.estado ?? '').toUpperCase() !== 'ARCHIVED')
    const skus = new Set(vivos.map((a) => (a.sku ?? '').trim()).filter(Boolean))
    const asins = new Set(vivos.map((a) => (a.asin ?? '').trim().toUpperCase()).filter(Boolean))
    for (const v of familia) {
      const esta = porVendor ? asins.has(v.asin) : skus.has(v.sku)
      if (!esta) salida.push({ campaignId: g.campaignId, adGroupId: g.adGroupId, variante: v })
    }
  }
  return salida
}

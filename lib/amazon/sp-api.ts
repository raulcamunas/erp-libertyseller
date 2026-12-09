import { ESPERA_SP_API_MS } from '@/lib/tiempos-espera'
import {
  AMAZON_REGIONS,
  MFN_CHANNEL_CODE,
  isFbaChannel,
  isMfnChannel,
  parseAmazonAmount,
  type AmazonRegion,
  type AmazonSubmissionField,
} from '@/lib/types/amazon'
import { decryptToken } from './crypto'
import {
  AmazonApiError,
  describeHttpError,
  describeIssues,
  describeNetworkError,
  hasBlockingIssues,
  type AmazonIssue,
} from './errors'
import { clearAccessToken, getAccessToken } from './lwa'
import { backoffDelay, bucketFor, retryAfterMs, sleep, type AmazonOperation } from './throttle'

/**
 * EL CLIENTE DE LA SELLING PARTNER API
 * ====================================
 * SOLO SERVIDOR. Todo lo que hay aquí necesita el refresh token de un cliente.
 *
 * Este fichero no sabe nada de Supabase ni de sesiones: recibe unas credenciales
 * ya resueltas y habla con Amazon. La parte que las saca de la base y guarda lo
 * que devuelve está en lib/amazon/data.ts. Es la misma separación que hay entre
 * lib/stock-sync/engine.ts (el motor, puro) y lib/stock-sync/api.ts (cookies y
 * base de datos): mezclarlos obliga a levantar media aplicación para comprobar
 * una llamada.
 *
 * LAS SEIS COSAS QUE HAY QUE SABER ANTES DE TOCAR ESTO
 * ---------------------------------------------------
 * 1. La cabecera es `x-amz-access-token`, NO `Authorization: Bearer`. Es el
 *    error clásico y da un 403 que parece un problema de permisos.
 *
 * 2. Ya no se firma nada con AWS. Desde octubre de 2023 basta el access token
 *    de LWA. Ni SDK de AWS, ni credenciales de IAM, ni SigV4.
 *
 * 3. UN DATO INVÁLIDO DEVUELVE HTTP 200. Un precio que Amazon no acepta llega
 *    como `{"status":"INVALID","issues":[…]}` dentro de un 200. Mirar solo
 *    `response.ok` da por bueno un cambio rechazado.
 *
 * 4. `ACCEPTED` no significa aplicado, significa aceptado para procesar. Lo
 *    que confirma un cambio es volver a leer el listing en el siguiente
 *    refresco.
 *
 * 5. `productType` es OBLIGATORIO en cada cambio y no se puede deducir: sale de
 *    leer el catálogo. Por eso se guarda en amazon_listings.
 *
 * 6. El stock de un listing FBA no se escribe por aquí. La cantidad la gestiona
 *    Amazon; un PATCH sobre fulfillment_availability o se ignora o genera un
 *    issue. Se corta antes de salir, en assertEditable().
 */

/* ------------------------------------------------------------------ */
/* Credenciales                                                        */
/* ------------------------------------------------------------------ */

/**
 * Lo que hace falta para hablar con la tienda de un cliente.
 *
 * El refresh token entra CIFRADO. No es una molestia: significa que el token en
 * claro solo existe dentro de getAccessToken(), durante la llamada, y que no
 * hay ninguna estructura viva en el proceso que lo contenga. Un objeto de
 * credenciales que se pasa entre funciones acaba en un `console.log` de
 * depuración tarde o temprano.
 */
export interface AmazonCredentials {
  connectionId: string
  sellingPartnerId: string
  region: AmazonRegion
  encryptedRefreshToken: string
}

/* ------------------------------------------------------------------ */
/* El ejecutor de peticiones                                           */
/* ------------------------------------------------------------------ */

type QueryValue = string | number | boolean | string[] | null | undefined

interface SpApiRequestInit {
  method: 'GET' | 'PATCH' | 'PUT' | 'POST'
  path: string
  query?: Record<string, QueryValue>
  body?: unknown
  /**
   * ¿Se puede repetir esta llamada sin consecuencias?
   *
   * Las lecturas, siempre. Las escrituras, SOLO si quien llama lo ha
   * comprobado: ver patchIsRepeatable(). Por defecto false, que es la opción
   * que no rompe nada.
   */
  repeatable?: boolean
  /** Cuántos intentos como mucho, contando el primero */
  maxAttempts?: number
  /** Idioma pedido (cabecera Accept-Language), p. ej. 'es-ES' para las etiquetas de caja: sin él, Amazon las da en inglés */
  idioma?: string
}

export interface SpApiResult<T> {
  data: T
  httpStatus: number
  /** x-amzn-RequestId. Se guarda SIEMPRE, también cuando todo va bien: es lo
      único con lo que se puede abrir un caso con soporte de Amazon */
  requestId: string | null
  /** Intentos que costó */
  attempts: number
}

/** Idioma en el que se piden los mensajes de error a Amazon */
const ISSUE_LOCALE = 'es_ES'

const DEFAULT_MAX_ATTEMPTS = 4

function buildQuery(query: Record<string, QueryValue> | undefined): string {
  if (!query) return ''
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === '') continue
    // Los parámetros de tipo array van separados por comas (collectionFormat
    // csv en el modelo de Amazon), NO repitiendo la clave. Repetirla es el
    // otro error habitual y da un 400 poco descriptivo.
    params.set(key, Array.isArray(value) ? value.join(',') : String(value))
  }
  const qs = params.toString()
  return qs ? `?${qs}` : ''
}

/**
 * Lanza una petición contra la SP-API, respetando el cupo y reintentando lo que
 * se puede reintentar.
 *
 * El orden importa: primero se espera la ficha del cubo (para no provocar el
 * 429), y solo después se pide el token. Al revés se gastaría un token que
 * podría caducar mientras la petición espera en la cola.
 */
export async function spApiRequest<T>(
  creds: AmazonCredentials,
  operation: AmazonOperation,
  init: SpApiRequestInit
): Promise<SpApiResult<T>> {
  const endpoint = AMAZON_REGIONS[creds.region].endpoint
  const url = `${endpoint}${init.path}${buildQuery(init.query)}`
  const maxAttempts = init.maxAttempts ?? DEFAULT_MAX_ATTEMPTS
  const bucket = bucketFor(creds.connectionId, operation)

  let ultimoError: AmazonApiError | null = null

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await bucket.take()

    const accessToken = await getAccessToken({
      connectionId: creds.connectionId,
      encryptedRefreshToken: creds.encryptedRefreshToken,
      decrypt: decryptToken,
    })

    let response: Response
    try {
      response = await fetch(url, {
        method: init.method,
        headers: {
          // NO es `Authorization: Bearer`. Ver la nota 1 de arriba.
          'x-amz-access-token': accessToken,
          'content-type': 'application/json',
          accept: 'application/json',
          ...(init.idioma ? { 'accept-language': init.idioma } : {}),
        },
        body: init.body === undefined ? undefined : JSON.stringify(init.body),
        cache: 'no-store',
        // Tope de tiempo. Sin él, un extremo que acepta la conexión y no
        // contesta dejaba este await colgado ~300 s por intento (el
        // headersTimeout de undici), y con los reintentos de arriba eso son
        // unos 20 minutos por operación. Ver lib/tiempos-espera.ts.
        signal: AbortSignal.timeout(ESPERA_SP_API_MS),
      })
    } catch (error) {
      const fallo = describeNetworkError(error, operation).withAttempts(attempt)
      // Una escritura que no se puede repetir NO se reintenta ante un fallo de
      // red: la petición pudo haber llegado. Aquí se para y se registra.
      if (!init.repeatable || attempt === maxAttempts) throw fallo
      ultimoError = fallo
      await sleep(backoffDelay(attempt))
      continue
    }

    const requestId =
      response.headers.get('x-amzn-RequestId') ?? response.headers.get('x-amzn-requestid')
    // Se le pasa el estado: en un 429 la cabecera trae el valor más castigado y
    // el cubo lo ignora a propósito. Ver observeLimitHeader().
    bucket.observeLimitHeader(response.headers.get('x-amzn-RateLimit-Limit'), response.status)

    if (response.ok) {
      const data = (await response.json().catch(() => ({}))) as T
      return { data, httpStatus: response.status, requestId, attempts: attempt }
    }

    const body = await response.json().catch(() => null)
    // Con el número de intentos que ha costado llegar hasta aquí: es lo que se
    // guarda luego en amazon_submissions.attempts.
    const fallo = describeHttpError({
      httpStatus: response.status,
      body,
      requestId,
      operation,
      region: creds.region,
    }).withAttempts(attempt)

    // Un 401 o un 403 puede ser un token que acaba de dejar de valer. Se tira el
    // de la caché para que el siguiente intento —aquí o dentro de un rato— pida
    // uno nuevo en vez de arrastrar el malo durante los cincuenta minutos que le
    // quedaban de vida.
    if (response.status === 401 || response.status === 403) {
      clearAccessToken(creds.connectionId)
    }

    // 403 y 400 son deterministas: reintentarlos solo gasta cupo y retrasa la
    // cola. Solo se repiten 429 y 5xx.
    const puedeReintentar = fallo.retryable && (init.repeatable || init.method === 'GET')
    if (!puedeReintentar || attempt === maxAttempts) throw fallo

    ultimoError = fallo
    // Si Amazon dice cuándo volver, se le hace caso; si no, espera creciente con
    // ruido. Ver retryAfterMs(): la cabecera no viene casi nunca, pero cuando
    // viene es el dato bueno y adivinar por encima de él solo gasta intentos.
    await sleep(retryAfterMs(response.headers.get('retry-after')) ?? backoffDelay(attempt))
  }

  // Inalcanzable salvo que maxAttempts sea 0, pero el compilador quiere una
  // salida y un throw genérico aquí sería peor que el último error real.
  throw (
    ultimoError ??
    new AmazonApiError({
      kind: 'red',
      message: `${operation}: se agotaron los intentos`,
      humanMessage: 'No se ha podido completar la llamada a Amazon. Vuelve a intentarlo.',
      attempts: maxAttempts,
    })
  )
}

/* ------------------------------------------------------------------ */
/* Leer el catálogo                                                    */
/* ------------------------------------------------------------------ */

/** Una línea del catálogo, ya normalizada: esto es lo que entiende el ERP */
export interface AmazonCatalogItem {
  sku: string
  asin: string | null
  title: string | null
  /** Obligatorio para poder cambiar nada de este SKU */
  productType: string | null
  conditionType: string | null
  /** El código de barras de Amazon (el de la etiqueta). Solo lo da si la referencia ya es de FBA */
  fnsku?: string | null
  listingStatus: string[]
  price: number | null
  currency: string | null
  /** Solo significa algo si isFba es false */
  quantity: number | null
  fulfillmentChannelCode: string | null
  isFba: boolean
  /** lastUpdatedDate del propio Amazon, para el refresco incremental */
  amazonLastUpdatedAt: string | null
}

export interface CatalogFetchOptions {
  marketplaceId: string
  /**
   * Solo lo que haya cambiado desde esta fecha (ISO 8601). Es lo que convierte
   * el refresco de cada cuarto de hora en algo casi gratis: entre barridos
   * completos basta con preguntar por lo que se ha movido.
   */
  updatedAfter?: string | null
  /** Tope de páginas, por si un catálogo se descontrola. 20 por página */
  maxPages?: number
}

export interface CatalogFetchResult {
  items: AmazonCatalogItem[]
  /** Lo que declara Amazon que hay en total */
  totalDeclared: number
  /**
   * true cuando NO se ha podido recorrer el catálogo entero.
   *
   * searchListingsItems solo puede paginar 1000 SKU: por encima de eso deja de
   * devolver páginas y el barrido se queda corto SIN ERROR. Es exactamente el
   * tipo de fallo que nadie detecta mirando la pantalla —el catálogo parece
   * completo— así que se devuelve como dato para que la pantalla lo diga y
   * para que se sepa cuándo toca pasarse al informe de listings.
   */
  truncated: boolean
  pages: number
}

/** Tope real de la API. No es 100: son 20 */
const PAGE_SIZE = 20
/** Por encima de esto searchListingsItems no puede seguir paginando */
const MAX_PAGEABLE_ITEMS = 1000

interface ListingsSearchResponse {
  numberOfResults?: number
  pagination?: { nextToken?: string }
  items?: RawListingItem[]
}

interface RawListingItem {
  sku?: string
  summaries?: Array<{
    marketplaceId?: string
    asin?: string
    fnSku?: string
    productType?: string
    conditionType?: string
    status?: string[]
    itemName?: string
    lastUpdatedDate?: string
  }>
  offers?: Array<{
    marketplaceId?: string
    offerType?: string
    price?: { currencyCode?: string; amount?: string | number }
  }>
  fulfillmentAvailability?: Array<{
    fulfillmentChannelCode?: string
    quantity?: number
  }>
  /**
   * Las incidencias del listing. `unknown` a propósito: es dato de un tercero y
   * quien lo interpreta (lib/cumplimiento/incidencias.ts) no se fía de la forma.
   * Solo viene si se pidió `issues` en includedData.
   */
  issues?: unknown
}

/**
 * Lee el catálogo entero de una conexión para un marketplace.
 *
 * POR QUÉ searchListingsItems Y NO EL INFORME DE LISTINGS
 * ------------------------------------------------------
 * El informe GET_MERCHANT_LISTINGS_ALL_DATA da lo mismo, pero es asíncrono:
 * crear el informe, ir preguntando si está, descargar un fichero de una URL que
 * caduca a los cinco minutos. Y `createReport` solo admite una llamada cada
 * sesenta segundos. Para un refresco de quince minutos con varios clientes eso
 * es una máquina de estados que aquí no hace falta.
 *
 * Esta operación, en cambio, es síncrona, da SKU + ASIN + precio + cantidad en
 * una sola llamada, y es LA MISMA API con la que se escribe: mismos
 * `productType`, mismas rutas de atributos, un solo modelo mental.
 *
 * El informe se queda reservado para dos casos: catálogos de más de 1000 SKU
 * —donde esto no puede paginar entero— y una carga inicial masiva.
 */
export async function fetchCatalog(
  creds: AmazonCredentials,
  options: CatalogFetchOptions
): Promise<CatalogFetchResult> {
  const items: AmazonCatalogItem[] = []
  const maxPages = options.maxPages ?? Math.ceil(MAX_PAGEABLE_ITEMS / PAGE_SIZE)

  let pageToken: string | undefined
  let totalDeclared = 0
  let pages = 0

  do {
    const { data } = await spApiRequest<ListingsSearchResponse>(creds, 'searchListingsItems', {
      method: 'GET',
      path: `/listings/2021-08-01/items/${encodeURIComponent(creds.sellingPartnerId)}`,
      query: {
        marketplaceIds: [options.marketplaceId],
        // Los tres bloques que necesita el ERP, de una sola vez. Pedir menos
        // obligaría a una segunda pasada por SKU, y pedir más (attributes,
        // relationships) trae cientos de campos que no se usan.
        includedData: ['summaries', 'offers', 'fulfillmentAvailability'],
        pageSize: PAGE_SIZE,
        pageToken,
        issueLocale: ISSUE_LOCALE,
        lastUpdatedAfter: options.updatedAfter ?? undefined,
        // Se ordena por SKU ascendente y NO por fecha de modificación, que es
        // lo que hace Amazon por defecto. Motivo: el catálogo se mueve mientras
        // se pagina —de hecho lo movemos nosotros al enviar cambios— y con un
        // orden por fecha un listing que cambia entre la página 3 y la 4 salta
        // a la primera y desaparece del barrido. Es el mismo razonamiento por
        // el que fetchAll() de este ERP exige terminar el orden en una columna
        // única.
        sortBy: 'sku',
        sortOrder: 'ASC',
      },
    })

    totalDeclared = data.numberOfResults ?? totalDeclared
    for (const raw of data.items ?? []) {
      const item = normalizeListingItem(raw, options.marketplaceId)
      if (item) items.push(item)
    }

    pageToken = data.pagination?.nextToken
    pages += 1
  } while (pageToken && pages < maxPages)

  return {
    items,
    totalDeclared,
    // Se queda corto si Amazon dice que hay más de lo que se puede paginar, o
    // si aún quedaba página y se alcanzó el tope de seguridad.
    truncated: totalDeclared > MAX_PAGEABLE_ITEMS || Boolean(pageToken),
    pages,
  }
}

/**
 * Aplana lo que devuelve Amazon a la línea que entiende el ERP.
 *
 * Dos decisiones dentro:
 *
 *   - Del bloque de ofertas se coge la B2C, que es el precio que ve un
 *     comprador normal. Si un listing tiene además precio B2B (para empresas)
 *     y se cogiera «la primera», el ERP enseñaría un precio que no es el de la
 *     ficha del producto y alguien lo «corregiría».
 *
 *   - La cantidad sale de fulfillment_availability, que es a nivel de listing y
 *     no por marketplace. Se coge la entrada del canal del vendedor si existe;
 *     si solo hay canales de Amazon, es un FBA y la cantidad de aquí no vale
 *     para nada (la de verdad viene de getInventorySummaries).
 */
function normalizeListingItem(raw: RawListingItem, marketplaceId: string): AmazonCatalogItem | null {
  const sku = raw.sku
  if (!sku) return null

  const summary =
    (raw.summaries ?? []).find((s) => s.marketplaceId === marketplaceId) ?? (raw.summaries ?? [])[0]

  const ofertas = (raw.offers ?? []).filter((o) => o.marketplaceId === marketplaceId)
  const oferta = ofertas.find((o) => o.offerType === 'B2C') ?? ofertas[0]

  const disponibilidad = raw.fulfillmentAvailability ?? []
  const propia = disponibilidad.find((f) => f.fulfillmentChannelCode === MFN_CHANNEL_CODE)
  const canal = propia ?? disponibilidad[0]
  const fulfillmentChannelCode = canal?.fulfillmentChannelCode ?? null

  return {
    sku,
    asin: summary?.asin ?? null,
    title: summary?.itemName ?? null,
    productType: summary?.productType ?? null,
    conditionType: summary?.conditionType ?? null,
    fnsku: summary?.fnSku?.trim() || null,
    listingStatus: summary?.status ?? [],
    price: parseAmazonAmount(oferta?.price?.amount),
    currency: oferta?.price?.currencyCode ?? null,
    quantity: typeof canal?.quantity === 'number' ? canal.quantity : null,
    fulfillmentChannelCode,
    isFba: isFbaChannel(fulfillmentChannelCode),
    amazonLastUpdatedAt: summary?.lastUpdatedDate ?? null,
  }
}

/* ------------------------------------------------------------------ */
/* Stock FBA                                                           */
/* ------------------------------------------------------------------ */

export interface FbaQuantities {
  /** Todo lo que Amazon tiene a tu nombre: disponible, de camino, reservado y no apto */
  total: number | null
  /** El «Disponible (FBA)» de Seller Central: lo que se puede vender ahora */
  fulfillable: number | null
  /** «Enviado a Amazon»: en envíos que Amazon todavía no ha terminado de recibir */
  entrante?: number | null
  /** «En reserva»: pedidos de clientes y procesamiento (las transferencias van en `fulfillable`) */
  reservadas?: number | null
  /** «No apto para envío»: dañado o defectuoso */
  noAptas?: number | null
  fnsku?: string | null
}

interface DetalleInventario {
  fulfillableQuantity?: number
  inboundWorkingQuantity?: number
  inboundShippedQuantity?: number
  inboundReceivingQuantity?: number
  reservedQuantity?: {
    totalReservedQuantity?: number
    pendingCustomerOrderQuantity?: number
    pendingTransshipmentQuantity?: number
    fcProcessingQuantity?: number
  }
  unfulfillableQuantity?: { totalUnfulfillableQuantity?: number }
}

interface InventorySummariesResponse {
  payload?: {
    inventorySummaries?: Array<{
      sellerSku?: string
      fnSku?: string
      totalQuantity?: number
      inventoryDetails?: DetalleInventario
    }>
    // El nextToken de esta API viene en el propio payload y CADUCA A LOS 30
    // SEGUNDOS: no se puede guardar para más tarde ni repartir el paginado
    // entre dos ejecuciones.
    nextToken?: string
  }
  pagination?: { nextToken?: string }
}

/**
 * LO QUE SE PUEDE VENDER AHORA: el «Disponible (FBA)» de Seller Central.
 *
 * `fulfillableQuantity` solo es el «Disponible» de un centro. Las unidades que Amazon está moviendo entre centros logísticos
 * (`pendingTransshipmentQuantity`, dentro de las reservadas) Seller Central las suma como disponibles y se siguen vendiendo:
 * un SKU con 0 en un centro y 56 en transferencia sale como «Disponible (FBA) 56». Las reservadas por pedidos de clientes
 * y en procesamiento NO cuentan: ya tienen comprador.
 */
export function disponibleFba(detalle: DetalleInventario | undefined): number | null {
  if (typeof detalle?.fulfillableQuantity !== 'number') return null
  const enTransferencia = detalle.reservedQuantity?.pendingTransshipmentQuantity
  return detalle.fulfillableQuantity + (typeof enTransferencia === 'number' ? enTransferencia : 0)
}

const aNumero = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

/**
 * EL DESGLOSE DE LO QUE NO ESTÁ DISPONIBLE, con los mismos nombres que Seller Central.
 *
 * `totalQuantity` de Amazon incluye lo que todavía viene de camino: un SKU con 34 disponibles y 74
 * enviados a Amazon sale con total 108 (más lo reservado y lo no apto). Restar «disponible» al total
 * para hallar lo «no vendible» mezclaba cuatro cosas distintas.
 */
export function desgloseFba(detalle: DetalleInventario | undefined): Pick<FbaQuantities, 'entrante' | 'reservadas' | 'noAptas'> {
  if (!detalle) return { entrante: null, reservadas: null, noAptas: null }
  const r = detalle.reservedQuantity
  // «En reserva» de Seller Central = reservado sin las transferencias entre centros (esas cuentan como disponibles)
  const reservadasBrutas =
    typeof r?.totalReservedQuantity === 'number'
      ? r.totalReservedQuantity
      : aNumero(r?.pendingCustomerOrderQuantity) + aNumero(r?.fcProcessingQuantity) + aNumero(r?.pendingTransshipmentQuantity)
  return {
    entrante:
      aNumero(detalle.inboundWorkingQuantity) + aNumero(detalle.inboundShippedQuantity) + aNumero(detalle.inboundReceivingQuantity),
    reservadas: Math.max(0, reservadasBrutas - aNumero(r?.pendingTransshipmentQuantity)),
    noAptas: aNumero(detalle.unfulfillableQuantity?.totalUnfulfillableQuantity),
  }
}

/**
 * Stock real en la red logística de Amazon, por SKU.
 *
 * Solo hace falta para los clientes que venden por FBA. En un listing FBA la
 * cantidad que devuelve el catálogo no sirve —la lleva Amazon— y esta es la
 * única fuente buena.
 *
 * Es la operación más lenta de todas: 2 peticiones por segundo, la mitad que
 * las demás. El cubo ya lo sabe (AMAZON_RATE_LIMITS), pero conviene tenerlo en
 * cuenta al planificar un refresco.
 */
export async function fetchFbaInventory(
  creds: AmazonCredentials,
  marketplaceId: string,
  maxPages = 50
): Promise<Map<string, FbaQuantities>> {
  const out = new Map<string, FbaQuantities>()
  let nextToken: string | undefined
  let pages = 0

  do {
    const { data } = await spApiRequest<InventorySummariesResponse>(
      creds,
      'getInventorySummaries',
      {
        method: 'GET',
        path: '/fba/inventory/v1/summaries',
        query: {
          granularityType: 'Marketplace',
          granularityId: marketplaceId,
          marketplaceIds: [marketplaceId],
          details: true,
          nextToken,
        },
      }
    )

    for (const s of data.payload?.inventorySummaries ?? []) {
      if (!s.sellerSku) continue
      out.set(s.sellerSku, {
        total: typeof s.totalQuantity === 'number' ? s.totalQuantity : null,
        fulfillable: disponibleFba(s.inventoryDetails),
        ...desgloseFba(s.inventoryDetails),
        fnsku: s.fnSku?.trim() || null,
      })
    }

    nextToken = data.pagination?.nextToken ?? data.payload?.nextToken
    pages += 1
  } while (nextToken && pages < maxPages)

  return out
}

/**
 * El FNSKU de unos SKU concretos, directo del inventario de Amazon.
 *
 * `sellerSkus` admite hasta 50 por llamada y evita recorrer el inventario entero: se usa para pedir
 * el FNSKU de las referencias de UNA remesa en el momento de imprimir sus etiquetas.
 */
export async function fetchFnskusPorSku(
  creds: AmazonCredentials,
  marketplaceId: string,
  skus: string[]
): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (let i = 0; i < skus.length; i += 50) {
    const { data } = await spApiRequest<InventorySummariesResponse>(creds, 'getInventorySummaries', {
      method: 'GET',
      path: '/fba/inventory/v1/summaries',
      query: {
        granularityType: 'Marketplace',
        granularityId: marketplaceId,
        marketplaceIds: [marketplaceId],
        details: false,
        sellerSkus: skus.slice(i, i + 50),
      },
    })
    for (const s of data.payload?.inventorySummaries ?? []) {
      if (s.sellerSku && s.fnSku?.trim()) out.set(s.sellerSku, s.fnSku.trim())
    }
  }
  return out
}

/* ------------------------------------------------------------------ */
/* Marketplaces del vendedor                                           */
/* ------------------------------------------------------------------ */

export interface MarketplaceParticipation {
  marketplaceId: string
  countryCode: string
  currency: string
  storeName: string
  isParticipating: boolean
}

interface ParticipationsResponse {
  payload?: Array<{
    marketplace?: { id?: string; countryCode?: string; defaultCurrencyCode?: string }
    participation?: { isParticipating?: boolean }
    storeName?: string
  }>
}

/**
 * En qué marketplaces vende este cliente.
 *
 * SE LLAMA UNA VEZ, AL AUTORIZAR, y el resultado se guarda en la conexión. No
 * se llama en cada refresco: su cupo es de una petición cada minuto largo, así
 * que meterlo en el ciclo de quince minutos con varios clientes lo convertiría
 * en el cuello de botella de todo el módulo.
 *
 * Es lo que permite que la pantalla diga «esta conexión cubre España, Francia e
 * Italia» sin que nadie lo teclee.
 */
export async function fetchMarketplaceParticipations(
  creds: AmazonCredentials
): Promise<MarketplaceParticipation[]> {
  const { data } = await spApiRequest<ParticipationsResponse>(
    creds,
    'getMarketplaceParticipations',
    { method: 'GET', path: '/sellers/v1/marketplaceParticipations' }
  )

  const out: MarketplaceParticipation[] = []
  for (const row of data.payload ?? []) {
    const id = row.marketplace?.id
    if (!id) continue
    out.push({
      marketplaceId: id,
      countryCode: row.marketplace?.countryCode ?? '',
      currency: row.marketplace?.defaultCurrencyCode ?? '',
      storeName: row.storeName ?? '',
      isParticipating: row.participation?.isParticipating ?? false,
    })
  }
  return out
}

/* ------------------------------------------------------------------ */
/* Escribir: precio y cantidad                                         */
/* ------------------------------------------------------------------ */

/** Una operación de las que van dentro de un PATCH */
export interface PatchOperation {
  op: 'add' | 'replace' | 'merge' | 'delete'
  path: string
  value?: unknown[]
}

/**
 * ¿SE PUEDE REPETIR ESTE PATCH SIN QUE SE APLIQUE DOS VECES?
 *
 * Esta función es la que autoriza los reintentos de una escritura, y por eso no
 * devuelve `true` a secas aunque «se sepa» que estos dos atributos son seguros:
 * lo COMPRUEBA sobre las operaciones que se van a mandar de verdad.
 *
 * El razonamiento: `replace` y `merge` fijan un VALOR ABSOLUTO —«pon la
 * cantidad a 10», no «suma 10»—, así que mandarlo dos veces deja exactamente el
 * mismo estado final. Con `add` sobre un array no está documentado si una
 * repetición duplica entradas, y con `delete` un segundo intento actúa sobre un
 * estado distinto del primero. Ninguno de los dos se usa en este módulo, pero
 * el día que alguien añada uno, esta comprobación apaga los reintentos sola en
 * vez de duplicarle el precio a un cliente.
 *
 * Lo que esto NO evita es la actualización perdida: si entre el envío original
 * (que quizá sí llegó) y el reintento alguien cambió el precio por otra vía, el
 * reintento lo pisa. Con una ventana de segundos el riesgo es bajo, pero existe
 * y por eso todo queda registrado con su valor anterior.
 */
export function patchIsRepeatable(patches: PatchOperation[]): boolean {
  return patches.length > 0 && patches.every((p) => p.op === 'replace' || p.op === 'merge')
}

/** El resultado de intentar cambiar algo */
export interface SubmissionOutcome {
  /** 'aceptado' | 'invalido' | 'error', en el vocabulario de amazon_submissions */
  status: 'aceptado' | 'invalido' | 'error'
  submissionId: string | null
  requestId: string | null
  httpStatus: number | null
  issues: AmazonIssue[]
  /** Ya en español, listo para enseñar y para guardar en el registro */
  message: string | null
  attempts: number
}

interface PatchResponse {
  sku?: string
  status?: 'ACCEPTED' | 'INVALID' | 'VALID'
  submissionId?: string
  issues?: AmazonIssue[]
}

/** Lo que hay que saber del listing para poder cambiarlo */
export interface ListingTarget {
  sku: string
  marketplaceId: string
  /** De summaries[].productType. Sin esto no se puede cambiar nada */
  productType: string
  /** Canal de logística, para no intentar escribir el stock de un FBA */
  fulfillmentChannelCode?: string | null
}

/**
 * Comprueba, ANTES de gastar una llamada, que el cambio tiene sentido.
 *
 * Las tres cosas que se cortan aquí darían un error de Amazon confuso o —peor—
 * un 200 que no cambia nada:
 *   - sin productType, un 400;
 *   - escribir stock en un FBA, un cambio que se ignora en silencio;
 *   - un número que no es un número, que llegaría como "null" o "NaN".
 */
function assertEditable(target: ListingTarget, field: AmazonSubmissionField, value: number): void {
  if (!target.productType) {
    throw new AmazonApiError({
      kind: 'peticion',
      message: `${target.sku}: falta productType`,
      humanMessage:
        'No conocemos el tipo de producto de este listing y Amazon lo exige en cada cambio. Refresca el catálogo antes de volver a intentarlo.',
    })
  }

  if (!Number.isFinite(value) || value < 0) {
    throw new AmazonApiError({
      kind: 'peticion',
      message: `${target.sku}: valor no válido (${value})`,
      humanMessage: 'El valor que se quiere enviar no es un número válido.',
    })
  }

  if (field === 'cantidad') {
    if (!Number.isInteger(value)) {
      throw new AmazonApiError({
        kind: 'peticion',
        message: `${target.sku}: cantidad no entera (${value})`,
        humanMessage: 'El stock tiene que ser un número entero de unidades.',
      })
    }
    // SE EXIGE EL CANAL DEL VENDEDOR, no «que no sea FBA». isFbaChannel()
    // devuelve false para null y para cadena vacía, así que la comprobación
    // vieja dejaba pasar los listings de los que NO SABEMOS quién gestiona el
    // stock —los que llegan sin fulfillmentAvailability— y salía un PATCH con
    // fulfillment_channel_code:'DEFAULT' contra un producto que puede ser de
    // Amazon. Ese cambio no da error: se ignora, y queda registrado como
    // aceptado. Ante la duda no se escribe.
    if (!isMfnChannel(target.fulfillmentChannelCode)) {
      throw new AmazonApiError({
        kind: 'peticion',
        message: `${target.sku}: stock no editable (canal ${
          target.fulfillmentChannelCode ?? 'desconocido'
        })`,
        humanMessage: target.fulfillmentChannelCode
          ? 'El stock de este producto lo gestiona Amazon (FBA): se cambia enviando o retirando unidades de sus almacenes, no desde aquí. El cambio no se ha enviado.'
          : 'No sabemos quién gestiona el stock de este producto: Amazon no nos ha devuelto su canal de logística. Refresca el catálogo y vuelve a intentarlo. El cambio no se ha enviado.',
      })
    }
  }
}

/**
 * Manda un PATCH y traduce la respuesta.
 *
 * Aquí está el punto 3 de la cabecera: se mira `status`, no `response.ok`. Un
 * 200 con `INVALID` es un cambio RECHAZADO, y devolverlo como éxito haría que
 * la pantalla enseñara el precio nuevo mientras la tienda sigue con el viejo.
 */
/**
 * AMAZON NO ACEPTA `merge` CUANDO SE LE PIDE VALIDAR SIN APLICAR.
 *
 * Literal de su respuesta:
 *
 *     Invalid operation found in patch at index of 0.
 *     Merge operation is not allowed for VALIDATION_PREVIEW requests.
 *
 * Y no es un aviso: tumba la petición entera. O sea que `updatePrice` y
 * `updateQuantity` —que usan `merge` a propósito, para no borrarle al cliente el
 * precio mínimo, el máximo, la rebaja programada o el plazo de envío— NO SE
 * PODÍAN SIMULAR. El botón de «simular antes de enviar» no llegaba a pasar
 * nunca, en ningún módulo.
 *
 * Al validar se traducen a `replace`. Se puede porque en modo VALIDATION_PREVIEW
 * AMAZON NO PERSISTE NADA: el `replace` que borraría los campos vecinos no llega
 * a borrar nada, solo se comprueba. Y lo que se quiere comprobar —que el listing
 * se puede escribir, que el tipo de producto vale, que el valor es admisible y
 * que no hay un mínimo o un máximo que lo bloquee— se comprueba igual.
 *
 * LO QUE NO SE VALIDA ASÍ es la semántica del merge en sí. Es la diferencia que
 * hay, y es pequeña: el envío de verdad sigue yendo con `merge`, intacto.
 */
function paraValidar(patches: PatchOperation[]): PatchOperation[] {
  return patches.map((p) => (p.op === 'merge' ? { ...p, op: 'replace' as const } : p))
}

async function sendPatch(
  creds: AmazonCredentials,
  target: ListingTarget,
  patches: PatchOperation[],
  validateOnly: boolean
): Promise<SubmissionOutcome> {
  // Solo cambia lo que se MANDA A VALIDAR. `patches` —el envío de verdad— no se
  // toca: ahí el `merge` es justo lo que protege lo que el cliente tenía puesto.
  const aMandar = validateOnly ? paraValidar(patches) : patches
  try {
    const { data, httpStatus, requestId, attempts } = await spApiRequest<PatchResponse>(
      creds,
      'patchListingsItem',
      {
        method: 'PATCH',
        // El SKU va en la ruta y hay SKU con barras, espacios y símbolos: sin
        // codificar, uno con '/' partiría la URL y el cambio acabaría en otro
        // sitio o en un 404.
        path: `/listings/2021-08-01/items/${encodeURIComponent(
          creds.sellingPartnerId
        )}/${encodeURIComponent(target.sku)}`,
        query: {
          marketplaceIds: [target.marketplaceId],
          issueLocale: ISSUE_LOCALE,
          // VALIDATION_PREVIEW valida sin persistir y devuelve los mismos
          // issues. Gasta cupo igual, pero para un «revisar antes de enviar»
          // es exactamente lo que hace falta.
          mode: validateOnly ? 'VALIDATION_PREVIEW' : undefined,
        },
        body: { productType: target.productType, patches: aMandar },
        // Solo se permite repetir si TODAS las operaciones son de valor
        // absoluto. Ver patchIsRepeatable().
        repeatable: patchIsRepeatable(aMandar),
        maxAttempts: 3,
      }
    )

    const issues = data.issues ?? []

    if (data.status === 'INVALID' || (issues.length > 0 && hasBlockingIssues(issues))) {
      return {
        status: 'invalido',
        submissionId: data.submissionId ?? null,
        requestId,
        httpStatus,
        issues,
        message: describeIssues(issues),
        attempts,
      }
    }

    return {
      status: 'aceptado',
      submissionId: data.submissionId ?? null,
      requestId,
      httpStatus,
      issues,
      // Los avisos no bloquean, pero se guardan: son la pista de por qué un
      // cambio «aceptado» no acaba de aparecer en la tienda.
      message: issues.length > 0 ? describeIssues(issues) : null,
      attempts,
    }
  } catch (error) {
    if (error instanceof AmazonApiError) {
      return {
        status: 'error',
        submissionId: null,
        requestId: error.requestId,
        httpStatus: error.httpStatus,
        issues: error.issues,
        message: error.humanMessage,
        // Los intentos REALES, que los cuenta spApiRequest y los mete en el
        // error. Antes iba un 1 fijo y el registro decía «1 intento» de cambios
        // que habían salido tres veces hacia la tienda de un cliente.
        attempts: error.attempts,
      }
    }
    throw error
  }
}

/**
 * Cambia el PRECIO de un listing.
 *
 * La ruta del atributo es larga y hay que respetarla entera:
 * `purchasable_offer[].our_price[].schedule[].value_with_tax`. Y `value_with_tax`
 * es el precio CON IMPUESTOS INCLUIDOS, que es justo como se trabaja en España:
 * el número que se teclea en la pantalla es el que ve el comprador.
 *
 * `merge` Y NO `replace`, POR LA MISMA RAZÓN QUE EN updateQuantity.
 * `purchasable_offer` no es «el precio»: es el bloque de oferta entero, y ahí
 * dentro conviven, para el MISMO marketplace, cosas que no estamos mandando —
 * la entrada de otra audiencia (B2B; de hecho la lectura filtra por
 * offerType 'B2C' precisamente porque coexisten, ver normalizeListingItem), el
 * precio de rebaja programado con sus ventanas start_at/end_at, y los límites
 * mínimo y máximo que el vendedor tenga puestos.
 *
 * Con `replace` y un valor que no los incluya, TODO ESO SE PIERDE: el cliente
 * cambia de precio y se le desactiva la rebaja o los límites, sin ningún error
 * — el envío responde ACCEPTED igual. Es exactamente la pérdida que el stock ya
 * evitaba a conciencia veinte líneas más abajo, y la regla vale para los dos.
 *
 * Sigue siendo de valor absoluto, así que patchIsRepeatable() lo da por
 * repetible y los reintentos no cambian: mandarlo dos veces deja el mismo
 * precio.
 *
 * PENDIENTE DE COMPROBAR CONTRA UNA CUENTA DE VERDAD: el ejemplo que publica
 * Amazon para cambiar precio usa `replace`, y en `merge` los selectores de este
 * atributo son marketplace_id + audience. Aquí no se manda `audience` (el
 * ejemplo de Amazon tampoco). Si en las pruebas se viera que el precio no llega
 * a aplicarse —el cambio se quedaría en «enviado» sin pasar nunca a
 * «confirmado», que es justo la señal para la que existe confirmSubmissions—,
 * la alternativa buena NO es volver a `replace` a secas: es leer el
 * purchasable_offer actual con getListingsItem (includedData=attributes) y
 * reenviarlo entero cambiando solo el value_with_tax de la entrada B2C. Cuesta
 * una llamada por SKU y conserva el resto de la oferta igual.
 */
export async function updatePrice(
  creds: AmazonCredentials,
  target: ListingTarget,
  params: { price: number; currency: string; validateOnly?: boolean }
): Promise<SubmissionOutcome> {
  assertEditable(target, 'precio', params.price)

  const patches: PatchOperation[] = [
    {
      op: 'merge',
      path: '/attributes/purchasable_offer',
      value: [
        {
          marketplace_id: target.marketplaceId,
          currency: params.currency,
          our_price: [{ schedule: [{ value_with_tax: params.price }] }],
        },
      ],
    },
  ]

  return sendPatch(creds, target, patches, params.validateOnly ?? false)
}

/**
 * Cambia el STOCK de un listing gestionado por el vendedor.
 *
 * `merge` y NO `replace`, y la diferencia es real: el bloque
 * fulfillment_availability puede llevar además `restock_date` y
 * `lead_time_to_ship_max_days`. Con `replace` y un valor que no los incluya,
 * ESOS CAMPOS SE PIERDEN — se le borraría al cliente el plazo de envío que
 * tenía configurado sin que nadie se entere. `merge` cambia solo la cantidad.
 *
 * Sigue siendo de valor absoluto, así que se puede repetir sin sumar dos veces.
 */
export async function updateQuantity(
  creds: AmazonCredentials,
  target: ListingTarget,
  params: { quantity: number; validateOnly?: boolean }
): Promise<SubmissionOutcome> {
  assertEditable(target, 'cantidad', params.quantity)

  const patches: PatchOperation[] = [
    {
      op: 'merge',
      path: '/attributes/fulfillment_availability',
      value: [
        {
          // Siempre el canal del vendedor: es el único cuyo stock se puede
          // escribir, y assertEditable() ya ha cortado si el listing es FBA.
          fulfillment_channel_code: MFN_CHANNEL_CODE,
          quantity: params.quantity,
        },
      ],
    },
  ]

  return sendPatch(creds, target, patches, params.validateOnly ?? false)
}

/**
 * Aplica un cambio, sea del campo que sea.
 *
 * Es la puerta única que usa el envío en lote: así el día que se añada un tercer
 * campo, quien manda los lotes no cambia.
 */
export async function applyChange(
  creds: AmazonCredentials,
  target: ListingTarget,
  change: {
    field: AmazonSubmissionField
    value: number
    currency?: string | null
    validateOnly?: boolean
  }
): Promise<SubmissionOutcome> {
  if (change.field === 'precio') {
    if (!change.currency) {
      throw new AmazonApiError({
        kind: 'peticion',
        message: `${target.sku}: cambio de precio sin divisa`,
        humanMessage:
          'No se puede enviar un precio sin saber en qué moneda va. Refresca el catálogo para que se rellene.',
      })
    }
    return updatePrice(creds, target, {
      price: change.value,
      currency: change.currency,
      validateOnly: change.validateOnly,
    })
  }

  return updateQuantity(creds, target, {
    quantity: change.value,
    validateOnly: change.validateOnly,
  })
}

/* ------------------------------------------------------------------ */
/* Leer listings SUELTOS, por SKU                                      */
/* ------------------------------------------------------------------ */

/** Lo que admite `identifiers` en una sola llamada. Lo pone Amazon, no nosotros */
const MAX_SKUS_POR_LLAMADA = 20

/**
 * Los listings de unos SKU CONCRETOS.
 *
 * ESTO ES LA PUERTA DE ATRÁS AL TOPE DE 1.000, y es el motivo de que exista.
 *
 * `fetchCatalog()` recorre el catálogo entero paginando, y searchListingsItems
 * deja de dar páginas a los 1.000 SKU. Pero pidiendo IDENTIFICADORES CONCRETOS
 * no hay nada que paginar: se piden veinte, contesta esos veinte. Un catálogo
 * de 3.000 referencias se puede leer entero en 150 llamadas.
 *
 * Para qué hace falta: el censo por informe llena el espejo con el catálogo
 * completo pero SIN `product_type`, porque el informe de listings no lo trae. Y
 * sin `product_type` Amazon rechaza cualquier cambio de precio o de stock. O
 * sea que en un cliente de más de 1.000 referencias, todo lo que pasa de la
 * milésima queda en el espejo y no se puede tocar — y el ciclo de quince
 * minutos, que es quien rellenaría ese campo, tampoco llega nunca hasta ahí.
 *
 * No sustituye a `fetchCatalog()`: aquella descubre lo que hay, esta completa
 * lo que ya se sabe que existe.
 */
export async function fetchListingsBySku(
  creds: AmazonCredentials,
  options: {
    marketplaceId: string
    skus: string[]
    /**
     * Qué pedir. Por defecto, resumen + ofertas + disponibilidad, que es lo que
     * necesita el refresco del catálogo. Quien solo quiere el STOCK —el auditor—
     * pide `['summaries', 'fulfillmentAvailability']`: sin las ofertas la
     * respuesta pesa menos y tarda menos, y con 700 llamadas por pasada cada
     * décima de segundo de latencia cuenta.
     */
    incluir?: string[]
  }
): Promise<{ items: AmazonCatalogItem[]; noVinieron: string[]; llamadas: number }> {
  const items: AmazonCatalogItem[] = []
  const vistos = new Set<string>()
  let llamadas = 0

  for (let i = 0; i < options.skus.length; i += MAX_SKUS_POR_LLAMADA) {
    const lote = options.skus.slice(i, i + MAX_SKUS_POR_LLAMADA)

    const { data } = await spApiRequest<ListingsSearchResponse>(creds, 'searchListingsItems', {
      method: 'GET',
      path: `/listings/2021-08-01/items/${encodeURIComponent(creds.sellingPartnerId)}`,
      query: {
        marketplaceIds: [options.marketplaceId],
        identifiers: lote,
        identifiersType: 'SKU',
        includedData: options.incluir ?? ['summaries', 'offers', 'fulfillmentAvailability'],
        issueLocale: ISSUE_LOCALE,
        pageSize: MAX_SKUS_POR_LLAMADA,
      },
    })
    llamadas += 1

    for (const raw of data.items ?? []) {
      const item = normalizeListingItem(raw, options.marketplaceId)
      if (!item) continue
      items.push(item)
      vistos.add(item.sku)
    }
  }

  /**
   * LOS QUE NO CONTESTA SE DEVUELVEN, no se ignoran.
   *
   * Un SKU que está en nuestro espejo y que Amazon no devuelve al preguntar por
   * él ya no existe en su catálogo. Callárselo dejaría el trabajo dando vueltas
   * sobre los mismos SKU en cada pasada: se piden, no vienen, siguen sin
   * `product_type`, se vuelven a pedir.
   */
  return { items, noVinieron: options.skus.filter((s) => !vistos.has(s)), llamadas }
}

/* ------------------------------------------------------------------ */
/* Las incidencias de unos listings, por SKU                           */
/* ------------------------------------------------------------------ */

/** Un listing con lo que Amazon dice que tiene mal. Ver fetchIncidenciasPorSku */
export interface ListingConIncidencias {
  sku: string
  asin: string | null
  titulo: string | null
  /** BUYABLE / DISCOVERABLE, del resumen de ESTE marketplace. Vacío = ninguno */
  estado: string[]
  productType: string | null
  /**
   * Las incidencias tal cual las da Amazon, sin interpretar. `undefined` = la
   * respuesta no traía el campo; `[]` = lo traía y estaba vacío. Quien las lee
   * tiene que decidir qué hacer con cada caso: aquí no se inventa ninguno.
   */
  incidencias: unknown
}

/**
 * Las incidencias de unos SKU CONCRETOS: lo que Amazon dice que está mal en cada
 * listing, y qué ha hecho por ello (ocultarlo, quitarlo del catálogo...).
 *
 * Misma operación y mismo cubo de fichas que fetchListingsBySku, a propósito: no
 * hay otra puerta. El informe de listings no trae las incidencias, y las
 * notificaciones (LISTINGS_ITEM_ISSUES_CHANGE) exigen una cola SQS o un bus de
 * EventBridge que este ERP no tiene. Veinte SKU por llamada, y se pide solo lo
 * imprescindible —resumen e incidencias, sin ofertas ni disponibilidad— para que
 * la respuesta pese lo menos posible: son miles de llamadas por vuelta.
 *
 * NO es el panel «Gestionar su cumplimiento» de Seller Central: ese no tiene API.
 * Esto es lo que Amazon pega al propio listing.
 *
 * Los SKU que Amazon no devuelve se listan en `noVinieron`: ya no existen en su
 * catálogo, y callárselo dejaría la revisión pidiéndolos para siempre.
 */
export async function fetchIncidenciasPorSku(
  creds: AmazonCredentials,
  options: { marketplaceId: string; skus: string[] }
): Promise<{ items: ListingConIncidencias[]; noVinieron: string[]; llamadas: number }> {
  const items: ListingConIncidencias[] = []
  const vistos = new Set<string>()
  let llamadas = 0

  for (let i = 0; i < options.skus.length; i += MAX_SKUS_POR_LLAMADA) {
    const lote = options.skus.slice(i, i + MAX_SKUS_POR_LLAMADA)

    const { data } = await spApiRequest<ListingsSearchResponse>(creds, 'searchListingsItems', {
      method: 'GET',
      path: `/listings/2021-08-01/items/${encodeURIComponent(creds.sellingPartnerId)}`,
      query: {
        marketplaceIds: [options.marketplaceId],
        identifiers: lote,
        identifiersType: 'SKU',
        includedData: ['summaries', 'issues'],
        issueLocale: ISSUE_LOCALE,
        pageSize: MAX_SKUS_POR_LLAMADA,
      },
    })
    llamadas += 1

    for (const raw of data.items ?? []) {
      if (typeof raw.sku !== 'string' || !raw.sku) continue
      const resumen =
        raw.summaries?.find((s) => s.marketplaceId === options.marketplaceId) ?? raw.summaries?.[0]
      items.push({
        sku: raw.sku,
        asin: resumen?.asin ?? null,
        titulo: resumen?.itemName ?? null,
        estado: Array.isArray(resumen?.status) ? resumen.status.filter((x) => typeof x === 'string') : [],
        productType: resumen?.productType ?? null,
        incidencias: raw.issues,
      })
      vistos.add(raw.sku)
    }
  }

  return { items, noVinieron: options.skus.filter((s) => !vistos.has(s)), llamadas }
}

/* ------------------------------------------------------------------ */
/* La oferta entera: precio, límites y rebajas                         */
/* ------------------------------------------------------------------ */

/**
 * Lo que un vendedor tiene puesto en `purchasable_offer` de un listing.
 *
 * NO ESTÁ EN EL ESPEJO Y NO PUEDE ESTARLO A COSTE CERO: el catálogo se lee con
 * `includedData=summaries,offers,fulfillmentAvailability`, y los límites y las
 * rebajas viven en `attributes`, que trae cientos de campos por SKU. Pedirlo
 * siempre para usarlo en una pantalla que se abre de vez en cuando sería pagar
 * ese peso 96 veces al día.
 */
export interface OfertaListing {
  sku: string
  /** El que ve el comprador, con impuestos */
  precio: number | null
  moneda: string | null
  /** Suelo que el vendedor le ha puesto a la fijación automática de precios */
  precioMinimo: number | null
  precioMaximo: number | null
  /** Una rebaja programada, si la hay */
  rebaja: { importe: number | null; desde: string | null; hasta: string | null } | null
  /**
   * La regla de «Automatizar precios» de Amazon en la que está la oferta del comprador normal (el `rule_id`, p. ej.
   * «328182282407-COMPETITIVE_BUYBOX»). null = ninguna: Amazon no le mueve el precio.
   */
  reglaAutomatica: string | null
  /** La de la oferta para empresas (B2B), si tiene. Esa no se puede quitar por API (Amazon no lo permite) */
  reglaEmpresas: string | null
}

interface OfertaCruda {
  marketplace_id?: unknown
  currency?: unknown
  our_price?: { schedule?: { value_with_tax?: unknown }[] }[]
  minimum_seller_allowed_price?: { schedule?: { value_with_tax?: unknown }[] }[]
  maximum_seller_allowed_price?: { schedule?: { value_with_tax?: unknown }[] }[]
  discounted_price?: {
    schedule?: { value_with_tax?: unknown; start_at?: unknown; end_at?: unknown }[]
  }[]
  audience?: unknown
  automated_pricing_merchandising_rule_plan?: { merchandising_rule?: { rule_id?: unknown } }[] | null
}

/**
 * La regla de «Automatizar precios» de una oferta: el primer `rule_id` de `automated_pricing_merchandising_rule_plan`.
 * Sin el atributo (o vacío), null: la oferta no está en ninguna regla.
 */
export function reglaDeOferta(plan: unknown): string | null {
  if (!Array.isArray(plan)) return null
  for (const x of plan) {
    const id = (x as { merchandising_rule?: { rule_id?: unknown } } | null)?.merchandising_rule?.rule_id
    if (typeof id === 'string' && id.trim()) return id.trim()
  }
  return null
}

function primerImporte(bloque: { schedule?: { value_with_tax?: unknown }[] }[] | undefined):
  | number
  | null {
  const v = bloque?.[0]?.schedule?.[0]?.value_with_tax
  return parseAmazonAmount(v)
}

/**
 * Lee la oferta de unos SKU concretos.
 *
 * Va por `identifiers`, veinte por llamada, igual que fetchListingsBySku: así no
 * aplica el tope de 1.000 del paginado y un catálogo de 3.000 referencias se lee
 * en 150 llamadas.
 *
 * DE LAS OFERTAS DEL MISMO MARKETPLACE SE COGE LA B2C. En `purchasable_offer`
 * conviven la del comprador normal y la de empresas, y mezclarlas enseñaría un
 * precio que no es el de la ficha — el mismo motivo por el que la lectura del
 * catálogo filtra por offerType 'B2C'.
 */
export async function fetchOfertas(
  creds: AmazonCredentials,
  options: { marketplaceId: string; skus: string[] }
): Promise<{ ofertas: OfertaListing[]; noVinieron: string[]; llamadas: number }> {
  const ofertas: OfertaListing[] = []
  const vistos = new Set<string>()
  let llamadas = 0

  for (let i = 0; i < options.skus.length; i += MAX_SKUS_POR_LLAMADA) {
    const lote = options.skus.slice(i, i + MAX_SKUS_POR_LLAMADA)

    const { data } = await spApiRequest<{
      items?: { sku?: string; attributes?: { purchasable_offer?: OfertaCruda[] } }[]
    }>(creds, 'searchListingsItems', {
      method: 'GET',
      path: `/listings/2021-08-01/items/${encodeURIComponent(creds.sellingPartnerId)}`,
      query: {
        marketplaceIds: [options.marketplaceId],
        identifiers: lote,
        identifiersType: 'SKU',
        includedData: ['attributes'],
        issueLocale: ISSUE_LOCALE,
        pageSize: MAX_SKUS_POR_LLAMADA,
      },
    })
    llamadas += 1

    for (const item of data.items ?? []) {
      const sku = item.sku
      if (!sku) continue
      vistos.add(sku)

      const bloques = (item.attributes?.purchasable_offer ?? []).filter(
        (o) => o.marketplace_id === options.marketplaceId || o.marketplace_id === undefined
      )
      // La de empresas lleva `audience: 'B2B'`; la del comprador normal, ninguna o 'ALL' (según la cuenta).
      const oferta = bloques.find((o) => o.audience === undefined || o.audience === 'ALL') ?? bloques.find((o) => o.audience !== 'B2B') ?? bloques[0]
      const empresas = bloques.find((o) => o.audience === 'B2B')

      const rebajaCruda = oferta?.discounted_price?.[0]?.schedule?.[0]
      ofertas.push({
        sku,
        precio: primerImporte(oferta?.our_price),
        moneda: typeof oferta?.currency === 'string' ? oferta.currency : null,
        precioMinimo: primerImporte(oferta?.minimum_seller_allowed_price),
        precioMaximo: primerImporte(oferta?.maximum_seller_allowed_price),
        rebaja: rebajaCruda
          ? {
              importe: parseAmazonAmount(rebajaCruda.value_with_tax),
              desde: typeof rebajaCruda.start_at === 'string' ? rebajaCruda.start_at : null,
              hasta: typeof rebajaCruda.end_at === 'string' ? rebajaCruda.end_at : null,
            }
          : null,
        reglaAutomatica: oferta?.audience === 'B2B' ? null : reglaDeOferta(oferta?.automated_pricing_merchandising_rule_plan),
        reglaEmpresas: reglaDeOferta(empresas?.automated_pricing_merchandising_rule_plan),
      })
    }
  }

  return { ofertas, noVinieron: options.skus.filter((s) => !vistos.has(s)), llamadas }
}

/**
 * SACA UNA OFERTA DE LA REGLA DE «AUTOMATIZAR PRECIOS» DE AMAZON (en un país).
 *
 * Es lo que documenta Amazon («Manage automated pricing rules with SP-API»): un `merge` sobre `purchasable_offer`
 * con el plan de reglas a null y el selector `audience: 'ALL'` (un merge necesita los selectores). `merge`, no
 * `replace`: el mínimo, el máximo y la rebaja programada del vendedor se quedan como están. Se reenvía el precio
 * de hoy tal cual (si se conoce), por lo mismo que en fijarLimitesPrecio: nunca una oferta sin `our_price`.
 *
 * Amazon lo aplica con retraso: un ACCEPTED solo dice que lo ha recibido. Hay que volver a leer la oferta
 * (fetchOfertas → reglaAutomatica) para saber que ya no está en la regla. Las reglas de empresas (B2B) no se
 * pueden quitar así: Amazon no lo permite por API.
 */
export function patchQuitarReglaAutomatica(marketplaceId: string, params: { currency: string; precio: number | null }): PatchOperation[] {
  const oferta: Record<string, unknown> = {
    marketplace_id: marketplaceId,
    currency: params.currency,
    audience: 'ALL',
    automated_pricing_merchandising_rule_plan: null,
  }
  if (params.precio != null && Number.isFinite(params.precio) && params.precio > 0) {
    oferta.our_price = [{ schedule: [{ value_with_tax: params.precio }] }]
  }
  return [{ op: 'merge', path: '/attributes/purchasable_offer', value: [oferta] }]
}

export async function quitarReglaAutomatica(
  creds: AmazonCredentials,
  target: ListingTarget,
  params: { currency: string; precio: number | null }
): Promise<SubmissionOutcome> {
  if (params.precio != null) assertEditable(target, 'precio', params.precio)
  else if (!target.productType) assertEditable(target, 'precio', 0)
  return sendPatch(creds, target, patchQuitarReglaAutomatica(target.marketplaceId, params), false)
}

/**
 * DEVUELVE UNA OFERTA A UNA REGLA DE «AUTOMATIZAR PRECIOS» DE AMAZON (la que tenía antes de pasarla al motor).
 *
 * Amazon exige los dos límites (mínimo y máximo) al meter un producto en una regla: son los que tenía la oferta
 * cuando se le quitó. `merge` con el selector `audience: 'ALL'`, igual que al quitarla.
 */
export function patchPonerReglaAutomatica(
  marketplaceId: string,
  params: { currency: string; regla: string; minimo: number; maximo: number }
): PatchOperation[] {
  return [
    {
      op: 'merge',
      path: '/attributes/purchasable_offer',
      value: [
        {
          marketplace_id: marketplaceId,
          currency: params.currency,
          audience: 'ALL',
          minimum_seller_allowed_price: [{ schedule: [{ value_with_tax: params.minimo }] }],
          maximum_seller_allowed_price: [{ schedule: [{ value_with_tax: params.maximo }] }],
          automated_pricing_merchandising_rule_plan: [{ merchandising_rule: { rule_id: params.regla } }],
        },
      ],
    },
  ]
}

export async function ponerReglaAutomatica(
  creds: AmazonCredentials,
  target: ListingTarget,
  params: { currency: string; regla: string; minimo: number; maximo: number }
): Promise<SubmissionOutcome> {
  assertEditable(target, 'precio', params.minimo)
  assertEditable(target, 'precio', params.maximo)
  return sendPatch(creds, target, patchPonerReglaAutomatica(target.marketplaceId, params), false)
}

/**
 * CAMBIA EL PRECIO MÍNIMO Y/O EL MÁXIMO DE UN LISTING, Y NADA MÁS.
 *
 * Es la contraria de `limpiarOferta`, y la diferencia es el verbo:
 *
 *   · limpiarOferta usa `replace` y SE LLEVA POR DELANTE todo lo que no manda: el
 *     mínimo, el máximo y la rebaja programada. Es lo que se pide ahí.
 *   · ésta usa `merge`: solo cambia lo que se le pasa y respeta el resto. Si
 *     solo se corrige el mínimo, el máximo del vendedor y su rebaja programada
 *     se quedan exactamente como estaban.
 *
 * ESTO ES LO QUE ARREGLA UN «ERROR DE PRECIO». Con la fijación automática de
 * precios, Amazon marca el listing como error y deja de venderlo cuando el
 * precio publicado se sale del rango [mínimo, máximo]. Ver
 * lib/precios-limites/diagnostico.ts.
 *
 * SE MANDA SIEMPRE EL PRECIO, con el valor que tiene hoy, aunque no se quiera
 * cambiar: un `purchasable_offer` sin `our_price` es una oferta sin precio —ver
 * el comentario de limpiarOferta— y no se arriesga. Es idempotente: el precio
 * que se manda es el mismo que Amazon ya tiene.
 *
 * Y SOLO SE MANDA EL LÍMITE QUE SE PIDE. Un `null` aquí significa «no lo toques»,
 * no «bórralo»: borrar un límite es otra operación, y esa no se hace desde esta
 * función ni por descuido.
 */
export async function fijarLimitesPrecio(
  creds: AmazonCredentials,
  target: ListingTarget,
  params: {
    /** El precio que tiene hoy. Se reenvía tal cual */
    precio: number
    currency: string
    /** El mínimo nuevo. null = no se toca */
    minimo: number | null
    /** El máximo nuevo. null = no se toca */
    maximo: number | null
    validateOnly?: boolean
  }
): Promise<SubmissionOutcome> {
  assertEditable(target, 'precio', params.precio)
  if (params.minimo === null && params.maximo === null) {
    throw new AmazonApiError({
      kind: 'peticion',
      message: `${target.sku}: no se ha pedido cambiar ningún límite`,
      humanMessage: 'No hay ningún límite que corregir en este listing.',
    })
  }
  for (const limite of [params.minimo, params.maximo]) {
    if (limite !== null) assertEditable(target, 'precio', limite)
  }

  return sendPatch(
    creds,
    target,
    patchLimitesPrecio(target.marketplaceId, params),
    params.validateOnly ?? false
  )
}

/**
 * EL PATCH EXACTO de fijarLimitesPrecio, aparte y puro.
 *
 * Existe para poder COMPROBAR qué JSON viaja a la tienda de un cliente sin tener
 * que llamar a Amazon: cambiar un límite de precio es de las pocas escrituras
 * del ERP que no se pueden deshacer sabiendo el valor anterior sin haberlo
 * leído antes, y el cuerpo se prueba en lib/precios-limites/patch.prueba.ts.
 */
export function patchLimitesPrecio(
  marketplaceId: string,
  params: { precio: number; currency: string; minimo: number | null; maximo: number | null }
): PatchOperation[] {
  const oferta: Record<string, unknown> = {
    marketplace_id: marketplaceId,
    currency: params.currency,
    our_price: [{ schedule: [{ value_with_tax: params.precio }] }],
  }
  if (params.minimo !== null) {
    oferta.minimum_seller_allowed_price = [{ schedule: [{ value_with_tax: params.minimo }] }]
  }
  if (params.maximo !== null) {
    oferta.maximum_seller_allowed_price = [{ schedule: [{ value_with_tax: params.maximo }] }]
  }
  return [{ op: 'merge', path: '/attributes/purchasable_offer', value: [oferta] }]
}

/**
 * DEJA LA OFERTA CON EL PRECIO Y NADA MÁS: sin mínimo, sin máximo y sin rebaja.
 *
 * ESTO USA `replace` Y ESO ES EL PUNTO, no un descuido. `updatePrice` usa
 * `merge` precisamente para NO tocar los límites ni la rebaja del cliente, y su
 * comentario avisa de que `replace` se los llevaría por delante sin dar error.
 *
 * Aquí se los quiere llevar por delante. Esa es la operación: el vendedor tiene
 * mínimos y máximos viejos que le frenan la fijación de precios, y rebajas
 * programadas que ya no vienen a cuento, y quiere el listing limpio.
 *
 * De ahí que sea una función aparte con este nombre y no un parámetro de
 * `updatePrice`. Un booleano `borrarLimites` en la función que usa el
 * sincronismo de stock sería una bomba a un carácter de distancia del camino
 * que corre solo cada quince minutos.
 *
 * EL PRECIO HAY QUE MANDARLO SIEMPRE, aunque no se quiera cambiar: un
 * `purchasable_offer` sin `our_price` es una oferta sin precio, y eso Amazon lo
 * rechaza o lo deja sin publicar. Quien llame se encarga de pasar el que ya
 * tiene si no lo va a tocar.
 */
export async function limpiarOferta(
  creds: AmazonCredentials,
  target: ListingTarget,
  params: {
    precio: number
    currency: string
    /** Se conserva la rebaja pero terminando en esta fecha (ISO). null = se quita */
    rebajaHasta?: { importe: number; desde: string; hasta: string } | null
    validateOnly?: boolean
  }
): Promise<SubmissionOutcome> {
  assertEditable(target, 'precio', params.precio)

  const oferta: Record<string, unknown> = {
    marketplace_id: target.marketplaceId,
    currency: params.currency,
    our_price: [{ schedule: [{ value_with_tax: params.precio }] }],
  }
  // Si se pide terminar la rebaja en vez de quitarla, se reenvía con la fecha
  // nueva. Todo lo que no se incluya aquí desaparece, que es lo que se busca.
  if (params.rebajaHasta) {
    oferta.discounted_price = [
      {
        schedule: [
          {
            value_with_tax: params.rebajaHasta.importe,
            start_at: params.rebajaHasta.desde,
            end_at: params.rebajaHasta.hasta,
          },
        ],
      },
    ]
  }

  return sendPatch(
    creds,
    target,
    [{ op: 'replace', path: '/attributes/purchasable_offer', value: [oferta] }],
    params.validateOnly ?? false
  )
}

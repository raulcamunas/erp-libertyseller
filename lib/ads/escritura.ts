/**
 * AMAZON ADS · LAS LLAMADAS QUE CREAN COSAS EN LA CUENTA DE UN CLIENTE.
 * SOLO SERVIDOR.
 *
 * ESTO ESCRIBE EN LA CUENTA DEL CLIENTE. Aquí solo están las llamadas sueltas (una campaña, un grupo, un anuncio, los grupos de segmentación de la automática); quién las encadena, con qué
 * permisos y dejando qué rastro está en crear-estructura.ts.
 *
 *
 * ============ LAS CAMPAÑAS SE CREAN EN PAUSA Y SE ACTIVAN AL TERMINAR ============
 *
 * `crearCampana` la crea en pausa: mientras se le ponen el grupo, el anuncio y las segmentaciones de la automática no gasta nada. Desde el 30 nov 2026 (Raúl: «quiero que directamente
 * aparezcan activas») crear-estructura.ts la ACTIVA en cuanto está montada; antes se quedaba en pausa hasta que una persona la activara.
 *
 *
 * ============ LA v3 DEVUELVE 207 ============
 *
 * Cada escritura de la v3 responde con un código de éxito aunque falle lo que se pidió: el cuerpo trae dos listas, `success` y `error`, y hay que mirarlas. `llamarAds` solo lanza con un 4xx/5xx
 * de verdad, así que un «207 con el error dentro» pasaba por bueno. `aislar()` lo convierte en una excepción con el motivo de Amazon.
 */

import { llamarAds } from './datos'
import { AdsError } from './oauth'
import type { CampanaPlan, TargetAuto } from './estructura'
import { pujaParaAmazon } from './agente/tipos'

const T_CAMPANA = 'application/vnd.spCampaign.v3+json'
const T_GRUPO = 'application/vnd.spAdGroup.v3+json'
const T_ANUNCIO = 'application/vnd.spProductAd.v3+json'
const T_TARGET = 'application/vnd.spTargetingClause.v3+json'

const cabeceras = (tipo: string) => ({ Accept: tipo, 'Content-Type': tipo })

type ListaMulti = {
  success?: Array<Record<string, unknown>>
  error?: Array<{ index?: number; errors?: Array<{ errorType?: string; errorValue?: unknown }> }>
}

/** El tipo (`errorType`: entityStateError, rangeError, throttledError…), la razón (`reason`: ARCHIVED_ENTITY, TOO_LOW…) y el texto de un error de la v3 */
export function partesDelError(e: { errors?: Array<{ errorType?: string; errorValue?: unknown }> } | undefined): { tipo: string | null; razon: string | null; texto: string | null } {
  const primero = e?.errors?.[0]
  if (!primero) return { tipo: null, razon: null, texto: null }
  const crudo = JSON.stringify(primero.errorValue ?? {})
  const razon = /"reason"\s*:\s*"([^"]+)"/.exec(crudo)?.[1] ?? null
  const mensaje = /"message"\s*:\s*"([^"]+)"/.exec(crudo)?.[1] ?? null
  return { tipo: primero.errorType ?? null, razon, texto: mensaje ?? (crudo && crudo !== '{}' ? crudo.slice(0, 200) : null) }
}

/**
 * El motivo legible de un error de la v3: SIEMPRE su tipo y su razón (de ellos depende si se reintenta, no cuenta o cuenta como autorización:
 * clasificarErrorDeAmazon), y después el texto que traiga dentro
 */
export function motivoDe(e: { errors?: Array<{ errorType?: string; errorValue?: unknown }> } | undefined): string {
  const { tipo, razon, texto } = partesDelError(e)
  if (!tipo && !razon && !texto) return 'Amazon no ha dicho por qué'
  const cabeza = `${tipo ?? 'ERROR'}${razon ? ` (${razon})` : ''}`
  return texto && texto !== razon ? `${cabeza}: ${texto}` : cabeza
}

/**
 * Del cuerpo de una escritura al elemento creado o cambiado, o una excepción con lo que dijo Amazon. `clave` es la lista de la respuesta (`campaigns`, `adGroups`, `productAds`,
 * `targetingClauses`). La excepción lleva el `errorType` y la `reason` de Amazon (tipoAmazon, razon) además de tenerlos en el texto.
 */
export function aislar(cuerpo: unknown, clave: string, indice = 0): Record<string, unknown> {
  const lista = (cuerpo as Record<string, ListaMulti> | null)?.[clave]
  const bien = lista?.success?.find((s) => (s.index as number | undefined) === indice) ?? lista?.success?.[indice]
  if (bien) return bien
  const mal = lista?.error?.find((e) => (e.index ?? 0) === indice) ?? lista?.error?.[0]
  const partes = partesDelError(mal)
  throw new AdsError(`Amazon no ha creado el elemento (${clave}): ${motivoDe(mal)}`, {
    estado: 207,
    cuerpo: JSON.stringify(cuerpo).slice(0, 600),
    tipoAmazon: partes.tipo ?? undefined,
    razon: partes.razon ?? undefined,
  })
}

/**
 * Como `aislar`, para BORRAR: si Amazon dice que el elemento ya no existe (o ya está archivado), el borrado ya está hecho. Así deshacer es idempotente: un
 * reintento tras un fallo a mitad no se atasca en lo que ya se borró la vez anterior. Cualquier otro error se lanza igual.
 */
export function aislarBorrado(cuerpo: unknown, clave: string): void {
  try {
    aislar(cuerpo, clave)
  } catch (e) {
    if (e instanceof AdsError && yaNoExiste(`${e.message} ${e.cuerpo ?? ''}`)) return
    throw e
  }
}

/** PURO. ¿El error de un borrado dice que el elemento ya no está (no encontrado o ya archivado)? */
export function yaNoExiste(texto: string): boolean {
  return /entityNotFound|ENTITY_NOT_FOUND|NOT_FOUND|already archived|ya archivad|is archived|ARCHIVED_ENTITY/i.test(texto)
}

function idDe(elemento: Record<string, unknown>, campo: string): string {
  const id = elemento[campo] ?? (elemento[campo.replace(/Id$/, '')] as Record<string, unknown> | undefined)?.[campo]
  if (id == null || String(id) === '') throw new AdsError(`Amazon ha contestado sin «${campo}»: ${JSON.stringify(elemento).slice(0, 200)}`)
  return String(id)
}

/** Crea una campaña en pausa (crear-estructura.ts la activa al terminar de montarla). Devuelve su campaignId */
export async function crearCampana(conexionId: string, profileId: number, c: CampanaPlan): Promise<string> {
  const res = await llamarAds<unknown>(conexionId, '/sp/campaigns', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_CAMPANA),
    cuerpo: {
      campaigns: [
        {
          name: c.nombre,
          targetingType: c.targetingType,
          state: 'PAUSED',
          budget: { budgetType: 'DAILY', budget: c.presupuestoDiario },
          dynamicBidding: {
            strategy: c.estrategiaPuja,
            placementBidding: [{ placement: 'PLACEMENT_TOP', percentage: Math.round(c.topBusquedasPct) }],
          },
        },
      ],
    },
  })
  return idDe(aislar(res, 'campaigns'), 'campaignId')
}

/** Crea el grupo de anuncios de una campaña. Devuelve su adGroupId */
export async function crearGrupo(conexionId: string, profileId: number, campaignId: string, nombre: string, pujaPorDefecto: number): Promise<string> {
  const res = await llamarAds<unknown>(conexionId, '/sp/adGroups', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_GRUPO),
    cuerpo: { adGroups: [{ campaignId, name: nombre, state: 'ENABLED', defaultBid: pujaPorDefecto }] },
  })
  return idDe(aislar(res, 'adGroups'), 'adGroupId')
}

/**
 * Pone el producto en el grupo. Una cuenta de VENDEDOR anuncia por SKU; una de PROVEEDOR (vendor), por ASIN. Devuelve el adId.
 */
export async function crearAnuncio(
  conexionId: string,
  profileId: number,
  campaignId: string,
  adGroupId: string,
  producto: { asin: string; sku: string },
  tipoDeCuenta: string | null
): Promise<string> {
  const anuncio = tipoDeCuenta === 'vendor' ? { asin: producto.asin } : { sku: producto.sku }
  const res = await llamarAds<unknown>(conexionId, '/sp/productAds', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_ANUNCIO),
    cuerpo: { productAds: [{ campaignId, adGroupId, state: 'ENABLED', ...anuncio }] },
  })
  return idDe(aislar(res, 'productAds'), 'adId')
}

interface ClausulaCruda {
  targetId?: string | number
  state?: string
  bid?: number
  expression?: Array<{ type?: string }>
}

/**
 * Deja los grupos de segmentación de una campaña AUTOMÁTICA como los pide el SOP: unos encendidos a su puja y otros apagados.
 *
 * Amazon crea los cuatro al crear el grupo de anuncios automático. Aquí se leen y se ajustan. Devuelve cuántos ha dejado configurados.
 */
export async function configurarAutomatica(conexionId: string, profileId: number, campaignId: string, adGroupId: string, targets: readonly TargetAuto[], pujaBase: number): Promise<number> {
  const lista = await llamarAds<{ targetingClauses?: ClausulaCruda[] }>(conexionId, '/sp/targets/list', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_TARGET),
    cuerpo: { adGroupIdFilter: { include: [adGroupId] }, maxResults: 100 },
  })
  const existentes = new Map<string, ClausulaCruda>()
  for (const t of lista.targetingClauses ?? []) {
    const tipo = t.expression?.[0]?.type
    if (tipo) existentes.set(tipo, t)
  }

  const puja = (t: TargetAuto) => Math.max(0.02, Math.round(pujaBase * t.factorDePuja * 100) / 100)
  const cambios = targets.filter((t) => existentes.has(t.tipo)).map((t) => ({ targetId: String(existentes.get(t.tipo)?.targetId), state: t.activo ? 'ENABLED' : 'PAUSED', bid: puja(t) }))
  // Los cuatro grupos de la automática NO se pueden crear a mano (la especificación de Amazon: «Auto Targeting - cannot be manually created»): los pone Amazon al crear el grupo de anuncios y aquí
  // solo se ajustan. Si falta alguno, se dice, y quien llama deshace la campaña
  const faltan = targets.filter((t) => !existentes.has(t.tipo))
  if (faltan.length > 0) throw new AdsError(`Amazon no ha creado los grupos de segmentación automáticos de la campaña (faltan: ${faltan.map((t) => t.nombre).join(', ')}).`)

  if (cambios.length > 0) {
    const res = await llamarAds<unknown>(conexionId, '/sp/targets', {
      perfilId: profileId,
      metodo: 'PUT',
      cabeceras: cabeceras(T_TARGET),
      cuerpo: { targetingClauses: cambios },
    })
    // Si alguno falla, la respuesta lo dice en `error`: se mira cada índice
    for (let i = 0; i < cambios.length; i++) aislar(res, 'targetingClauses', i)
  }
  return cambios.length
}

/**
 * Archiva una campaña (`POST /sp/campaigns/delete`: en la v3 el estado ARCHIVED no se puede poner con un PUT, solo se llega a él borrando). Solo se usa para deshacer lo que ESTA misma pasada acaba de
 * crear cuando algo falla a mitad (una campaña sin grupo ni anuncio no sirve y estorba en la cuenta del cliente). No se puede revertir: no se llama nunca sobre una campaña que no se haya creado en
 * esta misma ejecución.
 */
export async function archivarCampana(conexionId: string, profileId: number, campaignId: string): Promise<void> {
  const res = await llamarAds<unknown>(conexionId, '/sp/campaigns/delete', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_CAMPANA),
    cuerpo: { campaignIdFilter: { include: [campaignId] } },
  })
  aislar(res, 'campaigns')
}

/* ------------------------------------------------------------------ */
/* Keywords y negativas (el motor automático)                          */
/* ------------------------------------------------------------------ */

const T_NEGATIVA_DE_CAMPANA = 'application/vnd.spCampaignNegativeKeyword.v3+json'
const T_KEYWORD = 'application/vnd.spKeyword.v3+json'

/**
 * PURO. El texto de una palabra clave tal y como lo acepta Amazon Ads. Algunos signos de las búsquedas reales («crocs 42/43», «dios, hitler…», «argon + co2»)
 * hacen que Amazon rechace la keyword o la negativa (PATTERN_NOT_MATCHED «Keyword is invalid») y el cambio se quedaba sin hacer (28 nov 2026: 3 de 8 fallos
 * del agente). Se cambian por un espacio, que es como Amazon los trata al casar las búsquedas. Se quedan letras, números, espacios, «.», «-», «&» y «'».
 */
export const textoDeKeyword = (t: string) => t.replace(/[,+/\\;:|!?"“”«»()[\]{}<>*=#@$%^~`_]+/g, ' ').replace(/\s+/g, ' ').trim()

/** Excluye un término de una campaña entera (coincidencia exacta negativa). Devuelve el id de la negativa, que hace falta para deshacerlo */
export async function crearNegativaDeCampana(conexionId: string, profileId: number, campaignId: string, texto: string): Promise<string> {
  texto = textoDeKeyword(texto)
  if (!texto) throw new Error('El término se queda vacío al quitarle los signos que Amazon no acepta: no se crea la negativa.')
  const res = await llamarAds<unknown>(conexionId, '/sp/campaignNegativeKeywords', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_NEGATIVA_DE_CAMPANA),
    cuerpo: { campaignNegativeKeywords: [{ campaignId, keywordText: texto, matchType: 'NEGATIVE_EXACT', state: 'ENABLED' }] },
  })
  return idDe(aislar(res, 'campaignNegativeKeywords'), 'campaignNegativeKeywordId')
}

export async function borrarNegativaDeCampana(conexionId: string, profileId: number, negativaId: string): Promise<void> {
  const res = await llamarAds<unknown>(conexionId, '/sp/campaignNegativeKeywords/delete', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_NEGATIVA_DE_CAMPANA),
    cuerpo: { campaignNegativeKeywordIdFilter: { include: [negativaId] } },
  })
  aislarBorrado(res, 'campaignNegativeKeywords')
}

export type CoincidenciaDeKeyword = 'PHRASE' | 'EXACT' | 'BROAD'

/** Crea una keyword en un grupo de anuncios, activa y con su puja. Devuelve el keywordId */
export async function crearKeyword(conexionId: string, profileId: number, k: { campaignId: string; adGroupId: string; texto: string; coincidencia: CoincidenciaDeKeyword; puja: number; moneda?: string | null }): Promise<string> {
  k = { ...k, texto: textoDeKeyword(k.texto) }
  if (!k.texto) throw new Error('El término se queda vacío al quitarle los signos que Amazon no acepta: no se crea la palabra clave.')
  const res = await llamarAds<unknown>(conexionId, '/sp/keywords', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_KEYWORD),
    cuerpo: { keywords: [{ campaignId: k.campaignId, adGroupId: k.adGroupId, keywordText: k.texto, matchType: k.coincidencia, state: 'ENABLED', bid: pujaParaAmazon(k.puja, k.moneda) }] },
  })
  return idDe(aislar(res, 'keywords'), 'keywordId')
}

export async function borrarKeyword(conexionId: string, profileId: number, keywordId: string): Promise<void> {
  const res = await llamarAds<unknown>(conexionId, '/sp/keywords/delete', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_KEYWORD),
    cuerpo: { keywordIdFilter: { include: [keywordId] } },
  })
  aislarBorrado(res, 'keywords')
}

/* ------------------------------------------------------------------ */
/* Fichas de producto (ASIN): excluir y atacar                         */
/* ------------------------------------------------------------------ */

const T_NEGATIVA_DE_PRODUCTO = 'application/vnd.spNegativeTargetingClause.v3+json'

/**
 * EXCLUYE UN ASIN de un grupo de anuncios (segmentación negativa por productos, `ASIN_SAME_AS`). Es lo que pide el SOP cuando el término de búsqueda es un ASIN: una palabra clave negativa
 * «b08knpppgd» no excluye nada, y Amazon la acepta igual (el fallo es SILENCIOSO). Va por GRUPO porque la negativa de producto a nivel de campaña solo existe en las automáticas.
 * Contrastado con el OpenAPI oficial de SP v3 (POST /sp/negativeTargets; responde `negativeTargetingClauses.success[].targetId`). Devuelve ese id, que hace falta para deshacerlo.
 */
export async function crearNegativaDeProducto(conexionId: string, profileId: number, n: { campaignId: string; adGroupId: string; asin: string }): Promise<string> {
  const res = await llamarAds<unknown>(conexionId, '/sp/negativeTargets', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_NEGATIVA_DE_PRODUCTO),
    cuerpo: { negativeTargetingClauses: [{ campaignId: n.campaignId, adGroupId: n.adGroupId, expression: [{ type: 'ASIN_SAME_AS', value: n.asin.trim().toUpperCase() }], state: 'ENABLED' }] },
  })
  return idDe(aislar(res, 'negativeTargetingClauses'), 'targetId')
}

export async function borrarNegativaDeProducto(conexionId: string, profileId: number, negativaId: string): Promise<void> {
  const res = await llamarAds<unknown>(conexionId, '/sp/negativeTargets/delete', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_NEGATIVA_DE_PRODUCTO),
    cuerpo: { negativeTargetIdFilter: { include: [negativaId] } },
  })
  aislarBorrado(res, 'negativeTargetingClauses')
}

/** ATACA UN ASIN: segmentación por producto (`ASIN_SAME_AS`, manual) en un grupo de ATAQUE ASIN, activa y con su puja. Devuelve el targetId */
export async function crearSegmentacionDeProducto(conexionId: string, profileId: number, s: { campaignId: string; adGroupId: string; asin: string; puja: number; moneda?: string | null }): Promise<string> {
  const res = await llamarAds<unknown>(conexionId, '/sp/targets', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_TARGET),
    cuerpo: { targetingClauses: [{ campaignId: s.campaignId, adGroupId: s.adGroupId, expression: [{ type: 'ASIN_SAME_AS', value: s.asin.trim().toUpperCase() }], expressionType: 'MANUAL', state: 'ENABLED', bid: pujaParaAmazon(s.puja, s.moneda) }] },
  })
  return idDe(aislar(res, 'targetingClauses'), 'targetId')
}

export async function borrarSegmentacion(conexionId: string, profileId: number, targetId: string): Promise<void> {
  const res = await llamarAds<unknown>(conexionId, '/sp/targets/delete', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_TARGET),
    cuerpo: { targetIdFilter: { include: [targetId] } },
  })
  aislarBorrado(res, 'targetingClauses')
}

/* ------------------------------------------------------------------ */
/* Conciliar una cosecha a medias: ¿está ya en Amazon? (solo LEE)      */
/* ------------------------------------------------------------------ */

/**
 * Todas las filas de un /list de la v3 (con nextToken). Si se acaban las páginas y Amazon sigue dando nextToken, LANZA: una lista cortada diría «no está»
 * de algo que sí está, y la cosecha se volvería a crear (DUPLICATE) o se borraría la exacta pensando que no hay negativa.
 */
async function listarEntera<T>(conexionId: string, profileId: number, ruta: string, tipo: string, clave: string, filtro: Record<string, unknown>): Promise<T[]> {
  const salida: T[] = []
  let token: string | undefined
  for (let i = 0; i < 20; i++) {
    const res = await llamarAds<Record<string, unknown>>(conexionId, ruta, { perfilId: profileId, metodo: 'POST', cabeceras: cabeceras(tipo), cuerpo: { ...filtro, maxResults: 1000, ...(token ? { nextToken: token } : {}) } })
    salida.push(...((res?.[clave] as T[] | undefined) ?? []))
    token = (res?.nextToken as string | undefined) || undefined
    if (!token) return salida
  }
  throw new AdsError(`La lista de ${ruta} tiene demasiadas páginas: no se puede comprobar si el elemento existe.`)
}

/** PURO. Un texto de keyword comparable (Amazon lo devuelve en minúsculas y con los espacios normalizados) */
// Con los mismos signos fuera que al crear: así «42/43» guardado como «42 43» se encuentra al conciliar
export const textoComparable = (t: string) => textoDeKeyword(t).toLowerCase()

const idTexto = (x: unknown) => (x == null || String(x) === '' ? null : String(x))

/** La negativa exacta de campaña de ese texto, si ya existe (activa). null = no está */
export async function buscarNegativaDeCampana(conexionId: string, profileId: number, campaignId: string, texto: string): Promise<string | null> {
  const filas = await listarEntera<{ keywordId?: unknown; campaignNegativeKeywordId?: unknown; keywordText?: string; matchType?: string }>(conexionId, profileId, '/sp/campaignNegativeKeywords/list', T_NEGATIVA_DE_CAMPANA, 'campaignNegativeKeywords', {
    campaignIdFilter: { include: [campaignId] },
    stateFilter: { include: ['ENABLED'] },
  })
  const buscado = textoComparable(texto)
  const f = filas.find((n) => (n.matchType ?? 'NEGATIVE_EXACT') === 'NEGATIVE_EXACT' && textoComparable(n.keywordText ?? '') === buscado)
  return f ? idTexto(f.keywordId ?? f.campaignNegativeKeywordId) : null
}

/** La segmentación negativa por producto (ASIN_SAME_AS) de ese ASIN en ese grupo, si ya existe. null = no está */
export async function buscarNegativaDeProducto(conexionId: string, profileId: number, n: { campaignId: string; adGroupId: string; asin: string }): Promise<string | null> {
  const filas = await listarEntera<{ targetId?: unknown; expression?: Array<{ type?: string; value?: string }> }>(conexionId, profileId, '/sp/negativeTargets/list', T_NEGATIVA_DE_PRODUCTO, 'negativeTargetingClauses', {
    campaignIdFilter: { include: [n.campaignId] },
    adGroupIdFilter: { include: [n.adGroupId] },
    stateFilter: { include: ['ENABLED'] },
  })
  const asin = n.asin.trim().toUpperCase()
  const f = filas.find((t) => (t.expression ?? []).some((e) => e.type === 'ASIN_SAME_AS' && (e.value ?? '').trim().toUpperCase() === asin))
  return f ? idTexto(f.targetId) : null
}

/**
 * La keyword ACTIVA de ese texto y concordancia en ese grupo de anuncios, si ya existe. null = no está. Sirve para conciliar una cosecha cortada: el motor la
 * crea activa en el grupo de destino, así que una pausada (a mano) o de otro grupo no es suya y no se adopta
 */
export async function buscarKeyword(conexionId: string, profileId: number, k: { campaignId: string; adGroupId: string; texto: string; coincidencia: CoincidenciaDeKeyword }): Promise<string | null> {
  const filas = await listarEntera<{ keywordId?: unknown; keywordText?: string; matchType?: string }>(conexionId, profileId, '/sp/keywords/list', T_KEYWORD, 'keywords', {
    campaignIdFilter: { include: [k.campaignId] },
    adGroupIdFilter: { include: [k.adGroupId] },
    stateFilter: { include: ['ENABLED'] },
  })
  const buscado = textoComparable(k.texto)
  const f = filas.find((x) => x.matchType === k.coincidencia && textoComparable(x.keywordText ?? '') === buscado)
  return f ? idTexto(f.keywordId) : null
}

/** La segmentación por producto (ASIN_SAME_AS) ACTIVA de ese ASIN en ese grupo de anuncios, si ya existe. null = no está (ver buscarKeyword) */
export async function buscarSegmentacionDeProducto(conexionId: string, profileId: number, s: { campaignId: string; adGroupId: string; asin: string }): Promise<string | null> {
  const filas = await listarEntera<{ targetId?: unknown; expression?: Array<{ type?: string; value?: string }> }>(conexionId, profileId, '/sp/targets/list', T_TARGET, 'targetingClauses', {
    campaignIdFilter: { include: [s.campaignId] },
    adGroupIdFilter: { include: [s.adGroupId] },
    stateFilter: { include: ['ENABLED'] },
  })
  const asin = s.asin.trim().toUpperCase()
  const f = filas.find((t) => (t.expression ?? []).some((e) => e.type === 'ASIN_SAME_AS' && (e.value ?? '').trim().toUpperCase() === asin))
  return f ? idTexto(f.targetId) : null
}

const T_NEGATIVA_DE_GRUPO = 'application/vnd.spNegativeKeyword.v3+json'

/**
 * LO QUE YA TIENEN UNAS CAMPAÑAS (solo LEE): keywords activas o en pausa, ASIN segmentados, negativas de campaña y de grupo, y ASIN excluidos. Para no
 * volver a crear lo que ya está al cargar el Helium 10 en campañas que llevan tiempo funcionando (lib/ads/semillas-servidor.ts). Cinco listados, sea cual
 * sea el número de campañas. Si una lista viene cortada, LANZA (ver listarEntera): mejor no aplicar que duplicar.
 */
export async function contenidoDeCampanas(
  conexionId: string,
  profileId: number,
  campaignIds: readonly string[]
): Promise<{
  keywords: Array<{ campaignId: string; texto: string; coincidencia: string }>
  asins: Array<{ campaignId: string; asin: string }>
  negativas: Array<{ campaignId: string; texto: string }>
  asinExcluidos: Array<{ campaignId: string; asin: string }>
}> {
  if (campaignIds.length === 0) return { keywords: [], asins: [], negativas: [], asinExcluidos: [] }
  const campanas = { campaignIdFilter: { include: [...campaignIds] } }
  const vivas = { ...campanas, stateFilter: { include: ['ENABLED', 'PAUSED'] } }
  const activas = { ...campanas, stateFilter: { include: ['ENABLED'] } }
  type Expr = Array<{ type?: string; value?: string }>
  const [kw, tg, negCampana, negGrupo, negAsin] = await Promise.all([
    listarEntera<{ campaignId?: unknown; keywordText?: string; matchType?: string }>(conexionId, profileId, '/sp/keywords/list', T_KEYWORD, 'keywords', vivas),
    listarEntera<{ campaignId?: unknown; expression?: Expr }>(conexionId, profileId, '/sp/targets/list', T_TARGET, 'targetingClauses', vivas),
    listarEntera<{ campaignId?: unknown; keywordText?: string }>(conexionId, profileId, '/sp/campaignNegativeKeywords/list', T_NEGATIVA_DE_CAMPANA, 'campaignNegativeKeywords', activas),
    listarEntera<{ campaignId?: unknown; keywordText?: string }>(conexionId, profileId, '/sp/negativeKeywords/list', T_NEGATIVA_DE_GRUPO, 'negativeKeywords', activas),
    listarEntera<{ campaignId?: unknown; expression?: Expr }>(conexionId, profileId, '/sp/negativeTargets/list', T_NEGATIVA_DE_PRODUCTO, 'negativeTargetingClauses', activas),
  ])
  const asinDe = (e: Expr | undefined) => (e ?? []).find((x) => x.type === 'ASIN_SAME_AS')?.value?.trim().toUpperCase() ?? null
  return {
    keywords: kw.map((k) => ({ campaignId: String(k.campaignId ?? ''), texto: textoComparable(k.keywordText ?? ''), coincidencia: k.matchType ?? '' })),
    asins: tg.flatMap((t) => {
      const a = asinDe(t.expression)
      return a ? [{ campaignId: String(t.campaignId ?? ''), asin: a }] : []
    }),
    negativas: [...negCampana, ...negGrupo].map((n) => ({ campaignId: String(n.campaignId ?? ''), texto: textoComparable(n.keywordText ?? '') })),
    asinExcluidos: negAsin.flatMap((t) => {
      const a = asinDe(t.expression)
      return a ? [{ campaignId: String(t.campaignId ?? ''), asin: a }] : []
    }),
  }
}

/** Los grupos de anuncios activos de una campaña, para saber dónde poner una keyword */
export async function gruposActivosDe(conexionId: string, profileId: number, campaignId: string): Promise<Array<{ adGroupId: string; nombre: string; pujaPorDefecto: number | null }>> {
  const res = await llamarAds<{ adGroups?: Array<{ adGroupId?: string | number; name?: string; defaultBid?: number }> }>(conexionId, '/sp/adGroups/list', {
    perfilId: profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_GRUPO),
    cuerpo: { campaignIdFilter: { include: [campaignId] }, stateFilter: { include: ['ENABLED'] }, maxResults: 50 },
  })
  return (res.adGroups ?? []).filter((g) => g.adGroupId != null).map((g) => ({ adGroupId: String(g.adGroupId), nombre: g.name ?? '', pujaPorDefecto: typeof g.defaultBid === 'number' ? g.defaultBid : null }))
}

/** Los anuncios de producto de una campaña (activos y en pausa), con su grupo, ASIN y SKU: para saber qué variantes faltan en cada grupo. Lectura */
export async function anunciosDeCampana(conexionId: string, profileId: number, campaignId: string): Promise<Array<{ adId: string; adGroupId: string; asin: string | null; sku: string | null; estado: string | null }>> {
  const salida: Array<{ adId: string; adGroupId: string; asin: string | null; sku: string | null; estado: string | null }> = []
  let token: string | undefined
  for (let pagina = 0; pagina < 10; pagina++) {
    const res = await llamarAds<{ productAds?: Array<Record<string, unknown>>; nextToken?: string }>(conexionId, '/sp/productAds/list', {
      perfilId: profileId,
      metodo: 'POST',
      cabeceras: cabeceras(T_ANUNCIO),
      cuerpo: { campaignIdFilter: { include: [campaignId] }, stateFilter: { include: ['ENABLED', 'PAUSED'] }, maxResults: 1000, ...(token ? { nextToken: token } : {}) },
    })
    for (const a of res.productAds ?? []) {
      if (a.adId == null || a.adGroupId == null) continue
      salida.push({ adId: String(a.adId), adGroupId: String(a.adGroupId), asin: a.asin == null ? null : String(a.asin).toUpperCase(), sku: a.sku == null ? null : String(a.sku), estado: a.state == null ? null : String(a.state) })
    }
    token = res.nextToken
    if (!token) break
  }
  return salida
}

/**
 * Pone la puja de una keyword (`objetivoTipo` 'keyword') o de una segmentación por producto o automática. El motor la usa para aplicar y deshacer; el log lo escribe quien llama.
 * La puja va con el mínimo y los decimales de Amazon en la moneda de la cuenta (`cuenta.moneda`; sin ella, 0,02 y céntimos)
 */
export async function ponerPuja(cuenta: { conexionId: string; profileId: number; moneda?: string | null }, objetivoTipo: string | null, objetivoId: string, puja: number): Promise<void> {
  const bid = pujaParaAmazon(puja, cuenta.moneda)
  if (objetivoTipo === 'keyword') {
    const res = await llamarAds<unknown>(cuenta.conexionId, '/sp/keywords', { perfilId: cuenta.profileId, metodo: 'PUT', cabeceras: cabeceras(T_KEYWORD), cuerpo: { keywords: [{ keywordId: objetivoId, bid }] } })
    aislar(res, 'keywords')
  } else {
    const res = await llamarAds<unknown>(cuenta.conexionId, '/sp/targets', { perfilId: cuenta.profileId, metodo: 'PUT', cabeceras: cabeceras(T_TARGET), cuerpo: { targetingClauses: [{ targetId: objetivoId, bid }] } })
    aislar(res, 'targetingClauses')
  }
}

/** Pone el presupuesto diario de una campaña */
export async function ponerPresupuesto(cuenta: { conexionId: string; profileId: number }, campaignId: string, presupuesto: number): Promise<void> {
  const res = await llamarAds<unknown>(cuenta.conexionId, '/sp/campaigns', { perfilId: cuenta.profileId, metodo: 'PUT', cabeceras: cabeceras(T_CAMPANA), cuerpo: { campaigns: [{ campaignId, budget: { budgetType: 'DAILY', budget: Math.round(presupuesto * 100) / 100 } }] } })
  aislar(res, 'campaigns')
}

/* ------------------------------------------------------------------ */
/* Leer el valor de AHORA antes de cambiarlo (el motor no pisa lo que otro cambió)  */
/* ------------------------------------------------------------------ */

/**
 * La puja que tiene AHORA una keyword o una segmentación en Amazon. Si no tiene puja propia (hereda la del grupo), se devuelve la del grupo con
 * `heredada: true`. null = Amazon no la ha encontrado (borrada o archivada). Solo LEE.
 */
export async function leerPujaActual(cuenta: { conexionId: string; profileId: number }, objetivoTipo: string | null, objetivoId: string): Promise<{ puja: number; heredada: boolean; estado: string | null } | null> {
  let fila: { bid?: number; adGroupId?: string | number; state?: string } | undefined
  if (objetivoTipo === 'keyword') {
    const res = await llamarAds<{ keywords?: Array<{ bid?: number; adGroupId?: string | number; state?: string }> }>(cuenta.conexionId, '/sp/keywords/list', { perfilId: cuenta.profileId, metodo: 'POST', cabeceras: cabeceras(T_KEYWORD), cuerpo: { keywordIdFilter: { include: [objetivoId] }, maxResults: 10 } })
    fila = res.keywords?.[0]
  } else {
    const res = await llamarAds<{ targetingClauses?: Array<{ bid?: number; adGroupId?: string | number; state?: string }> }>(cuenta.conexionId, '/sp/targets/list', { perfilId: cuenta.profileId, metodo: 'POST', cabeceras: cabeceras(T_TARGET), cuerpo: { targetIdFilter: { include: [objetivoId] }, maxResults: 10 } })
    fila = res.targetingClauses?.[0]
  }
  if (!fila) return null
  if (typeof fila.bid === 'number') return { puja: fila.bid, heredada: false, estado: fila.state ?? null }
  if (fila.adGroupId == null) return null
  const g = await llamarAds<{ adGroups?: Array<{ defaultBid?: number }> }>(cuenta.conexionId, '/sp/adGroups/list', { perfilId: cuenta.profileId, metodo: 'POST', cabeceras: cabeceras(T_GRUPO), cuerpo: { adGroupIdFilter: { include: [String(fila.adGroupId)] }, maxResults: 10 } })
  const porDefecto = g.adGroups?.[0]?.defaultBid
  return typeof porDefecto === 'number' ? { puja: porDefecto, heredada: true, estado: fila.state ?? null } : null
}

/** El presupuesto diario que tiene AHORA una campaña en Amazon. null = no la encuentra. Solo LEE */
export async function leerPresupuestoActual(cuenta: { conexionId: string; profileId: number }, campaignId: string): Promise<number | null> {
  const res = await llamarAds<{ campaigns?: Array<{ budget?: { budget?: number } }> }>(cuenta.conexionId, '/sp/campaigns/list', { perfilId: cuenta.profileId, metodo: 'POST', cabeceras: cabeceras(T_CAMPANA), cuerpo: { campaignIdFilter: { include: [campaignId] }, maxResults: 10 } })
  const b = res.campaigns?.[0]?.budget?.budget
  return typeof b === 'number' ? b : null
}

/* ------------------------------------------------------------------ */
/* Estado de una campaña y de un anuncio (el agente PPC: pausar por falta de stock y reactivar)  */
/* ------------------------------------------------------------------ */

/** Pausa o activa una campaña entera (PUT /sp/campaigns). El 207 se comprueba con `aislar`. El log lo escribe quien llama */
export async function ponerEstadoDeCampana(cuenta: { conexionId: string; profileId: number }, campaignId: string, estado: 'ENABLED' | 'PAUSED'): Promise<void> {
  const res = await llamarAds<unknown>(cuenta.conexionId, '/sp/campaigns', { perfilId: cuenta.profileId, metodo: 'PUT', cabeceras: cabeceras(T_CAMPANA), cuerpo: { campaigns: [{ campaignId, state: estado }] } })
  aislar(res, 'campaigns')
}

/** El estado que tiene AHORA una campaña en Amazon (ENABLED, PAUSED, ARCHIVED…). null = no la encuentra. Solo LEE */
export async function leerEstadoDeCampana(cuenta: { conexionId: string; profileId: number }, campaignId: string): Promise<string | null> {
  const res = await llamarAds<{ campaigns?: Array<{ state?: string }> }>(cuenta.conexionId, '/sp/campaigns/list', { perfilId: cuenta.profileId, metodo: 'POST', cabeceras: cabeceras(T_CAMPANA), cuerpo: { campaignIdFilter: { include: [campaignId] }, maxResults: 10 } })
  return res.campaigns?.[0]?.state ?? null
}

/** Pausa o activa UN anuncio (el productAd de un ASIN en una campaña con varios): PUT /sp/productAds. El 207 se comprueba con `aislar` */
export async function ponerEstadoDeAnuncio(cuenta: { conexionId: string; profileId: number }, adId: string, estado: 'ENABLED' | 'PAUSED'): Promise<void> {
  const res = await llamarAds<unknown>(cuenta.conexionId, '/sp/productAds', { perfilId: cuenta.profileId, metodo: 'PUT', cabeceras: cabeceras(T_ANUNCIO), cuerpo: { productAds: [{ adId, state: estado }] } })
  aislar(res, 'productAds')
}

/** El estado que tiene AHORA un anuncio en Amazon. null = no lo encuentra. Solo LEE */
export async function leerEstadoDeAnuncio(cuenta: { conexionId: string; profileId: number }, adId: string): Promise<string | null> {
  const res = await llamarAds<{ productAds?: Array<{ state?: string }> }>(cuenta.conexionId, '/sp/productAds/list', { perfilId: cuenta.profileId, metodo: 'POST', cabeceras: cabeceras(T_ANUNCIO), cuerpo: { adIdFilter: { include: [adId] }, maxResults: 10 } })
  return res.productAds?.[0]?.state ?? null
}

/* ------------------------------------------------------------------ */
/* Ajuste de puja por ubicación (arriba de la búsqueda, resto, páginas de producto)  */
/* ------------------------------------------------------------------ */

/** Los ajustes por ubicación de una campaña tal como vienen de Amazon (`dynamicBidding.placementBidding`): ubicación → % */
export function ajustesDeUbicacionDe(crudo: unknown): Record<string, number> {
  const lista = (crudo as { dynamicBidding?: { placementBidding?: Array<{ placement?: string; percentage?: number }> } } | null)?.dynamicBidding?.placementBidding ?? []
  const salida: Record<string, number> = {}
  for (const p of lista) if (p?.placement && typeof p.percentage === 'number') salida[p.placement] = p.percentage
  return salida
}

/** Los ajustes por ubicación que tiene AHORA una campaña. null = no la encuentra. Solo LEE */
export async function leerAjustesDeUbicacion(cuenta: { conexionId: string; profileId: number }, campaignId: string): Promise<{ ajustes: Record<string, number>; estrategia: string | null } | null> {
  const res = await llamarAds<{ campaigns?: Array<{ dynamicBidding?: { strategy?: string; placementBidding?: Array<{ placement?: string; percentage?: number }> } }> }>(cuenta.conexionId, '/sp/campaigns/list', {
    perfilId: cuenta.profileId,
    metodo: 'POST',
    cabeceras: cabeceras(T_CAMPANA),
    cuerpo: { campaignIdFilter: { include: [campaignId] }, maxResults: 10 },
  })
  const c = res.campaigns?.[0]
  if (!c) return null
  return { ajustes: ajustesDeUbicacionDe(c), estrategia: c.dynamicBidding?.strategy ?? null }
}

/**
 * Pone el % de UNA ubicación sin tocar las otras: se leen los ajustes de ahora y se manda la lista ENTERA con esa cambiada (mandar solo una podría dejar las
 * demás a cero). Lleva la estrategia de puja de la campaña, que Amazon pide junto a la lista. El 207 se comprueba con `aislar`.
 */
export async function ponerAjusteDeUbicacion(cuenta: { conexionId: string; profileId: number }, campaignId: string, ubicacion: string, porcentaje: number): Promise<void> {
  const ahora = await leerAjustesDeUbicacion(cuenta, campaignId)
  if (!ahora) throw new Error('Amazon no encuentra la campaña')
  const ajustes = { ...ahora.ajustes, [ubicacion]: Math.max(0, Math.min(900, Math.round(porcentaje))) }
  const placementBidding = Object.entries(ajustes).map(([placement, percentage]) => ({ placement, percentage }))
  const res = await llamarAds<unknown>(cuenta.conexionId, '/sp/campaigns', {
    perfilId: cuenta.profileId,
    metodo: 'PUT',
    cabeceras: cabeceras(T_CAMPANA),
    cuerpo: { campaigns: [{ campaignId, dynamicBidding: { ...(ahora.estrategia ? { strategy: ahora.estrategia } : {}), placementBidding } }] },
  })
  aislar(res, 'campaigns')
}

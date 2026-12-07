/**
 * AMAZON ADS · CREAR CAMPAÑAS DE BRANDS Y DISPLAY DESDE EL ERP. SOLO SERVIDOR. ESCRIBE EN LA CUENTA DEL CLIENTE.
 * ===========================================================================================================================================
 * Qué se crea con cada papel y cómo se valida: sbsd-crear-calculo.ts. Aquí, las llamadas: lo que se LEE para el formulario (marcas, logos, vídeos de la biblioteca
 * de Amazon, sugerencias de lo que ya vende en Products) y la creación, con el mismo patrón que la de Products (crear-estructura.ts):
 *
 *   la campaña se crea EN PAUSA → su grupo → el anuncio → las keywords / segmentaciones → y, con todo montado, se ACTIVA.
 *   Cada paso se apunta en el log (origen «estructura»). Si algo falla a mitad, la campaña recién creada se ARCHIVA: nada a medias en la cuenta del cliente.
 *   Si ya hay una campaña de ese producto con ese papel (no archivada), no se crea otra.
 *
 * Brands: campaña, grupo y anuncio con la API v4 (`application/vnd.sb…resource.v4+json`); keywords y segmentaciones con la v3 (no hay v4 de eso).
 * Display: API v3 (application/json, listas en el cuerpo y en la respuesta).
 *
 * OJO: en local no hay credenciales de Amazon Ads; esto solo se puede probar en producción. Por eso cada respuesta se lee con cuidado (formas distintas, tipos de
 * contenido que Amazon puede rechazar con 415) y TODO error de Amazon llega entero a la pantalla y al log.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { llamarAds } from './datos'
import { AdsError } from './oauth'
import { aislar } from './escritura'
import { anotarCambio, productosDeCuenta, type CuentaDeAnunciante, type ProductoDeAds } from './cuenta'
import { campanasSbSdEnVivo } from './sbsd-sincronizar'
import { pujaParaAmazon } from './agente/tipos'
import { hoyParaDisplay, planSb, planSd, sugerenciasDeTerminos, yaHayCampana, type OpcionesSb, type OpcionesSd, type PlanSb, type PlanSd, type Sugerencias } from './sbsd-crear-calculo'

type Cuenta = CuentaDeAnunciante & { id: string }

const T_SB_CAMPANA = 'application/vnd.sbcampaignresource.v4+json'
const T_SB_GRUPO = 'application/vnd.sbadgroupresource.v4+json'
const T_SB_ANUNCIO = 'application/vnd.sbadresource.v4+json'
const cab = (tipo: string) => ({ Accept: tipo, 'Content-Type': tipo })
const texto = (e: unknown) => (e instanceof Error ? e.message : String(e))
const euros = (n: number) => n.toFixed(2).replace('.', ',')

/** Un error de Amazon que dice que el tipo de contenido no es el que espera (415/406): entonces se prueba con el siguiente */
const esDeTipo = (e: unknown) => e instanceof AdsError && (e.estado === 415 || e.estado === 406)

/** Llama probando varias cabeceras Accept, por si Amazon no admite la primera (pasa con las APIs que no documentan bien su tipo) */
async function conTipos<T>(tipos: readonly string[], llamada: (accept: string) => Promise<T>): Promise<T> {
  let ultimo: unknown = null
  for (const t of tipos) {
    try {
      return await llamada(t)
    } catch (e) {
      ultimo = e
      if (!esDeTipo(e)) throw e
    }
  }
  throw ultimo
}

function idDe(elemento: Record<string, unknown>, campo: string, anidado: string): string {
  const id = elemento[campo] ?? (elemento[anidado] as Record<string, unknown> | undefined)?.[campo]
  if (id == null || String(id) === '') throw new AdsError(`Amazon ha contestado sin «${campo}»: ${JSON.stringify(elemento).slice(0, 200)}`)
  return String(id)
}

/** Las respuestas de la v3 de Display y de las keywords de Brands: una lista con `code` por elemento. Devuelve el id del elemento `indice` o lanza con lo que dijo Amazon */
export function deLista(res: unknown, campo: string, indice = 0): string {
  const lista = Array.isArray(res) ? (res as Array<Record<string, unknown>>) : []
  const x = lista[indice]
  if (x && (x.code === 'SUCCESS' || x.code == null) && x[campo] != null && String(x[campo]) !== '') return String(x[campo])
  const detalle = x ? [x.code, x.description, x.details, x.errors ? JSON.stringify(x.errors).slice(0, 300) : null].filter(Boolean).join(': ') : `respuesta inesperada ${JSON.stringify(res).slice(0, 200)}`
  throw new AdsError(`Amazon no lo ha creado: ${detalle || 'Amazon no ha dicho por qué'}`, { estado: 207, cuerpo: JSON.stringify(res).slice(0, 600), tipoAmazon: typeof x?.code === 'string' ? x.code : undefined })
}

/* ============================================================================================================================================================
 * LO QUE SE LEE PARA EL FORMULARIO
 * ============================================================================================================================================================ */

export interface MarcaDeAds {
  brandEntityId: string
  nombre: string
}

/** Las marcas de la cuenta en Brand Registry (GET /brands). Sin marca no se puede hacer Brands */
export async function marcasDeCuenta(c: Cuenta): Promise<MarcaDeAds[]> {
  const r = await conTipos(['application/vnd.brand.v3+json', 'application/json'], (accept) => llamarAds<unknown>(c.conexionId, '/brands', { perfilId: c.profileId, cabeceras: { Accept: accept } }))
  const lista = Array.isArray(r) ? (r as Array<Record<string, unknown>>) : []
  const vistas = new Set<string>()
  const marcas: MarcaDeAds[] = []
  for (const b of lista) {
    const id = String(b.brandEntityId ?? b.brandId ?? '').trim()
    if (!id || vistas.has(id)) continue
    vistas.add(id)
    marcas.push({ brandEntityId: id, nombre: String(b.brandRegistryName ?? b.brandName ?? id) })
  }
  return marcas
}

export interface RecursoDeAds {
  /** El id que se pone en el anuncio */
  id: string
  nombre: string
  /** Para enseñarlo (imagen o miniatura); null si Amazon no la da */
  url: string | null
  estado: string | null
  creado: string | null
}

const cadena = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null)

/** PURO (exportado para la prueba). Un recurso de la biblioteca de Amazon, venga con la forma que venga */
export function recursoDe(x: Record<string, unknown>): RecursoDeAds | null {
  const global = (x.assetGlobal ?? x.asset ?? {}) as Record<string, unknown>
  const versiones = (x.assetVersionList ?? x.versions ?? x.assetVersions ?? []) as Array<Record<string, unknown>>
  const v = (Array.isArray(versiones) ? versiones[0] : null) ?? {}
  const base = cadena(x.assetId) ?? cadena(x.assetID) ?? cadena(global.assetId) ?? cadena(x.id)
  if (!base) return null
  const version = cadena(v.version) ?? cadena(x.version) ?? cadena(x.versionId)
  const id = base.includes(':') || !version ? base : `${base}:${version.startsWith('version_') ? version : `version_${version}`}`
  const urls = (v.storageLocationUrls ?? x.storageLocationUrls ?? {}) as Record<string, unknown>
  const procesadas = (urls.processedUrls ?? {}) as Record<string, unknown>
  const url = cadena(x.url) ?? cadena(v.url) ?? cadena(x.thumbnailUrl) ?? cadena(v.thumbnailUrl) ?? cadena(procesadas.thumbnail) ?? cadena(Object.values(procesadas).find((u) => typeof u === 'string')) ?? cadena(urls.defaultUrl)
  return {
    id,
    nombre: cadena(x.name) ?? cadena(global.name) ?? cadena(v.name) ?? cadena(v.fileName) ?? base,
    url,
    estado: cadena(v.approvalStatus) ?? cadena(x.assetStatus) ?? cadena(v.status) ?? cadena(x.status),
    creado: cadena(v.createdTime) ?? cadena(x.createdTime) ?? cadena(global.createdTime),
  }
}

/** La lista de recursos de una respuesta de /assets/search, esté donde esté */
function listaDeRecursos(r: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(r)) return r as Array<Record<string, unknown>>
  const o = (r ?? {}) as Record<string, unknown>
  for (const k of ['assetList', 'assets', 'results', 'assetDetailsList', 'items']) if (Array.isArray(o[k])) return o[k] as Array<Record<string, unknown>>
  return []
}

const TIPOS_BUSQUEDA = ['application/vnd.creativeassetsgetresponse.v3+json', 'application/vnd.creativeassetssearchassetsresponse.v3+json', 'application/json']

/** Busca en la biblioteca de recursos de Amazon (Creative Assets): los vídeos, o las imágenes de tipo logo */
async function buscarRecursos(c: Cuenta, tipo: 'VIDEO' | 'IMAGE', textoBusqueda: string | null, subtipo?: string): Promise<RecursoDeAds[]> {
  const salida: RecursoDeAds[] = []
  let token: string | null = null
  for (let pagina = 0; pagina < 4; pagina++) {
    const filtros: Array<Record<string, unknown>> = [{ valueField: 'ASSET_TYPE', values: [tipo] }]
    if (subtipo) filtros.push({ valueField: 'ASSET_SUB_TYPE', values: [subtipo] })
    const cuerpo: Record<string, unknown> = {
      ...(textoBusqueda ? { text: textoBusqueda } : {}),
      filterCriteria: { valueFilters: filtros },
      sortCriteria: { field: 'CREATED_TIME', order: 'DESC' },
      pageCriteria: { size: 100, ...(token ? { identifier: { token } } : {}) },
    }
    const r: unknown = await conTipos(TIPOS_BUSQUEDA, (accept) => llamarAds<unknown>(c.conexionId, '/assets/search', { perfilId: c.profileId, metodo: 'POST', cabeceras: { Accept: accept, 'Content-Type': 'application/json' }, cuerpo }))
    for (const x of listaDeRecursos(r)) {
      const rec = recursoDe(x)
      if (rec && !salida.some((s) => s.id === rec.id)) salida.push(rec)
    }
    token = cadena((r as Record<string, unknown> | null)?.token) ?? cadena(((r as Record<string, unknown> | null)?.pageCriteria as Record<string, unknown> | undefined)?.token)
    if (!token) break
  }
  return salida
}

/** Los vídeos de la biblioteca de Amazon de la cuenta (los que se suben en Recursos creativos de la consola de Amazon Ads) */
export async function videosDeCuenta(c: Cuenta, textoBusqueda: string | null): Promise<RecursoDeAds[]> {
  return buscarRecursos(c, 'VIDEO', textoBusqueda)
}

/** Los logos de una marca: primero los de la Tienda (/stores/assets); si no hay, las imágenes de tipo logo de la biblioteca */
export async function logosDeMarca(c: Cuenta, brandEntityId: string): Promise<RecursoDeAds[]> {
  let deTienda: RecursoDeAds[] = []
  let fallo: unknown = null
  try {
    const r = await conTipos(['application/vnd.mediaasset.v3+json', 'application/json'], (accept) =>
      llamarAds<unknown>(c.conexionId, `/stores/assets?brandEntityId=${encodeURIComponent(brandEntityId)}&mediaType=brandLogo`, { perfilId: c.profileId, cabeceras: { Accept: accept } })
    )
    deTienda = listaDeRecursos(r).map(recursoDe).filter((x): x is RecursoDeAds => !!x)
  } catch (e) {
    fallo = e
  }
  if (deTienda.length > 0) return deTienda
  try {
    return await buscarRecursos(c, 'IMAGE', null, 'LOGO')
  } catch (e) {
    throw fallo ?? e
  }
}

export interface OpcionesDelFormulario {
  sugerencias: Sugerencias
  /** Los otros productos de la cuenta (para Display · defensa y para la colección de Brands) */
  propios: Array<{ asin: string; resumen: string }>
  /** Los papeles que este producto YA tiene en Brands y Display (no se pueden volver a crear) */
  yaTiene: string[]
  avisos: string[]
}

/** Lo que el formulario propone al elegir un producto: keywords y ASIN rivales que ya venden en Products, sus otros productos y qué papeles ya tiene */
export async function opcionesDelFormulario(c: Cuenta, producto: ProductoDeAds): Promise<OpcionesDelFormulario> {
  const asin = producto.asin.trim().toUpperCase()
  const s = createServiceClient()
  const [terminos, productos, vivo] = await Promise.all([
    s
      .from('ads_terminos')
      .select('termino, campaign_nombre, clics, pedidos, ventas')
      .eq('perfil_id', c.id)
      .ilike('campaign_nombre', `%${asin}%`)
      .limit(5000)
      .then(({ data, error }) => {
        if (error) throw error
        return ((data ?? []) as Array<{ termino: string; campaign_nombre: string; clics: number; pedidos: number; ventas: number | string }>).map((t) => ({
          termino: t.termino,
          campana: t.campaign_nombre,
          clics: Number(t.clics) || 0,
          pedidos: Number(t.pedidos) || 0,
          ventas: Number(t.ventas) || 0,
        }))
      }),
    productosDeCuenta(c.id),
    campanasSbSdEnVivo(c.conexionId, c.profileId),
  ])
  const propios = productos.filter((p) => p.activo && p.asin.trim().toUpperCase() !== asin).map((p) => ({ asin: p.asin.trim().toUpperCase(), resumen: p.resumen }))
  const yaTiene = vivo.campanas.filter((x) => x.estado !== 'ARCHIVED' && x.nombre.split('|')[0]?.trim().toUpperCase() === asin).map((x) => x.nombre.split('|').pop()!.trim())
  return { sugerencias: sugerenciasDeTerminos(terminos, asin, propios.map((p) => p.asin)), propios, yaTiene, avisos: vivo.avisos }
}

/* ============================================================================================================================================================
 * CREAR
 * ============================================================================================================================================================ */

export interface ResultadoSbSd {
  nombre: string
  estado: 'creada' | 'ya-existia' | 'error'
  campaignId?: string
  activa?: boolean
  /** Keywords o segmentaciones creadas, y las que Amazon no ha aceptado */
  objetivos?: { creados: number; rechazados: string[] }
  error?: string
}

/** ¿Hay ya una campaña con ese papel? Lee la lista en vivo; si no se puede leer, no se crea (podría duplicarse) */
async function comprobarQueNoExiste(c: Cuenta, asin: string, rol: PlanSb['rol'] | PlanSd['rol'], producto: 'sb' | 'sd'): Promise<string | null> {
  const vivo = await campanasSbSdEnVivo(c.conexionId, c.profileId)
  const aviso = vivo.avisos.find((a) => a.startsWith(producto === 'sb' ? 'Brands' : 'Display'))
  if (aviso) return `No se ha podido comprobar si la campaña ya existe (${aviso}). No se ha creado nada para no duplicarla.`
  return yaHayCampana(vivo.campanas.filter((x) => x.producto === producto), asin, rol) ? 'ya-existia' : null
}

/* ---------- Brands ---------- */

async function sbCrearCampana(c: Cuenta, p: PlanSb): Promise<string> {
  const res = await llamarAds<unknown>(c.conexionId, '/sb/v4/campaigns', {
    perfilId: c.profileId,
    metodo: 'POST',
    cabeceras: cab(T_SB_CAMPANA),
    cuerpo: {
      campaigns: [
        {
          name: p.nombre,
          state: 'PAUSED',
          budget: p.presupuestoDiario,
          budgetType: 'DAILY',
          brandEntityId: p.brandEntityId,
          costType: 'CPC',
          goal: 'PAGE_VISIT',
          // MANUAL: sin esto, con objetivo puesto, Amazon añade segmentaciones por su cuenta
          smartDefault: ['MANUAL'],
          productLocation: 'SOLD_ON_AMAZON',
          // Las pujas las lleva el agente: sin ajuste automático por ubicación
          bidding: { bidOptimization: false },
        },
      ],
    },
  })
  return idDe(aislar(res, 'campaigns'), 'campaignId', 'campaign')
}

async function sbCrearGrupo(c: Cuenta, campaignId: string, nombre: string): Promise<string> {
  const res = await llamarAds<unknown>(c.conexionId, '/sb/v4/adGroups', { perfilId: c.profileId, metodo: 'POST', cabeceras: cab(T_SB_GRUPO), cuerpo: { adGroups: [{ campaignId, name: nombre, state: 'ENABLED' }] } })
  return idDe(aislar(res, 'adGroups'), 'adGroupId', 'adGroup')
}

/** El anuncio. En vídeo, si Amazon no acepta el id con la versión («…:version_v1»), se prueba sin ella */
async function sbCrearAnuncio(c: Cuenta, adGroupId: string, p: PlanSb, asin: string): Promise<string> {
  const comunes = { brandName: p.marca, headline: p.titular, ...(p.logoAssetId ? { brandLogoAssetID: p.logoAssetId } : {}) }
  if (p.formato === 'video') {
    const ids = [p.videoAssetId!, ...(p.videoAssetId!.includes(':') ? [p.videoAssetId!.split(':')[0]] : [])]
    let ultimo: unknown = null
    for (const videoId of ids) {
      try {
        const res = await llamarAds<unknown>(c.conexionId, '/sb/v4/ads/video', {
          perfilId: c.profileId,
          metodo: 'POST',
          cabeceras: cab(T_SB_ANUNCIO),
          cuerpo: { ads: [{ adGroupId, name: p.anuncio, state: 'ENABLED', creative: { asins: [asin], videoAssetIds: [videoId], ...comunes } }] },
        })
        return idDe(aislar(res, 'ads'), 'adId', 'ad')
      } catch (e) {
        ultimo = e
        if (!(e instanceof AdsError) || !/asset|video|media/i.test(`${e.message} ${e.cuerpo ?? ''}`)) throw e
      }
    }
    throw ultimo
  }
  const res = await llamarAds<unknown>(c.conexionId, '/sb/v4/ads/productCollection', {
    perfilId: c.profileId,
    metodo: 'POST',
    cabeceras: cab(T_SB_ANUNCIO),
    cuerpo: {
      ads: [
        {
          adGroupId,
          name: p.anuncio,
          state: 'ENABLED',
          creative: { asins: p.asinsColeccion, ...comunes },
          landingPage: p.urlTienda ? { pageType: 'STORE', url: p.urlTienda } : { pageType: 'PRODUCT_LIST', asins: p.asinsColeccion },
        },
      ],
    },
  })
  return idDe(aislar(res, 'ads'), 'adId', 'ad')
}

/** Las keywords de Brands (v3, de 100 en 100). Devuelve cuántas se han creado y las rechazadas con su motivo */
async function sbCrearKeywords(c: Cuenta, campaignId: string, adGroupId: string, p: PlanSb): Promise<{ creados: number; rechazados: string[] }> {
  let creados = 0
  const rechazados: string[] = []
  const puja = pujaParaAmazon(p.puja, c.moneda)
  for (let i = 0; i < p.keywords.length; i += 100) {
    const lote = p.keywords.slice(i, i + 100)
    const res = await llamarAds<unknown>(c.conexionId, '/sb/keywords', {
      perfilId: c.profileId,
      metodo: 'POST',
      cabeceras: { Accept: 'application/vnd.sbkeywordresponse.v3+json', 'Content-Type': 'application/json' },
      cuerpo: lote.map((k) => ({ campaignId: Number(campaignId), adGroupId: Number(adGroupId), keywordText: k.texto, matchType: k.coincidencia, bid: puja })),
    })
    const lista = Array.isArray(res) ? (res as Array<Record<string, unknown>>) : []
    lote.forEach((k, j) => {
      const r = lista[j]
      if (r && r.keywordId != null && (r.code == null || r.code === 'SUCCESS')) creados++
      else rechazados.push(`${k.texto} (${k.coincidencia}): ${r ? String(r.description ?? r.code ?? 'rechazada') : 'sin respuesta'}`)
    })
  }
  return { creados, rechazados }
}

/** Los ASIN de la competencia en Brands · ataque (v3 /sb/targets) */
async function sbCrearSegmentaciones(c: Cuenta, campaignId: string, adGroupId: string, p: PlanSb): Promise<{ creados: number; rechazados: string[] }> {
  const puja = pujaParaAmazon(p.puja, c.moneda)
  const res = await llamarAds<Record<string, unknown>>(c.conexionId, '/sb/targets', {
    perfilId: c.profileId,
    metodo: 'POST',
    cabeceras: { Accept: 'application/vnd.sbcreatetargetsresponse.v3+json', 'Content-Type': 'application/json' },
    cuerpo: { targets: p.asinsObjetivo.map((a) => ({ campaignId: Number(campaignId), adGroupId: Number(adGroupId), expressions: [{ type: 'asinSameAs', value: a }], bid: puja })) },
  })
  const bien = (res?.createTargetSuccessResults ?? []) as Array<Record<string, unknown>>
  const mal = (res?.createTargetErrorResults ?? []) as Array<Record<string, unknown>>
  return {
    creados: bien.length,
    rechazados: mal.map((m) => `${p.asinsObjetivo[Number(m.targetRequestIndex)] ?? '¿?'}: ${String(m.details ?? m.code ?? 'rechazado')}`),
  }
}

async function sbPonerEstado(c: Cuenta, campaignId: string, estado: 'ENABLED' | 'PAUSED'): Promise<void> {
  const res = await llamarAds<unknown>(c.conexionId, '/sb/v4/campaigns', { perfilId: c.profileId, metodo: 'PUT', cabeceras: cab(T_SB_CAMPANA), cuerpo: { campaigns: [{ campaignId, state: estado }] } })
  aislar(res, 'campaigns')
}

async function sbArchivar(c: Cuenta, campaignId: string): Promise<void> {
  const res = await llamarAds<unknown>(c.conexionId, '/sb/v4/campaigns/delete', { perfilId: c.profileId, metodo: 'POST', cabeceras: cab(T_SB_CAMPANA), cuerpo: { campaignIdFilter: { include: [campaignId] } } })
  aislar(res, 'campaigns')
}

/* ---------- Display ---------- */

async function sdCrearCampana(c: Cuenta, p: PlanSd): Promise<string> {
  const res = await llamarAds<unknown>(c.conexionId, '/sd/campaigns', {
    perfilId: c.profileId,
    metodo: 'POST',
    cabeceras: { Accept: 'application/json', 'Content-Type': 'application/json' },
    cuerpo: [{ name: p.nombre, budgetType: 'daily', budget: p.presupuestoDiario, startDate: hoyParaDisplay(new Date()), costType: 'cpc', state: 'paused', tactic: p.tactica }],
  })
  return deLista(res, 'campaignId')
}

async function sdCrearGrupo(c: Cuenta, campaignId: string, p: PlanSd): Promise<string> {
  const res = await llamarAds<unknown>(c.conexionId, '/sd/adGroups', {
    perfilId: c.profileId,
    metodo: 'POST',
    cabeceras: { Accept: 'application/json', 'Content-Type': 'application/json' },
    cuerpo: [{ campaignId: Number(campaignId), name: p.grupo, defaultBid: pujaParaAmazon(p.puja, c.moneda), bidOptimization: p.optimizacion, state: 'enabled' }],
  })
  return deLista(res, 'adGroupId')
}

async function sdCrearAnuncio(c: Cuenta, campaignId: string, adGroupId: string, producto: ProductoDeAds): Promise<string> {
  const res = await llamarAds<unknown>(c.conexionId, '/sd/productAds', {
    perfilId: c.profileId,
    metodo: 'POST',
    cabeceras: { Accept: 'application/json', 'Content-Type': 'application/json' },
    cuerpo: [{ campaignId: Number(campaignId), adGroupId: Number(adGroupId), state: 'enabled', ...(c.tipo === 'vendor' ? { asin: producto.asin.trim().toUpperCase() } : { sku: producto.sku.trim() }) }],
  })
  return deLista(res, 'adId')
}

async function sdCrearSegmentaciones(c: Cuenta, adGroupId: string, p: PlanSd): Promise<{ creados: number; rechazados: string[] }> {
  let creados = 0
  const rechazados: string[] = []
  const puja = pujaParaAmazon(p.puja, c.moneda)
  for (let i = 0; i < p.expresiones.length; i += 100) {
    const lote = p.expresiones.slice(i, i + 100)
    const res = await llamarAds<unknown>(c.conexionId, '/sd/targets', {
      perfilId: c.profileId,
      metodo: 'POST',
      cabeceras: { Accept: 'application/json', 'Content-Type': 'application/json' },
      cuerpo: lote.map((expression) => ({ adGroupId: Number(adGroupId), state: 'enabled', bid: puja, expressionType: 'manual', expression })),
    })
    const lista = Array.isArray(res) ? (res as Array<Record<string, unknown>>) : []
    lote.forEach((ex, j) => {
      const r = lista[j]
      if (r && r.targetId != null && (r.code == null || r.code === 'SUCCESS')) creados++
      else rechazados.push(`${String((ex[0] as Record<string, unknown>)?.value ?? (ex[0] as Record<string, unknown>)?.type ?? '¿?').slice(0, 60)}: ${r ? String(r.description ?? r.code ?? 'rechazada') : 'sin respuesta'}`)
    })
  }
  return { creados, rechazados }
}

async function sdPonerEstado(c: Cuenta, campaignId: string, estado: 'enabled' | 'paused'): Promise<void> {
  const res = await llamarAds<unknown>(c.conexionId, '/sd/campaigns', { perfilId: c.profileId, metodo: 'PUT', cabeceras: { Accept: 'application/json', 'Content-Type': 'application/json' }, cuerpo: [{ campaignId: Number(campaignId), state: estado }] })
  deLista(res, 'campaignId')
}

async function sdArchivar(c: Cuenta, campaignId: string): Promise<void> {
  await llamarAds<unknown>(c.conexionId, `/sd/campaigns/${encodeURIComponent(campaignId)}`, { perfilId: c.profileId, metodo: 'DELETE', cabeceras: { Accept: 'application/json' } })
}

/* ---------- El paso a paso, igual para los dos ---------- */

interface Pasos {
  programa: string
  crearCampana: () => Promise<string>
  crearGrupo: (campaignId: string) => Promise<string>
  crearAnuncio: (campaignId: string, adGroupId: string) => Promise<{ id: string; detalle: string }>
  crearObjetivos: (campaignId: string, adGroupId: string) => Promise<{ creados: number; rechazados: string[]; que: 'keyword' | 'target'; detalle: string }>
  activar: (campaignId: string) => Promise<void>
  archivar: (campaignId: string) => Promise<void>
}

async function ejecutar(c: Cuenta, producto: ProductoDeAds, nombre: string, motivo: string, valorCampana: string, userId: string, pasos: Pasos): Promise<ResultadoSbSd> {
  const comun = { perfilId: c.id, productoId: producto.id, nombreCampana: nombre, origen: 'estructura' as const, userId }
  let campaignId: string | undefined
  try {
    campaignId = await pasos.crearCampana()
    await anotarCambio({ ...comun, campaignId, entidad: 'campaña', accion: 'crear', campo: `${pasos.programa} · estado · presupuesto diario`, valorNuevo: `PAUSADA hasta montarla · ${valorCampana}`, motivo })

    const adGroupId = await pasos.crearGrupo(campaignId)
    await anotarCambio({ ...comun, campaignId, entidad: 'grupo', accion: 'crear', campo: 'grupo de anuncios', valorNuevo: adGroupId })

    const anuncio = await pasos.crearAnuncio(campaignId, adGroupId)
    await anotarCambio({ ...comun, campaignId, entidad: 'anuncio', accion: 'crear', campo: 'anuncio', valorNuevo: anuncio.detalle, entidadId: anuncio.id })

    const obj = await pasos.crearObjetivos(campaignId, adGroupId)
    await anotarCambio({
      ...comun,
      campaignId,
      entidad: obj.que,
      accion: 'crear',
      campo: obj.que === 'keyword' ? 'keywords' : 'segmentaciones',
      valorNuevo: `${obj.creados} · ${obj.detalle}`.slice(0, 1000),
      ok: obj.creados > 0,
      ...(obj.rechazados.length ? { error: `Amazon no ha aceptado ${obj.rechazados.length}: ${obj.rechazados.join(' · ')}` } : {}),
    })
    if (obj.creados === 0) throw new AdsError(`Amazon no ha aceptado ninguna ${obj.que === 'keyword' ? 'keyword' : 'segmentación'}: ${obj.rechazados.slice(0, 3).join(' · ') || 'sin motivo'}`)

    let activa = false
    let porQueNo: string | undefined
    try {
      await pasos.activar(campaignId)
      activa = true
      await anotarCambio({ ...comun, campaignId, entidad: 'campaña', accion: 'cambiar', campo: 'estado', valorAnterior: 'PAUSADA', valorNuevo: 'ACTIVA', motivo: 'Se activa al terminar de montarla' })
    } catch (e) {
      porQueNo = texto(e)
      await anotarCambio({ ...comun, campaignId, entidad: 'campaña', accion: 'cambiar', campo: 'estado', valorAnterior: 'PAUSADA', valorNuevo: 'ACTIVA', ok: false, error: porQueNo, motivo: 'No se ha podido activar: queda creada y en pausa' })
    }
    return {
      nombre,
      estado: 'creada',
      campaignId,
      activa,
      objetivos: { creados: obj.creados, rechazados: obj.rechazados },
      ...(porQueNo ? { error: `Creada, pero sigue en pausa: no se ha podido activar (${porQueNo}).` } : {}),
    }
  } catch (e) {
    const mensaje = texto(e)
    await anotarCambio({ ...comun, campaignId, entidad: 'campaña', accion: 'crear', ok: false, error: mensaje, motivo: `${pasos.programa}: la creación se ha cortado` })
    let detalle = mensaje
    if (campaignId) {
      try {
        await pasos.archivar(campaignId)
        await anotarCambio({ ...comun, campaignId, entidad: 'campaña', accion: 'archivar', motivo: 'Se archiva la campaña que se acababa de crear porque quedó a medias' })
        detalle += ' (la campaña que se había creado a medias se ha archivado)'
      } catch (e2) {
        detalle += ` (OJO: la campaña quedó a medias y no se ha podido archivar: ${texto(e2)})`
      }
    }
    return { nombre, estado: 'error', ...(campaignId ? { campaignId } : {}), error: detalle }
  }
}

/** Crea una campaña de Brands con su grupo, su anuncio (vídeo o colección) y sus keywords o ASIN rivales, y la activa */
export async function crearSb(c: Cuenta, producto: ProductoDeAds, opciones: OpcionesSb, userId: string): Promise<{ ok: true; resultado: ResultadoSbSd } | { ok: false; error: string }> {
  const r = planSb({ asin: producto.asin, sku: producto.sku, resumen: producto.resumen }, opciones)
  if (!r.ok) return r
  const p = r.plan
  const asin = producto.asin.trim().toUpperCase()
  const existe = await comprobarQueNoExiste(c, asin, p.rol, 'sb')
  if (existe === 'ya-existia') return { ok: true, resultado: { nombre: p.nombre, estado: 'ya-existia' } }
  if (existe) return { ok: false, error: existe }

  const resultado = await ejecutar(c, producto, p.nombre, `Brands de ${producto.resumen} (${p.rol})`, `${euros(p.presupuestoDiario)} al día · puja ${euros(p.puja)}`, userId, {
    programa: 'Brands',
    crearCampana: () => sbCrearCampana(c, p),
    crearGrupo: (id) => sbCrearGrupo(c, id, p.grupo),
    crearAnuncio: async (_id, grupo) => ({
      id: await sbCrearAnuncio(c, grupo, p, asin),
      detalle: p.formato === 'video' ? `Vídeo ${p.videoAssetId} · «${p.titular}»` : `Colección ${p.asinsColeccion.join(', ')} · «${p.titular}» · ${p.urlTienda ? 'a la Tienda' : 'a la lista de productos'}`,
    }),
    crearObjetivos: async (id, grupo) =>
      p.rol === 'SB ATAQUE'
        ? { ...(await sbCrearSegmentaciones(c, id, grupo, p)), que: 'target' as const, detalle: p.asinsObjetivo.join(', ') }
        : { ...(await sbCrearKeywords(c, id, grupo, p)), que: 'keyword' as const, detalle: p.keywords.map((k) => `${k.texto} (${k.coincidencia})`).join(', ') },
    activar: (id) => sbPonerEstado(c, id, 'ENABLED'),
    archivar: (id) => sbArchivar(c, id),
  })
  return { ok: true, resultado }
}

/** Crea una campaña de Display con su grupo, el anuncio del producto y sus segmentaciones (audiencia o fichas), y la activa */
export async function crearSd(c: Cuenta, producto: ProductoDeAds, opciones: OpcionesSd, userId: string): Promise<{ ok: true; resultado: ResultadoSbSd } | { ok: false; error: string }> {
  const propios = (await productosDeCuenta(c.id)).map((x) => x.asin)
  const r = planSd({ asin: producto.asin, sku: producto.sku, resumen: producto.resumen }, opciones, propios)
  if (!r.ok) return r
  const p = r.plan
  const asin = producto.asin.trim().toUpperCase()
  if (c.tipo !== 'vendor' && !producto.sku.trim()) return { ok: false, error: 'El producto no tiene SKU: Display anuncia por SKU en una cuenta de vendedor.' }
  const existe = await comprobarQueNoExiste(c, asin, p.rol, 'sd')
  if (existe === 'ya-existia') return { ok: true, resultado: { nombre: p.nombre, estado: 'ya-existia' } }
  if (existe) return { ok: false, error: existe }

  const quien = p.rol === 'SD REMARKETING' ? `vieron el producto (${p.dias} días)` : p.rol === 'SD RECOMPRA' ? `lo compraron (${p.dias} días)` : `fichas: ${p.asinsObjetivo.join(', ')}`
  const resultado = await ejecutar(c, producto, p.nombre, `Display de ${producto.resumen} (${p.rol})`, `${euros(p.presupuestoDiario)} al día · puja ${euros(p.puja)} · ${p.tactica}`, userId, {
    programa: 'Display',
    crearCampana: () => sdCrearCampana(c, p),
    crearGrupo: (id) => sdCrearGrupo(c, id, p),
    crearAnuncio: async (id, grupo) => ({ id: await sdCrearAnuncio(c, id, grupo, producto), detalle: c.tipo === 'vendor' ? asin : producto.sku.trim() }),
    crearObjetivos: async (_id, grupo) => ({ ...(await sdCrearSegmentaciones(c, grupo, p)), que: 'target' as const, detalle: quien }),
    activar: (id) => sdPonerEstado(c, id, 'enabled'),
    archivar: (id) => sdArchivar(c, id),
  })
  return { ok: true, resultado }
}


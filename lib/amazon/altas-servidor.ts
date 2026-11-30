import { randomBytes } from 'node:crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { publicarEnElChat } from '@/lib/chat/sistema-servidor'
import { createConsentLink } from '@/lib/amazon/oauth'
import { urlDeAutorizacion } from '@/lib/ads/oauth'
import { AMAZON_MARKETPLACES, AMAZON_REGIONS, marketplaceById, type AmazonRegion } from '@/lib/types/amazon'

/**
 * EL ALTA DEL CLIENTE POR ENLACE (migración 368). SOLO SERVIDOR.
 *
 * Se le manda al cliente UN enlace (/alta/<token>) y él mismo nos da acceso, paso a paso, a su TIENDA (Seller Central → SP-API) y a su PUBLICIDAD (Amazon Ads).
 * La página pregunta cada pocos segundos cómo va y pasa sola al paso siguiente en cuanto ve el acceso.
 *
 *   · El token es la credencial, igual que en /encajar/: abre SOLO el alta de ese cliente y solo sirve para pedir a Amazon los dos permisos de siempre. Quien
 *     tenga el enlace puede conectar SU cuenta a ESE cliente, que es justo para lo que se manda. No enseña nada más.
 *   · Lo que dice si un paso está hecho NO es el alta: es lo que hay de verdad (una conexión de SP-API viva del cliente en esa región, una conexión de Ads viva).
 *     Si ya estaba conectado de antes, el paso sale hecho.
 *   · La primera vez que se ve cada acceso se apunta (tienda_en, publicidad_en) y se avisa en #notificaciones-erp.
 */

export interface AltaAmazon {
  id: string
  token: string
  client_id: string
  region: AmazonRegion
  activo: boolean
  creado_por: string | null
  creado_en: string
  caduca_en: string
  visto_en: string | null
  tienda_en: string | null
  publicidad_en: string | null
  publicidad_omitida: boolean
  completado_en: string | null
}

export interface EstadoDeTienda {
  conectada: boolean
  nombre: string | null
  paises: string[]
}

export interface EstadoDePublicidad {
  conectada: boolean
  /** Cuentas de anunciante que se ven con ese acceso */
  cuentas: number
  paises: string[]
}

/** Lo que ve la página del cliente (nada que no sea suyo) */
export interface EstadoDelAlta {
  cliente: string
  region: AmazonRegion
  regionNombre: string
  paisesDeLaRegion: string[]
  tienda: EstadoDeTienda
  publicidad: EstadoDePublicidad & { omitida: boolean }
  completado: boolean
}

export class ErrorDeAlta extends Error {
  constructor(mensaje: string, public status = 400) {
    super(mensaje)
  }
}

const TOKEN = /^[A-Za-z0-9_-]{20,80}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const VIVE_MS = 30 * 86_400_000
const REGIONES: readonly AmazonRegion[] = ['eu', 'na', 'fe']

const sinMigracion = (e: { message?: string; code?: string } | null) => (e && isMissingSchema(e) ? new ErrorDeAlta('Falta lanzar la migración 368 en Supabase.', 409) : e)
const nombreDePais = (codigo: string | null | undefined): string | null => {
  if (!codigo) return null
  const m = AMAZON_MARKETPLACES.find((x) => x.countryCode === codigo.toUpperCase())
  return m?.label ?? codigo.toUpperCase()
}

/* ------------------------------------------------------------------ */
/* Lo que hay de verdad                                                 */
/* ------------------------------------------------------------------ */

export async function estadoDeTienda(clientId: string, region: AmazonRegion): Promise<EstadoDeTienda> {
  const { data, error } = await createServiceClient()
    .from('amazon_connections')
    .select('name, marketplace_ids, marketplaces_activos, authorized_at')
    .eq('client_id', clientId)
    .eq('region', region)
    .eq('is_active', true)
    .eq('status', 'activa')
    .order('authorized_at', { ascending: false })
    .limit(1)
  if (error) throw error
  const c = ((data ?? []) as Array<{ name: string | null; marketplace_ids: string[] | null; marketplaces_activos: string[] | null }>)[0]
  if (!c) return { conectada: false, nombre: null, paises: [] }
  const ids = (c.marketplaces_activos?.length ? c.marketplaces_activos : c.marketplace_ids) ?? []
  const paises = [...new Set(ids.map((id) => marketplaceById(id)?.label).filter((x): x is string => Boolean(x)))]
  return { conectada: true, nombre: c.name ?? null, paises }
}

export async function estadoDePublicidad(clientId: string, region: AmazonRegion): Promise<EstadoDePublicidad> {
  const service = createServiceClient()
  const { data, error } = await service.from('ads_connections').select('id').eq('client_id', clientId).eq('region', region).eq('estado', 'activa')
  if (error) {
    if (isMissingSchema(error)) return { conectada: false, cuentas: 0, paises: [] }
    throw error
  }
  const ids = ((data ?? []) as Array<{ id: string }>).map((r) => r.id)
  if (ids.length === 0) return { conectada: false, cuentas: 0, paises: [] }
  const { data: perfiles } = await service.from('ads_profiles').select('pais').in('connection_id', ids)
  const lista = (perfiles ?? []) as Array<{ pais: string | null }>
  return { conectada: true, cuentas: lista.length, paises: [...new Set(lista.map((p) => nombreDePais(p.pais)).filter((x): x is string => Boolean(x)))] }
}

/* ------------------------------------------------------------------ */
/* El enlace del cliente (público)                                      */
/* ------------------------------------------------------------------ */

/** El alta de un enlace, si existe, está activa y no ha caducado (sin la migración 368, ninguna) */
export async function altaDelToken(token: string): Promise<AltaAmazon | null> {
  if (!TOKEN.test(token)) return null
  const { data, error } = await createServiceClient().from('amazon_altas').select('*').eq('token', token).maybeSingle()
  if (error) {
    if (isMissingSchema(error)) return null
    throw error
  }
  const a = data as AltaAmazon | null
  if (!a || !a.activo || Date.parse(a.caduca_en) < Date.now()) return null
  return a
}

async function nombreDelCliente(clientId: string): Promise<string> {
  const { data } = await createServiceClient().from('amazon_clients').select('name').eq('id', clientId).maybeSingle()
  return (data as { name: string | null } | null)?.name?.trim() || 'Cliente'
}

/**
 * Cómo va un alta. De paso apunta lo nuevo (la primera visita, la primera vez que se ve cada acceso, el final) y avisa al equipo una vez por cosa.
 * `desdeElCliente`: la visita solo cuenta si la pide la página del cliente, no el ERP.
 */
export async function estadoDelAlta(alta: AltaAmazon, desdeElCliente = false): Promise<EstadoDelAlta> {
  const [cliente, tienda, publicidad] = await Promise.all([nombreDelCliente(alta.client_id), estadoDeTienda(alta.client_id, alta.region), estadoDePublicidad(alta.client_id, alta.region)])
  const ahora = new Date().toISOString()
  const completado = tienda.conectada && (publicidad.conectada || alta.publicidad_omitida)

  const cambio: Partial<AltaAmazon> = {}
  if (desdeElCliente && !alta.visto_en) cambio.visto_en = ahora
  if (tienda.conectada && !alta.tienda_en) cambio.tienda_en = ahora
  if (publicidad.conectada && !alta.publicidad_en) cambio.publicidad_en = ahora
  if (completado && !alta.completado_en) cambio.completado_en = ahora
  if (Object.keys(cambio).length > 0) {
    await createServiceClient().from('amazon_altas').update(cambio).eq('id', alta.id)
    if (cambio.tienda_en) {
      await publicarEnElChat({
        clave: `amazon_alta:${alta.id}:tienda`,
        titulo: `${cliente} nos ha dado acceso a su tienda`,
        cuerpo: `${tienda.nombre ? `«${tienda.nombre}»` : 'Su cuenta de vendedor'} · ${AMAZON_REGIONS[alta.region].label}${tienda.paises.length ? ` (${tienda.paises.join(', ')})` : ''}. Desde su enlace de alta.`,
      })
    }
    if (cambio.publicidad_en) {
      await publicarEnElChat({
        clave: `amazon_alta:${alta.id}:publicidad`,
        titulo: `${cliente} nos ha dado acceso a su publicidad`,
        cuerpo: `Amazon Ads · ${publicidad.cuentas} ${publicidad.cuentas === 1 ? 'cuenta' : 'cuentas'} de anunciante${publicidad.paises.length ? ` (${publicidad.paises.join(', ')})` : ''}. Toca asignarlas en Amazon API → Publicidad → Gestionar.`,
      })
    }
  }

  return {
    cliente,
    region: alta.region,
    regionNombre: AMAZON_REGIONS[alta.region].label,
    paisesDeLaRegion: AMAZON_MARKETPLACES.filter((m) => m.region === alta.region).map((m) => m.label),
    tienda,
    publicidad: { ...publicidad, omitida: alta.publicidad_omitida && !publicidad.conectada },
    completado,
  }
}

/** El enlace de Seller Central para dar acceso a la tienda (uno nuevo cada vez: el de Amazon sirve una sola vez) */
export async function enlaceDeTienda(alta: AltaAmazon): Promise<string> {
  const link = await createConsentLink({ clientId: alta.client_id, region: alta.region, userId: alta.creado_por })
  return link.url
}

/** El enlace de Amazon Ads para dar acceso a la publicidad (vuelve a la página de «listo» del cliente) */
export async function enlaceDePublicidad(alta: AltaAmazon): Promise<string> {
  return urlDeAutorizacion({ clienteId: alta.client_id, region: alta.region, userId: alta.creado_por, paraCliente: true })
}

/** «No hago publicidad»: el alta se da por terminada sin ese paso (se puede deshacer volviendo atrás en la página) */
export async function omitirPublicidad(alta: AltaAmazon, omitir: boolean): Promise<void> {
  const { error } = await createServiceClient().from('amazon_altas').update({ publicidad_omitida: omitir }).eq('id', alta.id)
  if (error) throw sinMigracion(error)
}

/* ------------------------------------------------------------------ */
/* Para el ERP (Amazon API → Cuentas)                                   */
/* ------------------------------------------------------------------ */

export interface AltaParaAdmin {
  id: string
  clientId: string
  token: string
  region: AmazonRegion
  creadoEn: string
  caducaEn: string
  vistoEn: string | null
  tiendaEn: string | null
  publicidadEn: string | null
  publicidadOmitida: boolean
  completadoEn: string | null
}

const paraAdmin = (a: AltaAmazon): AltaParaAdmin => ({
  id: a.id,
  clientId: a.client_id,
  token: a.token,
  region: a.region,
  creadoEn: a.creado_en,
  caducaEn: a.caduca_en,
  vistoEn: a.visto_en,
  tiendaEn: a.tienda_en,
  publicidadEn: a.publicidad_en,
  publicidadOmitida: a.publicidad_omitida,
  completadoEn: a.completado_en,
})

/** Las altas vivas (activas y sin caducar), la última de cada cliente y región */
export async function listarAltas(): Promise<{ altas: AltaParaAdmin[]; disponible: boolean }> {
  const { data, error } = await createServiceClient().from('amazon_altas').select('*').eq('activo', true).gt('caduca_en', new Date().toISOString()).order('creado_en', { ascending: false })
  if (error) {
    if (isMissingSchema(error)) return { altas: [], disponible: false }
    throw error
  }
  const vistas = new Set<string>()
  const altas: AltaParaAdmin[] = []
  for (const a of (data ?? []) as AltaAmazon[]) {
    const clave = `${a.client_id}:${a.region}`
    if (vistas.has(clave)) continue
    vistas.add(clave)
    altas.push(paraAdmin(a))
  }
  return { altas, disponible: true }
}

/**
 * El alta de un cliente en una región: la que ya hay viva o una nueva. `nueva: true` apaga la de antes (el enlace viejo deja de abrir) y saca otra.
 */
export async function altaParaCliente(o: { clientId?: unknown; region?: unknown; nueva?: unknown; userId: string }): Promise<AltaParaAdmin> {
  const clientId = typeof o.clientId === 'string' && UUID.test(o.clientId) ? o.clientId : null
  if (!clientId) throw new ErrorDeAlta('Elige un cliente.')
  const region = REGIONES.includes(o.region as AmazonRegion) ? (o.region as AmazonRegion) : 'eu'
  const service = createServiceClient()

  const { data: cliente } = await service.from('amazon_clients').select('id').eq('id', clientId).maybeSingle()
  if (!cliente) throw new ErrorDeAlta('Ese cliente no existe.', 404)

  if (o.nueva === true) {
    const { error } = await service.from('amazon_altas').update({ activo: false }).eq('client_id', clientId).eq('region', region).eq('activo', true)
    if (error) throw sinMigracion(error)
  } else {
    const { data, error } = await service
      .from('amazon_altas')
      .select('*')
      .eq('client_id', clientId)
      .eq('region', region)
      .eq('activo', true)
      .gt('caduca_en', new Date().toISOString())
      .order('creado_en', { ascending: false })
      .limit(1)
    if (error) throw sinMigracion(error)
    const viva = ((data ?? []) as AltaAmazon[])[0]
    if (viva) return paraAdmin(viva)
  }

  const { data, error } = await service
    .from('amazon_altas')
    .insert({ token: randomBytes(18).toString('base64url'), client_id: clientId, region, creado_por: o.userId, caduca_en: new Date(Date.now() + VIVE_MS).toISOString() })
    .select('*')
    .single()
  if (error) throw sinMigracion(error)
  return paraAdmin(data as AltaAmazon)
}

/** El alta por id (para que el ERP vea cómo va mientras el cliente la hace) */
export async function altaPorId(id: string): Promise<AltaAmazon | null> {
  if (!UUID.test(id)) return null
  const { data, error } = await createServiceClient().from('amazon_altas').select('*').eq('id', id).maybeSingle()
  if (error) throw sinMigracion(error)
  return (data as AltaAmazon | null) ?? null
}

/**
 * INFORMES CLIENTES · GUARDAR, LEER, PUBLICAR Y ENVIAR. SOLO SERVIDOR. Tabla `cuentas_informes` (307) con las columnas de la 375, e `informes_accesos` (375).
 *
 * El ciclo de un informe:
 *   1. Se CREA en borrador con las cifras del motor congeladas (`datos`, version 2) y el correo propuesto. Lo que Amazon corrija mañana no lo cambia.
 *   2. El gestor lo EDITA: textos, secciones que quita, lo hecho fuera del ERP y su nota (`ediciones`), y el correo (`correo`). Las cifras no se tocan;
 *      «Recalcular» vuelve a sacarlas y conserva lo editado.
 *   3. Se PUBLICA (estado 'enviado' + publicado_at): el cliente lo ve en «Mis informes» y en su enlace /informe/<token>. Enviar el correo es opcional y
 *      también lo publica. Publicado se puede seguir corrigiendo (una errata) y se puede despublicar.
 *
 * Los informes de antes (version 1, lib/cuentas/informes.ts) siguen funcionando igual: aquí solo se listan y se abren con su editor de siempre.
 */
import { randomBytes } from 'crypto'
import type { AmazonSession } from '@/lib/amazon/api'
import { createServiceClient } from '@/lib/supabase/service'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { urlBaseApp } from '@/lib/url-app'
import { elegirMiBuzon } from '@/lib/correo/mi-buzon'
import { leerLista } from '@/lib/correo/direcciones'
import { autorizarBuzon, buzonesVisibles, cargarBuzon, contarEnviosRecientes, enviarDesdeBuzon } from '@/lib/correo/servidor'
import { buzonDeEnvio, configDeInforme } from './config-servidor'
import { MAX_ENVIOS_POR_MINUTO } from '@/lib/correo/enviar'
import type { DatosDelInforme } from '@/lib/cuentas/informe'
import { informeCliente } from './datos-servidor'
import { correoDelInforme, textosPorDefecto } from './correo'
import { aplicarEdiciones, limpiarEdiciones, type Ediciones, type Enfoque, type InformeCliente, type TextosDelCorreo, type TipoInforme } from './tipos'

export const FALTA_375 = 'Falta lanzar la migración 375 (Informes Clientes) en Supabase. Sin ella no se pueden guardar los informes nuevos.'

export type EstadoInforme = 'borrador' | 'publicado'

/** Lo que sale en el calendario y en la lista (sin las cifras) */
export interface FichaInforme {
  id: string
  amazonClientId: string
  cliente: string
  tipo: TipoInforme
  desde: string
  hasta: string
  version: number
  estado: EstadoInforme
  publicadoAt: string | null
  enviadoAt: string | null
  enviadoA: string | null
  creadoAt: string
  actualizadoAt: string | null
}

export interface InformeCompleto extends FichaInforme {
  token: string
  /** version 2: InformeCliente · version 1: DatosDelInforme (se abre con el editor de antes) */
  datos: InformeCliente | DatosDelInforme
  ediciones: Ediciones
  correo: Partial<TextosDelCorreo>
}

const FICHA = 'id, amazon_client_id, tipo, desde, hasta, version, estado, publicado_at, enviado_at, enviado_a, creado_at, actualizado_at, cliente:datos->>cliente'
const COMPLETO = 'id, amazon_client_id, tipo, desde, hasta, version, estado, publicado_at, enviado_at, enviado_a, creado_at, actualizado_at, token, datos, ediciones, correo'

function ficha(r: Record<string, unknown>): FichaInforme {
  const datos = r.datos as { cliente?: string } | undefined
  return {
    id: String(r.id),
    amazonClientId: String(r.amazon_client_id),
    cliente: String(r.cliente ?? datos?.cliente ?? ''),
    tipo: r.tipo as TipoInforme,
    desde: String(r.desde),
    hasta: String(r.hasta),
    version: Number(r.version ?? 1),
    estado: r.estado === 'enviado' ? 'publicado' : 'borrador',
    publicadoAt: (r.publicado_at as string | null) ?? (r.estado === 'enviado' ? ((r.enviado_at as string | null) ?? null) : null),
    enviadoAt: (r.enviado_at as string | null) ?? null,
    enviadoA: (r.enviado_a as string | null) ?? null,
    creadoAt: String(r.creado_at),
    actualizadoAt: (r.actualizado_at as string | null) ?? null,
  }
}

function completo(r: Record<string, unknown>): InformeCompleto {
  return {
    ...ficha(r),
    token: String(r.token),
    datos: r.datos as InformeCliente | DatosDelInforme,
    ediciones: limpiarEdiciones(r.ediciones),
    correo: (r.correo && typeof r.correo === 'object' ? r.correo : {}) as Partial<TextosDelCorreo>,
  }
}

/** Los informes de un tramo de fechas (por su `hasta`), de todos los clientes o de los dados */
export async function listarInformes(f: { desde?: string; hasta?: string; clientes?: readonly string[]; soloPublicados?: boolean; limite?: number } = {}): Promise<FichaInforme[]> {
  let q = createServiceClient().from('cuentas_informes').select(FICHA).order('hasta', { ascending: false }).order('creado_at', { ascending: false }).limit(f.limite ?? 400)
  if (f.desde) q = q.gte('hasta', f.desde)
  if (f.hasta) q = q.lte('hasta', f.hasta)
  if (f.clientes) q = q.in('amazon_client_id', f.clientes.length ? [...f.clientes] : ['00000000-0000-0000-0000-000000000000'])
  if (f.soloPublicados) q = q.eq('estado', 'enviado')
  const { data, error } = await q
  if (error) throw error
  return ((data ?? []) as Array<Record<string, unknown>>).map(ficha)
}

export async function leerInforme(id: string): Promise<InformeCompleto | null> {
  const { data, error } = await createServiceClient().from('cuentas_informes').select(COMPLETO).eq('id', id).maybeSingle()
  if (error) throw error
  return data ? conLogo(completo(data as Record<string, unknown>)) : null
}

/**
 * EL LOGO DEL CLIENTE, el que se sube en «Portal de clientes» (portal_accesos.logo_url, 387), de cualquiera de sus usuarios con acceso a sus
 * informes. null si no hay. Se lee al abrir el informe, no se congela con las cifras: si se cambia el logo, cambia en todos sus informes.
 */
export async function logoDelCliente(amazonClientId: string): Promise<string | null> {
  try {
    const s = createServiceClient()
    const { data: accesos, error } = await s.from('informes_accesos').select('user_id').eq('client_id', amazonClientId)
    if (error || !accesos?.length) return null
    const { data } = await s
      .from('portal_accesos')
      .select('logo_url')
      .in('user_id', (accesos as Array<{ user_id: string }>).map((a) => a.user_id))
      .not('logo_url', 'is', null)
      .order('creado_en', { ascending: false })
      .limit(1)
    const url = ((data ?? []) as Array<{ logo_url: string | null }>)[0]?.logo_url ?? null
    return url && /^https:\/\//.test(url) ? url : null
  } catch {
    // Sin la 387 o sin portal: el informe sale con nuestro logo solo
    return null
  }
}

/** El informe nuevo (version 2) con el logo del cliente dentro de sus datos, para que lo pinten la web, el editor, el PDF y «Mis informes» */
async function conLogo(inf: InformeCompleto): Promise<InformeCompleto> {
  if (inf.version !== 2) return inf
  const logo = await logoDelCliente(inf.amazonClientId)
  return logo ? { ...inf, datos: { ...(inf.datos as InformeCliente), logoCliente: logo } as InformeCliente } : inf
}

/** Para la página pública /informe/<token>. null si no existe, si no está publicado o si falta la 375 (entonces la página usa lo de antes) */
export async function informePublicadoPorToken(token: string): Promise<InformeCompleto | null> {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null
  const { data, error } = await createServiceClient().from('cuentas_informes').select(COMPLETO).eq('token', token).maybeSingle()
  if (error) {
    if (isMissingSchema(error)) return null
    throw error
  }
  const inf = data ? completo(data as Record<string, unknown>) : null
  return inf && inf.estado === 'publicado' ? conLogo(inf) : null
}

export const urlDelInforme = (token: string) => `${urlBaseApp()}/informe/${token}`

/** El informe tal como lo verá el cliente (solo version 2) */
export const informeEditado = (inf: InformeCompleto): InformeCliente | null => (inf.version === 2 ? aplicarEdiciones(inf.datos as InformeCliente, inf.ediciones) : null)

export async function crearInforme(e: { amazonClientId: string; nombre: string; tipo: TipoInforme; desde: string; hasta: string; userId: string; firmante: string | null; para: string; enfoque?: Enfoque }): Promise<string> {
  // El enfoque y los módulos de la configuración del cliente (Informes Clientes › Configuración)
  const cfg = await configDeInforme(e.amazonClientId)
  const datos = await informeCliente({ amazonClientId: e.amazonClientId, nombre: e.nombre }, e.tipo, e.hasta, e.desde, { enfoque: e.enfoque ?? cfg.enfoque, modulos: cfg.modulos })
  const { data, error } = await createServiceClient()
    .from('cuentas_informes')
    .insert({
      amazon_client_id: e.amazonClientId,
      tipo: e.tipo,
      desde: datos.desde,
      hasta: datos.hasta,
      datos,
      // La columna de la 307: el titular, para que la lista de antes (Cuentas) enseñe algo legible
      lectura: datos.lectura.titular,
      lectura_ia: false,
      extra: [],
      token: randomBytes(18).toString('base64url'),
      creado_por: e.userId,
      version: 2,
      ediciones: {},
      correo: textosPorDefecto(datos, e.firmante, e.para),
    })
    .select('id')
    .single()
  if (error) throw error
  return String((data as { id: string }).id)
}

export async function guardarInforme(id: string, cambios: { ediciones?: unknown; correo?: Partial<TextosDelCorreo> }): Promise<void> {
  const fila: Record<string, unknown> = { actualizado_at: new Date().toISOString() }
  if (cambios.ediciones !== undefined) {
    const e = limpiarEdiciones(cambios.ediciones)
    fila.ediciones = e
  }
  if (cambios.correo !== undefined) {
    const c = cambios.correo
    fila.correo = {
      para: String(c.para ?? '').slice(0, 500),
      asunto: String(c.asunto ?? '').replace(/[\r\n]+/g, ' ').slice(0, 200),
      saludo: String(c.saludo ?? '').slice(0, 120),
      intro: String(c.intro ?? '').slice(0, 3000),
      firma: String(c.firma ?? '').slice(0, 300),
    }
  }
  const { error } = await createServiceClient().from('cuentas_informes').update(fila).eq('id', id)
  if (error) throw error
}

/** Vuelve a sacar las cifras del mismo periodo. Lo editado se conserva (el titular del motor nuevo solo sale si el gestor no había escrito el suyo) */
export async function recalcularInforme(inf: InformeCompleto, enfoque?: Enfoque): Promise<void> {
  // Con la configuración de hoy del cliente: su enfoque (o el que se le pase) y sus módulos
  const cfg = await configDeInforme(inf.amazonClientId)
  const datos = await informeCliente({ amazonClientId: inf.amazonClientId, nombre: inf.cliente }, inf.tipo, inf.hasta, inf.desde, { enfoque: enfoque ?? cfg.enfoque, modulos: cfg.modulos })
  const { error } = await createServiceClient().from('cuentas_informes').update({ datos, lectura: datos.lectura.titular, actualizado_at: new Date().toISOString() }).eq('id', inf.id)
  if (error) throw error
}

export async function publicarInforme(id: string, userId: string, publicar: boolean): Promise<void> {
  const ahora = new Date().toISOString()
  const fila = publicar ? { estado: 'enviado', publicado_at: ahora, publicado_por: userId, actualizado_at: ahora } : { estado: 'borrador', publicado_at: null, publicado_por: null, actualizado_at: ahora }
  const { error } = await createServiceClient().from('cuentas_informes').update(fila).eq('id', id)
  if (error) throw error
}

export async function borrarInforme(id: string): Promise<boolean> {
  const { data, error } = await createServiceClient().from('cuentas_informes').delete().eq('id', id).eq('estado', 'borrador').select('id')
  if (error) throw error
  return (data ?? []).length > 0
}

/** Manda el correo desde el buzón de quien lo envía (con el enlace al informe) y lo deja publicado */
export async function enviarCorreoDelInforme(sesion: AmazonSession, inf: InformeCompleto, t: TextosDelCorreo): Promise<{ ok: true; para: string } | { ok: false; estado: number; error: string }> {
  const d = informeEditado(inf)
  if (!d) return { ok: false, estado: 400, error: 'Este informe es de los de antes: se envía desde su editor de siempre.' }
  const lista = leerLista(t.para.slice(0, 500))
  if (lista.invalidas.length) return { ok: false, estado: 400, error: `La dirección «${lista.invalidas[0]}» no es válida.` }
  if (lista.personas.length === 0 || lista.personas.length > 5) return { ok: false, estado: 400, error: 'Pon entre una y cinco direcciones en «Para».' }
  const asunto = t.asunto.replace(/[\r\n]+/g, ' ').trim().slice(0, 200)
  if (!asunto) return { ok: false, estado: 400, error: 'Falta el asunto.' }

  const service = createServiceClient()
  // El BUZÓN DE LOS INFORMES (Informes Clientes › Configuración, migración 377): si hay uno puesto (informes@libertyseller.es), todos los informes
  // salen desde él, los envíe quien los envíe. Es la única excepción a «nadie envía desde un buzón ajeno», y solo para el correo del informe.
  // Sin él, desde el buzón de quien envía, como siempre
  const deLosInformes = await buzonDeEnvio()
  let buzon = deLosInformes ? await cargarBuzon(service, deLosInformes) : null
  if (deLosInformes && !buzon) return { ok: false, estado: 409, error: 'El buzón de los informes ya no está conectado. Elige otro en Informes Clientes › Configuración.' }
  if (!buzon) {
    const mio = elegirMiBuzon(await buzonesVisibles(service, sesion))
    if (mio.tipo === 'sin-buzon') return { ok: false, estado: 409, error: 'No tienes tu correo conectado al ERP. Conéctalo en Correo o pon el buzón de los informes en Configuración.' }
    if (mio.tipo === 'credenciales') return { ok: false, estado: 409, error: `El servidor ha rechazado la contraseña de ${mio.direccion}. Vuelve a ponerla en Correo.` }
    const auth = await autorizarBuzon(service, sesion, mio.buzon.id, 'escribir')
    if (!auth.ok) return { ok: false, estado: auth.estado, error: auth.mensaje }
    buzon = auth.buzon
  }
  if ((await contarEnviosRecientes(service, buzon.id, Date.now() - 60_000)) >= MAX_ENVIOS_POR_MINUTO) return { ok: false, estado: 429, error: 'Se están enviando demasiados correos desde ese buzón. Espera un minuto.' }

  const c = correoDelInforme(d, urlDelInforme(inf.token), t)
  const r = await enviarDesdeBuzon(service, buzon, { para: lista.personas, cc: [], asunto, texto: c.texto, html: c.html })
  if (r.tipo === 'error') return { ok: false, estado: r.estado, error: r.mensaje }

  const para = lista.personas.map((x) => x.direccion).join(', ')
  const ahora = new Date().toISOString()
  const { error } = await service
    .from('cuentas_informes')
    .update({ estado: 'enviado', enviado_at: ahora, enviado_por: sesion.userId, enviado_a: para, publicado_at: inf.publicadoAt ?? ahora, publicado_por: sesion.userId, correo: { ...t, para } })
    .eq('id', inf.id)
  if (error) console.error('[informes-clientes] enviado pero sin marcar', { codigo: error.code })
  return { ok: true, para }
}

/* ------------------------------------------------------------------ */
/* Accesos de clientes                                                 */
/* ------------------------------------------------------------------ */

export interface UsuarioCliente {
  id: string
  nombre: string
  email: string | null
  clientes: string[]
}

/** Las personas con rol 'cliente' y qué clientes ven en «Mis informes» */
export const FALTA_376 = 'Falta lanzar la migración 376: la base todavía no admite el rol «Cliente», así que no se pueden crear usuarios cliente.'

/** null = la base aún no admite el rol 'cliente' (falta la 376) */
export async function usuariosClientes(): Promise<UsuarioCliente[] | null> {
  const s = createServiceClient()
  const [{ data: perfiles, error: e1 }, { data: accesos, error: e2 }] = await Promise.all([
    s.from('profiles').select('id, full_name, email').eq('role', 'cliente').order('full_name'),
    s.from('informes_accesos').select('user_id, client_id'),
  ])
  // 22P02 = «invalid input value for enum user_role: "cliente"»: el tipo de la base no tiene el rol (migración 376)
  if (e1 && e1.code === '22P02') return null
  if (e1) throw e1
  if (e2) throw e2
  const por = new Map<string, string[]>()
  for (const a of (accesos ?? []) as Array<{ user_id: string; client_id: string }>) por.set(a.user_id, [...(por.get(a.user_id) ?? []), a.client_id])
  return ((perfiles ?? []) as Array<{ id: string; full_name: string | null; email: string | null }>).map((p) => ({ id: p.id, nombre: p.full_name?.trim() || p.email || 'Sin nombre', email: p.email, clientes: por.get(p.id) ?? [] }))
}

/** SUSTITUYE la lista de clientes de un usuario (la pantalla manda siempre el estado completo de las casillas) */
export async function ponerAccesos(userId: string, clientes: readonly string[], adminId: string): Promise<void> {
  const s = createServiceClient()
  const { data: p } = await s.from('profiles').select('role').eq('id', userId).maybeSingle()
  if ((p as { role?: string } | null)?.role !== 'cliente') throw new Error('Solo se dan informes a usuarios con rol cliente')
  const { error: e1 } = await s.from('informes_accesos').delete().eq('user_id', userId)
  if (e1) throw e1
  if (clientes.length) {
    const { error: e2 } = await s.from('informes_accesos').insert([...new Set(clientes)].map((c) => ({ user_id: userId, client_id: c, created_by: adminId })))
    if (e2) throw e2
  }
}

/** Los clientes (amazon_clients) cuyos informes ve un usuario cliente */
export async function clientesDelUsuario(userId: string): Promise<string[]> {
  const { data, error } = await createServiceClient().from('informes_accesos').select('client_id').eq('user_id', userId)
  if (error) {
    if (isMissingSchema(error)) return []
    throw error
  }
  return ((data ?? []) as Array<{ client_id: string }>).map((a) => a.client_id)
}

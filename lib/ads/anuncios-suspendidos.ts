/**
 * AMAZON ADS · ANUNCIOS SUSPENDIDOS POR AMAZON (SOLO SERVIDOR; de Amazon solo LEE).
 * ==================================================================================
 * Cuando Amazon suspende un anuncio por sus políticas, la campaña sigue «activa» y no dice nada: el producto deja de salir y solo se ve en el propio anuncio
 * (`extendedData.servingStatus` = AD_POLICING_SUSPENDED). El 7 dic 2026 se vio uno que llevaba unas 2 semanas así sin que nadie lo supiera, y Raúl pidió el aviso
 * «porque si no nunca nos vamos a enterar». Dos sitios:
 *
 *   · La barra de avisos de la cuenta en Marketing Test (avisos.ts usa `anunciosConServicio`; la regla y la frase, en avisos-calculo.ts).
 *   · La CAMPANA, sin abrir Marketing Test (`vigilarAnunciosSuspendidos`, desde el proceso ads-rendimiento): cada cuenta en uso se mira cada 3 horas, dos cuentas por
 *     pasada. Va al responsable de la cuenta (Cuentas de clientes) y, si no tiene, a quien abre Marketing Test (admins y la casilla). Un aviso por producto y SEMANA
 *     (la clave lleva el lunes): sale en cuanto se ve y se repite cada lunes mientras siga suspendido. Nunca lanza.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { puedeLlevarCuentas } from '@/lib/cuentas/acceso'
import { campanasDe } from './campanas'
import { productosDeCuenta } from './cuenta'
import { llamarAds } from './datos'
import { detalleDeSuspendido, suspendidosDe, type AnuncioParaAvisos } from './avisos-calculo'

const TIPO_ANUNCIO = 'application/vnd.spProductAd.v3+json'
const MAX_PAGINAS = 20

/** Los anuncios ACTIVOS de la cuenta con su estado de servicio (POST /sp/productAds/list). Lectura. Lanza si Amazon falla */
export async function anunciosConServicio(conexionId: string, profileId: number): Promise<AnuncioParaAvisos[]> {
  const salida: AnuncioParaAvisos[] = []
  let token: string | undefined
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const res = await llamarAds<{ productAds?: Array<Record<string, unknown>>; nextToken?: string }>(conexionId, '/sp/productAds/list', {
      perfilId: profileId,
      metodo: 'POST',
      cabeceras: { Accept: TIPO_ANUNCIO, 'Content-Type': TIPO_ANUNCIO },
      cuerpo: { stateFilter: { include: ['ENABLED'] }, includeExtendedDataFields: true, maxResults: 1000, ...(token ? { nextToken: token } : {}) },
    })
    for (const a of res.productAds ?? []) {
      const campaignId = a.campaignId != null ? String(a.campaignId) : ''
      const asin = String(a.asin ?? '').toUpperCase()
      const ext = (a.extendedData ?? null) as { servingStatus?: unknown } | null
      if (campaignId && asin) salida.push({ campaignId, asin, servicio: typeof ext?.servingStatus === 'string' ? ext.servingStatus : null })
    }
    token = res.nextToken
    if (!token) break
  }
  return salida
}

/* ------------------------------------------------------------------ */
/* La campana                                                          */
/* ------------------------------------------------------------------ */

type Servicio = ReturnType<typeof createServiceClient>

interface CuentaVigilada {
  id: string
  conexionId: string
  profileId: number
  cuenta: string
  clienteAmazonId: string | null
}

const CADA_MS = 3 * 60 * 60_000
/** Si la lectura falla, se reintenta a los 30 min (no en cada pasada) */
const REINTENTO_MS = 30 * 60_000
const POR_PASADA = 2
const recortar = (t: string, max: number): string => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t)

/** Por proceso: cuándo se miró cada cuenta. Tras un reinicio se miran todas otra vez (dos por pasada); la clave de la notificación evita repetir el aviso */
const miradaEn = new Map<string, number>()
let cacheCuentas: { hasta: number; cuentas: CuentaVigilada[] } | null = null
let cacheEquipo: { hasta: number; ids: string[] } | null = null

async function cuentasEnUso(s: Servicio): Promise<CuentaVigilada[]> {
  if (cacheCuentas && cacheCuentas.hasta > Date.now()) return cacheCuentas.cuentas
  const { data, error } = await s.from('ads_profiles').select('id, profile_id, connection_id, nombre, pais, ads_connections(client_id)').eq('en_uso', true).not('cliente_id', 'is', null)
  if (error) throw error
  const cuentas = ((data ?? []) as Array<{ id: string; profile_id: number; connection_id: string; nombre: string | null; pais: string | null; ads_connections: { client_id: string | null } | Array<{ client_id: string | null }> | null }>).map((p) => {
    const con = Array.isArray(p.ads_connections) ? p.ads_connections[0] : p.ads_connections
    return { id: p.id, conexionId: p.connection_id, profileId: Number(p.profile_id), cuenta: [p.nombre, p.pais].filter(Boolean).join(' '), clienteAmazonId: con?.client_id ?? null }
  })
  cacheCuentas = { hasta: Date.now() + 10 * 60_000, cuentas }
  return cuentas
}

/** Quien abre Marketing Test: los admins (no el CEO sin casilla) y los empleados con la casilla. Se relee cada 10 min */
async function equipoDeMarketingTest(s: Servicio): Promise<string[]> {
  if (cacheEquipo && cacheEquipo.hasta > Date.now()) return cacheEquipo.ids
  const { data: perfiles, error } = await s.from('profiles').select('id, role, puesto').in('role', ['admin', 'employee'])
  if (error) throw error
  const { data: casillas } = await s.from('user_app_permissions').select('user_id').eq('app_id', 'marketing-test').eq('can_access', true)
  const conCasilla = new Set(((casillas ?? []) as Array<{ user_id: string }>).map((c) => c.user_id))
  const ids = ((perfiles ?? []) as Array<{ id: string; role: string; puesto: string | null }>).filter((p) => puedeLlevarCuentas(p.role, p.puesto, conCasilla.has(p.id))).map((p) => p.id)
  cacheEquipo = { hasta: Date.now() + 10 * 60_000, ids }
  return ids
}

/** El responsable de la cuenta si lo tiene; si no, el equipo de Marketing Test */
async function destinatarios(s: Servicio, clienteAmazonId: string | null): Promise<string[]> {
  if (clienteAmazonId) {
    const { data } = await s.from('cuentas_gestion').select('responsable_id').eq('amazon_client_id', clienteAmazonId).maybeSingle()
    const responsable = (data as { responsable_id: string | null } | null)?.responsable_id
    if (responsable) return [responsable]
  }
  return equipoDeMarketingTest(s)
}

/** El lunes de esta semana (hora de Madrid), 'YYYY-MM-DD': la clave cambia cada semana y el aviso se repite si sigue suspendido */
export function lunesDe(diaMadrid: string): string {
  const t = Date.parse(`${diaMadrid}T00:00:00Z`)
  const desdeLunes = (new Date(t).getUTCDay() + 6) % 7
  return new Date(t - desdeLunes * 86_400_000).toISOString().slice(0, 10)
}

/** Mira una cuenta y avisa a la campana de cada producto suspendido. Devuelve cuántas notificaciones NUEVAS ha escrito */
async function vigilarCuenta(s: Servicio, c: CuentaVigilada): Promise<number> {
  const [{ campanas }, anuncios, productos] = await Promise.all([
    campanasDe(c.conexionId, c.profileId),
    anunciosConServicio(c.conexionId, c.profileId),
    productosDeCuenta(c.id).catch(() => []),
  ])
  const nombres = new Map(productos.map((p) => [p.asin.trim().toUpperCase(), p.resumen] as const))
  const suspendidos = suspendidosDe(anuncios, campanas, nombres)
  if (suspendidos.length === 0) return 0

  const para = await destinatarios(s, c.clienteAmazonId)
  if (para.length === 0) return 0
  let slug: string | null = null
  if (c.clienteAmazonId) {
    const { data } = await s.from('amazon_clients').select('slug').eq('id', c.clienteAmazonId).maybeSingle()
    slug = (data as { slug: string | null } | null)?.slug ?? null
  }
  const url = slug ? `/dashboard/marketing-test?c=${encodeURIComponent(slug)}&p=${c.id}&t=campanas` : '/dashboard/marketing-test'
  const lunes = lunesDe(new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' }))

  let nuevas = 0
  for (const p of suspendidos) {
    const filas = para.map((user_id) => ({
      user_id,
      type: 'cuenta_aviso',
      title: recortar(`PPC${c.cuenta ? ` · ${c.cuenta}` : ''}: Anuncio suspendido por Amazon`, 200),
      message: recortar(detalleDeSuspendido(p), 600),
      clave: `ppc:${c.id}:anuncio-suspendido:${p.asin}:${lunes}`,
      datos: { app: 'marketing-test', perfilId: c.id, asin: p.asin, campaignId: p.campanasSuspendidas[0], url },
    }))
    const { data, error } = await s.from('notifications').upsert(filas, { onConflict: 'user_id,clave', ignoreDuplicates: true }).select('id')
    if (error) console.error(`[ads] anuncio suspendido de ${p.asin} (${c.cuenta}): no se ha podido avisar:`, error.message)
    else nuevas += (data ?? []).length
  }
  if (nuevas > 0) console.log(`[ads] ${c.cuenta}: ${suspendidos.length} producto(s) con el anuncio suspendido por Amazon; ${nuevas} aviso(s) a la campana`)
  return nuevas
}

/**
 * Desde el proceso ads-rendimiento, en cada pasada: mira hasta dos cuentas que lleven 3 horas sin mirarse. Nunca lanza: un fallo aquí no puede parar la
 * lectura del rendimiento. Devuelve lo hecho (para el JSON de la pasada).
 */
export async function vigilarAnunciosSuspendidos(): Promise<{ miradas: number; avisos: number; errores: string[] }> {
  const salida = { miradas: 0, avisos: 0, errores: [] as string[] }
  try {
    const s = createServiceClient()
    const ahora = Date.now()
    const tocan = (await cuentasEnUso(s)).filter((c) => ahora - (miradaEn.get(c.id) ?? 0) >= CADA_MS).slice(0, POR_PASADA)
    for (const c of tocan) {
      miradaEn.set(c.id, ahora)
      try {
        salida.avisos += await vigilarCuenta(s, c)
        salida.miradas += 1
      } catch (e) {
        miradaEn.set(c.id, ahora - CADA_MS + REINTENTO_MS)
        salida.errores.push(`${c.cuenta}: ${e instanceof Error ? e.message.slice(0, 90) : 'error'}`)
      }
    }
  } catch (e) {
    salida.errores.push(e instanceof Error ? e.message.slice(0, 90) : 'error')
  }
  if (salida.errores.length > 0) console.error('[ads] anuncios suspendidos:', salida.errores.join(' · '))
  return salida
}

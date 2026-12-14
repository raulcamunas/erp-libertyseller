/**
 * VENTAS (EL «SELLERBOARD» PROPIO) · LA PASADA QUE LEE DE AMAZON. SOLO SERVIDOR. Lo puro está en lectura.ts.
 * ==========================================================================================================
 * Cada 5 minutos (cron «ventas»), para cada cuenta de `ventas_cuentas`, UN poco de cada cosa y sin esperar nunca a Amazon:
 *
 *   1. Pedidos: pide el informe de pedidos o recoge el que pidió en una pasada anterior. La primera vez trae 62 días (en dos tramos de 31); después,
 *      cada 10 minutos, los 2 últimos días (un pendiente puede cancelarse o enviarse más tarde).
 *   2. Dinero: lee los movimientos de Amazon por tramos de 10 días (la primera vez, 62 días hacia delante). Al día, cada hora, los 3 últimos días.
 *      Las comisiones reales se apuntan en su línea de pedido; reembolsos, tarifas de la cuenta y ajustes van a `ventas_movimientos` (con clave: releer
 *      no duplica).
 *   3. Publicidad: pide (o recoge) el informe diario de producto anunciado de cada país con Amazon Ads. Cada 3 horas, los 3 últimos días.
 *   4. Si algo ha cambiado, rehace el resumen (`ventas_dia`) de los últimos 62 días y poda lo que ya no hace falta.
 *
 * Ocupa poco: lo único que se queda es una fila por país × SKU × día. Solo LEE de Amazon; nunca guarda nada del comprador.
 */

import { gunzipSync } from 'node:zlib'
import { connectionCredentials } from '@/lib/amazon/data'
import { AmazonApiError } from '@/lib/amazon/errors'
import { spApiRequest } from '@/lib/amazon/sp-api'
import { llamarAds } from '@/lib/ads/datos'
import { AdsError } from '@/lib/ads/oauth'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { diaEnZona, zonaDeMercado } from '@/lib/fba/pedidos'
import { consultarInforme, descargarInforme } from '@/lib/plataforma/amazon/informes'
import { createServiceClient } from '@/lib/supabase/service'
import { leerPagosDeAmazon } from './flujo-servidor'
import { aLaLineaEntera,
  INFORME_DEVOLUCIONES,
  INFORME_PEDIDOS_VENTAS,
  parsearDevoluciones,
  firmaSinFecha,
  leerDinero,
  leerDiferidos,
  MERCADO_DE_PAIS,
  movimientosDePublicidad,
  parsearPedidosVentas,
  resumirDias,
  sinDiferidosLiberados,
  type LineaGuardada,
  type Movimiento,
  type TarifaDeAmazon,
} from './lectura'

type Servicio = ReturnType<typeof createServiceClient>

export const DIAS_VENTANA = 62
const DIA_MS = 86_400_000
const MIN = 60_000
const TROZO = 500
const ZONA = 'Europe/Madrid'

interface Cuenta {
  connection_id: string
  pedidos_informe_id: string | null
  pedidos_informe_desde: string | null
  pedidos_informe_hasta: string | null
  pedidos_pedido_at: string | null
  pedidos_leido_hasta: string | null
  pedidos_leido_at: string | null
  finanzas_leido_hasta: string | null
  finanzas_leido_at: string | null
  ads_informes: InformeAds[]
  ads_leido_hasta: string | null
  ads_leido_at: string | null
  resumen_at: string | null
  ultimo_error: string | null
  updated_at: string | null
  historico_objetivo?: string | null
  historico_hasta?: string | null
  historico_informe_id?: string | null
  historico_informe_desde?: string | null
  historico_informe_hasta?: string | null
  historico_pedido_at?: string | null
  devoluciones_informe_id?: string | null
  devoluciones_pedido_at?: string | null
  devoluciones_leido_at?: string | null
  /** Migración 364: hasta qué día se han mirado los envíos a Amazon cerrados (lo que no recibió) y cuándo */
  entrantes_leido_hasta?: string | null
  entrantes_leido_at?: string | null
}

interface InformeAds {
  perfil: string
  profileId: number
  conexionAds: string
  mercado: string
  moneda: string | null
  reportId: string
  desde: string
  hasta: string
  pedidoAt: string
}

export interface ResultadoPasadaVentas {
  cuentas: number
  hechos: string[]
  avisos: string[]
  sinTabla?: boolean
}

const hoyEn = (zona = ZONA) => diaEnZona(new Date(), zona) as string
const desplazar = (dia: string, dias: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10)
const iso = (d: Date) => `${d.toISOString().slice(0, 19)}Z`
/**
 * Desde cuándo lee la PRIMERA vez (pedidos y dinero): desde el principio del día en que acaba el historial (el historial cubre los días ANTERIORES a
 * hoy − 62), con 14 horas de margen por la zona horaria de cada mercado (lo de días anteriores no entra en el resumen: lo cuenta el historial). Antes era
 * «ahora − 62 días» y se perdían las horas de ese día anteriores a la conexión (Abril Store, 9 oct 2026: 15 unidades, 310,64 € y un reembolso)
 */
const inicioDeLaVentana = () => new Date(Date.parse(`${desplazar(hoyEn(), -DIAS_VENTANA)}T00:00:00Z`) - 14 * 3_600_000)

/**
 * ¿Está lanzada la migración 349 (envío de los pedidos FBM)? Hasta que lo esté, ni se leen ni se escriben esas columnas: escribirlas sin que existan
 * rompería la lectura entera. Se mira una vez por proceso (y otra si dio que no, por si se lanza con el servidor en marcha).
 */
let hayEnvio: { valor: boolean; at: number } | null = null
async function conEnvio(service: Servicio): Promise<boolean> {
  if (hayEnvio && (hayEnvio.valor || Date.now() - hayEnvio.at < MIN)) return hayEnvio.valor
  const { error } = await service.from('ventas_dia').select('envio_cobrado').limit(1)
  hayEnvio = { valor: !error, at: Date.now() }
  return hayEnvio.valor
}
/** ¿Está lanzada la migración 354 (configuración completa: tarifas por tipo, devoluciones, IVA de Amazon)? */
let hay354: { valor: boolean; at: number } | null = null
async function con354(service: Servicio): Promise<boolean> {
  if (hay354 && (hay354.valor || Date.now() - hay354.at < MIN)) return hay354.valor
  const { error } = await service.from('ventas_dia').select('lineas_fbm').limit(1)
  hay354 = { valor: !error, at: Date.now() }
  return hay354.valor
}
/** ¿Está lanzada la migración 361 (país de envío de cada pedido y ventas fuera del país, para el IVA como Sellerboard)? */
let hay361: { valor: boolean; at: number } | null = null
async function con361(service: Servicio): Promise<boolean> {
  if (hay361 && (hay361.valor || Date.now() - hay361.at < MIN)) return hay361.valor
  const { error } = await service.from('ventas_dia').select('ventas_fuera').limit(1)
  hay361 = { valor: !error, at: Date.now() }
  return hay361.valor
}
/** ¿Está lanzada la migración 362 (el IVA que Amazon retiene como facilitador, en cada línea, reembolso y día)? */
let hay362: { valor: boolean; at: number } | null = null
async function con362(service: Servicio): Promise<boolean> {
  if (hay362 && (hay362.valor || Date.now() - hay362.at < MIN)) return hay362.valor
  const { error } = await service.from('ventas_dia').select('iva_retenido').limit(1)
  hay362 = { valor: !error, at: Date.now() }
  return hay362.valor
}
/** ¿Está lanzada la migración 369 (lo que Amazon pierde, por los ajustes, en cada día)? */
let hay369: { valor: boolean; at: number } | null = null
async function con369(service: Servicio): Promise<boolean> {
  if (hay369 && (hay369.valor || Date.now() - hay369.at < MIN)) return hay369.valor
  const { error } = await service.from('ventas_dia').select('perdidas').limit(1)
  hay369 = { valor: !error, at: Date.now() }
  return hay369.valor
}
/** ¿Está lanzada la migración 392 (el IVA de lo enviado a otro país de la UE, para la ventanilla única)? */
let hay392: { valor: boolean; at: number } | null = null
async function con392(service: Servicio): Promise<boolean> {
  if (hay392 && (hay392.valor || Date.now() - hay392.at < MIN)) return hay392.valor
  const { error } = await service.from('ventas_dia').select('iva_fuera').limit(1)
  hay392 = { valor: !error, at: Date.now() }
  return hay392.valor
}
const SIN_392_DIA = ['iva_fuera'] as const
const SIN_369_DIA = ['perdidas'] as const
const SIN_361_DIA = ['ventas_fuera', 'promo_fuera'] as const
const SIN_362_DIA = ['base_retenida', 'iva_retenido'] as const
const SIN_ENVIO_DIA = ['unidades_fbm', 'pedidos_fbm', 'envio_cobrado'] as const
const SIN_354_DIA = ['lineas_fbm', 'tarifa_entrante', 'tarifa_almacenamiento', 'tarifa_suscripcion', 'devueltas_vendibles', 'devueltas_inservibles', 'iva_amazon'] as const
/** La fila del resumen sin las columnas de migraciones que aún no estén lanzadas (`m354` por defecto: se mira la base una vez) */
const filaDia = <T extends Record<string, unknown>>(f: T, envio: boolean, m354 = hay354?.valor ?? false, m361 = hay361?.valor ?? false, m362 = hay362?.valor ?? false, m369 = hay369?.valor ?? false, m392 = hay392?.valor ?? false): Record<string, unknown> => {
  if (envio && m354 && m361 && m362 && m369 && m392) return f
  const copia: Record<string, unknown> = { ...f }
  if (!m392) for (const k of SIN_392_DIA) delete copia[k]
  if (!envio) for (const k of SIN_ENVIO_DIA) delete copia[k]
  if (!m354) for (const k of SIN_354_DIA) delete copia[k]
  if (!m361) for (const k of SIN_361_DIA) delete copia[k]
  if (!m362) for (const k of SIN_362_DIA) delete copia[k]
  if (!m369) for (const k of SIN_369_DIA) delete copia[k]
  return copia
}
const sinIva354 = <T extends { iva?: number; iva_retenido?: number }>(m: T, m354: boolean, m362 = hay362?.valor ?? false) => {
  const { iva: _iva, iva_retenido: _ret, ...resto } = m
  return { ...resto, ...(m354 && _iva !== undefined ? { iva: _iva } : {}), ...(m362 && _ret !== undefined ? { iva_retenido: _ret } : {}) }
}

function mensajeDe(e: unknown): string {
  if (e instanceof AmazonApiError) return e.humanMessage.slice(0, 280)
  if (e instanceof AdsError) return e.message.slice(0, 280)
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message).slice(0, 280)
  return String(e).slice(0, 280)
}

async function guardar(service: Servicio, id: string, cambios: Record<string, unknown>) {
  const { error } = await service.from('ventas_cuentas').update({ ...cambios, updated_at: new Date().toISOString() }).eq('connection_id', id)
  if (error) throw error
}

async function enTrozos<T>(filas: T[], f: (trozo: T[]) => PromiseLike<{ error: unknown }>) {
  for (let i = 0; i < filas.length; i += TROZO) {
    const { error } = await f(filas.slice(i, i + TROZO))
    if (error) throw error
  }
}

export async function pasadaVentas(presupuestoMs: number): Promise<ResultadoPasadaVentas> {
  const service = createServiceClient()
  const arranque = Date.now()
  const salida: ResultadoPasadaVentas = { cuentas: 0, hechos: [], avisos: [] }
  const { data, error } = await service.from('ventas_cuentas').select('*').eq('activa', true)
  if (error) {
    if (/ventas_cuentas/.test(error.message ?? '') || error.code === '42P01' || error.code === 'PGRST205') return { ...salida, sinTabla: true }
    throw error
  }
  const cuentas = (data ?? []) as Cuenta[]
  salida.cuentas = cuentas.length
  const { porEuro } = await tiposDeCambio()

  for (const c of cuentas) {
    if (Date.now() - arranque > presupuestoMs) {
      salida.avisos.push('sin tiempo: quedan cuentas para la próxima pasada')
      break
    }
    const quedan = () => presupuestoMs - (Date.now() - arranque)
    try {
      const resuelta = await connectionCredentials(c.connection_id)
      if (!resuelta) continue
      const { credentials: creds, connection } = resuelta
      const mercado = connection.default_marketplace_id ?? connection.marketplace_ids?.[0] ?? 'A1RKKUPIHCS9HS'
      let cambio = false
      const errores: string[] = []

      // 1 · Pedidos
      try {
        const r = await pasoPedidos(service, c, creds, mercado, porEuro)
        if (r) {
          salida.hechos.push(`${connection.name}: ${r}`)
          cambio ||= r.startsWith('recogido')
        }
      } catch (e) {
        errores.push(`pedidos: ${mensajeDe(e)}`)
        await guardar(service, c.connection_id, { pedidos_informe_id: null }).catch(() => undefined)
      }

      // 2 · Dinero
      if (quedan() > 25_000) {
        try {
          const r = await pasoDinero(service, c, creds, mercado, porEuro, quedan() - 15_000)
          if (r) {
            salida.hechos.push(`${connection.name}: ${r}`)
            cambio = true
            // 2b · Lo que Amazon aún no ha liberado (cobros a entrega + 7 días): tarifas reales y reembolsos de los últimos días, al mismo ritmo que el dinero
            if (quedan() > 25_000) {
              try {
                const d = await pasoDiferidos(service, c, creds, mercado, porEuro, quedan() - 15_000)
                if (d) salida.hechos.push(`${connection.name}: ${d}`)
              } catch (e) {
                // Una cuenta sin el permiso de finanzas nuevo (403) se queda como antes, con lo liberado: no es un fallo que haya que enseñar cada hora
                if (!(e instanceof AmazonApiError && e.httpStatus === 403)) errores.push(`diferidos: ${mensajeDe(e)}`)
              }
            }
          }
        } catch (e) {
          errores.push(`dinero: ${mensajeDe(e)}`)
        }
      }

      // 3 · Publicidad
      if (quedan() > 15_000) {
        try {
          const r = await pasoPublicidad(service, c, porEuro)
          if (r) {
            salida.hechos.push(`${connection.name}: ${r}`)
            cambio ||= r.includes('recogid')
          }
        } catch (e) {
          errores.push(`publicidad: ${mensajeDe(e)}`)
        }
      }

      // 3b · Las devoluciones de FBA (los motivos de los reembolsos), cada 6 horas
      if (quedan() > 20_000) {
        try {
          const r = await pasoDevoluciones(service, c, creds, mercado)
          if (r) salida.hechos.push(`${connection.name}: ${r}`)
        } catch (e) {
          errores.push(`devoluciones: ${mensajeDe(e)}`)
          await guardar(service, c.connection_id, { devoluciones_informe_id: null }).catch(() => undefined)
        }
      }

      // 3c · Los pagos de Amazon (las liquidaciones) para el flujo de caja, cada 6 horas. Sin la migración 352 no hay columna y no se hace nada
      if (quedan() > 20_000 && 'pagos_leido_at' in c) {
        const leido = (c as unknown as { pagos_leido_at: string | null }).pagos_leido_at
        if (!leido || Date.now() - Date.parse(leido) > 6 * 3_600_000) {
          try {
            const n = await leerPagosDeAmazon(c.connection_id, creds)
            salida.hechos.push(`${connection.name}: ${n} liquidaciones`)
          } catch (e) {
            errores.push(`pagos: ${mensajeDe(e)}`)
          }
        }
      }

      // 5 · El historial (2 años hacia atrás), solo cuando lo del día ya está al día: no le quita cupo a lo de hoy
      const alDia = c.pedidos_leido_hasta && Date.parse(c.pedidos_leido_hasta) > Date.now() - 2 * 3_600_000 && c.finanzas_leido_hasta && Date.parse(c.finanzas_leido_hasta) > Date.now() - 3 * 3_600_000
      if (alDia && quedan() > 40_000) {
        try {
          const r = await pasoHistorial(service, c, creds, mercado, porEuro, quedan() - 15_000)
          if (r) salida.hechos.push(`${connection.name}: ${r}`)
        } catch (e) {
          errores.push(`historial: ${mensajeDe(e)}`)
          await guardar(service, c.connection_id, { historico_informe_id: null }).catch(() => undefined)
        }
      }

      // 4 · El resumen (y la poda)
      if (cambio || !c.resumen_at) {
        const n = await rehacerResumen(service, c.connection_id)
        salida.hechos.push(`${connection.name}: resumen de ${n} filas`)
        await guardar(service, c.connection_id, { resumen_at: new Date().toISOString() })
      }
      await guardar(service, c.connection_id, { ultimo_error: errores.length ? errores.join(' · ').slice(0, 500) : null })
      if (errores.length) salida.avisos.push(`${connection.name}: ${errores.join(' · ')}`)
    } catch (e) {
      salida.avisos.push(`${c.connection_id}: ${mensajeDe(e)}`)
      await guardar(service, c.connection_id, { ultimo_error: mensajeDe(e) }).catch(() => undefined)
    }
  }
  return salida
}

/* ------------------------------------------------------------------ */
/* 1 · Pedidos                                                         */
/* ------------------------------------------------------------------ */

async function pasoPedidos(service: Servicio, c: Cuenta, creds: Parameters<typeof consultarInforme>[0], mercado: string, porEuro: Record<string, number>): Promise<string | null> {
  const ahora = new Date()
  if (c.pedidos_informe_id && c.pedidos_informe_desde && c.pedidos_informe_hasta) {
    const est = await consultarInforme(creds, c.pedidos_informe_id)
    if (est.estado === 'IN_QUEUE' || est.estado === 'IN_PROGRESS') {
      if (c.pedidos_pedido_at && ahora.getTime() - Date.parse(c.pedidos_pedido_at) > 45 * MIN) await guardar(service, c.connection_id, { pedidos_informe_id: null })
      return null
    }
    if (est.estado === 'FATAL') {
      await guardar(service, c.connection_id, { pedidos_informe_id: null })
      throw new Error('Amazon no ha podido generar el informe de pedidos')
    }
    const leidas = est.estado === 'DONE' && est.documentId ? parsearPedidosVentas((await descargarInforme(creds, est.documentId)).texto, mercado, porEuro) : { lineas: [], canceladas: 0, descartadas: 0, otrosCanales: 0 }
    const desde = c.pedidos_informe_desde
    const hasta = c.pedidos_informe_hasta
    // Lo que ya había en ese tramo: se conserva lo que vino de los movimientos de dinero (precio real y comisiones reales)
    // De 1.000 en 1.000: si el cron se para, el tramo puede pasar de 1.000 líneas y las que no entraban perdían sus comisiones reales
    const previas = await leerTodo<Record<string, unknown>>((d) =>
      service.from('ventas_lineas').select('pedido, sku, ventas, promo, tarifa_referral, tarifa_fba, otras_tarifas, tarifas_reales').eq('connection_id', c.connection_id).gte('fecha', desde).lt('fecha', hasta).order('pedido').order('sku').range(d, d + 999),
    )
    const previa = new Map(previas.map((p) => [`${p.pedido}|${p.sku}`, p]))
    const filas = leidas.lineas.map((l) => {
      const p = previa.get(`${l.pedido}|${l.sku}`)
      const reales = Boolean(p?.tarifas_reales)
      return {
        connection_id: c.connection_id,
        ...l,
        ventas: reales && p?.ventas != null ? Number(p.ventas) : l.ventas,
        promo: reales && p?.promo != null ? Number(p.promo) : l.promo,
        tarifa_referral: reales ? (p?.tarifa_referral as number | null) : null,
        tarifa_fba: reales ? (p?.tarifa_fba as number | null) : null,
        otras_tarifas: reales ? (p?.otras_tarifas as number | null) : null,
        tarifas_reales: reales,
      }
    })
    const envio = await conEnvio(service)
    const m361 = await con361(service)
    await enTrozos(
      envio && m361 ? filas : filas.map((f) => { const r: Record<string, unknown> = { ...f }; if (!envio) delete r.envio; if (!m361) delete r.pais_envio; return r }),
      (t) => service.from('ventas_lineas').upsert(t, { onConflict: 'connection_id,pedido,sku' }),
    )
    // Lo que ya no está en el informe (cancelado) se va
    const nuevas = new Set(filas.map((f) => `${f.pedido}|${f.sku}`))
    const sobran = [...previa.keys()].filter((k) => !nuevas.has(k))
    for (const k of sobran) {
      const [pedido, ...resto] = k.split('|')
      await service.from('ventas_lineas').delete().eq('connection_id', c.connection_id).eq('pedido', pedido).eq('sku', resto.join('|'))
    }
    const leidoHasta = !c.pedidos_leido_hasta || hasta > c.pedidos_leido_hasta ? hasta : c.pedidos_leido_hasta
    await guardar(service, c.connection_id, { pedidos_informe_id: null, pedidos_leido_hasta: leidoHasta, pedidos_leido_at: ahora.toISOString(), pedidos_leido_desde: c.pedidos_leido_hasta ? undefined : desde })
    const mercados = new Set(leidas.lineas.map((l) => l.marketplace_id)).size
    return `recogido el informe de pedidos: ${filas.length} líneas en ${mercados} países (${leidas.canceladas} canceladas fuera)`
  }

  // ¿Toca pedir otro? Al día, cada 10 minutos; mientras se trae lo de los primeros 62 días, en cuanto se recoge el anterior
  const alDia = c.pedidos_leido_hasta && Date.parse(c.pedidos_leido_hasta) > ahora.getTime() - 60 * MIN
  if (alDia && c.pedidos_leido_at && ahora.getTime() - Date.parse(c.pedidos_leido_at) < 10 * MIN) return null
  const desde = c.pedidos_leido_hasta ? new Date(Date.parse(c.pedidos_leido_hasta) - (alDia ? 2 * DIA_MS : 0)) : inicioDeLaVentana()
  const hasta = new Date(Math.min(ahora.getTime() - 3 * MIN, desde.getTime() + 31 * DIA_MS))
  const { data } = await spApiRequest<{ reportId?: string }>(creds, 'createReport', {
    method: 'POST',
    path: '/reports/2021-06-30/reports',
    body: { reportType: INFORME_PEDIDOS_VENTAS, marketplaceIds: [mercado], dataStartTime: desde.toISOString(), dataEndTime: hasta.toISOString() },
    repeatable: false,
    maxAttempts: 1,
  })
  if (!data.reportId) throw new Error('Amazon ha aceptado el informe de pedidos sin devolver su identificador')
  await guardar(service, c.connection_id, { pedidos_informe_id: data.reportId, pedidos_informe_desde: desde.toISOString(), pedidos_informe_hasta: hasta.toISOString(), pedidos_pedido_at: ahora.toISOString() })
  return `pedido el informe de pedidos (${desde.toISOString().slice(0, 10)} → ${hasta.toISOString().slice(0, 10)})`
}

/* ------------------------------------------------------------------ */
/* 2 · Dinero                                                          */
/* ------------------------------------------------------------------ */

async function pasoDinero(service: Servicio, c: Cuenta, creds: Parameters<typeof consultarInforme>[0], mercado: string, porEuro: Record<string, number>, presupuestoMs: number): Promise<string | null> {
  const ahora = Date.now()
  const alDia = c.finanzas_leido_hasta && Date.parse(c.finanzas_leido_hasta) > ahora - 2 * 60 * MIN
  if (alDia && c.finanzas_leido_at && ahora - Date.parse(c.finanzas_leido_at) < 60 * MIN) return null
  const desde = c.finanzas_leido_hasta ? new Date(Date.parse(c.finanzas_leido_hasta) - (alDia ? 3 * DIA_MS : 0)) : inicioDeLaVentana()
  // El dinero va DETRÁS de los pedidos: las comisiones reales se apuntan en su línea de pedido, y si la línea aún no está se contarían dos veces
  // (como tarifa suelta y como estimada al llegar el pedido)
  const pedidosHasta = c.pedidos_leido_hasta ? Date.parse(c.pedidos_leido_hasta) : 0
  const hasta = new Date(Math.min(ahora - 3 * MIN, desde.getTime() + 10 * DIA_MS, pedidosHasta))
  if (hasta.getTime() <= desde.getTime()) return null
  const arranque = Date.now()
  const tarifasSueltas: ReturnType<typeof leerDinero>['tarifas'] = []
  const movimientos: Movimiento[] = []
  // Las repeticiones de cada clave, compartidas entre páginas (dos movimientos idénticos en páginas distintas son #1 y #2)
  const vistas = new Map<string, number>()
  let siguiente: string | undefined
  let paginas = 0
  do {
    if (Date.now() - arranque > presupuestoMs) return null // Sin tiempo: el tramo entero se lee en la próxima pasada (releer no duplica)
    const { data } = await spApiRequest<{ payload?: { FinancialEvents?: Record<string, unknown>; NextToken?: string } }>(creds, 'listFinancialEvents', {
      method: 'GET',
      path: '/finances/v0/financialEvents',
      query: siguiente ? { NextToken: siguiente } : { MaxResultsPerPage: '100', PostedAfter: iso(desde), PostedBefore: iso(hasta) },
      maxAttempts: 4,
    })
    paginas++
    const leido = leerDinero(data?.payload?.FinancialEvents ?? {}, mercado, porEuro, { diaSinFecha: diaEnZona(hasta, zonaDeMercado(mercado)) ?? hasta.toISOString().slice(0, 10), vistas })
    tarifasSueltas.push(...leido.tarifas)
    movimientos.push(...leido.movimientos)
    siguiente = data?.payload?.NextToken
  } while (siguiente)
  const tarifas = juntarTarifas(tarifasSueltas)
  const m354 = await con354(service)
  const m362 = await con362(service)

  // Las comisiones reales, en su línea de pedido. Las de pedidos que ya no están guardados cuentan el día en que se cobran
  const pedidos = [...new Set(tarifas.map((t) => t.pedido))]
  const lineas = new Map<string, Record<string, unknown>>()
  for (let i = 0; i < pedidos.length; i += 150) {
    const { data, error } = await service.from('ventas_lineas').select('*').eq('connection_id', c.connection_id).in('pedido', pedidos.slice(i, i + 150))
    if (error) throw error
    for (const l of (data ?? []) as Array<Record<string, unknown>>) lineas.set(`${l.pedido}|${l.sku}`, l)
  }
  const actualizar: Array<Record<string, unknown>> = []
  for (const t0 of tarifas) {
    const l = lineas.get(`${t0.pedido}|${t0.sku}`)
    // Si esta tanda solo trae parte de los envíos del pedido, se lleva a toda la línea (no se pisa con lo de la última tanda)
    const t = l ? aLaLineaEntera(t0, Number(l.unidades)) : t0
    if (l) {
      actualizar.push({ ...l, ventas: t.cobrado > 0 ? t.cobrado : l.ventas, promo: t.cobrado > 0 ? t.promo : l.promo, tarifa_referral: t.referral, tarifa_fba: t.fba, otras_tarifas: t.otras, tarifas_reales: true, ...(m354 ? { iva_amazon: t.iva ?? null } : {}), ...(m362 ? { iva_retenido: t.ivaRetenido ?? null } : {}) })
    } else if (t.referral + t.fba + t.otras !== 0) {
      movimientos.push({ clave: `t|${t.pedido}|${t.sku}`, dia: t.dia, marketplace_id: t.marketplace_id, sku: t.sku, tipo: 'tarifa_pedido', unidades: 0, importe: Math.round((t.referral + t.fba + t.otras) * 100) / 100, extra: 0, extra_unidades: 0 })
    }
  }
  await enTrozos(actualizar, (t) => service.from('ventas_lineas').upsert(t, { onConflict: 'connection_id,pedido,sku' }))
  // Las tarifas sin fecha ya apuntadas en una lectura anterior (el tramo se relee 3 días) no se vuelven a apuntar con otro día
  const yaApuntadas = new Set<string>()
  if (movimientos.some((m) => firmaSinFecha(m.clave))) {
    const previas = await leerTodo<{ clave: string }>((d) => service.from('ventas_movimientos').select('clave').eq('connection_id', c.connection_id).like('clave', 's|%').gte('dia', new Date(desde.getTime() - 20 * DIA_MS).toISOString().slice(0, 10)).order('clave').range(d, d + 999))
    for (const p of previas) {
      const f = firmaSinFecha(p.clave)
      if (f) yaApuntadas.add(f)
    }
  }
  const nuevos = movimientos.filter((m) => {
    const f = firmaSinFecha(m.clave)
    return !f || !yaApuntadas.has(f)
  })
  const unicos = [...new Map(nuevos.map((m) => [m.clave, { connection_id: c.connection_id, ...sinIva354(m, m354, m362) }])).values()]
  await enTrozos(unicos, (t) => service.from('ventas_movimientos').upsert(t, { onConflict: 'connection_id,clave' }))
  await guardar(service, c.connection_id, { finanzas_leido_hasta: hasta.toISOString(), finanzas_leido_at: new Date().toISOString(), finanzas_leido_desde: c.finanzas_leido_hasta ? undefined : desde.toISOString() })
  return `dinero ${desde.toISOString().slice(0, 10)} → ${hasta.toISOString().slice(0, 10)}: ${paginas} páginas, ${actualizar.length} pedidos con comisión real, ${unicos.length} movimientos`
}

/* ------------------------------------------------------------------ */
/* 2b · Lo diferido (Finances 2024-06-19)                              */
/* ------------------------------------------------------------------ */

/**
 * LO QUE AMAZON AÚN NO HA LIBERADO (ver leerDiferidos en lectura.ts). Lee las transacciones DIFERIDAS de los últimos 45 días y:
 *   · pone sus tarifas REALES en las líneas que aún las tenían estimadas (lo liberado manda: una línea ya con las de la v0 no se toca);
 *   · cambia los reembolsos provisionales (`d|r|…`) por los de ahora: los que Amazon ya ha liberado dejan de estar y llegan por la v0.
 * No guarda nada si la lectura no termina (se reintenta en la próxima pasada).
 */
async function pasoDiferidos(service: Servicio, c: Cuenta, creds: Parameters<typeof consultarInforme>[0], mercado: string, porEuro: Record<string, number>, presupuestoMs: number): Promise<string | null> {
  const arranque = Date.now()
  const desde = new Date(Date.now() - 45 * DIA_MS)
  const transacciones: unknown[] = []
  let siguiente: string | undefined
  let paginas = 0
  do {
    if (Date.now() - arranque > presupuestoMs) return null
    const { data } = await spApiRequest<{ payload?: { transactions?: unknown[]; nextToken?: string } }>(creds, 'listTransactions', {
      method: 'GET',
      path: '/finances/2024-06-19/transactions',
      query: siguiente ? { nextToken: siguiente } : { postedAfter: iso(desde), transactionStatus: 'DEFERRED' },
      maxAttempts: 3,
    })
    transacciones.push(...(data?.payload?.transactions ?? []))
    siguiente = data?.payload?.nextToken
    paginas++
  } while (siguiente && paginas < 100)
  const { tarifas: sueltas, reembolsos } = leerDiferidos(transacciones, mercado, porEuro)
  const tarifas = juntarTarifas(sueltas)
  const m354 = await con354(service)
  const m362 = await con362(service)

  const pedidos = [...new Set(tarifas.map((t) => t.pedido))]
  const lineas = new Map<string, Record<string, unknown>>()
  for (let i = 0; i < pedidos.length; i += 150) {
    const { data, error } = await service.from('ventas_lineas').select('*').eq('connection_id', c.connection_id).in('pedido', pedidos.slice(i, i + 150))
    if (error) throw error
    for (const l of (data ?? []) as Array<Record<string, unknown>>) lineas.set(`${l.pedido}|${l.sku}`, l)
  }
  const actualizar: Array<Record<string, unknown>> = []
  for (const t0 of tarifas) {
    const l = lineas.get(`${t0.pedido}|${t0.sku}`)
    if (!l || l.tarifas_reales === true) continue
    const t = aLaLineaEntera(t0, Number(l.unidades))
    actualizar.push({ ...l, ventas: t.cobrado > 0 ? t.cobrado : l.ventas, promo: t.cobrado > 0 ? t.promo : l.promo, tarifa_referral: t.referral, tarifa_fba: t.fba, otras_tarifas: t.otras, tarifas_reales: true, ...(m354 ? { iva_amazon: t.iva ?? null } : {}), ...(m362 ? { iva_retenido: t.ivaRetenido ?? null } : {}) })
  }
  await enTrozos(actualizar, (t) => service.from('ventas_lineas').upsert(t, { onConflict: 'connection_id,pedido,sku' }))

  const { error } = await service.from('ventas_movimientos').delete().eq('connection_id', c.connection_id).like('clave', 'd|%')
  if (error) throw error
  const filas = [...new Map(reembolsos.map((m) => [m.clave, { connection_id: c.connection_id, ...sinIva354(m, m354, m362) }])).values()]
  await enTrozos(filas, (t) => service.from('ventas_movimientos').upsert(t, { onConflict: 'connection_id,clave' }))
  return `diferidos: ${transacciones.length} transacciones, ${actualizar.length} pedidos con sus tarifas reales, ${filas.length} reembolsos sin liberar`
}

/* ------------------------------------------------------------------ */
/* 3 · Publicidad por producto                                         */
/* ------------------------------------------------------------------ */

const TIPO_PETICION = 'application/vnd.createasyncreportrequest.v3+json'

async function perfilesDeAds(service: Servicio, connectionId: string): Promise<Array<{ id: string; profileId: number; conexionAds: string; mercado: string; moneda: string | null }>> {
  const { data: con } = await service.from('amazon_connections').select('client_id').eq('id', connectionId).maybeSingle()
  const clientId = (con as { client_id?: string } | null)?.client_id
  if (!clientId) return []
  const { data: cli } = await service.from('amazon_clients').select('cliente_id').eq('id', clientId).maybeSingle()
  const clienteId = (cli as { cliente_id?: string } | null)?.cliente_id
  if (!clienteId) return []
  const { data, error } = await service.from('ads_profiles').select('id, profile_id, connection_id, pais, moneda, tipo').eq('cliente_id', clienteId)
  if (error) return []
  return ((data ?? []) as Array<{ id: string; profile_id: number; connection_id: string; pais: string | null; moneda: string | null; tipo: string | null }>)
    .filter((p) => p.pais && MERCADO_DE_PAIS[p.pais.toUpperCase()] && (p.tipo ?? 'seller') !== 'agency')
    .map((p) => ({ id: p.id, profileId: Number(p.profile_id), conexionAds: p.connection_id, mercado: MERCADO_DE_PAIS[(p.pais as string).toUpperCase()], moneda: p.moneda }))
}

async function pedirInformeAds(conexionAds: string, profileId: number, desde: string, hasta: string): Promise<string> {
  try {
    const r = await llamarAds<{ reportId?: string }>(conexionAds, '/reporting/reports', {
      perfilId: profileId,
      metodo: 'POST',
      cabeceras: { Accept: TIPO_PETICION, 'Content-Type': TIPO_PETICION },
      cuerpo: {
        name: `ventas producto ${desde} ${hasta}`,
        startDate: desde,
        endDate: hasta,
        configuration: {
          adProduct: 'SPONSORED_PRODUCTS',
          groupBy: ['advertiser'],
          columns: ['date', 'advertisedSku', 'advertisedAsin', 'cost', 'sales1d', 'unitsSoldClicks1d'],
          reportTypeId: 'spAdvertisedProduct',
          timeUnit: 'DAILY',
          format: 'GZIP_JSON',
        },
      },
    })
    if (!r.reportId) throw new AdsError('Amazon Ads ha aceptado el informe sin devolver su identificador.')
    return r.reportId
  } catch (e) {
    // 425 = «ese informe ya me lo has pedido»: trae el identificador del que existe
    if (e instanceof AdsError && (e.estado === 425 || /"425"/.test(e.cuerpo ?? ''))) {
      const ya = e.cuerpo?.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)
      if (ya) return ya[0]
    }
    throw e
  }
}

async function pasoPublicidad(service: Servicio, c: Cuenta, porEuro: Record<string, number>): Promise<string | null> {
  const ahora = Date.now()
  const pendientes = Array.isArray(c.ads_informes) ? c.ads_informes : []
  if (pendientes.length > 0) {
    const siguen: InformeAds[] = []
    let recogidos = 0
    let filas = 0
    for (const inf of pendientes) {
      const est = await llamarAds<{ status?: string; url?: string; failureReason?: string }>(inf.conexionAds, `/reporting/reports/${encodeURIComponent(inf.reportId)}`, { perfilId: inf.profileId })
      const estado = (est.status ?? 'PENDING').toUpperCase()
      if (estado === 'COMPLETED' && est.url) {
        const res = await fetch(est.url, { signal: AbortSignal.timeout(60_000) })
        if (!res.ok) throw new AdsError(`No se ha podido descargar el informe de publicidad (${res.status})`)
        const bruto = Buffer.from(await res.arrayBuffer())
        let texto: string
        try {
          texto = gunzipSync(bruto).toString('utf8')
        } catch {
          texto = bruto.toString('utf8')
        }
        const crudo = JSON.parse(texto) as Array<Record<string, unknown>>
        const movs = movimientosDePublicidad(Array.isArray(crudo) ? crudo : [], inf.mercado, inf.moneda, porEuro)
        // Se sustituye la publicidad de ese país en esos días (un SKU que dejó de anunciarse no se queda con el gasto de antes)
        const { error } = await service.from('ventas_movimientos').delete().eq('connection_id', c.connection_id).eq('tipo', 'publicidad').eq('marketplace_id', inf.mercado).gte('dia', inf.desde).lte('dia', inf.hasta)
        if (error) throw error
        await enTrozos(movs.map((m) => ({ connection_id: c.connection_id, ...m })), (t) => service.from('ventas_movimientos').upsert(t, { onConflict: 'connection_id,clave' }))
        recogidos++
        filas += movs.length
      } else if (estado === 'FAILED' || ahora - Date.parse(inf.pedidoAt) > 3 * 3_600_000) {
        // Perdido: se vuelve a pedir en la siguiente ronda
      } else siguen.push(inf)
    }
    const terminado = siguen.length === 0
    const hasta = pendientes.reduce((m, p) => (p.hasta > m ? p.hasta : m), c.ads_leido_hasta ?? '0000-00-00')
    await guardar(service, c.connection_id, { ads_informes: siguen, ...(terminado ? { ads_leido_hasta: hasta, ads_leido_at: new Date().toISOString() } : {}) })
    return recogidos ? `publicidad: ${recogidos} informes recogidos (${filas} filas)` : null
  }

  // ¿Toca pedir? Al día, cada 3 horas los 3 últimos días; la primera vez, 62 días en tramos de 31
  const hoy = hoyEn()
  const alDia = c.ads_leido_hasta && c.ads_leido_hasta >= desplazar(hoy, -1)
  if (alDia && c.ads_leido_at && ahora - Date.parse(c.ads_leido_at) < 3 * 3_600_000) return null
  // Sin publicidad leída nunca (o sin cuentas de Ads enlazadas): se vuelve a mirar si hay cuentas enlazadas cada 30 min, no en cada vuelta
  if (!c.ads_leido_hasta && c.ads_leido_at && ahora - Date.parse(c.ads_leido_at) < 30 * 60_000) return null
  const perfiles = await perfilesDeAds(service, c.connection_id)
  if (perfiles.length === 0) {
    // Sin cuentas de Ads enlazadas la publicidad NO se da por leída (se deja sin fecha): cuando se enlacen, la primera lectura trae sus 62 días. Antes se marcaba «leída hasta
    // hoy» y, al enlazarlas, solo entraban los 3 últimos días (Abril Store, 11 dic 2026: Ads enlazado el 10 dic y el Sellerboard sin publicidad de noviembre)
    await guardar(service, c.connection_id, { ads_leido_hasta: null, ads_leido_at: new Date().toISOString() })
    return null
  }
  const desde = c.ads_leido_hasta ? desplazar(c.ads_leido_hasta, alDia ? -3 : 0) : desplazar(hoy, -DIAS_VENTANA)
  const hasta = [desplazar(desde, 30), hoy].sort()[0]
  const nuevos: InformeAds[] = []
  for (const p of perfiles) {
    try {
      const reportId = await pedirInformeAds(p.conexionAds, p.profileId, desde, hasta)
      nuevos.push({ perfil: p.id, profileId: p.profileId, conexionAds: p.conexionAds, mercado: p.mercado, moneda: p.moneda, reportId, desde, hasta, pedidoAt: new Date().toISOString() })
    } catch {
      // Un país sin permiso o sin campañas no para a los demás
    }
  }
  if (nuevos.length === 0) {
    await guardar(service, c.connection_id, { ads_leido_hasta: hasta, ads_leido_at: new Date().toISOString() })
    return null
  }
  await guardar(service, c.connection_id, { ads_informes: nuevos })
  return `publicidad: pedidos ${nuevos.length} informes (${desde} → ${hasta})`
}

/* ------------------------------------------------------------------ */
/* 4 · El resumen                                                      */
/* ------------------------------------------------------------------ */

/** Junta las tarifas del MISMO pedido y SKU que llegan en varias páginas (un pedido enviado en dos envíos): antes se quedaba solo con el último
 *  y, si iban en el mismo lote, el upsert fallaba entero («cannot affect row a second time») */
function juntarTarifas(tarifas: ReturnType<typeof leerDinero>['tarifas']): ReturnType<typeof leerDinero>['tarifas'] {
  const juntas = new Map<string, ReturnType<typeof leerDinero>['tarifas'][number]>()
  const r2 = (n: number) => Math.round(n * 100) / 100
  for (const t of tarifas) {
    const k = `${t.pedido}|${t.sku}`
    const x = juntas.get(k)
    if (!x) juntas.set(k, { ...t })
    else {
      x.referral = r2(x.referral + t.referral)
      x.fba = r2(x.fba + t.fba)
      x.otras = r2(x.otras + t.otras)
      x.cobrado = r2(x.cobrado + t.cobrado)
      x.promo = r2(x.promo + t.promo)
      x.unidades += t.unidades
      // El IVA de Amazon y el que retiene también se suman (antes se quedaba el de la primera página)
      if (t.iva != null) x.iva = r2((x.iva ?? 0) + t.iva)
      if (t.ivaRetenido) x.ivaRetenido = r2((x.ivaRetenido ?? 0) + t.ivaRetenido)
      if (t.dia < x.dia) x.dia = t.dia
    }
  }
  return [...juntas.values()]
}

async function leerTodo<T>(consulta: (desde: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const filas: T[] = []
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await consulta(desde)
    if (error) throw error
    const trozo = (data ?? []) as T[]
    filas.push(...trozo)
    if (trozo.length < 1000) return filas
  }
}

/** Las devoluciones de FBA desde un día, por día (del mercado principal) y SKU: vendibles (vuelven al stock) o no */
async function devolucionesDelResumen(service: Servicio, connectionId: string, desde: string, hasta?: string): Promise<Array<{ dia: string; sku: string; unidades: number; vendible: boolean; mercado: string }>> {
  const { data: con } = await service.from('amazon_connections').select('default_marketplace_id, marketplace_ids').eq('id', connectionId).maybeSingle()
  const mercado = (con as { default_marketplace_id?: string | null; marketplace_ids?: string[] | null } | null)?.default_marketplace_id ?? (con as { marketplace_ids?: string[] | null } | null)?.marketplace_ids?.[0] ?? 'A1RKKUPIHCS9HS'
  const filas = await leerTodo<{ fecha: string; sku: string; unidades: number; disposicion: string | null }>((d) =>
    (hasta ? service.from('ventas_devoluciones').select('fecha, sku, unidades, disposicion').eq('connection_id', connectionId).gte('fecha', `${desde}T00:00:00Z`).lt('fecha', `${hasta}T00:00:00Z`) : service.from('ventas_devoluciones').select('fecha, sku, unidades, disposicion').eq('connection_id', connectionId).gte('fecha', `${desde}T00:00:00Z`)).order('fecha').order('pedido').order('sku').order('lpn').range(d, d + 999),
  ).catch(() => [])
  return filas.map((f) => ({ dia: diaEnZona(f.fecha, zonaDeMercado(mercado)) ?? f.fecha.slice(0, 10), sku: f.sku, unidades: Number(f.unidades) || 1, vendible: /^sellable$/i.test(String(f.disposicion ?? '').trim()), mercado }))
}

/**
 * Lo que Amazon dice que cobrará (su estimación de tarifas, la que usa el motor de Entrais) de los SKU con pedidos sin tarifas reales y sin ninguna
 * real en la ventana: sin esto se estimaban al 15 % aunque su categoría pague un 7 % (Entrais, 2 dic 2026: un QNAP «perdía» 9 € y ganaba 26).
 * Por `mercado|sku`, la última de cada uno (la tabla es de solo inserción). Si falla, sin estimaciones: el 15 % de siempre.
 */
export async function tarifasDeAmazon(service: Servicio, connectionId: string, lineas: ReadonlyArray<Pick<LineaGuardada, 'marketplace_id' | 'sku' | 'ventas' | 'tarifas_reales'>>): Promise<Map<string, TarifaDeAmazon>> {
  const conReales = new Set(lineas.filter((l) => l.tarifas_reales && l.ventas != null && l.ventas > 0).map((l) => `${l.marketplace_id}|${l.sku}`))
  const skus = [...new Set(lineas.filter((l) => !l.tarifas_reales && !conReales.has(`${l.marketplace_id}|${l.sku}`)).map((l) => l.sku))]
  const salida = new Map<string, TarifaDeAmazon>()
  if (!skus.length) return salida
  const desde = new Date(Date.now() - 45 * DIA_MS).toISOString()
  try {
    for (let i = 0; i < skus.length; i += 100) {
      const filas = await leerTodo<{ marketplace_id: string; sku: string; canal: string | null; precio_referencia: number | null; referral_fee: number | null; fba_fee: number | null }>((d) =>
        service.from('amazon_fees_estimados').select('marketplace_id, sku, canal, precio_referencia, referral_fee, fba_fee').eq('connection_id', connectionId).in('sku', skus.slice(i, i + 100)).gte('fecha', desde).order('fecha').order('id').range(d, d + 999),
      )
      for (const f of filas) {
        const k = `${f.marketplace_id}|${f.sku}`
        const referencia = Number(f.precio_referencia)
        const t = salida.get(k) ?? { pct: NaN, referencia: NaN, fba: null }
        // La comisión, del canal que tiene hoy el SKU (o del otro si no hay); la logística, del escenario FBA
        if (f.referral_fee != null && referencia > 0 && (f.canal === 'propio' || !(t.pct >= 0))) {
          t.pct = Number(f.referral_fee) / referencia
          t.referencia = referencia
        }
        if (f.canal === 'fba' && f.fba_fee != null) t.fba = Number(f.fba_fee)
        salida.set(k, t)
      }
    }
  } catch (e) {
    console.warn('[ventas] sin estimaciones de tarifas de Amazon:', e instanceof Error ? e.message : e)
    return new Map()
  }
  return salida
}

export async function rehacerResumen(service: Servicio, connectionId: string): Promise<number> {
  const hoy = hoyEn()
  const desde = desplazar(hoy, -DIAS_VENTANA)
  const envio = await conEnvio(service)
  const m354 = await con354(service)
  const m361 = await con361(service)
  const m362 = await con362(service)
  const [lineas, movimientos, devoluciones] = await Promise.all([
    leerTodo<LineaGuardada & { canal?: string | null }>((d) =>
      service.from('ventas_lineas').select(`pedido, sku, marketplace_id, dia, asin, unidades, ventas, promo, tarifa_referral, tarifa_fba, otras_tarifas, tarifas_reales, canal${envio ? ', envio' : ''}${m354 ? ', iva_amazon' : ''}${m361 ? ', pais_envio' : ''}${m362 ? ', iva_retenido' : ''}`).eq('connection_id', connectionId).gte('dia', desde).order('pedido').order('sku').range(d, d + 999),
    ),
    leerTodo<Movimiento>((d) =>
      service.from('ventas_movimientos').select(`clave, dia, marketplace_id, sku, tipo, unidades, importe, extra, extra_unidades${m354 ? ', iva' : ''}${m362 ? ', iva_retenido' : ''}`).eq('connection_id', connectionId).gte('dia', desde).order('clave').range(d, d + 999),
    ),
    // Las devoluciones de FBA (vendibles o no) para el coste de lo devuelto. Sin la tabla (migración 348) o sin la 354, ninguna
    m354 ? devolucionesDelResumen(service, connectionId, desde) : Promise.resolve([]),
  ])
  // Una tarifa suelta de un pedido que SÍ está entre las líneas no cuenta (ya está en su línea)
  const hayLinea = new Set(lineas.map((l) => `t|${l.pedido}|${l.sku}`))
  const estimadas = await tarifasDeAmazon(service, connectionId, lineas.map((l) => ({ marketplace_id: l.marketplace_id, sku: l.sku, ventas: l.ventas == null ? null : Number(l.ventas), tarifas_reales: l.tarifas_reales })))
  const filas = resumirDias(
    lineas.map(({ canal, ...l }) => ({ ...l, fbm: canal === 'fbm', envio: l.envio == null ? null : Number(l.envio), iva_amazon: l.iva_amazon == null ? null : Number(l.iva_amazon), iva_retenido: l.iva_retenido == null ? null : Number(l.iva_retenido), unidades: Number(l.unidades), ventas: l.ventas == null ? null : Number(l.ventas), promo: Number(l.promo), tarifa_referral: l.tarifa_referral == null ? null : Number(l.tarifa_referral), tarifa_fba: l.tarifa_fba == null ? null : Number(l.tarifa_fba), otras_tarifas: l.otras_tarifas == null ? null : Number(l.otras_tarifas) })),
    // Las comisiones de pedidos que no están entre las líneas (anteriores a la ventana) no cuentan aquí: las cuenta el historial con su pedido
    // Un reembolso diferido que Amazon ya ha liberado no cuenta dos veces (el provisional `d|r|…` se va en cuanto llega el de la v0)
    sinDiferidosLiberados(movimientos.filter((m) => m.tipo !== 'tarifa_pedido' && !hayLinea.has(m.clave))).map((m) => ({ ...m, importe: Number(m.importe), extra: Number(m.extra), unidades: Number(m.unidades), extra_unidades: Number(m.extra_unidades), iva: m.iva == null ? undefined : Number(m.iva), iva_retenido: m.iva_retenido == null ? undefined : Number(m.iva_retenido) })),
    devoluciones,
    estimadas,
  ).filter((f) => f.dia >= desde)
  const { error } = await service.from('ventas_dia').delete().eq('connection_id', connectionId).gte('dia', desde)
  if (error) throw error
  const m369 = await con369(service)
  const m392 = await con392(service)
  await enTrozos(filas.map((f) => filaDia({ connection_id: connectionId, ...f }, envio, m354, m361, m362, m369, m392)), (t) => service.from('ventas_dia').insert(t))
  // La poda: lo de detalle que ya no entra en la ventana (el resumen de esos días se queda)
  const corte = desplazar(hoy, -(DIAS_VENTANA + 5))
  await service.from('ventas_lineas').delete().eq('connection_id', connectionId).lt('dia', corte)
  await service.from('ventas_movimientos').delete().eq('connection_id', connectionId).lt('dia', corte)
  return filas.length
}

/* ------------------------------------------------------------------ */
/* 5 · El historial: 2 años hacia atrás, de 30 en 30 días              */
/* ------------------------------------------------------------------ */

export const DIAS_HISTORIAL = 730
// 28 días + un día de margen a cada lado = 30: el informe de pedidos no admite más
const TRAMO_HISTORIAL = 28

/**
 * Un tramo [desde, hasta) más antiguo que la ventana de 62 días: el informe de pedidos de esas fechas (se pide en una pasada y se recoge en otra) y el
 * dinero de esas fechas (y 15 días más, que es cuando Amazon cobra los pedidos de los últimos días del tramo). Se resume en memoria y se escriben SOLO
 * las filas de `ventas_dia` de esos días: nada de detalle. La publicidad sale de las facturas de Amazon (Amazon Ads no guarda tanto).
 */
async function pasoHistorial(service: Servicio, c: Cuenta, creds: Parameters<typeof consultarInforme>[0], mercado: string, porEuro: Record<string, number>, presupuestoMs: number): Promise<string | null> {
  // Sin la migración 345 las columnas no existen (select * no las trae): no se hace nada
  if (!('historico_hasta' in c)) return null
  const hoy = hoyEn()
  // Amazon guarda el dinero 730 días exactos: con dos de margen, y aunque el objetivo se fijara hace días (cada día que pasa, el límite avanza)
  const limite = desplazar(hoy, -(DIAS_HISTORIAL - 2))
  const objetivo = [c.historico_objetivo ?? limite, limite].sort().reverse()[0]
  const tope = c.historico_hasta ?? desplazar(hoy, -DIAS_VENTANA)
  if (tope <= objetivo) return null
  const ahora = new Date()

  if (!c.historico_informe_id) {
    const desde = [desplazar(tope, -TRAMO_HISTORIAL), objetivo].sort().reverse()[0]
    // Un día de margen por delante y por detrás: el día de cada pedido es el de su país, no el de UTC
    const { data } = await spApiRequest<{ reportId?: string }>(creds, 'createReport', {
      method: 'POST',
      path: '/reports/2021-06-30/reports',
      body: { reportType: INFORME_PEDIDOS_VENTAS, marketplaceIds: [mercado], dataStartTime: `${desplazar(desde, -1)}T00:00:00Z`, dataEndTime: `${desplazar(tope, 1)}T00:00:00Z` },
      repeatable: false,
      maxAttempts: 1,
    })
    if (!data.reportId) throw new Error('Amazon ha aceptado el informe de pedidos del historial sin devolver su identificador')
    await guardar(service, c.connection_id, { historico_objetivo: objetivo, historico_informe_id: data.reportId, historico_informe_desde: desde, historico_informe_hasta: tope, historico_pedido_at: ahora.toISOString() })
    return `historial: pedido el informe de ${desde} → ${tope}`
  }

  const desde = c.historico_informe_desde as string
  const hasta = c.historico_informe_hasta as string
  const est = await consultarInforme(creds, c.historico_informe_id)
  if (est.estado === 'IN_QUEUE' || est.estado === 'IN_PROGRESS') {
    if (c.historico_pedido_at && ahora.getTime() - Date.parse(c.historico_pedido_at) > 60 * MIN) await guardar(service, c.connection_id, { historico_informe_id: null })
    return null
  }
  if (est.estado === 'FATAL') {
    await guardar(service, c.connection_id, { historico_informe_id: null })
    throw new Error(`Amazon no ha podido generar el informe de pedidos del historial (${desde} → ${hasta})`)
  }
  const pedidos = est.estado === 'DONE' && est.documentId ? parsearPedidosVentas((await descargarInforme(creds, est.documentId)).texto, mercado, porEuro).lineas : []
  const dentro = (dia: string) => dia >= desde && dia < hasta

  // El dinero de esas fechas (hasta 15 días después: lo que Amazon cobra de los pedidos del final del tramo)
  const arranque = Date.now()
  const tarifasSueltas: ReturnType<typeof leerDinero>['tarifas'] = []
  const movimientos: Movimiento[] = []
  const finDinero = [desplazar(hasta, 15), hoy].sort()[0]
  const vistas = new Map<string, number>()
  // TRES VENTANAS: el tramo [desde, hasta) y sus márgenes (el día anterior y los 15 siguientes, solo para casar comisiones con pedidos). Las tarifas
  // SIN FECHA (almacenamiento, suscripción, retiradas…) cuentan solo en la del tramo, al último día: los márgenes se solapan con los tramos
  // vecinos y allí se contarían dos veces. Antes el historial las tiraba todas
  const mas = (a: string, b: string) => (a > b ? a : b)
  const menos = (a: string, b: string) => (a < b ? a : b)
  const ventanas = [
    { despues: mas(desplazar(desde, -1), limite), antes: menos(desde, hoy), sinFecha: false },
    { despues: mas(desde, limite), antes: menos(hasta, hoy), sinFecha: true },
    { despues: mas(hasta, limite), antes: finDinero, sinFecha: false },
  ].filter((v) => v.despues < v.antes)
  for (const v of ventanas) {
    let siguiente: string | undefined
    do {
      if (Date.now() - arranque > presupuestoMs) return null // Sin tiempo: el tramo entero se repite en la próxima pasada (el informe sigue ahí)
      const { data } = await spApiRequest<{ payload?: { FinancialEvents?: Record<string, unknown>; NextToken?: string } }>(creds, 'listFinancialEvents', {
        method: 'GET',
        path: '/finances/v0/financialEvents',
        query: siguiente ? { NextToken: siguiente } : { MaxResultsPerPage: '100', PostedAfter: `${v.despues}T00:00:00Z`, PostedBefore: `${v.antes}T00:00:00Z` },
        maxAttempts: 4,
      })
      const leido = leerDinero(data?.payload?.FinancialEvents ?? {}, mercado, porEuro, { publicidadFacturada: true, vistas, ...(v.sinFecha ? { diaSinFecha: desplazar(v.antes, -1) } : {}) })
      tarifasSueltas.push(...leido.tarifas)
      movimientos.push(...leido.movimientos)
      siguiente = data?.payload?.NextToken
    } while (siguiente)
  }
  const tarifas = juntarTarifas(tarifasSueltas)
  const m354Antes = await con354(service)

  // Las líneas con su precio y sus comisiones reales
  const porPedido = new Map(tarifas.map((t) => [`${t.pedido}|${t.sku}`, t]))
  const lineas: LineaGuardada[] = pedidos.filter((l) => dentro(l.dia)).map((l) => {
    const t0 = porPedido.get(`${l.pedido}|${l.sku}`)
    if (t0) porPedido.delete(`${l.pedido}|${l.sku}`)
    // Un pedido enviado en partes del que solo llega aquí parte del dinero: se lleva a toda la línea
    const t = t0 ? aLaLineaEntera(t0, l.unidades) : undefined
    return { pedido: l.pedido, sku: l.sku, marketplace_id: l.marketplace_id, dia: l.dia, asin: l.asin, unidades: l.unidades, ventas: t && t.cobrado > 0 ? t.cobrado : l.ventas, promo: t && t.cobrado > 0 ? t.promo : l.promo, tarifa_referral: t ? t.referral : null, tarifa_fba: t ? t.fba : null, otras_tarifas: t ? t.otras : null, tarifas_reales: Boolean(t), fbm: l.canal === 'fbm', envio: l.envio, iva_amazon: t?.iva ?? null, pais_envio: l.pais_envio, iva_retenido: t?.ivaRetenido ?? null }
  })
  // Si el informe de pedidos no trae nada (Amazon lo cancela cuando no tiene datos de esas fechas), las ventas salen del propio dinero:
  // cada envío cobrado, el día en que Amazon lo apuntó, con lo que pagó el comprador y sus comisiones reales
  const porDinero = lineas.length === 0
  if (porDinero) {
    for (const t of porPedido.values()) {
      if (!dentro(t.dia) || t.cobrado <= 0) continue
      lineas.push({ pedido: t.pedido, sku: t.sku, marketplace_id: t.marketplace_id, dia: t.dia, asin: null, unidades: t.unidades || 1, ventas: t.cobrado, promo: t.promo, tarifa_referral: t.referral, tarifa_fba: t.fba, otras_tarifas: t.otras, tarifas_reales: true, iva_amazon: t.iva ?? null, iva_retenido: t.ivaRetenido ?? null })
    }
  }
  // Las comisiones de pedidos que no son de este tramo NO cuentan aquí: son de un tramo vecino, que las casa con su pedido (lee el dinero hasta 15 días después)
  const unicos = [...new Map(movimientos.filter((m) => dentro(m.dia)).map((m) => [m.clave, m])).values()]
  // Las devoluciones de FBA de esos días (vuelven vendibles o no): sin ellas el historial no recuperaba el coste de lo devuelto con «devoluciones
  // pendientes» (Abril Store, 14 dic 2026: septiembre sin los 56 € que Sellerboard sí cuenta). Un día de margen por la zona horaria
  const devoluciones = m354Antes ? (await devolucionesDelResumen(service, c.connection_id, desplazar(desde, -1), desplazar(hasta, 1))).filter((d) => dentro(d.dia)) : []
  const filas = resumirDias(lineas, unicos, devoluciones).filter((f) => dentro(f.dia))

  const { error } = await service.from('ventas_dia').delete().eq('connection_id', c.connection_id).gte('dia', desde).lt('dia', hasta)
  if (error) throw error
  const envio = await conEnvio(service)
  const m354 = await con354(service)
  const m361 = await con361(service)
  const m362 = await con362(service)
  const m369 = await con369(service)
  const m392 = await con392(service)
  await enTrozos(filas.map((f) => filaDia({ connection_id: c.connection_id, ...f }, envio, m354, m361, m362, m369, m392)), (t) => service.from('ventas_dia').insert(t))
  await guardar(service, c.connection_id, { historico_informe_id: null, historico_hasta: desde, historico_at: new Date().toISOString() })
  return `historial ${desde} → ${hasta}: ${lineas.length} líneas${porDinero ? ` sacadas del dinero (informe ${est.estado}, ${pedidos.length} pedidos)` : ''}, ${filas.length} filas`
}


/* ------------------------------------------------------------------ */
/* 3b · Devoluciones (los motivos de los reembolsos)                    */
/* ------------------------------------------------------------------ */

async function pasoDevoluciones(service: Servicio, c: Cuenta, creds: Parameters<typeof consultarInforme>[0], mercado: string): Promise<string | null> {
  // Sin la migración 348 las columnas no existen: no se hace nada
  if (!('devoluciones_leido_at' in c)) return null
  const ahora = Date.now()
  if (c.devoluciones_informe_id) {
    const est = await consultarInforme(creds, c.devoluciones_informe_id)
    if (est.estado === 'IN_QUEUE' || est.estado === 'IN_PROGRESS') {
      if (c.devoluciones_pedido_at && ahora - Date.parse(c.devoluciones_pedido_at) > 90 * MIN) await guardar(service, c.connection_id, { devoluciones_informe_id: null })
      return null
    }
    if (est.estado === 'FATAL') {
      await guardar(service, c.connection_id, { devoluciones_informe_id: null, devoluciones_leido_at: new Date().toISOString() })
      throw new Error('Amazon no ha podido generar el informe de devoluciones')
    }
    const filas = est.estado === 'DONE' && est.documentId ? parsearDevoluciones((await descargarInforme(creds, est.documentId)).texto) : []
    const unicas = [...new Map(filas.map((d) => [`${d.pedido}|${d.sku}|${d.fecha}|${d.lpn}`, d])).values()]
    await enTrozos(
      unicas.map((d) => ({ connection_id: c.connection_id, ...d })),
      (t) => service.from('ventas_devoluciones').upsert(t, { onConflict: 'connection_id,pedido,sku,fecha,lpn' }),
    )
    await guardar(service, c.connection_id, { devoluciones_informe_id: null, devoluciones_leido_at: new Date().toISOString() })
    return `recogidas ${unicas.length} devoluciones`
  }
  if (c.devoluciones_leido_at && ahora - Date.parse(c.devoluciones_leido_at) < 6 * 60 * MIN) return null
  // La primera vez, el último año; luego, los 2 últimos meses (Amazon actualiza el estado de las devoluciones)
  const desde = new Date(ahora - (c.devoluciones_leido_at ? 60 : 365) * DIA_MS)
  const { data } = await spApiRequest<{ reportId?: string }>(creds, 'createReport', {
    method: 'POST',
    path: '/reports/2021-06-30/reports',
    body: { reportType: INFORME_DEVOLUCIONES, marketplaceIds: [mercado], dataStartTime: iso(desde), dataEndTime: iso(new Date(ahora - 3 * MIN)) },
    repeatable: false,
    maxAttempts: 1,
  })
  if (!data.reportId) throw new Error('Amazon ha aceptado el informe de devoluciones sin devolver su identificador')
  await guardar(service, c.connection_id, { devoluciones_informe_id: data.reportId, devoluciones_pedido_at: new Date().toISOString() })
  return 'pedido el informe de devoluciones'
}


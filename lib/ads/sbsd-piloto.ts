/**
 * AMAZON ADS · EL AGENTE EN BRANDS Y DISPLAY. SOLO SERVIDOR. ESCRIBE EN LA CUENTA DEL CLIENTE.
 * ===========================================================================================================================================
 * Qué cambia y por qué: sbsd-piloto-calculo.ts (las mismas reglas que Products). Aquí: cuándo se pasa, qué se lee y cómo se escribe.
 *
 *   CUÁNDO  Desde el proceso ads-rendimiento, cada vez que entran datos nuevos de Brands y Display de una cuenta (cada ~3 horas). Solo si la cuenta está con el
 *           agente PPC ACTIVO (no en ensayo), sin la parada general, con un vigilar bueno reciente y sin la guarda de escritura (conexión rota o datos viejos):
 *           los mismos frenos que el agente de Products.
 *   QUÉ     30 días de datos que acaban `diasSinCerrar` antes de hoy (Brands atribuye a 14 días: con menos se decide sobre ventas que aún no han llegado), las
 *           pujas y estados EN VIVO de Amazon, la economía del producto (ACoS objetivo y precio de Productos), el stock y lo tocado en los últimos 3 días.
 *   CÓMO    Una llamada por cambio; cada una al log de cambios (origen «agente», con el motivo). Un fallo no para los demás, salvo uno de autorización.
 *
 * No hay propuestas en cola ni nada que espere a una persona (Raúl, 7 dic 2026): el agente decide y lo hace, y queda en el log.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { llamarAds } from './datos'
import { AdsError } from './oauth'
import { aislar } from './escritura'
import { anotarCambio, leerFicha, productosDeCuenta } from './cuenta'
import { leerModo } from './motor'
import { cvrsDeCuenta, leerUmbrales } from './umbrales-cuenta'
import { objetivosDesdeAcos } from './margen'
import { campanasSbSdEnVivo, conTipos, TIPOS_SB_KEYWORDS, TIPOS_SB_LISTA_TARGETS, TIPOS_SB_NEGATIVAS, type CampanaSbSd } from './sbsd-sincronizar'
import { estadoNormalizado, textoDeExpresionSd, tipoDeSegmentacion } from './sbsd-calculo'
import { deLista } from './sbsd-crear'
import { decidirPiloto, PEDIDOS_PARA_CVR, type AccionDelPiloto, type CampanaParaPiloto, type EconomiaDeProducto, type ObjetivoParaPiloto, type TerminoParaPiloto } from './sbsd-piloto-calculo'
import { pujaParaAmazon } from './agente/tipos'
import { leerConfigDelAgente, paradaGeneral } from './agente/estado-servidor'
import { leerGuardaDeEscritura, vigilarReciente } from './agente/aplicar-servidor'
import { leerStockPorAsin } from './agente/contexto-servidor'
import { eventoEn } from './agente/temporada-calculo'
import type { ConfigDelAgente } from './agente/tipos'
import type { CuentaParaSincronizar } from './sincronizar'

const MAX_CAMBIOS = 40
const DIAS_VENTANA = 30
const DIAS_SIN_TOCAR = 3
/** Por proceso: no más de una pasada cada 2 h por cuenta aunque entren datos antes */
const CADA_MS = 2 * 60 * 60_000
const ultimaPasada = new Map<string, number>()

const texto = (e: unknown) => (e instanceof Error ? e.message : String(e))
const dia = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const numero = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v && Number.isFinite(Number(v)) ? Number(v) : null)
const euros = (n: number) => n.toFixed(2).replace('.', ',')
const normal = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ')
/** Días hacia atrás en el log para no repetir una negativa que ya puso el agente (aunque Amazon tarde en listarla o no se pueda leer) */
const DIAS_NEGATIVAS_DEL_LOG = 120

export interface ResultadoDelPiloto {
  hecho: 'apagado' | 'pronto' | 'nada' | 'cambios' | 'error'
  cambios: number
  fallidos: number
  detalle: string
  /** Lo que no se ha podido leer (una lista en vivo que falla): sale en el registro del proceso para que no pase en silencio */
  avisos?: string[]
}

/* ------------------------------------------------------------------ */
/* Leer                                                                */
/* ------------------------------------------------------------------ */

async function todas<T>(consulta: (a: number, b: number) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>, max = 50_000): Promise<T[]> {
  const filas: T[] = []
  for (let a = 0; a < max; a += 1000) {
    const { data, error } = await consulta(a, a + 999)
    if (error) throw new Error(error.message)
    filas.push(...((data ?? []) as T[]))
    if (!data || data.length < 1000) break
  }
  return filas
}

interface ObjetivoEnVivo {
  campaignId: string
  adGroupId: string
  texto: string
  tipo: ObjetivoParaPiloto['tipo']
  estado: ObjetivoParaPiloto['estado']
  puja: number | null
  clase: 'sb-keyword' | 'sb-target' | 'sd-target'
}

interface EnVivo {
  objetivos: Map<string, ObjetivoEnVivo>
  negativas: Set<string>
  avisos: string[]
}

/** Las keywords, segmentaciones y negativas de una campaña, en vivo (pujas y estados de ahora) */
async function enVivo(c: CuentaParaSincronizar, campana: CampanaSbSd): Promise<EnVivo> {
  const salida: EnVivo = { objetivos: new Map(), negativas: new Set(), avisos: [] }
  const id = campana.campaignId
  if (campana.producto === 'sb') {
    const kws = await conTipos(TIPOS_SB_KEYWORDS, (accept) => llamarAds<unknown>(c.conexionId, `/sb/keywords?campaignIdFilter=${encodeURIComponent(id)}&count=1000`, { perfilId: c.profileId, cabeceras: { Accept: accept } }))
    for (const k of Array.isArray(kws) ? (kws as Array<Record<string, unknown>>) : []) {
      if (k.keywordId == null) continue
      salida.objetivos.set(String(k.keywordId), { campaignId: id, adGroupId: String(k.adGroupId ?? ''), texto: String(k.keywordText ?? ''), tipo: 'keyword', estado: estadoNormalizado(k.state), puja: numero(k.bid), clase: 'sb-keyword' })
    }
    try {
      let token: string | undefined
      for (let p = 0; p < 5; p++) {
        const r = await conTipos(TIPOS_SB_LISTA_TARGETS, (accept) =>
          llamarAds<{ targets?: Array<Record<string, unknown>>; nextToken?: string }>(c.conexionId, '/sb/targets/list', {
            perfilId: c.profileId,
            metodo: 'POST',
            cabeceras: { Accept: accept, 'Content-Type': 'application/json' },
            cuerpo: { filters: [{ filterType: 'CAMPAIGN_ID', values: [Number(id)] }], maxResults: 100, ...(token ? { nextToken: token } : {}) },
          })
        )
        for (const t of r.targets ?? []) {
          if (t.targetId == null) continue
          const expr = (t.expressions ?? t.resolvedExpressions ?? []) as Array<{ type?: string; value?: string }>
          const textoT = expr.map((x) => `${x.type === 'asinSameAs' ? '' : `${x.type ?? ''} `}${x.value ?? ''}`.trim()).join(' · ')
          const tipo = expr.some((x) => /category/i.test(String(x.type))) ? 'categoria' : 'producto'
          salida.objetivos.set(String(t.targetId), { campaignId: id, adGroupId: String(t.adGroupId ?? ''), texto: textoT, tipo, estado: estadoNormalizado(t.state), puja: numero(t.bid), clase: 'sb-target' })
        }
        token = r.nextToken
        if (!token) break
      }
    } catch (e) {
      salida.avisos.push(`segmentaciones de «${campana.nombre}»: ${texto(e).slice(0, 100)}`)
    }
    try {
      const neg = await conTipos(TIPOS_SB_NEGATIVAS, (accept) =>
        llamarAds<unknown>(c.conexionId, `/sb/negativeKeywords?campaignIdFilter=${encodeURIComponent(id)}&count=1000`, { perfilId: c.profileId, cabeceras: { Accept: accept } })
      )
      if (!Array.isArray(neg)) throw new Error(`respuesta inesperada de las negativas: ${JSON.stringify(neg).slice(0, 120)}`)
      for (const n of neg as Array<Record<string, unknown>>) {
        if (estadoNormalizado(n.state) === 'ARCHIVED') continue
        salida.negativas.add(`${id}|${normal(String(n.keywordText ?? ''))}`)
      }
    } catch (e) {
      // Sin saber qué negativas hay, en esta campaña no se niega nada (podría duplicarse)
      salida.negativas.add(`${id}|*`)
      salida.avisos.push(`negativas de «${campana.nombre}»: ${texto(e).slice(0, 100)}`)
    }
    return salida
  }
  const r = await llamarAds<unknown>(c.conexionId, `/sd/targets?campaignIdFilter=${encodeURIComponent(id)}&count=1000`, { perfilId: c.profileId, cabeceras: { Accept: 'application/json' } })
  for (const t of Array.isArray(r) ? (r as Array<Record<string, unknown>>) : []) {
    if (t.targetId == null) continue
    const expr = t.resolvedExpression ?? t.expression ?? ''
    salida.objetivos.set(String(t.targetId), { campaignId: id, adGroupId: String(t.adGroupId ?? ''), texto: textoDeExpresionSd(expr), tipo: tipoDeSegmentacion({ expresion: JSON.stringify(expr) }), estado: estadoNormalizado(t.state), puja: numero(t.bid), clase: 'sd-target' })
  }
  return salida
}

/* ------------------------------------------------------------------ */
/* Escribir                                                            */
/* ------------------------------------------------------------------ */

const JSON_V3 = { Accept: 'application/json', 'Content-Type': 'application/json' }
const T_SB_CAMPANA = 'application/vnd.sbcampaignresource.v4+json'

async function cambiarObjetivo(c: CuentaParaSincronizar, clase: 'sb-keyword' | 'sb-target' | 'sd-target', a: { objetivoId: string; adGroupId: string; campaignId: string }, cambio: { bid: number } | { state: 'paused' }): Promise<void> {
  if (clase === 'sb-keyword') {
    const res = await llamarAds<unknown>(c.conexionId, '/sb/keywords', {
      perfilId: c.profileId,
      metodo: 'PUT',
      cabeceras: { Accept: 'application/vnd.sbkeywordresponse.v3+json', 'Content-Type': 'application/json' },
      cuerpo: [{ keywordId: Number(a.objetivoId), adGroupId: Number(a.adGroupId), campaignId: Number(a.campaignId), ...cambio }],
    })
    deLista(res, 'keywordId')
    return
  }
  if (clase === 'sb-target') {
    const res = await llamarAds<Record<string, unknown>>(c.conexionId, '/sb/targets', {
      perfilId: c.profileId,
      metodo: 'PUT',
      cabeceras: { Accept: 'application/vnd.updatetargetsresponse.v3+json', 'Content-Type': 'application/json' },
      cuerpo: { targets: [{ targetId: Number(a.objetivoId), adGroupId: Number(a.adGroupId), campaignId: Number(a.campaignId), ...cambio }] },
    })
    const mal = (res?.updateTargetErrorResults ?? []) as Array<Record<string, unknown>>
    if (mal.length > 0 || !((res?.updateTargetSuccessResults ?? []) as unknown[]).length) throw new AdsError(`Amazon no ha cambiado la segmentación: ${JSON.stringify(mal[0] ?? res).slice(0, 300)}`, { estado: 207, cuerpo: JSON.stringify(res).slice(0, 600) })
    return
  }
  const res = await llamarAds<unknown>(c.conexionId, '/sd/targets', { perfilId: c.profileId, metodo: 'PUT', cabeceras: JSON_V3, cuerpo: [{ targetId: Number(a.objetivoId), ...cambio }] })
  deLista(res, 'targetId')
}

async function cambiarPresupuesto(c: CuentaParaSincronizar, producto: 'sb' | 'sd', campaignId: string, presupuesto: number): Promise<void> {
  if (producto === 'sb') {
    const res = await llamarAds<unknown>(c.conexionId, '/sb/v4/campaigns', { perfilId: c.profileId, metodo: 'PUT', cabeceras: { Accept: T_SB_CAMPANA, 'Content-Type': T_SB_CAMPANA }, cuerpo: { campaigns: [{ campaignId, budget: presupuesto }] } })
    aislar(res, 'campaigns')
    return
  }
  const res = await llamarAds<unknown>(c.conexionId, '/sd/campaigns', { perfilId: c.profileId, metodo: 'PUT', cabeceras: JSON_V3, cuerpo: [{ campaignId: Number(campaignId), budget: presupuesto }] })
  deLista(res, 'campaignId')
}

async function negativizar(c: CuentaParaSincronizar, a: { campaignId: string; adGroupId: string; termino: string }): Promise<string> {
  const res = await llamarAds<unknown>(c.conexionId, '/sb/negativeKeywords', {
    perfilId: c.profileId,
    metodo: 'POST',
    cabeceras: { Accept: 'application/vnd.sbkeywordresponse.v3+json', 'Content-Type': 'application/json' },
    cuerpo: [{ campaignId: Number(a.campaignId), adGroupId: Number(a.adGroupId), keywordText: a.termino, matchType: 'negativeExact' }],
  })
  return deLista(res, 'keywordId')
}

/* ------------------------------------------------------------------ */
/* La pasada                                                           */
/* ------------------------------------------------------------------ */

/** ¿Puede escribir el agente en esta cuenta ahora? Los mismos frenos que el de Products. null = sí; si no, por qué */
async function frenos(c: CuentaParaSincronizar, ahora: number): Promise<{ no: string } | { config: ConfigDelAgente }> {
  const config = await leerConfigDelAgente(c.id)
  if (!config || config.estado !== 'activo') return { no: 'el agente no está activo en esta cuenta' }
  if ((await leerModo(c.id)) !== 'agente') return { no: 'la cuenta no está en modo agente' }
  const parada = await paradaGeneral()
  if (parada.parado) return { no: `parada general${parada.motivo ? ` (${parada.motivo})` : ''}` }
  if (!vigilarReciente(config.vigilarOkAt, ahora)) return { no: 'sin un vigilar bueno reciente' }
  const g = await leerGuardaDeEscritura(c, ahora)
  if ('no' in g) return { no: `guarda de escritura: ${g.motivo}` }
  return { config }
}

/** Fecha de hoy en Madrid (YYYY-MM-DD): el mes del ritmo y los eventos de temporada van por día local */
const hoyMadrid = (ahora: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ahora))

/**
 * Una pasada del agente en Brands y Display de una cuenta. Nunca lanza: devuelve lo hecho. `forzar` se salta el «no más de una cada 2 h» (no los frenos).
 */
export async function pilotarSbSd(c: CuentaParaSincronizar, opciones: { forzar?: boolean } = {}): Promise<ResultadoDelPiloto> {
  const ahora = Date.now()
  if (!opciones.forzar && ahora - (ultimaPasada.get(c.id) ?? 0) < CADA_MS) return { hecho: 'pronto', cambios: 0, fallidos: 0, detalle: 'pasó hace menos de 2 h' }
  try {
    const freno = await frenos(c, ahora)
    if ('no' in freno) return { hecho: 'apagado', cambios: 0, fallidos: 0, detalle: freno.no }
    const config = freno.config
    ultimaPasada.set(c.id, ahora)

    // ---- las campañas en vivo (estado y presupuesto de ahora) ----
    const vivo = await campanasSbSdEnVivo(c.conexionId, c.profileId)
    const activas = vivo.campanas.filter((x) => x.estado === 'ENABLED')
    if (activas.length === 0) return { hecho: 'nada', cambios: 0, fallidos: 0, detalle: vivo.avisos.join(' · ') || 'sin campañas activas de Brands ni Display' }
    const ids = activas.map((x) => x.campaignId)

    // ---- lo guardado ----
    const s = createServiceClient()
    const [ficha, { umbrales }, productos, stock] = await Promise.all([leerFicha(c.id), leerUmbrales(c.id), productosDeCuenta(c.id), leerStockPorAsin(c.id).catch(() => ({ ok: false, error: null, porAsin: new Map() }))])
    const hasta = dia(ahora - umbrales.diasSinCerrar * 86_400_000)
    const desde = dia(ahora - (umbrales.diasSinCerrar + DIAS_VENTANA - 1) * 86_400_000)
    const desde7 = dia(ahora - 7 * 86_400_000)
    const ayer = dia(ahora - 86_400_000)
    const [objs, terms, dias, log, negLog, posturas, perfil] = await Promise.all([
      todas<Record<string, unknown>>((a, b) => s.from('ads_sbsd_objetivos_diario').select('objetivo_id, campaign_id, ad_group_id, texto, tipo, impresiones, clics, gasto, ventas, pedidos').eq('perfil_id', c.id).in('campaign_id', ids).gte('fecha', desde).lte('fecha', hasta).range(a, b)),
      todas<Record<string, unknown>>((a, b) => s.from('ads_sbsd_terminos_diario').select('campaign_id, ad_group_id, termino, clics, gasto, ventas, pedidos').eq('perfil_id', c.id).in('campaign_id', ids).gte('fecha', desde).lte('fecha', hasta).range(a, b)),
      todas<Record<string, unknown>>((a, b) => s.from('ads_sbsd_diario').select('campaign_id, fecha, gasto, ventas').eq('perfil_id', c.id).in('campaign_id', ids).gte('fecha', desde7).lte('fecha', ayer).range(a, b)),
      todas<Record<string, unknown>>((a, b) => s.from('ads_cambios_log').select('campaign_id, entidad_id, campo').eq('perfil_id', c.id).in('campaign_id', ids).gte('creado_at', new Date(ahora - DIAS_SIN_TOCAR * 86_400_000).toISOString()).range(a, b), 5000),
      // Las negativas que ya puso (el agente o una persona) en estas campañas: nunca se repiten, aunque la lista en vivo no las traiga
      todas<Record<string, unknown>>((a, b) => s.from('ads_cambios_log').select('campaign_id, valor_nuevo').eq('perfil_id', c.id).in('campaign_id', ids).eq('entidad', 'negativa').eq('ok', true).gte('creado_at', new Date(ahora - DIAS_NEGATIVAS_DEL_LOG * 86_400_000).toISOString()).range(a, b), 5000),
      // La postura de cada producto (la que guarda el agente de Products): en «recortar» no se sube nada
      todas<Record<string, unknown>>((a, b) => s.from('ads_agente_posturas').select('asin, postura').eq('perfil_id', c.id).range(a, b), 5000),
      s.from('ads_profiles').select('pais').eq('id', c.id).maybeSingle(),
    ])

    // ---- en vivo, campaña a campaña ----
    const avisos = [...vivo.avisos]
    const clases = new Map<string, ObjetivoEnVivo>()
    const negativasYa = new Set<string>()
    for (const camp of activas) {
      try {
        const v = await enVivo(c, camp)
        for (const [id, o] of v.objetivos) clases.set(id, o)
        for (const n of v.negativas) negativasYa.add(n)
        avisos.push(...v.avisos)
      } catch (e) {
        if (e instanceof AdsError && e.esDeAutorizacion) throw e
        // Sin saber qué keywords y negativas tiene, en esta campaña no se niega nada (podría negar su propia keyword o repetir una negativa)
        negativasYa.add(`${camp.campaignId}|*`)
        avisos.push(`«${camp.nombre}»: ${texto(e).slice(0, 100)}`)
      }
    }

    for (const n of negLog) if (n.valor_nuevo) negativasYa.add(`${n.campaign_id}|${normal(String(n.valor_nuevo))}`)

    // ---- a la forma de las reglas ----
    const metricas = new Map<string, ObjetivoParaPiloto['metricas'] & { campaignId: string }>()
    for (const r of objs) {
      const id = String(r.objetivo_id)
      const x = metricas.get(id) ?? { campaignId: String(r.campaign_id), impresiones: 0, clics: 0, gasto: 0, ventas: 0, pedidos: 0 }
      x.impresiones += Number(r.impresiones) || 0
      x.clics += Number(r.clics) || 0
      x.gasto += Number(r.gasto) || 0
      x.ventas += Number(r.ventas) || 0
      x.pedidos += Number(r.pedidos) || 0
      metricas.set(id, x)
    }
    const campanaDe = new Map(activas.map((x) => [x.campaignId, x]))
    const objetivos: ObjetivoParaPiloto[] = []
    for (const [id, o] of clases) {
      const m = metricas.get(id)
      if (!m) continue
      const camp = campanaDe.get(m.campaignId)
      if (!camp) continue
      objetivos.push({ id, producto: camp.producto, campaignId: m.campaignId, adGroupId: o.adGroupId, tipo: o.tipo, texto: o.texto, puja: o.puja, estado: o.estado, metricas: m })
    }
    // Las campañas de Brands con negativas sin leer: '*' → ninguna negativa en esa campaña
    const terminos: TerminoParaPiloto[] = terms
      .filter((t) => !negativasYa.has(`${t.campaign_id}|*`))
      .map((t) => ({ campaignId: String(t.campaign_id), adGroupId: String(t.ad_group_id ?? ''), termino: String(t.termino ?? ''), clics: Number(t.clics) || 0, gasto: Number(t.gasto) || 0, ventas: Number(t.ventas) || 0, pedidos: Number(t.pedidos) || 0 }))

    const porDia = new Map<string, { gasto: number; ventas: number; dias: Set<string> }>()
    for (const d of dias) {
      const x = porDia.get(String(d.campaign_id)) ?? { gasto: 0, ventas: 0, dias: new Set<string>() }
      x.gasto += Number(d.gasto) || 0
      x.ventas += Number(d.ventas) || 0
      x.dias.add(String(d.fecha))
      porDia.set(String(d.campaign_id), x)
    }
    const campanas: CampanaParaPiloto[] = activas.map((x) => {
      const d = porDia.get(x.campaignId)
      return { campaignId: x.campaignId, nombre: x.nombre, producto: x.producto, estado: x.estado, presupuesto: x.presupuesto, gasto7: d?.gasto ?? 0, ventas7: d?.ventas ?? 0, diasConDatos: d?.dias.size ?? 0 }
    })

    // Los frenos de subida de la cuenta, los mismos que Products (aplicar-servidor.ts · cuentaDecide)
    const hoy = hoyMadrid(ahora)
    const frenosDeCuenta: string[] = []
    if (config.ritmo === 'recorte' && config.ritmoFecha && config.ritmoFecha.slice(0, 7) === hoy.slice(0, 7)) frenosDeCuenta.push('el mes va en «recorte» (por encima del techo)')
    const evento = perfil.data?.pais ? eventoEn(hoy, String(perfil.data.pais), config.eventosManuales) : null
    if (evento?.fase === 'posterior') frenosDeCuenta.push(`los datos tocan ${evento.nombre}`)
    if (!stock.ok) frenosDeCuenta.push('no he podido leer el stock')
    const recortar = new Set(posturas.filter((x) => x.postura === 'recortar').map((x) => String(x.asin).trim().toUpperCase()))

    const economia = new Map<string, EconomiaDeProducto>()
    const productoPorAsin = new Map<string, string>()
    for (const p of productos) {
      const asin = p.asin.trim().toUpperCase()
      productoPorAsin.set(asin, p.id)
      const o = objetivosDesdeAcos(p.precio, p.acosObjetivoPct, ficha.gastoSinVentaX)
      if (!o) continue
      const st = stock.porAsin.get(asin) as { stock: number | null } | undefined
      const noSubir = [...(recortar.has(asin) ? ['el producto está en «recortar»'] : []), ...frenosDeCuenta]
      economia.set(asin, { acosObjetivoPct: o.acosObjetivoPct, cpaObjetivo: o.cpaObjetivo, sinStock: stock.ok && st?.stock === 0, noSubir: noSubir.length > 0 ? `No subo: ${noSubir.join('; ')}` : null })
    }

    const tocados = new Set<string>()
    for (const l of log) {
      if (l.entidad_id) tocados.add(String(l.entidad_id))
      if (/presupuesto/i.test(String(l.campo ?? ''))) tocados.add(`campana:${l.campaign_id}`)
    }

    const keywordsDeCampana = new Map<string, Set<string>>()
    const anadirKeyword = (campaignId: string, t: string) => {
      if (!t) return
      const set = keywordsDeCampana.get(campaignId) ?? new Set<string>()
      set.add(t)
      keywordsDeCampana.set(campaignId, set)
    }
    for (const o of clases.values()) if (o.clase === 'sb-keyword' && o.estado !== 'ARCHIVED') anadirKeyword(o.campaignId, o.texto)
    // También las de los informes: si la lista en vivo no llega, un término igual a una keyword sigue protegido
    for (const r of objs) if (String(r.tipo ?? '') === 'keyword') anadirKeyword(String(r.campaign_id), String(r.texto ?? ''))

    // La conversión de cada campaña con TODAS sus filas de la ventana (también objetivos ya archivados), como en Products
    const conversion = new Map<string, { clics: number; pedidos: number }>()
    for (const r of objs) {
      const x = conversion.get(String(r.campaign_id)) ?? { clics: 0, pedidos: 0 }
      x.clics += Number(r.clics) || 0
      x.pedidos += Number(r.pedidos) || 0
      conversion.set(String(r.campaign_id), x)
    }
    // Si la campaña aún no tiene 3 pedidos: la del producto en Products, si no la de la cuenta, si no la de partida (cvrsDeCuenta, lo mismo que usa Products)
    const cvrs = await cvrsDeCuenta(c.id, umbrales.cvrPorDefectoPct).catch(() => null)
    const cvrDeCampana = new Map<string, number>()
    for (const camp of activas) {
      const propia = conversion.get(camp.campaignId)
      const asin = camp.nombre.split('|')[0]?.trim().toUpperCase() || null
      const cvr = propia && propia.pedidos >= PEDIDOS_PARA_CVR && propia.clics > 0 ? Math.min(0.6, Math.max(0.01, propia.pedidos / propia.clics)) : cvrs?.de(camp.campaignId, asin).cvr
      if (cvr) cvrDeCampana.set(camp.campaignId, cvr)
    }

    const decision = decidirPiloto({
      campanas,
      objetivos,
      terminos,
      economia,
      tocados,
      negativasYa,
      keywordsDeCampana,
      cvrDeCampana,
      muestraMinimaClics: ficha.muestraMinimaClics,
      subidaPresupuestoPct: ficha.subidaPresupuestoPct,
      umbrales,
      maxCambios: MAX_CAMBIOS,
    })
    if (decision.acciones.length === 0) {
      return { hecho: 'nada', cambios: 0, fallidos: 0, detalle: [`${objetivos.length} segmentaciones miradas, nada que cambiar`, ...decision.saltadas, ...avisos].join(' · ').slice(0, 600), avisos }
    }

    // ---- aplicar ----
    let cambios = 0
    let fallidos = 0
    for (const a of decision.acciones) {
      const ok = await aplicar(c, a, clases, productoPorAsin.get(a.asin) ?? null)
      if (ok === 'autorizacion') {
        fallidos += 1
        break
      }
      if (ok) cambios += 1
      else fallidos += 1
    }
    if (cambios > 0) console.log(`[ads] Brands y Display ${c.id}: el agente ha hecho ${cambios} cambio(s)${fallidos ? `, ${fallidos} fallido(s)` : ''}`)
    return {
      hecho: 'cambios',
      cambios,
      fallidos,
      detalle: [`${cambios} cambios${fallidos ? `, ${fallidos} fallidos` : ''}${decision.totalAntesDelTope > decision.acciones.length ? ` (${decision.totalAntesDelTope - decision.acciones.length} esperan a la pasada siguiente)` : ''}`, ...avisos].join(' · ').slice(0, 600),
      avisos,
    }
  } catch (e) {
    console.error(`[ads] Brands y Display ${c.id}: el agente no ha podido pasar:`, texto(e))
    return { hecho: 'error', cambios: 0, fallidos: 0, detalle: texto(e).slice(0, 300) }
  }
}

/** Escribe una acción y la apunta. true si se hizo; 'autorizacion' si Amazon dice que no hay permiso (se para la pasada) */
async function aplicar(c: CuentaParaSincronizar, a: AccionDelPiloto, clases: ReadonlyMap<string, ObjetivoEnVivo>, productoId: string | null): Promise<boolean | 'autorizacion'> {
  const comun = { perfilId: c.id, productoId, campaignId: a.campaignId, nombreCampana: a.campaignName, origen: 'agente' as const, motivo: a.motivo }
  let apunte: Parameters<typeof anotarCambio>[0]
  try {
    if (a.tipo === 'puja' || a.tipo === 'pausar') {
      const clase = clases.get(a.objetivoId)?.clase
      if (!clase) return false
      const entidad = clase === 'sb-keyword' ? 'keyword' : 'target'
      if (a.tipo === 'puja') {
        const nueva = pujaParaAmazon(a.despues, c.moneda)
        apunte = { ...comun, entidad, accion: 'cambiar', campo: `puja de «${a.texto.slice(0, 100)}»`, valorAnterior: euros(a.antes), valorNuevo: euros(nueva), entidadId: a.objetivoId }
        await cambiarObjetivo(c, clase, a, { bid: nueva })
      } else {
        apunte = { ...comun, entidad, accion: 'pausar', campo: `estado de «${a.texto.slice(0, 100)}»`, valorAnterior: 'activa', valorNuevo: 'pausada', entidadId: a.objetivoId }
        await cambiarObjetivo(c, clase, a, { state: 'paused' })
      }
    } else if (a.tipo === 'presupuesto') {
      apunte = { ...comun, entidad: 'campaña', accion: 'cambiar', campo: 'presupuesto diario', valorAnterior: euros(a.antes), valorNuevo: euros(a.despues), entidadId: a.campaignId }
      await cambiarPresupuesto(c, a.producto, a.campaignId, a.despues)
    } else {
      apunte = { ...comun, entidad: 'negativa', accion: 'negativizar', campo: 'negativa exacta', valorNuevo: a.termino }
      const id = await negativizar(c, a)
      apunte.entidadId = id
    }
    await anotarCambio(apunte)
    return true
  } catch (e) {
    const detalle = texto(e)
    await anotarCambio({ ...comun, entidad: a.tipo === 'presupuesto' ? 'campaña' : a.tipo === 'negativizar' ? 'negativa' : 'keyword', accion: a.tipo === 'pausar' ? 'pausar' : a.tipo === 'negativizar' ? 'negativizar' : 'cambiar', campo: a.tipo, ok: false, error: detalle })
    return e instanceof AdsError && e.esDeAutorizacion ? 'autorizacion' : false
  }
}

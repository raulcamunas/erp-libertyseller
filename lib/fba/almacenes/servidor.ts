/**
 * ALMACENES: LEER DE AMAZON (solo servidor; solo LEE, no escribe nada en Amazon ni en la base).
 * ============================================================================================
 * Dos informes por lectura (el stock por país y el cierre por almacén) más los movimientos que el ERP ya guarda. Un informe tarda de
 * 20 s a un minuto, así que la lectura va EN SEGUNDO PLANO: la ruta contesta enseguida «leyendo» y la pantalla vuelve a preguntar cada
 * pocos segundos. La foto se guarda en la memoria del servidor media hora por conexión, y dos personas que abren a la vez comparten la
 * misma lectura (createReport es de una por minuto por cuenta). Sin tabla nueva: un despliegue la vacía y se vuelve a pedir.
 */
import { createServiceClient } from '@/lib/supabase/service'
import { connectionCredentials } from '@/lib/amazon/data'
import { spApiRequest, type AmazonCredentials } from '@/lib/amazon/sp-api'
import { consultarInforme, descargarInforme } from '@/lib/plataforma/amazon/informes'
import { lecturaDeCliente } from '@/lib/fba/inventario-datos'
import { diaEnEspana } from '@/lib/fba/fechas'
import { esEnvioDudoso, diasRecibiendo } from '@/lib/fba/llegadas'
import { lineasDeEnvio, type EnvioInbound } from '@/lib/fba/inbound'
import { armarFoto, historialAgrupado, paisDeCadaAlmacen, restarDias, type DiaDeHistorial, type EnvioDeCamino, type FotoAlmacenes, type MovimientoDeAlmacen } from './foto'
import { CIUDADES_FC } from './mapa-europa'
import { estadoDelAlmacen, type ZonaAlmacenes } from './mapas'

/** EE. UU.: el mercado de Amazon.com (con una cuenta de Norteamérica cuyo libro se lee en México, los almacenes son igual los de EE. UU.) */
const MERCADO_EEUU = 'ATVPDKIKX0DER'

/** Qué mapa y de qué mercado se leen los almacenes; null = región sin mapa (Japón, Australia…) */
function zonaDeLectura(lectura: { region: string | null; marketplaceId: string }): { zona: ZonaAlmacenes; marketplaceId: string } | null {
  if (!lectura.region || lectura.region === 'eu') return { zona: 'europa', marketplaceId: lectura.marketplaceId }
  if (lectura.region === 'na') return { zona: 'eeuu', marketplaceId: MERCADO_EEUU }
  return null
}

type Servicio = ReturnType<typeof createServiceClient>

const VIGENCIA_MS = 30 * 60_000
/** «Actualizar» no vuelve a pedir si la última lectura es de hace menos de esto */
const MINIMO_ENTRE_LECTURAS_MS = 2 * 60_000
const SONDEO_MS = 5_000
const ESPERA_MAXIMA_MS = 4 * 60_000

export type EstadoAlmacenes =
  | { estado: 'listo'; foto: FotoAlmacenes; leyendo: boolean }
  | { estado: 'leyendo'; desde: string }
  | { estado: 'error'; mensaje: string }
  | { estado: 'sin_conexion' }
  | { estado: 'fuera_de_zona' }
  /** La cuenta no tiene nada en los almacenes de Amazon (no usa FBA: Entrais, Tapas Party) */
  | { estado: 'sin_fba' }

interface Entrada {
  foto: FotoAlmacenes | null
  /** Cuándo terminó la última lectura (buena o mala) */
  en: number
  error: string | null
  /** Amazon no tiene nada de esta cuenta en sus almacenes: se guarda igual que una foto (media hora), sin volver a pedir en cada visita */
  sinFba: boolean
  /** La lectura en marcha, si la hay */
  enCurso: { desde: string; promesa: Promise<void> } | null
}

// En el ámbito del módulo (un solo proceso en Easypanel). globalThis para que la recarga en caliente de `next dev` no la duplique.
const memoria: Map<string, Entrada> = ((globalThis as Record<string, unknown>).__almacenesFba as Map<string, Entrada>) ?? new Map()
;(globalThis as Record<string, unknown>).__almacenesFba = memoria

/** El estado de los almacenes de un cliente; arranca la lectura si no hay foto, si ha caducado o si se pide `actualizar` */
export async function almacenesDeCliente(clienteId: string, opciones: { actualizar?: boolean } = {}): Promise<EstadoAlmacenes> {
  const service = createServiceClient()
  const hoy = diaEnEspana()
  const lectura = await lecturaDeCliente(service, clienteId, hoy)
  if (!lectura) return { estado: 'sin_conexion' }
  const z = zonaDeLectura(lectura)
  if (!z) return { estado: 'fuera_de_zona' }

  const clave = `${lectura.connectionId}|${z.marketplaceId}`
  const e: Entrada = memoria.get(clave) ?? { foto: null, en: 0, error: null, sinFba: false, enCurso: null }
  memoria.set(clave, e)

  const ahora = Date.now()
  const caducada = (!e.foto && !e.sinFba) || ahora - e.en > VIGENCIA_MS
  const pideOtra = !!opciones.actualizar && ahora - e.en > MINIMO_ENTRE_LECTURAS_MS
  if (!e.enCurso && (caducada || pideOtra) && !(e.error && !opciones.actualizar && ahora - e.en < MINIMO_ENTRE_LECTURAS_MS)) {
    const desde = new Date().toISOString()
    const promesa = leer(service, lectura.connectionId, z.marketplaceId, hoy, z.zona)
      .then((foto) => {
        e.foto = foto
        e.error = null
        e.sinFba = false
      })
      .catch((err: unknown) => {
        if (err instanceof SinFba) {
          e.sinFba = true
          e.foto = null
          e.error = null
          return
        }
        e.error = err instanceof Error ? err.message : String(err)
        console.error('[almacenes] no se ha podido leer', clave, e.error)
      })
      .finally(() => {
        e.en = Date.now()
        e.enCurso = null
      })
    e.enCurso = { desde, promesa }
  }

  if (e.foto) return { estado: 'listo', foto: e.foto, leyendo: !!e.enCurso }
  if (e.sinFba && !opciones.actualizar) return { estado: 'sin_fba' }
  if (e.enCurso) return { estado: 'leyendo', desde: e.enCurso.desde }
  if (e.sinFba) return { estado: 'sin_fba' }
  return { estado: 'error', mensaje: e.error ?? 'No se ha podido leer' }
}

class SinFba extends Error {}

async function leer(service: Servicio, connectionId: string, marketplaceId: string, hoy: string, zona: ZonaAlmacenes): Promise<FotoAlmacenes> {
  const r = await connectionCredentials(connectionId)
  if (!r) throw new Error('La conexión de Amazon del cliente no tiene credenciales: hay que volver a autorizarla')
  const creds = r.credentials
  const ayer = restarDias(hoy, 1)

  const eeuu = zona === 'eeuu'
  const [informePaises, informeAlmacenes, guardados, envios] = await Promise.all([
    // En EE. UU. no hay informe por país: los estados salen de sumar los almacenes del cierre
    eeuu ? Promise.resolve(null) : stockPorPaisDeAmazon(creds, marketplaceId),
    cierrePorAlmacen(creds, marketplaceId, ayer),
    movimientosDesde(service, connectionId, marketplaceId, restarDias(hoy, 31)),
    // Lo de camino no debe tumbar la foto: sin ello, el mapa sale igual y «Llegando» lo dice
    enviosDeCamino(service, creds, connectionId, marketplaceId, hoy).catch((e: unknown) => {
      console.error('[almacenes] los envíos de camino han fallado', e instanceof Error ? e.message : e)
      return [] as EnvioDeCamino[]
    }),
  ])
  if (informePaises === null && informeAlmacenes === null) throw new SinFba('Amazon no tiene nada de esta cuenta en sus almacenes')

  // En EE. UU. el libro dice «US» en todo: la región de cada movimiento es el estado de su almacén
  const movimientos = eeuu ? guardados.map((m) => ({ ...m, pais: m.centro ? estadoDelAlmacen(m.centro) : null })) : guardados

  // Los almacenes que no salen en los movimientos de 30 días: su país, de los de antes (en EE. UU., su estado por el código)
  const conocidos = new Set(movimientos.map((m) => m.centro).filter(Boolean) as string[])
  const faltan = informeAlmacenes ? centrosDelInforme(informeAlmacenes).filter((c) => !conocidos.has(c)) : []
  const paisesConocidos = !faltan.length
    ? new Map<string, string>()
    : eeuu
      ? new Map(faltan.map((c) => [c, estadoDelAlmacen(c)] as [string, string]))
      : await paisDeAlmacenes(service, connectionId, marketplaceId, faltan)

  // El país de cada almacén de destino: el de los movimientos y, si no sale, el de sus tres letras
  const paisDe = new Map<string, string>([...Array.from(paisesConocidos.entries()), ...Array.from(paisDeCadaAlmacen(movimientos).entries())])
  const llegando = envios.map((e) => ({
    ...e,
    pais: !e.centro ? null : eeuu ? estadoDelAlmacen(e.centro) : paisDe.get(e.centro) ?? CIUDADES_FC[e.centro.slice(0, 3)]?.pais ?? null,
  }))

  const skus = Array.from(new Set([...movimientos.map((m) => m.sku), ...llegando.flatMap((e) => e.lineas.map((l) => l.sku))]))
  const titulos = await titulosDeFichas(service, connectionId, marketplaceId, skus).catch(() => new Map<string, string>())

  return armarFoto({ zona, leidoEn: new Date().toISOString(), hoy, informePaises, informeAlmacenes, movimientos, paisesConocidos, llegando, titulos })
}

/** Los títulos de las fichas, para los nombres cortos: los de España (en español) y, si un SKU no está en España, el del mercado del cliente o cualquiera */
const ESPANA = 'A1RKKUPIHCS9HS'
async function titulosDeFichas(service: Servicio, connectionId: string, marketplaceId: string, skus: string[]): Promise<Map<string, string>> {
  const rango = (mk: string) => (mk === ESPANA ? 0 : mk === marketplaceId ? 1 : 2)
  const mejor = new Map<string, { titulo: string; rango: number }>()
  for (let i = 0; i < skus.length; i += 150) {
    const { data } = await service.from('amazon_listings').select('sku, title, marketplace_id').eq('connection_id', connectionId).in('sku', skus.slice(i, i + 150))
    for (const f of (data ?? []) as Array<{ sku: string; title: string | null; marketplace_id: string }>) {
      if (!f.title) continue
      const r = rango(f.marketplace_id)
      if (!mejor.has(f.sku) || r < mejor.get(f.sku)!.rango) mejor.set(f.sku, { titulo: f.title, rango: r })
    }
  }
  return new Map(Array.from(mejor.entries()).map(([k, v]) => [k, v.titulo]))
}

/** Lo que Amazon da como enviado y aún no recibido entero (sin los borradores: WORKING aún no lleva nada fiable) */
const ESTADOS_DE_CAMINO = ['READY_TO_SHIP', 'SHIPPED', 'IN_TRANSIT', 'DELIVERED', 'CHECKED_IN', 'RECEIVING']

async function enviosDeCamino(service: Servicio, creds: AmazonCredentials, connectionId: string, marketplaceId: string, hoy: string): Promise<EnvioDeCamino[]> {
  const envios: EnvioInbound[] = []
  let nextToken: string | undefined
  let vueltas = 0
  do {
    const query: Record<string, string | string[]> = nextToken
      ? { MarketplaceId: marketplaceId, QueryType: 'NEXT_TOKEN', NextToken: nextToken }
      : {
          MarketplaceId: marketplaceId,
          QueryType: 'DATE_RANGE',
          LastUpdatedAfter: new Date(Date.now() - 150 * 86_400_000).toISOString(),
          LastUpdatedBefore: new Date().toISOString(),
          ShipmentStatusList: ESTADOS_DE_CAMINO,
        }
    const { data } = await spApiRequest<{ payload?: { ShipmentData?: Array<Record<string, unknown>>; NextToken?: string } }>(creds, 'getInboundShipments', {
      method: 'GET',
      path: '/fba/inbound/v0/shipments',
      query,
    })
    for (const c of data.payload?.ShipmentData ?? []) {
      const id = typeof c.ShipmentId === 'string' ? c.ShipmentId : null
      if (!id || envios.some((e) => e.shipmentId === id)) continue
      envios.push({
        shipmentId: id,
        nombre: typeof c.ShipmentName === 'string' ? c.ShipmentName : null,
        estado: typeof c.ShipmentStatus === 'string' ? c.ShipmentStatus : 'desconocido',
        centro: typeof c.DestinationFulfillmentCenterId === 'string' ? c.DestinationFulfillmentCenterId.toUpperCase() : null,
      })
    }
    nextToken = data.payload?.NextToken
    vueltas++
  } while (nextToken && vueltas < 10)

  const ids = envios.slice(0, 40).map((e) => e.shipmentId)
  if (!ids.length) return []

  // De qué remesa del ERP sale cada uno, y cuándo empezó a recibirse (para el «parado» de más de 60 días)
  const remesas = new Map<string, { nombre: string | null; llegada: string | null; salio: string | null }>()
  const { data: rs } = await service.from('fba_remesas').select('id, nombre, referencia_envio, llegada_at, fecha_envio').eq('connection_id', connectionId).in('referencia_envio', ids)
  for (const r of (rs ?? []) as Array<{ id: string; nombre: string | null; referencia_envio: string | null; llegada_at: string | null; fecha_envio: string | null }>) {
    if (r.referencia_envio) remesas.set(r.referencia_envio.toUpperCase(), { nombre: r.nombre, llegada: r.llegada_at, salio: r.fecha_envio })
  }
  const { data: otros } = await service.from('fba_envios').select('shipment_id, remesa_id, fba_remesas(nombre, llegada_at, fecha_envio)').in('shipment_id', ids)
  for (const o of (otros ?? []) as unknown as Array<{ shipment_id: string; fba_remesas: { nombre: string | null; llegada_at: string | null; fecha_envio: string | null } | null }>) {
    if (!remesas.has(o.shipment_id.toUpperCase())) remesas.set(o.shipment_id.toUpperCase(), { nombre: o.fba_remesas?.nombre ?? null, llegada: o.fba_remesas?.llegada_at ?? null, salio: o.fba_remesas?.fecha_envio ?? null })
  }

  const salida: EnvioDeCamino[] = []
  for (const e of envios.slice(0, 40)) {
    const lineas = await lineasDeEnvio(creds, marketplaceId, e.shipmentId)
    const pendientes = lineas.reduce((s, l) => s + Math.max(0, l.enviadas - l.recibidas), 0)
    if (pendientes <= 0) continue
    const r = remesas.get(e.shipmentId.toUpperCase())
    const recibiendoDesde = r?.llegada ? diasRecibiendo(r.llegada, hoy) : null
    const recibidas = lineas.reduce((s, l) => s + l.recibidas, 0)
    const edad = r?.salio ? diasRecibiendo(r.salio, hoy) : null
    // La regla de siempre (lib/fba/llegadas.ts): salió hace más de 30 días y no ha entrado nada, o lleva más de 60 recibiéndose. «Listo para salir» no
    const dudoso = e.estado !== 'READY_TO_SHIP' && esEnvioDudoso(edad ?? Number.NaN, recibidas, null, recibiendoDesde)
    salida.push({
      envio: e.shipmentId,
      nombre: e.nombre,
      remesa: r?.nombre ?? null,
      estado: e.estado,
      centro: e.centro,
      pais: null,
      lineas: lineas.filter((l) => l.enviadas > 0).map((l) => ({ sku: l.sku, enviadas: l.enviadas, recibidas: l.recibidas })),
      pendientes,
      parado: dudoso,
      salio: r?.salio ?? null,
    })
  }
  return salida
}

/**
 * EL HISTORIAL DE UN PAÍS: los movimientos del libro mayor de sus almacenes en los últimos `dias` días, día a día. Solo de la base (lo
 * que el cron de remesas ya ha leído), sin llamar a Amazon: es instantáneo.
 */
export async function historialDePais(clienteId: string, pais: string, dias = 45): Promise<{ dias: DiaDeHistorial[]; hasta: string | null } | null> {
  const service = createServiceClient()
  const hoy = diaEnEspana()
  const lectura = await lecturaDeCliente(service, clienteId, hoy)
  if (!lectura) return null
  const z = zonaDeLectura(lectura)
  if (!z) return null
  const eeuu = z.zona === 'eeuu'
  const filas: Array<MovimientoDeAlmacen & { referencia: string | null }> = []
  for (let a = 0; a < 60_000; a += 1000) {
    const { data, error } = await service
      .from('fba_movimientos')
      .select('fecha, sku, tipo, cantidad, centro, pais, disposicion, referencia')
      .eq('connection_id', lectura.connectionId)
      .eq('marketplace_id', z.marketplaceId)
      // En EE. UU. el libro solo dice «US»: el estado sale del código de cada almacén (se filtra aquí abajo)
      .eq('pais', eeuu ? 'US' : pais)
      .gte('fecha', restarDias(hoy, dias))
      .order('id', { ascending: true })
      .range(a, a + 999)
    if (error) throw error
    const lote = (data ?? []) as Array<MovimientoDeAlmacen & { referencia: string | null }>
    filas.push(...(eeuu ? lote.filter((f) => f.centro && estadoDelAlmacen(f.centro) === pais) : lote))
    if (!data || data.length < 1000) break
  }
  return { dias: historialAgrupado(filas), hasta: lectura.lectura?.leidoHasta ?? null }
}

/** El cierre por almacén de ayer; si Amazon aún no lo tiene, el de anteayer */
async function cierrePorAlmacen(creds: AmazonCredentials, marketplaceId: string, dia: string): Promise<string | null> {
  for (const d of [dia, restarDias(dia, 1)]) {
    const texto = await pedirInforme(creds, {
      reportType: 'GET_LEDGER_SUMMARY_VIEW_DATA',
      marketplaceIds: [marketplaceId],
      dataStartTime: `${d}T00:00:00Z`,
      dataEndTime: `${d}T23:59:59Z`,
      reportOptions: { aggregateByLocation: 'FC', aggregatedByTimePeriod: 'DAILY' },
    }).catch((e: unknown) => {
      console.error('[almacenes] el cierre por almacén ha fallado', d, e instanceof Error ? e.message : e)
      return null
    })
    if (texto && texto.split('\n').filter((l) => l.trim()).length > 1) return texto
  }
  return null
}

/**
 * El stock por país de AHORA. Amazon a veces deja este informe en cola muchos minutos (22 dic 2026: más de 5 con uno IN_PROGRESS), así
 * que: se aprovecha uno pedido en la última media hora (hecho o en marcha) y no se espera más de 100 s. null = no ha llegado a tiempo
 * (o no hay datos): la foto saca entonces los países del cierre por almacén, y lo dice.
 */
async function stockPorPaisDeAmazon(creds: AmazonCredentials, marketplaceId: string): Promise<string | null> {
  const TIPO = 'GET_AFN_INVENTORY_DATA_BY_COUNTRY'
  const ESPERA = 100_000
  try {
    const { data } = await spApiRequest<{ reports?: Array<{ reportId: string; processingStatus: string; createdTime: string; reportDocumentId?: string }> }>(creds, 'getReport', {
      method: 'GET',
      path: '/reports/2021-06-30/reports',
      query: {
        reportTypes: [TIPO],
        marketplaceIds: [marketplaceId],
        processingStatuses: ['IN_QUEUE', 'IN_PROGRESS', 'DONE'],
        createdSince: new Date(Date.now() - 30 * 60_000).toISOString(),
        pageSize: '10',
      },
    })
    const reciente = (data.reports ?? []).sort((a, b) => b.createdTime.localeCompare(a.createdTime))[0]
    if (reciente?.processingStatus === 'DONE' && reciente.reportDocumentId) return (await descargarInforme(creds, reciente.reportDocumentId)).texto
    if (reciente && Date.now() - new Date(reciente.createdTime).getTime() < 10 * 60_000) return await esperarInforme(creds, reciente.reportId, ESPERA, TIPO).catch(() => null)
  } catch (e) {
    console.error('[almacenes] no se han podido mirar los informes recientes', e instanceof Error ? e.message : e)
  }
  return pedirInforme(creds, { reportType: TIPO, marketplaceIds: [marketplaceId] }, ESPERA).catch((e: unknown) => {
    console.error('[almacenes] el stock por país no ha llegado a tiempo', e instanceof Error ? e.message : e)
    return null
  })
}

/** createReport → esperar → descargar. null = Amazon lo ha cancelado (no hay datos) */
async function pedirInforme(creds: AmazonCredentials, cuerpo: Record<string, unknown>, esperaMs = ESPERA_MAXIMA_MS): Promise<string | null> {
  const { data } = await spApiRequest<{ reportId?: string }>(creds, 'createReport', {
    method: 'POST',
    path: '/reports/2021-06-30/reports',
    body: cuerpo,
    repeatable: false,
    maxAttempts: 1,
  })
  const id = data.reportId
  if (!id) throw new Error(`Amazon no ha aceptado el informe ${String(cuerpo.reportType)}`)
  return esperarInforme(creds, id, esperaMs, String(cuerpo.reportType))
}

async function esperarInforme(creds: AmazonCredentials, id: string, esperaMs: number, tipo: string): Promise<string | null> {
  const cuerpo = { reportType: tipo }
  const limite = Date.now() + esperaMs
  while (Date.now() < limite) {
    await new Promise((res) => setTimeout(res, SONDEO_MS))
    const e = await consultarInforme(creds, id)
    if (e.estado === 'DONE' && e.documentId) return (await descargarInforme(creds, e.documentId)).texto
    if (e.estado === 'CANCELLED') return null
    if (e.estado === 'FATAL') throw new Error(`Amazon no ha podido generar el informe ${String(cuerpo.reportType)}`)
  }
  throw new Error('Amazon está tardando más de 4 minutos en dar los almacenes: prueba otra vez en un rato')
}

async function movimientosDesde(service: Servicio, connectionId: string, marketplaceId: string, desde: string): Promise<MovimientoDeAlmacen[]> {
  const filas: MovimientoDeAlmacen[] = []
  for (let a = 0; ; a += 1000) {
    const { data, error } = await service
      .from('fba_movimientos')
      .select('fecha, sku, tipo, cantidad, centro, pais, disposicion')
      .eq('connection_id', connectionId)
      .eq('marketplace_id', marketplaceId)
      .in('tipo', ['WhseTransfers', 'Shipments'])
      .gte('fecha', desde)
      .order('id', { ascending: true })
      .range(a, a + 999)
    if (error) throw error
    filas.push(...((data ?? []) as MovimientoDeAlmacen[]))
    if (!data || data.length < 1000) break
  }
  return filas
}

function centrosDelInforme(texto: string): string[] {
  const lineas = texto.split('\n')
  const cab = (lineas[0] ?? '').split('\t').map((c) => c.replace(/"/g, '').trim())
  const i = cab.indexOf('Location')
  if (i < 0) return []
  const s = new Set<string>()
  for (const l of lineas.slice(1)) {
    const c = (l.split('\t')[i] ?? '').replace(/"/g, '').trim().toUpperCase()
    if (c) s.add(c)
  }
  return Array.from(s)
}

async function paisDeAlmacenes(service: Servicio, connectionId: string, marketplaceId: string, centros: string[]): Promise<Map<string, string>> {
  const m = new Map<string, string>()
  const { data } = await service
    .from('fba_movimientos')
    .select('centro, pais')
    .eq('connection_id', connectionId)
    .eq('marketplace_id', marketplaceId)
    .in('centro', centros.slice(0, 200))
    .not('pais', 'is', null)
    .limit(2000)
  for (const f of (data ?? []) as Array<{ centro: string | null; pais: string | null }>) {
    if (f.centro && f.pais && !m.has(f.centro.toUpperCase())) m.set(f.centro.toUpperCase(), f.pais.toUpperCase())
  }
  return m
}

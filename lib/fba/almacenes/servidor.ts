/**
 * ALMACENES: LEER DE AMAZON (solo servidor; solo LEE, no escribe nada en Amazon ni en la base).
 * ============================================================================================
 * Dos informes por lectura (el stock por país y el cierre por almacén) más los movimientos que el ERP ya guarda. Un informe tarda de
 * 20 s a un minuto y medio (23 dic 2026, ShoesF: 84 s el de países y 33 s el cierre; el resto, 2 s), así que la lectura va EN SEGUNDO PLANO:
 * la ruta contesta enseguida y la pantalla vuelve a preguntar cada pocos segundos. Dos personas que abren a la vez comparten la misma lectura
 * (createReport es de una por minuto por cuenta).
 *
 * LA FOTO SE GUARDA (23 dic 2026, Raúl: «esto tarda mucho siempre»). Antes vivía solo en la memoria del servidor, y cada despliegue (varios al
 * día) la vaciaba: casi siempre tocaba esperar a Amazon. Ahora cada foto se guarda también en Storage (cubo privado `fba-almacenes`, un JSON
 * por conexión y mercado; sin tabla ni migración) y el cron `fba-almacenes` las relee cada hora (`refrescarAlmacenesDeTodos`). Al abrir se
 * enseña la guardada al instante y, si tiene más de media hora, se lee otra detrás sin hacer esperar a nadie.
 */
import { createServiceClient } from '@/lib/supabase/service'
import { connectionCredentials } from '@/lib/amazon/data'
import { spApiRequest, type AmazonCredentials } from '@/lib/amazon/sp-api'
import { consultarInforme, descargarInforme } from '@/lib/plataforma/amazon/informes'
import { lecturaDeCliente } from '@/lib/fba/inventario-datos'
import { diaEnEspana } from '@/lib/fba/fechas'
import { esEnvioDudoso, diasRecibiendo } from '@/lib/fba/llegadas'
import { lineasDeEnvio, type EnvioInbound } from '@/lib/fba/inbound'
import { armarFoto, diaDelLibro, historialAgrupado, paisDeCadaAlmacen, restarDias, soloAlmacenesDeMexico, type DiaDeHistorial, type EnvioDeCamino, type FotoAlmacenes, type MovimientoDeAlmacen } from './foto'
import { CIUDADES_FC } from './mapa-europa'
import { estadoDelAlmacen, estadoDeMexico, type ZonaAlmacenes } from './mapas'

/** EE. UU. y México: Amazon.com y Amazon.com.mx (una cuenta de Norteamérica tiene los dos, lea su libro donde lo lea) */
const MERCADO_EEUU = 'ATVPDKIKX0DER'
const MERCADO_MEXICO = 'A1AM78C64UM0Y8'

/** Los mapas de una cuenta y de qué mercado se lee cada uno (el primero, el que se abre); [] = región sin mapa (Japón, Australia…) */
function zonasDeLectura(lectura: { region: string | null; marketplaceId: string }): Array<{ zona: ZonaAlmacenes; marketplaceId: string }> {
  if (!lectura.region || lectura.region === 'eu') return [{ zona: 'europa', marketplaceId: lectura.marketplaceId }]
  if (lectura.region === 'na')
    return [
      { zona: 'eeuu', marketplaceId: MERCADO_EEUU },
      { zona: 'mexico', marketplaceId: MERCADO_MEXICO },
    ]
  return []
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
  /** México sin almacenes de México: lo que vende allí lo manda Amazon desde EE. UU. (envío remoto; Portico, 22 dic 2026) */
  | { estado: 'remoto'; unidades: number }

/** Lo que contesta la ruta: el estado del mapa abierto, cuál es y qué otros mapas tiene la cuenta */
export type RespuestaAlmacenes = EstadoAlmacenes & { zona: ZonaAlmacenes | null; zonas: ZonaAlmacenes[] }

interface Entrada {
  foto: FotoAlmacenes | null
  /** Cuándo terminó la última lectura (buena o mala) */
  en: number
  error: string | null
  /** Amazon no tiene nada que pintar (sin FBA, o México servido desde EE. UU.): se guarda igual que una foto (media hora) */
  vacio: Extract<EstadoAlmacenes, { estado: 'sin_fba' | 'remoto' }> | null
  /** La lectura en marcha, si la hay */
  enCurso: { desde: string; promesa: Promise<void> } | null
}

// En el ámbito del módulo (un solo proceso en Easypanel). globalThis para que la recarga en caliente de `next dev` no la duplique.
const memoria: Map<string, Entrada> = ((globalThis as Record<string, unknown>).__almacenesFba as Map<string, Entrada>) ?? new Map()
;(globalThis as Record<string, unknown>).__almacenesFba = memoria

/* ------------------------------------------------------------------ */
/* La copia en Storage: lo que sobrevive a un despliegue              */
/* ------------------------------------------------------------------ */

const CUBO = 'fba-almacenes'
type Guardada = { en: number; foto: FotoAlmacenes | null; vacio: Entrada['vacio'] }
const rutaDe = (clave: string) => `${clave.replace('|', '/')}.json`

/** La última foto guardada de esa conexión y mercado; null si no hay (o Storage falla: entonces se lee de Amazon como antes) */
async function recuperar(service: Servicio, clave: string): Promise<Guardada | null> {
  try {
    const { data, error } = await service.storage.from(CUBO).download(rutaDe(clave))
    if (error || !data) return null
    const g = JSON.parse(await data.text()) as Guardada
    return typeof g?.en === 'number' && (g.foto || g.vacio) ? g : null
  } catch {
    return null
  }
}

/** Guarda la foto (o el «no hay nada») de esa conexión. Nunca lanza: si Storage falla, la pantalla funciona igual con la memoria */
async function guardar(service: Servicio, clave: string, g: Guardada): Promise<void> {
  const cuerpo = new Blob([JSON.stringify(g)], { type: 'application/json' })
  const subir = () => service.storage.from(CUBO).upload(rutaDe(clave), cuerpo, { upsert: true, contentType: 'application/json' })
  try {
    let { error } = await subir()
    // La primera vez el cubo no existe: se crea (privado) y se vuelve a probar
    if (error && /not found|does not exist/i.test(error.message)) {
      await service.storage.createBucket(CUBO, { public: false }).catch(() => undefined)
      ;({ error } = await subir())
    }
    if (error) console.error('[almacenes] no se ha podido guardar la foto', clave, error.message)
  } catch (e) {
    console.error('[almacenes] no se ha podido guardar la foto', clave, e instanceof Error ? e.message : e)
  }
}

/** Lo que se está trayendo de Storage, para que dos peticiones a la vez no lo bajen dos veces */
const recuperando = new Map<string, Promise<void>>()

/** La entrada en memoria de esa conexión; si no la hay (el servidor acaba de arrancar), con la foto guardada en Storage */
async function entradaDe(service: Servicio, clave: string): Promise<Entrada> {
  const hay = memoria.get(clave)
  if (hay) return hay
  let p = recuperando.get(clave)
  if (!p) {
    p = recuperar(service, clave).then((g) => {
      if (memoria.has(clave)) return
      memoria.set(clave, { foto: g?.foto ?? null, en: g?.en ?? 0, error: null, vacio: g?.vacio ?? null, enCurso: null })
    })
    recuperando.set(clave, p)
    void p.finally(() => recuperando.delete(clave))
  }
  await p
  return memoria.get(clave)!
}

/** El estado de los almacenes de un cliente; arranca la lectura si no hay foto, si ha caducado o si se pide `actualizar` */
export async function almacenesDeCliente(clienteId: string, opciones: { actualizar?: boolean; zona?: ZonaAlmacenes | null } = {}): Promise<RespuestaAlmacenes> {
  const service = createServiceClient()
  const hoy = diaEnEspana()
  const lectura = await lecturaDeCliente(service, clienteId, hoy)
  if (!lectura) return { estado: 'sin_conexion', zona: null, zonas: [] }
  const todas = zonasDeLectura(lectura)
  const z = todas.find((x) => x.zona === opciones.zona) ?? todas[0]
  if (!z) return { estado: 'fuera_de_zona', zona: null, zonas: [] }
  return { ...(await estadoDeZona(service, lectura.connectionId, z, hoy, !!opciones.actualizar)), zona: z.zona, zonas: todas.map((x) => x.zona) }
}

async function estadoDeZona(service: Servicio, connectionId: string, z: { zona: ZonaAlmacenes; marketplaceId: string }, hoy: string, actualizar: boolean): Promise<EstadoAlmacenes> {
  const clave = `${connectionId}|${z.marketplaceId}`
  const e = await entradaDe(service, clave)

  const ahora = Date.now()
  const caducada = (!e.foto && !e.vacio) || ahora - e.en > VIGENCIA_MS
  const pideOtra = !!actualizar && ahora - e.en > MINIMO_ENTRE_LECTURAS_MS
  if (!e.enCurso && (caducada || pideOtra) && !(e.error && !actualizar && ahora - e.en < MINIMO_ENTRE_LECTURAS_MS)) arrancarLectura(service, connectionId, z, hoy, clave, e)

  if (e.foto) return { estado: 'listo', foto: e.foto, leyendo: !!e.enCurso }
  if (e.vacio && !actualizar) return e.vacio
  if (e.enCurso) return { estado: 'leyendo', desde: e.enCurso.desde }
  if (e.vacio) return e.vacio
  return { estado: 'error', mensaje: e.error ?? 'No se ha podido leer' }
}

/** Lee de Amazon en segundo plano y deja la foto en la memoria y en Storage. Devuelve la promesa (el cron la espera; la pantalla, no) */
function arrancarLectura(service: Servicio, connectionId: string, z: { zona: ZonaAlmacenes; marketplaceId: string }, hoy: string, clave: string, e: Entrada): Promise<void> {
  if (e.enCurso) return e.enCurso.promesa
  const desde = new Date().toISOString()
  let buena = false
  const promesa = leer(service, connectionId, z.marketplaceId, hoy, z.zona)
    .then((foto) => {
      e.foto = foto
      e.error = null
      e.vacio = null
      buena = true
    })
    .catch((err: unknown) => {
      if (err instanceof SinFba || err instanceof Remoto) {
        e.vacio = err instanceof Remoto ? { estado: 'remoto', unidades: err.unidades } : { estado: 'sin_fba' }
        e.foto = null
        e.error = null
        buena = true
        return
      }
      e.error = err instanceof Error ? err.message : String(err)
      console.error('[almacenes] no se ha podido leer', clave, e.error)
    })
    .finally(() => {
      e.en = Date.now()
      e.enCurso = null
    })
    // Solo lo bueno se guarda: un error no pisa la última foto que sí salió
    .then(() => (buena ? guardar(service, clave, { en: e.en, foto: e.foto, vacio: e.vacio }) : undefined))
  e.enCurso = { desde, promesa }
  return promesa
}

/** El cron relee una foto si tiene más de esto (corre cada hora: así al abrir casi nunca pasa de la hora) */
const REFRESCO_CRON_MS = 45 * 60_000
/** Una cuenta sin nada en Amazon (sin FBA, o México servido desde EE. UU.) se mira mucho menos */
const REFRESCO_VACIO_MS = 12 * 60 * 60_000

export interface PasadaDeAlmacenes {
  mapas: number
  leidos: number
  errores: string[]
  /** Lecturas que siguen en marcha al acabar el tiempo de la pasada: terminan solas en segundo plano */
  siguen: number
  resumen: string
}

/**
 * EL CRON `fba-almacenes` (cada hora): relee de Amazon los mapas de almacenes de todos los clientes, para que la pestaña «Almacenes» se abra
 * siempre con una foto reciente y sin esperar. Las más viejas primero, como mucho `paralelo` a la vez (cada una es de una cuenta distinta:
 * el cupo de informes es por cuenta). Lo que no acaba en `presupuestoMs` sigue en segundo plano. Solo LEE de Amazon.
 */
export async function refrescarAlmacenesDeTodos(opciones: { presupuestoMs: number; paralelo?: number }): Promise<PasadaDeAlmacenes> {
  const arranque = Date.now()
  const service = createServiceClient()
  const hoy = diaEnEspana()
  const { data, error } = await service.from('amazon_connections').select('client_id').eq('is_active', true).not('client_id', 'is', null)
  if (error) throw error
  const clientes = Array.from(new Set(((data ?? []) as Array<{ client_id: string }>).map((c) => c.client_id)))

  const trabajos: Array<{ connectionId: string; z: { zona: ZonaAlmacenes; marketplaceId: string }; clave: string; e: Entrada }> = []
  const errores: string[] = []
  for (const clienteId of clientes) {
    try {
      const lectura = await lecturaDeCliente(service, clienteId, hoy)
      if (!lectura) continue
      for (const z of zonasDeLectura(lectura)) {
        const clave = `${lectura.connectionId}|${z.marketplaceId}`
        if (trabajos.some((t) => t.clave === clave)) continue
        trabajos.push({ connectionId: lectura.connectionId, z, clave, e: await entradaDe(service, clave) })
      }
    } catch (e) {
      errores.push(`${clienteId.slice(0, 8)}: ${e instanceof Error ? e.message.slice(0, 120) : 'no se ha podido'}`)
    }
  }

  const ahora = Date.now()
  const toca = trabajos
    .filter(({ e }) => !e.enCurso && ahora - e.en > (e.vacio && !e.foto ? REFRESCO_VACIO_MS : REFRESCO_CRON_MS))
    .sort((a, b) => a.e.en - b.e.en)

  let leidos = 0
  let siguiente = 0
  const pendientes = new Set<Promise<void>>()
  async function trabajador() {
    while (siguiente < toca.length && Date.now() - arranque < opciones.presupuestoMs) {
      const t = toca[siguiente++]
      const p = arrancarLectura(service, t.connectionId, t.z, hoy, t.clave, t.e)
      pendientes.add(p)
      await p
      pendientes.delete(p)
      if (t.e.error) errores.push(`${t.clave.slice(0, 8)} ${t.z.zona}: ${t.e.error.slice(0, 120)}`)
      else leidos++
    }
  }
  const todos = Promise.all(Array.from({ length: Math.min(opciones.paralelo ?? 3, toca.length) }, trabajador))
  // Se espera como mucho el presupuesto: lo que siga leyendo termina solo (y se guarda) aunque la ruta ya haya contestado
  const resto = Math.max(0, opciones.presupuestoMs - (Date.now() - arranque))
  await Promise.race([todos, new Promise((res) => setTimeout(res, resto))])

  const sinEmpezar = toca.length - siguiente
  const resumen =
    `${trabajos.length} mapas: ${leidos} leídos de Amazon, ${trabajos.length - toca.length} al día` +
    (pendientes.size ? `, ${pendientes.size} siguen leyendo` : '') +
    (sinEmpezar > 0 ? `, ${sinEmpezar} para la próxima pasada` : '') +
    (errores.length ? `, ${errores.length} con error (${errores.join(' · ').slice(0, 300)})` : '')
  return { mapas: trabajos.length, leidos, errores, siguen: pendientes.size, resumen }
}

class SinFba extends Error {}
class Remoto extends Error {
  constructor(readonly unidades: number) {
    super('México se sirve desde los almacenes de EE. UU.')
  }
}


async function leer(service: Servicio, connectionId: string, marketplaceId: string, hoy: string, zona: ZonaAlmacenes): Promise<FotoAlmacenes> {
  const r = await connectionCredentials(connectionId)
  if (!r) throw new Error('La conexión de Amazon del cliente no tiene credenciales: hay que volver a autorizarla')
  const creds = r.credentials
  const ayer = restarDias(hoy, 1)

  const eeuu = zona === 'eeuu'
  const mexico = zona === 'mexico'
  const porEstados = eeuu || mexico
  const [informePaises, cierre, guardados, envios] = await Promise.all([
    // En EE. UU. y México no hay informe por país: los estados salen de sumar los almacenes del cierre
    porEstados ? Promise.resolve(null) : stockPorPaisDeAmazon(creds, marketplaceId),
    // Si falla, se guarda el error: en Europa la foto sale igual con el stock por país; sin él (o en EE. UU./México), se lanza
    cierrePorAlmacen(creds, marketplaceId, ayer).catch((e: unknown) => (e instanceof Error ? e : new Error(String(e)))),
    movimientosDesde(service, connectionId, marketplaceId, restarDias(hoy, 31)),
    // Lo de camino no debe tumbar la foto: sin ello, el mapa sale igual y «Llegando» lo dice
    enviosDeCamino(service, creds, connectionId, marketplaceId, hoy).catch((e: unknown) => {
      console.error('[almacenes] los envíos de camino han fallado', e instanceof Error ? e.message : e)
      return [] as EnvioDeCamino[]
    }),
  ])
  if (cierre instanceof Error && (porEstados || informePaises === null)) throw cierre
  // México: solo sus almacenes; si no tiene ninguno pero el libro trae los de EE. UU., es que Amazon le sirve desde allí
  let informeAlmacenes = cierre instanceof Error ? null : cierre
  if (mexico && informeAlmacenes) {
    const m = soloAlmacenesDeMexico(informeAlmacenes, estadoDeMexico)
    if (!m.texto) {
      if (m.fuera > 0) throw new Remoto(m.fuera)
      throw new SinFba('Amazon no tiene nada de esta cuenta en sus almacenes de México')
    }
    informeAlmacenes = m.texto
  }
  if (informePaises === null && informeAlmacenes === null) throw new SinFba('Amazon no tiene nada de esta cuenta en sus almacenes')

  // En EE. UU. y México el libro dice «US»/«MX» en todo: la región de cada movimiento es el estado de su almacén (en México, los de
  // EE. UU. que le envían se quedan fuera)
  const regionDe = (centro: string) => (eeuu ? estadoDelAlmacen(centro) : estadoDeMexico(centro))
  const conRegion = porEstados ? guardados.map((m) => ({ ...m, pais: m.centro ? regionDe(m.centro) : null })) : guardados
  const movimientos = mexico ? conRegion.filter((m) => m.pais) : conRegion

  // Los almacenes que no salen en los movimientos de 30 días: su país, de los de antes (en EE. UU., su estado por el código)
  const conocidos = new Set(movimientos.map((m) => m.centro).filter(Boolean) as string[])
  const faltan = informeAlmacenes ? centrosDelInforme(informeAlmacenes).filter((c) => !conocidos.has(c)) : []
  const paisesConocidos = !faltan.length
    ? new Map<string, string>()
    : porEstados
      ? new Map(faltan.map((c) => [c, regionDe(c)] as [string, string | null]).filter((x): x is [string, string] => !!x[1]))
      : await paisDeAlmacenes(service, connectionId, marketplaceId, faltan)

  // El país de cada almacén de destino: el de los movimientos y, si no sale, el de sus tres letras
  const paisDe = new Map<string, string>([...Array.from(paisesConocidos.entries()), ...Array.from(paisDeCadaAlmacen(movimientos).entries())])
  const llegando = envios
    .map((e) => ({
      ...e,
      pais: !e.centro ? null : porEstados ? regionDe(e.centro) : paisDe.get(e.centro) ?? CIUDADES_FC[e.centro.slice(0, 3)]?.pais ?? null,
    }))
    // México: solo lo que va a un almacén de México (lo que va a EE. UU. sale en su mapa)
    .filter((e) => !mexico || e.pais)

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
  // De qué mapa es la región: «MX-JAL» de México, «US-TX» (o «US», sin ubicar) de EE. UU., y el resto, de Europa
  const zona: ZonaAlmacenes = pais.startsWith('MX-') ? 'mexico' : pais === 'US' || pais.startsWith('US-') ? 'eeuu' : 'europa'
  const z = zonasDeLectura(lectura).find((x) => x.zona === zona)
  if (!z) return null
  const porEstados = zona !== 'europa'
  const regionDe = (centro: string) => (zona === 'eeuu' ? estadoDelAlmacen(centro) : estadoDeMexico(centro))
  const filas: Array<MovimientoDeAlmacen & { referencia: string | null }> = []
  for (let a = 0; a < 60_000; a += 1000) {
    const { data, error } = await service
      .from('fba_movimientos')
      .select('fecha, sku, tipo, cantidad, centro, pais, disposicion, referencia')
      .eq('connection_id', lectura.connectionId)
      .eq('marketplace_id', z.marketplaceId)
      // En EE. UU. y México el libro solo dice «US»/«MX»: el estado sale del código de cada almacén (se filtra aquí abajo)
      .eq('pais', porEstados ? (zona === 'eeuu' ? 'US' : 'MX') : pais)
      .gte('fecha', restarDias(hoy, dias))
      .order('id', { ascending: true })
      .range(a, a + 999)
    if (error) throw error
    const lote = (data ?? []) as Array<MovimientoDeAlmacen & { referencia: string | null }>
    filas.push(...(porEstados ? lote.filter((f) => f.centro && regionDe(f.centro) === pais) : lote))
    if (!data || data.length < 1000) break
  }
  return { dias: historialAgrupado(filas), hasta: lectura.lectura?.leidoHasta ?? null }
}

/** El cierre por almacén de ayer; si Amazon aún no lo tiene, el de anteayer */
async function cierrePorAlmacen(creds: AmazonCredentials, marketplaceId: string, dia: string): Promise<string | null> {
  // null solo si Amazon dice que no hay datos (informe vacío o CANCELLED). Si ha FALLADO (p. ej. un 429 por el cupo de informes),
  // se lanza: antes salía «Nada en los almacenes de Amazon» y no era verdad (Portico en México, 22 dic 2026).
  let fallo: unknown = null
  for (const d of [dia, restarDias(dia, 1)]) {
    // Primero, uno ya hecho del mismo día: Amazon frena este informe enseguida (Portico, 22 dic 2026: 429 con 5 pedidos en 20 min entre
    // EE. UU., México y Canadá), y el cierre de un día pasado no cambia
    const hecho = await cierreYaPedido(creds, marketplaceId, d).catch(() => null)
    if (hecho) return hecho
    const texto = await pedirInforme(creds, {
      reportType: 'GET_LEDGER_SUMMARY_VIEW_DATA',
      marketplaceIds: [marketplaceId],
      dataStartTime: `${d}T00:00:00Z`,
      dataEndTime: `${d}T23:59:59Z`,
      reportOptions: { aggregateByLocation: 'FC', aggregatedByTimePeriod: 'DAILY' },
    }).catch((e: unknown) => {
      console.error('[almacenes] el cierre por almacén ha fallado', d, e instanceof Error ? e.message : e)
      fallo = e
      return null
    })
    if (texto && texto.split('\n').filter((l) => l.trim()).length > 1) return texto
  }
  if (fallo) {
    const texto = fallo instanceof Error ? fallo.message : String(fallo)
    throw new Error(
      /429|QuotaExceeded/i.test(texto)
        ? 'Amazon ha frenado las peticiones de informes de esta cuenta (demasiadas seguidas). Prueba otra vez en unos minutos.'
        : `Amazon no ha dado el stock por almacén: ${texto}`
    )
  }
  return null
}

/**
 * Un cierre por almacén de ese día que ya esté hecho (de las últimas 12 horas, de esta pantalla o de otro proceso). Solo vale si es por
 * almacén: la columna Location trae códigos de almacén (IAH1), no de país (US), que es lo que sale si se pidió agregado por país.
 */
async function cierreYaPedido(creds: AmazonCredentials, marketplaceId: string, dia: string): Promise<string | null> {
  const { data } = await spApiRequest<{ reports?: Array<{ processingStatus: string; createdTime: string; reportDocumentId?: string; dataStartTime?: string }> }>(creds, 'getReport', {
    method: 'GET',
    path: '/reports/2021-06-30/reports',
    query: {
      reportTypes: ['GET_LEDGER_SUMMARY_VIEW_DATA'],
      marketplaceIds: [marketplaceId],
      processingStatuses: ['DONE'],
      createdSince: new Date(Date.now() - 12 * 3600_000).toISOString(),
      pageSize: '20',
    },
  })
  const candidatos = (data.reports ?? [])
    .filter((r) => r.reportDocumentId && (r.dataStartTime ?? '').startsWith(dia))
    .sort((a, b) => b.createdTime.localeCompare(a.createdTime))
    .slice(0, 3)
  for (const r of candidatos) {
    const texto = (await descargarInforme(creds, r.reportDocumentId!)).texto
    const lineas = texto.split('\n').filter((l) => l.trim())
    const cab = (lineas[0] ?? '').split('\t').map((c) => c.replace(/"/g, '').trim())
    const iL = cab.indexOf('Location')
    const iA = cab.indexOf('Date')
    if (iL < 0 || lineas.length < 2) continue
    const fila = lineas[1].split('\t').map((c) => c.replace(/"/g, '').trim())
    // Por almacén y del día pedido
    if (/^[A-Z0-9]{3,}$/.test(fila[iL] ?? '') && (iA < 0 || diaDelLibro(fila[iA]) === dia)) return texto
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

import { connectionCredentials } from '@/lib/amazon/data'
import type { AmazonCredentials } from '@/lib/amazon/sp-api'
import { createServiceClient } from '@/lib/supabase/service'
import { marketplaceById, marketplaceLabel, mercadosDeConexion, type AmazonRegion } from '@/lib/types/amazon'
import { ESTADOS_ENVIO_ANULADO, estadoDeEnvios, lineasDeEnvio, listarEnviosDeCuenta } from './inbound'
import { lineasConNombre, crearRemesaDeEnvio } from './importar-envio'
import { corteDeImportacion, destinoDeEnvio, ordenarNuevos, propuestaParecida, propuestaQueSeParece, soloNuevos, unEnvioPorNumero, type EnvioNuevo } from './envios-nuevos'
import { MERCADO_ESPANA } from './lectura-elegida'
import { FASES_PROPUESTA } from './vista'
import { diaDeCreacionDeEnvio, diaEnNombreDeEnvio } from './mercados'
import { medirTransporte } from './medidas-cliente'

/**
 * LOS ENVÍOS QUE AMAZON TIENE EN LA CUENTA DE UN CLIENTE Y EL ERP TODAVÍA NO — y cómo se importan, de uno en uno o varios a la vez.
 * SOLO SERVIDOR. Lo de listar solo LEE de Amazon; lo de importar escribe en fba_remesas (con el mismo alta que «Traer envío de Amazon»).
 *
 * LA CACHÉ: preguntar a Amazon por todos los clientes cada vez que alguien abre Remesas gastaría el cupo de la API y tardaría. El resultado de cada cliente vive 10 minutos en la memoria del servidor
 * (se pierde al reiniciar, y no pasa nada: se vuelve a preguntar) y se tira en cuanto se importa algo de ese cliente. Un `refrescar` fuerza la pregunta.
 */

const VIDA_MS = 10 * 60_000
/** Hasta cuándo se mira hacia atrás en la cuenta de Amazon: un año */
const DIAS_HACIA_ATRAS = 365

export interface ResultadoNuevos {
  clienteId: string
  comprobadoAt: string
  /** Cada uno con su `destino` (solo · historial · a_mano), según `corte` */
  nuevos: EnvioNuevo[]
  /** Desde qué día se importan solos los de este cliente (corteDeImportacion) */
  corte: string
  /** Lo que ha fallado al preguntar (un mercado caído, un token que ya no sirve…). Aun así `nuevos` trae lo que sí se ha podido leer */
  error: string | null
  /** El cliente no tiene la cuenta de Amazon conectada: no hay nada que preguntar */
  sinConexion: boolean
}

const cache = new Map<string, { en: number; r: ResultadoNuevos }>()
/** Una sola pregunta a la vez por cliente: dos pestañas abriendo Remesas no se duplican */
const enCurso = new Map<string, Promise<ResultadoNuevos>>()

export function olvidarNuevos(clienteId: string): void {
  cache.delete(clienteId)
}

async function preguntar(clienteId: string): Promise<ResultadoNuevos> {
  const service = createServiceClient()
  const ahora = new Date().toISOString()
  const { data: conexion } = await service
    .from('amazon_connections')
    .select('id, marketplace_ids, marketplaces_activos')
    .eq('client_id', clienteId)
    .eq('is_active', true)
    .limit(1)
    .maybeSingle()
  const c = conexion as { id: string; marketplace_ids: string[] | null; marketplaces_activos: string[] | null } | null
  const corte = await corteDeCliente(service, clienteId)
  if (!c) return { clienteId, comprobadoAt: ahora, nuevos: [], corte, error: null, sinConexion: true }

  const resuelta = await connectionCredentials(c.id)
  if (!resuelta) return { clienteId, comprobadoAt: ahora, nuevos: [], corte, error: 'La conexión de Amazon de este cliente ya no sirve: hay que volver a autorizarla.', sinConexion: false }

  const importados = await referenciasYaEnElErp(service, clienteId)

  const mercados = mercadosDeConexion({ marketplace_ids: c.marketplace_ids ?? [], marketplaces_activos: c.marketplaces_activos })
  const encontrados: EnvioNuevo[] = []
  const fallos: string[] = []
  for (const mercado of mercados) {
    try {
      const enAmazon = await listarEnviosDeCuenta(resuelta.credentials, mercado, DIAS_HACIA_ATRAS)
      const region = marketplaceById(mercado)?.region ?? null
      for (const e of soloNuevos(enAmazon, importados)) {
        const diaCreacion = diaDeCreacionDeEnvio(e.nombre, region)
        encontrados.push({ shipmentId: e.shipmentId.toUpperCase(), nombre: e.nombre, estado: e.estado, centro: e.centro, mercadoId: mercado, mercadoNombre: marketplaceLabel(mercado), diaCreacion, destino: destinoDeEnvio({ diaCreacion }, corte) })
      }
    } catch (e) {
      fallos.push(`${marketplaceLabel(mercado)}: ${e instanceof Error ? e.message.slice(0, 120) : 'no se ha podido consultar'}`)
    }
  }
  // Un envío no se repite: en Europa la lista es la misma en cada país y se queda el de España
  const unicos = unEnvioPorNumero(encontrados, MERCADO_ESPANA)
  await marcarLosQueSonPropuestas(service, resuelta.credentials, clienteId, unicos)
  return { clienteId, comprobadoAt: ahora, nuevos: ordenarNuevos(unicos), corte, error: fallos.length > 0 ? fallos.join(' · ') : null, sinConexion: false }
}

/** Como mucho a cuántos envíos se les miran las referencias (una pregunta a Amazon cada uno) */
const MAX_A_COMPARAR = 8

/**
 * EL «+1» QUE NO SE IBA (ShoesF, 23 dic 2026): una propuesta encajada en el ERP, el envío hecho en Seller Central y nadie la enlazó. La pasada
 * automática no lo importa (saldría dos veces) y el aviso se quedaba encendido sin decir por qué. Aquí se le pone a cada envío del aviso la
 * propuesta que es, para que «Importar pedidos» la enlace con un botón. El historial no se mira (no enciende el aviso). Si Amazon falla, el
 * envío se queda sin propuesta y no pasa nada: se ve como antes.
 */
async function marcarLosQueSonPropuestas(service: ReturnType<typeof createServiceClient>, creds: AmazonCredentials, clienteId: string, envios: EnvioNuevo[]): Promise<void> {
  const aMirar = envios.filter((e) => e.destino !== 'historial').slice(0, MAX_A_COMPARAR)
  if (aMirar.length === 0) return
  const propuestas = await propuestasAbiertas(service, clienteId).catch(() => [])
  if (propuestas.length === 0) return
  for (const e of aMirar) {
    try {
      const lineas = await lineasDeEnvio(creds, e.mercadoId, e.shipmentId)
      const p = propuestaQueSeParece(
        lineas.filter((l) => l.enviadas > 0).map((l) => l.sku),
        propuestas
      )
      if (p) e.propuesta = { id: p.propuesta.id, nombre: p.propuesta.nombre, estado: p.propuesta.estado, coinciden: p.coinciden, total: p.total }
    } catch (err) {
      console.error('[envios-nuevos] no se ha podido comparar con las propuestas', e.shipmentId, err instanceof Error ? err.message : err)
    }
  }
}

/** Desde qué día se importan solos los envíos de un cliente: su remesa ya enviada más antigua (ver corteDeImportacion) */
async function corteDeCliente(service: ReturnType<typeof createServiceClient>, clienteId: string): Promise<string> {
  const { data } = await service
    .from('fba_remesas')
    .select('fecha_envio')
    .eq('client_id', clienteId)
    .in('estado', ['enviada', 'cerrada'])
    .order('fecha_envio', { ascending: true })
    .limit(1)
  return corteDeImportacion((data?.[0] as { fecha_envio: string | null } | undefined)?.fecha_envio ?? null)
}

/** Las propuestas abiertas de un cliente con sus referencias: un envío que se les parece no se importa solo (propuestaParecida) */
export async function propuestasAbiertas(service: ReturnType<typeof createServiceClient>, clienteId: string): Promise<Array<{ id: string; nombre: string; estado: string; skus: Set<string> }>> {
  const { data: remesas } = await service.from('fba_remesas').select('id, nombre, estado, created_at').eq('client_id', clienteId).in('estado', [...FASES_PROPUESTA])
  const filas = (remesas ?? []) as Array<{ id: string; nombre: string | null; estado: string; created_at: string | null }>
  if (filas.length === 0) return []
  const { data: lineas } = await service.from('fba_remesa_lineas').select('remesa_id, sku').in('remesa_id', filas.map((r) => r.id))
  const porRemesa = new Map<string, Set<string>>()
  for (const l of (lineas ?? []) as Array<{ remesa_id: string; sku: string }>) {
    const set = porRemesa.get(l.remesa_id) ?? new Set<string>()
    set.add(l.sku)
    porRemesa.set(l.remesa_id, set)
  }
  // Sin nombre, por el día en que se creó («del 18/12»): «sin nombre» no dice cuál es
  const sinNombre = (creada: string | null) => (creada ? `del ${creada.slice(8, 10)}/${creada.slice(5, 7)}` : 'sin nombre')
  return filas
    .map((r) => ({ id: r.id, nombre: (r.nombre ?? '').trim() || sinNombre(r.created_at), estado: r.estado, skus: porRemesa.get(r.id) ?? new Set<string>() }))
    .filter((p) => p.skus.size > 0)
}

export async function enviosNuevosDeCliente(clienteId: string, opciones: { refrescar?: boolean } = {}): Promise<ResultadoNuevos> {
  const guardado = cache.get(clienteId)
  if (!opciones.refrescar && guardado && Date.now() - guardado.en < VIDA_MS) return guardado.r
  const pendiente = enCurso.get(clienteId)
  if (pendiente) return pendiente
  const p = preguntar(clienteId)
    .then((r) => {
      // Un resultado con error no se guarda tanto tiempo: que se reintente pronto
      cache.set(clienteId, { en: r.error ? Date.now() - VIDA_MS + 60_000 : Date.now(), r })
      return r
    })
    .finally(() => enCurso.delete(clienteId))
  enCurso.set(clienteId, p)
  return p
}

/** Varios clientes con como mucho `paralelo` preguntas a la vez (el cupo de Amazon es compartido) */
export async function enviosNuevosDeClientes(ids: readonly string[], paralelo = 2): Promise<ResultadoNuevos[]> {
  const salida: ResultadoNuevos[] = new Array(ids.length)
  let siguiente = 0
  async function trabajador() {
    while (siguiente < ids.length) {
      const i = siguiente++
      salida[i] = await enviosNuevosDeCliente(ids[i]).catch((e) => ({ clienteId: ids[i], comprobadoAt: new Date().toISOString(), nuevos: [], corte: corteDeImportacion(null), error: e instanceof Error ? e.message.slice(0, 160) : 'No se ha podido consultar', sinConexion: false }))
    }
  }
  await Promise.all(Array.from({ length: Math.min(paralelo, ids.length) }, trabajador))
  return salida
}

export interface ResultadoImportacion {
  importados: Array<{ shipmentId: string; id: string; referencias: number; fecha: string }>
  /** `parecida`: no se ha importado porque se parece a una propuesta abierta (solo con `propuestas`) */
  fallidos: Array<{ shipmentId: string; error: string; parecida?: true }>
}

class SeParece extends Error {}

/**
 * Importa los envíos elegidos de un cliente, uno a uno. La fecha de envío es el día que lleva el nombre del envío en Amazon («FBA STA (06/10/2026 10:17)») y, si no lo lleva, hoy.
 * Cada envío se vuelve a comprobar contra Amazon y contra el ERP (que no se haya importado entretanto): lo que llega del navegador no se da por bueno.
 */
export async function importarEnvios(opciones: {
  clienteId: string
  /** null = la importación automática */
  userId: string | null
  envios: Array<{ shipmentId: string; mercadoId: string }>
  hoy: string
  /** Solo la importación automática: el envío que se parezca a una de estas propuestas no se importa (se deja para enlazarlo a mano) */
  propuestas?: ReadonlyArray<{ nombre: string; skus: ReadonlySet<string> }>
}): Promise<ResultadoImportacion> {
  const service = createServiceClient()
  const salida: ResultadoImportacion = { importados: [], fallidos: [] }
  const { data: conexion } = await service.from('amazon_connections').select('id, marketplace_ids, marketplaces_activos').eq('client_id', opciones.clienteId).eq('is_active', true).limit(1).maybeSingle()
  const c = conexion as { id: string; marketplace_ids: string[] | null; marketplaces_activos: string[] | null } | null
  const resuelta = c ? await connectionCredentials(c.id) : null
  if (!c || !resuelta) {
    for (const e of opciones.envios) salida.fallidos.push({ shipmentId: e.shipmentId, error: 'La cuenta de Amazon de este cliente no está conectada' })
    return salida
  }
  const permitidos = mercadosDeConexion({ marketplace_ids: c.marketplace_ids ?? [], marketplaces_activos: c.marketplaces_activos })
  let transporte: Promise<number | null> | null = null
  const transporteDelCliente = () => (transporte ??= transporteMedido(service, opciones.clienteId))

  for (const e of opciones.envios) {
    try {
      if (!permitidos.includes(e.mercadoId)) throw new Error('Esa cuenta no vende en ese mercado')
      if ((await referenciasYaEnElErp(service, opciones.clienteId)).has(e.shipmentId.trim().toUpperCase())) throw new Error('Ya estaba en el ERP')
      const info = (await estadoDeEnvios(resuelta.credentials, e.mercadoId, [e.shipmentId])).get(e.shipmentId)
      if (!info) throw new Error('Amazon ya no lo reconoce')
      if (ESTADOS_ENVIO_ANULADO.includes(info.estado)) throw new Error(`Está cancelado en Amazon (${info.estado})`)
      const { crudas, lineas } = await lineasConNombre(service, resuelta.credentials, c.id, e.mercadoId, e.shipmentId)
      if (crudas === 0 || lineas.length === 0) throw new Error('Amazon no devuelve ninguna referencia con unidades')
      const parecida = opciones.propuestas?.length ? propuestaParecida(lineas.map((l) => l.sku), opciones.propuestas) : null
      if (parecida) throw new SeParece(`Se parece a la propuesta «${parecida}»: si es ella, enlázala desde Propuestas en vez de importarla`)
      const fecha = await fechaDeSalida(service, { connectionId: c.id, shipmentId: e.shipmentId, nombre: info.nombre, region: marketplaceById(e.mercadoId)?.region ?? null, hoy: opciones.hoy, transporte: transporteDelCliente })
      const id = await crearRemesaDeEnvio(service, { clienteId: opciones.clienteId, connectionId: c.id, mercado: e.mercadoId, shipmentId: e.shipmentId, nombre: info.nombre, fecha, estadoAmazon: info.estado, lineas, userId: opciones.userId })
      salida.importados.push({ shipmentId: e.shipmentId, id, referencias: lineas.length, fecha })
    } catch (err) {
      salida.fallidos.push({ shipmentId: e.shipmentId, error: err instanceof Error ? err.message.slice(0, 200) : 'No se ha podido importar', ...(err instanceof SeParece ? { parecida: true as const } : {}) })
    }
  }
  if (salida.importados.length > 0) olvidarNuevos(opciones.clienteId)
  return salida
}

/**
 * EL DÍA EN QUE SALIÓ UN ENVÍO QUE SE IMPORTA. Antes, sin el «(dd/mm/aaaa hh:mm)» de Amazon en el nombre, era el día de la importación: los 121
 * envíos de Abril Store que se trajeron el 11 dic 2026 (de nov 2025 a nov 2026) salieron todos «el 11 dic», y el inventario decía «59 de camino
 * · 11 dic» de uno del 15 jun. Ahora, por orden: la fecha de Amazon en el nombre; la que escribe el cliente («… - 15/06»), que no puede ser
 * posterior a la primera entrada en el almacén; la primera entrada menos el transporte que tarda este cliente; y, si Amazon no ha recibido
 * nada, hoy (un envío nuevo de verdad).
 */
async function fechaDeSalida(
  service: ReturnType<typeof createServiceClient>,
  e: { connectionId: string; shipmentId: string; nombre: string | null; region: AmazonRegion | null; hoy: string; transporte: () => Promise<number | null> },
): Promise<string> {
  const deAmazon = diaDeCreacionDeEnvio(e.nombre, e.region)
  if (deAmazon) return deAmazon
  const { data } = await service
    .from('fba_movimientos')
    .select('fecha')
    .eq('connection_id', e.connectionId)
    .eq('referencia', e.shipmentId)
    .eq('tipo', 'Receipts')
    .order('fecha', { ascending: true })
    .limit(1)
  const primerRecibo = ((data ?? []) as Array<{ fecha: string | null }>)[0]?.fecha?.slice(0, 10) ?? null
  // Sin nada recibido el tope es hoy y la fecha puede ser más vieja (un envío que nunca llegó)
  const delCliente = diaEnNombreDeEnvio(e.nombre, primerRecibo ?? e.hoy, e.region, primerRecibo ? 90 : 365)
  if (delCliente) return delCliente
  if (!primerRecibo) return e.hoy
  const dias = (await e.transporte()) ?? 0
  return new Date(Date.parse(`${primerRecibo}T00:00:00Z`) - dias * 86_400_000).toISOString().slice(0, 10)
}

/** El transporte mediano del cliente (salida → primera entrada) con sus remesas ya en el ERP; null si no hay con qué medirlo */
async function transporteMedido(service: ReturnType<typeof createServiceClient>, clienteId: string): Promise<number | null> {
  const { data } = await service
    .from('fba_remesas')
    .select('fecha_envio, llegada_at')
    .eq('client_id', clienteId)
    .in('estado', ['enviada', 'cerrada'])
    .not('llegada_at', 'is', null)
    .order('fecha_envio', { ascending: false })
    .limit(60)
  return medirTransporte(((data ?? []) as Array<{ fecha_envio: string | null; llegada_at: string | null }>).map((r) => ({ fechaEnvio: r.fecha_envio, primerReceipt: r.llegada_at?.slice(0, 10) ?? null })))
}

/**
 * Los números de envío de Amazon que ya están en el ERP para este cliente: la referencia de cada remesa y TODOS los FBA de sus envíos por la API
 * (fba_envios). Una remesa que Amazon reparte en dos centros tiene FBA1 y FBA2; antes solo contaba el primero y FBA2 salía como «envío nuevo»: al
 * importarlo, sus unidades contaban dos veces en el FIFO, el stock y el plan.
 */
async function referenciasYaEnElErp(service: ReturnType<typeof createServiceClient>, clienteId: string): Promise<Set<string>> {
  const { data: remesas } = await service.from('fba_remesas').select('id, referencia_envio').eq('client_id', clienteId)
  const filas = (remesas ?? []) as Array<{ id: string; referencia_envio: string | null }>
  const salida = new Set(filas.map((r) => (r.referencia_envio ?? '').trim().toUpperCase()).filter(Boolean))
  const ids = filas.map((r) => r.id)
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await service.from('fba_envios').select('confirmation_id, shipment_id').in('remesa_id', ids.slice(i, i + 200))
    if (error) break // sin la 310 no hay tabla: solo cuentan las referencias
    for (const e of (data ?? []) as Array<{ confirmation_id: string | null; shipment_id: string | null }>) {
      for (const x of [e.confirmation_id, e.shipment_id]) if (x && x.trim()) salida.add(x.trim().toUpperCase())
    }
  }
  return salida
}

/**
 * AMAZON ADS · LA LECTURA AUTOMÁTICA DE SPONSORED BRANDS Y SPONSORED DISPLAY (fase 1, 7 dic 2026). SOLO SERVIDOR. Solo LEE de Amazon; escribe únicamente en
 * las tablas de la migración 379.
 *
 * La misma máquina que la de Products (sincronizar.ts), con su propia fila de estado para que un fallo de Brands o Display no toque nunca la lectura de
 * Products (de la que viven el motor y el agente):
 *
 *     reposo ──(han pasado 3 h, o nunca se ha leído, o «Actualizar»)──▶ pide los 5 informes ──▶ esperando
 *     esperando ──(listos)──▶ descarga y guarda ──▶ reposo
 *               └─(llevan más de 25 min)──▶ apunta el error ──▶ reposo (se reintenta a los 30 min)
 *
 * Informes: campañas de Brands y de Display, sus palabras clave y segmentaciones, y los términos de búsqueda de Brands. La primera vez 60 días, después 14
 * (Amazon corrige la atribución de Brands y Display durante 14 días). Se conservan 90.
 *
 * Un informe que Amazon no acepta (una cuenta sin Brands, por ejemplo) NO es un error de la lectura: se guarda lo demás y queda una nota. Las notas empiezan
 * por PREFIJO_NOTA y no adelantan el reintento.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { llamarAds } from './datos'
import { AdsError } from './oauth'
import { descargarCrudas, estadoDeInforme, periodosDe, periodosDelRango, type Periodo } from './rendimiento'
import { debeEmpezar, periodosAPedir, cuentasASincronizar, type CuentaParaSincronizar } from './sincronizar'
import { pedirInformeSbSd } from './sbsd-informes'
import {
  INFORMES_SBSD,
  estadoNormalizado,
  filasCampanaSbSd,
  filasObjetivoSbSd,
  filasTerminoSb,
  sumarPorClave,
  textoDeExpresionSd,
  tipoDeSegmentacion,
  type ClaseDeInforme,
  type FilaSbSd,
  type TipoDeSegmentacionSbSd,
} from './sbsd-calculo'

const ESPERA_MAXIMA_MS = 25 * 60_000
const DIAS_QUE_SE_CONSERVAN = 90
export const PREFIJO_NOTA = 'Nota: '

const desplazar = (dia: string, dias: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10)
const hoyUTC = () => new Date().toISOString().slice(0, 10)
const textoDe = (e: unknown) => (e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e))

/**
 * LO QUE AMAZON ACEPTA AL LISTAR EN BRANDS (v3). Con `application/json` contesta 406 (visto el 8 dic 2026 en la de vídeo de Creative Toys: el agente no veía ni las keywords ni
 * las negativas). La v3.2 es la única que trae las keywords de los grupos de vídeo. Se prueban en orden con conTipos.
 */
export const TIPOS_SB_KEYWORDS = ['application/vnd.sbkeyword.v3.2+json', 'application/vnd.sbkeyword.v3+json', 'application/json'] as const
export const TIPOS_SB_NEGATIVAS = ['application/vnd.sbnegativekeyword.v3.2+json', 'application/vnd.sbnegativekeyword.v3+json', 'application/json'] as const
export const TIPOS_SB_LISTA_TARGETS = ['application/vnd.sblisttargetsresponse.v3.2+json', 'application/vnd.sblisttargetsresponse.v3+json', 'application/json'] as const

/** Un error de Amazon que dice que el tipo de contenido no es el que espera (415/406): entonces se prueba con el siguiente */
export const esDeTipo = (e: unknown) => e instanceof AdsError && (e.estado === 415 || e.estado === 406)

/** Llama probando varias cabeceras Accept, por si Amazon no admite la primera (pasa con las APIs que no documentan bien su tipo) */
export async function conTipos<T>(tipos: readonly string[], llamada: (accept: string) => Promise<T>): Promise<T> {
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

type InformeSbSd = { id: string; clase: ClaseDeInforme; desde: string; hasta: string; rechazado?: string; podadas?: string[] }

interface FilaEstado {
  estado: 'reposo' | 'esperando'
  informes: InformeSbSd[]
  pedido_at: string | null
  ultimo_ok_at: string | null
  datos_desde: string | null
  datos_hasta: string | null
  error: string | null
  intentos: number
}

async function leerEstado(perfilId: string): Promise<FilaEstado | null> {
  const { data, error } = await createServiceClient().from('ads_sbsd_sincronizacion').select('estado, informes, pedido_at, ultimo_ok_at, datos_desde, datos_hasta, error, intentos').eq('perfil_id', perfilId).maybeSingle()
  if (error) throw error
  return (data as unknown as FilaEstado | null) ?? null
}

async function guardarEstado(perfilId: string, cambios: Partial<FilaEstado>): Promise<void> {
  const { error } = await createServiceClient()
    .from('ads_sbsd_sincronizacion')
    .upsert({ perfil_id: perfilId, ...cambios, updated_at: new Date().toISOString() }, { onConflict: 'perfil_id' })
  if (error) throw error
}

const QUE: Record<ClaseDeInforme, string> = {
  'sb-campanas': 'campañas de Brands',
  'sd-campanas': 'campañas de Display',
  'sb-objetivos': 'palabras clave de Brands',
  'sd-objetivos': 'segmentaciones de Display',
  'sb-terminos': 'términos de búsqueda de Brands',
}

async function upsertPorLotes(tabla: string, filas: ReadonlyArray<Record<string, unknown>>, onConflict: string): Promise<void> {
  const s = createServiceClient()
  for (let i = 0; i < filas.length; i += 500) {
    const { error } = await s.from(tabla).upsert(filas.slice(i, i + 500), { onConflict })
    if (error) throw error
  }
}

/** Guarda las filas de un informe ya descargado en su tabla. Devuelve cuántas */
async function guardar(perfilId: string, clase: ClaseDeInforme, crudas: Array<Record<string, unknown>>): Promise<number> {
  const ahora = new Date().toISOString()
  const r2 = (n: number) => Number(n.toFixed(2))
  if (clase === 'sb-campanas' || clase === 'sd-campanas') {
    const filas = sumarPorClave(filasCampanaSbSd(crudas, clase === 'sb-campanas' ? 'sb' : 'sd'), (f) => `${f.fecha}|${f.campaignId}`)
    await upsertPorLotes(
      'ads_sbsd_diario',
      filas.map((f) => ({
        perfil_id: perfilId,
        fecha: f.fecha,
        campaign_id: f.campaignId,
        producto: f.producto,
        nombre: f.nombre.slice(0, 300),
        estado: f.estado,
        presupuesto: f.presupuesto,
        impresiones: Math.round(f.impresiones),
        clics: Math.round(f.clics),
        gasto: r2(f.gasto),
        ventas: r2(f.ventas),
        pedidos: Math.round(f.pedidos),
        unidades: Math.round(f.unidades),
        ventas_nuevos: f.ventasNuevos == null ? null : r2(f.ventasNuevos),
        pedidos_nuevos: f.pedidosNuevos == null ? null : Math.round(f.pedidosNuevos),
        actualizado_at: ahora,
      })),
      'perfil_id,fecha,campaign_id',
    )
    return filas.length
  }
  if (clase === 'sb-objetivos' || clase === 'sd-objetivos') {
    const filas = sumarPorClave(filasObjetivoSbSd(crudas, clase === 'sb-objetivos' ? 'sb' : 'sd'), (f) => `${f.fecha}|${f.objetivoId}`)
    await upsertPorLotes(
      'ads_sbsd_objetivos_diario',
      filas.map((f) => ({
        perfil_id: perfilId,
        fecha: f.fecha,
        objetivo_id: f.objetivoId,
        producto: f.producto,
        campaign_id: f.campaignId,
        ad_group_id: f.adGroupId,
        texto: f.texto.slice(0, 400),
        coincidencia: f.coincidencia,
        tipo: f.tipo,
        impresiones: Math.round(f.impresiones),
        clics: Math.round(f.clics),
        gasto: r2(f.gasto),
        ventas: r2(f.ventas),
        pedidos: Math.round(f.pedidos),
        unidades: Math.round(f.unidades),
        actualizado_at: ahora,
      })),
      'perfil_id,fecha,objetivo_id',
    )
    return filas.length
  }
  const filas = sumarPorClave(filasTerminoSb(crudas), (f) => `${f.fecha}|${f.campaignId}|${f.keywordId}|${f.termino}`)
  await upsertPorLotes(
    'ads_sbsd_terminos_diario',
    filas.map((f) => ({
      perfil_id: perfilId,
      fecha: f.fecha,
      campaign_id: f.campaignId,
      keyword_id: f.keywordId,
      termino: f.termino.slice(0, 400),
      ad_group_id: f.adGroupId,
      keyword: f.keyword,
      coincidencia: f.coincidencia,
      impresiones: Math.round(f.impresiones),
      clics: Math.round(f.clics),
      gasto: r2(f.gasto),
      ventas: r2(f.ventas),
      pedidos: Math.round(f.pedidos),
      actualizado_at: ahora,
    })),
    'perfil_id,fecha,campaign_id,keyword_id,termino',
  )
  return filas.length
}

export type ResultadoSbSd = { accion: 'nada' | 'pedido' | 'esperando' | 'guardado' | 'error'; detalle?: string }

/** DA UN PASO en la lectura de Brands y Display de una cuenta. Nunca espera a Amazon. Lanza solo si la base falla (o falta la 379) */
export async function avanzarSbSd(cuenta: CuentaParaSincronizar, opciones: { forzar?: boolean } = {}): Promise<ResultadoSbSd> {
  const ahora = Date.now()
  const estado = await leerEstado(cuenta.id)
  try {
    // ---------- hay informes pedidos: ¿están? ----------
    if (estado?.estado === 'esperando' && estado.informes.length > 0) {
      const pedidoAt = estado.pedido_at ? Date.parse(estado.pedido_at) : ahora
      const conId = estado.informes.filter((i) => i.id && !i.rechazado)
      const estados = await Promise.all(conId.map((i) => estadoDeInforme(cuenta.conexionId, cuenta.profileId, i.id).catch((e) => ({ estado: 'FAILED', detalle: textoDe(e) }) as Awaited<ReturnType<typeof estadoDeInforme>>)))
      const pendientes = estados.some((e) => e.estado !== 'COMPLETED' && e.estado !== 'FAILED')
      if (pendientes && ahora - pedidoAt < ESPERA_MAXIMA_MS) return { accion: 'esperando' }

      const notas: string[] = []
      for (const i of estado.informes.filter((x) => x.rechazado)) notas.push(`${QUE[i.clase]}: Amazon no ha aceptado el informe (${i.rechazado})`)
      let guardadas = 0
      let fallos = 0
      for (let k = 0; k < conId.length; k++) {
        const inf = conId[k]
        const e = estados[k]
        if (e.estado !== 'COMPLETED' || !e.url) {
          fallos++
          notas.push(`${QUE[inf.clase]}: ${e.estado === 'FAILED' ? `Amazon no ha podido generar el informe${e.detalle ? ` (${e.detalle})` : ''}` : 'Amazon ha tardado más de 25 minutos'}`)
          continue
        }
        try {
          guardadas += await guardar(cuenta.id, inf.clase, await descargarCrudas(e.url))
        } catch (err) {
          if (isMissingSchema(err)) throw err
          fallos++
          notas.push(`${QUE[inf.clase]}: no se ha podido guardar (${textoDe(err).slice(0, 120)})`)
        }
      }
      const s = createServiceClient()
      const corte = desplazar(hoyUTC(), -DIAS_QUE_SE_CONSERVAN)
      await Promise.all(['ads_sbsd_diario', 'ads_sbsd_objetivos_diario', 'ads_sbsd_terminos_diario'].map((t) => s.from(t).delete().eq('perfil_id', cuenta.id).lt('fecha', corte)))

      const deCampanas = conId.filter((i) => i.clase === 'sb-campanas' || i.clase === 'sd-campanas')
      const desde = deCampanas.map((i) => i.desde).sort()[0] ?? null
      const hasta = deCampanas.map((i) => i.hasta).sort().slice(-1)[0] ?? null
      // Nada de nada: ni un informe ha llegado. Eso sí es un error (se reintenta a los 30 min)
      const todoMal = conId.length === 0 || fallos === conId.length
      await guardarEstado(cuenta.id, {
        estado: 'reposo',
        informes: [],
        ...(todoMal
          ? { error: (notas.join(' · ') || 'Amazon no ha dado ningún informe.').slice(0, 500), intentos: (estado.intentos ?? 0) + 1, pedido_at: new Date(ahora).toISOString() }
          : {
              ultimo_ok_at: new Date().toISOString(),
              datos_desde: estado.datos_desde && desde && estado.datos_desde < desde ? estado.datos_desde : desde,
              datos_hasta: hasta,
              error: notas.length ? `${PREFIJO_NOTA}${notas.join(' · ')}`.slice(0, 500) : null,
              intentos: 0,
            }),
      })
      return todoMal ? { accion: 'error', detalle: notas[0] } : { accion: 'guardado', detalle: `${guardadas} filas${notas.length ? ` (${notas.length} notas)` : ''}` }
    }

    // ---------- en reposo: ¿toca empezar? ----------
    const errorReal = estado?.error && !estado.error.startsWith(PREFIJO_NOTA) ? estado.error : null
    const toca = debeEmpezar({
      ultimoOkAt: estado?.ultimo_ok_at ? Date.parse(estado.ultimo_ok_at) : null,
      pedidoAt: estado?.pedido_at ? Date.parse(estado.pedido_at) : null,
      hayError: Boolean(errorReal),
      ahora,
      forzar: Boolean(opciones.forzar),
    })
    if (!toca) return { accion: 'nada' }

    const primera = !estado?.ultimo_ok_at
    const periodos = periodosAPedir(hoyUTC(), primera)
    const informes: InformeSbSd[] = []
    let cortadoPorCupo = false
    for (const p of periodos)
      for (const c of INFORMES_SBSD) {
        if (cortadoPorCupo) {
          informes.push({ id: '', clase: c.clase, desde: p.desde, hasta: p.hasta, rechazado: 'Amazon ha cortado por cupo; se pide en la lectura siguiente' })
          continue
        }
        try {
          const r = await pedirInformeSbSd(cuenta.conexionId, cuenta.profileId, c, p)
          informes.push({ id: r.id, clase: c.clase, desde: p.desde, hasta: p.hasta, ...(r.podadas.length ? { podadas: r.podadas } : {}) })
        } catch (e) {
          const texto = textoDe(e)
          if (e instanceof AdsError && (e.estado === 429 || /\b429\b|throttl/i.test(texto))) cortadoPorCupo = true
          informes.push({ id: '', clase: c.clase, desde: p.desde, hasta: p.hasta, rechazado: texto.slice(0, 160) })
        }
      }
    if (!informes.some((i) => i.id)) {
      await guardarEstado(cuenta.id, { estado: 'reposo', informes: [], error: `Amazon no ha aceptado ningún informe de Brands ni de Display (${informes[0]?.rechazado ?? ''})`.slice(0, 500), intentos: (estado?.intentos ?? 0) + 1, pedido_at: new Date(ahora).toISOString() })
      return { accion: 'error', detalle: informes[0]?.rechazado }
    }
    await guardarEstado(cuenta.id, { estado: 'esperando', informes, pedido_at: new Date(ahora).toISOString() })
    return { accion: 'pedido', detalle: primera ? 'primera lectura (60 días)' : 'repaso de 14 días' }
  } catch (error) {
    if (isMissingSchema(error) || !(error instanceof AdsError)) throw error
    await guardarEstado(cuenta.id, { estado: 'reposo', informes: [], error: error.message.slice(0, 500), intentos: (estado?.intentos ?? 0) + 1, pedido_at: new Date(ahora).toISOString() }).catch(() => undefined)
    return { accion: 'error', detalle: error.message }
  }
}

/** Las cuentas con algo que hacer en Brands y Display ahora mismo. Sin la 379, ninguna */
export async function cuentasConTrabajoSbSd(): Promise<CuentaParaSincronizar[]> {
  const cuentas = await cuentasASincronizar()
  if (!cuentas.length) return []
  const { data, error } = await createServiceClient().from('ads_sbsd_sincronizacion').select('perfil_id, estado, pedido_at, ultimo_ok_at, error').in('perfil_id', cuentas.map((c) => c.id))
  if (error) {
    if (isMissingSchema(error)) return []
    throw error
  }
  const por = new Map(((data ?? []) as Array<{ perfil_id: string; estado: string; pedido_at: string | null; ultimo_ok_at: string | null; error: string | null }>).map((r) => [r.perfil_id, r]))
  const ahora = Date.now()
  return cuentas.filter((c) => {
    const e = por.get(c.id)
    if (e?.estado === 'esperando') return true
    const errorReal = e?.error && !e.error.startsWith(PREFIJO_NOTA)
    return debeEmpezar({ ultimoOkAt: e?.ultimo_ok_at ? Date.parse(e.ultimo_ok_at) : null, pedidoAt: e?.pedido_at ? Date.parse(e.pedido_at) : null, hayError: Boolean(errorReal), ahora, forzar: false })
  })
}

/* ============================================================================================================================================================
 * LEER LO GUARDADO
 * ============================================================================================================================================================ */

export interface GuardadoSbSd {
  /** Falta la migración 379 */
  sinMigracion: boolean
  hayDatos: boolean
  sincronizando: boolean
  actualizadoAt: string | null
  /** Un error de verdad (la lectura no ha salido) o una nota (algún informe no ha llegado) */
  error: string | null
  periodos: { actual: Periodo; anterior: Periodo }
  actual: FilaSbSd[]
  anterior: FilaSbSd[]
}

export async function leerGuardadoSbSd(perfilId: string, dias: number, rango?: Periodo | null): Promise<GuardadoSbSd> {
  const p = rango ? periodosDelRango(rango) : periodosDe(hoyUTC(), dias)
  const vacio: GuardadoSbSd = { sinMigracion: false, hayDatos: false, sincronizando: false, actualizadoAt: null, error: null, periodos: p, actual: [], anterior: [] }
  let estado: FilaEstado | null
  try {
    estado = await leerEstado(perfilId)
  } catch (e) {
    if (isMissingSchema(e)) return { ...vacio, sinMigracion: true }
    throw e
  }
  const s = createServiceClient()
  const filas: FilaSbSd[] = []
  for (let desde = 0; desde < 20_000; desde += 1000) {
    const { data, error } = await s
      .from('ads_sbsd_diario')
      .select('fecha, campaign_id, producto, nombre, estado, presupuesto, impresiones, clics, gasto, ventas, pedidos, unidades, ventas_nuevos, pedidos_nuevos')
      .eq('perfil_id', perfilId)
      .gte('fecha', p.anterior.desde)
      .lte('fecha', p.actual.hasta)
      .order('fecha')
      .order('campaign_id')
      .range(desde, desde + 999)
    if (error) throw error
    for (const r of (data ?? []) as Array<Record<string, unknown>>)
      filas.push({
        fecha: String(r.fecha),
        campaignId: String(r.campaign_id),
        producto: r.producto === 'sd' ? 'sd' : 'sb',
        nombre: String(r.nombre ?? ''),
        estado: estadoNormalizado(r.estado),
        presupuesto: r.presupuesto == null ? null : Number(r.presupuesto),
        impresiones: Number(r.impresiones),
        clics: Number(r.clics),
        gasto: Number(r.gasto),
        ventas: Number(r.ventas),
        pedidos: Number(r.pedidos),
        unidades: Number(r.unidades),
        ventasNuevos: r.ventas_nuevos == null ? null : Number(r.ventas_nuevos),
        pedidosNuevos: r.pedidos_nuevos == null ? null : Number(r.pedidos_nuevos),
      })
    if (!data || data.length < 1000) break
  }
  return {
    sinMigracion: false,
    hayDatos: Boolean(estado?.ultimo_ok_at),
    sincronizando: estado?.estado === 'esperando',
    actualizadoAt: estado?.ultimo_ok_at ?? null,
    error: estado?.error ?? null,
    periodos: p,
    actual: filas.filter((f) => f.fecha >= p.actual.desde),
    anterior: filas.filter((f) => f.fecha <= p.anterior.hasta),
  }
}

/* ============================================================================================================================================================
 * EN VIVO: LA LISTA DE CAMPAÑAS (estado y presupuesto de ahora) Y LAS PUJAS DE UNA CAMPAÑA
 * ============================================================================================================================================================ */

export interface CampanaSbSd {
  campaignId: string
  nombre: string
  producto: 'sb' | 'sd'
  estado: 'ENABLED' | 'PAUSED' | 'ARCHIVED' | null
  presupuesto: number | null
}

const T_SB_CAMPANA = 'application/vnd.sbcampaignresource.v4+json'

/** Las campañas de Brands y Display de la cuenta, en vivo. Si una de las dos listas falla se sigue con la otra y se dice en `avisos` */
export async function campanasSbSdEnVivo(conexionId: string, profileId: number): Promise<{ campanas: CampanaSbSd[]; avisos: string[] }> {
  const campanas: CampanaSbSd[] = []
  const avisos: string[] = []
  const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v && Number.isFinite(Number(v)) ? Number(v) : null)
  await Promise.all([
    (async () => {
      try {
        let token: string | undefined
        for (let pagina = 0; pagina < 5; pagina++) {
          const r = await llamarAds<{ campaigns?: Array<Record<string, unknown>>; nextToken?: string }>(conexionId, '/sb/v4/campaigns/list', {
            perfilId: profileId,
            metodo: 'POST',
            cabeceras: { Accept: T_SB_CAMPANA, 'Content-Type': T_SB_CAMPANA },
            cuerpo: { maxResults: 100, ...(token ? { nextToken: token } : {}) },
          })
          for (const c of r.campaigns ?? []) campanas.push({ campaignId: String(c.campaignId ?? ''), nombre: String(c.name ?? '(sin nombre)'), producto: 'sb', estado: estadoNormalizado(c.state), presupuesto: numero(c.budget) })
          token = r.nextToken
          if (!token) break
        }
      } catch (e) {
        avisos.push(`Brands: no se ha podido leer la lista en vivo (${textoDe(e).slice(0, 120)})`)
      }
    })(),
    (async () => {
      try {
        for (let inicio = 0; inicio < 2500; inicio += 500) {
          const r = await llamarAds<Array<Record<string, unknown>>>(conexionId, `/sd/campaigns?stateFilter=enabled,paused,archived&count=500&startIndex=${inicio}`, { perfilId: profileId, cabeceras: { Accept: 'application/json' } })
          const lista = Array.isArray(r) ? r : []
          for (const c of lista) campanas.push({ campaignId: String(c.campaignId ?? ''), nombre: String(c.name ?? '(sin nombre)'), producto: 'sd', estado: estadoNormalizado(c.state), presupuesto: numero(c.budget) })
          if (lista.length < 500) break
        }
      } catch (e) {
        avisos.push(`Display: no se ha podido leer la lista en vivo (${textoDe(e).slice(0, 120)})`)
      }
    })(),
  ])
  return { campanas: campanas.filter((c) => c.campaignId), avisos }
}

export interface ObjetivoDeCampanaSbSd {
  id: string
  texto: string
  coincidencia: string | null
  tipo: TipoDeSegmentacionSbSd
  estado: 'ENABLED' | 'PAUSED' | 'ARCHIVED' | null
  puja: number | null
  impresiones: number
  clics: number
  gasto: number
  ventas: number
  pedidos: number
}

export interface TerminoDeCampanaSb {
  termino: string
  keyword: string | null
  coincidencia: string | null
  impresiones: number
  clics: number
  gasto: number
  ventas: number
  pedidos: number
}

export interface DetalleSbSd {
  periodo: Periodo
  objetivos: ObjetivoDeCampanaSbSd[]
  terminos: TerminoDeCampanaSb[]
  /** Si no se han podido leer las pujas y estados en vivo */
  aviso: string | null
}

/** Las palabras clave o segmentaciones de una campaña de Brands o Display (cifras del periodo + puja y estado en vivo si Amazon los da) y, en Brands, sus términos de búsqueda */
export async function detalleSbSd(cuenta: { id: string; conexionId: string; profileId: number }, campaignId: string, producto: 'sb' | 'sd', periodo: Periodo): Promise<DetalleSbSd> {
  const s = createServiceClient()
  const leerTodo = async (tabla: string, columnas: string) => {
    const filas: Array<Record<string, unknown>> = []
    for (let d = 0; d < 20_000; d += 1000) {
      const { data, error } = await s.from(tabla).select(columnas).eq('perfil_id', cuenta.id).eq('campaign_id', campaignId).gte('fecha', periodo.desde).lte('fecha', periodo.hasta).range(d, d + 999)
      if (error) throw error
      filas.push(...((data ?? []) as unknown as Array<Record<string, unknown>>))
      if (!data || data.length < 1000) break
    }
    return filas
  }
  const [objs, terms, vivo] = await Promise.all([
    leerTodo('ads_sbsd_objetivos_diario', 'objetivo_id, texto, coincidencia, tipo, impresiones, clics, gasto, ventas, pedidos'),
    producto === 'sb' ? leerTodo('ads_sbsd_terminos_diario', 'termino, keyword, coincidencia, impresiones, clics, gasto, ventas, pedidos') : Promise.resolve([]),
    objetivosEnVivo(cuenta.conexionId, cuenta.profileId, campaignId, producto),
  ])

  const por = new Map<string, ObjetivoDeCampanaSbSd>()
  for (const r of objs) {
    const id = String(r.objetivo_id)
    const x = por.get(id) ?? { id, texto: String(r.texto ?? ''), coincidencia: (r.coincidencia as string | null) ?? null, tipo: (r.tipo as TipoDeSegmentacionSbSd) ?? 'otra', estado: null, puja: null, impresiones: 0, clics: 0, gasto: 0, ventas: 0, pedidos: 0 }
    x.impresiones += Number(r.impresiones)
    x.clics += Number(r.clics)
    x.gasto += Number(r.gasto)
    x.ventas += Number(r.ventas)
    x.pedidos += Number(r.pedidos)
    por.set(id, x)
  }
  // Las de la lista en vivo: dan la puja y el estado, y traen también las que no han tenido impresiones en el periodo
  for (const v of vivo.objetivos) {
    const x = por.get(v.id)
    if (x) {
      x.estado = v.estado
      x.puja = v.puja
      if (!x.texto) x.texto = v.texto
    } else por.set(v.id, { ...v, impresiones: 0, clics: 0, gasto: 0, ventas: 0, pedidos: 0 })
  }

  const porTermino = new Map<string, TerminoDeCampanaSb>()
  for (const r of terms) {
    const k = `${r.termino}|${r.keyword ?? ''}`
    const x = porTermino.get(k) ?? { termino: String(r.termino), keyword: (r.keyword as string | null) ?? null, coincidencia: (r.coincidencia as string | null) ?? null, impresiones: 0, clics: 0, gasto: 0, ventas: 0, pedidos: 0 }
    x.impresiones += Number(r.impresiones)
    x.clics += Number(r.clics)
    x.gasto += Number(r.gasto)
    x.ventas += Number(r.ventas)
    x.pedidos += Number(r.pedidos)
    porTermino.set(k, x)
  }
  return {
    periodo,
    objetivos: [...por.values()].sort((a, b) => b.gasto - a.gasto || b.impresiones - a.impresiones),
    terminos: [...porTermino.values()].sort((a, b) => b.gasto - a.gasto || b.clics - a.clics),
    aviso: vivo.aviso,
  }
}

async function objetivosEnVivo(conexionId: string, profileId: number, campaignId: string, producto: 'sb' | 'sd'): Promise<{ objetivos: Array<Omit<ObjetivoDeCampanaSbSd, 'impresiones' | 'clics' | 'gasto' | 'ventas' | 'pedidos'>>; aviso: string | null }> {
  const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
  try {
    if (producto === 'sb') {
      const r = await conTipos(TIPOS_SB_KEYWORDS, (accept) =>
        llamarAds<Array<Record<string, unknown>>>(conexionId, `/sb/keywords?campaignIdFilter=${encodeURIComponent(campaignId)}&count=1000`, { perfilId: profileId, cabeceras: { Accept: accept } })
      )
      return {
        objetivos: (Array.isArray(r) ? r : []).map((k) => ({
          id: String(k.keywordId ?? ''),
          texto: String(k.keywordText ?? ''),
          coincidencia: k.matchType ? String(k.matchType).toUpperCase() : null,
          tipo: 'keyword' as const,
          estado: estadoNormalizado(k.state),
          puja: numero(k.bid),
        })),
        aviso: null,
      }
    }
    const r = await llamarAds<Array<Record<string, unknown>>>(conexionId, `/sd/targets?campaignIdFilter=${encodeURIComponent(campaignId)}&count=1000`, { perfilId: profileId, cabeceras: { Accept: 'application/json' } })
    return {
      objetivos: (Array.isArray(r) ? r : []).map((t) => {
        const expr = t.resolvedExpression ?? t.expression ?? ''
        return { id: String(t.targetId ?? ''), texto: textoDeExpresionSd(expr), coincidencia: null, tipo: tipoDeSegmentacion({ expresion: JSON.stringify(expr) }), estado: estadoNormalizado(t.state), puja: numero(t.bid) }
      }),
      aviso: null,
    }
  } catch (e) {
    return { objetivos: [], aviso: `No se han podido leer las pujas en vivo (${textoDe(e).slice(0, 100)}). Las cifras sí son las de los informes.` }
  }
}

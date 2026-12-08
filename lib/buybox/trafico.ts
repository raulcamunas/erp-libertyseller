import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { connectionCredentials } from '@/lib/amazon/data'
import { spApiRequest } from '@/lib/amazon/sp-api'
import { AmazonApiError } from '@/lib/amazon/errors'
import { consultarInforme, descargarInforme } from '@/lib/plataforma/amazon/informes'
import { filasDelInforme } from '@/lib/trafico/calculo'
import { hay380, leerConfig, mercadosDe } from './servidor'
import { tocaPedir, type SyncTrafico } from './fuentes-fba'

/**
 * BUY BOX · LAS VISITAS DE CADA LISTING, para el estudio «Mándalo a FBA». SOLO SERVIDOR. Solo LEE de Amazon.
 *
 * El informe de Ventas y tráfico de Seller Central (GET_SALES_AND_TRAFFIC_REPORT, por ASIN hijo) de los 30 días hasta ayer, de cada cuenta y país
 * vigilados por el motor: visitas (las de la página del producto, de todos los compradores), sesiones, el % de las visitas con la Buy Box nuestra,
 * unidades y ventas. Una vez al día (20 h). Máquina de estados en bb_trafico_sync: reposo → pedido → (en otra pasada) recogido → reposo.
 * Nunca espera a Amazon; un «límite de peticiones» no es un error (se sigue en la pasada siguiente).
 */

type Servicio = ReturnType<typeof createServiceClient>

const ESPERA_MAXIMA_MS = 2 * 3_600_000
const MAX_PEDIDOS = 2
export const DIAS_TRAFICO = 30

type Sync = SyncTrafico

const diaEnEspana = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(d)
const hoyEnEspana = () => diaEnEspana(new Date())
const sumarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

const textoDeError = (err: unknown): string =>
  err instanceof AmazonApiError && err.kind === 'permisos'
    ? 'Sin acceso al informe de Ventas y tráfico: a la app de Amazon del ERP le falta el rol de análisis.'
    : err instanceof AmazonApiError ? err.humanMessage : err instanceof Error ? err.message : String(err)

export interface ResultadoTrafico { pedidos: number; guardados: number; errores: string[] }

/** Una pasada: recoge lo que Amazon ya tiene y pide lo que toca. `hastaMs`: hora a la que hay que parar */
export async function avanzarTrafico(hastaMs: number, s: Servicio = createServiceClient()): Promise<ResultadoTrafico> {
  const r: ResultadoTrafico = { pedidos: 0, guardados: 0, errores: [] }
  if (!(await hay380(s))) return r
  const { data: vigiladas } = await s.from('bb_config').select('connection_id').eq('vigilar', true)
  const ids = ((vigiladas ?? []) as Array<{ connection_id: string }>).map((c) => c.connection_id)
  if (ids.length === 0) return r
  const { data: syncs, error } = await s.from('bb_trafico_sync').select('*').in('connection_id', ids)
  if (error) return r
  const syncDe = new Map(((syncs ?? []) as Sync[]).map((x) => [`${x.connection_id}|${x.marketplace_id}`, x]))
  const credenciales = new Map<string, Awaited<ReturnType<typeof connectionCredentials>>>()
  const creds = async (id: string) => {
    if (!credenciales.has(id)) credenciales.set(id, await connectionCredentials(id))
    return credenciales.get(id)?.credentials ?? null
  }
  const ahora = Date.now()

  for (const id of ids) {
    if (Date.now() > hastaMs) break
    const mercados = await mercadosDe(s, id, await leerConfig(id, s))
    for (const mkt of mercados) {
      if (Date.now() > hastaMs) break
      const clave = { connection_id: id, marketplace_id: mkt }
      const x = syncDe.get(`${id}|${mkt}`)
      try {
        // ---------- recoger ----------
        if (x?.estado === 'pedido' && x.report_id) {
          if (x.pedido_at && ahora - Date.parse(x.pedido_at) > ESPERA_MAXIMA_MS) {
            await s.from('bb_trafico_sync').update({ estado: 'error', error: 'Amazon tardó más de dos horas en preparar el informe.', intentos: x.intentos + 1 }).match(clave)
            continue
          }
          const c = await creds(id)
          if (!c) continue
          const estado = await consultarInforme(c, x.report_id)
          if (estado.estado === 'FATAL' || estado.estado === 'CANCELLED') {
            await s.from('bb_trafico_sync').update({ estado: 'error', error: `Amazon no ha podido generar el informe (${estado.estado}).`, intentos: x.intentos + 1 }).match(clave)
            continue
          }
          if (estado.estado !== 'DONE' || !estado.documentId) continue
          const doc = await descargarInforme(c, estado.documentId)
          const filas = filasDelInforme(JSON.parse(doc.texto))
          // Las fechas, las del día en que se pidió (si se recoge pasada la medianoche no se corren un día)
          const hasta = sumarDias(x.pedido_at ? diaEnEspana(new Date(x.pedido_at)) : hoyEnEspana(), -1)
          const desde = sumarDias(hasta, -(DIAS_TRAFICO - 1))
          const leido = new Date().toISOString()
          const { error: eBorrar } = await s.from('bb_trafico').delete().match(clave)
          if (eBorrar) throw eBorrar
          for (let i = 0; i < filas.length; i += 500) {
            const { error: eIns } = await s.from('bb_trafico').insert(filas.slice(i, i + 500).map((f) => ({
              ...clave, asin: f.asin, parent_asin: f.parent, desde, hasta,
              sesiones: Math.round(f.sesiones), visitas: Math.round(f.visitas), buybox_pct: f.visitas > 0 ? Math.round((f.visitasBB / f.visitas) * 10_000) / 100 : null,
              unidades: Math.round(f.unidades), pedidos: Math.round(f.pedidos), ventas: Number(f.ventas.toFixed(2)), moneda: f.moneda, leido_at: leido,
            })))
            if (eIns) throw eIns
          }
          await s.from('bb_trafico_sync').update({ estado: 'reposo', leido_at: leido, filas: filas.length, error: null, intentos: 0 }).match(clave)
          r.guardados++
          continue
        }
        // ---------- pedir ----------
        if (!tocaPedir(x, ahora) || r.pedidos >= MAX_PEDIDOS) continue
        const c = await creds(id)
        if (!c) { r.errores.push(`${mkt}: sin credenciales de Amazon`); continue }
        const hasta = sumarDias(hoyEnEspana(), -1)
        const desde = sumarDias(hasta, -(DIAS_TRAFICO - 1))
        const { data: rep } = await spApiRequest<{ reportId?: string }>(c, 'createReport', {
          method: 'POST',
          path: '/reports/2021-06-30/reports',
          body: { reportType: 'GET_SALES_AND_TRAFFIC_REPORT', marketplaceIds: [mkt], dataStartTime: `${desde}T00:00:00Z`, dataEndTime: `${hasta}T23:59:59Z`, reportOptions: { dateGranularity: 'DAY', asinGranularity: 'CHILD' } },
          repeatable: false,
          maxAttempts: 1,
        })
        if (!rep.reportId) throw new Error('Amazon ha aceptado el informe pero no ha dado su identificador.')
        await s.from('bb_trafico_sync').upsert({ ...clave, estado: 'pedido', report_id: rep.reportId, pedido_at: new Date().toISOString(), intentos: x?.estado === 'error' ? x.intentos : 0, error: null, leido_at: x?.leido_at ?? null }, { onConflict: 'connection_id,marketplace_id' })
        r.pedidos++
      } catch (err) {
        if (err instanceof AmazonApiError && err.kind === 'limite') return r
        const texto = textoDeError(err).slice(0, 400)
        r.errores.push(`${mkt}: ${texto.slice(0, 120)}`)
        await s.from('bb_trafico_sync').upsert({ ...clave, estado: 'error', report_id: null, pedido_at: new Date().toISOString(), intentos: (x?.intentos ?? 0) + 1, error: texto, leido_at: x?.leido_at ?? null }, { onConflict: 'connection_id,marketplace_id' })
        // Sin permiso o sin credenciales, los demás países de la cuenta fallarán igual
        if (err instanceof AmazonApiError && (err.kind === 'permisos' || err.kind === 'auth')) break
      }
    }
  }
  return r
}

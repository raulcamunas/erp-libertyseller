import { createServiceClient } from '@/lib/supabase/service'
import { enviosNuevosDeCliente, importarEnvios, propuestasAbiertas } from './envios-nuevos-servidor'
import { olvidarTablero } from './tablero-servidor'

/**
 * LA IMPORTACIÓN AUTOMÁTICA DE ENVÍOS A FBA (cron `fba-importar`, cada 30 min). SOLO SERVIDOR.
 *
 * 16 dic 2026, Raúl: «lo de importar pedidos, que se importen automáticamente sin darle tú». Cada pasada pregunta a Amazon por los envíos de
 * cada cliente que el ERP no tiene (la misma lista de «Importar pedidos», con su caché de 10 min) y trae los que tienen `destino: 'solo'`
 * (lib/fba/envios-nuevos.ts): con fecha en el nombre y del periodo que el ERP ya sigue. El historial y los que no llevan fecha se quedan en
 * «Importar pedidos»; el que se parece a una propuesta abierta tampoco se trae (casi seguro es ella, creada a mano: hay que enlazarla).
 *
 * El alta es la misma que la de la pantalla (`importarEnvios`: vuelve a comprobar contra Amazon y contra el ERP), con `created_by` vacío.
 * Las ventas desde la fecha del envío las recoge la pasada de remesas (`fba-remesas`, cada 4 h): siempre son del periodo que ya se lee.
 *
 * Lo que falla no se reintenta en cada pasada: se aparta unas horas (en memoria; al reiniciar se vuelve a probar una vez, y no pasa nada).
 */

/** Como mucho tantos envíos por pasada: cada uno son 2-3 preguntas a Amazon */
const MAX_POR_PASADA = 15
/** Lo que ha fallado (o se parece a una propuesta) no se vuelve a intentar hasta dentro de… */
const APARTAR_MS = 6 * 60 * 60_000

const apartados = new Map<string, number>()

export interface PasadaDeImportacion {
  clientes: number
  importados: Array<{ clienteId: string; shipmentId: string; remesaId: string }>
  apartados: Array<{ clienteId: string; shipmentId: string; motivo: string }>
  errores: string[]
  sinTiempo: boolean
  resumen: string
}

export async function importarEnviosSolos(opciones: { hoy: string; presupuestoMs: number }): Promise<PasadaDeImportacion> {
  const arranque = Date.now()
  const service = createServiceClient()
  const salida: PasadaDeImportacion = { clientes: 0, importados: [], apartados: [], errores: [], sinTiempo: false, resumen: '' }

  // Solo los clientes con la cuenta de Amazon conectada: a los demás no hay nada que preguntar
  const { data: conexiones, error } = await service.from('amazon_connections').select('client_id').eq('is_active', true).not('client_id', 'is', null)
  if (error) throw error
  const ids = [...new Set(((conexiones ?? []) as Array<{ client_id: string }>).map((c) => c.client_id))]
  const ahora = Date.now()
  for (const [k, hasta] of apartados) if (hasta <= ahora) apartados.delete(k)

  for (const clienteId of ids) {
    if (Date.now() - arranque > opciones.presupuestoMs || salida.importados.length >= MAX_POR_PASADA) {
      salida.sinTiempo = true
      break
    }
    salida.clientes++
    try {
      const r = await enviosNuevosDeCliente(clienteId)
      if (r.error) salida.errores.push(`${clienteId.slice(0, 8)}: ${r.error.slice(0, 120)}`)
      const toca = r.nuevos.filter((e) => e.destino === 'solo' && !e.propuesta && !apartados.has(e.shipmentId)).slice(0, MAX_POR_PASADA - salida.importados.length)
      if (toca.length === 0) continue

      const propuestas = await propuestasAbiertas(service, clienteId)
      const hecho = await importarEnvios({
        clienteId,
        userId: null,
        envios: toca.map((e) => ({ shipmentId: e.shipmentId, mercadoId: e.mercadoId })),
        hoy: opciones.hoy,
        propuestas,
      })
      for (const i of hecho.importados) salida.importados.push({ clienteId, shipmentId: i.shipmentId, remesaId: i.id })
      for (const f of hecho.fallidos) {
        apartados.set(f.shipmentId, Date.now() + APARTAR_MS)
        salida.apartados.push({ clienteId, shipmentId: f.shipmentId, motivo: f.error })
      }
      if (hecho.importados.length > 0) olvidarTablero(clienteId)
    } catch (e) {
      salida.errores.push(`${clienteId.slice(0, 8)}: ${e instanceof Error ? e.message.slice(0, 120) : 'no se ha podido'}`)
    }
  }

  salida.resumen =
    `${salida.clientes} clientes: ${salida.importados.length} envíos importados` +
    (salida.apartados.length ? `, ${salida.apartados.length} apartados (${salida.apartados.map((a) => `${a.shipmentId}: ${a.motivo}`).join(' · ').slice(0, 300)})` : '') +
    (salida.errores.length ? `, ${salida.errores.length} con error` : '') +
    (salida.sinTiempo ? ' (sigue en la próxima pasada)' : '')
  return salida
}

import { cajasDeRemesa, guardarCajas, type ClienteDeBase } from './cajas'
import { leerFilaReposicion, leerFilasSku } from './ajustes-datos'
import { ajustesDesdeFila } from './ajustes-reposicion'
import { cajasDeSerieDe, medidasValidas, rellenarConCajasDeSerie, type CajasDeSerie, type MedidasDeCaja } from './cajas-de-serie'
import { registrarEnHistorial } from './historial'
import { faltaLaTabla } from './planificacion'

/**
 * LAS CAJAS DE SERIE, EN LA BASE (migración 406). SOLO SERVIDOR. La regla está en cajas-de-serie.ts.
 */

export const FALTA_LA_406 = 'Falta lanzar la migración 406 en Supabase para guardar las cajas de serie.'

interface FilaCajaSku {
  sku: string
  largo_cm: number | string
  ancho_cm: number | string
  alto_cm: number | string
  peso_kg: number | string
}

/** Las medidas guardadas de un cliente, por SKU. Sin la 406, vacío y `migracion406: false` */
export async function leerMedidasDeCaja(service: ClienteDeBase, clienteId: string): Promise<{ medidas: Record<string, MedidasDeCaja>; migracion406: boolean }> {
  const { data, error } = await service.from('fba_caja_sku').select('sku, largo_cm, ancho_cm, alto_cm, peso_kg').eq('client_id', clienteId).limit(5000)
  if (error) {
    if (faltaLaTabla(error)) return { medidas: {}, migracion406: false }
    throw error
  }
  const medidas: Record<string, MedidasDeCaja> = {}
  for (const f of (data ?? []) as FilaCajaSku[]) {
    const m = medidasValidas({ largoCm: f.largo_cm, anchoCm: f.ancho_cm, altoCm: f.alto_cm, pesoKg: f.peso_kg })
    if (m && f.sku) medidas[f.sku] = m
  }
  return { medidas, migracion406: true }
}

/** Las cajas de serie del cliente: medidas guardadas + unidades (múltiplo del producto, del catálogo o 1) */
export async function leerCajasDeSerie(service: ClienteDeBase, clienteId: string): Promise<{ serie: CajasDeSerie; medidas: Record<string, MedidasDeCaja>; migracion406: boolean }> {
  const { medidas, migracion406 } = await leerMedidasDeCaja(service, clienteId)
  const skus = Object.keys(medidas)
  if (skus.length === 0) return { serie: {}, medidas, migracion406 }
  const [filas, repo] = await Promise.all([leerFilasSku(service, clienteId, skus), leerFilaReposicion(service, clienteId)])
  const multiplos = Object.fromEntries(filas.filas.map((f) => [f.sku, f.unidades_caja]))
  const multiploCliente = ajustesDesdeFila(repo.fila, null).multiploCaja
  return { serie: cajasDeSerieDe(medidas, multiplos, multiploCliente), medidas, migracion406 }
}

/**
 * AL PASAR A «ENCAJANDO», LAS CAJAS SALEN SOLAS. Solo si el envío no tiene todavía nada encajado: si alguien ya puso unidades en
 * cajas (se volvió de «Lista» a «Encajando», o el cliente empezó), no se toca nada.
 *
 * NUNCA LANZA: un fallo aquí no puede deshacer el paso de la remesa. Devuelve cuántas cajas hizo (0 si no tocaba).
 */
export async function encajarSolasConCajasDeSerie(
  service: ClienteDeBase,
  remesaId: string,
  clienteId: string,
  quien: { actor: 'agencia' | 'cliente'; userId: string | null },
): Promise<number> {
  try {
    const { serie } = await leerCajasDeSerie(service, clienteId)
    if (Object.keys(serie).length === 0) return 0

    const datos = await cajasDeRemesa(remesaId, service)
    if (datos.unidadesEncajadas > 0) return 0

    const { data: lineas, error } = await service.from('fba_remesa_lineas').select('sku, unidades').eq('remesa_id', remesaId).gt('unidades', 0)
    if (error) throw error
    const r = rellenarConCajasDeSerie(
      datos.cajas.map((c) => ({ numero: c.numero, largoCm: c.largoCm, anchoCm: c.anchoCm, altoCm: c.altoCm, pesoKg: c.pesoKg, contenido: c.contenido })),
      ((lineas ?? []) as Array<{ sku: string; unidades: number }>).map((l) => ({ sku: l.sku, unidades: Number(l.unidades) || 0 })),
      serie,
    )
    if (r.nuevas === 0) return 0

    await guardarCajas(remesaId, r.cajas, service, datos.version)
    await registrarEnHistorial(
      {
        remesaId,
        actor: quien.actor,
        userId: quien.userId,
        accion: 'cajas',
        detalle: {
          cajas: r.cajas.length,
          unidades: r.cajas.reduce((s, c) => s + c.contenido.reduce((t, x) => t + x.unidades, 0), 0),
          deSerie: r.nuevas,
          sueltas: r.sueltas.map((x) => `${x.sku} ${x.unidades} ud`).slice(0, 50),
        },
      },
      service,
    )
    return r.nuevas
  } catch (e) {
    console.error('[fba] cajas de serie al pasar a «Encajando»:', e instanceof Error ? e.message : e)
    return 0
  }
}

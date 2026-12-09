import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { conexionDeTrabajo } from '@/lib/plataforma/amazon/conexion'
import { fetchOfertas, ponerReglaAutomatica, quitarReglaAutomatica, type OfertaListing } from '@/lib/amazon/sp-api'
import { marketplaceById } from '@/lib/types/amazon'
import { configDeFila, hay381, mercadosDe } from './servidor'
import { olvidarMemo } from './datos'
import { nombreRegla, pasoPendiente, REGLA_RELEER_MS } from './regla-amazon-puro'

/**
 * BUY BOX · EL PRECIO AUTOMÁTICO DE AMAZON («Automatizar precios»). SOLO SERVIDOR. Migración 381.
 *
 *   · avanzarReglasAmazon()  en segundo plano desde el cron: lee una vez al día en qué regla de Amazon está cada oferta con stock
 *                            (bb_estado.regla_amazon) y sigue los «quitando» pendientes.
 *   · pasarAlMotor()         el botón: si Amazon le mueve el precio, le quita la regla, espera a que Amazon confirme que ya no está y
 *                            entonces enciende el dinámico. Si Amazon tarda, lo confirma el cron (y lo reenvía una vez a los 10 min;
 *                            a los 45 se rinde y avisa). Sin regla, enciende el dinámico sin más.
 *   · devolverAAmazon()      lo contrario: apaga el dinámico y vuelve a meterlo en la regla que tenía, con los límites que tenía.
 *
 * Amazon aplica los cambios de regla con retraso: un ACCEPTED solo dice que lo ha recibido. Por eso el dinámico NO se enciende hasta que
 * una lectura dice que ya no está en la regla: si no, los dos moverían el precio a la vez.
 */

type Servicio = ReturnType<typeof createServiceClient>
type Credenciales = Awaited<ReturnType<typeof conexionDeTrabajo>>['credenciales']

export interface ResultadoRegla {
  mkt: string
  sku: string
  estado: 'hecho' | 'verificando' | 'error'
  texto: string
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms))
const FALTA_381 = 'Falta lanzar la migración 381 (381_buybox_precio_automatico_amazon.sql)'

/** La oferta de cada SKU tal como la tiene Amazon ahora (con su regla). Los que no vienen, en `noVinieron` */
async function leerOfertas(creds: Credenciales, mkt: string, skus: string[]): Promise<{ porSku: Map<string, OfertaListing>; noVinieron: string[] }> {
  if (skus.length === 0) return { porSku: new Map(), noVinieron: [] }
  const r = await fetchOfertas(creds, { marketplaceId: mkt, skus })
  return { porSku: new Map(r.ofertas.map((o) => [o.sku, o])), noVinieron: r.noVinieron }
}

/** Lo que hace falta del catálogo para poder escribir en un listing */
async function listingsDe(s: Servicio, connectionId: string, mkt: string, skus: string[]) {
  const out = new Map<string, { productType: string | null; moneda: string | null; canal: string | null }>()
  for (let i = 0; i < skus.length; i += 150) {
    const { data } = await s.from('amazon_listings').select('sku, product_type, currency, fulfillment_channel_code').eq('connection_id', connectionId).eq('marketplace_id', mkt).in('sku', skus.slice(i, i + 150))
    for (const l of (data ?? []) as Array<{ sku: string; product_type: string | null; currency: string | null; fulfillment_channel_code: string | null }>) {
      out.set(l.sku, { productType: l.product_type, moneda: l.currency, canal: l.fulfillment_channel_code })
    }
  }
  return out
}

/** Apunta en bb_estado lo leído: la regla de cada uno (null = ninguna) y cuándo. Los que Amazon no devolvió, solo la hora (se reintentan mañana) */
async function guardarLectura(s: Servicio, connectionId: string, mkt: string, porSku: Map<string, OfertaListing>, noVinieron: string[], iso: string) {
  const grupos = new Map<string, { regla: string | null; b2b: string | null; skus: string[] }>()
  for (const o of porSku.values()) {
    const k = `${o.reglaAutomatica ?? ''}|${o.reglaEmpresas ?? ''}`
    const g = grupos.get(k) ?? { regla: o.reglaAutomatica, b2b: o.reglaEmpresas, skus: [] }
    g.skus.push(o.sku)
    grupos.set(k, g)
  }
  for (const g of grupos.values()) {
    for (let i = 0; i < g.skus.length; i += 200) {
      await s.from('bb_estado').update({ regla_amazon: g.regla, regla_amazon_b2b: g.b2b, regla_amazon_at: iso }).eq('connection_id', connectionId).eq('marketplace_id', mkt).in('sku', g.skus.slice(i, i + 200))
    }
  }
  for (let i = 0; i < noVinieron.length; i += 200) {
    await s.from('bb_estado').update({ regla_amazon_at: iso }).eq('connection_id', connectionId).eq('marketplace_id', mkt).in('sku', noVinieron.slice(i, i + 200))
  }
}

/** Amazon ya no lo tiene en su regla: se enciende el dinámico y el motor lo coge en el próximo minuto */
async function confirmar(s: Servicio, connectionId: string, mkt: string, sku: string, regla: string | null, usuario: string | null) {
  const iso = new Date().toISOString()
  const { error } = await s.from('bb_productos').upsert(
    { connection_id: connectionId, marketplace_id: mkt, sku, dinamico: true, dinamico_por: 'persona', regla_quitando_desde: null, updated_at: iso, ...(usuario ? { updated_by: usuario } : {}) },
    { onConflict: 'connection_id,marketplace_id,sku' },
  )
  if (error) throw error
  await s.from('bb_estado').update({ regla_amazon: null, regla_amazon_at: iso, proxima_at: iso, prioridad: 0 }).eq('connection_id', connectionId).eq('marketplace_id', mkt).eq('sku', sku)
  await s.from('bb_eventos').insert({
    connection_id: connectionId, marketplace_id: mkt, sku, tipo: 'manual', usuario,
    motivo: regla
      ? `Pasado de Amazon al motor: Amazon ya no lo tiene en «${nombreRegla(regla)}» (comprobado) y el dinámico está encendido`
      : 'Dinámico encendido: Amazon no le mueve el precio (sin regla de precio automático)',
  })
}

/**
 * EL BOTÓN «PASAR AL MOTOR». Para cada producto: lee su oferta en Amazon; sin regla, enciende el dinámico; con regla, la quita, apunta
 * cuál era (y sus límites, para poder devolverla) y espera hasta `esperarMs` a que Amazon confirme. Lo que no confirme a tiempo queda
 * «verificando» y lo termina el cron.
 */
export async function pasarAlMotor(connectionId: string, items: Array<{ mkt: string; sku: string }>, usuario: string | null, esperarMs: number): Promise<ResultadoRegla[]> {
  const s = createServiceClient()
  if (!(await hay381(s))) throw new Error(FALTA_381)
  const { credenciales } = await conexionDeTrabajo(connectionId)
  const out: ResultadoRegla[] = []
  const pendientes: Array<{ mkt: string; sku: string; regla: string }> = []
  const porMkt = new Map<string, string[]>()
  for (const i of items) porMkt.set(i.mkt, [...new Set([...(porMkt.get(i.mkt) ?? []), i.sku])])

  for (const [mkt, skus] of porMkt) {
    const { porSku, noVinieron } = await leerOfertas(credenciales, mkt, skus)
    const listings = await listingsDe(s, connectionId, mkt, skus)
    const iso = new Date().toISOString()
    await guardarLectura(s, connectionId, mkt, porSku, noVinieron, iso)
    for (const sku of noVinieron) out.push({ mkt, sku, estado: 'error', texto: 'Amazon no devuelve este producto en este país: no se ha tocado nada' })
    for (const sku of skus) {
      const o = porSku.get(sku)
      if (!o) continue
      try {
        if (!o.reglaAutomatica) {
          await confirmar(s, connectionId, mkt, sku, null, usuario)
          out.push({ mkt, sku, estado: 'hecho', texto: o.reglaEmpresas ? 'No tenía precio automático (solo en la oferta para empresas, que el motor no toca): dinámico encendido' : 'No tenía precio automático de Amazon: dinámico encendido' })
          continue
        }
        const l = listings.get(sku)
        if (!l?.productType) {
          out.push({ mkt, sku, estado: 'error', texto: 'Falta el tipo de producto en el catálogo y Amazon lo exige: no se ha quitado (se rellena con la sincronización del catálogo)' })
          continue
        }
        const moneda = o.moneda ?? l.moneda ?? marketplaceById(mkt)?.currency ?? 'EUR'
        const r = await quitarReglaAutomatica(credenciales, { sku, marketplaceId: mkt, productType: l.productType, fulfillmentChannelCode: l.canal }, { currency: moneda, precio: o.precio })
        if (r.status !== 'aceptado') {
          const texto = (r.message || r.issues.map((x) => x.message).join(' · ') || 'sin motivo').slice(0, 300)
          await s.from('bb_eventos').insert({ connection_id: connectionId, marketplace_id: mkt, sku, tipo: 'fallo', usuario, motivo: `Amazon no ha aceptado quitar «${nombreRegla(o.reglaAutomatica)}»: ${texto}` })
          out.push({ mkt, sku, estado: 'error', texto: `Amazon no lo ha aceptado: ${texto}` })
          continue
        }
        const ahora = new Date().toISOString()
        const { error } = await s.from('bb_productos').upsert(
          { connection_id: connectionId, marketplace_id: mkt, sku, dinamico: false, regla_quitada: o.reglaAutomatica, regla_quitada_min: o.precioMinimo, regla_quitada_max: o.precioMaximo, regla_quitada_at: ahora, regla_quitando_desde: ahora, regla_intentos: 1, updated_at: ahora, ...(usuario ? { updated_by: usuario } : {}) },
          { onConflict: 'connection_id,marketplace_id,sku' },
        )
        if (error) throw error
        await s.from('bb_eventos').insert({ connection_id: connectionId, marketplace_id: mkt, sku, tipo: 'manual', usuario, motivo: `Pedido a Amazon que lo saque de «${nombreRegla(o.reglaAutomatica)}» para pasarlo al motor: esperando a que lo confirme` })
        pendientes.push({ mkt, sku, regla: o.reglaAutomatica })
      } catch (e) {
        out.push({ mkt, sku, estado: 'error', texto: String((e as Error)?.message ?? e).slice(0, 300) })
      }
    }
  }

  // Esperar a que Amazon lo confirme (lo aplica con retraso): se relee cada 4 s
  const fin = Date.now() + esperarMs
  let quedan = pendientes
  while (quedan.length > 0 && Date.now() + 4_000 < fin) {
    await espera(4_000)
    const siguen: typeof quedan = []
    for (const [mkt, grupo] of agrupar(quedan)) {
      const { porSku } = await leerOfertas(credenciales, mkt, grupo.map((p) => p.sku)).catch(() => ({ porSku: new Map<string, OfertaListing>() }))
      for (const p of grupo) {
        const o = porSku.get(p.sku)
        if (o && o.reglaAutomatica == null) {
          await confirmar(s, connectionId, mkt, p.sku, p.regla, usuario)
          out.push({ mkt, sku: p.sku, estado: 'hecho', texto: `Amazon ya no lo mueve (quitado de «${nombreRegla(p.regla)}» y comprobado): ahora el precio lo lleva el motor` })
        } else siguen.push(p)
      }
    }
    quedan = siguen
  }
  for (const p of quedan) out.push({ mkt: p.mkt, sku: p.sku, estado: 'verificando', texto: `Amazon ha aceptado sacarlo de «${nombreRegla(p.regla)}» pero aún no lo ha aplicado. En cuanto lo confirme (suelen ser unos minutos), el dinámico se enciende solo` })
  olvidarMemo()
  return out
}

function agrupar<T extends { mkt: string }>(xs: T[]): Map<string, T[]> {
  const m = new Map<string, T[]>()
  for (const x of xs) m.set(x.mkt, [...(m.get(x.mkt) ?? []), x])
  return m
}

/**
 * DEVOLVER A AMAZON: apaga el dinámico y vuelve a meter el producto en la regla que tenía, con los límites que tenía (Amazon los exige).
 * Sin regla guardada o sin límites, no se puede: se dice.
 */
export async function devolverAAmazon(connectionId: string, items: Array<{ mkt: string; sku: string }>, usuario: string | null): Promise<ResultadoRegla[]> {
  const s = createServiceClient()
  if (!(await hay381(s))) throw new Error(FALTA_381)
  const { credenciales } = await conexionDeTrabajo(connectionId)
  const out: ResultadoRegla[] = []
  for (const [mkt, grupo] of agrupar(items)) {
    const skus = [...new Set(grupo.map((g) => g.sku))]
    const { data } = await s.from('bb_productos').select('sku, regla_quitada, regla_quitada_min, regla_quitada_max').eq('connection_id', connectionId).eq('marketplace_id', mkt).in('sku', skus)
    const guardadas = new Map(((data ?? []) as Array<{ sku: string; regla_quitada: string | null; regla_quitada_min: number | null; regla_quitada_max: number | null }>).map((r) => [r.sku, r]))
    const { porSku } = await leerOfertas(credenciales, mkt, skus)
    const listings = await listingsDe(s, connectionId, mkt, skus)
    for (const sku of skus) {
      try {
        const g = guardadas.get(sku)
        const o = porSku.get(sku)
        if (!g?.regla_quitada) { out.push({ mkt, sku, estado: 'error', texto: 'No consta que se le quitara ninguna regla de Amazon desde aquí: no hay a cuál devolverlo' }); continue }
        const minimo = g.regla_quitada_min != null ? Number(g.regla_quitada_min) : o?.precioMinimo ?? null
        const maximo = g.regla_quitada_max != null ? Number(g.regla_quitada_max) : o?.precioMaximo ?? null
        if (minimo == null || maximo == null || !(maximo >= minimo)) { out.push({ mkt, sku, estado: 'error', texto: 'Amazon exige un mínimo y un máximo para meterlo en una regla y no los tenemos: devuélvelo en Seller Central (Precios › Automatizar precios)' }); continue }
        const l = listings.get(sku)
        if (!l?.productType) { out.push({ mkt, sku, estado: 'error', texto: 'Falta el tipo de producto en el catálogo y Amazon lo exige' }); continue }
        // Primero se apaga el dinámico: que el motor no mande un precio mientras Amazon lo vuelve a coger
        const iso = new Date().toISOString()
        await s.from('bb_productos').upsert({ connection_id: connectionId, marketplace_id: mkt, sku, dinamico: false, dinamico_por: 'persona', regla_quitando_desde: null, updated_at: iso, ...(usuario ? { updated_by: usuario } : {}) }, { onConflict: 'connection_id,marketplace_id,sku' })
        const moneda = o?.moneda ?? l.moneda ?? marketplaceById(mkt)?.currency ?? 'EUR'
        const r = await ponerReglaAutomatica(credenciales, { sku, marketplaceId: mkt, productType: l.productType, fulfillmentChannelCode: l.canal }, { currency: moneda, regla: g.regla_quitada, minimo, maximo })
        if (r.status !== 'aceptado') {
          const texto = (r.message || r.issues.map((x) => x.message).join(' · ') || 'sin motivo').slice(0, 300)
          await s.from('bb_eventos').insert({ connection_id: connectionId, marketplace_id: mkt, sku, tipo: 'fallo', usuario, motivo: `Amazon no ha aceptado devolverlo a «${nombreRegla(g.regla_quitada)}»: ${texto}. El dinámico queda apagado` })
          out.push({ mkt, sku, estado: 'error', texto: `Amazon no lo ha aceptado: ${texto}. El dinámico queda apagado` })
          continue
        }
        // Se relee en la próxima pasada de lectura (regla_amazon_at a null = lo primero de la cola)
        await s.from('bb_productos').update({ regla_quitada: null, regla_quitada_min: null, regla_quitada_max: null, regla_quitada_at: null, regla_intentos: 0 }).eq('connection_id', connectionId).eq('marketplace_id', mkt).eq('sku', sku)
        await s.from('bb_estado').update({ regla_amazon: g.regla_quitada, regla_amazon_at: null }).eq('connection_id', connectionId).eq('marketplace_id', mkt).eq('sku', sku)
        await s.from('bb_eventos').insert({ connection_id: connectionId, marketplace_id: mkt, sku, tipo: 'manual', usuario, motivo: `Devuelto a «${nombreRegla(g.regla_quitada)}» de Amazon (mínimo ${minimo.toFixed(2)}, máximo ${maximo.toFixed(2)}): el motor deja de llevarlo` })
        out.push({ mkt, sku, estado: 'hecho', texto: `Devuelto a «${nombreRegla(g.regla_quitada)}» de Amazon: el dinámico del motor queda apagado` })
      } catch (e) {
        out.push({ mkt, sku, estado: 'error', texto: String((e as Error)?.message ?? e).slice(0, 300) })
      }
    }
  }
  olvidarMemo()
  return out
}

/** Los «quitando» de una cuenta: se confirman, se reenvían una vez o se abandonan (con aviso) */
async function avanzarPendientes(s: Servicio, connectionId: string, credenciales: Credenciales): Promise<{ confirmados: number; reenviados: number; abandonados: number }> {
  const r = { confirmados: 0, reenviados: 0, abandonados: 0 }
  const { data } = await s.from('bb_productos').select('marketplace_id, sku, regla_quitada, regla_quitando_desde, regla_intentos').eq('connection_id', connectionId).not('regla_quitando_desde', 'is', null).limit(400)
  const filas = (data ?? []) as Array<{ marketplace_id: string; sku: string; regla_quitada: string | null; regla_quitando_desde: string; regla_intentos: number | null }>
  if (filas.length === 0) return r
  const ahora = Date.now()
  for (const [mkt, grupo] of agrupar(filas.map((f) => ({ ...f, mkt: f.marketplace_id })))) {
    const { porSku, noVinieron } = await leerOfertas(credenciales, mkt, grupo.map((g) => g.sku))
    const sinVenir = new Set(noVinieron)
    const listings = await listingsDe(s, connectionId, mkt, grupo.map((g) => g.sku))
    for (const g of grupo) {
      const o = porSku.get(g.sku)
      const regla = sinVenir.has(g.sku) || !o ? undefined : o.reglaAutomatica
      const paso = pasoPendiente({ desde: Date.parse(g.regla_quitando_desde), intentos: Number(g.regla_intentos ?? 1) }, regla, ahora)
      if (paso.tipo === 'confirmado') {
        await confirmar(s, connectionId, mkt, g.sku, g.regla_quitada, null)
        r.confirmados++
      } else if (paso.tipo === 'reenviar' && o) {
        const l = listings.get(g.sku)
        if (l?.productType) {
          await quitarReglaAutomatica(credenciales, { sku: g.sku, marketplaceId: mkt, productType: l.productType, fulfillmentChannelCode: l.canal }, { currency: o.moneda ?? l.moneda ?? marketplaceById(mkt)?.currency ?? 'EUR', precio: o.precio }).catch(() => null)
        }
        await s.from('bb_productos').update({ regla_intentos: Number(g.regla_intentos ?? 1) + 1 }).eq('connection_id', connectionId).eq('marketplace_id', mkt).eq('sku', g.sku)
        r.reenviados++
      } else if (paso.tipo === 'rendirse') {
        await s.from('bb_productos').update({ regla_quitando_desde: null }).eq('connection_id', connectionId).eq('marketplace_id', mkt).eq('sku', g.sku)
        await s.from('bb_eventos').insert({ connection_id: connectionId, marketplace_id: mkt, sku: g.sku, tipo: 'aviso', motivo: `${paso.motivo}: el dinámico NO se ha encendido. Quítalo en Seller Central (Precios › Automatizar precios) y vuelve a pulsar el botón «Amazon» en Productos` })
        r.abandonados++
      }
    }
  }
  if (r.confirmados || r.abandonados) olvidarMemo()
  return r
}

/** Las ofertas con stock cuya regla toca leer (nunca leída o de hace más de un día), lo más viejo primero */
async function porLeer(s: Servicio, connectionId: string, mkt: string, limite: number): Promise<string[]> {
  const antes = new Date(Date.now() - REGLA_RELEER_MS).toISOString()
  const { data, error } = await s.from('bb_estado').select('sku').eq('connection_id', connectionId).eq('marketplace_id', mkt).eq('hay_oferta', true).gt('stock', 0)
    .or(`regla_amazon_at.is.null,regla_amazon_at.lt."${antes}"`).order('regla_amazon_at', { ascending: true, nullsFirst: true }).limit(limite)
  if (error) throw error
  return ((data ?? []) as Array<{ sku: string }>).map((r) => r.sku)
}

/**
 * EN SEGUNDO PLANO, DESDE EL CRON (cada minuto, con su candado): por cada cuenta vigilada, los «quitando» pendientes y la lectura de las
 * reglas que tocan (hasta 120 ofertas por país y pasada). Devuelve una línea para el resumen del cron, o null si no ha hecho nada.
 */
export async function avanzarReglasAmazon(cuentas: string[], hasta: number): Promise<string | null> {
  const s = createServiceClient()
  if (!(await hay381(s))) return null
  let leidas = 0
  let conRegla = 0
  const tot = { confirmados: 0, reenviados: 0, abandonados: 0 }
  const errores: string[] = []
  for (const connectionId of cuentas) {
    if (Date.now() > hasta) break
    try {
      const { credenciales } = await conexionDeTrabajo(connectionId)
      const p = await avanzarPendientes(s, connectionId, credenciales)
      tot.confirmados += p.confirmados; tot.reenviados += p.reenviados; tot.abandonados += p.abandonados
      // Los mismos países que lee la pasada (sin países elegidos en Ajustes, los de la cuenta)
      const { data: cfg } = await s.from('bb_config').select('*').eq('connection_id', connectionId).maybeSingle()
      const mercados = await mercadosDe(s, connectionId, configDeFila((cfg ?? {}) as Record<string, unknown>))
      for (const mkt of mercados) {
        if (Date.now() > hasta) break
        const skus = await porLeer(s, connectionId, mkt, 120)
        for (let i = 0; i < skus.length && Date.now() < hasta; i += 40) {
          const trozo = skus.slice(i, i + 40)
          const { porSku, noVinieron } = await leerOfertas(credenciales, mkt, trozo)
          await guardarLectura(s, connectionId, mkt, porSku, noVinieron, new Date().toISOString())
          leidas += porSku.size
          conRegla += [...porSku.values()].filter((o) => o.reglaAutomatica).length
        }
      }
    } catch (e) {
      errores.push(String((e as Error)?.message ?? e).slice(0, 140))
    }
  }
  const partes = [
    leidas ? `precio automático de Amazon: ${leidas} ofertas leídas (${conRegla} con regla)` : '',
    tot.confirmados ? `${tot.confirmados} pasados de Amazon al motor` : '',
    tot.reenviados ? `${tot.reenviados} reenviados a Amazon para quitar su regla` : '',
    tot.abandonados ? `${tot.abandonados} que Amazon no ha dejado quitar (avisado)` : '',
    errores.length ? `precio automático de Amazon: ${errores[0]}` : '',
  ].filter(Boolean)
  return partes.length ? partes.join(' · ') : null
}

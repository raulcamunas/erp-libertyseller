import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { conexionDeTrabajo } from '@/lib/plataforma/amazon/conexion'
import { leerOfertas, leerFoep, MAX_SKUS_OFERTAS, MAX_SKUS_FOEP } from '@/lib/plataforma/buybox/api'
import { leerLoteOfertas, leerLoteFoep } from '@/lib/plataforma/buybox/lectura'
import { leerTarifas, MAX_SKUS_TARIFAS, type PeticionTarifa } from '@/lib/plataforma/amazon/tarifas'
import { fijarLimitesPrecio } from '@/lib/amazon/sp-api'
import { IVA_DE_PAIS } from '@/lib/ventas/panel'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { marketplaceById } from '@/lib/types/amazon'
import {
  compararCanales, decidir, margenA, proximaLectura, REGLAS_POR_DEFECTO,
  type Canal, type Comisiones, type EstadoBuyBox, type Estrategia, type Lectura, type Oferta, type Producto, type Reglas,
} from './motor'

/**
 * BUY BOX · EL SERVIDOR DEL MOTOR. SOLO SERVIDOR: ESCRIBE PRECIOS EN LA TIENDA DE UN CLIENTE.
 *
 * UNA PASADA POR CUENTA (la llama el cron cada minuto):
 *   1. Siembra: los listings con stock de los países vigilados entran en bb_estado (una vez por hora, sin tocar los que ya están).
 *   2. Lee las ofertas de los SKU a los que les toca (bb_estado.proxima_at), de 20 en 20, con el cupo de Amazon (0,5 por segundo).
 *   3. FOEP: una llamada como mucho (40 SKU) para los dinámicos sin Buy Box o con la Buy Box y sin FOEP reciente (Amazon da una cada 30 s).
 *   4. Comisiones: las que no se sepan o tengan más de 3 días, 20 SKU por llamada (y la tarifa FBA «si fuera FBA» para comparar canales).
 *   5. Decide con el motor puro (motor.ts) y, en «activo», escribe el precio CON el mínimo y el máximo de Amazon = suelo y techo
 *      (una red por si algo se tuerce: Amazon no deja publicar fuera). En «simulación» solo lo apunta.
 *   6. Registra: gana/pierde, cada cambio, cada fallo; el patrón de cada rival; y al cambiar de día, una fila de la serie diaria.
 *
 * LO QUE SE ESCRIBE EN LA BASE POR PASADA es pequeño a propósito (la base es pequeña): una fila de bb_estado por SKU leído (upsert en lote),
 * eventos solo cuando PASA algo, y los rivales agregados en una sola escritura.
 */

type Servicio = ReturnType<typeof createServiceClient>

export interface ConfigBB {
  connectionId: string
  vigilar: boolean
  modo: 'activo' | 'simulacion'
  margenMinPct: number
  techoExtraPct: number
  pasoBajada: number
  pasoSubidaPct: number
  maxCambioPct: number
  esperaCambioMin: number
  esperaSubidaMin: number
  siNoAlcanza: 'mantener' | 'suelo'
  ventajaPrimePct: number
  noCompetirAmazon: boolean
  vendedoresIgnorados: string[]
  vendedoresAmazon: string[]
  comisionesConIva: boolean
  envioFbm: number | null
  ivaPorPais: boolean
  lecturaDisputadosMin: number
  lecturaGanadosMin: number
  lecturaRestoMin: number
  lecturaSinStockMin: number
  mercados: string[]
  existe: boolean
}

export function configPorDefecto(connectionId: string): ConfigBB {
  return {
    connectionId, vigilar: false, modo: 'activo', ...REGLAS_POR_DEFECTO, vendedoresIgnorados: [], vendedoresAmazon: [], envioFbm: null, ivaPorPais: true,
    lecturaDisputadosMin: 5, lecturaGanadosMin: 15, lecturaRestoMin: 60, lecturaSinStockMin: 360, mercados: [], existe: false,
  }
}

const num = (x: unknown): number | null => (x == null || x === '' ? null : Number.isFinite(Number(x)) ? Number(x) : null)

export function configDeFila(f: Record<string, unknown>): ConfigBB {
  return {
    connectionId: String(f.connection_id),
    vigilar: Boolean(f.vigilar),
    modo: f.modo === 'simulacion' ? 'simulacion' : 'activo',
    margenMinPct: num(f.margen_min_pct) ?? 10,
    techoExtraPct: num(f.techo_extra_pct) ?? 25,
    pasoBajada: num(f.paso_bajada) ?? 0.01,
    pasoSubidaPct: num(f.paso_subida_pct) ?? 2,
    maxCambioPct: num(f.max_cambio_pct) ?? 15,
    esperaCambioMin: num(f.espera_cambio_min) ?? 10,
    esperaSubidaMin: num(f.espera_subida_min) ?? 45,
    siNoAlcanza: f.si_no_alcanza === 'suelo' ? 'suelo' : 'mantener',
    ventajaPrimePct: num(f.ventaja_prime_pct) ?? 0,
    noCompetirAmazon: f.no_competir_amazon !== false,
    vendedoresIgnorados: (f.vendedores_ignorados as string[] | null) ?? [],
    vendedoresAmazon: (f.vendedores_amazon as string[] | null) ?? [],
    comisionesConIva: Boolean(f.comisiones_con_iva),
    envioFbm: num(f.envio_fbm),
    ivaPorPais: f.iva_por_pais !== false,
    lecturaDisputadosMin: num(f.lectura_disputados_min) ?? 5,
    lecturaGanadosMin: num(f.lectura_ganados_min) ?? 15,
    lecturaRestoMin: num(f.lectura_resto_min) ?? 60,
    lecturaSinStockMin: num(f.lectura_sin_stock_min) ?? 360,
    mercados: (f.mercados as string[] | null) ?? [],
    existe: true,
  }
}

export async function leerConfig(connectionId: string, s: Servicio = createServiceClient()): Promise<ConfigBB> {
  const { data, error } = await s.from('bb_config').select('*').eq('connection_id', connectionId).maybeSingle()
  if (error) throw error
  return data ? configDeFila(data as Record<string, unknown>) : configPorDefecto(connectionId)
}

/** El IVA de un país para esta cuenta: el de cada país (OSS) o el de la cuenta del tablero de ventas */
export function ivaDe(mkt: string, cfg: Pick<ConfigBB, 'ivaPorPais'>, ivaCuenta: number | null): number {
  if (cfg.ivaPorPais) return IVA_DE_PAIS[mkt] ?? ivaCuenta ?? 21
  return IVA_DE_PAIS[mkt] === 0 ? 0 : (ivaCuenta ?? IVA_DE_PAIS[mkt] ?? 21)
}

export function reglasDe(cfg: ConfigBB, mkt: string, ivaCuenta: number | null, porEuro: Record<string, number>, moneda: string): Reglas {
  const fx = porEuro[moneda] ?? 1
  return {
    margenMinPct: cfg.margenMinPct, techoExtraPct: cfg.techoExtraPct, pasoBajada: cfg.pasoBajada, pasoSubidaPct: cfg.pasoSubidaPct, maxCambioPct: cfg.maxCambioPct,
    esperaCambioMin: cfg.esperaCambioMin, esperaSubidaMin: cfg.esperaSubidaMin, siNoAlcanza: cfg.siNoAlcanza, ventajaPrimePct: cfg.ventajaPrimePct,
    noCompetirAmazon: cfg.noCompetirAmazon, vendedoresIgnorados: cfg.vendedoresIgnorados, comisionesConIva: cfg.comisionesConIva,
    envioFbm: cfg.envioFbm != null ? Math.round(cfg.envioFbm * fx * 100) / 100 : null,
    ivaPct: ivaDe(mkt, cfg, ivaCuenta),
  }
}

const canalDe = (codigo: string | null | undefined): Canal => (!codigo ? 'desconocido' : /AMAZON/i.test(codigo) ? 'FBA' : 'FBM')

/* ------------------------------------------------------------------ */
/* Siembra                                                              */
/* ------------------------------------------------------------------ */

const sembradoEn = new Map<string, number>()

export async function mercadosDe(s: Servicio, connectionId: string, cfg: ConfigBB): Promise<string[]> {
  // Solo tiendas de Amazon: la cuenta trae también identificadores de mercados que no lo son (y no tienen ofertas)
  const deAmazon = (ids: string[]) => ids.filter((m) => marketplaceById(m))
  if (cfg.mercados.length > 0) return deAmazon(cfg.mercados)
  const { data } = await s.from('amazon_connections').select('marketplace_ids, marketplaces_activos').eq('id', connectionId).maybeSingle()
  const c = data as { marketplace_ids: string[] | null; marketplaces_activos: string[] | null } | null
  return deAmazon((c?.marketplaces_activos?.length ? c.marketplaces_activos : c?.marketplace_ids) ?? [])
}

/** Mete en bb_estado los listings con stock que aún no están (para que les toque leerse). Como mucho una vez por hora por cuenta */
export async function sembrar(s: Servicio, connectionId: string, mercados: string[], forzar = false): Promise<number> {
  const antes = sembradoEn.get(connectionId) ?? 0
  if (!forzar && Date.now() - antes < 3_600_000) return 0
  sembradoEn.set(connectionId, Date.now())
  if (mercados.length === 0) return 0
  let nuevos = 0
  for (let desde = 0; desde < 60_000; desde += 1000) {
    const { data, error } = await s
      .from('amazon_listings')
      .select('marketplace_id, sku, asin, currency, quantity, fba_fulfillable_quantity')
      .eq('connection_id', connectionId)
      .in('marketplace_id', mercados)
      .or('quantity.gt.0,fba_fulfillable_quantity.gt.0')
      .order('id')
      .range(desde, desde + 999)
    if (error) throw error
    const filas = (data ?? []) as Array<{ marketplace_id: string; sku: string; asin: string | null; currency: string | null }>
    if (filas.length === 0) break
    const { error: e2, count } = await s
      .from('bb_estado')
      .upsert(filas.map((f) => ({ connection_id: connectionId, marketplace_id: f.marketplace_id, sku: f.sku, asin: f.asin, moneda: f.currency })), { onConflict: 'connection_id,marketplace_id,sku', ignoreDuplicates: true, count: 'exact' })
    if (e2) throw e2
    nuevos += count ?? 0
    if (filas.length < 1000) break
  }
  return nuevos
}

/* ------------------------------------------------------------------ */
/* La pasada                                                            */
/* ------------------------------------------------------------------ */

export interface ResultadoPasada {
  connectionId: string
  leidos: number
  cambios: number
  simulados: number
  fallos: number
  eventos: number
  errores: string[]
}

const ultimaFoep = new Map<string, number>()
const ultimaTarifa = new Map<string, number>()

interface FilaEstado {
  marketplace_id: string; sku: string; asin: string | null; moneda: string | null
  buybox: string | null; precio_nuestro: number | null; precio_buybox: number | null; vendedor_buybox: string | null; ofertas: Oferta[] | null
  foep: number | null; foep_at: string | null; fee_ref_pct: number | null; fee_fba: number | null; fee_fba_si_fba: number | null; fee_otras: number | null; fees_at: string | null
  cambiado_at: string | null; subido_at: string | null; buybox_desde: string | null
  dia: string | null; dia_lecturas: number; dia_ganadas: number; dia_precio_min: number | null; dia_precio_max: number | null; dia_buybox_min: number | null; dia_buybox_max: number | null
  buybox_max_30: number | null
}

interface FilaListing { marketplace_id: string; sku: string; asin: string | null; title: string | null; product_type: string | null; fulfillment_channel_code: string | null; currency: string | null; price: number | null; quantity: number | null; fba_fulfillable_quantity: number | null }

const hoyEnEspana = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })

export async function pasadaDeCuenta(connectionId: string, opciones: { presupuestoMs: number; forzar?: boolean; skus?: string[] } = { presupuestoMs: 40_000 }): Promise<ResultadoPasada> {
  const arranque = Date.now()
  const s = createServiceClient()
  const res: ResultadoPasada = { connectionId, leidos: 0, cambios: 0, simulados: 0, fallos: 0, eventos: 0, errores: [] }
  const cfg = await leerConfig(connectionId, s)
  if (!cfg.vigilar && !opciones.forzar) return res
  const conexion = await conexionDeTrabajo(connectionId)
  const mercados = await mercadosDe(s, connectionId, cfg)
  await sembrar(s, connectionId, mercados, opciones.forzar).catch((e) => res.errores.push(`siembra: ${String(e?.message ?? e).slice(0, 160)}`))

  // ---------- a quién le toca ----------
  let q = s.from('bb_estado').select('*').eq('connection_id', connectionId).in('marketplace_id', mercados)
  q = opciones.skus?.length ? q.in('sku', opciones.skus.slice(0, 200)) : q.lte('proxima_at', new Date().toISOString())
  const { data: tocan, error } = await q.order('proxima_at').limit(400)
  if (error) throw error
  const estados = (tocan ?? []) as unknown as FilaEstado[]
  if (estados.length === 0) return res

  const skus = [...new Set(estados.map((e) => e.sku))]
  const [{ data: listings }, { data: prods }, { data: costes }, { data: cuenta }, tipos] = await Promise.all([
    s.from('amazon_listings').select('marketplace_id, sku, asin, title, product_type, fulfillment_channel_code, currency, price, quantity, fba_fulfillable_quantity').eq('connection_id', connectionId).in('sku', skus.slice(0, 400)),
    s.from('bb_productos').select('*').eq('connection_id', connectionId).in('sku', skus.slice(0, 400)),
    s.from('ventas_costes').select('sku, coste').eq('connection_id', connectionId).in('sku', skus.slice(0, 400)),
    s.from('ventas_cuentas').select('iva_pct').eq('connection_id', connectionId).maybeSingle(),
    tiposDeCambio(),
  ])
  const listingDe = new Map(((listings ?? []) as FilaListing[]).map((l) => [`${l.marketplace_id}|${l.sku}`, l]))
  const prodDe = new Map(((prods ?? []) as Array<Record<string, unknown>>).map((p) => [`${p.marketplace_id}|${p.sku}`, p]))
  const costeEur = new Map(((costes ?? []) as Array<{ sku: string; coste: number }>).map((c) => [c.sku, Number(c.coste)]))
  const ivaCuenta = num((cuenta as { iva_pct?: number } | null)?.iva_pct)

  const porMercado = new Map<string, FilaEstado[]>()
  for (const e of estados) porMercado.set(e.marketplace_id, [...(porMercado.get(e.marketplace_id) ?? []), e])

  const filasEstado: Record<string, unknown>[] = []
  const eventos: Record<string, unknown>[] = []
  const serie: Record<string, unknown>[] = []
  const rivalesPasada = new Map<string, { mkt: string; v: string; lecturas: number; buybox: number; fba: number; fbm: number; porDebajo: number; diffPct: number; bajadas: number; subidas: number; reacciones: number; skus: Set<string>; hora: number | null }>()
  const ahora = Date.now()
  const hoy = hoyEnEspana()
  const hora = Number(new Date().toLocaleString('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hour12: false }))

  for (const [mkt, grupo] of porMercado) {
    const moneda = marketplaceById(mkt)?.currency ?? grupo[0]?.moneda ?? 'EUR'
    const reglas = reglasDe(cfg, mkt, ivaCuenta, tipos.porEuro, moneda)
    const fx = tipos.porEuro[moneda] ?? 1

    for (let i = 0; i < grupo.length; i += MAX_SKUS_OFERTAS) {
      if (Date.now() - arranque > opciones.presupuestoMs) break
      const lote = grupo.slice(i, i + MAX_SKUS_OFERTAS)
      const skusLote = lote.map((e) => e.sku)
      let lectura: ReturnType<typeof leerLoteOfertas>
      try {
        const r = await leerOfertas(conexion.credenciales, { marketplaceId: mkt, skus: skusLote })
        lectura = leerLoteOfertas(r.datos, skusLote, { nuestroSellerId: conexion.sellingPartnerId, sellersAmazon: cfg.vendedoresAmazon, maxOfertasGuardadas: 12 })
      } catch (e) {
        res.errores.push(`${mkt} ofertas: ${String((e as Error)?.message ?? e).slice(0, 200)}`)
        // No se reintenta en bucle: a estos les toca en 10 min
        for (const est of lote) filasEstado.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, proxima_at: new Date(ahora + 10 * 60_000).toISOString(), error: String((e as Error)?.message ?? e).slice(0, 300) })
        continue
      }

      // ---------- FOEP (una llamada como mucho, cada 35 s por cuenta) ----------
      const foepDe = new Map<string, number | null>()
      const necesitanFoep = lote.filter((est) => {
        const p = prodDe.get(`${mkt}|${est.sku}`)
        const viejo = !est.foep_at || ahora - Date.parse(est.foep_at) > 30 * 60_000
        return Boolean(p?.dinamico) && viejo
      }).map((e) => e.sku).slice(0, MAX_SKUS_FOEP)
      if (necesitanFoep.length > 0 && ahora - (ultimaFoep.get(connectionId) ?? 0) > 35_000) {
        ultimaFoep.set(connectionId, Date.now())
        try {
          const r = await leerFoep(conexion.credenciales, { marketplaceId: mkt, skus: necesitanFoep })
          const lf = leerLoteFoep(r.datos, necesitanFoep, { nuestroSellerId: conexion.sellingPartnerId })
          for (const sku of necesitanFoep) {
            const f = lf.porSku.get(sku)
            foepDe.set(sku, f?.estado === 'disponible' ? f.importe : null)
          }
        } catch (e) {
          res.errores.push(`${mkt} FOEP: ${String((e as Error)?.message ?? e).slice(0, 160)}`)
        }
      }

      // ---------- comisiones (cada 3 días, 20 por llamada) ----------
      const tarifaDe = new Map<string, { refPct: number | null; fba: number | null; otras: number | null; fbaSiFba?: number | null }>()
      const sinTarifa = lote.filter((est) => !est.fees_at || ahora - Date.parse(est.fees_at) > 3 * 86_400_000)
      if (sinTarifa.length > 0 && ahora - (ultimaTarifa.get(connectionId) ?? 0) > 2_500) {
        ultimaTarifa.set(connectionId, Date.now())
        const peticiones: PeticionTarifa[] = []
        for (const est of sinTarifa.slice(0, MAX_SKUS_TARIFAS)) {
          const l = listingDe.get(`${mkt}|${est.sku}`)
          const lo = lectura.porSku.get(est.sku)
          const precio = lo?.precioPropio ?? num(l?.price) ?? lo?.precioBuybox ?? null
          if (precio && precio > 0) peticiones.push({ sku: est.sku, precio, moneda, esFba: canalDe(l?.fulfillment_channel_code) === 'FBA' })
        }
        if (peticiones.length > 0) {
          try {
            const t = await leerTarifas(conexion.credenciales, { marketplaceId: mkt, peticiones })
            for (const [sku, x] of t.porSku) tarifaDe.set(sku, { refPct: x.referral != null && x.precioReferencia > 0 ? (x.referralBruto ?? x.referral) / x.precioReferencia : null, fba: x.fba, otras: x.otras })
            // La tarifa FBA «si fuera FBA» de los que hoy son FBM, para comparar canales
            const fbm = peticiones.filter((p) => !p.esFba).map((p) => ({ ...p, esFba: true }))
            if (fbm.length > 0) {
              const t2 = await leerTarifas(conexion.credenciales, { marketplaceId: mkt, peticiones: fbm })
              for (const [sku, x] of t2.porSku) { const a = tarifaDe.get(sku); if (a) a.fbaSiFba = x.fba }
            }
          } catch (e) {
            res.errores.push(`${mkt} comisiones: ${String((e as Error)?.message ?? e).slice(0, 160)}`)
          }
        }
      }

      // ---------- decidir ----------
      for (const est of lote) {
        const lo = lectura.porSku.get(est.sku)
        const l = listingDe.get(`${mkt}|${est.sku}`)
        const p = prodDe.get(`${mkt}|${est.sku}`)
        if (!lo) {
          filasEstado.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, leido_at: new Date(ahora).toISOString(), proxima_at: new Date(ahora + cfg.lecturaRestoMin * 60_000).toISOString(), error: 'Amazon no ha devuelto este SKU', hay_oferta: false })
          continue
        }
        res.leidos++
        const ofertas: Oferta[] = (lectura.ofertasPorSku.get(est.sku) ?? []).map((o) => ({ v: o.v, p: o.p, e: o.e, c: o.c as Canal, g: o.g, n: o.n }))
        const vendedorBuybox = ofertas.find((o) => o.g)?.v ?? null
        const t = tarifaDe.get(est.sku)
        const com: Comisiones = {
          refPct: t?.refPct ?? num(est.fee_ref_pct),
          fba: t ? t.fba : num(est.fee_fba),
          fbaSiFba: t ? (t.fbaSiFba ?? t.fba) : num(est.fee_fba_si_fba) ?? num(est.fee_fba),
          otras: t ? t.otras : num(est.fee_otras),
        }
        const canal: Canal = lo.canalPropio !== 'desconocido' ? (lo.canalPropio as Canal) : canalDe(l?.fulfillment_channel_code)
        const foep = foepDe.has(est.sku) ? foepDe.get(est.sku)! : num(est.foep)
        const costeManualEur = num(p?.coste)
        const cEur = costeManualEur ?? costeEur.get(est.sku) ?? null
        const producto: Producto = {
          sku: est.sku, dinamico: Boolean(p?.dinamico), estrategia: ((p?.estrategia as Estrategia) ?? 'ganar'),
          suelo: num(p?.suelo), techo: num(p?.techo), sueloAuto: p ? p.suelo_auto !== false : true, techoAuto: p ? p.techo_auto !== false : true,
          margenMinPct: num(p?.margen_min_pct), coste: cEur != null ? Math.round(cEur * fx * 100) / 100 : null,
        }
        const lect: Lectura = {
          precioNuestro: lo.precioPropio, envioNuestro: lo.envioPropio, canalNuestro: canal, hayOferta: lo.hayOfertaPropia,
          buybox: lo.buybox as EstadoBuyBox, precioBuybox: lo.precioBuybox, envioBuybox: lo.envioBuybox, canalBuybox: (lo.canalGanador as Canal) ?? null,
          vendedorBuybox, ofertas, foep, amazonVende: lo.amazon, buyboxMax30: num(est.buybox_max_30),
        }
        const d = decidir(producto, lect, com, reglas, { ahora, cambiadoAt: est.cambiado_at ? Date.parse(est.cambiado_at) : null, subidoAt: est.subido_at ? Date.parse(est.subido_at) : null })
        const mActual = margenA(lect.precioNuestro, producto.coste, com, reglas, canal)
        const mGanar = margenA(d.ganar.precio, producto.coste, com, reglas, canal)
        const conStock = (l?.quantity ?? 0) > 0 || (l?.fba_fulfillable_quantity ?? 0) > 0
        let precioNuevo = lect.precioNuestro
        let cambiadoAt = est.cambiado_at
        let subidoAt = est.subido_at
        let decisionTexto: string = d.accion
        let motivo = d.motivo

        // ---------- escribir ----------
        if (d.precio != null && d.accion !== 'mantener') {
          if (cfg.modo === 'activo' && l?.product_type) {
            try {
              const r = await fijarLimitesPrecio(conexion.credenciales, { sku: est.sku, marketplaceId: mkt, productType: l.product_type, fulfillmentChannelCode: l.fulfillment_channel_code }, { precio: d.precio, currency: moneda, minimo: d.limites.suelo, maximo: d.limites.techo })
              if (r.status === 'aceptado') {
                res.cambios++
                eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin ?? l?.asin ?? null, tipo: 'precio', precio_antes: lect.precioNuestro, precio_despues: d.precio, precio_buybox: lect.precioBuybox, vendedor: vendedorBuybox, canal: lect.canalBuybox, motivo: d.motivo })
                precioNuevo = d.precio
                cambiadoAt = new Date(ahora).toISOString()
                if (d.accion === 'subir') subidoAt = cambiadoAt
              } else {
                res.fallos++
                eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'fallo', precio_antes: lect.precioNuestro, precio_despues: d.precio, motivo: `Amazon no aceptó el precio: ${(r.message ?? r.issues.map((x) => x.message).join(' · ')).slice(0, 300)}` })
                motivo = `Amazon no aceptó ${d.precio.toFixed(2)}: ${(r.message ?? '').slice(0, 160)}`
                decisionTexto = 'fallo'
              }
            } catch (e) {
              res.fallos++
              eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'fallo', precio_antes: lect.precioNuestro, precio_despues: d.precio, motivo: String((e as Error)?.message ?? e).slice(0, 400) })
              decisionTexto = 'fallo'
              motivo = `No se pudo cambiar: ${String((e as Error)?.message ?? e).slice(0, 200)}`
            }
          } else if (cfg.modo === 'activo') {
            res.fallos++
            motivo = 'Falta el tipo de producto en el catálogo: no se puede cambiar el precio todavía'
            decisionTexto = 'fallo'
          } else {
            res.simulados++
            eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'simulado', precio_antes: lect.precioNuestro, precio_despues: d.precio, precio_buybox: lect.precioBuybox, vendedor: vendedorBuybox, canal: lect.canalBuybox, motivo: d.motivo })
            // En simulación el «cambio» cuenta para las esperas: así se ve cómo se movería de verdad
            cambiadoAt = new Date(ahora).toISOString()
            if (d.accion === 'subir') subidoAt = cambiadoAt
          }
        }

        // ---------- gana / pierde ----------
        let buyboxDesde = est.buybox_desde
        if (est.buybox && est.buybox !== lect.buybox && (lect.buybox === 'nuestra' || est.buybox === 'nuestra')) {
          const gana = lect.buybox === 'nuestra'
          buyboxDesde = new Date(ahora).toISOString()
          eventos.push({
            connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: gana ? 'gana' : 'pierde', precio_antes: est.precio_nuestro, precio_despues: lect.precioNuestro, precio_buybox: lect.precioBuybox,
            vendedor: gana ? null : vendedorBuybox, canal: lect.canalBuybox,
            motivo: gana
              ? `Ganamos la Buy Box a ${lect.precioNuestro?.toFixed(2) ?? '?'}${est.vendedor_buybox ? ` (la tenía ${est.vendedor_buybox})` : ''}`
              : porQuePerdemos(lect, est),
          })
        } else if (!est.buybox) buyboxDesde = new Date(ahora).toISOString()

        // ---------- rivales que entran y salen (solo en los dinámicos: lo demás sería ruido) ----------
        if (producto.dinamico && est.ofertas) {
          const antes = new Set(est.ofertas.filter((o) => !o.n).map((o) => o.v))
          const ahoraSet = new Set(ofertas.filter((o) => !o.n).map((o) => o.v))
          for (const v of ahoraSet) if (!antes.has(v)) eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'competidor_entra', vendedor: v, precio_buybox: lect.precioBuybox, canal: ofertas.find((o) => o.v === v)?.c ?? null, motivo: `Entra un vendedor nuevo a ${ofertas.find((o) => o.v === v)?.p?.toFixed(2) ?? '?'}` })
          for (const v of antes) if (!ahoraSet.has(v)) eventos.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin, tipo: 'competidor_sale', vendedor: v, motivo: 'Este vendedor ya no tiene oferta' })
        }

        // ---------- patrón de los rivales ----------
        const nuestro = (lect.precioNuestro ?? 0) + (lect.envioNuestro ?? 0)
        for (const o of ofertas) {
          if (o.n || o.p == null) continue
          const k = `${mkt}|${o.v}`
          const r = rivalesPasada.get(k) ?? { mkt, v: o.v, lecturas: 0, buybox: 0, fba: 0, fbm: 0, porDebajo: 0, diffPct: 0, bajadas: 0, subidas: 0, reacciones: 0, skus: new Set<string>(), hora: null }
          r.lecturas++
          if (o.g) { r.buybox++; r.hora = hora }
          if (o.c === 'FBA') r.fba++
          else if (o.c === 'FBM') r.fbm++
          const suyo = o.p + (o.e ?? 0)
          if (nuestro > 0) { if (suyo < nuestro) r.porDebajo++; r.diffPct += (suyo - nuestro) / nuestro }
          const previo = est.ofertas?.find((x) => x.v === o.v)
          if (previo?.p != null && o.p !== previo.p) {
            if (o.p < previo.p) {
              r.bajadas++
              if (est.cambiado_at && ahora - Date.parse(est.cambiado_at) < 60 * 60_000) r.reacciones++
            } else r.subidas++
          }
          r.skus.add(est.sku)
          rivalesPasada.set(k, r)
        }

        // ---------- serie del día ----------
        let dia = est.dia
        let diaLect = est.dia_lecturas ?? 0
        let diaGan = est.dia_ganadas ?? 0
        let pMin = num(est.dia_precio_min), pMax = num(est.dia_precio_max), bMin = num(est.dia_buybox_min), bMax = num(est.dia_buybox_max)
        if (dia && dia !== hoy && diaLect > 0) {
          serie.push({ connection_id: connectionId, marketplace_id: mkt, sku: est.sku, dia, lecturas: diaLect, ganadas: diaGan, precio_min: pMin, precio_max: pMax, buybox_min: bMin, buybox_max: bMax })
        }
        if (dia !== hoy) { dia = hoy; diaLect = 0; diaGan = 0; pMin = pMax = bMin = bMax = null }
        diaLect++
        if (lect.buybox === 'nuestra') diaGan++
        if (lect.precioNuestro != null) { pMin = Math.min(pMin ?? Infinity, lect.precioNuestro); pMax = Math.max(pMax ?? -Infinity, lect.precioNuestro) }
        if (lect.precioBuybox != null) { bMin = Math.min(bMin ?? Infinity, lect.precioBuybox); bMax = Math.max(bMax ?? -Infinity, lect.precioBuybox) }
        // El máximo de 30 días se aproxima con el máximo que se va viendo; la serie diaria guarda el de verdad
        const max30 = Math.max(num(est.buybox_max_30) ?? 0, lect.precioBuybox ?? 0) || null

        const canales = compararCanales(lect, d.ganar, producto, com, reglas)
        filasEstado.push({
          connection_id: connectionId, marketplace_id: mkt, sku: est.sku, asin: est.asin ?? l?.asin ?? null, moneda,
          precio_nuestro: precioNuevo, envio_nuestro: lect.envioNuestro, canal_nuestro: canal, hay_oferta: lect.hayOferta,
          buybox: lect.buybox, precio_buybox: lect.precioBuybox, envio_buybox: lect.envioBuybox, canal_buybox: lect.canalBuybox, vendedor_buybox: vendedorBuybox,
          competidores: lo.competidores, competidores_prime: lo.competidoresPrime, precio_min_rival: lo.precioCompetidorMin, amazon_vende: lo.amazon, ofertas,
          foep, foep_estado: foep != null ? 'disponible' : est.foep_at ? 'no_disponible' : null, foep_at: foepDe.has(est.sku) ? new Date(ahora).toISOString() : est.foep_at,
          fee_ref_pct: com.refPct, fee_fba: com.fba, fee_fba_si_fba: com.fbaSiFba, fee_otras: com.otras, fees_at: t ? new Date(ahora).toISOString() : est.fees_at,
          suelo_calc: d.limites.suelo, techo_calc: d.limites.techo, precio_ganar: d.ganar.precio,
          margen_actual: mActual?.importe ?? null, margen_actual_pct: mActual?.pct ?? null, margen_ganar: mGanar?.importe ?? null, margen_ganar_pct: mGanar?.pct ?? null,
          decision: decisionTexto, precio_objetivo: d.precio, motivo: `${motivo}${canales.mejor ? ` · ${canales.texto}` : ''}`.slice(0, 600),
          leido_at: new Date(ahora).toISOString(), proxima_at: new Date(d.precio != null && cfg.modo === 'activo' ? ahora + 6 * 60_000 : proximaLectura(producto.dinamico, lect, conStock, { disputadosMin: cfg.lecturaDisputadosMin, ganadosMin: cfg.lecturaGanadosMin, restoMin: cfg.lecturaRestoMin, sinStockMin: cfg.lecturaSinStockMin }, ahora)).toISOString(),
          cambiado_at: cambiadoAt, subido_at: subidoAt, buybox_desde: buyboxDesde,
          dia, dia_lecturas: diaLect, dia_ganadas: diaGan, dia_precio_min: pMin, dia_precio_max: pMax, dia_buybox_min: bMin, dia_buybox_max: bMax, buybox_max_30: max30, error: null,
        })
      }
    }
  }

  // ---------- guardar (en lote) ----------
  // Cada fila COMPLETA: en un upsert por lote, una columna que falta en una fila se manda como NULL (no como «dejar lo que hay») y una columna
  // NOT NULL tumba el lote entero. Por eso se parte de la fila leída y se pisan solo los campos nuevos.
  const previoDe = new Map(estados.map((e) => [`${e.marketplace_id}|${e.sku}`, e as unknown as Record<string, unknown>]))
  const completas = filasEstado.map((f) => ({ ...(previoDe.get(`${f.marketplace_id}|${f.sku}`) ?? {}), ...f }))
  for (let i = 0; i < completas.length; i += 200) {
    const { error: e } = await s.from('bb_estado').upsert(completas.slice(i, i + 200), { onConflict: 'connection_id,marketplace_id,sku' })
    if (e) {
      res.errores.push(`guardar estado: ${e.message}`)
      console.error('[buybox] guardar estado', e.message)
    }
  }
  if (eventos.length > 0) {
    const { error: e } = await s.from('bb_eventos').insert(eventos)
    if (e) res.errores.push(`guardar eventos: ${e.message}`)
    res.eventos = eventos.length
  }
  if (serie.length > 0) {
    const { error: e } = await s.from('bb_serie_dia').upsert(serie, { onConflict: 'connection_id,marketplace_id,sku,dia' })
    if (e) res.errores.push(`guardar serie: ${e.message}`)
  }
  if (rivalesPasada.size > 0) await guardarRivales(s, connectionId, [...rivalesPasada.values()]).catch((e) => res.errores.push(`rivales: ${String(e?.message ?? e).slice(0, 160)}`))
  return res
}

function porQuePerdemos(l: Lectura, est: Pick<FilaEstado, 'precio_nuestro'>): string {
  const quien = l.vendedorBuybox ? `la tiene ${l.vendedorBuybox}` : 'ya no es nuestra'
  if (!l.hayOferta) return `Perdemos la Buy Box: nuestra oferta ya no está activa (sin stock o suprimida)`
  if (l.precioBuybox != null && l.precioNuestro != null) {
    const suyo = l.precioBuybox + (l.envioBuybox ?? 0)
    const nuestro = l.precioNuestro + (l.envioNuestro ?? 0)
    if (suyo < nuestro) return `Perdemos la Buy Box: ${quien} a ${l.precioBuybox.toFixed(2)}${l.envioBuybox ? ` + ${l.envioBuybox.toFixed(2)} de envío` : ''}, ${(nuestro - suyo).toFixed(2)} más barato que nosotros (${l.canalBuybox ?? '?'})`
    if (l.canalBuybox && (l.canalBuybox === 'FBA' || l.canalBuybox === 'SFP') && l.canalNuestro === 'FBM') return `Perdemos la Buy Box: ${quien} con Prime aunque es más caro (${l.precioBuybox.toFixed(2)}): Amazon prefiere el envío Prime`
    return `Perdemos la Buy Box: ${quien} a ${l.precioBuybox.toFixed(2)} siendo igual o más caro (rotación de Amazon, métricas del vendedor o plazo de entrega)`
  }
  if (est.precio_nuestro != null && l.precioNuestro != null && l.precioNuestro > est.precio_nuestro) return `Perdemos la Buy Box tras subir el precio a ${l.precioNuestro.toFixed(2)}`
  return `Perdemos la Buy Box: ${quien}`
}

async function guardarRivales(s: Servicio, connectionId: string, lista: Array<{ mkt: string; v: string; lecturas: number; buybox: number; fba: number; fbm: number; porDebajo: number; diffPct: number; bajadas: number; subidas: number; reacciones: number; skus: Set<string>; hora: number | null }>) {
  const vendedores = [...new Set(lista.map((r) => r.v))]
  const previos = new Map<string, Record<string, unknown>>()
  for (let i = 0; i < vendedores.length; i += 150) {
    const { data } = await s.from('bb_competidores').select('*').eq('connection_id', connectionId).in('vendedor', vendedores.slice(i, i + 150))
    for (const p of (data ?? []) as Array<Record<string, unknown>>) previos.set(`${p.marketplace_id}|${p.vendedor}`, p)
  }
  const ahora = new Date().toISOString()
  const filas = lista.map((r) => {
    const p = previos.get(`${r.mkt}|${r.v}`)
    const horas = ((p?.horas as number[] | null) ?? Array(24).fill(0)).slice(0, 24)
    if (r.hora != null) horas[r.hora] = (horas[r.hora] ?? 0) + r.buybox
    const skus = [...new Set([...((p?.skus as string[] | null) ?? []), ...r.skus])].slice(0, 80)
    return {
      connection_id: connectionId, marketplace_id: r.mkt, vendedor: r.v,
      lecturas: Number(p?.lecturas ?? 0) + r.lecturas, buybox_veces: Number(p?.buybox_veces ?? 0) + r.buybox,
      fba_veces: Number(p?.fba_veces ?? 0) + r.fba, fbm_veces: Number(p?.fbm_veces ?? 0) + r.fbm,
      por_debajo: Number(p?.por_debajo ?? 0) + r.porDebajo, suma_diff_pct: Number(p?.suma_diff_pct ?? 0) + r.diffPct,
      bajadas: Number(p?.bajadas ?? 0) + r.bajadas, subidas: Number(p?.subidas ?? 0) + r.subidas, reacciones: Number(p?.reacciones ?? 0) + r.reacciones,
      skus, horas, primera_vez: (p?.primera_vez as string | undefined) ?? ahora, ultima_vez: ahora,
    }
  })
  for (let i = 0; i < filas.length; i += 200) {
    const { error } = await s.from('bb_competidores').upsert(filas.slice(i, i + 200), { onConflict: 'connection_id,marketplace_id,vendedor' })
    if (error) throw error
  }
}

/** Una vez al día: el registro de más de 90 días y la serie de más de 400 días */
export async function purgar(s: Servicio = createServiceClient()): Promise<void> {
  await s.from('bb_eventos').delete().lt('at', new Date(Date.now() - 90 * 86_400_000).toISOString())
  await s.from('bb_serie_dia').delete().lt('dia', new Date(Date.now() - 400 * 86_400_000).toISOString().slice(0, 10))
}

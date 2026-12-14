/**
 * VENTAS (EL «SELLERBOARD» PROPIO) · LO QUE SE LEE DE AMAZON, PURO. Se comprueba con lectura.prueba.ts.
 * =====================================================================================================
 * Tres fuentes, las tres solo de lectura y sin nada del comprador:
 *
 *   1. El informe de pedidos (GET_FLAT_FILE_ALL_ORDERS_DATA_BY_ORDER_DATE_GENERAL): cada línea con su SKU, unidades, precio, promoción y estado.
 *      De aquí salen las VENTAS y las UNIDADES, por el día del pedido (como Sellerboard), incluidos los pendientes; los cancelados no cuentan.
 *   2. Los movimientos de dinero (Finances API, listFinancialEvents): las comisiones y tarifas FBA REALES de cada pedido enviado, los reembolsos
 *      (por el día en que se reembolsan), las tarifas de la cuenta (almacenamiento, suscripción…) y los ajustes (reembolsos de Amazon por inventario).
 *      La publicidad que Amazon cobra aquí (ProductAdsPayment) NO se suma: sale del informe de Ads, por producto y día, y contaría dos veces.
 *   3. El informe de Amazon Ads por producto anunciado (spAdvertisedProduct, diario): el gasto por SKU y día y las ventas del mismo día.
 *
 * Todo se pasa a EUROS al leer, con el cambio del BCE (lib/divisas).
 */

import { diaEnZona, zonaDeMercado } from '@/lib/fba/pedidos'
import { AMAZON_MARKETPLACES } from '@/lib/types/amazon'
import { IVA_UE } from './panel'

export const INFORME_PEDIDOS_VENTAS = 'GET_FLAT_FILE_ALL_ORDERS_DATA_BY_ORDER_DATE_GENERAL'

/** «Amazon.es» → su marketplace. El informe y los movimientos dicen el canal así */
export const MERCADO_DE_CANAL: Record<string, string> = {
  'amazon.es': 'A1RKKUPIHCS9HS',
  'amazon.fr': 'A13V1IB3VIYZZH',
  'amazon.de': 'A1PA6795UKMFR9',
  'amazon.it': 'APJ6JRA9NG5V4',
  'amazon.co.uk': 'A1F83G8C2ARO7P',
  'amazon.nl': 'A1805IZSGTT6HS',
  'amazon.se': 'A2NODRKZP88ZB9',
  'amazon.pl': 'A1C3SOZRARQ6R3',
  'amazon.com.be': 'AMEN7PMS3EDWL',
  'amazon.ie': 'A28R8C7NBKEWEA',
  'amazon.com.tr': 'A33AVAJ2PDY3EV',
  'amazon.com': 'ATVPDKIKX0DER',
  'amazon.ca': 'A2EUQ1WTGCTBG2',
  'amazon.com.mx': 'A1AM78C64UM0Y8',
  // Los que no son de Europa ni de América del Norte también llegan: una cuenta de Amazon.es vende en Amazon.sa por el programa de exportación
  // (Lenobotics, sep 2026). Sin ellos, el pedido se apuntaba al mercado de la cuenta y en su moneda (riales) como si fueran euros
  'amazon.com.br': 'A2Q3Y263D00KWC',
  'amazon.sa': 'A17E79C6D8DWNP',
  'amazon.ae': 'A2VIGQ35RCS4UG',
  'amazon.eg': 'ARBP9OOSHTCHU',
  'amazon.in': 'A21TJRUUN4KGV',
  'amazon.sg': 'A19VAU5U5O7RUS',
  'amazon.com.au': 'A39IBJ37TRP1C6',
  'amazon.co.jp': 'A1VC38T7YXB528',
}

/** El país de un perfil de Amazon Ads («ES», «UK») → su marketplace */
export const MERCADO_DE_PAIS: Record<string, string> = {
  ES: 'A1RKKUPIHCS9HS',
  FR: 'A13V1IB3VIYZZH',
  DE: 'A1PA6795UKMFR9',
  IT: 'APJ6JRA9NG5V4',
  UK: 'A1F83G8C2ARO7P',
  GB: 'A1F83G8C2ARO7P',
  NL: 'A1805IZSGTT6HS',
  SE: 'A2NODRKZP88ZB9',
  PL: 'A1C3SOZRARQ6R3',
  BE: 'AMEN7PMS3EDWL',
  IE: 'A28R8C7NBKEWEA',
  TR: 'A33AVAJ2PDY3EV',
  US: 'ATVPDKIKX0DER',
  CA: 'A2EUQ1WTGCTBG2',
  MX: 'A1AM78C64UM0Y8',
  BR: 'A2Q3Y263D00KWC',
  SA: 'A17E79C6D8DWNP',
  AE: 'A2VIGQ35RCS4UG',
  EG: 'ARBP9OOSHTCHU',
  IN: 'A21TJRUUN4KGV',
  SG: 'A19VAU5U5O7RUS',
  AU: 'A39IBJ37TRP1C6',
  JP: 'A1VC38T7YXB528',
}

export const mercadoDeCanal = (canal: string | null | undefined): string | null => (canal ? (MERCADO_DE_CANAL[canal.trim().toLowerCase()] ?? null) : null)

/** Euros de un importe: `porEuro` es cuántas unidades de la moneda vale 1 € (BCE). Moneda desconocida = se deja tal cual (casi siempre EUR) */
export function aEuros(importe: number, moneda: string | null | undefined, porEuro: Record<string, number>): number {
  if (!moneda || moneda === 'EUR') return importe
  const r = porEuro[moneda]
  return r && r > 0 ? importe / r : importe
}

const r2 = (n: number) => Math.round(n * 100) / 100

/* ------------------------------------------------------------------ */
/* 1 · El informe de pedidos                                           */
/* ------------------------------------------------------------------ */

export interface LineaPedido {
  pedido: string
  sku: string
  marketplace_id: string
  fecha: string
  dia: string
  asin: string | null
  estado: string
  canal: 'fba' | 'fbm'
  unidades: number
  /** Euros, con IVA. null = Amazon todavía no da el precio (pedido pendiente) */
  ventas: number | null
  /** Euros, en positivo: lo que se descuenta por promociones */
  promo: number
  /** Euros: lo que pagó el comprador por el envío (está dentro de `ventas`) */
  envio: number
  /** País al que se envía (ship-country del informe, «ES», «PT»…). null = el informe no lo trae (migración 361) */
  pais_envio: string | null
}

export interface PedidosLeidosVentas {
  lineas: LineaPedido[]
  canceladas: number
  descartadas: number
  /** Las de canales que no son de Amazon («Non-Amazon»): no son ventas de la cuenta */
  otrosCanales: number
}

const partir = (l: string) => l.replace(/\r$/, '').split('\t')
const num = (s: string | undefined): number | null => {
  const t = (s ?? '').trim()
  if (!t) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}

export function parsearPedidosVentas(texto: string, mercadoPorDefecto: string, porEuro: Record<string, number>): PedidosLeidosVentas {
  const salida: PedidosLeidosVentas = { lineas: [], canceladas: 0, descartadas: 0, otrosCanales: 0 }
  const lineas = texto.split('\n').filter((l) => l.trim().length > 0)
  if (lineas.length < 2) return salida
  const cab = partir(lineas[0]).map((c) => c.trim().toLowerCase())
  const col = (n: string) => cab.indexOf(n)
  const i = {
    pedido: col('amazon-order-id'),
    fecha: col('purchase-date'),
    estado: col('order-status'),
    canal: col('fulfillment-channel'),
    venta: col('sales-channel'),
    sku: col('sku'),
    asin: col('asin'),
    estadoLinea: col('item-status'),
    cantidad: col('quantity'),
    moneda: col('currency'),
    precio: col('item-price'),
    envio: col('shipping-price'),
    regalo: col('gift-wrap-price'),
    promo: col('item-promotion-discount'),
    promoEnvio: col('ship-promotion-discount'),
    paisEnvio: col('ship-country'),
  }
  if (i.pedido < 0 || i.fecha < 0 || i.sku < 0 || i.cantidad < 0) {
    throw new Error(`El informe de pedidos no trae las columnas esperadas (amazon-order-id, purchase-date, sku, quantity). Ha devuelto: ${cab.slice(0, 30).join(', ')}`)
  }
  const juntas = new Map<string, LineaPedido>()
  for (const l of lineas.slice(1)) {
    const c = partir(l)
    const val = (k: number) => (k >= 0 ? (c[k] ?? '').trim() : '')
    const estado = val(i.estado).toLowerCase()
    if (estado === 'cancelled' || val(i.estadoLinea).toLowerCase() === 'cancelled') {
      salida.canceladas++
      continue
    }
    const canalVenta = val(i.venta)
    if (canalVenta && /non-amazon/i.test(canalVenta)) {
      salida.otrosCanales++
      continue
    }
    const mercado = mercadoDeCanal(canalVenta) ?? mercadoPorDefecto
    const pedido = val(i.pedido)
    const sku = val(i.sku)
    const fecha = val(i.fecha)
    const unidades = num(val(i.cantidad))
    const dia = fecha ? diaEnZona(fecha, zonaDeMercado(mercado)) : null
    if (!pedido || !sku || !dia || unidades == null || unidades < 0 || unidades > 10_000) {
      salida.descartadas++
      continue
    }
    const moneda = val(i.moneda) || null
    const precio = num(val(i.precio))
    // El envío que se le regala al comprador (Prime): se cobra y se descuenta a la vez. Como Sellerboard, ni es venta ni es promoción (ver esPromoDeEnvio)
    const envioRegalado = Math.abs(num(val(i.promoEnvio)) ?? 0)
    // Lo que paga el comprador por la línea: precio + envío + envoltorio (Sellerboard lo cuenta como venta), sin el envío regalado
    const cobrado = precio == null ? null : precio + (num(val(i.envio)) ?? 0) + (num(val(i.regalo)) ?? 0) - envioRegalado
    // Solo las promociones del PRECIO (cupones, ofertas…): las que Sellerboard enseña en «Promo»
    const promo = Math.abs(num(val(i.promo)) ?? 0)
    const canalTxt = val(i.canal).toLowerCase()
    const k = `${pedido}|${sku}`
    const previa = juntas.get(k)
    const ventas = cobrado == null ? null : r2(aEuros(cobrado, moneda, porEuro))
    const envio = r2(aEuros(num(val(i.envio)) ?? 0, moneda, porEuro))
    if (previa) {
      previa.unidades += unidades
      previa.envio = r2(previa.envio + envio)
      previa.ventas = previa.ventas == null || ventas == null ? (previa.ventas ?? ventas) : r2(previa.ventas + ventas)
      previa.promo = r2(previa.promo + aEuros(promo, moneda, porEuro))
      continue
    }
    juntas.set(k, {
      pedido,
      sku,
      marketplace_id: mercado,
      fecha: new Date(fecha).toISOString(),
      dia,
      asin: val(i.asin) || null,
      estado: estado || 'pending',
      canal: canalTxt === 'merchant' || canalTxt === 'mfn' ? 'fbm' : 'fba',
      unidades,
      ventas,
      promo: r2(aEuros(promo, moneda, porEuro)),
      envio,
      pais_envio: (val(i.paisEnvio) || '').toUpperCase().slice(0, 2) || null,
    })
  }
  salida.lineas = [...juntas.values()].filter((l) => l.unidades > 0)
  return salida
}

/* ------------------------------------------------------------------ */
/* 2 · Los movimientos de dinero                                       */
/* ------------------------------------------------------------------ */

type Importe = { CurrencyAmount?: number; CurrencyCode?: string } | undefined

export interface TarifasDePedido {
  pedido: string
  sku: string
  marketplace_id: string
  dia: string
  referral: number
  fba: number
  otras: number
  /** Lo que pagó el comprador por la línea según Amazon (precio + IVA + envío…): sustituye a lo del informe de pedidos */
  cobrado: number
  /** Promociones, en positivo */
  promo: number
  /** Unidades enviadas (QuantityShipped): con ellas el historial se rehace solo con el dinero si el informe de pedidos no trae nada */
  unidades: number
  /** El IVA que Amazon calculó y cobró (cargos Tax, ShippingTax, GiftWrapTax…): para «Servicio de cálculo del IVA de Amazon» (VCS) */
  iva?: number
  /** El IVA que Amazon RETIENE como facilitador (ItemTaxWithheldList «MarketplaceFacilitatorVAT-…», en positivo; migración 362): Amazon lo paga a
   *  Hacienda y no llega al vendedor. En esos pedidos el IVA es este, no el % de la cuenta (como Sellerboard, «VAT_Facilitator») */
  ivaRetenido?: number
}

export interface Movimiento {
  clave: string
  dia: string
  marketplace_id: string
  sku: string
  tipo: 'reembolso' | 'tarifa_cuenta' | 'ajuste' | 'tarifa_pedido' | 'publicidad'
  unidades: number
  importe: number
  extra: number
  extra_unidades: number
  /** En un reembolso: el IVA que Amazon devuelve al comprador (en positivo; migración 354) */
  iva?: number
  /** En un reembolso: el IVA retenido por Amazon como facilitador que se deshace (en positivo; migración 362) */
  iva_retenido?: number
}

/** La firma de una tarifa sin fecha (su clave sin el `|<día>` del final): la misma firma en días cercanos es la misma tarifa leída dos veces */
export const firmaSinFecha = (clave: string): string | null => (clave.startsWith('s|') ? clave.slice(0, clave.lastIndexOf('|')) : null)

/**
 * El dinero de un pedido × SKU llevado a TODAS las unidades de la línea. Un pedido de 10 unidades que Amazon envía en varios envíos puede cobrarse
 * en tandas de lectura distintas: cada tanda trae solo lo de sus envíos y, al apuntarlo en la línea, pisaba lo anterior (Portico, nov 2026: un
 * pedido de 10 bombas quedó en 82 € porque la última tanda solo traía 2). Si la tanda cubre menos unidades que la línea, se extiende con lo cobrado
 * por unidad; releer la misma tanda da lo mismo (no suma dos veces).
 */
export function aLaLineaEntera(t: TarifasDePedido, unidadesLinea: number): TarifasDePedido {
  if (!(t.unidades > 0) || !(unidadesLinea > t.unidades)) return t
  const f = unidadesLinea / t.unidades
  const e = (n: number) => r2(n * f)
  return { ...t, cobrado: e(t.cobrado), promo: e(t.promo), referral: e(t.referral), fba: e(t.fba), otras: e(t.otras), unidades: unidadesLinea, ...(t.iva != null ? { iva: e(t.iva) } : {}), ...(t.ivaRetenido ? { ivaRetenido: e(t.ivaRetenido) } : {}) }
}

export interface DineroLeido {
  tarifas: TarifasDePedido[]
  movimientos: Movimiento[]
}

const REFERRAL = new Set(['Commission', 'VariableClosingFee', 'FixedClosingFee', 'DigitalServicesFee', 'DigitalServicesFeeFBA'])
const FBA = /^FBA/i
/** Las listas de movimientos que NO se suman: la publicidad (va por el informe de Ads) y lo que no es del negocio (préstamos, recobro de deudas, retenciones) */
const NO_SE_SUMAN = new Set(['ProductAdsPaymentEventList', 'LoanServicingEventList', 'DebtRecoveryEventList', 'TaxWithholdingEventList', 'PayWithAmazonEventList', 'ChargeRefundEventList', 'AdhocDisbursementEventList', 'FailedAdhocDisbursementEventList'])
/** Ajustes que son movimientos de saldo, no ingresos ni gastos: la reserva que Amazon retiene y suelta, la compensación de deudas y las transferencias fallidas
 *  (cada uno llega en pareja + y −; contarlos daba beneficio fantasma) */
const AJUSTES_DE_SALDO = /^(Reserve(Debit|Credit)|Debt ?Adjustment|FailedDisbursement)$/i
/** Mercados sin IVA (EE. UU., Canadá, México): el impuesto que cobra Amazon lo retiene ella y no es venta */
const SIN_IVA = new Set(['ATVPDKIKX0DER', 'A2EUQ1WTGCTBG2', 'A1AM78C64UM0Y8'])

function eur(m: Importe, porEuro: Record<string, number>): number {
  if (!m || typeof m.CurrencyAmount !== 'number') return 0
  return aEuros(m.CurrencyAmount, m.CurrencyCode, porEuro)
}

/** El importe tal cual llega (moneda original y sin convertir), para las claves: con los euros del cambio del día la clave cambiaba cada día y
 *  el mismo movimiento se volvía a apuntar */
function crudo(v: unknown): string {
  const porMoneda = new Map<string, number>()
  const sumar = (x: unknown) => {
    if (Array.isArray(x)) return x.forEach(sumar)
    if (!x || typeof x !== 'object') return
    const o = x as Record<string, unknown>
    if (typeof o.CurrencyAmount === 'number') {
      const m = String(o.CurrencyCode ?? '')
      porMoneda.set(m, (porMoneda.get(m) ?? 0) + o.CurrencyAmount)
      return
    }
    Object.values(o).forEach(sumar)
  }
  sumar(v)
  return [...porMoneda].map(([m, n]) => `${r2(n)}${m}`).join('+') || '0'
}

/** Lo retenido por Amazon como impuesto (ItemTaxWithheldList), en euros y con su signo (negativo) */
function retencion(lista: unknown, porEuro: Record<string, number>): number {
  return ((lista as Array<{ TaxesWithheld?: Array<{ ChargeAmount?: Importe }> }> | undefined) ?? []).reduce((s, w) => s + (w.TaxesWithheld ?? []).reduce((s2, x) => s2 + eur(x.ChargeAmount, porEuro), 0), 0)
}

/** Suma todos los importes {CurrencyAmount} que cuelgan de un objeto (para los movimientos de forma variable) */
function sumaProfunda(v: unknown, porEuro: Record<string, number>): number {
  if (Array.isArray(v)) return v.reduce((s, x) => s + sumaProfunda(x, porEuro), 0)
  if (!v || typeof v !== 'object') return 0
  const o = v as Record<string, unknown>
  if (typeof o.CurrencyAmount === 'number') return eur(o as Importe, porEuro)
  return Object.values(o).reduce<number>((s, x) => s + sumaProfunda(x, porEuro), 0)
}

/**
 * Lee UNA página de movimientos (payload.FinancialEvents). `zona` decide el día de los que no son de un mercado concreto. El resultado se puede volver a
 * leer sin duplicar: los movimientos llevan una `clave` estable y las tarifas se identifican por pedido + SKU.
 */
export function leerDinero(eventos: Record<string, unknown>, mercadoPorDefecto: string, porEuro: Record<string, number>, opciones: { publicidadFacturada?: boolean; diaSinFecha?: string; vistas?: Map<string, number> } = {}): DineroLeido {
  const salida: DineroLeido = { tarifas: [], movimientos: [] }
  const diaDe = (fecha: unknown, mercado: string) => (typeof fecha === 'string' ? diaEnZona(fecha, zonaDeMercado(mercado)) : null)
  // Cuántas veces ha salido ya la misma clave en ESTA lectura (se comparte entre páginas: quien lee pasa el mismo Map en todas). Dos movimientos
  // idénticos (mismo instante, tipo e importe) son #1 y #2; releer da las mismas claves y no se duplica nada
  const vistas = opciones.vistas ?? new Map<string, number>()
  const conVeces = (base: string) => {
    const veces = (vistas.get(base) ?? 0) + 1
    vistas.set(base, veces)
    return `${base}#${veces}`
  }

  for (const [lista, filas] of Object.entries(eventos)) {
    if (!Array.isArray(filas) || filas.length === 0) continue
    // El historial (más allá de lo que guarda Amazon Ads) toma la publicidad de las FACTURAS que Amazon cobra: por día de factura y sin producto
    if (lista === 'ProductAdsPaymentEventList' && opciones.publicidadFacturada) {
      for (const ev of filas as Array<Record<string, unknown>>) {
        const fecha = (ev.postedDate ?? ev.PostedDate) as string | undefined
        const dia = fecha ? diaDe(fecha, mercadoPorDefecto) : null
        // La BASE (sin IVA), como el informe de Ads de los últimos 62 días: transactionValue lleva el IVA que Amazon factura y se recupera
        const total = (ev.baseValue ?? ev.transactionValue) as Importe
        const importe = -eur(total, porEuro)
        if (!dia || !importe) continue
        salida.movimientos.push({ clave: `a|${String(ev.invoiceId ?? '')}|${String(fecha)}|${crudo(total)}`, dia, marketplace_id: mercadoPorDefecto, sku: '', tipo: 'publicidad', unidades: 0, importe: r2(importe), extra: 0, extra_unidades: 0 })
      }
      continue
    }
    if (NO_SE_SUMAN.has(lista)) continue

    if (lista === 'ShipmentEventList') {
      for (const ev of filas as Array<Record<string, unknown>>) {
        const pedido = String(ev.AmazonOrderId ?? '')
        const mercado = mercadoDeCanal(ev.MarketplaceName as string) ?? mercadoPorDefecto
        const dia = diaDe(ev.PostedDate, mercado)
        if (!pedido || !dia) continue
        for (const it of (ev.ShipmentItemList as Array<Record<string, unknown>>) ?? []) {
          const sku = String(it.SellerSKU ?? '')
          if (!sku) continue
          let referral = 0
          let fba = 0
          let otras = 0
          const unidades = Number(it.QuantityShipped ?? 0) || 0
          // Lo cobrado: todos los cargos (Principal, Tax, ShippingCharge, ShippingTax, GiftWrap…). La retención de IVA de Amazon (ItemTaxWithheldList) no
          // entra: es IVA, y el IVA ya se descuenta aparte
          const cargos = ((it.ItemChargeList as Array<{ ChargeAmount?: Importe }>) ?? []).reduce((s2, x) => s2 + eur(x.ChargeAmount, porEuro), 0)
          // En EE. UU., Canadá y México el «Tax» es el impuesto que Amazon cobra y RETIENE (ItemTaxWithheldList, en negativo): no es venta
          const retenido = SIN_IVA.has(mercado) ? retencion(it.ItemTaxWithheldList, porEuro) : 0
          // Las promociones de la línea; las del envío regalado (Prime) se quitan de lo cobrado y de las promociones, como Sellerboard (ver envioRegaladoV0)
          const promociones = (it.PromotionList as Array<{ PromotionType?: string; PromotionId?: string; PromotionAmount?: Importe }>) ?? []
          const regalado = envioRegaladoV0((it.ItemChargeList as Array<{ ChargeType?: string; ChargeAmount?: Importe }>) ?? [], promociones, porEuro)
          const envioRegalado = regalado.importe
          const cobrado = cargos + retenido - envioRegalado
          // El IVA del envío regalado no lo paga nadie: fuera (en la API 2024 ya viene neto, con su ShippingTaxDiscount)
          const iva = SIN_IVA.has(mercado) ? 0 : ((it.ItemChargeList as Array<{ ChargeType?: string; ChargeAmount?: Importe }>) ?? []).filter((x) => /Tax$/i.test(x.ChargeType ?? '')).reduce((s2, x) => s2 + eur(x.ChargeAmount, porEuro), 0) - regalado.iva
          // En Europa, Amazon retiene a veces el IVA como facilitador («MarketplaceFacilitatorVAT-Principal»): ese IVA no es del vendedor
          const ivaRetenido = SIN_IVA.has(mercado) ? 0 : -retencion(it.ItemTaxWithheldList, porEuro)
          const promo = -promociones.reduce((s2, x) => s2 + eur(x.PromotionAmount, porEuro), 0) - envioRegalado
          for (const f of (it.ItemFeeList as Array<{ FeeType?: string; FeeAmount?: Importe }>) ?? []) {
            const v = eur(f.FeeAmount, porEuro)
            if (REFERRAL.has(f.FeeType ?? '')) referral += v
            else if (FBA.test(f.FeeType ?? '')) fba += v
            else otras += v
          }
          const previa = salida.tarifas.find((t) => t.pedido === pedido && t.sku === sku)
          if (previa) {
            previa.referral = r2(previa.referral + referral)
            previa.fba = r2(previa.fba + fba)
            previa.otras = r2(previa.otras + otras)
            previa.cobrado = r2(previa.cobrado + cobrado)
            previa.promo = r2(previa.promo + promo)
            previa.iva = r2((previa.iva ?? 0) + iva)
            if (ivaRetenido) previa.ivaRetenido = r2((previa.ivaRetenido ?? 0) + ivaRetenido)
            previa.unidades += unidades
          } else salida.tarifas.push({ pedido, sku, marketplace_id: mercado, dia, referral: r2(referral), fba: r2(fba), otras: r2(otras), cobrado: r2(cobrado), promo: r2(promo), unidades, iva: r2(iva), ...(ivaRetenido ? { ivaRetenido: r2(ivaRetenido) } : {}) })
        }
      }
      continue
    }

    if (lista === 'RefundEventList' || lista === 'GuaranteeClaimEventList' || lista === 'ChargebackEventList') {
      for (const ev of filas as Array<Record<string, unknown>>) {
        const pedido = String(ev.AmazonOrderId ?? '')
        const mercado = mercadoDeCanal(ev.MarketplaceName as string) ?? mercadoPorDefecto
        const dia = diaDe(ev.PostedDate, mercado)
        if (!dia) continue
        for (const it of (ev.ShipmentItemAdjustmentList as Array<Record<string, unknown>>) ?? []) {
          const sku = String(it.SellerSKU ?? '')
          const cargosDevueltos = (it.ItemChargeAdjustmentList as Array<{ ChargeType?: string; ChargeAmount?: Importe }>) ?? []
          const retenido = SIN_IVA.has(mercado) ? retencion(it.ItemTaxWithheldList, porEuro) : 0
          const devuelto = -(cargosDevueltos.reduce((s, x) => s + eur(x.ChargeAmount, porEuro), 0) + retenido)
          const promo = ((it.PromotionAdjustmentList as Array<{ PromotionAmount?: Importe }>) ?? []).reduce((s, x) => s + eur(x.PromotionAmount, porEuro), 0)
          const comisiones = ((it.ItemFeeAdjustmentList as Array<{ FeeAmount?: Importe }>) ?? []).reduce((s, x) => s + eur(x.FeeAmount, porEuro), 0)
          // Unidades reembolsadas solo si se devuelve el ARTÍCULO (cargo «Principal»): un reembolso del envío o una concesión no es una unidad devuelta
          const ivaDevuelto = SIN_IVA.has(mercado) ? 0 : -cargosDevueltos.filter((x) => /Tax$/i.test(x.ChargeType ?? '')).reduce((s, x) => s + eur(x.ChargeAmount, porEuro), 0)
          // La retención de IVA de Amazon que se deshace con el reembolso (en positivo)
          const ivaRetenidoDevuelto = SIN_IVA.has(mercado) ? 0 : retencion(it.ItemTaxWithheldList, porEuro)
          const conArticulo = cargosDevueltos.some((x) => x.ChargeType === 'Principal' && typeof x.ChargeAmount?.CurrencyAmount === 'number' && x.ChargeAmount.CurrencyAmount !== 0)
          const unidades = conArticulo ? Number(it.QuantityShipped ?? 1) || 1 : 0
          salida.movimientos.push({
            clave: conVeces(`r|${pedido}|${sku}|${String(ev.PostedDate)}|${crudo(cargosDevueltos)}`),
            dia,
            marketplace_id: mercado,
            sku,
            tipo: 'reembolso',
            unidades,
            // Lo devuelto al comprador neto de la promoción que también se le quita (en positivo)
            importe: r2(devuelto - promo),
            extra: r2(comisiones),
            extra_unidades: 0,
            iva: r2(ivaDevuelto),
            ...(ivaRetenidoDevuelto ? { iva_retenido: r2(ivaRetenidoDevuelto) } : {}),
          })
        }
      }
      continue
    }

    // El resto: tarifas de la cuenta (almacenamiento, suscripción, cupones, ofertas, retiradas…) y ajustes (Amazon reembolsa inventario perdido o dañado)
    filas.forEach((ev) => {
      const o = ev as Record<string, unknown>
      if (lista === 'AdjustmentEventList' && AJUSTES_DE_SALDO.test(String(o.AdjustmentType ?? '').trim())) return
      const mercado = mercadoDeCanal((o.MarketplaceName ?? o.StoreName) as string) ?? mercadoPorDefecto
      const fecha = o.PostedDate ?? o.TransactionPostedDate ?? o.postedDate
      // Las TARIFAS DE SERVICIO (almacenamiento mensual y de largo plazo, suscripción, retiradas, eliminación, transporte entrante…) llegan SIN
      // fecha: van al día del tramo leído (`diaSinFecha`) con una clave que acaba en `|<día>`; quien guarda descarta las ya apuntadas
      // (misma firma en los últimos días). Antes se tiraban y el panel no las restaba
      const sinFecha = fecha == null && opciones.diaSinFecha ? opciones.diaSinFecha : null
      const dia = sinFecha ?? diaDe(fecha, mercado)
      if (!dia) return
      // El TOTAL del evento cuando lo trae: un ajuste lleva AdjustmentAmount y además, por artículo, PerUnitAmount y TotalAmount; sumarlo todo
      // daba el triple (con una unidad). Igual el reembolso SAFE-T (ReimbursedAmount + su lista)
      const total = (lista === 'AdjustmentEventList' ? o.AdjustmentAmount : lista === 'SAFETReimbursementEventList' ? o.ReimbursedAmount : undefined) as Importe
      const conTotal = total && typeof total.CurrencyAmount === 'number'
      const importe = r2(conTotal ? eur(total, porEuro) : sumaProfunda(o, porEuro))
      const importeCrudo = conTotal ? crudo(total) : crudo(o)
      if (importe === 0) return
      const items = (o.AdjustmentItemList as Array<{ SellerSKU?: string; Quantity?: string }> | undefined) ?? []
      const sku = items.length === 1 ? (items[0].SellerSKU ?? '') : String(o.SellerSKU ?? '')
      const firma = () => {
        const tipos = ((o.FeeList as Array<{ FeeType?: string }> | undefined) ?? []).map((f) => f.FeeType ?? '').sort().join('+')
        return `${conVeces(`s|${lista}|${String(o.AmazonOrderId ?? '')}|${String(o.FeeReason ?? '')}|${tipos}|${String(o.SellerSKU ?? '')}|${String(o.FnSKU ?? '')}|${String(o.ASIN ?? '')}|${importeCrudo}`)}|${dia}`
      }
      // Ajuste o tarifa POR LO QUE ES, no por el signo: los ajustes (reembolsos de inventario, clawbacks…) no llevan IVA; las tarifas sí (también
      // sus anulaciones, en positivo). Antes un clawback negativo iba a tarifas y se le quitaba un IVA que no tiene
      const esAjuste = lista === 'SAFETReimbursementEventList' || (lista === 'AdjustmentEventList' && !/PostageBilling/i.test(String(o.AdjustmentType ?? '')))
      salida.movimientos.push({
        clave: sinFecha ? firma() : conVeces(`o|${lista}|${String(fecha)}|${String(o.AdjustmentType ?? o.FeeReason ?? o.SellerDealId ?? o.CouponId ?? '')}|${sku}|${importeCrudo}`),
        dia,
        marketplace_id: mercado,
        sku,
        tipo: esAjuste ? 'ajuste' : 'tarifa_cuenta',
        unidades: items.length === 1 ? Math.abs(Number(items[0].Quantity ?? 0)) || 0 : 0,
        importe,
        extra: 0,
        extra_unidades: 0,
      })
    })
  }
  return salida
}

/* ------------------------------------------------------------------ */
/* 2b · Lo DIFERIDO (Finances 2024-06-19)                              */
/* ------------------------------------------------------------------ */

/**
 * LO QUE AMAZON AÚN NO HA LIBERADO. En Europa Amazon cobra cada pedido 7 días después de la entrega («DD7») y la API de siempre (Finances v0) no da esos
 * movimientos hasta liberarlos: las tarifas de los últimos ~10 días salían estimadas y los reembolsos de esos días no salían (Creative Toys, nov 2026: 42
 * reembolsos contra 49 de Sellerboard; los 7 que faltaban estaban aquí). La API de transacciones sí los da, con su desglose:
 *   · Shipment → las tarifas reales del pedido (comisión, FBA, servicios digitales, gastos de envío…), con la MISMA forma que las de la v0.
 *   · Refund   → un reembolso PROVISIONAL (clave `d|r|<pedido>|<sku>|<transacción>`), que se rehace en cada lectura y desaparece cuando Amazon lo libera
 *                (entonces llega por la v0 con su clave `r|…`).
 * El desglose: ProductCharges / Shipping / Other (lo cobrado; lo que acaba en «Tax» es IVA), PromoRebates (promociones), AmazonFees y DigitalServicesFee
 * (tarifas, con su Base + Tax: van CON el IVA dentro, como en la v0). Comprobado con las 936 diferidas de Creative Toys del 30 nov 2026.
 */
type ImporteV2 = { currencyAmount?: number; currencyCode?: string } | undefined
interface DesgloseV2 {
  breakdownType?: string
  breakdownAmount?: ImporteV2
  breakdowns?: DesgloseV2[]
}
interface TransaccionV2 {
  transactionType?: string
  transactionId?: string
  transactionStatus?: string
  postedDate?: string
  marketplaceDetails?: { marketplaceId?: string; marketplaceName?: string }
  relatedIdentifiers?: Array<{ relatedIdentifierName?: string; relatedIdentifierValue?: string }>
  items?: Array<{ breakdowns?: DesgloseV2[]; contexts?: Array<{ contextType?: string; sku?: string; quantityShipped?: number }> }>
}

const eurV2 = (m: ImporteV2, porEuro: Record<string, number>): number => (m && typeof m.currencyAmount === 'number' ? aEuros(m.currencyAmount, m.currencyCode, porEuro) : 0)

/** Las hojas del desglose (lo que no se desglosa más) con su camino: ['AmazonFees', 'Commission', 'Base'] */
function hojasDelDesglose(bs: DesgloseV2[] | undefined, camino: string[] = []): Array<{ camino: string[]; importe: ImporteV2 }> {
  return (bs ?? []).flatMap((b) => {
    const c = [...camino, String(b.breakdownType ?? '')]
    return b.breakdowns && b.breakdowns.length ? hojasDelDesglose(b.breakdowns, c) : [{ camino: c, importe: b.breakdownAmount }]
  })
}

/**
 * ¿Es una promoción del ENVÍO (el envío gratis de Prime que Amazon cobra y descuenta a la vez) y no del precio? Sellerboard no la cuenta ni como venta ni
 * como promoción: en «Promo» solo enseña los descuentos del precio (antes el ERP
 * sumaba los envíos regalados a las ventas y a las promociones). Recibe el camino del desglose de la API 2024 («PromoRebates>ShippingDiscount»). La v0 no lo dice: ver envioRegaladoV0.
 */
export const esPromoDeEnvio = (texto: string): boolean => /ship/i.test(texto)

/**
 * El envío regalado de una línea de la v0 (en euros, en positivo, con su IVA aparte). La v0 NO dice qué promoción es del envío: todas son
 * «PromotionMetaDataDefinitionValue», las del precio traen su nombre («Porcentaje 10% descuento…») y las del envío un código («PAWS-V2-…») o nada, cada
 * una en dos trozos (base e IVA). Se juntan por id y es del envío la que descuenta EXACTAMENTE lo cobrado de envío (ShippingCharge + ShippingTax).
 * No vale «lo que sea menos»: hay pedidos que pagan 4,99 de envío y tenía un 10 % de 8,90 (todo del precio).
 */
export function envioRegaladoV0(
  cargos: ReadonlyArray<{ ChargeType?: string; ChargeAmount?: Importe }>,
  promociones: ReadonlyArray<{ PromotionType?: string; PromotionId?: string; PromotionAmount?: Importe }>,
  porEuro: Record<string, number>,
): { importe: number; iva: number } {
  const delEnvio = (re: RegExp) => cargos.filter((x) => re.test(x.ChargeType ?? '')).reduce((s, x) => s + eur(x.ChargeAmount, porEuro), 0)
  const base = delEnvio(/^ShippingCharge$/i)
  const iva = delEnvio(/^ShippingTax$/i)
  const envio = base + iva
  if (envio <= 0.005 || promociones.length === 0) return { importe: 0, iva: 0 }
  const grupos = new Map<string, number>()
  for (const x of promociones) grupos.set(x.PromotionId ?? '', (grupos.get(x.PromotionId ?? '') ?? 0) - eur(x.PromotionAmount, porEuro))
  // Primero las que tienen pinta de envío (sin nombre, «PAWS-…», «…Shipping…»): un 10 % que diera justo lo del envío no se confunde si hay otra
  const pareceEnvio = (id: string) => !id || /^PAWS/i.test(id) || esPromoDeEnvio(id)
  for (const [id, importe] of [...grupos].sort((a, b) => Number(pareceEnvio(b[0])) - Number(pareceEnvio(a[0])))) {
    if (Math.abs(importe - envio) < 0.015 || (esPromoDeEnvio(id) && importe > 0 && importe <= envio + 0.015)) {
      const parte = Math.min(importe, envio)
      return { importe: parte, iva: envio > 0 ? iva * (parte / envio) : 0 }
    }
  }
  return { importe: 0, iva: 0 }
}

const CARGOS_V2 = new Set(['ProductCharges', 'Shipping', 'Other', 'Giftwrap', 'GiftWrap', 'Tax'])
/** Qué es cada hoja del desglose */
export function claseDeHoja(camino: readonly string[]): 'cargo' | 'iva' | 'promo' | 'referral' | 'fba' | 'otras' | 'retenido' {
  if (camino.some((x) => /Withheld|MarketplaceFacilitator/i.test(x))) return 'retenido'
  const arriba = camino[0] ?? ''
  if (arriba === 'PromoRebates') return 'promo'
  if (CARGOS_V2.has(arriba)) return arriba === 'Tax' || /Tax$/i.test(camino[camino.length - 1] ?? '') ? 'iva' : 'cargo'
  const tarifa = arriba === 'AmazonFees' || arriba === 'Fees' ? (camino[1] ?? '') : arriba
  if (REFERRAL.has(tarifa)) return 'referral'
  if (FBA.test(tarifa)) return 'fba'
  return 'otras'
}

export function leerDiferidos(transacciones: readonly unknown[], mercadoPorDefecto: string, porEuro: Record<string, number>): { tarifas: TarifasDePedido[]; reembolsos: Movimiento[] } {
  const tarifas: TarifasDePedido[] = []
  const reembolsos: Movimiento[] = []
  for (const t0 of transacciones) {
    const t = t0 as TransaccionV2
    if (t.transactionStatus && t.transactionStatus !== 'DEFERRED') continue
    const tipo = t.transactionType ?? ''
    if (tipo !== 'Shipment' && tipo !== 'Refund') continue
    const pedido = t.relatedIdentifiers?.find((r) => r.relatedIdentifierName === 'ORDER_ID')?.relatedIdentifierValue ?? ''
    const mercado = mercadoDeCanal(t.marketplaceDetails?.marketplaceName) ?? t.marketplaceDetails?.marketplaceId ?? mercadoPorDefecto
    const dia = t.postedDate ? diaEnZona(t.postedDate, zonaDeMercado(mercado)) : null
    if (!pedido || !dia) continue
    const sinIva = SIN_IVA.has(mercado)
    ;(t.items ?? []).forEach((it, i) => {
      const producto = it.contexts?.find((c) => c.contextType === 'ProductContext' || c.sku)
      const sku = String(producto?.sku ?? '')
      if (!sku) return
      const suma = { cargo: 0, iva: 0, promo: 0, referral: 0, fba: 0, otras: 0, retenido: 0 }
      let principal = 0
      // El envío regalado (PromoRebates>ShippingDiscount, en negativo): se quita de lo cobrado y de las promociones (su IVA, ShippingTaxDiscount, ya se va en «Tax»)
      let envioRegalado = 0
      for (const h of hojasDelDesglose(it.breakdowns)) {
        const v = eurV2(h.importe, porEuro)
        const clase = claseDeHoja(h.camino)
        suma[clase] += v
        if (clase === 'promo' && esPromoDeEnvio(h.camino.join('>'))) envioRegalado += v
        if (clase === 'cargo' && /Principal$/i.test(h.camino[h.camino.length - 1] ?? '') && h.camino[0] === 'ProductCharges') principal += v
      }
      const cargos = suma.cargo + suma.iva
      if (tipo === 'Shipment') {
        tarifas.push({
          pedido,
          sku,
          marketplace_id: mercado,
          dia,
          referral: r2(suma.referral),
          fba: r2(suma.fba),
          otras: r2(suma.otras),
          // Como la v0: lo cobrado son todos los cargos (sin el envío regalado); en EE. UU. el impuesto que Amazon retiene no es venta
          cobrado: r2(cargos + envioRegalado + (sinIva ? suma.retenido : 0)),
          promo: r2(-(suma.promo - envioRegalado)),
          unidades: Number(producto?.quantityShipped ?? 0) || 0,
          iva: sinIva ? 0 : r2(suma.iva),
          ...(!sinIva && suma.retenido ? { ivaRetenido: r2(-suma.retenido) } : {}),
        })
      } else {
        const devuelto = -(cargos + (sinIva ? suma.retenido : 0))
        reembolsos.push({
          clave: `d|r|${pedido}|${sku}|${t.transactionId ?? dia}#${i + 1}`,
          dia,
          marketplace_id: mercado,
          sku,
          tipo: 'reembolso',
          unidades: principal !== 0 ? Number(producto?.quantityShipped ?? 1) || 1 : 0,
          importe: r2(devuelto - suma.promo),
          extra: r2(suma.referral + suma.fba + suma.otras),
          extra_unidades: 0,
          iva: sinIva ? 0 : r2(-suma.iva),
          ...(!sinIva && suma.retenido ? { iva_retenido: r2(suma.retenido) } : {}),
        })
      }
    })
  }
  return { tarifas, reembolsos }
}

/** Un reembolso diferido que Amazon YA ha liberado (llega por la v0 con `r|<pedido>|<sku>|…`) no cuenta dos veces: se quita el provisional */
export function sinDiferidosLiberados<T extends { clave: string }>(movimientos: readonly T[]): T[] {
  const liberados = new Set<string>()
  for (const m of movimientos) {
    if (!m.clave.startsWith('r|')) continue
    const p = m.clave.split('|')
    liberados.add(`${p[1]}|${p[2]}`)
  }
  return movimientos.filter((m) => {
    if (!m.clave.startsWith('d|r|')) return true
    const p = m.clave.split('|')
    return !liberados.has(`${p[2]}|${p[3]}`)
  })
}

/* ------------------------------------------------------------------ */
/* 3 · La publicidad por producto (Amazon Ads)                         */
/* ------------------------------------------------------------------ */

export function movimientosDePublicidad(filas: Array<Record<string, unknown>>, mercado: string, moneda: string | null, porEuro: Record<string, number>): Movimiento[] {
  const juntas = new Map<string, Movimiento>()
  for (const f of filas) {
    const dia = String(f.date ?? '').slice(0, 10)
    const sku = String(f.advertisedSku ?? '').trim()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dia) || !sku) continue
    const k = `p|${mercado}|${sku}|${dia}`
    const x = juntas.get(k) ?? { clave: k, dia, marketplace_id: mercado, sku, tipo: 'publicidad' as const, unidades: 0, importe: 0, extra: 0, extra_unidades: 0 }
    x.importe = r2(x.importe + aEuros(Number(f.cost ?? 0) || 0, moneda, porEuro))
    x.extra = r2(x.extra + aEuros(Number(f.sales1d ?? 0) || 0, moneda, porEuro))
    x.extra_unidades += Number(f.unitsSoldClicks1d ?? 0) || 0
    juntas.set(k, x)
  }
  return [...juntas.values()].filter((m) => m.importe !== 0 || m.extra !== 0)
}

/* ------------------------------------------------------------------ */
/* El resumen de cada día                                              */
/* ------------------------------------------------------------------ */

export interface LineaGuardada {
  pedido: string
  sku: string
  marketplace_id: string
  dia: string
  asin: string | null
  unidades: number
  ventas: number | null
  promo: number
  tarifa_referral: number | null
  tarifa_fba: number | null
  otras_tarifas: number | null
  tarifas_reales: boolean
  /** Pedido FBM (lo envía el vendedor) y lo cobrado por el envío: para el coste de envío (migración 349) */
  fbm?: boolean
  envio?: number | null
  /** El IVA que Amazon cobró en la línea (cuando llega el dinero; migración 354) */
  iva_amazon?: number | null
  /** País al que se envió (migración 361): para no poner IVA a lo que sale del país de la cuenta, como Sellerboard */
  pais_envio?: string | null
  /** El IVA que Amazon retuvo como facilitador en la línea (migración 362; null = ninguno) */
  iva_retenido?: number | null
}

export interface FilaDia {
  marketplace_id: string
  sku: string
  dia: string
  asin: string | null
  unidades: number
  pedidos: number
  ventas: number
  promo: number
  tarifa_referral: number
  tarifa_fba: number
  otras_tarifas: number
  tarifas_estimadas: number
  reembolsos: number
  reembolsado: number
  comision_reembolso: number
  ajustes: number
  publicidad: number
  ventas_ppc: number
  unidades_ppc: number
  /** De los pedidos FBM: unidades, pedidos y lo cobrado por el envío (migración 349) */
  unidades_fbm: number
  pedidos_fbm: number
  envio_cobrado: number
  /** Migración 354: líneas FBM (pedido × SKU), tarifas de la cuenta por tipo (ya incluidas en otras_tarifas), devoluciones y el IVA de Amazon */
  lineas_fbm: number
  tarifa_entrante: number
  tarifa_almacenamiento: number
  tarifa_suscripcion: number
  devueltas_vendibles: number
  devueltas_inservibles: number
  /** null = ninguna línea ni reembolso de la fila trae el IVA de Amazon */
  iva_amazon: number | null
  /** Ventas y promos de los pedidos enviados FUERA del país del mercado (migración 361): sin IVA si la cuenta lo tiene así */
  ventas_fuera: number
  promo_fuera: number
  /** Migración 362 · los pedidos (y sus reembolsos) en los que Amazon RETIENE el IVA como facilitador: su base (ventas − promoción − lo reembolsado)
   *  no lleva el % de IVA de la cuenta, y su IVA es lo retenido */
  base_retenida: number
  iva_retenido: number
  /** Migración 392 · el IVA de lo enviado a OTRO país de la UE (Amazon.es → Portugal), el de ese país: el que calculó Amazon en el pedido o, si aún no ha
   *  llegado su dinero, el tipo general del país de destino. Lo usa la «Ventanilla única de la Unión» (OSS). Lo que sale de la UE no lleva */
  iva_fuera: number
  /** Migración 369 · unidades que cuestan su coste sin venderse por los ajustes de Amazon (perdidas, dañadas, devoluciones que no volvieron; en negativo
   *  las que aparecen después). Ver unidadesPerdidasDeAjuste */
  perdidas: number
}

/** De qué tipo es una tarifa de la cuenta, por su clave (que lleva la lista, el motivo y los tipos de tarifa) */
export function tipoDeTarifa(clave: string): 'entrante' | 'almacenamiento' | 'suscripcion' | null {
  if (/InboundTransportation|InboundConvenience|InboundPlacement|InboundDefect|PartneredCarrier/i.test(clave)) return 'entrante'
  if (/Storage/i.test(clave)) return 'almacenamiento'
  if (/Subscription/i.test(clave)) return 'suscripcion'
  return null
}

/** Comisión de venta por defecto cuando un SKU todavía no tiene ninguna real: el 15 % de casi todas las categorías, CON el 21 % de IVA dentro, como
 *  vienen las reales (el panel les quita el IVA al sumar: lib/ventas/panel.ts) */
export const REFERRAL_POR_DEFECTO = 0.15 * 1.21

/** Lo que Amazon dice que cobrará por un SKU (su estimación de tarifas, `amazon_fees_estimados`), SIN IVA ni tasa digital, como la da Amazon */
export interface TarifaDeAmazon {
  /** Comisión de venta en tanto por uno, al precio al que se pidió */
  pct: number
  /** El precio por unidad al que se pidió (con IVA, el publicado) */
  referencia: number
  /** Tarifa de logística por unidad (la del escenario FBA). null = no la sabemos */
  fba: number | null
}

/** Tasa digital que Amazon suma a sus tarifas en cada país (la cobra como `DigitalServicesFee`, que aquí va con la comisión) */
const TASA_DIGITAL: Record<string, number> = { A1RKKUPIHCS9HS: 0.03, A13V1IB3VIYZZH: 0.03, APJ6JRA9NG5V4: 0.03, A1F83G8C2ARO7P: 0.02 }

/**
 * Las tarifas de una línea sin las reales, con la estimación de Amazon para ese SKU: comisión × precio y logística × unidades, con la tasa digital del
 * país y el IVA dentro (como vienen las reales; fuera de Europa, sin IVA). Solo si el precio de la línea está a menos de un 25 % del precio al que se
 * pidió: la comisión tiene mínimos por artículo y tramos, y lejos de ese precio el porcentaje ya no vale (el mismo criterio que el motor de Entrais).
 */
export function tarifasConEstimacion(t: TarifaDeAmazon | undefined, ventas: number, unidades: number, mercado: string, fbm: boolean): { referral: number; fba: number } | null {
  if (!t || !(t.pct >= 0) || !(t.referencia > 0) || !(ventas > 0) || !(unidades > 0)) return null
  const precio = ventas / unidades
  if (Math.abs(t.referencia - precio) / precio > 0.25) return null
  const factor = (1 + (TASA_DIGITAL[mercado] ?? 0)) * (SIN_IVA.has(mercado) ? 1 : 1.21)
  return { referral: -t.pct * ventas * factor, fba: !fbm && t.fba != null ? -t.fba * unidades * factor : 0 }
}

/**
 * LO QUE AMAZON PIERDE, COMO SELLERBOARD (migración 369). De un ajuste de Amazon (su `clave` lleva el tipo: `o|AdjustmentEventList|<fecha>|<tipo>|…`):
 *   · perdido o dañado en el almacén, faltante de entrada o devolución que no volvió (Amazon lo reembolsa) → esas unidades cuestan su coste (+);
 *   · lo que aparece después y Amazon se cobra de vuelta (clawback) → el coste vuelve (−).
 * Sellerboard lo llama «Missing from inbound» y «Cost of missing returns»; comprobado al céntimo con Creative Toys (nov 2026: −25,97 € y −29,82 €).
 * Lo que Amazon paga por ellas ya va en «ajustes».
 */
const AJUSTE_QUE_PIERDE = /^(WAREHOUSE_LOST|WAREHOUSE_LOST_MANUAL|WAREHOUSE_DAMAGE|WAREHOUSE_DAMAGE_EXCEPTION|MISSING_FROM_INBOUND|INBOUND_CARRIER_DAMAGE|REVERSAL_REIMBURSEMENT)$/i
const AJUSTE_QUE_DEVUELVE = /^(COMPENSATED_CLAWBACK|MISSING_FROM_INBOUND_CLAWBACK)$/i
export function unidadesPerdidasDeAjuste(clave: string, unidades: number): number {
  const partes = clave.split('|')
  if (partes[0] !== 'o' || partes[1] !== 'AdjustmentEventList') return 0
  const tipo = (partes[3] ?? '').trim()
  const u = Math.abs(Number(unidades)) || 0
  if (AJUSTE_QUE_PIERDE.test(tipo)) return u
  if (AJUSTE_QUE_DEVUELVE.test(tipo)) return -u
  return 0
}

/** Lo que Amazon ha cobrado de verdad a un SKU en un país (sus líneas con tarifas reales): de ahí sale la estimación de las que aún no las tienen */
export interface TarifasAprendidas { ventas: number; referral: number; fba: number; otras: number; unidades: number }

/** PURA. Lo aprendido por `mercado|sku` de las líneas con tarifas reales */
export function aprenderTarifas(lineas: readonly Pick<LineaGuardada, 'marketplace_id' | 'sku' | 'ventas' | 'unidades' | 'tarifas_reales' | 'tarifa_referral' | 'tarifa_fba' | 'otras_tarifas'>[]): Map<string, TarifasAprendidas> {
  const aprendido = new Map<string, TarifasAprendidas>()
  for (const l of lineas) {
    if (!l.tarifas_reales || l.ventas == null || !(l.ventas > 0)) continue
    const k = `${l.marketplace_id}|${l.sku}`
    const a = aprendido.get(k) ?? { ventas: 0, referral: 0, fba: 0, otras: 0, unidades: 0 }
    a.ventas += l.ventas
    a.referral += l.tarifa_referral ?? 0
    a.fba += l.tarifa_fba ?? 0
    a.otras += l.otras_tarifas ?? 0
    a.unidades += l.unidades
    aprendido.set(k, a)
  }
  return aprendido
}

/**
 * PURA. Las tarifas de una línea que aún no tiene las reales (en negativo, con IVA como las reales): con lo que Amazon le ha cobrado antes a
 * ese SKU; si nunca, con lo que Amazon dice que le cobrará (tarifasConEstimacion); y si tampoco, un 15 %. La misma regla en el resumen del día
 * y en el desglose de un pedido.
 */
export function estimarTarifas(
  l: Pick<LineaGuardada, 'unidades' | 'marketplace_id'> & { fbm?: boolean },
  ventas: number,
  a: TarifasAprendidas | undefined,
  amazon: TarifaDeAmazon | undefined,
): { referral: number; fba: number; otras: number } {
  const estimada = a ? null : tarifasConEstimacion(amazon, ventas, l.unidades, l.marketplace_id, Boolean(l.fbm))
  return {
    referral: a && a.ventas > 0 ? (a.referral / a.ventas) * ventas : estimada ? estimada.referral : -REFERRAL_POR_DEFECTO * ventas,
    fba: a && a.unidades > 0 ? (a.fba / a.unidades) * l.unidades : estimada ? estimada.fba : 0,
    // Las demás por unidad (en FBM, el envío que Amazon retiene: ShippingHB)
    otras: a && a.unidades > 0 ? (a.otras / a.unidades) * l.unidades : 0,
  }
}

/**
 * Junta las líneas de pedido y los movimientos en una fila por país × SKU × día. Las líneas sin precio toman el precio medio de ese SKU; las que aún no
 * tienen sus tarifas reales las estiman con lo que Amazon ha cobrado a ese SKU (proporción de comisión y tarifa FBA por unidad); si nunca, con lo que
 * Amazon dice que le cobrará (`tarifasAmazon`, por `mercado|sku`: ver tarifasConEstimacion); y si tampoco, un 15 %.
 */
/** `devoluciones`: las de FBA (para el coste de lo devuelto: vendibles e inservibles por día y SKU), en el mercado principal de la cuenta */
export function resumirDias(lineas: readonly LineaGuardada[], movimientos: readonly Movimiento[], devoluciones: ReadonlyArray<{ dia: string; sku: string; unidades: number; vendible: boolean; mercado: string }> = [], tarifasAmazon?: ReadonlyMap<string, TarifaDeAmazon>): FilaDia[] {
  // Lo aprendido de cada SKU con tarifas reales
  const aprendido = aprenderTarifas(lineas)
  const precio = new Map<string, { ventas: number; unidades: number }>()
  for (const l of lineas) {
    const k = `${l.marketplace_id}|${l.sku}`
    if (l.ventas != null && l.unidades > 0) {
      const p = precio.get(k) ?? { ventas: 0, unidades: 0 }
      p.ventas += l.ventas
      p.unidades += l.unidades
      precio.set(k, p)
    }
  }

  const filas = new Map<string, FilaDia & { _pedidos: Set<string>; _fbm: Set<string> }>()
  const fila = (mercado: string, sku: string, dia: string, asin: string | null) => {
    const k = `${dia}|${mercado}|${sku}`
    let f = filas.get(k)
    if (!f) {
      f = { marketplace_id: mercado, sku, dia, asin, unidades: 0, pedidos: 0, ventas: 0, promo: 0, tarifa_referral: 0, tarifa_fba: 0, otras_tarifas: 0, tarifas_estimadas: 0, reembolsos: 0, reembolsado: 0, comision_reembolso: 0, ajustes: 0, publicidad: 0, ventas_ppc: 0, unidades_ppc: 0, unidades_fbm: 0, pedidos_fbm: 0, envio_cobrado: 0, lineas_fbm: 0, tarifa_entrante: 0, tarifa_almacenamiento: 0, tarifa_suscripcion: 0, devueltas_vendibles: 0, devueltas_inservibles: 0, iva_amazon: null, ventas_fuera: 0, promo_fuera: 0, base_retenida: 0, iva_retenido: 0, iva_fuera: 0, perdidas: 0, _pedidos: new Set(), _fbm: new Set() }
      filas.set(k, f)
    }
    if (!f.asin && asin) f.asin = asin
    return f
  }

  // Cada pedido cuenta UNA vez: se apunta a su línea con más unidades (un pedido de 3 SKU contaba 3 pedidos, y el pick & pack y el envío
  // «por pedido» cobraban 3 paquetes)
  const dueno = new Map<string, LineaGuardada>()
  for (const l of lineas) {
    const d = dueno.get(l.pedido)
    if (!d || l.unidades > d.unidades || (l.unidades === d.unidades && `${l.marketplace_id}|${l.sku}` < `${d.marketplace_id}|${d.sku}`)) dueno.set(l.pedido, l)
  }

  for (const l of lineas) {
    const k = `${l.marketplace_id}|${l.sku}`
    const p = precio.get(k)
    const ventas = l.ventas ?? (p && p.unidades > 0 ? (p.ventas / p.unidades) * l.unidades : 0)
    const f = fila(l.marketplace_id, l.sku, l.dia, l.asin)
    f.unidades += l.unidades
    const esDueno = dueno.get(l.pedido) === l
    if (esDueno) f._pedidos.add(l.pedido)
    if (l.iva_amazon != null) f.iva_amazon = (f.iva_amazon ?? 0) + l.iva_amazon
    if (l.fbm) {
      f.unidades_fbm += l.unidades
      f.lineas_fbm++
      if (esDueno) f._fbm.add(l.pedido)
      f.envio_cobrado += l.envio ?? 0
    }
    f.ventas += ventas
    f.promo += l.promo
    // Enviado a otro país que el del mercado (Amazon.es → Portugal): se apunta aparte para el IVA
    const paisMercado = paisDeMercado(l.marketplace_id)
    // IVA retenido por Amazon (facilitador): su IVA es lo retenido; no se cuenta además como «fuera»
    if (l.iva_retenido) {
      f.base_retenida += ventas - l.promo
      f.iva_retenido += l.iva_retenido
    } else if (l.pais_envio && paisMercado && l.pais_envio !== paisMercado) {
      f.ventas_fuera += ventas
      f.promo_fuera += l.promo
      // Ventanilla única: si el destino es de la UE, su IVA (el de Amazon, que va al tipo del país de destino; si no ha llegado, el tipo general de allí)
      const tipo = IVA_UE[l.pais_envio]
      if (tipo != null) f.iva_fuera += l.iva_amazon != null ? l.iva_amazon : ((ventas - l.promo) * tipo) / (100 + tipo)
    }
    if (l.tarifas_reales) {
      f.tarifa_referral += l.tarifa_referral ?? 0
      f.tarifa_fba += l.tarifa_fba ?? 0
      f.otras_tarifas += l.otras_tarifas ?? 0
    } else {
      // Sin nada real de ese SKU: lo que Amazon dice que le cobrará (un 7 % de categoría no es el 15 % de por defecto; Entrais, 2 dic 2026)
      const { referral, fba, otras } = estimarTarifas(l, ventas, aprendido.get(k), tarifasAmazon?.get(k))
      f.tarifa_referral += referral
      f.tarifa_fba += fba
      f.otras_tarifas += otras
      f.tarifas_estimadas += referral + fba + otras
    }
  }

  for (const m of movimientos) {
    if (m.tipo === 'publicidad') {
      const f = fila(m.marketplace_id, m.sku, m.dia, null)
      f.publicidad += m.importe
      f.ventas_ppc += m.extra
      f.unidades_ppc += m.extra_unidades
    } else if (m.tipo === 'reembolso') {
      const f = fila(m.marketplace_id, m.sku, m.dia, null)
      f.reembolsos += m.unidades
      f.reembolsado += m.importe
      f.comision_reembolso += m.extra
      if (m.iva != null) f.iva_amazon = (f.iva_amazon ?? 0) - m.iva
      // Reembolso de un pedido con el IVA retenido por Amazon: sale de la base retenida y deshace su IVA
      if (m.iva_retenido) {
        f.base_retenida -= m.importe
        f.iva_retenido -= m.iva_retenido
      }
    } else if (m.tipo === 'tarifa_pedido') {
      // Tarifas reales de un pedido que ya no está entre las líneas guardadas: cuentan el día en que se cobran
      const f = fila(m.marketplace_id, m.sku, m.dia, null)
      f.otras_tarifas += m.importe
    } else {
      const f = fila(m.marketplace_id, m.sku, m.dia, null)
      if (m.tipo === 'ajuste') {
        f.ajustes += m.importe
        f.perdidas += unidadesPerdidasDeAjuste(m.clave, m.unidades)
      }
      else {
        f.otras_tarifas += m.importe
        const t = tipoDeTarifa(m.clave)
        if (t === 'entrante') f.tarifa_entrante += m.importe
        else if (t === 'almacenamiento') f.tarifa_almacenamiento += m.importe
        else if (t === 'suscripcion') f.tarifa_suscripcion += m.importe
      }
    }
  }
  for (const d of devoluciones) {
    const f = fila(d.mercado, d.sku, d.dia, null)
    if (d.vendible) f.devueltas_vendibles += d.unidades
    else f.devueltas_inservibles += d.unidades
  }

  return [...filas.values()].map(({ _pedidos, _fbm, ...f }) => ({
    ...f,
    pedidos: _pedidos.size,
    pedidos_fbm: _fbm.size,
    envio_cobrado: r2(f.envio_cobrado),
    ventas: r2(f.ventas),
    promo: r2(f.promo),
    tarifa_referral: r2(f.tarifa_referral),
    tarifa_fba: r2(f.tarifa_fba),
    otras_tarifas: r2(f.otras_tarifas),
    tarifas_estimadas: r2(f.tarifas_estimadas),
    reembolsado: r2(f.reembolsado),
    comision_reembolso: r2(f.comision_reembolso),
    ajustes: r2(f.ajustes),
    publicidad: r2(f.publicidad),
    ventas_ppc: r2(f.ventas_ppc),
    tarifa_entrante: r2(f.tarifa_entrante),
    tarifa_almacenamiento: r2(f.tarifa_almacenamiento),
    tarifa_suscripcion: r2(f.tarifa_suscripcion),
    iva_amazon: f.iva_amazon == null ? null : r2(f.iva_amazon),
    base_retenida: r2(f.base_retenida),
    iva_retenido: r2(f.iva_retenido),
    iva_fuera: r2(f.iva_fuera),
  }))
}


/* ------------------------------------------------------------------ */
/* Devoluciones de FBA (los motivos de los reembolsos)                 */
/* ------------------------------------------------------------------ */

export const INFORME_DEVOLUCIONES = 'GET_FBA_FULFILLMENT_CUSTOMER_RETURNS_DATA'

export interface Devolucion {
  pedido: string
  sku: string
  fecha: string
  lpn: string
  unidades: number
  motivo: string | null
  comentario: string | null
  estado: string | null
  disposicion: string | null
}

/** PURA. El informe de devoluciones de FBA (TSV con cabecera): una fila por devolución, sin nada del comprador más que su comentario */
export function parsearDevoluciones(texto: string): Devolucion[] {
  const filas = texto.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  if (filas.length < 2) return []
  const cab = filas[0].split('\t').map((h) => h.trim().toLowerCase())
  const i = (n: string) => cab.indexOf(n)
  const c = { fecha: i('return-date'), pedido: i('order-id'), sku: i('sku'), cantidad: i('quantity'), disp: i('detailed-disposition'), motivo: i('reason'), estado: i('status'), lpn: i('license-plate-number'), coment: i('customer-comments') }
  if (c.pedido < 0 || c.sku < 0 || c.fecha < 0) return []
  const val = (cols: string[], k: number) => (k >= 0 ? (cols[k] ?? '').trim() : '')
  const salida: Devolucion[] = []
  for (const l of filas.slice(1)) {
    const cols = l.split('\t')
    const pedido = val(cols, c.pedido)
    const sku = val(cols, c.sku)
    const t = Date.parse(val(cols, c.fecha))
    if (!pedido || !sku || !Number.isFinite(t)) continue
    salida.push({
      pedido,
      sku,
      fecha: new Date(t).toISOString(),
      lpn: val(cols, c.lpn),
      unidades: Math.max(1, Number(val(cols, c.cantidad)) || 1),
      motivo: val(cols, c.motivo) || null,
      comentario: val(cols, c.coment) || null,
      estado: val(cols, c.estado) || null,
      disposicion: val(cols, c.disp) || null,
    })
  }
  return salida
}

/** El motivo de Amazon (código) en español */
const MOTIVOS: Record<string, string> = {
  UNWANTED_ITEM: 'Ya no lo quiere',
  ORDERED_WRONG_ITEM: 'Pidió el artículo equivocado',
  DEFECTIVE: 'Defectuoso',
  QUALITY_UNACCEPTABLE: 'Calidad inaceptable',
  DAMAGED_BY_CARRIER: 'Llegó dañado (transporte)',
  DAMAGED_BY_FC: 'Llegó dañado (almacén de Amazon)',
  NOT_AS_DESCRIBED: 'No es como se describe',
  MISSING_PARTS: 'Faltan piezas o accesorios',
  FOUND_BETTER_PRICE: 'Encontró mejor precio',
  NO_REASON_GIVEN: 'Sin motivo',
  UNAUTHORIZED_PURCHASE: 'Compra no autorizada',
  NOT_COMPATIBLE: 'No es compatible',
  PART_NOT_COMPATIBLE: 'No es compatible',
  MISSED_ESTIMATED_DELIVERY: 'Llegó tarde',
  EXTRA_ITEM: 'Recibió un artículo de más',
  SWITCHEROO: 'Devolvió otro artículo',
  DID_NOT_LIKE_FABRIC: 'No le gustó el material',
  APPAREL_TOO_SMALL: 'Demasiado pequeño',
  APPAREL_TOO_LARGE: 'Demasiado grande',
  APPAREL_STYLE: 'No le gustó el estilo',
  EXCESSIVE_INSTALLATION: 'Montaje demasiado complicado',
  UNDELIVERABLE_REFUSED: 'No se pudo entregar (rechazado)',
  UNDELIVERABLE_UNKNOWN: 'No se pudo entregar',
  UNDELIVERABLE_INSUFFICIENT_ADDRESS: 'No se pudo entregar (dirección)',
  UNDELIVERABLE_FAILED_DELIVERY_ATTEMPTS: 'No se pudo entregar (ausente)',
  UNDELIVERABLE_CARRIER_MISS_SORTED: 'No se pudo entregar (transportista)',
  MISORDERED: 'Pidió el artículo equivocado',
  NEVER_ARRIVED: 'No le llegó',
  WRONG_ITEM: 'Le llegó otro artículo',
}
export function motivoEnEspanol(codigo: string | null | undefined): string {
  if (!codigo) return 'Sin motivo'
  const k = codigo.trim().toUpperCase().replace(/^CR-/, '')
  if (MOTIVOS[k]) return MOTIVOS[k]
  const t = k.replace(/_/g, ' ').toLowerCase()
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** El país de un mercado de Amazon («ES» para Amazon.es); el Reino Unido como «GB», que es como lo escribe el informe */
export function paisDeMercado(mkt: string): string | null {
  const m = AMAZON_MARKETPLACES.find((x) => x.id === mkt)
  if (!m) return null
  return m.countryCode === 'UK' ? 'GB' : m.countryCode
}

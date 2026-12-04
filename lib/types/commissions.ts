export interface Client {
  id: string
  name: string
  base_commission_rate: number
  /** La palabra que identifica su marca propia en el título. Ver la migración 173 */
  marca_propia?: string | null
  /** La tasa de la marca propia. El resto va a base_commission_rate */
  tasa_marca_propia?: number | null
  /**
   * Sobre qué se calcula la comisión. Ver la migración 177.
   *
   * `facturacion` — sobre las ventas sin IVA. Es lo normal.
   * `beneficio`   — sobre la suma de «Net profit» del informe de Sellerboard.
   *                 Creative Toys: 7,5 % del beneficio.
   */
  modo_calculo?: 'facturacion' | 'beneficio' | null
  created_at: string
  updated_at: string
}

export interface CommissionException {
  id: string
  client_id: string
  keyword: string
  special_rate: number
  created_at: string
}

export interface CommissionReport {
  id: string
  slug: string | null
  client_id: string
  period: string | null
  data: CommissionCalculationData
  status: 'draft' | 'final' | 'archived'
  created_at: string
  updated_at: string
}

export interface CommissionCalculationData {
  summary: {
    totalSales: number
    totalRefunds: number
    realTurnover: number
    totalIva: number // IVA total descontado
    netBase: number // Base sin IVA
    totalCommission: number
    averageCommissionRate: number
    totalOrders: number
    byCurrency?: Record<string, {
      currency: string
      unitsGross: number
      unitsNet: number
      netBase: number
      iva: number
      totalInclusive: number
      commission: number
    }>
    // Para ShoesF: comparación entre años
    previousYearNetBase?: number // Base neta año anterior
    currentYearNetBase?: number // Base neta año actual
    excessAmount?: number // Excedente (año actual - año anterior)
    // Para ShoesF: desglose y agregados
    commissionRateUsed?: number // Tasa final usada (puede ser override)
    byJurisdiction?: Record<
      string,
      {
        jurisdiction: string
        previousYearNetBase: number
        currentYearNetBase: number
        excessAmount: number
      }
    >
    calculationBreakdown?: {
      includedTransactionTypes: Record<string, number>
      excludedTransactionTypes: Record<string, number>
      previousYear: {
        grossSales: number
        refunds: number
        netBase: number
        grossProduct?: number
        grossShipping?: number
        refundsProduct?: number
        refundsShipping?: number
        baseProductNet?: number
        baseShippingNet?: number
      }
      currentYear: {
        grossSales: number
        refunds: number
        netBase: number
        grossProduct?: number
        grossShipping?: number
        refundsProduct?: number
        refundsShipping?: number
        baseProductNet?: number
        baseShippingNet?: number
      }
      formula: {
        excessAmount: number
        commissionRate: number
        totalCommission: number
      }
    }
    // Para SHOPLAMP: excedente sobre baseline fijo
    baselineAmount?: number // Baseline acordado (ej: 3500)
    /** SHOPLAMP: el envío del mes (Sellerboard, columna Shipping) restado de la base neta antes de la base. Sin poner = no se subió */
    shippingDeducted?: number
    /** Desde el 4 dic 2026, el envío restado es solo el de los pedidos de fuera de España. Sin poner = el de todos (informes anteriores) */
    shippingScope?: 'fuera_de_espana'
    // Para DIRU: beneficios totales
    totalBenefits?: number // Total de beneficios de la pestaña
    /**
     * Marca que este informe se calculó sobre el BENEFICIO y no sobre la
     * facturación. La pantalla del reporte la mira para enseñar las columnas
     * que tocan —coste de producto, comisiones de Amazon, beneficio— en vez de
     * «Base neta», que en este modo no significa lo que dice.
     */
    modoCalculo?: 'facturacion' | 'beneficio'
    /** Suma del coste de producto (Cost of Goods), cuando el informe lo trae */
    totalCostOfGoods?: number
    /** Suma de las comisiones que se lleva Amazon */
    totalAmazonFees?: number
    /** Suma del gasto en publicidad (PPC y demás) */
    totalAds?: number
    /** Moneda del informe (migración 374). Sin poner = EUR. Portico LLC: USD */
    moneda?: string
    /** La comisión del mes sola, cuando hay un cobro extra que se suma (`extra`). Sin extra, es `totalCommission` */
    comisionDelMes?: number
    /**
     * UN COBRO EXTRA QUE SE SUMA A LA DEL MES (Portico en febrero de 2027): el beneficio de su propio Sellerboard —los seis meses de
     * `periodo`— por su tasa. `totalCommission` ya lo incluye.
     */
    extra?: { periodo: string; beneficio: number; tasa: number; comision: number }
  }
  // CSV original subido (para poder descargarlo tal cual en el reporte)
  /**
   * YA NO SE ESCRIBE. Queda declarado porque los informes viejos lo tienen
   * dentro hasta que la migración 199 los limpie, y quitarlo del tipo dejaría
   * sin nombre a un dato que sigue existiendo en la base.
   *
   * Era el CSV fiscal de Amazon entero, con datos de comprador, dentro de una
   * fila que se leía sin sesión. Nadie debe volver a rellenarlo.
   */
  originalCsv?: string
  rows: CommissionRow[]
  errors: string[]
}

export interface CommissionRow {
  productTitle: string
  asin: string
  orderId?: string
  date?: string
  quantity?: number
  currency?: string
  jurisdiction?: string
  grossSales: number
  refunds: number
  realTurnover: number
  iva: number // IVA calculado (21%)
  netBase: number // Base sin IVA
  commissionRate: number
  commission: number
  appliedException?: string
  rowNumber: number // Número de fila original
  // Para ShoesF: comparación entre años
  previousYearNetBase?: number // Base neta del año anterior para este producto
  currentYearNetBase?: number // Base neta del año actual para este producto
  // Para Ham Master y formato Amazon: detalle por línea (SHIPMENT/RETURN/REFUND)
  transactionTypeLabel?: 'Venta' | 'Devolución'
  baseProductNet?: number   // OUR_PRICE Tax Exclusive (sin IVA)
  baseShippingNet?: number   // SHIPPING Tax Exclusive (sin IVA)
  promoNet?: number
  taxAmount?: number
  netLine?: number
  // Para el modo «beneficio» (Sellerboard): lo que hace falta para que se vea
  // de dónde sale el beneficio de cada producto y no solo su importe final.
  /** Lo que cuesta comprar el producto (Cost of Goods), en positivo */
  costOfGoods?: number
  /** Lo que se lleva Amazon en tarifas, en positivo */
  amazonFees?: number
  /** Lo gastado en publicidad para ese producto, en positivo */
  adsSpend?: number
  /** El beneficio del producto: la columna «Net profit» tal cual */
  netProfit?: number
  /** Beneficio sobre ventas, en tanto por uno */
  margin?: number
  /**
   * Unidades devueltas. Va aparte de `refunds`, que es el IMPORTE: en el
   * informe de Sellerboard son dos columnas distintas —«Refunds» cuenta
   * unidades y «Refund cost» es el dinero— y confundirlas hacía que la
   * pantalla restara un número de unidades de un importe en euros.
   */
  unitsRefunded?: number
}


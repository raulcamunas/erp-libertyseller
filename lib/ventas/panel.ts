/**
 * VENTAS (EL «SELLERBOARD» PROPIO) · LAS CUENTAS DEL PANEL, PURAS (valen en el navegador). Se comprueba con panel.prueba.ts.
 * ======================================================================================================================
 * Los periodos de las baldosas (como Sellerboard: Hoy / Ayer / Este mes / Pronóstico / Mes pasado, y las otras tandas), con qué se comparan, y de las
 * filas del resumen diario (`ventas_dia`) el beneficio:
 *
 *   ventas  − promociones + tarifas de Amazon (negativas) + coste de los reembolsos − publicidad − IVA − coste de los productos + ajustes  = ganancia neta
 *
 *   · coste de los reembolsos = − lo devuelto al comprador + lo que Amazon devuelve o cobra de comisiones por el reembolso
 *   · IVA = (ventas − promociones − lo devuelto) × iva / (100 + iva), con su signo (un día con solo reembolsos recupera IVA)
 *   · ajustes = lo que Amazon reembolsa (inventario perdido o dañado, cargos al comprador): suma
 *
 * LAS TARIFAS DE AMAZON, SIN SU IVA (26 nov 2026, cuadrando con Sellerboard): Amazon da las comisiones, la tarifa FBA, la suscripción y las comisiones de los
 * reembolsos CON el IVA dentro (3,73 € de comisión de un juego de 19,99 € = 15 % + IVA), y ese IVA el vendedor lo recupera. Se guardan como vienen y aquí
 * se quitan: tarifa / (1 + IVA). Con IVA 0 (una cuenta de fuera de la UE) no cambia nada.
 */
import type { AjustesCuenta } from './ajustes'

export const DIA_MS = 86_400_000

/** El IVA estándar de cada país de Amazon (para el interruptor «IVA de cada país», OSS). Fuera de la UE (EE. UU., Canadá, México), 0 */
export const IVA_DE_PAIS: Readonly<Record<string, number>> = {
  A1RKKUPIHCS9HS: 21, // España
  A13V1IB3VIYZZH: 20, // Francia
  A1PA6795UKMFR9: 19, // Alemania
  APJ6JRA9NG5V4: 22, // Italia
  A1F83G8C2ARO7P: 20, // Reino Unido
  A1805IZSGTT6HS: 21, // Países Bajos
  AMEN7PMS3EDWL: 21, // Bélgica
  A28R8C7NBKEWEA: 23, // Irlanda
  A1C3SOZRARQ6R3: 23, // Polonia
  A2NODRKZP88ZB9: 25, // Suecia
  A33AVAJ2PDY3EV: 20, // Turquía
  ATVPDKIKX0DER: 0,
  A2EUQ1WTGCTBG2: 0,
  A1AM78C64UM0Y8: 0,
}

/** El IVA de la cuenta y, si los hay, sus ajustes (página «Configuración»): sin ajustes calcula como siempre */
export type Iva = number | ({ pct: number; porPais: boolean } & Partial<AjustesCuenta>)
export const ivaDeLaCuenta = (iva: Iva): number => (typeof iva === 'number' ? iva : iva.pct)
/** El IVA que se quita a las ventas de un mercado */
export const ivaDeVentas = (iva: Iva, mkt: string): number => (typeof iva !== 'number' && iva.porPais ? (IVA_DE_PAIS[mkt] ?? iva.pct) : ivaDeLaCuenta(iva))

/** Una fila del resumen tal y como viaja al navegador (compacta) */
export interface FilaPanel {
  dia: string
  mkt: string
  sku: string
  asin: string | null
  unidades: number
  pedidos: number
  ventas: number
  promo: number
  referral: number
  fba: number
  otras: number
  estimadas: number
  reembolsos: number
  reembolsado: number
  comisionReembolso: number
  ajustes: number
  publicidad: number
  ventasPpc: number
  unidadesPpc: number
  /** Coste de enviar los pedidos FBM de esa fila (euros, en positivo), según los perfiles de «Costo de envío» (lib/ventas/panel-servidor.ts) */
  envio?: number
  /** Líneas de esa fila que salieron en el paquete de otro producto del mismo pedido y cuyo envío está apuntado entero en el otro (pedidos antiguos: ya no se sabe en cuál) */
  envioEnOtro?: number
  /** Unidades que envía el propio vendedor (el resto las envía Amazon) */
  unidadesFbm?: number
  /** Lo que cuesta preparar esos pedidos FBM (FBM Pick & Pack de la Configuración) */
  pickpack?: number
  /** Migración 354 (todo opcional): tarifas de la cuenta por tipo, ya incluidas en `otras` (en negativo, con IVA como llegan) */
  entrante?: number
  almacenamiento?: number
  suscripcion?: number
  /** Devoluciones de FBA de ese día y SKU: las que vuelven vendibles y las que no */
  devueltasVendibles?: number
  devueltasInservibles?: number
  /** El IVA que calculó Amazon (ventas − reembolsos), para VCS. null/undefined = no hay dato */
  ivaAmazon?: number | null
  /** El coste de los productos de la fila ya calculado (FIFO por lotes). Sin él: COGS de la ficha × unidades */
  cogs?: number
  /** Ventas y promos de los pedidos enviados fuera del país del mercado (migración 361): sin IVA con «IVA solo en el país de la cuenta» */
  ventasFuera?: number
  promoFuera?: number
  /** Migración 362 · base (ventas − promo − reembolsado) e IVA de los pedidos en los que Amazon RETIENE el IVA como facilitador: su IVA es lo retenido */
  baseRetenida?: number
  ivaRetenido?: number
  /** Migración 369 · unidades que cuestan su coste sin venderse según los AJUSTES de Amazon de ese día: perdidas o dañadas en el almacén, faltantes de
   *  entrada y devoluciones que no volvieron; en negativo las que aparecen después (clawback). Como Sellerboard («Missing from inbound» + «Cost of
   *  missing returns»). Lo que Amazon reembolsa por ellas ya va en «ajustes» */
  perdidasEntrada?: number
  /** Migración 392 · el IVA de lo enviado a otro país de la UE, al tipo de ese país (ventanilla única). undefined = fila de antes de la 392 */
  ivaFuera?: number
  /** El coste por unidad de ese día según el historial de costes (como el de Sellerboard): manda sobre el COGS de la ficha */
  costeUnidad?: number
}

export interface Totales {
  ventas: number
  unidades: number
  pedidos: number
  reembolsos: number
  promo: number
  publicidad: number
  ventasPpc: number
  unidadesPpc: number
  tarifas: number
  referral: number
  fba: number
  otras: number
  estimadas: number
  costeReembolso: number
  reembolsado: number
  ajustes: number
  iva: number
  /** De ese IVA: lo de otros países de la UE (ventanilla única) y lo que Amazon retiene como facilitador. El resto es el de las ventas del país */
  ivaOss: number
  ivaRetenido: number
  /** El IVA de las tarifas de Amazon que se recupera y por eso NO cuenta (en negativo, como las tarifas). Solo informativo */
  ivaTarifas: number
  cogs: number
  /** Coste de envío de los pedidos FBM (en positivo) */
  envio: number
  /** Unidades cuyo envío está apuntado en otro producto del mismo pedido (FilaPanel.envioEnOtro) */
  envioEnOtro: number
  /** Unidades que envía el propio vendedor (FilaPanel.unidadesFbm) */
  unidadesFbm: number
  /** FBM Pick & Pack (en positivo) */
  pickpack: number
  /** El coste de los artículos reembolsados que vuelven al stock (en positivo, dentro de «Coste de los reembolsos», como «Valor de los artículos devueltos» de Sellerboard) */
  valorDevuelto: number
  /** Unidades vendidas de SKU sin coste puesto: el beneficio está inflado por ellas */
  unidadesSinCoste: number
  /** Unidades que Amazon no recibió de los envíos cerrados en el periodo, y su coste (en positivo; dentro de «Coste de los productos») */
  unidadesPerdidasEntrada: number
  perdidasEntrada: number
  bruto: number
  neto: number
  /** Lo que Amazon pagará por esto: ventas − promociones + tarifas CON su IVA ± reembolsos + ajustes (el «Pago estimado» de Sellerboard) */
  pago: number
  margen: number | null
  roi: number | null
  tacos: number | null
  tasaReembolso: number | null
  precioMedio: number | null
}

const r2 = (n: number) => Math.round(n * 100) / 100

export function vacios(): Totales {
  return { ventas: 0, unidades: 0, pedidos: 0, reembolsos: 0, promo: 0, publicidad: 0, ventasPpc: 0, unidadesPpc: 0, tarifas: 0, referral: 0, fba: 0, otras: 0, estimadas: 0, costeReembolso: 0, reembolsado: 0, ajustes: 0, iva: 0, ivaOss: 0, ivaRetenido: 0, ivaTarifas: 0, cogs: 0, envio: 0, envioEnOtro: 0, unidadesFbm: 0, pickpack: 0, valorDevuelto: 0, unidadesSinCoste: 0, unidadesPerdidasEntrada: 0, perdidasEntrada: 0, bruto: 0, neto: 0, pago: 0, margen: null, roi: null, tacos: null, tasaReembolso: null, precioMedio: null }
}

/** Suma unas filas y saca el beneficio. `costes` = coste por unidad de cada SKU (euros) */
export function totalizar(filas: readonly FilaPanel[], ivaPct: Iva, costes: Readonly<Record<string, number>>, escala = 1): Totales {
  const t = vacios()
  const aj: Partial<AjustesCuenta> = typeof ivaPct === 'number' ? {} : ivaPct
  const pct = Math.max(0, ivaDeLaCuenta(ivaPct))
  const quitarIva = 1 / (1 + pct / 100)
  // Las tarifas llevan IVA que se recupera (se cuentan sin él) salvo que la Configuración diga que no, o antes de su fecha
  const factorTarifas = (dia: string) => (aj.tarifasConIva === false || (aj.tarifasIvaDesde && dia < aj.tarifasIvaDesde) ? 1 : quitarIva)
  // El IVA de las ventas, fila a fila (con «IVA de cada país» cada mercado lleva el suyo). CON SU SIGNO: el reembolso cae casi siempre otro día
  // que la venta, y recortar a 0 fila a fila tiraba el IVA que se recupera (ShoesF: ~1.000 € al mes de IVA de más)
  let iva = 0
  // Lo que no va al ritmo de las ventas (tarifas de la cuenta y ajustes de Amazon: filas sin SKU ni unidades), para no multiplicarlo en el pronóstico
  let fijoOtras = 0
  let fijoAjustes = 0
  let fijoPago = 0
  for (const f of filas) {
    const sinIva = factorTarifas(f.dia)
    // «Ignorar costes FBA de envíos entrantes»: el transporte y la colocación de los envíos a Amazon no cuentan como gasto (sí en el pago)
    const otrasF = aj.ignorarEntrantes ? f.otras - (f.entrante ?? 0) : f.otras
    t.ventas += f.ventas
    t.unidades += f.unidades
    t.pedidos += f.pedidos
    t.reembolsos += f.reembolsos
    t.promo += f.promo
    t.publicidad += f.publicidad
    t.ventasPpc += f.ventasPpc
    t.unidadesPpc += f.unidadesPpc
    t.referral += f.referral * sinIva
    t.fba += f.fba * sinIva
    t.otras += otrasF * sinIva
    t.estimadas += f.estimadas * sinIva
    t.reembolsado += f.reembolsado
    t.costeReembolso += f.comisionReembolso * sinIva - f.reembolsado
    // Lo que se ha quitado de las tarifas por ser IVA que se recupera (para enseñarlo, no cuenta)
    t.ivaTarifas += (f.referral + f.fba + otrasF + f.comisionReembolso) * (1 - sinIva)
    t.ajustes += f.ajustes
    t.envio += f.envio ?? 0
    t.envioEnOtro += f.envioEnOtro ?? 0
    t.unidadesFbm += f.unidadesFbm ?? 0
    t.pickpack += f.pickpack ?? 0
    // Lo que Amazon paga (el «Pago estimado» de Sellerboard): ventas − promociones + tarifas con su IVA ± reembolsos + ajustes − publicidad
    t.pago += f.ventas - f.promo + f.referral + f.fba + f.otras + f.comisionReembolso - f.reembolsado + f.ajustes - f.publicidad - (f.ivaRetenido ?? 0)
    if (!f.sku && !f.unidades) {
      fijoOtras += otrasF * sinIva
      fijoAjustes += f.ajustes
      fijoPago += f.otras + f.ajustes
    }
    const sinIvaVentas = aj.ivaVentas === false || (aj.ivaVentasDesde && f.dia < aj.ivaVentasDesde)
    // «Servicio de cálculo del IVA de Amazon» (VCS): el IVA que calculó Amazon pedido a pedido, si la fila lo trae; si no, con el %
    if (!sinIvaVentas && aj.vcs && f.ivaAmazon != null) iva += f.ivaAmazon
    else {
      const r = sinIvaVentas ? 0 : ivaDeVentas(ivaPct, f.mkt)
      // «IVA solo en el país de la cuenta» (como Sellerboard): lo enviado a otro país (Amazon.es → Portugal) va sin IVA; los reembolsos lo restan igual
      const fuera = aj.ivaSoloPais === false ? 0 : (f.ventasFuera ?? 0) - (f.promoFuera ?? 0)
      // Los pedidos en los que Amazon retiene el IVA (facilitador): su IVA es lo retenido, no el % (Sellerboard, «VAT_Facilitator»). Ese dinero no
      // llega al vendedor aunque la cuenta no declare IVA
      iva += (f.ventas - f.promo - fuera - (f.baseRetenida ?? 0) - f.reembolsado) * (r / (100 + r)) + (f.ivaRetenido ?? 0)
      t.ivaRetenido += f.ivaRetenido ?? 0
      // «Ventanilla única de la Unión» (OSS): lo enviado a otro país de la UE SÍ lleva IVA, el de ese país (el que calculó Amazon). En los días de antes
      // de la migración 392 no se sabe el país de destino: al tipo del mercado (lo de fuera de la UE también; es poco)
      if (!sinIvaVentas && aj.oss && fuera) {
        const oss = f.ivaFuera ?? (fuera * r) / (100 + r)
        iva += oss
        t.ivaOss += oss
      }
    }
    if (f.sku) {
      // El coste de ESE día (historial de costes) o, sin historial, el de la ficha
      const c = f.costeUnidad ?? costes[f.sku]
      if (f.cogs != null) t.cogs += f.cogs
      else if (f.unidades) {
        if (c != null && c > 0) t.cogs += c * f.unidades
        else t.unidadesSinCoste += f.unidades
      }
      // Lo reembolsado vuelve al almacén: su coste se recupera (Sellerboard: «Valor de los artículos devueltos»), menos lo que vuelve inservible.
      // «Asume que las devoluciones pendientes no están a la venta»: solo lo que YA ha vuelto vendible
      if (c != null && c > 0) {
        if (aj.devolucionesPendientes) t.valorDevuelto += c * (f.devueltasVendibles ?? 0)
        else t.valorDevuelto += c * (f.reembolsos - (f.devueltasInservibles ?? 0))
      }
      // Lo que Amazon pierde o no devuelve (ajustes de Amazon): se pierde su coste (no va al ritmo de las ventas: no se multiplica en el pronóstico)
      if (f.perdidasEntrada) {
        t.unidadesPerdidasEntrada += f.perdidasEntrada
        if (c != null && c > 0) t.perdidasEntrada += c * f.perdidasEntrada
      }
    }
  }
  t.costeReembolso += t.valorDevuelto
  t.tarifas = t.referral + t.fba + t.otras
  t.iva = iva
  // «Agregar IVA local a los costes de publicidad»: Amazon Ads factura sin IVA y hay quien no lo recupera
  if (aj.ivaPublicidad) {
    t.pago -= t.publicidad * (pct / 100)
    t.publicidad *= 1 + pct / 100
  }
  t.bruto = t.ventas - t.promo + t.tarifas + t.costeReembolso - t.publicidad - t.iva - t.cogs - t.perdidasEntrada - t.envio - t.pickpack + t.ajustes
  t.neto = t.bruto
  if (escala !== 1) {
    for (const k of ['ventas', 'unidades', 'pedidos', 'reembolsos', 'promo', 'publicidad', 'ventasPpc', 'unidadesPpc', 'tarifas', 'referral', 'fba', 'otras', 'estimadas', 'costeReembolso', 'reembolsado', 'ajustes', 'iva', 'ivaOss', 'ivaRetenido', 'ivaTarifas', 'cogs', 'envio', 'pickpack', 'valorDevuelto', 'unidadesSinCoste', 'bruto', 'neto', 'pago'] as const) {
      t[k] = t[k] * escala
    }
    // Las tarifas de la cuenta (suscripción, almacenamiento) y los ajustes se cobran una vez: no se multiplican por el ritmo del mes
    const sobra = escala - 1
    t.otras -= fijoOtras * sobra
    t.tarifas -= fijoOtras * sobra
    t.ajustes -= fijoAjustes * sobra
    t.bruto -= (fijoOtras + fijoAjustes) * sobra
    t.bruto += t.perdidasEntrada * sobra
    t.neto = t.bruto
    t.pago -= fijoPago * sobra
    t.unidades = Math.round(t.unidades)
    t.unidadesFbm = Math.round(t.unidadesFbm * escala)
    t.pedidos = Math.round(t.pedidos)
    t.reembolsos = Math.round(t.reembolsos)
  }
  for (const k of ['ventas', 'promo', 'publicidad', 'ventasPpc', 'tarifas', 'referral', 'fba', 'otras', 'estimadas', 'costeReembolso', 'reembolsado', 'ajustes', 'iva', 'ivaOss', 'ivaRetenido', 'ivaTarifas', 'cogs', 'perdidasEntrada', 'envio', 'pickpack', 'valorDevuelto', 'bruto', 'neto', 'pago'] as const) t[k] = r2(t[k])
  // «Utilizar las ventas netas para calcular el margen»: sobre las ventas sin IVA
  const base = aj.margenSobreNeto ? t.ventas - t.iva : t.ventas
  t.margen = base > 0 ? t.neto / base : null
  // El ROI solo con TODOS los costes puestos: con la mitad sale disparado (beneficio de todo entre el coste de unos pocos)
  t.roi = t.cogs > 0 && t.unidadesSinCoste === 0 ? t.neto / t.cogs : null
  t.tacos = t.ventas > 0 ? t.publicidad / t.ventas : null
  t.tasaReembolso = t.unidades > 0 ? t.reembolsos / t.unidades : null
  t.precioMedio = t.unidades > 0 ? t.ventas / t.unidades : null
  return t
}

/** Suma los totales de varias cuentas (el «Todas las cuentas»): todas las cifras que se suman, y los cocientes recalculados sobre la suma */
export function sumarTotales(lista: readonly Totales[]): Totales {
  const t = vacios()
  const aditivos = ['ventas', 'unidades', 'pedidos', 'reembolsos', 'promo', 'publicidad', 'ventasPpc', 'unidadesPpc', 'tarifas', 'referral', 'fba', 'otras', 'estimadas', 'costeReembolso', 'reembolsado', 'ajustes', 'iva', 'ivaOss', 'ivaRetenido', 'ivaTarifas', 'cogs', 'unidadesPerdidasEntrada', 'perdidasEntrada', 'envio', 'envioEnOtro', 'unidadesFbm', 'pickpack', 'valorDevuelto', 'unidadesSinCoste', 'bruto', 'neto', 'pago'] as const
  for (const x of lista) for (const k of aditivos) t[k] += x[k] ?? 0
  for (const k of aditivos) t[k] = r2(t[k])
  t.margen = t.ventas > 0 ? t.neto / t.ventas : null
  t.roi = t.cogs > 0 && t.unidadesSinCoste === 0 ? t.neto / t.cogs : null
  t.tacos = t.ventas > 0 ? t.publicidad / t.ventas : null
  t.tasaReembolso = t.unidades > 0 ? t.reembolsos / t.unidades : null
  t.precioMedio = t.unidades > 0 ? t.ventas / t.unidades : null
  return t
}

/* ------------------------------------------------------------------ */
/* Periodos                                                            */
/* ------------------------------------------------------------------ */

export interface Rango {
  desde: string
  hasta: string
}

export interface Periodo extends Rango {
  id: string
  titulo: string
  /** Pronóstico: lo de `desde`–`hasta` (hasta hoy) multiplicado por esto; `hastaPronostico` es el final del mes */
  escala?: number
  hastaPronostico?: string
  /** La ha cambiado el usuario (otro periodo que el de la tanda) */
  ajustado?: boolean
}

export type Tanda = 'clasica' | 'dias' | 'semanas' | 'meses' | 'trimestres' | 'rango'
export type Comparar = 'anio' | 'anterior' | 'no'

/** `corto`: lo que se ve en el móvil */
export const TANDAS: Array<{ id: Tanda; texto: string; corto: string }> = [
  { id: 'clasica', texto: 'Hoy · Ayer · Este mes · Pronóstico · Mes pasado', corto: 'Hoy · Mes · Pronóstico' },
  { id: 'dias', texto: 'Hoy · Ayer · 7 · 14 · 30 días', corto: 'Días' },
  { id: 'semanas', texto: 'Esta semana y las 3 anteriores', corto: 'Semanas' },
  { id: 'meses', texto: 'Este mes y los 3 anteriores', corto: 'Meses' },
  { id: 'trimestres', texto: 'Este trimestre y los 3 anteriores', corto: 'Trimestres' },
]

export const sumarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10)
const inicioMes = (dia: string, menos = 0) => {
  const d = new Date(`${dia}T00:00:00Z`)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - menos, 1)).toISOString().slice(0, 10)
}
const finMes = (dia: string, menos = 0) => {
  const d = new Date(`${dia}T00:00:00Z`)
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - menos + 1, 0)).toISOString().slice(0, 10)
}
const nombreMes = (dia: string) => new Date(`${dia}T00:00:00Z`).toLocaleDateString('es-ES', { month: 'long', timeZone: 'UTC' })
const mayus = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/**
 * Las baldosas de una tanda. `hoy` = 'YYYY-MM-DD' (en Madrid) y `fraccionDeHoy` = cuánto del día de hoy ha pasado (0–1), para el pronóstico.
 */
export function periodosDe(tanda: Tanda, hoy: string, fraccionDeHoy: number): Periodo[] {
  const ayer = sumarDias(hoy, -1)
  if (tanda === 'dias') {
    return [
      { id: 'hoy', titulo: 'Hoy', desde: hoy, hasta: hoy },
      { id: 'ayer', titulo: 'Ayer', desde: ayer, hasta: ayer },
      { id: '7', titulo: '7 días', desde: sumarDias(hoy, -6), hasta: hoy },
      { id: '14', titulo: '14 días', desde: sumarDias(hoy, -13), hasta: hoy },
      { id: '30', titulo: '30 días', desde: sumarDias(hoy, -29), hasta: hoy },
    ]
  }
  if (tanda === 'semanas') {
    const dow = (new Date(`${hoy}T00:00:00Z`).getUTCDay() + 6) % 7 // lunes = 0
    const lunes = sumarDias(hoy, -dow)
    return [0, 1, 2, 3].map((n) => ({
      id: `s${n}`,
      titulo: n === 0 ? 'Esta semana' : n === 1 ? 'La semana pasada' : `Hace ${n} semanas`,
      desde: sumarDias(lunes, -7 * n),
      hasta: n === 0 ? hoy : sumarDias(lunes, -7 * n + 6),
    }))
  }
  if (tanda === 'meses') {
    return [0, 1, 2, 3].map((n) => ({ id: `m${n}`, titulo: n === 0 ? 'Este mes' : mayus(nombreMes(inicioMes(hoy, n))), desde: inicioMes(hoy, n), hasta: n === 0 ? hoy : finMes(hoy, n) }))
  }
  if (tanda === 'trimestres') {
    const d = new Date(`${hoy}T00:00:00Z`)
    const q = Math.floor(d.getUTCMonth() / 3)
    return [0, 1, 2, 3].map((n) => {
      const desde = new Date(Date.UTC(d.getUTCFullYear(), (q - n) * 3, 1)).toISOString().slice(0, 10)
      const hasta = n === 0 ? hoy : new Date(Date.UTC(d.getUTCFullYear(), (q - n) * 3 + 3, 0)).toISOString().slice(0, 10)
      const qq = new Date(`${desde}T00:00:00Z`)
      return { id: `q${n}`, titulo: n === 0 ? 'Este trimestre' : `T${Math.floor(qq.getUTCMonth() / 3) + 1} ${qq.getUTCFullYear()}`, desde, hasta }
    })
  }
  // La de Sellerboard
  const im = inicioMes(hoy)
  const diasMes = Number(finMes(hoy).slice(8, 10))
  const transcurridos = Number(hoy.slice(8, 10)) - 1 + Math.min(Math.max(fraccionDeHoy, 0.05), 1)
  return [
    { id: 'hoy', titulo: 'Hoy', desde: hoy, hasta: hoy },
    { id: 'ayer', titulo: 'Ayer', desde: ayer, hasta: ayer },
    { id: 'mes', titulo: 'Este mes', desde: im, hasta: hoy },
    { id: 'pronostico', titulo: 'Este mes (pronóstico)', desde: im, hasta: hoy, escala: diasMes / transcurridos, hastaPronostico: finMes(hoy) },
    { id: 'pasado', titulo: 'El mes pasado', desde: inicioMes(hoy, 1), hasta: finMes(hoy, 1) },
  ]
}

/* ------------------------------------------------------------------ */
/* Baldosas a medida: cada una con el periodo (y la comparación) que se quiera */
/* ------------------------------------------------------------------ */

export type Preajuste = 'hoy' | 'ayer' | '7' | '30' | 'mes_pasado' | 'hace2m' | 'hace3m' | 'este_mes' | 'este_trimestre' | 'ultimo_trimestre' | 'hace2t' | 'hace3t' | 'este_anio'
export const PREAJUSTES: Array<[Preajuste, string]> = [
  ['hoy', 'Hoy'],
  ['ayer', 'Ayer'],
  ['7', 'Últimos 7 días'],
  ['30', 'Últimos 30 días'],
  ['este_mes', 'Este mes'],
  ['mes_pasado', 'El mes pasado'],
  ['hace2m', 'Hace 2 meses'],
  ['hace3m', 'Hace 3 meses'],
  ['este_trimestre', 'Este trimestre'],
  ['ultimo_trimestre', 'Último trimestre'],
  ['hace2t', 'Hace 2 trimestres'],
  ['hace3t', 'Hace 3 trimestres'],
  ['este_anio', 'Este año'],
]

/** Las fechas de un preajuste visto desde `hoy`: «Este mes» sigue siendo este mes mañana (por eso se guarda el preajuste y no las fechas) */
export function rangoDePreajuste(p: Preajuste, hoy: string): Rango {
  const d = new Date(`${hoy}T00:00:00Z`)
  const trimestre = (n: number): Rango => {
    const q = Math.floor(d.getUTCMonth() / 3) - n
    const desde = new Date(Date.UTC(d.getUTCFullYear(), q * 3, 1)).toISOString().slice(0, 10)
    return { desde, hasta: n === 0 ? hoy : new Date(Date.UTC(d.getUTCFullYear(), q * 3 + 3, 0)).toISOString().slice(0, 10) }
  }
  switch (p) {
    case 'hoy':
      return { desde: hoy, hasta: hoy }
    case 'ayer':
      return { desde: sumarDias(hoy, -1), hasta: sumarDias(hoy, -1) }
    case '7':
      return { desde: sumarDias(hoy, -6), hasta: hoy }
    case '30':
      return { desde: sumarDias(hoy, -29), hasta: hoy }
    case 'este_mes':
      return { desde: inicioMes(hoy), hasta: hoy }
    case 'mes_pasado':
      return { desde: inicioMes(hoy, 1), hasta: finMes(hoy, 1) }
    case 'hace2m':
      return { desde: inicioMes(hoy, 2), hasta: finMes(hoy, 2) }
    case 'hace3m':
      return { desde: inicioMes(hoy, 3), hasta: finMes(hoy, 3) }
    case 'este_trimestre':
      return trimestre(0)
    case 'ultimo_trimestre':
      return trimestre(1)
    case 'hace2t':
      return trimestre(2)
    case 'hace3t':
      return trimestre(3)
    case 'este_anio':
      return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy }
  }
}

/** Lo que se ha cambiado de una baldosa: su periodo (un preajuste o fechas fijas) y, si se quiere, con qué se compara */
export interface AjusteBaldosa {
  preajuste?: Preajuste
  desde?: string
  hasta?: string
  /** Fechas fijas con las que comparar. Sin esto, el año anterior como siempre */
  comp?: Rango
}

export function ajustarPeriodo(p: Periodo, a: AjusteBaldosa | undefined, hoy: string): Periodo {
  if (!a) return p
  if (a.preajuste) {
    const r = rangoDePreajuste(a.preajuste, hoy)
    return { id: p.id, titulo: PREAJUSTES.find((x) => x[0] === a.preajuste)?.[1] ?? p.titulo, ...r, ajustado: true }
  }
  if (a.desde && a.hasta && a.desde <= a.hasta) return { id: p.id, titulo: 'Rango propio', desde: a.desde, hasta: a.hasta, ajustado: true }
  return p
}

/** El rango con el que se compara un periodo: el mismo del año anterior o el inmediatamente anterior de la misma duración */
export function rangoAComparar(p: Periodo, como: Comparar): Rango | null {
  if (como === 'no') return null
  const hasta = p.hastaPronostico ?? p.hasta
  if (como === 'anio') {
    const menosUnAnio = (dia: string) => {
      const d = new Date(`${dia}T00:00:00Z`)
      const x = new Date(Date.UTC(d.getUTCFullYear() - 1, d.getUTCMonth(), d.getUTCDate()))
      // 29 de febrero → 28
      if (x.getUTCMonth() !== d.getUTCMonth()) x.setUTCDate(0)
      return x.toISOString().slice(0, 10)
    }
    // El pronóstico se compara con el mes ENTERO del año anterior; el resto, con los mismos días
    return { desde: menosUnAnio(p.desde), hasta: menosUnAnio(hasta) }
  }
  const dias = Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${p.desde}T00:00:00Z`)) / DIA_MS) + 1
  const esMesEntero = p.desde.endsWith('-01') && hasta === finMes(p.desde)
  // Un mes entero (o el pronóstico) se compara con el mes anterior entero; el mes en curso, con los mismos días del mes anterior
  if (esMesEntero) return { desde: inicioMes(p.desde, 1), hasta: finMes(p.desde, 1) }
  if (p.desde.endsWith('-01') && (p.id === 'mes' || p.id === 'm0')) {
    const fin = sumarDias(inicioMes(p.desde, 1), dias - 1)
    return { desde: inicioMes(p.desde, 1), hasta: fin > finMes(p.desde, 1) ? finMes(p.desde, 1) : fin }
  }
  return { desde: sumarDias(p.desde, -dias), hasta: sumarDias(p.desde, -1) }
}

export const enRango = (dia: string, r: Rango) => dia >= r.desde && dia <= r.hasta

/** El día de hoy en Madrid y cuánto ha pasado de él */
export function hoyEnMadrid(ahora = new Date()): { hoy: string; fraccion: number } {
  const partes = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(ahora)
  const v = (t: string) => partes.find((p) => p.type === t)?.value ?? '0'
  const hora = Number(v('hour')) % 24
  return { hoy: `${v('year')}-${v('month')}-${v('day')}`, fraccion: (hora * 60 + Number(v('minute'))) / 1440 }
}

/** Variación entre dos cifras (null si no se puede comparar) */
export function variacion(actual: number, anterior: number | null | undefined): number | null {
  if (anterior == null || !Number.isFinite(anterior) || anterior === 0) return null
  return (actual - anterior) / Math.abs(anterior)
}

/** El tipo general de IVA de cada país de la UE (diciembre de 2026), para lo enviado a otro país con la ventanilla única cuando Amazon aún no ha dicho
 *  cuánto IVA lleva el pedido. Los que no están (Reino Unido, Suiza, Noruega…) son de fuera de la UE: sin IVA */
export const IVA_UE: Readonly<Record<string, number>> = {
  AT: 20, BE: 21, BG: 20, HR: 25, CY: 19, CZ: 21, DK: 25, EE: 24, FI: 25.5, FR: 20, DE: 19, GR: 24, HU: 27, IE: 23, IT: 22, LV: 21, LT: 21, LU: 17, MT: 18,
  NL: 21, PL: 23, PT: 23, RO: 21, SK: 23, SI: 22, ES: 21, SE: 25,
}

/** El % de IVA de un pedido: el de su mercado; enviado a otro país con «IVA solo en el país de la cuenta», ninguno, salvo con la ventanilla única si el
 *  destino es de la UE (el tipo general de allí) */
export function ivaDeLinea(iva: Iva, l: { mkt: string; pais?: string | null }): number {
  if (!ivaSinPais(iva, l)) return ivaDeVentas(iva, l.mkt)
  return typeof iva !== 'number' && iva.oss && l.pais ? (IVA_UE[l.pais] ?? 0) : 0
}

/** ¿Este pedido va sin IVA por haberse enviado fuera del país de su mercado («IVA solo en el país de la cuenta», migración 361)? */
export function ivaSinPais(iva: Iva, l: { mkt: string; pais?: string | null }): boolean {
  if (typeof iva !== 'number' && iva.ivaSoloPais === false) return false
  if (!l.pais) return false
  const m = PAIS_DE_MERCADO[l.mkt]
  return Boolean(m && m !== l.pais)
}
const PAIS_DE_MERCADO: Readonly<Record<string, string>> = {
  A1RKKUPIHCS9HS: 'ES', A1PA6795UKMFR9: 'DE', A13V1IB3VIYZZH: 'FR', APJ6JRA9NG5V4: 'IT', A1F83G8C2ARO7P: 'GB', A1805IZSGTT6HS: 'NL', AMEN7PMS3EDWL: 'BE',
  A1C3SOZRARQ6R3: 'PL', A2NODRKZP88ZB9: 'SE', A28R8C7NBKEWEA: 'IE', A33AVAJ2PDY3EV: 'TR', ATVPDKIKX0DER: 'US', A2EUQ1WTGCTBG2: 'CA', A1AM78C64UM0Y8: 'MX',
  A2Q3Y263D00KWC: 'BR', A17E79C6D8DWNP: 'SA', A2VIGQ35RCS4UG: 'AE', ARBP9OOSHTCHU: 'EG', A21TJRUUN4KGV: 'IN', A19VAU5U5O7RUS: 'SG', A39IBJ37TRP1C6: 'AU', A1VC38T7YXB528: 'JP',
}

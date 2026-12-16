/**
 * BUY BOX · LO QUE VIAJA A LA PANTALLA. PURO (lo importan el servidor y el navegador).
 */
import type { Canal, EstadoBuyBox, Estrategia, Oferta } from './motor'

export interface CuentaBB {
  connectionId: string
  nombre: string
  mercados: string[]
  /** Todos los países que tiene la cuenta (para elegir cuáles vigilar) */
  mercadosPosibles: string[]
  config: ConfigUI
}

export interface ConfigUI {
  vigilar: boolean
  modo: 'activo' | 'simulacion'
  margenMinPct: number
  /** Ganancia mínima por unidad en euros (migración 371). Si está, manda sobre el % */
  margenMinEur: number | null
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
  /** BLINDAJES (migración 360) */
  maxBajadasDia: number
  bajadaMaxDiaPct: number
  stockMinimo: number
  maxCambiosPasada: number
  /** PUESTA EN MARCHA (migración 380) */
  autoDinamico: boolean
  costeLlevarFba: number | null
  coberturaFbaDias: number
  /** FRENO DE EMERGENCIA: hasta esta hora no se escriben precios en la cuenta */
  frenadoHasta: string | null
  frenadoMotivo: string | null
  existe: boolean
}

export interface FilaBB {
  connectionId: string
  mkt: string
  sku: string
  asin: string | null
  titulo: string | null
  marca: string | null
  canal: Canal
  stock: number
  moneda: string
  precio: number | null
  buybox: EstadoBuyBox | null
  precioBuybox: number | null
  envioBuybox: number | null
  canalBuybox: Canal | null
  vendedorBuybox: string | null
  /** La destacada se la turnan varios al mismo precio (las ofertas guardadas traen más de una marcada) */
  compartida?: boolean
  competidores: number | null
  competidoresPrime: number | null
  precioMinRival: number | null
  amazonVende: string | null
  /** FOEP de Amazon vigente y reciente (de menos de 45 min cuando se leyó): con la Buy Box, hasta dónde subir. null si no hay o es de hace horas */
  foep: number | null
  /** Lo que dijo Amazon la última vez que se le pidió el FOEP: «disponible», o sin precio el motivo (OFFER_NOT_ELIGIBLE, NO_COMPETING_OFFER…) */
  foepEstado?: string | null
  /** «Para ganar» es el precio que da Amazon (FOEP), no una estimación con los precios de los rivales */
  ganarSegunAmazon?: boolean
  precioGanar: number | null
  suelo: number | null
  techo: number | null
  sueloAuto: boolean
  techoAuto: boolean
  margenActual: number | null
  margenActualPct: number | null
  margenGanar: number | null
  margenGanarPct: number | null
  decision: string | null
  objetivo: number | null
  motivo: string | null
  leidoAt: string | null
  cambiadoAt: string | null
  buyboxDesde: string | null
  dinamico: boolean
  estrategia: Estrategia
  margenMinPct: number | null
  /** Ganancia mínima por unidad de este producto (moneda del país). null = su % o lo de la cuenta */
  margenMinEur: number | null
  /** El mínimo que manda en este producto (lib/buybox/motor.ts · gananciaMinima) */
  gananciaMinima: { tipo: 'eur' | 'pct'; valor: number; de: 'producto' | 'cuenta' }
  /** Coste por unidad en EUROS (el de la ficha de Productos de Sellerboard, o el puesto aquí a mano) */
  coste: number | null
  costeOrigen: 'manual' | 'sellerboard' | 'lote' | null
  /** BLINDAJE · Un dato no cuadra (coste, comisión, tarifa FBA, suelo disparatado): el motor no lo toca. El texto dice cuál */
  dudoso: string | null
  /** Quién encendió el dinámico: la puesta en marcha automática o una persona (migración 380) */
  dinamicoPor: 'auto' | 'persona' | null
  /**
   * La regla de «Automatizar precios» de Amazon en la que está la oferta (migración 381): string = Amazon le mueve el precio; null = ninguna;
   * undefined = sin leer todavía (o la lectura es de hace más de 2 días)
   */
  reglaAmazon?: string | null
  /** La de la oferta para empresas (B2B): el motor no la toca y no se puede quitar por API */
  reglaAmazonB2b?: string | null
  /** La regla que se le quitó desde aquí para pasarlo al motor (se puede devolver) */
  reglaQuitada?: string | null
  /** Se ha pedido a Amazon que la quite y aún no lo ha confirmado (ISO): el dinámico se enciende solo cuando lo confirme */
  reglaQuitandoDesde?: string | null
  feeRefPct: number | null
  feeFba: number | null
  feeFbaSiFba: number | null
  /** Las ofertas del producto: NO van en la lista (pesan mucho); la ficha las pide a /api/buybox/ofertas */
  ofertas?: Oferta[]
  /** Para el simulador de la ficha: con esto el navegador calcula el margen de cualquier precio */
  /** `envioCobrado`: el envío que paga el comprador en nuestra oferta (FBM: el de la plantilla de envío de la cuenta) */
  calc: { ivaPct: number; comisionesConIva: boolean; envioFbm: number | null; envioCobrado?: number | null; tasaDigital?: number; otras: number | null; costeLocal: number | null }
  /** 0 = dinámico sin la Buy Box … 3 = sin stock (el orden en que el motor los lee) */
  prioridad: number | null
  /** 'listing' = nuestra oferta no venía entre las 20 de Amazon y el precio sale del catálogo */
  precioOrigen: string | null
  bajadasHoy: number
  /** Lo último que mandó el motor y Amazon aún no ha aplicado */
  precioEnviado: number | null
  diaLecturas: number
  diaGanadas: number
  margenFba: number | null
  margenFbm: number | null
  mejorCanal: 'FBA' | 'FBM' | null
  fbmPuedeGanar: boolean
  canalTexto: string | null
  error: string | null
}

export interface EventoBB {
  id: number
  connectionId: string
  mkt: string
  sku: string
  asin: string | null
  tipo: 'gana' | 'pierde' | 'precio' | 'simulado' | 'fallo' | 'aviso' | 'competidor_entra' | 'competidor_sale' | 'manual'
  precioAntes: number | null
  precioDespues: number | null
  precioBuybox: number | null
  vendedor: string | null
  canal: string | null
  motivo: string | null
  usuario: string | null
  at: string
}

export interface CompetidorBB {
  mkt: string
  vendedor: string
  lecturas: number
  buyboxVeces: number
  /** % de las lecturas en las que tenía la Buy Box */
  buyboxPct: number
  canal: 'FBA' | 'FBM' | 'mixto'
  /** Cuántas veces estaba por debajo de nosotros (% de lecturas) */
  porDebajoPct: number
  /** Diferencia media de su precio frente al nuestro, en % (negativo = más barato) */
  diffMediaPct: number
  bajadas: number
  subidas: number
  reacciones: number
  productos: number
  skus: string[]
  horas: number[]
  primeraVez: string
  ultimaVez: string
  /** Lo que se deduce del patrón, en una frase */
  perfil: string
  nombre: string | null
  valoracion: number | null
  valoraciones: number | null
}

/**
 * Un día de la curva del % de Buy Box (lib/buybox/hoy.ts, serieDeBuyBox). Con `productos` (migración 401) el % es la media por producto y
 * lecturas = productos, ganadas = productos «enteros» con la Buy Box; sin él, lecturas y ganadas son las del motor (lo de antes).
 */
export interface PuntoEvolucion { dia: string; lecturas: number; ganadas: number; pct: number; productos?: number }

/** BUY BOX · TODAS LAS CUENTAS (la pantalla de inicio del módulo, lib/buybox/panel-clientes.ts): una por cliente */
export interface CuentaDelPanelBB {
  slug: string
  nombre: string
  emoji: string | null
  responsable: { id: string; nombre: string } | null
  /** sin_conexion: sin cuenta de Amazon · sin_vigilar: el motor no la lee · esperando: vigila y aún no hay lecturas · vivo */
  estado: 'sin_conexion' | 'sin_vigilar' | 'esperando' | 'vivo'
  modo: 'activo' | 'simulacion' | null
  /** El freno de emergencia está echado ahora */
  frenado: boolean
  /** Códigos de país (ES, DE…) */
  paises: string[]
  ultima: string | null
  leidas: number
  nuestras: number
  perdidas: number
  ganables: number
  dinamicos: number
  margen: number | null
  gana24: number
  pierde24: number
  cambios24: number
  /** Los precios que habría cambiado en simulación (no se mandan a Amazon) */
  simulados24: number
  fallos24: number
  /** El % de Buy Box de cada día (30 días; media por producto con la migración 401) */
  serie: PuntoEvolucion[]
  avisos: Array<{ texto: string; tono: 'rojo' | 'ambar' }>
}

export interface PanelCuentasBB {
  cuentas: CuentaDelPanelBB[]
  /** La suma de las cuentas vivas */
  total: { leidas: number; nuestras: number; perdidas: number; ganables: number; dinamicos: number; gana24: number; pierde24: number; cambios24: number; fallos24: number }
  /** El % de Buy Box de cada día sumando todas las cuentas */
  serie: PuntoEvolucion[]
}

export interface VendedorInfo { nombre: string | null; valoracion: number | null; valoraciones: number | null }

export interface RespuestaBB {
  /** Nombre y valoración de los vendedores rivales (Keepa), por ID */
  vendedores?: Record<string, VendedorInfo>
  cuentas: CuentaBB[]
  filas: FilaBB[]
  evolucion: PuntoEvolucion[]
  faltaMigracion?: boolean
  /** true = solo vienen los productos leídos desde `desde` (el refresco de cada minuto): se mezclan con los que ya hay */
  parcial?: boolean
  /** La lectura más reciente de lo que viene: el próximo refresco pide desde aquí (con un margen) */
  hasta?: string | null
  /** Unidades de cada moneda por 1 € (para sumar en euros productos de países con otra moneda) */
  porEuro?: Record<string, number>
}

/**
 * La lista viaja COMO TABLA: los nombres de los campos una sola vez y cada producto como una fila de valores. Con ~10.000 productos, repetir los
 * nombres en cada uno era casi la mitad de los 13 MB (y el navegador tardaba en leerlo cada minuto).
 */
export interface TablaFilas { k: string[]; v: unknown[][] }
export function aTabla<T extends object>(filas: T[]): TablaFilas {
  if (filas.length === 0) return { k: [], v: [] }
  const k = Object.keys(filas[0])
  return { k, v: filas.map((f) => k.map((c) => (f as Record<string, unknown>)[c] ?? null)) }
}
export function deTabla<T>(t: TablaFilas): T[] {
  return t.v.map((fila) => {
    const o: Record<string, unknown> = {}
    for (let i = 0; i < t.k.length; i++) o[t.k[i]] = fila[i]
    return o as T
  })
}

/** El perfil de un rival a partir de su patrón */
export function perfilDeRival(c: Pick<CompetidorBB, 'buyboxPct' | 'porDebajoPct' | 'diffMediaPct' | 'bajadas' | 'subidas' | 'reacciones' | 'lecturas' | 'canal'>): string {
  const partes: string[] = []
  if (c.lecturas < 5) return 'Pocas lecturas todavía'
  if (c.reacciones >= 3) partes.push('Reacciona a nuestras bajadas (tiene repricer)')
  else if (c.bajadas + c.subidas > c.lecturas * 0.3) partes.push('Cambia el precio a menudo')
  else if (c.bajadas + c.subidas === 0) partes.push('Precio fijo')
  if (c.diffMediaPct < -3) partes.push(`suele ir un ${Math.abs(c.diffMediaPct).toFixed(0)} % más barato`)
  else if (c.diffMediaPct > 3) partes.push(`suele ir un ${c.diffMediaPct.toFixed(0)} % más caro`)
  else partes.push('va a nuestro precio')
  if (c.buyboxPct >= 50) partes.push('se lleva la Buy Box a menudo')
  if (c.canal === 'FBM') partes.push('envía él (FBM)')
  return partes.join(', ')
}

/** HISTORIAL DE UN PRODUCTO (la ficha): a qué precio se ha vendido, cómo se ha movido el precio y quién compite en él */
export interface VentaBB {
  fecha: string
  mkt: string
  unidades: number
  /** Precio por unidad en la moneda del país (lo pagado por el comprador, IVA incluido, sin descontar la promoción) */
  precio: number | null
  promo: number
  canal: string | null
  estado: string | null
}
export interface HistorialBB {
  dias: number
  moneda: string
  /** Ventas de ESTE país (las de otros países van aparte, en otraMoneda) */
  ventas: VentaBB[]
  otrosPaises: Array<{ mkt: string; unidades: number }>
  resumen: { unidades: number; pedidos: number; unidades30: number; precioMedio: number | null; precioMin: number | null; precioMax: number | null; ingresos: number; ultimaVenta: string | null }
  /** Las unidades vendidas en cada precio (redondeado), para ver dónde se vende */
  porPrecio: Array<{ precio: number; unidades: number }>
  /** Una fila por día con lo que leyó el motor */
  serie: Array<{ dia: string; precioMin: number | null; precioMax: number | null; buyboxMin: number | null; buyboxMax: number | null; pct: number | null }>
  /** Los cambios de precio (del motor, simulados y a mano) */
  cambios: Array<{ at: string; antes: number | null; despues: number | null; tipo: string }>
  rivales: CompetidorBB[]
  movimientosRivales: Array<{ at: string; tipo: 'competidor_entra' | 'competidor_sale'; vendedor: string | null; motivo: string | null }>
}

/** ESTUDIO «MÁNDALO A FBA» (lib/buybox/estudio-fba.ts): un producto que hoy va por FBM, con lo que pasaría si fuera por FBA */
export interface FilaEstudio {
  connectionId: string
  mkt: string
  sku: string
  asin: string | null
  titulo: string | null
  moneda: string
  stock: number
  precio: number | null
  buybox: EstadoBuyBox | null
  /** Lo que paga el comprador en la Buy Box de hoy (precio + envío) */
  precioBuybox: number | null
  canalBuybox: Canal | null
  vendedorBuybox: string | null
  veredicto: 'manda' | 'prueba' | 'no_compensa' | 'sin_datos'
  confianza: 'alta' | 'media' | 'baja'
  precioFba: number | null
  sueloFba: number | null
  margenFbaUd: number | null
  margenHoyUd: number | null
  cuota: number
  cuotaHoy: number | null
  visitasMes: number | null
  conversion: number | null
  demandaMes: number | null
  demandaFuente: 'visitas' | 'keepa_comprados' | 'keepa_ranking' | 'nuestras_ventas' | null
  udsMesFba: number
  udsMesHoy: number
  gananciaMesFba: number
  gananciaMesHoy: number
  extraMes: number
  /** Lo mismo en euros (para sumar países) */
  extraMesEur: number
  mandar: number
  /** Lo que deja este envío (las unidades que se mandan) y en cuántos días; por FBM, cuánto tardaría */
  gananciaEnvio: number
  gananciaEnvioEur: number
  diasEnVender: number | null
  diasEnVenderHoy: number | null
  limitadoPorStock: boolean
  razones: string[]
  riesgos: string[]
  /** Por FBM al precio que da Amazon (FOEP), si deja margen: la otra forma de ganarla (lib/buybox/estudio-fba.ts) */
  fbmAmazon?: { precio: number; margenUd: number; udsMes: number; gananciaMes: number } | null
  /** El ASIN ya tiene un SKU por FBA en la cuenta: con stock (no hace falta) o sin él (reponer) */
  yaEnFba: 'con_stock' | 'sin_stock' | null
  /** El SKU por FBA que ya tiene ese ASIN en la cuenta (el que hay que mandar al reponer). null = no hay: se manda el de FBM */
  skuFba?: string | null
  /** Keepa: quién se llevó la Buy Box en 30 días */
  buybox30: Array<{ v: string; pct: number; fba: boolean }> | null
  /** Coste por unidad en euros (para lo que se invierte en mercancía) */
  costeEur: number | null
}

export interface FuenteTrafico { connectionId: string; mkt: string; estado: 'reposo' | 'pedido' | 'error' | 'nunca'; leidoAt: string | null; filas: number | null; error: string | null }

export interface RespuestaEstudio {
  filas: FilaEstudio[]
  resumen: {
    /** Productos FBM con stock en el almacén */
    candidatos: number
    estudiados: number
    manda: number
    prueba: number
    noCompensa: number
    sinDatos: number
    /** Ya ganas la Buy Box por FBM sin rivales Prime: FBA no suma */
    yaGanas: number
    /** € al mes de más si se manda lo que dice «manda» y se mantiene con stock (y lo de «prueba» aparte) */
    extraMesEur: number
    /** Lo que dejan las unidades que se mandan, en euros */
    gananciaEnvioEur: number
    extraMesEurPrueba: number
    unidadesMandar: number
    /** Lo que se invierte en mercancía para mandarlo (coste × unidades, en euros) */
    inversionEur: number
  }
  /** Por qué no se estudian los que faltan, con cuántos */
  faltan: Array<{ motivo: string; n: number }>
  fuentes: { trafico: FuenteTrafico[]; keepaAsins: number; keepaFrescos: number; falta380: boolean }
  /** Si había demasiados, cuántos se quedaron sin estudiar (primero van los de más visitas) */
  sinEstudiar: number
  generado: string
}

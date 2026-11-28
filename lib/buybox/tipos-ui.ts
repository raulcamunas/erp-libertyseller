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
  competidores: number | null
  competidoresPrime: number | null
  precioMinRival: number | null
  amazonVende: string | null
  foep: number | null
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
  /** Coste por unidad en EUROS (el de la ficha de Productos de Sellerboard, o el puesto aquí a mano) */
  coste: number | null
  costeOrigen: 'manual' | 'sellerboard' | null
  feeRefPct: number | null
  feeFba: number | null
  feeFbaSiFba: number | null
  ofertas: Oferta[]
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

export interface PuntoEvolucion { dia: string; lecturas: number; ganadas: number; pct: number }

export interface VendedorInfo { nombre: string | null; valoracion: number | null; valoraciones: number | null }

export interface RespuestaBB {
  /** Nombre y valoración de los vendedores rivales (Keepa), por ID */
  vendedores?: Record<string, VendedorInfo>
  cuentas: CuentaBB[]
  filas: FilaBB[]
  evolucion: PuntoEvolucion[]
  faltaMigracion?: boolean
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

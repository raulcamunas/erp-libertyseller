/**
 * PORTAL DE CLIENTES: lo que comparten el servidor y las pantallas (sin nada de servidor: se puede importar desde el navegador).
 */

/** Los apartados que un administrador puede dar a un cliente, en el orden en que salen */
export const APARTADOS = ['ventas', 'facturas', 'informes'] as const
export type Apartado = (typeof APARTADOS)[number]

export const NOMBRE_DEL_APARTADO: Record<Apartado, string> = {
  ventas: 'Ventas y beneficio',
  facturas: 'Facturas',
  informes: 'Informes',
}

export type EstadoFactura = 'pagada' | 'pendiente' | 'vencida' | 'parcial'

export interface FacturaPortal {
  id: string
  numero: string
  fecha: string
  vence: string | null
  total: number
  pendiente: number
  moneda: string
  estado: EstadoFactura
}

/**
 * El estado de Zoho Books en palabras del cliente. null = no se enseña (borrador, anulada, o cualquier estado que no sea una factura emitida).
 * Zoho: draft, sent, viewed, overdue, partially_paid, paid, void, unpaid, pending_approval, approved…
 */
export function estadoDeFactura(status: string | null | undefined): EstadoFactura | null {
  switch ((status ?? '').toLowerCase()) {
    case 'paid':
      return 'pagada'
    case 'overdue':
      return 'vencida'
    case 'partially_paid':
      return 'parcial'
    case 'sent':
    case 'viewed':
    case 'unpaid':
      return 'pendiente'
    default:
      return null
  }
}

export const NOMBRE_DEL_ESTADO: Record<EstadoFactura, string> = {
  pagada: 'Pagada',
  pendiente: 'Pendiente',
  vencida: 'Vencida',
  parcial: 'Pagada en parte',
}

/** Lo pendiente de pago por moneda (normalmente solo EUR) y cuántas hay vencidas */
export function resumirFacturas(facturas: readonly FacturaPortal[]): { pendiente: Record<string, number>; vencidas: number; total: number } {
  const pendiente: Record<string, number> = {}
  let vencidas = 0
  for (const f of facturas) {
    if (f.pendiente > 0.004) pendiente[f.moneda] = Math.round(((pendiente[f.moneda] ?? 0) + f.pendiente) * 100) / 100
    if (f.estado === 'vencida') vencidas++
  }
  return { pendiente, vencidas, total: facturas.length }
}

/** Lo que enseña cada panel del Inicio del portal (lib/portal/inicio-servidor.ts). null = ese apartado no lo tiene o no se ha podido leer */
export interface ResumenDelInicio {
  ventas: { moneda: string; total: number; antes: number; unidades: number; serie: number[]; desde: string; hasta: string } | null
  facturas: {
    total: number
    pendiente: number
    moneda: string
    porPagar: number
    vencidas: number
    ultima: { numero: string; fecha: string; importe: number; moneda: string; estado: EstadoFactura } | null
  } | null
  informes: { total: number; ultimo: { tipo: 'semanal' | 'quincenal' | 'mensual'; desde: string; hasta: string; publicado: string | null } | null } | null
  remesas: {
    total: number
    enCamino: number
    unidadesEnCamino: number
    preparando: number
    enElAno: number
    ultima: { nombre: string | null; fecha: string; estado: string } | null
    /** Solo mira (fba_accesos.puede_editar = false en todos sus clientes): en Remesas ve «Mi stock» y «Ventas», y el panel enseña su stock */
    soloMirar?: boolean
    /** Su stock en Amazon (lo mismo que «Mi stock»), solo si soloMirar. null si no se ha podido leer */
    stock?: { vendibles: number; entrante: number; unidades: number; vendidas30: number; referencias: number } | null
  } | null
}

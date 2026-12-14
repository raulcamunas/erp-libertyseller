import type { Aviso } from './pila'

/**
 * «CHEEEEQUEEE, PAGO RECIBIDO DE…»: EL AVISO DE UN COBRO QUE ACABA DE ENTRAR EN PAYSET.
 * ===================================================================================
 * Llega por el canal en tiempo real de `payset_movimientos` (migración 394), que solo ven los administradores. Se avisa de lo que ENTRA de
 * un cliente y con la firma de Payset comprobada: un envío entre vuestras cuentas, un sueldo que sale o un correo dudoso no son noticia.
 *
 * PURO: se comprueba con pagos.prueba.ts.
 */

export interface FilaDeMovimientoEnVivo {
  id: string
  sentido: 'entra' | 'sale'
  importe: number | string
  moneda: string
  contraparte: string
  firma: 'valida' | 'no_valida'
  tipo: string
  estado: 'aplicado' | 'revisar' | 'ignorado'
  factura_numero: string | null
  cliente_nombre: string | null
}

export const DURACION_DE_AVISO_DE_PAGO_MS = 15_000

/** «523,85 €», «43.462,00 AED», «75,00 US$» */
export function importeLegible(importe: number, moneda: string): string {
  try {
    return new Intl.NumberFormat('es-ES', { style: 'currency', currency: moneda, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(importe)
  } catch {
    return `${importe.toFixed(2)} ${moneda}`
  }
}

export function avisoDePago(f: FilaDeMovimientoEnVivo): Aviso | null {
  if (f.sentido !== 'entra' || f.firma !== 'valida' || f.tipo !== 'cobro' || f.estado === 'ignorado') return null
  const importe = Number(f.importe)
  if (!Number.isFinite(importe) || importe <= 0) return null
  const quien = f.contraparte.trim() || f.cliente_nombre?.trim() || 'un cliente'
  const texto =
    f.estado === 'aplicado' && f.factura_numero
      ? `${f.factura_numero}: cobrada.`
      : 'No sé de qué factura es: dile cuál en Facturación › Bancos.'
  return {
    id: `pago-${f.id}`,
    tipo: 'cobro',
    titulo: `Cheeeequeee, pago recibido de: ${quien}`,
    detalle: importeLegible(importe, f.moneda),
    texto,
    duracionMs: DURACION_DE_AVISO_DE_PAGO_MS,
  }
}

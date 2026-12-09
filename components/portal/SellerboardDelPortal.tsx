'use client'

import { ponerApiDeVentas } from '@/components/ventas/api'
import { TableroVentas } from '@/components/ventas/TableroVentas'

/**
 * EL SELLERBOARD DE UN CLIENTE DENTRO DEL ERP (portal, migración 384): el mismo tablero que ve con el enlace con clave (components/ventas/PanelDelCliente.tsx),
 * pero pidiendo a /api/portal/ventas, que mira su sesión y solo da las cuentas que le ha vinculado un administrador.
 */
export function SellerboardDelPortal({ titulo }: { titulo: string }) {
  // Antes de pintar el tablero: que pida a la ruta del portal (es un valor del módulo, el mismo en cada pintado)
  ponerApiDeVentas('/api/portal/ventas')
  return <TableroVentas cliente={{ titulo }} />
}

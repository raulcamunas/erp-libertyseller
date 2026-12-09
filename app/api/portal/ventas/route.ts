import { type NextRequest } from 'next/server'
import { exigirPortal } from '@/lib/portal/servidor'
import { getTableroCliente, postTableroCliente, respuestaNo, type AccesoTablero } from '@/lib/ventas/tablero-cliente-servidor'

/**
 * EL SELLERBOARD DE UN CLIENTE EN EL PORTAL (migración 384): su sesión del ERP con rol 'cliente', el apartado «ventas» y SOLO las cuentas que un
 * administrador le ha vinculado (portal_accesos.ventas_cuentas). Lo que puede ver y hacer es lo mismo que con el enlace con clave
 * (lib/ventas/tablero-cliente-servidor.ts). Cada petición vuelve a leer su acceso: quitarle una cuenta o cortarle el acceso lo cierra al momento.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

async function conAcceso(fn: (a: AccesoTablero) => Promise<Response>): Promise<Response> {
  try {
    const r = await exigirPortal('ventas')
    if (!r.ok) return respuestaNo(r.estado, r.mensaje)
    // Un coste que cambie queda a su nombre (tiene perfil en el ERP)
    return await fn({ cuentas: r.a.ventasCuentas, puedeCostes: r.a.ventasCostes, quien: r.a.userId, donde: 'tu acceso' })
  } catch (e) {
    console.error('[portal/ventas]', e)
    return respuestaNo(500, 'No se han podido leer los datos. Prueba otra vez en un momento.')
  }
}

export async function GET(request: NextRequest) {
  return conAcceso((a) => getTableroCliente(request, a))
}

export async function POST(request: NextRequest) {
  return conAcceso((a) => postTableroCliente(request, a))
}

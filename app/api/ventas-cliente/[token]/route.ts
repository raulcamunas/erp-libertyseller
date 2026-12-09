import { type NextRequest } from 'next/server'
import { accesoConSesion, type AccesoVentas } from '@/lib/ventas/accesos-servidor'
import { getTableroCliente, postTableroCliente, respuestaNo, type AccesoTablero } from '@/lib/ventas/tablero-cliente-servidor'

/**
 * EL TABLERO DE VENTAS DE UN CLIENTE, CON SU ENLACE Y SU CLAVE (migración 366). Lo que puede ver y hacer está en lib/ventas/tablero-cliente-servidor.ts
 * (lo comparte con el portal de clientes, /api/portal/ventas). Cada petición vuelve a comprobar el enlace y la cookie: cortar el acceso o cambiar
 * la clave en el ERP lo cierra al momento.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

async function conAcceso(request: NextRequest, token: string, fn: (a: AccesoTablero) => Promise<Response>): Promise<Response> {
  try {
    const a: AccesoVentas | 'clave' | null = await accesoConSesion(request, token)
    if (a === null) return respuestaNo(404, 'Este enlace no existe o ya no está activo.')
    if (a === 'clave') return respuestaNo(401, 'Hace falta la clave.')
    // Quien queda como autor de un coste: el administrador que creó el enlace (el cliente no tiene usuario en el ERP)
    return await fn({ cuentas: a.cuentas, puedeCostes: a.puede_costes, quien: a.creado_por, donde: 'este enlace' })
  } catch (e) {
    console.error('[ventas-cliente]', e)
    return respuestaNo(500, 'No se han podido leer los datos. Prueba otra vez en un momento.')
  }
}

export async function GET(request: NextRequest, { params }: { params: { token: string } }) {
  return conAcceso(request, params.token, (a) => getTableroCliente(request, a))
}

export async function POST(request: NextRequest, { params }: { params: { token: string } }) {
  return conAcceso(request, params.token, (a) => postTableroCliente(request, a))
}

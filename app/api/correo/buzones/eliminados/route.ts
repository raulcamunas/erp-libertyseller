import { NextResponse } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { SIN_CACHE, requerirCorreo, respuestaDeFallo } from '@/lib/correo/rutas'
import { buzonesEliminados } from '@/lib/correo/servidor'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/** Los buzones eliminados del ERP (395), para «Equipo y permisos → Eliminados». Solo administradores. Sin la 395: `{ falta395: true }` */
export async function GET() {
  const sesion = await requerirCorreo()
  if (sesion instanceof NextResponse) return sesion
  if (sesion.role !== 'admin') return fail(403, 'Solo un administrador puede ver los buzones eliminados.')
  try {
    return NextResponse.json(await buzonesEliminados(createServiceClient()), { headers: SIN_CACHE })
  } catch (error) {
    return respuestaDeFallo('Correo · buzones eliminados: fallo', error)
  }
}

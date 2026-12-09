import { NextResponse, type NextRequest } from 'next/server'
import { exigirAdmin } from '@/lib/facturacion/acceso'
import { sincronizarConZoho } from '@/lib/facturacion/tablero'
import { createServiceClient } from '@/lib/supabase/service'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

/** Como mucho tantos meses por llamada: el mes que se mira y los que tienen algo sin cobrar */
const MAX_MESES = 8
/** Un mismo mes no se vuelve a leer de Zoho antes de esto (Tesorería lo pide al abrir, al cambiar de mes y al volver a la pestaña) */
const ESPERA_MS = 60_000
const ultimaLectura = new Map<string, number>()

/**
 * TESORERÍA PIDE ESTAR AL DÍA CON ZOHO.
 *
 * Corre el reflejo de Facturar para esos meses (marca «Enviada» y «Cobrada» con lo que diga Zoho) y devuelve las filas de esos meses ya
 * marcadas, para que la pantalla se ponga al día sin recargar. Los mismos que entran en Tesorería: admin y socios.
 */
export async function POST(request: NextRequest) {
  const permiso = await exigirAdmin()
  if (!permiso.ok) return NextResponse.json({ error: permiso.mensaje }, { status: permiso.estado })

  const cuerpo = (await request.json().catch(() => ({}))) as { periodos?: unknown; forzar?: unknown }
  const pedidos = Array.isArray(cuerpo.periodos) ? cuerpo.periodos.filter((p): p is string => typeof p === 'string' && /^\d{4}-\d{2}-01$/.test(p)) : []
  if (pedidos.length === 0) return NextResponse.json({ error: 'Faltan los meses (YYYY-MM-01)' }, { status: 400 })
  const unicos = [...new Set(pedidos)].slice(0, MAX_MESES)

  const ahora = Date.now()
  const toca = cuerpo.forzar === true ? unicos : unicos.filter((p) => ahora - (ultimaLectura.get(p) ?? 0) > ESPERA_MS)
  let error: string | null = null
  if (toca.length > 0) {
    for (const p of toca) ultimaLectura.set(p, ahora)
    const r = await sincronizarConZoho(toca)
    if (!r.ok) {
      error = r.error
      // Si Zoho falla, que se pueda reintentar enseguida
      for (const p of toca) ultimaLectura.delete(p)
    }
  }

  const service = createServiceClient()
  const [meses, extras] = await Promise.all([
    service.from('treasury_client_months').select('*').in('period', unicos),
    service.from('treasury_extras').select('*').in('period', unicos),
  ])
  return NextResponse.json({
    ok: error === null,
    error,
    leidos: toca,
    meses: meses.data ?? [],
    // Sin la tabla de subencargos (migración 328), ninguno
    extras: extras.error ? null : (extras.data ?? []),
    leidoA: new Date().toISOString(),
  })
}

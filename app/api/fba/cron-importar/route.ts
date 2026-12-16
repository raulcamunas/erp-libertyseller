import { NextResponse, type NextRequest } from 'next/server'
import { hasTokenKey } from '@/lib/amazon/crypto'
import { isAmazonConfigured } from '@/lib/amazon/lwa'
import { diaEnEspana } from '@/lib/fba/fechas'
import { importarEnviosSolos } from '@/lib/fba/importar-solo'
import { conRegistro, lanzadoPorDe, tocaAhora } from '@/lib/sistema/cron'

/**
 * LA IMPORTACIÓN AUTOMÁTICA DE ENVÍOS A FBA: lo que antes era pulsar «Importar pedidos». Qué se trae y qué no: lib/fba/importar-solo.ts.
 *
 * El crontab la despierta cada minuto (scripts/fba-importar.sh) y `tocaAhora` decide (cada 30 min, se cambia desde Sistema). Lee de Amazon y
 * escribe remesas nuevas en el ERP; en Amazon no escribe nada.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

const PRESUPUESTO_MS = 240_000

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('x-cron-secret') !== secret) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }
  if (request.nextUrl.searchParams.get('forzar') !== '1') {
    const veredicto = await tocaAhora('fba-importar')
    if (!veredicto.toca) return NextResponse.json({ ok: true, saltado: veredicto.motivo })
  }
  if (!isAmazonConfigured() || !hasTokenKey()) {
    return NextResponse.json({ ok: true, saltado: 'Amazon no configurado' })
  }
  const salida = await conRegistro('fba-importar', lanzadoPorDe(request.headers), () => importarEnviosSolos({ hoy: diaEnEspana(), presupuestoMs: PRESUPUESTO_MS }))
  return NextResponse.json({ ok: true, ...salida })
}

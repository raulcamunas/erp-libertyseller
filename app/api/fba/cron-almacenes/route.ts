import { NextResponse, type NextRequest } from 'next/server'
import { hasTokenKey } from '@/lib/amazon/crypto'
import { isAmazonConfigured } from '@/lib/amazon/lwa'
import { refrescarAlmacenesDeTodos } from '@/lib/fba/almacenes/servidor'
import { conRegistro, lanzadoPorDe, tocaAhora } from '@/lib/sistema/cron'

/**
 * LOS ALMACENES DE AMAZON DE CADA CLIENTE, LEÍDOS DE ANTEMANO (23 dic 2026): para que la pestaña «Almacenes» de Remesas se abra al momento en
 * vez de esperar uno o dos minutos a que Amazon prepare sus informes. Ver lib/fba/almacenes/servidor.ts.
 *
 * El crontab la despierta cada minuto (scripts/fba-almacenes.sh) y `tocaAhora` decide (cada hora, se cambia desde Sistema). Solo LEE de Amazon;
 * guarda las fotos en Storage, no en la base.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

const PRESUPUESTO_MS = 200_000

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('x-cron-secret') !== secret) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }
  if (request.nextUrl.searchParams.get('forzar') !== '1') {
    const veredicto = await tocaAhora('fba-almacenes')
    if (!veredicto.toca) return NextResponse.json({ ok: true, saltado: veredicto.motivo })
  }
  if (!isAmazonConfigured() || !hasTokenKey()) {
    return NextResponse.json({ ok: true, saltado: 'Amazon no configurado' })
  }
  const salida = await conRegistro('fba-almacenes', lanzadoPorDe(request.headers), () => refrescarAlmacenesDeTodos({ presupuestoMs: PRESUPUESTO_MS }))
  return NextResponse.json({ ok: true, ...salida })
}

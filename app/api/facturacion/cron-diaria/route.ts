import { NextResponse, type NextRequest } from 'next/server'
import { repasar } from '@/lib/facturacion/extracto-servidor'
import { pasadaDeFacturas } from '@/lib/facturacion/facturas-gastos-servidor'
import { conRegistro, lanzadoPorDe, leerConfigCron, tocaAhora } from '@/lib/sistema/cron'

/**
 * EL BANCO Y LAS FACTURAS DE LOS GASTOS, UNA VEZ AL DÍA (Raúl, 28 dic 2026).
 *
 * 1. Repasa los movimientos del banco sin categorizar en Zoho: lo mismo que el botón «Repasar sin casar» de Bancos. Wio llega a Zoho por su
 *    conexión bancaria una vez al día y hasta ahora se quedaba sin categorizar hasta que alguien pulsaba el botón.
 * 2. Busca en el Gmail de business@ las facturas en PDF de los proveedores y las adjunta a su gasto (lib/facturacion/facturas-gastos.ts).
 *
 * Las dos partes van por separado: si una falla, la otra se hace igual. De 8 a 21 h de España, cualquier día (el banco también entra en
 * fin de semana). Sin la migración 409 no hay reloj y no hace nada: sin reloj correría cada minuto contra Zoho.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

function horaEnEspana(momento = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid', hour: '2-digit', hourCycle: 'h23' }).format(momento))
}

const textoDeError = (e: unknown) => (e instanceof Error ? e.message : String(e))

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('x-cron-secret') !== secret) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  if (request.nextUrl.searchParams.get('forzar') !== '1') {
    const hora = horaEnEspana()
    if (hora < 8 || hora >= 21) return NextResponse.json({ ok: true, saltado: 'fuera de las 8 a 21 h' })
    const config = (await leerConfigCron({ copia: true })).find((c) => c.tarea === 'contabilidad-diaria')
    if (!config || config.pordefecto) return NextResponse.json({ ok: true, saltado: 'falta lanzar la migración 409' })
    const veredicto = await tocaAhora('contabilidad-diaria')
    if (!veredicto.toca) return NextResponse.json({ ok: true, saltado: veredicto.motivo })
  }

  const salida = await conRegistro('contabilidad-diaria', lanzadoPorDe(request.headers), async () => {
    const banco = await repasar(false).then(
      (r) => ({ ok: true as const, hechos: r.hechos.length, pendientes: r.pendientes }),
      (e) => ({ ok: false as const, error: textoDeError(e) })
    )
    const facturas = await pasadaDeFacturas({ dias: 45 }).then(
      (r) => ({ ok: true as const, ...r }),
      (e) => ({ ok: false as const, error: textoDeError(e) })
    )
    const partes = [
      banco.ok ? `banco: ${banco.hechos} categorizados, ${banco.pendientes} por revisar` : `banco: ERROR ${banco.error}`,
      !facturas.ok
        ? `facturas: ERROR ${facturas.error}`
        : facturas.faltaMigracion
          ? 'facturas: falta la migración 409'
          : `facturas: ${facturas.adjuntadas.length} adjuntadas, ${facturas.sinGasto} sin gasto, ${facturas.revisar} por revisar`,
    ]
    // Si las dos partes fallan, que la pasada salga en rojo en Sistema
    if (!banco.ok && !facturas.ok) throw new Error(partes.join(' · '))
    return { banco, facturas, resumen: partes.join(' · ') }
  })
  return NextResponse.json({ ok: true, ...salida })
}

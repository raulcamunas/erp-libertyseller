import { NextResponse, type NextRequest } from 'next/server'
import { conRegistro, lanzadoPorDe } from '@/lib/sistema/cron'
import { createServiceClient } from '@/lib/supabase/service'
import { pasadaDeCuenta, purgar, type ResultadoPasada } from '@/lib/buybox/servidor'
import { rellenarNombres } from '@/lib/buybox/vendedores'
import { olvidarMemo } from '@/lib/buybox/datos'

/**
 * BUY BOX · LA PASADA DE CADA MINUTO (scripts/buybox.sh). Recorre las cuentas con «vigilar» encendido y, en cada una, lee lo que toca y decide
 * (lib/buybox/servidor.ts). Las cuentas van EN PARALELO (cada una tiene su propio cupo en Amazon), con 50 s cada una: así cada minuto se lee todo lo
 * que cabe y nunca se monta una pasada encima de la siguiente.
 * Sin cuentas vigiladas (o sin la migración 358) contesta enseguida sin abrir registro: una línea por minuto en el historial no diría nada.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 160

let enMarcha = false
let ultimaPurga = 0
let ultimosNombres = 0

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('x-cron-secret') !== secret) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  if (enMarcha) return NextResponse.json({ ok: true, saltado: 'la pasada anterior sigue en marcha' })
  const s = createServiceClient()
  const { data, error } = await s.from('bb_config').select('connection_id').eq('vigilar', true)
  if (error) return NextResponse.json({ ok: true, saltado: /does not exist|schema cache/i.test(error.message) ? 'falta la migración 358' : error.message })
  const cuentas = ((data ?? []) as Array<{ connection_id: string }>).map((c) => c.connection_id)
  if (cuentas.length === 0) return NextResponse.json({ ok: true, cuentas: 0 })
  enMarcha = true
  try {
    return NextResponse.json(
      await conRegistro('buybox', lanzadoPorDe(request.headers), async () => {
        // De 4 en 4 cuentas a la vez: cada una tiene su cupo en Amazon, pero la base de datos es la misma para todas
        const resultados: ResultadoPasada[] = []
        for (let i = 0; i < cuentas.length; i += 4) {
          resultados.push(...(await Promise.all(cuentas.slice(i, i + 4).map((c) =>
            pasadaDeCuenta(c, { presupuestoMs: 50_000 }).catch((e): ResultadoPasada => ({ connectionId: c, leidos: 0, cambios: 0, simulados: 0, fallos: 0, eventos: 0, errores: [String((e as Error)?.message ?? e).slice(0, 300)] })),
          ))))
        }
        olvidarMemo()
        // El nombre de los rivales (Keepa), cada 5 minutos como mucho y solo con tokens de sobra
        let nombres: Awaited<ReturnType<typeof rellenarNombres>> | null = null
        if (Date.now() - ultimosNombres > 5 * 60_000) {
          ultimosNombres = Date.now()
          nombres = await rellenarNombres().catch((e) => ({ pedidos: 0, nombres: 0, motivo: String((e as Error)?.message ?? e).slice(0, 120) }))
        }
        if (Date.now() - ultimaPurga > 86_400_000) {
          ultimaPurga = Date.now()
          await purgar(s).catch(() => undefined)
        }
        const suma = (k: 'leidos' | 'cambios' | 'simulados' | 'fallos') => resultados.reduce((a, r) => a + r[k], 0)
        const errores = resultados.flatMap((r) => r.errores)
        return { resumen: `${suma('leidos')} leídos, ${suma('cambios')} precios cambiados, ${suma('simulados')} simulados, ${suma('fallos')} fallos${nombres?.pedidos ? ` · ${nombres.nombres} nombres de rivales` : ''}${errores.length ? ` · ${errores.length} errores: ${errores[0].slice(0, 200)}` : ''}`, resultados, nombres }
      })
    )
  } finally {
    enMarcha = false
  }
}

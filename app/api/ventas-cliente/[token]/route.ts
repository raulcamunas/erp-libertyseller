import { NextResponse, type NextRequest } from 'next/server'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { accesoConSesion, type AccesoVentas } from '@/lib/ventas/accesos-servidor'
import { canalesDeVentas, cuentasDelPanel, filasDelPanel, guardarCoste, guardarCostes, lineasDelPanel, motivosDeReembolso, pedidoDelPanel, productosDelPanel, sesionesDelPanel } from '@/lib/ventas/panel-servidor'

/**
 * EL TABLERO DE VENTAS DE UN CLIENTE, CON SU ENLACE Y SU CLAVE (migración 366). Lo mismo que /api/ventas para el tablero, pero:
 *   · solo las cuentas de ese enlace (cualquier otra cuenta = 404, como si no existiera);
 *   · nada de lo del ERP (añadir cuentas, configuración, buzones, lotes, envío, el resumen de todas las cuentas);
 *   · lo único que se puede cambiar es el coste de los productos, y solo si el acceso lo permite.
 * Cada petición vuelve a comprobar el enlace y la cookie: cortar el acceso o cambiar la clave en el ERP lo cierra al momento.
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 60

const FECHA = /^\d{4}-\d{2}-\d{2}$/
const sinCache = { 'Cache-Control': 'no-store' }
const no = (status: number, error: string) => NextResponse.json({ error }, { status, headers: sinCache })

async function conAcceso(request: NextRequest, token: string, fn: (a: AccesoVentas) => Promise<NextResponse>): Promise<NextResponse> {
  try {
    const a = await accesoConSesion(request, token)
    if (a === null) return no(404, 'Este enlace no existe o ya no está activo.')
    if (a === 'clave') return no(401, 'Hace falta la clave.')
    return await fn(a)
  } catch (e) {
    console.error('[ventas-cliente]', e)
    return no(500, 'No se han podido leer los datos. Prueba otra vez en un momento.')
  }
}

export async function GET(request: NextRequest, { params }: { params: { token: string } }) {
  return conAcceso(request, params.token, async (a) => {
    const q = request.nextUrl.searchParams
    const suya = (c: string | null): c is string => !!c && a.cuentas.includes(c)
    if (q.get('que') === 'cuentas') {
      // Solo las suyas, y sin lo que es del ERP: el correo del informe diario y el texto técnico de los avisos de lectura
      const cuentas = (await cuentasDelPanel())
        .filter((c) => a.cuentas.includes(c.id))
        .map((c) => ({ ...c, ajustes: { ...c.ajustes, informeCorreo: null, informeBuzon: null }, estado: { ...c.estado, error: null } }))
      return NextResponse.json({ cuentas, libres: [], puedeCostes: a.puede_costes }, { headers: sinCache })
    }
    if (q.get('que') === 'cambios') return NextResponse.json({ porEuro: (await tiposDeCambio()).porEuro }, { headers: sinCache })
    const cuenta = q.get('cuenta')
    if (!suya(cuenta)) return no(404, 'Esa cuenta no está en este enlace.')
    if (q.get('que') === 'productos') return NextResponse.json({ productos: await productosDelPanel(cuenta) }, { headers: sinCache })
    // El desglose de uno de sus pedidos (solo lectura)
    if (q.get('que') === 'pedido') {
      const pedido = (q.get('pedido') ?? '').trim()
      if (!/^[A-Za-z0-9-]{5,40}$/.test(pedido)) return no(400, 'Pedido no válido.')
      const p = await pedidoDelPanel(cuenta, pedido)
      return p ? NextResponse.json(p, { headers: sinCache }) : no(404, 'Ese pedido no está en los últimos 62 días.')
    }
    if (q.get('que')) {
      if (q.get('que') !== 'motivos' && q.get('que') !== 'canal') return no(404, 'No disponible.')
    }
    const desde = q.get('desde') ?? ''
    const hasta = q.get('hasta') ?? ''
    if (!FECHA.test(desde) || !FECHA.test(hasta) || desde > hasta) return no(400, 'Faltan las fechas.')
    const lista = (k: string) => (q.get(k) ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 2000)
    if (q.get('que') === 'motivos') return NextResponse.json(await motivosDeReembolso(cuenta, desde, hasta, { skus: lista('skus'), mercados: lista('mercados') }), { headers: sinCache })
    if (q.get('que') === 'canal') return NextResponse.json(await canalesDeVentas(cuenta, desde, hasta, { skus: lista('skus'), mercados: lista('mercados') }), { headers: sinCache })
    const lDesde = q.get('lineasDesde')
    const lHasta = q.get('lineasHasta')
    const [filas, productos, lineas, sesiones] = await Promise.all([
      filasDelPanel(cuenta, desde, hasta),
      q.get('productos') === '0' ? Promise.resolve(null) : productosDelPanel(cuenta),
      lDesde && lHasta && FECHA.test(lDesde) && FECHA.test(lHasta) ? lineasDelPanel(cuenta, lDesde, lHasta) : Promise.resolve(null),
      q.get('sesiones') === '0' ? Promise.resolve(null) : sesionesDelPanel(cuenta, desde, hasta).catch(() => null),
    ])
    return NextResponse.json({ filas, productos, lineas, sesiones }, { headers: sinCache })
  })
}

/** Lo único que puede cambiar el cliente: el coste de sus productos (`{ accion: 'coste', cuenta, sku, coste|null }` o `{ accion: 'costes', cuenta, costes }`) */
export async function POST(request: NextRequest, { params }: { params: { token: string } }) {
  return conAcceso(request, params.token, async (a) => {
    if (!a.puede_costes) return no(403, 'Desde este enlace no se pueden cambiar los costes. Pídeselo a Liberty Seller.')
    const b = (await request.json().catch(() => ({}))) as { accion?: string; cuenta?: string; sku?: unknown; coste?: unknown; costes?: unknown }
    if (typeof b.cuenta !== 'string' || !a.cuentas.includes(b.cuenta)) return no(404, 'Esa cuenta no está en este enlace.')
    // Quién lo cambió: el administrador que creó el enlace (el cliente no tiene usuario en el ERP)
    const quien = a.creado_por
    if (!quien) return no(409, 'Este enlace no tiene responsable. Pide a Liberty Seller que lo vuelva a crear.')
    if (b.accion === 'coste') {
      const sku = typeof b.sku === 'string' ? b.sku.trim() : ''
      if (!sku || sku.length > 200) return no(400, 'Falta el producto.')
      const coste = b.coste === null || b.coste === '' ? null : Number(b.coste)
      if (coste !== null && (!Number.isFinite(coste) || coste < 0 || coste > 100_000)) return no(400, 'El coste no es válido.')
      await guardarCoste(b.cuenta, sku, coste === null ? null : Math.round(coste * 100) / 100, quien)
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'costes') {
      const lista = Array.isArray(b.costes) ? (b.costes as Array<{ sku?: unknown; coste?: unknown }>) : []
      const limpios = lista
        .map((x) => ({ sku: typeof x.sku === 'string' ? x.sku.trim() : '', coste: Number(x.coste) }))
        .filter((x) => x.sku && x.sku.length <= 200 && Number.isFinite(x.coste) && x.coste >= 0 && x.coste <= 100_000)
        .slice(0, 5000)
        .map((x) => ({ sku: x.sku, coste: Math.round(x.coste * 100) / 100 }))
      if (limpios.length === 0) return no(400, 'No hay ningún coste válido.')
      return NextResponse.json({ ok: true, guardados: await guardarCostes(b.cuenta, limpios, quien) })
    }
    return no(404, 'No disponible.')
  })
}

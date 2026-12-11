import { NextResponse, type NextRequest } from 'next/server'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { canalesDeVentas, cuentasDelPanel, filasDelPanel, guardarCoste, guardarCostes, lineasDelPanel, motivosDeReembolso, pedidoDelPanel, productosDelPanel, sesionesDelPanel } from '@/lib/ventas/panel-servidor'

/**
 * EL TABLERO DE VENTAS DE UN CLIENTE (solo servidor). Lo comparten las dos puertas por las que entra un cliente:
 *   · /api/ventas-cliente/[token]: el enlace con clave (migración 366);
 *   · /api/portal/ventas: su usuario del ERP (portal de clientes, migración 384).
 * Lo mismo que /api/ventas para el tablero, pero:
 *   · solo las cuentas de su acceso (cualquier otra cuenta = 404, como si no existiera);
 *   · nada de lo del ERP (añadir cuentas, configuración, buzones, lotes, envío, el resumen de todas las cuentas);
 *   · lo único que se puede cambiar es el coste de los productos, y solo si el acceso lo permite.
 * Quien llama ya ha comprobado el acceso EN ESTA PETICIÓN: cortarlo en el ERP lo cierra al momento.
 */

export interface AccesoTablero {
  /** Las conexiones (amazon_connections.id) que puede ver */
  cuentas: readonly string[]
  puedeCostes: boolean
  /** Quién queda como autor de un coste que cambie (un perfil del ERP). null = no se pueden guardar */
  quien: string | null
  /** Cómo se llama su acceso en los mensajes: «este enlace», «tu acceso» */
  donde: string
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/
const sinCache = { 'Cache-Control': 'no-store' }
export const respuestaNo = (status: number, error: string) => NextResponse.json({ error }, { status, headers: sinCache })
const no = respuestaNo

export async function getTableroCliente(request: NextRequest, a: AccesoTablero): Promise<NextResponse> {
  const q = request.nextUrl.searchParams
  const suya = (c: string | null): c is string => !!c && a.cuentas.includes(c)
  if (q.get('que') === 'cuentas') {
    // Solo las suyas, y sin lo que es del ERP: el correo del informe diario y el texto técnico de los avisos de lectura
    const cuentas = (await cuentasDelPanel())
      .filter((c) => a.cuentas.includes(c.id))
      .map((c) => ({ ...c, ajustes: { ...c.ajustes, informeCorreo: null, informeBuzon: null }, estado: { ...c.estado, error: null } }))
    return NextResponse.json({ cuentas, libres: [], puedeCostes: a.puedeCostes }, { headers: sinCache })
  }
  if (q.get('que') === 'cambios') return NextResponse.json({ porEuro: (await tiposDeCambio()).porEuro }, { headers: sinCache })
  // La foto de sus productos (11 dic 2026: en el portal y en el enlace no salía ninguna, porque /api/productos/imagenes pide una sesión del equipo).
  // Son las imágenes públicas del catálogo de Amazon, con caché de 30 días; solo ASIN bien formados y de 100 en 100
  if (q.get('que') === 'imagenes') {
    const mkt = (q.get('mkt') ?? '').trim()
    if (!/^[A-Z0-9]{8,20}$/.test(mkt)) return no(400, 'Falta el país.')
    const asins = [...new Set((q.get('asins') ?? '').split(',').map((x) => x.trim().toUpperCase()).filter((x) => /^[A-Z0-9]{10}$/.test(x)))].slice(0, 100)
    if (!asins.length) return NextResponse.json({ imagenes: {} }, { headers: sinCache })
    const { imagenesDe } = await import('@/lib/productos/imagenes-servidor')
    return NextResponse.json({ imagenes: await imagenesDe(mkt, asins) }, { headers: { 'Cache-Control': 'private, max-age=3600' } })
  }
  const cuenta = q.get('cuenta')
  if (!suya(cuenta)) return no(404, `Esa cuenta no está en ${a.donde}.`)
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
}

/** Lo único que puede cambiar el cliente: el coste de sus productos (`{ accion: 'coste', cuenta, sku, coste|null }` o `{ accion: 'costes', cuenta, costes }`) */
export async function postTableroCliente(request: NextRequest, a: AccesoTablero): Promise<NextResponse> {
  if (!a.puedeCostes) return no(403, `Desde ${a.donde} no se pueden cambiar los costes. Pídeselo a Liberty Seller.`)
  const b = (await request.json().catch(() => ({}))) as { accion?: string; cuenta?: string; sku?: unknown; coste?: unknown; costes?: unknown }
  if (typeof b.cuenta !== 'string' || !a.cuentas.includes(b.cuenta)) return no(404, `Esa cuenta no está en ${a.donde}.`)
  const quien = a.quien
  if (!quien) return no(409, 'Este acceso no tiene responsable. Pide a Liberty Seller que lo vuelva a crear.')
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
}

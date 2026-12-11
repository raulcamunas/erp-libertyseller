import { NextResponse, type NextRequest } from 'next/server'
import { olvidarCampanasPorAsin } from '@/lib/ads/productos-detectados'
import { UUID, fail } from '@/lib/amazon/api'
import { productoDeCuenta, productosDeCuenta } from '@/lib/ads/cuenta'
import { crear, faltantesDeCuenta, ponerVariantesEnCampanas, previsualizar } from '@/lib/ads/crear-estructura'
import { abrirCuenta, errorDeRuta } from '@/lib/ads/ruta'
import { ROLES, ROLES_DE_ARRANQUE, type Rol } from '@/lib/ads/estructura'

/**
 * CREAR LA ESTRUCTURA DE 5 CAMPAÑAS DE UN PRODUCTO. Solo administradores. ESCRIBE en la cuenta del cliente.
 *
 *   POST {perfilId, productoId, presupuestoDiario, pujaBase, accion: 'previsualizar' | 'crear' | 'faltan', roles?}
 *
 * `roles` (opcional): solo esas campañas de la estructura (p. ej. DOMINIO y ESTABILIDAD en un producto que ya tiene las demás). El presupuesto se reparte como si fuera
 * la estructura entera: `presupuestoDiario` es el total del producto y a cada una le toca su parte.
 *
 * «previsualizar» solo lee (las campañas que ya hay) y devuelve el plan; «crear» lo ejecuta: cada campaña se monta en pausa y se activa al final, vacía de keywords.
 * Las variantes del producto (otros colores o tallas) van como anuncios en cada campaña.
 *
 *   POST {perfilId, productoId, accion: 'variantes'} → pone las variantes del producto en todas sus campañas que ya existen (lo que falte en cada grupo).
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

export async function POST(request: NextRequest) {
  try {
    olvidarCampanasPorAsin()
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const a = await abrirCuenta(body.perfilId)
    if (a instanceof NextResponse) return a
    // «faltan»: qué le falta a cada producto de la cuenta (solo lee)
    if (body.accion === 'faltan') return NextResponse.json(await faltantesDeCuenta(a.cuenta, await productosDeCuenta(a.cuenta.id)))
    if (typeof body.productoId !== 'string' || !UUID.test(body.productoId)) return fail(400, 'Falta el producto.')
    const producto = await productoDeCuenta(a.cuenta.id, body.productoId)
    if (!producto) return fail(404, 'Ese producto no está en esta cuenta.')
    if (!producto.activo) return fail(400, 'Ese producto está marcado como inactivo.')
    if (body.accion === 'variantes') {
      if (producto.variantes.length === 0) return fail(400, 'Este producto no tiene variantes: añádelas en Productos.')
      return NextResponse.json(await ponerVariantesEnCampanas(a.cuenta, producto, a.sesion.userId))
    }

    const presupuestoDiario = Number(body.presupuestoDiario)
    const pujaBase = Number(body.pujaBase)
    if (!Number.isFinite(presupuestoDiario) || !Number.isFinite(pujaBase)) return fail(400, 'Faltan el presupuesto diario o la puja base.')
    let roles: Rol[] | undefined
    if (body.roles !== undefined) {
      if (!Array.isArray(body.roles) || body.roles.length === 0 || !body.roles.every((r) => typeof r === 'string' && (ROLES as readonly string[]).includes(r))) return fail(400, 'Papeles de campaña no válidos.')
      roles = ROLES.filter((r) => (body.roles as string[]).includes(r))
    }
    const opciones = roles ? { presupuestoDiario, pujaBase, roles, repartoEntre: ROLES_DE_ARRANQUE } : { presupuestoDiario, pujaBase }

    if (body.accion === 'previsualizar') {
      const r = await previsualizar(a.cuenta, producto, opciones)
      return r.ok ? NextResponse.json(r.vista) : fail(400, r.error)
    }
    if (body.accion === 'crear') {
      const r = await crear(a.cuenta, producto, opciones, a.sesion.userId)
      return r.ok ? NextResponse.json({ resultados: r.resultados }) : fail(400, r.error)
    }
    return fail(400, 'Acción desconocida.')
  } catch (error) {
    return errorDeRuta(error, 'Ads: crear la estructura de campañas')
  }
}

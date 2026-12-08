import { NextResponse, type NextRequest } from 'next/server'
import { fail } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { createServiceClient } from '@/lib/supabase/service'
import { conexionDelCliente, datosDeCliente, guardarConfig, guardarProductos, olvidarMemo, quitarFreno } from '@/lib/buybox/datos'
import { olvidarEstudio } from '@/lib/buybox/estudio-servidor'
import { ajustesDePerfil, seEnciende, type Perfil } from '@/lib/buybox/puesta-en-marcha'
import { leerConfig, mercadosDe, sembrar } from '@/lib/buybox/servidor'

/**
 * BUY BOX · PONER EN MARCHA UNA CUENTA de un clic (8 dic 2026).
 *   POST { cliente, connectionId, perfil?: 'prudente'|'equilibrado'|'agresivo', modo?: 'activo'|'simulacion', autoDinamico?: boolean,
 *          encender?: boolean, quitarFreno?: boolean }
 *   · perfil   aplica sus parámetros (sin tocar la ganancia mínima en euros si la cuenta tiene una)
 *   · encender pone en dinámico los productos LISTOS (coste, comisiones, nada raro) que no apagó una persona a mano
 *   · cualquiera de ellos enciende «Vigilar»
 */
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const PERFILES_OK = new Set(['prudente', 'equilibrado', 'agresivo'])

export async function POST(request: NextRequest) {
  const sesion = await requireAppDeCuentas('buybox')
  if (sesion instanceof NextResponse) return sesion
  const b = (await request.json().catch(() => null)) as { cliente?: string; connectionId?: string; perfil?: string; modo?: string; autoDinamico?: boolean; encender?: boolean; quitarFreno?: boolean } | null
  if (!b?.cliente || !b.connectionId) return fail(400, 'Faltan datos')
  if (b.perfil != null && !PERFILES_OK.has(b.perfil)) return fail(400, 'Perfil desconocido')
  if (b.modo != null && b.modo !== 'activo' && b.modo !== 'simulacion') return fail(400, 'Modo desconocido')
  const s = createServiceClient()
  if (!(await conexionDelCliente(s, b.cliente, b.connectionId))) return fail(403, 'Esa cuenta no es de este cliente')
  try {
    if (b.quitarFreno) await quitarFreno(b.connectionId, sesion.userId)
    const actual = await leerConfig(b.connectionId, s)
    const cambios: Record<string, unknown> = {}
    if (b.perfil) Object.assign(cambios, ajustesDePerfil(b.perfil as Perfil, actual))
    if (b.modo) cambios.modo = b.modo
    if (typeof b.autoDinamico === 'boolean') cambios.autoDinamico = b.autoDinamico
    const encenderVigilar = !actual.vigilar && (b.perfil || b.modo || b.encender || b.autoDinamico)
    if (encenderVigilar) cambios.vigilar = true
    if (Object.keys(cambios).length > 0) {
      const error = await guardarConfig(b.connectionId, cambios, sesion.userId)
      if (error) return fail(400, error)
    }
    if (encenderVigilar) {
      const cfg = await leerConfig(b.connectionId, s)
      await sembrar(s, b.connectionId, await mercadosDe(s, b.connectionId, cfg), true)
    }
    let encendidos = 0
    if (b.encender) {
      olvidarMemo()
      const datos = await datosDeCliente(b.cliente)
      const items = datos.filas.filter((f) => f.connectionId === b.connectionId && seEnciende(f)).map((f) => ({ mkt: f.mkt, sku: f.sku }))
      if (items.length > 0) encendidos = await guardarProductos(b.connectionId, items, { dinamico: true }, sesion.userId, 'auto')
    }
    olvidarMemo()
    olvidarEstudio(b.cliente)
    return NextResponse.json({ ok: true, encendidos })
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : 'No se ha podido poner en marcha')
  }
}

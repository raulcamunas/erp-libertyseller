import { NextResponse, type NextRequest } from 'next/server'
import { conRegistro, lanzadoPorDe, tocaAhora } from '@/lib/sistema/cron'
import { avanzar, cuentasASincronizar, cuentasConTrabajo } from '@/lib/ads/sincronizar'
import { avanzarVentas, ventasConTrabajo } from '@/lib/ads/ventas-totales'
import { avanzarSbSd, cuentasConTrabajoSbSd } from '@/lib/ads/sbsd-sincronizar'
import { pilotarSbSd } from '@/lib/ads/sbsd-piloto'
import { esSinMigracion } from '@/lib/ads/cuenta'
import { textoDeError } from '@/lib/sistema/error-texto'
import { cuentasDelMotorConTrabajo, pasoDelMotor, type CuentaDelMotor } from '@/lib/ads/motor-cron'
import { pasoHizoAlgo } from '@/lib/ads/motor-calculo'
import { vigilarAnunciosSuspendidos } from '@/lib/ads/anuncios-suspendidos'

/**
 * Un paso del motor en cada cuenta con trabajo, dentro del presupuesto de tiempo. `hizoAlgo` = algo que merezca una fila en el registro.
 * Cada cuenta lleva su modo (en «agente» la generación de pujas va con los ajustes del agente). El agente PPC NO corre aquí: tiene su proceso (`ads-agente`).
 */
async function correrMotor(delMotor: CuentaDelMotor[], arranque: number) {
  const motor = { cuentas: 0, nuevas: 0, aplicadas: 0, fallidas: 0 }
  const errores: string[] = []
  let sinTiempo = 0
  let hizoAlgo = false
  for (const c of delMotor) {
    if (Date.now() - arranque > PRESUPUESTO_MS) {
      sinTiempo += 1
      continue
    }
    try {
      const r = await pasoDelMotor(c, c.modo)
      motor.cuentas += 1
      motor.nuevas += r.nuevas
      motor.aplicadas += r.aplicadas
      motor.fallidas += r.fallidas
      for (const e of r.errores) errores.push(`motor: ${e}`)
      if (pasoHizoAlgo(r)) hizoAlgo = true
    } catch (e) {
      errores.push(`motor: ${textoDeError(e, 90)}`)
      hizoAlgo = true
    }
  }
  return { motor, errores, sinTiempo, hizoAlgo }
}

/**
 * LA LECTURA AUTOMÁTICA DEL RENDIMIENTO DE AMAZON ADS (proceso `ads-rendimiento`).
 *
 * Cada 2 minutos mira qué cuentas de anunciante (en uso y asignadas) tienen algo que hacer y da UN paso en cada una: recoger los informes que Amazon ya haya terminado, o pedir los nuevos si han
 * pasado 3 horas. No espera a Amazon nunca (lib/ads/sincronizar.ts). Solo LEE de Amazon.
 *
 * Además hace la parte automática del MOTOR de optimización de las cuentas que lo tengan encendido (lib/ads/motor-cron.ts): términos de búsqueda una vez al día, propuestas y, en autopiloto, negativas.
 * En las cuentas con el agente PPC solo PREPARA las propuestas del día (con los ajustes del agente): las aplica el agente desde su propio proceso (/api/ads/cron-agente).
 *
 * Si no hay nada que hacer —lo normal—, contesta sin abrir fila en el registro de procesos: serían 700 filas al día para decir «nada».
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

const PRESUPUESTO_MS = 90_000

/**
 * UNA SOLA PASADA A LA VEZ. El presupuesto es de 90 s, pero un paso suelto (un informe de Amazon que tarda en bajar) puede alargarla a varios
 * minutos y el cron la lanza cada dos: el 28 nov 2026 se solaparon pasadas de 308 y 368 s sobre las mismas cuentas (informes pedidos dos veces).
 * Si la anterior sigue, esta se salta (y lo dice).
 */
let enMarcha: number | null = null

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('x-cron-secret') !== secret) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }
  // Un candado colgado (una pasada que nunca acabó) se suelta a los 15 minutos
  if (enMarcha != null && Date.now() - enMarcha < 15 * 60_000) return NextResponse.json({ ok: true, saltado: `la pasada anterior sigue en marcha (desde hace ${Math.round((Date.now() - enMarcha) / 1000)} s)` })
  enMarcha = Date.now()
  try {
    return await pasada(request)
  } finally {
    enMarcha = null
  }
}

async function pasada(request: NextRequest) {

  if (request.nextUrl.searchParams.get('forzar') !== '1') {
    const veredicto = await tocaAhora('ads-rendimiento')
    if (!veredicto.toca) return NextResponse.json({ ok: true, saltado: veredicto.motivo })
  }

  // Anuncios suspendidos por Amazon → la campana (lib/ads/anuncios-suspendidos.ts): dos cuentas por pasada, cada una cada 3 h, sin fila en el registro. Nunca lanza
  await vigilarAnunciosSuspendidos()

  let pendientes
  try {
    pendientes = await cuentasConTrabajo()
  } catch (error) {
    // Sin la migración 293 no hay nada que hacer todavía: se dice y se sigue sin fallar
    if (esSinMigracion(error)) return NextResponse.json({ ok: true, saltado: 'falta lanzar la migración 293' })
    throw error
  }
  // Las cuentas con el motor encendido (migración 294). Sin ella, simplemente no hay motor
  let delMotor: Awaited<ReturnType<typeof cuentasDelMotorConTrabajo>> = []
  try {
    delMotor = await cuentasDelMotorConTrabajo()
  } catch (error) {
    if (!esSinMigracion(error)) throw error
  }
  // Las ventas totales para el TACoS (migración 298), una vez al día por cuenta
  let conVentas: string[] = []
  try {
    conVentas = await ventasConTrabajo((await cuentasASincronizar()).map((c) => c.id))
  } catch (error) {
    if (!esSinMigracion(error)) throw error
  }
  // Brands y Display (migración 379; sin ella, ninguna). Un fallo aquí no para lo de Products
  let conSbSd: Awaited<ReturnType<typeof cuentasConTrabajoSbSd>> = []
  try {
    conSbSd = await cuentasConTrabajoSbSd()
  } catch (error) {
    console.error('[ads] Brands y Display: no se han podido mirar las cuentas con trabajo:', textoDeError(error, 120))
  }
  if (pendientes.length === 0 && delMotor.length === 0 && conVentas.length === 0 && conSbSd.length === 0) return NextResponse.json({ ok: true, saltado: 'nada que recoger ni que pedir' })

  // Solo el motor (lo normal mientras Amazon prepara el informe de términos): se da el paso SIN abrir fila y solo se registra si ha hecho algo
  if (pendientes.length === 0 && conVentas.length === 0 && conSbSd.length === 0) {
    const r = await correrMotor(delMotor, Date.now())
    if (!r.hizoAlgo) return NextResponse.json({ ok: true, saltado: 'motor: esperando a Amazon, nada nuevo' })
    const salida = await conRegistro('ads-rendimiento', lanzadoPorDe(request.headers), async () => ({
      motor: r.motor,
      error: r.errores.length,
      resumen: `motor: ${r.motor.cuentas} cuentas, ${r.motor.nuevas} propuestas nuevas, ${r.motor.aplicadas} aplicadas${r.motor.fallidas > 0 ? `, ${r.motor.fallidas} fallidas` : ''}` + (r.errores.length > 0 ? ` (${r.errores.slice(0, 2).join(' · ')})` : '') + (r.sinTiempo > 0 ? `; ${r.sinTiempo} sin tiempo` : ''),
    }))
    return NextResponse.json({ ok: true, ...salida })
  }

  const salida = await conRegistro('ads-rendimiento', lanzadoPorDe(request.headers), async () => {
    const arranque = Date.now()
    const cuenta = { pedido: 0, esperando: 0, guardado: 0, error: 0, sinTiempo: 0 }
    const errores: string[] = []
    // (el bucle del motor va más abajo, tras el de rendimiento)
    for (const c of pendientes) {
      if (Date.now() - arranque > PRESUPUESTO_MS) {
        cuenta.sinTiempo += 1
        continue
      }
      try {
        const r = await avanzar(c)
        if (r.accion === 'pedido') cuenta.pedido += 1
        else if (r.accion === 'esperando') cuenta.esperando += 1
        else if (r.accion === 'guardado') cuenta.guardado += 1
        else if (r.accion === 'error') {
          cuenta.error += 1
          if (r.detalle) errores.push(r.detalle.slice(0, 100))
        }
      } catch (e) {
        cuenta.error += 1
        errores.push(textoDeError(e, 100))
      }
    }
    // ---- el motor de optimización ----
    const rm = await correrMotor(delMotor, arranque)
    const motor = rm.motor
    cuenta.sinTiempo += rm.sinTiempo
    cuenta.error += rm.errores.length
    errores.push(...rm.errores)
    // ---- las ventas totales (TACoS) ----
    const ventas = { pedido: 0, guardado: 0, error: 0 }
    for (const id of conVentas) {
      if (Date.now() - arranque > PRESUPUESTO_MS) {
        cuenta.sinTiempo += 1
        continue
      }
      try {
        const r = await avanzarVentas(id)
        if (r === 'pedido') ventas.pedido += 1
        else if (r === 'guardado') ventas.guardado += 1
        else if (r === 'error') ventas.error += 1
      } catch (e) {
        ventas.error += 1
        errores.push(`ventas: ${textoDeError(e, 90)}`)
      }
    }
    // ---- Brands y Display: leer y, con datos nuevos, el agente (lib/ads/sbsd-piloto.ts: solo en cuentas con el agente activo; nunca lanza) ----
    const sbsd = { pedido: 0, guardado: 0, error: 0, cambios: 0 }
    for (const c of conSbSd) {
      if (Date.now() - arranque > PRESUPUESTO_MS) {
        cuenta.sinTiempo += 1
        continue
      }
      try {
        const r = await avanzarSbSd(c)
        if (r.accion === 'pedido') sbsd.pedido += 1
        else if (r.accion === 'error') sbsd.error += 1
        if (r.accion === 'guardado') {
          sbsd.guardado += 1
          if (Date.now() - arranque < PRESUPUESTO_MS) {
            const p = await pilotarSbSd(c)
            sbsd.cambios += p.cambios
            if (p.hecho === 'error' || p.fallidos > 0) errores.push(`agente brands/display: ${p.detalle.slice(0, 90)}`)
            // Una lista en vivo que no se puede leer no para la pasada, pero tiene que verse (el 8 dic 2026 un 406 en las keywords de Brands pasó en silencio)
            else if (p.avisos && p.avisos.length > 0) errores.push(`agente brands/display (lectura): ${p.avisos[0].slice(0, 110)}`)
          }
        }
      } catch (e) {
        sbsd.error += 1
        errores.push(`brands/display: ${textoDeError(e, 90)}`)
      }
    }
    return {
      ...cuenta,
      motor,
      ventas,
      sbsd,
      resumen:
        `${pendientes.length} cuentas con trabajo: ${cuenta.pedido} informes pedidos, ${cuenta.guardado} guardadas, ${cuenta.esperando} esperando a Amazon` +
        (delMotor.length > 0 ? `; motor: ${motor.cuentas} cuentas, ${motor.nuevas} propuestas nuevas, ${motor.aplicadas} aplicadas${motor.fallidas > 0 ? `, ${motor.fallidas} fallidas` : ''}` : '') +
        (conVentas.length > 0 ? `; ventas totales: ${ventas.pedido} pedidas, ${ventas.guardado} guardadas${ventas.error ? `, ${ventas.error} con error` : ''}` : '') +
        (conSbSd.length > 0 ? `; Brands y Display: ${sbsd.pedido} pedidas, ${sbsd.guardado} guardadas${sbsd.cambios ? `, ${sbsd.cambios} cambios del agente` : ''}${sbsd.error ? `, ${sbsd.error} con error` : ''}` : '') +
        (cuenta.error > 0 ? `, ${cuenta.error} con error (${errores.slice(0, 2).join(' · ')})` : '') +
        (cuenta.sinTiempo > 0 ? `; ${cuenta.sinTiempo} sin tiempo (van en la pasada siguiente)` : ''),
    }
  })

  return NextResponse.json({ ok: true, ...salida })
}

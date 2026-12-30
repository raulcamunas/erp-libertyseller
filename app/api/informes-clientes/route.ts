import { NextResponse, type NextRequest } from 'next/server'
import { fail, UUID } from '@/lib/amazon/api'
import { requireAppDeCuentas } from '@/lib/cuentas/acceso'
import { clientesGrowth } from '@/lib/growth/clientes'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { createServiceClient } from '@/lib/supabase/service'
import { guardarGestion, leerGestion, marcarPaso } from '@/lib/cuentas/datos'
import { lunesDe, semanaDelCiclo } from '@/lib/cuentas/ciclo'
import { citasDelMes, diasDeLaRejilla, periodoPropuesto, tipoDeInformeDeLaSemana } from '@/lib/informes-cliente/calendario'
import { textosPorDefecto } from '@/lib/informes-cliente/correo'
import { buzonDeEnvio, configuraciones, guardarConfig, ponerBuzonDeEnvio, recibe } from '@/lib/informes-cliente/config-servidor'
import { buzonesVisibles } from '@/lib/correo/servidor'
import { limpiarModulos, type InformeCliente, type TextosDelCorreo, type TipoInforme } from '@/lib/informes-cliente/tipos'
import {
  borrarInforme,
  crearInforme,
  enviarCorreoDelInforme,
  FALTA_375,
  guardarInforme,
  leerInforme,
  listarInformes,
  publicarInforme,
  recalcularInforme,
  urlDelInforme,
} from '@/lib/informes-cliente/servidor'

/**
 * INFORMES CLIENTES (Gestión de cuentas). Quien lleva cuentas, con la casilla de la app o la de Cuentas de clientes (lib/cuentas/acceso.ts).
 *
 * El calendario va por SEMANAS DEL AÑO, igual para todos los clientes (lib/informes-cliente/calendario.ts): el primer lunes del mes, el mensual del mes
 * anterior; la semana del 15, el quincenal; el resto, semanal.
 *
 *   GET  ?mes=AAAA-MM            → los clientes (con su responsable), lo que toca cada lunes de ese mes y los informes de esas semanas
 *   GET  ?id=…                   → un informe: cifras, ediciones, correo, enlace
 *   POST {accion:'crear', amazonClientId, tipo, desde?, hasta?}       → prepara el borrador con las cifras del motor
 *   POST {accion:'guardar', id, ediciones?, correo?}                  → guarda lo editado (también publicado: para corregir una errata)
 *   POST {accion:'recalcular', id}                                    → vuelve a sacar las cifras (solo en borrador); lo editado se conserva
 *   POST {accion:'publicar'|'despublicar', id}                        → el cliente lo ve (o deja de verlo) en «Mis informes» y en su enlace
 *   POST {accion:'enviar', id, correo}                                → lo manda (desde el buzón de los informes o el tuyo) con el enlace y lo publica
 *   POST {accion:'config', amazonClientId, enfoque?, activo?, semanal?, quincenal?, mensual?, modulos?} → la configuración de informes del cliente (377; módulos, 378)
 *   POST {accion:'remitente', buzonId|null}                           → el buzón desde el que salen todos los informes (solo administradores)
 *   GET  ?que=config             → la configuración de cada cliente, el buzón de los informes y los buzones que se pueden elegir
 *   DELETE ?id=…                 → borra un borrador
 */
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

const TIPOS: readonly TipoInforme[] = ['semanal', 'quincenal', 'mensual']
const FECHA = /^\d{4}-\d{2}-\d{2}$/
const hoyIso = () => new Date().toISOString().slice(0, 10)

function errorDe(error: unknown, contexto: string): NextResponse {
  if (isMissingSchema(error)) {
    const t = JSON.stringify(error)
    if (/modulos/.test(t)) return fail(409, 'Falta lanzar la migración 378 (módulos de los informes) en Supabase.')
    return fail(409, /informes_config|informes_ajustes/.test(t) ? 'Falta lanzar la migración 377 (configuración de informes) en Supabase.' : FALTA_375)
  }
  console.error(`Informes clientes: ${contexto}:`, error)
  return fail(500, 'No se ha podido completar. Vuelve a intentarlo y avisa si sigue fallando.')
}

/** Al publicar: deja hecho el paso «Informe al cliente» de esta semana en «Cuentas de clientes», si es el tipo que toca y el cliente lleva ciclo */
async function marcarPasoDelInforme(amazonClientId: string, tipo: TipoInforme, userId: string): Promise<void> {
  const { porCliente } = await leerGestion()
  const semana = semanaDelCiclo(porCliente.get(amazonClientId)?.cicloInicio, hoyIso())
  if (semana && tipoDeInformeDeLaSemana(semana.lunes) === tipo) await marcarPaso(amazonClientId, semana.lunes, `informe-${tipo}`, true, userId)
}

async function nombreDe(userId: string): Promise<string | null> {
  const { data } = await createServiceClient().from('profiles').select('full_name').eq('id', userId).maybeSingle()
  return ((data as { full_name: string | null } | null)?.full_name ?? '').trim() || null
}

export async function GET(request: NextRequest) {
  try {
    const sesion = await requireAppDeCuentas('informes-clientes')
    if (sesion instanceof NextResponse) return sesion
    const q = request.nextUrl.searchParams

    const id = q.get('id')
    if (id) {
      if (!UUID.test(id)) return fail(400, 'Falta el informe.')
      const inf = await leerInforme(id)
      if (!inf) return fail(404, 'Ese informe no existe.')
      const firmante = await nombreDe(sesion.userId)
      const { porCliente } = await leerGestion()
      const para = porCliente.get(inf.amazonClientId)?.correoInformes ?? ''
      // Los informes de antes de la 375 no traen correo guardado: se propone uno
      const correo: TextosDelCorreo = inf.version === 2 && inf.correo.asunto ? { ...textosPorDefecto(inf.datos as InformeCliente, firmante, para), ...inf.correo } : inf.version === 2 ? textosPorDefecto(inf.datos as InformeCliente, firmante, para) : { para, asunto: '', saludo: '', intro: '', firma: '' }
      if (!correo.para) correo.para = para
      return NextResponse.json({ informe: inf, correo, url: urlDelInforme(inf.token), esAdmin: sesion.role === 'admin' })
    }

    if (q.get('que') === 'config') {
      const clientes = (await clientesGrowth()).filter((c) => c.amazonClientId && c.activo)
      const { porCliente: gestion } = await leerGestion()
      const { porCliente, falta377, falta378 } = await configuraciones(clientes.map((c) => c.amazonClientId as string))
      const service = createServiceClient()
      const buzones = sesion.role === 'admin' ? (await buzonesVisibles(service, sesion)).map((b) => ({ id: b.id, direccion: b.direccion })) : []
      return NextResponse.json({
        clientes: clientes.map((c) => ({ amazonClientId: c.amazonClientId, nombre: c.nombre, correoInformes: gestion.get(c.amazonClientId as string)?.correoInformes ?? '', config: porCliente.get(c.amazonClientId as string) })),
        remitente: await buzonDeEnvio(),
        buzones,
        falta377,
        falta378,
        esAdmin: sesion.role === 'admin',
      })
    }

    const mes = /^\d{4}-\d{2}$/.test(q.get('mes') ?? '') ? (q.get('mes') as string) : hoyIso().slice(0, 7)
    const rejilla = diasDeLaRejilla(mes)
    const [clientes, { porCliente, falta307 }] = await Promise.all([clientesGrowth(), leerGestion()])
    const conAmazon = clientes.filter((c) => c.amazonClientId && c.activo)
    const responsables = [...new Set([...porCliente.values()].map((g) => g.responsableId).filter((x): x is string => Boolean(x)))]
    const { data: perfiles } = responsables.length ? await createServiceClient().from('profiles').select('id, full_name').in('id', responsables) : { data: [] }
    const nombre = new Map(((perfiles ?? []) as Array<{ id: string; full_name: string | null }>).map((p) => [p.id, p.full_name ?? '']))
    const lista = conAmazon.map((c) => {
      const g = porCliente.get(c.amazonClientId as string)
      return { amazonClientId: c.amazonClientId as string, nombre: c.nombre, slug: c.slug, cicloInicio: g?.cicloInicio ?? null, responsable: g?.responsableId ? (nombre.get(g.responsableId) ?? null) : null, correoInformes: g?.correoInformes ?? null }
    })
    // Cada cliente, solo los informes que recibe (configuración, 377): un cliente apagado o sin semanales no sale esas semanas
    const { porCliente: config } = await configuraciones(lista.map((c) => c.amazonClientId))
    // Sin cuenta de Amazon conectada, el informe sale vacío («Resumen del periodo» y nada más): esos clientes no salen en el calendario hasta conectarla
    // (30 dic 2026: Agrobull, GustoPharma, Naelpa y Workome). Si la lectura falla, salen todos, como antes
    const { data: conexiones, error: errConexiones } = lista.length
      ? await createServiceClient().from('amazon_connections').select('client_id').eq('is_active', true).in('client_id', lista.map((c) => c.amazonClientId))
      : { data: [], error: null }
    const conectados = errConexiones ? null : new Set(((conexiones ?? []) as Array<{ client_id: string }>).map((x) => x.client_id))
    const sinCuenta = conectados ? lista.filter((c) => !conectados.has(c.amazonClientId)).map((c) => c.nombre) : []
    const citas = citasDelMes(lista, mes).filter((c) => recibe(config.get(c.amazonClientId), c.tipo) && (!conectados || conectados.has(c.amazonClientId)))
    let informes: Awaited<ReturnType<typeof listarInformes>> = []
    let falta375 = false
    try {
      // El informe del lunes L mira hasta el domingo anterior: los de la rejilla acaban entre el día antes del primer lunes y el último día
      const antesDelPrimero = new Date(Date.parse(`${rejilla[0]}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10)
      informes = await listarInformes({ desde: antesDelPrimero, hasta: rejilla[rejilla.length - 1] })
      const recientes = await listarInformes({ limite: 60 })
      const vistos = new Set(informes.map((i) => i.id))
      informes = [...informes, ...recientes.filter((i) => !vistos.has(i.id))]
    } catch (e) {
      if (!isMissingSchema(e)) throw e
      falta375 = true
    }
    return NextResponse.json({ mes, rejilla, clientes: lista.map((c) => ({ ...c, enfoque: config.get(c.amazonClientId)?.enfoqueEfectivo ?? null })), citas, informes, sinCuenta, falta307, falta375, esAdmin: sesion.role === 'admin', hoy: hoyIso() })
  } catch (error) {
    return errorDe(error, 'leer')
  }
}

export async function POST(request: NextRequest) {
  try {
    const sesion = await requireAppDeCuentas('informes-clientes')
    if (sesion instanceof NextResponse) return sesion
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>

    if (b.accion === 'crear') {
      const amazonClientId = typeof b.amazonClientId === 'string' && UUID.test(b.amazonClientId) ? b.amazonClientId : null
      const c = amazonClientId ? (await clientesGrowth()).find((x) => x.amazonClientId === amazonClientId) : null
      if (!c) return fail(404, 'Ese cliente no existe.')
      const tipo = TIPOS.includes(b.tipo as TipoInforme) ? (b.tipo as TipoInforme) : tipoDeInformeDeLaSemana(lunesDe(hoyIso()))
      const propuesto = periodoPropuesto(tipo, hoyIso())
      const hasta = typeof b.hasta === 'string' && FECHA.test(b.hasta) ? b.hasta : propuesto.hasta
      const desde = typeof b.desde === 'string' && FECHA.test(b.desde) && b.desde <= hasta ? b.desde : propuesto.desde
      if (hasta > hoyIso()) return fail(400, 'El periodo no puede acabar en el futuro.')
      const { porCliente } = await leerGestion()
      const { porCliente: config } = await configuraciones([amazonClientId as string])
      const id = await crearInforme({ amazonClientId: amazonClientId as string, nombre: c.nombre, tipo, desde, hasta, userId: sesion.userId, firmante: await nombreDe(sesion.userId), para: porCliente.get(amazonClientId as string)?.correoInformes ?? '', enfoque: config.get(amazonClientId as string)?.enfoqueEfectivo })
      return NextResponse.json({ ok: true, id })
    }

    if (b.accion === 'config') {
      const amazonClientId = typeof b.amazonClientId === 'string' && UUID.test(b.amazonClientId) ? b.amazonClientId : null
      if (!amazonClientId) return fail(400, 'Falta el cliente.')
      const cambios: Parameters<typeof guardarConfig>[1] = {}
      if ('enfoque' in b) cambios.enfoque = (b.enfoque as never) ?? null
      for (const k of ['activo', 'semanal', 'quincenal', 'mensual'] as const) if (typeof b[k] === 'boolean') cambios[k] = b[k] as boolean
      if ('modulos' in b) cambios.modulos = b.modulos === null ? null : limpiarModulos(b.modulos)
      await guardarConfig(amazonClientId, cambios, sesion.userId)
      if (typeof b.correoInformes === 'string') await guardarGestion(amazonClientId, { correoInformes: b.correoInformes.trim().slice(0, 500) || null }, sesion.userId)
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'remitente') {
      if (sesion.role !== 'admin') return fail(403, 'El buzón de los informes lo elige un administrador.')
      const buzonId = typeof b.buzonId === 'string' && UUID.test(b.buzonId) ? b.buzonId : null
      await ponerBuzonDeEnvio(buzonId, sesion.userId)
      return NextResponse.json({ ok: true })
    }

    const id = typeof b.id === 'string' && UUID.test(b.id) ? b.id : null
    if (!id) return fail(400, 'Falta el informe.')
    const inf = await leerInforme(id)
    if (!inf) return fail(404, 'Ese informe no existe.')
    if (inf.version !== 2) return fail(409, 'Este informe es de los de antes: se edita en Cuentas de clientes.')

    if (b.accion === 'guardar') {
      await guardarInforme(id, { ediciones: b.ediciones, correo: b.correo && typeof b.correo === 'object' ? (b.correo as Partial<TextosDelCorreo>) : undefined })
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'recalcular') {
      if (inf.estado === 'publicado') return fail(409, 'Está publicado: despublícalo antes de volver a sacar las cifras.')
      const { porCliente: config } = await configuraciones([inf.amazonClientId])
      await recalcularInforme(inf, config.get(inf.amazonClientId)?.enfoqueEfectivo)
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'publicar' || b.accion === 'despublicar') {
      await publicarInforme(id, sesion.userId, b.accion === 'publicar')
      if (b.accion === 'publicar') await marcarPasoDelInforme(inf.amazonClientId, inf.tipo, sesion.userId).catch((e) => console.error('[informes-clientes] sin marcar el paso', e))
      return NextResponse.json({ ok: true })
    }
    if (b.accion === 'enviar') {
      const c = (b.correo ?? {}) as Partial<TextosDelCorreo>
      const t: TextosDelCorreo = { para: String(c.para ?? ''), asunto: String(c.asunto ?? ''), saludo: String(c.saludo ?? ''), intro: String(c.intro ?? ''), firma: String(c.firma ?? '') }
      const r = await enviarCorreoDelInforme(sesion, inf, t)
      if (!r.ok) return fail(r.estado, r.error)
      // Ya ha salido: recordar a quién se manda (lo propone la próxima vez)
      await guardarGestion(inf.amazonClientId, { correoInformes: r.para }, sesion.userId).catch((e) => console.error('[informes-clientes] sin guardar el destinatario', e))
      await marcarPasoDelInforme(inf.amazonClientId, inf.tipo, sesion.userId).catch((e) => console.error('[informes-clientes] sin marcar el paso', e))
      return NextResponse.json({ ok: true, para: r.para })
    }
    return fail(400, 'Acción desconocida.')
  } catch (error) {
    return errorDe(error, 'guardar')
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const sesion = await requireAppDeCuentas('informes-clientes')
    if (sesion instanceof NextResponse) return sesion
    const id = request.nextUrl.searchParams.get('id')
    if (!id || !UUID.test(id)) return fail(400, 'Falta el informe.')
    if (!(await borrarInforme(id))) return fail(409, 'Solo se borran los borradores. Despublícalo antes.')
    return NextResponse.json({ ok: true })
  } catch (error) {
    return errorDe(error, 'borrar')
  }
}

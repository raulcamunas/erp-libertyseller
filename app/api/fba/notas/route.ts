import { NextResponse, type NextRequest } from 'next/server'
import { UUID, errorResponse, fail } from '@/lib/amazon/api'
import { esAgencia, puedeEditar, requireFbaAccess } from '@/lib/fba/acceso'
import { limpiarNota, ordenarNotas, puedeTocarNota, type NotaCliente } from '@/lib/fba/notas-cliente'
import { createServiceClient } from '@/lib/supabase/service'

/**
 * LAS ANOTACIONES DE UN CLIENTE DE REMESAS (pestaña «Ficha», migración 399). Solo la agencia: el cliente de fuera ni las ve.
 *
 *   GET    ?cliente=<id>                         → { notas, migracion399 }
 *   POST   { cliente, texto, fijada? }           → { nota }        agencia que edita ese cliente
 *   PATCH  { id, texto?, fijada? }               → { nota }        el texto: su autor o un admin; fijar: cualquiera que edite
 *   DELETE ?id=<id>                              → { ok }          su autor o un admin
 *
 * Sin la migración: GET contesta { notas: [], migracion399: false } y lo demás un 409 que la pantalla enseña tal cual.
 */
export const dynamic = 'force-dynamic'

const TABLA = 'fba_notas_cliente'
const faltaLaTabla = (e: { code?: string; message?: string } | null | undefined) => Boolean(e && (e.code === '42P01' || e.code === 'PGRST205' || /fba_notas_cliente/.test(e.message ?? '')))
const SIN_MIGRACION = 'Falta lanzar la migración 399 (anotaciones de Remesas) en Supabase'

interface Fila {
  id: string
  client_id: string
  texto: string
  fijada: boolean
  autor_id: string | null
  creada_at: string
  editada_at: string | null
}

async function nombres(ids: string[]): Promise<Map<string, string>> {
  const m = new Map<string, string>()
  if (!ids.length) return m
  const { data } = await createServiceClient().from('profiles').select('id, full_name').in('id', ids)
  for (const p of (data ?? []) as Array<{ id: string; full_name: string | null }>) m.set(p.id, (p.full_name ?? '').trim() || 'Sin nombre')
  return m
}

const aNota = (f: Fila, autores: Map<string, string>): NotaCliente => ({
  id: f.id,
  texto: f.texto,
  fijada: f.fijada,
  autorId: f.autor_id,
  autorNombre: f.autor_id ? (autores.get(f.autor_id) ?? null) : null,
  creadaAt: f.creada_at,
  editadaAt: f.editada_at,
})

export async function GET(request: NextRequest) {
  try {
    const clienteId = request.nextUrl.searchParams.get('cliente') ?? ''
    if (!UUID.test(clienteId)) return fail(400, 'Hay que decir de qué cliente')
    const sesion = await requireFbaAccess('ver', clienteId)
    if (sesion instanceof NextResponse) return sesion
    if (!esAgencia(sesion)) return fail(403, 'Las anotaciones son de la agencia')

    const { data, error } = await createServiceClient().from(TABLA).select('*').eq('client_id', clienteId).order('creada_at', { ascending: false }).limit(300)
    if (error) {
      if (faltaLaTabla(error)) return NextResponse.json({ notas: [], migracion399: false })
      throw error
    }
    const filas = (data ?? []) as Fila[]
    const autores = await nombres(Array.from(new Set(filas.map((f) => f.autor_id).filter((x): x is string => !!x))))
    return NextResponse.json({ notas: ordenarNotas(filas.map((f) => aNota(f, autores))), migracion399: true })
  } catch (error) {
    return errorResponse(error, 'No se han podido leer las anotaciones')
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const clienteId = typeof body.cliente === 'string' ? body.cliente : ''
    if (!UUID.test(clienteId)) return fail(400, 'Hay que decir de qué cliente')
    const sesion = await requireFbaAccess('editar', clienteId)
    if (sesion instanceof NextResponse) return sesion
    if (!esAgencia(sesion) || !puedeEditar(sesion, clienteId)) return fail(403, 'Las anotaciones son de la agencia')
    const texto = limpiarNota(body.texto)
    if (!texto) return fail(400, 'Escribe algo en la anotación')

    const { data, error } = await createServiceClient()
      .from(TABLA)
      .insert({ client_id: clienteId, texto, fijada: body.fijada === true, autor_id: sesion.userId })
      .select('*')
      .single()
    if (error) {
      if (faltaLaTabla(error)) return fail(409, SIN_MIGRACION)
      throw error
    }
    const autores = await nombres([sesion.userId])
    return NextResponse.json({ nota: aNota(data as Fila, autores) })
  } catch (error) {
    return errorResponse(error, 'No se ha podido guardar la anotación')
  }
}

/** La nota y si quien pide puede tocarla. O la respuesta de error */
async function notaDe(id: string, cambiarTexto: boolean): Promise<{ fila: Fila; usuarioId: string } | NextResponse> {
  if (!UUID.test(id)) return fail(400, 'Falta la anotación')
  const service = createServiceClient()
  const { data, error } = await service.from(TABLA).select('*').eq('id', id).maybeSingle()
  if (error) {
    if (faltaLaTabla(error)) return fail(409, SIN_MIGRACION)
    throw error
  }
  if (!data) return fail(404, 'Esa anotación ya no existe')
  const fila = data as Fila
  const sesion = await requireFbaAccess('editar', fila.client_id)
  if (sesion instanceof NextResponse) return sesion
  if (!esAgencia(sesion) || !puedeEditar(sesion, fila.client_id)) return fail(403, 'Las anotaciones son de la agencia')
  if (cambiarTexto && !puedeTocarNota({ autorId: fila.autor_id }, sesion.userId, sesion.esAdmin)) return fail(403, 'Solo su autor o un administrador puede cambiarla o borrarla')
  return { fila, usuarioId: sesion.userId }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>
    const cambiaTexto = body.texto !== undefined
    const r = await notaDe(typeof body.id === 'string' ? body.id : '', cambiaTexto)
    if (r instanceof NextResponse) return r
    const cambios: Record<string, unknown> = {}
    if (cambiaTexto) {
      const texto = limpiarNota(body.texto)
      if (!texto) return fail(400, 'La anotación no puede quedarse vacía: bórrala')
      cambios.texto = texto
      cambios.editada_at = new Date().toISOString()
    }
    if (typeof body.fijada === 'boolean') cambios.fijada = body.fijada
    if (!Object.keys(cambios).length) return fail(400, 'No hay nada que cambiar')
    const { data, error } = await createServiceClient().from(TABLA).update(cambios).eq('id', r.fila.id).select('*').single()
    if (error) throw error
    const f = data as Fila
    const autores = await nombres(f.autor_id ? [f.autor_id] : [])
    return NextResponse.json({ nota: aNota(f, autores) })
  } catch (error) {
    return errorResponse(error, 'No se ha podido cambiar la anotación')
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const r = await notaDe(request.nextUrl.searchParams.get('id') ?? '', true)
    if (r instanceof NextResponse) return r
    const { error } = await createServiceClient().from(TABLA).delete().eq('id', r.fila.id)
    if (error) throw error
    return NextResponse.json({ ok: true })
  } catch (error) {
    return errorResponse(error, 'No se ha podido borrar la anotación')
  }
}

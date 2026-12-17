import { NextResponse } from 'next/server'
import { comprobarTamañoPeticion } from '@/lib/subidas-limite'
import { dominioValido, entero, instante, texto } from '@/lib/tracker/escritorio'
import { leerMultipart } from '@/lib/tracker/multipart'
import { ALMACEN_CAPTURAS, equipoDeLaPeticion, faltaMigracion, purgarCapturasViejas, respuestaSinMigracion } from '@/lib/tracker/servidor'

/**
 * TRACKER DE ESCRITORIO · UNA CAPTURA DE PANTALLA.
 *
 * La app la manda ya comprimida (JPEG de ~1.600 px de ancho y su miniatura de ~400), con el token del ordenador. Va al
 * almacén PRIVADO «tracker-capturas» de Supabase (no al disco del VPS) en `<persona>/<día>/<instante>.jpg`. El nombre
 * sale del instante en que se tomó: si la app la reenvía porque no le llegó la respuesta, pisa el mismo fichero y la
 * fila no se duplica.
 *
 * De paso, como mucho cada 6 h, se borran las capturas de hace más de `guardar_capturas_dias`.
 */
export const dynamic = 'force-dynamic'

const MAX_GRANDE = 3 * 1024 * 1024
const MAX_MINI = 300 * 1024

function esJpeg(b: Uint8Array): boolean {
  return b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
}

/**
 * Las tres partes del formulario. Primero con el lector de Node y, si no lo entiende, con el nuestro: la app de Windows
 * (.NET) manda `name=imagen` sin comillas y `filename*=…`, y el lector de Node 20 en producción lo rechaza.
 */
async function leerFormulario(req: Request): Promise<{ imagen: Uint8Array | null; mini: Uint8Array | null; datosTexto: string | null } | null> {
  const tipo = req.headers.get('content-type')
  let buffer: ArrayBuffer
  try {
    buffer = await req.arrayBuffer()
  } catch {
    return null
  }
  const cuerpo = new Uint8Array(buffer)
  try {
    const form = await new Response(buffer, { headers: { 'content-type': tipo ?? '' } }).formData()
    const imagen = form.get('imagen')
    const mini = form.get('mini')
    const datos = form.get('datos')
    return {
      imagen: imagen instanceof Blob ? new Uint8Array(await imagen.arrayBuffer()) : null,
      mini: mini instanceof Blob ? new Uint8Array(await mini.arrayBuffer()) : null,
      datosTexto: typeof datos === 'string' ? datos : datos instanceof Blob ? await datos.text() : null,
    }
  } catch {
    const partes = leerMultipart(cuerpo, tipo)
    if (!partes) return null
    const datos = partes.get('datos')
    return {
      // copias: lo que se sube al almacén no debe ser una vista sobre el cuerpo entero
      imagen: partes.get('imagen')?.datos.slice() ?? null,
      mini: partes.get('mini')?.datos.slice() ?? null,
      datosTexto: datos ? new TextDecoder().decode(datos.datos) : null,
    }
  }
}

export async function POST(req: Request) {
  const grande = comprobarTamañoPeticion(req, MAX_GRANDE + MAX_MINI + 64 * 1024)
  if (grande) return grande

  const r = await equipoDeLaPeticion(req)
  if (r instanceof NextResponse) return r
  const { equipo, s } = r

  const leido = await leerFormulario(req)
  if (!leido) return NextResponse.json({ error: 'Petición mal formada' }, { status: 400 })
  const { imagen: bytesGrande, mini: bytesMini, datosTexto } = leido
  if (!bytesGrande || !bytesMini) return NextResponse.json({ error: 'Falta la imagen' }, { status: 400 })
  if (bytesGrande.byteLength > MAX_GRANDE || bytesMini.byteLength > MAX_MINI) return NextResponse.json({ error: 'La captura pesa demasiado' }, { status: 413 })

  let datos: Record<string, unknown> = {}
  try {
    datos = JSON.parse(datosTexto ?? '{}')
  } catch {
    // sin datos: se guarda la imagen igual con la hora de ahora
  }
  const ahoraMs = Date.now()
  const tomadaMs = instante(datos.tomada, ahoraMs) ?? ahoraMs

  if (!esJpeg(bytesGrande) || !esJpeg(bytesMini)) return NextResponse.json({ error: 'La captura no es un JPEG' }, { status: 415 })

  const dia = new Date(tomadaMs).toISOString().slice(0, 10)
  const ruta = `${equipo.user_id}/${dia}/${tomadaMs}.jpg`
  const rutaMini = `${equipo.user_id}/${dia}/${tomadaMs}-m.jpg`
  const almacen = s.storage.from(ALMACEN_CAPTURAS)
  const subida = await almacen.upload(ruta, bytesGrande, { contentType: 'image/jpeg', upsert: true })
  if (subida.error) {
    const sinAlmacen = /bucket not found/i.test(subida.error.message)
    return sinAlmacen ? respuestaSinMigracion() : NextResponse.json({ error: 'No se ha podido guardar la captura' }, { status: 500 })
  }
  const subidaMini = await almacen.upload(rutaMini, bytesMini, { contentType: 'image/jpeg', upsert: true })
  if (subidaMini.error) return NextResponse.json({ error: 'No se ha podido guardar la miniatura' }, { status: 500 })

  const { error } = await s.from('tracker_capturas').upsert(
    {
      user_id: equipo.user_id,
      equipo_id: equipo.id,
      tomada_at: new Date(tomadaMs).toISOString(),
      ruta,
      ruta_mini: rutaMini,
      ancho: entero(datos.ancho, 0, 20000) || null,
      alto: entero(datos.alto, 0, 20000) || null,
      bytes: bytesGrande.byteLength,
      pantallas: entero(datos.pantallas, 1, 16),
      actividad: datos.actividad === null || datos.actividad === undefined ? null : entero(datos.actividad, 0, 100),
      app: texto(datos.app, 120),
      titulo: texto(datos.titulo, 300),
      dominio: dominioValido(datos.dominio),
      desenfocada: datos.desenfocada === true,
    },
    { onConflict: 'user_id,tomada_at', ignoreDuplicates: true }
  )
  if (error) return faltaMigracion(error) ? respuestaSinMigracion() : NextResponse.json({ error: 'No se ha podido apuntar la captura' }, { status: 500 })

  await purgarCapturasViejas(s, ahoraMs)
  return NextResponse.json({ ok: true })
}

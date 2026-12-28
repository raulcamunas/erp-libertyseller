import { NextResponse, type NextRequest } from 'next/server'
import { exigirAdmin } from '@/lib/facturacion/acceso'
import { adjuntarAGasto, faltaLaTabla, gastosConSuFactura, gastosDeZoho, gmailConfigurado, pasadaDeFacturas, pdfDelCorreo, TAMANO_MAXIMO, TIPOS_ADMITIDOS } from '@/lib/facturacion/facturas-gastos-servidor'
import { createServiceClient } from '@/lib/supabase/service'
import { errorComoRespuesta, zohoDescargar } from '@/lib/zoho/books'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

/**
 * LAS FACTURAS DE LOS GASTOS (Cobros y banco → «Facturas de los gastos»).
 *
 * GET                    los gastos de los últimos 60 días que llevan factura (con o sin ella) y las facturas de Gmail que no han casado solas
 * GET ?ver=<gasto>       la factura adjunta a ese gasto, tal como la guarda Zoho
 * GET ?correo=<id>&parte el PDF de una factura de Gmail que aún no está en ningún gasto
 * POST multipart         subir a mano la factura de un gasto (campos `gasto` y `fichero`)
 * POST {accion:'buscar'} buscar ahora en Gmail (lo mismo que hace el proceso de cada mañana)
 * POST {accion:'asignar', correo, gasto}  adjuntar a ese gasto una factura de Gmail que no casó sola
 * POST {accion:'descartar', correo}       no es la factura de ningún gasto nuestro
 */

const ID = /^[\w-]{1,64}$/

function respuestaDeError(error: unknown) {
  const { mensaje, estado } = errorComoRespuesta(error)
  return NextResponse.json({ error: mensaje }, { status: estado })
}

function enLinea(bytes: ArrayBuffer | Uint8Array, tipo: string, nombre: string) {
  const cuerpo = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  return new NextResponse(cuerpo as unknown as BodyInit, {
    headers: { 'Content-Type': tipo, 'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(nombre)}`, 'Cache-Control': 'private, no-store' },
  })
}

export async function GET(request: NextRequest) {
  const permiso = await exigirAdmin()
  if (!permiso.ok) return NextResponse.json({ error: permiso.mensaje }, { status: permiso.estado })
  const p = request.nextUrl.searchParams
  try {
    const ver = p.get('ver')
    if (ver) {
      if (!ID.test(ver)) return NextResponse.json({ error: 'Gasto no válido' }, { status: 400 })
      const f = await zohoDescargar(`expenses/${encodeURIComponent(ver)}/receipt`)
      return enLinea(f.bytes, f.tipo, f.nombre ?? 'factura')
    }
    const correo = p.get('correo')
    if (correo) {
      const parte = p.get('parte') ?? ''
      if (!ID.test(correo) || !/^[\d.]{1,20}$/.test(parte)) return NextResponse.json({ error: 'Correo no válido' }, { status: 400 })
      const f = await pdfDelCorreo(correo, parte)
      return enLinea(f.bytes, 'application/pdf', f.nombre)
    }
    const d = await gastosConSuFactura(60)
    const { data: ultima } = await createServiceClient()
      .from('cron_ejecuciones')
      .select('iniciado_at, ok')
      .eq('tarea', 'contabilidad-diaria')
      .order('iniciado_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    return NextResponse.json({ ...d, gmail: gmailConfigurado(), ultimaPasada: ultima ?? null })
  } catch (error) {
    return respuestaDeError(error)
  }
}

export async function POST(request: NextRequest) {
  const permiso = await exigirAdmin()
  if (!permiso.ok) return NextResponse.json({ error: permiso.mensaje }, { status: permiso.estado })
  const sb = createServiceClient()

  try {
    // Subida a mano
    if ((request.headers.get('content-type') ?? '').startsWith('multipart/form-data')) {
      const forma = await request.formData()
      const gasto = String(forma.get('gasto') ?? '')
      const fichero = forma.get('fichero')
      if (!ID.test(gasto)) return NextResponse.json({ error: 'Falta el gasto' }, { status: 400 })
      if (!(fichero instanceof File) || fichero.size === 0) return NextResponse.json({ error: 'Falta el fichero' }, { status: 400 })
      if (fichero.size > TAMANO_MAXIMO) return NextResponse.json({ error: 'El fichero pasa de 8 MB' }, { status: 400 })
      // Por la extensión o, si no la trae (fotos de Android), por el tipo que manda el navegador
      const extension = (/\.([a-z0-9]+)$/i.exec(fichero.name)?.[1] ?? '').toLowerCase()
      const tipo = TIPOS_ADMITIDOS[extension] ?? Object.values(TIPOS_ADMITIDOS).find((t) => t === fichero.type)
      if (!tipo) return NextResponse.json({ error: 'Tiene que ser un PDF o una foto (JPG o PNG)' }, { status: 400 })
      const limpio = fichero.name.replace(/[^\w.\- ()áéíóúñÁÉÍÓÚÑ]/g, '_').slice(0, 120) || 'factura'
      const nombre = TIPOS_ADMITIDOS[extension] ? limpio : `${limpio}.${tipo === 'application/pdf' ? 'pdf' : tipo === 'image/png' ? 'png' : 'jpg'}`
      await adjuntarAGasto(gasto, nombre, new Uint8Array(await fichero.arrayBuffer()), tipo)
      const { error } = await sb.from('gastos_facturas').insert({ origen: 'manual', adjunto_nombre: nombre, estado: 'adjuntada', expense_id: gasto, subido_por: permiso.userId, fecha: new Date().toISOString().slice(0, 10) })
      if (error && !faltaLaTabla(error)) console.error('No se ha podido apuntar la factura subida:', error.message)
      return NextResponse.json({ ok: true })
    }

    const c = (await request.json().catch(() => ({}))) as { accion?: string; correo?: string; gasto?: string }

    if (c.accion === 'buscar') {
      const r = await pasadaDeFacturas({ dias: 45 })
      if (r.faltaMigracion) return NextResponse.json({ error: 'Falta lanzar la migración 409 (gastos_facturas) en Supabase.' }, { status: 503 })
      return NextResponse.json({ ok: true, ...r })
    }

    if (c.accion === 'asignar' || c.accion === 'descartar') {
      if (!c.correo || !ID.test(c.correo)) return NextResponse.json({ error: 'Falta el correo' }, { status: 400 })
      const { data: fila, error } = await sb.from('gastos_facturas').select('gmail_id, adjunto_parte, adjunto_nombre, estado').eq('gmail_id', c.correo).maybeSingle()
      if (error) throw new Error(faltaLaTabla(error) ? 'Falta lanzar la migración 409 (gastos_facturas) en Supabase.' : error.message)
      if (!fila) return NextResponse.json({ error: 'No encuentro esa factura' }, { status: 404 })
      if (fila.estado === 'adjuntada') return NextResponse.json({ error: 'Esa factura ya está en un gasto' }, { status: 409 })

      if (c.accion === 'descartar') {
        await sb.from('gastos_facturas').update({ estado: 'descartada', motivo: 'Descartada a mano', subido_por: permiso.userId, actualizado_at: new Date().toISOString() }).eq('gmail_id', c.correo)
        return NextResponse.json({ ok: true })
      }

      if (!c.gasto || !ID.test(c.gasto)) return NextResponse.json({ error: 'Falta el gasto' }, { status: 400 })
      if (!fila.adjunto_parte) return NextResponse.json({ error: 'Esa factura no tiene el PDF' }, { status: 400 })
      const { bytes, nombre } = await pdfDelCorreo(c.correo, fila.adjunto_parte)
      await adjuntarAGasto(c.gasto, nombre, bytes, 'application/pdf')
      const g = (await gastosDeZoho(new Date(Date.now() - 120 * 86_400_000).toISOString().slice(0, 10))).find((x) => x.id === c.gasto)
      await sb
        .from('gastos_facturas')
        .update({
          estado: 'adjuntada',
          motivo: 'Asignada a mano',
          expense_id: c.gasto,
          gasto_texto: g ? `${g.concepto} · ${g.fecha} · ${g.total} ${g.moneda}`.slice(0, 200) : null,
          subido_por: permiso.userId,
          actualizado_at: new Date().toISOString(),
        })
        .eq('gmail_id', c.correo)
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ error: 'Acción no válida' }, { status: 400 })
  } catch (error) {
    return respuestaDeError(error)
  }
}

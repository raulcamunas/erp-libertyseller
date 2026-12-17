import { NextResponse } from 'next/server'
import { leerCuerpoConTope } from '@/lib/subidas-limite'
import { dominioValido, estadoValido, minutosValidos, texto, usosValidos } from '@/lib/tracker/escritorio'
import { ajustesDe, ajustesParaLaApp, equipoDeLaPeticion, faltaMigracion, ipDe, respuestaSinMigracion } from '@/lib/tracker/servidor'

/**
 * TRACKER DE ESCRITORIO · LO QUE MANDA LA APP CADA MINUTO.
 *
 * Con el token del ordenador (Authorization: Bearer). Trae el estado (trabajando, inactivo o parado), lo que tiene
 * delante ahora, los minutos cerrados y los tramos en un mismo programa o web. Los minutos se guardan con upsert: la app
 * reenvía un minuto cuando lo corrige (al descubrir una inactividad, marca hacia atrás los que ya había mandado). Los
 * tramos, sin pisar (si la respuesta se perdió y los reenvía, no se duplican).
 *
 * Contesta con la hora del servidor (la app corrige su reloj con ella) y los ajustes de esa persona (capturas, aviso de
 * inactividad): un cambio en el panel le llega en el minuto siguiente.
 */
export const dynamic = 'force-dynamic'

const TROZO = 500

export async function POST(req: Request) {
  const r = await equipoDeLaPeticion(req)
  if (r instanceof NextResponse) return r
  const { equipo, s } = r

  const cuerpo = await leerCuerpoConTope(req, 4 * 1024 * 1024)
  if (cuerpo instanceof NextResponse) return cuerpo
  let datos: Record<string, unknown>
  try {
    datos = JSON.parse(cuerpo.texto)
  } catch {
    return NextResponse.json({ error: 'Petición mal formada' }, { status: 400 })
  }

  const ahoraMs = Date.now()
  const minutos = minutosValidos(datos.minutos, ahoraMs)
  const usos = usosValidos(datos.usos, ahoraMs)

  for (let i = 0; i < minutos.length; i += TROZO) {
    const { error } = await s
      .from('tracker_minutos')
      .upsert(minutos.slice(i, i + TROZO).map((m) => ({ ...m, user_id: equipo.user_id, equipo_id: equipo.id })), { onConflict: 'user_id,minuto' })
    if (error) return faltaMigracion(error) ? respuestaSinMigracion() : NextResponse.json({ error: 'No se han podido guardar los minutos' }, { status: 500 })
  }
  for (let i = 0; i < usos.length; i += TROZO) {
    const { error } = await s
      .from('tracker_usos')
      .upsert(usos.slice(i, i + TROZO).map((u) => ({ ...u, user_id: equipo.user_id, equipo_id: equipo.id })), { onConflict: 'user_id,inicio', ignoreDuplicates: true })
    if (error) return faltaMigracion(error) ? respuestaSinMigracion() : NextResponse.json({ error: 'No se han podido guardar los programas' }, { status: 500 })
  }

  const estado = estadoValido(datos.estado)
  const ahora = (datos.ahora && typeof datos.ahora === 'object' ? datos.ahora : {}) as Record<string, unknown>
  const ahoraIso = new Date(ahoraMs).toISOString()
  await s
    .from('tracker_equipos')
    .update({
      ultimo_contacto_at: ahoraIso,
      estado,
      ...(estado !== equipo.estado ? { estado_desde: ahoraIso } : {}),
      app_ahora: estado === 'parado' ? null : texto(ahora.app, 120),
      titulo_ahora: estado === 'parado' ? null : texto(ahora.titulo, 300),
      dominio_ahora: estado === 'parado' ? null : dominioValido(ahora.dominio),
      version_app: texto(datos.version, 30),
      ip: ipDe(req),
    })
    .eq('id', equipo.id)

  return NextResponse.json({
    ok: true,
    ahora: ahoraIso,
    guardados: { minutos: minutos.length, usos: usos.length },
    ajustes: ajustesParaLaApp(await ajustesDe(s, equipo.user_id)),
  })
}

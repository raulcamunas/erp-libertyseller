import 'server-only'
import { NextResponse } from 'next/server'
import { motivoSinGestor, type AccionDelInforme } from './acciones'
import { excelDeAcciones } from './acciones-excel'
import { leerAcciones, nombreDelExcel, perfilesDelCliente } from './acciones-servidor'
import type { InformeCompleto } from './servidor'
import { periodoEnTexto } from './tipos'

/** La respuesta con el Excel de TODAS las acciones de publicidad del periodo de un informe (se calcula al pedirlo: el registro del pasado no cambia) */
export async function respuestaExcelDeAcciones(inf: InformeCompleto): Promise<NextResponse> {
  const { acciones } = await leerAcciones(await perfilesDelCliente(inf.amazonClientId), inf.desde, inf.hasta)
  const buf = excelDeAcciones({ cliente: inf.cliente, periodo: `Acciones aplicadas ${periodoEnTexto(inf.desde, inf.hasta)}`, acciones })
  return new NextResponse(Buffer.from(buf), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombreDelExcel(inf.cliente, inf.desde, inf.hasta)}"`,
      'Cache-Control': 'private, no-store',
    },
  })
}

/**
 * LAS MISMAS ACCIONES, EN JSON, para verlas una a una dentro del informe web (components/informes-cliente/AccionesUnaAUna.tsx): Raúl, 11 dic 2026,
 * «el Excel igual ni lo leen». Sin «quién» y con el motivo en palabras del cliente; la más reciente primero.
 */
export async function respuestaJsonDeAcciones(inf: InformeCompleto): Promise<NextResponse> {
  const { acciones } = await leerAcciones(await perfilesDelCliente(inf.amazonClientId), inf.desde, inf.hasta)
  const filas: AccionDelInforme[] = acciones
    .map((a) => ({ fecha: a.fecha, tipo: a.tipo, producto: a.producto, pais: a.pais, campana: a.campana, objeto: a.objeto, antes: a.antes, despues: a.despues, motivo: motivoSinGestor(a.motivo) }))
    .reverse()
  return NextResponse.json({ acciones: filas }, { headers: { 'Cache-Control': 'private, max-age=300' } })
}

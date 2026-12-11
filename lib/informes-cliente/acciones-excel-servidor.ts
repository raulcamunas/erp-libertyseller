import 'server-only'
import { NextResponse } from 'next/server'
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

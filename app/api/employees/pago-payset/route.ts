import { NextResponse, type NextRequest } from 'next/server'
import * as XLSX from 'xlsx'
import { getUserProfile } from '@/lib/supabase/get-user-profile'
import { createServiceClient } from '@/lib/supabase/service'
import type { DatosDePago } from '@/lib/empleados/datos-de-pago'
import { cuentaResumida } from '@/lib/empleados/datos-de-pago'
import { csvDePayset, filaDePayset, hojasDePayset, MAX_CONCEPTO, MONEDAS, PROPOSITOS, type FilaPayset } from '@/lib/empleados/payset'
import type { MonedaDePago } from '@/lib/empleados/datos-de-pago'

/**
 * EL FICHERO DE PAGO MASIVO DE PAYSET. SOLO ADMINISTRADORES (lleva las cuentas enteras: como «Datos de pago», ni los socios).
 *
 *   POST { periodo, concepto, proposito, cambio, personas: [{ employeeId, importe }], formato: 'vista' }
 *        → de cada persona, cómo saldría en Payset (la cuenta solo con sus 4 últimas cifras), en qué moneda (USD si su cuenta es de EE. UU., EUR si es
 *          europea), lo deducido (avisos) y lo que la deja fuera (problemas)
 *   POST { …, formato: 'xlsx' | 'csv', moneda: 'USD' | 'EUR' }
 *        → el fichero de esa cartera para subir en Payset, solo con las personas sin problemas que cobran en esa moneda
 *
 * «cambio»: euros por cada dólar (el del ERP, se puede tocar en la pantalla). Los importes llegan en dólares; a las cuentas en euros se les pasan.
 *
 * Los importes los manda la pantalla (son los mismos «A pagar» en dólares que se ven en Pagos a empleados). El ERP no paga nada: solo prepara el fichero.
 */
export const dynamic = 'force-dynamic'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface Peticion {
  periodo?: unknown
  concepto?: unknown
  proposito?: unknown
  cambio?: unknown
  moneda?: unknown
  personas?: unknown
  formato?: unknown
}

export async function POST(request: NextRequest) {
  const yo = await getUserProfile()
  if (!yo) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  if (yo.role !== 'admin') return NextResponse.json({ error: 'Solo administradores' }, { status: 403 })

  const c = (await request.json().catch(() => ({}))) as Peticion
  const periodo = typeof c.periodo === 'string' && /^\d{4}-\d{2}/.test(c.periodo) ? c.periodo.slice(0, 7) : null
  const formato = c.formato === 'xlsx' || c.formato === 'csv' ? c.formato : 'vista'
  const concepto = typeof c.concepto === 'string' ? c.concepto.slice(0, MAX_CONCEPTO * 2) : ''
  const proposito = typeof c.proposito === 'string' ? c.proposito : ''
  const moneda: MonedaDePago = MONEDAS.includes(c.moneda as MonedaDePago) ? (c.moneda as MonedaDePago) : 'USD'
  const cambio = Number(c.cambio)
  // Un cambio de dólares a euros con sentido (hoy ronda 0,85–0,95): uno mal escrito no puede convertir 360 $ en 3.200 €
  if (formato !== 'vista' && moneda === 'EUR' && !(cambio >= 0.5 && cambio <= 1.5)) return NextResponse.json({ error: 'El cambio a euros no cuadra: tiene que ser los euros por cada dólar (p. ej. 0,8889)' }, { status: 400 })
  if (!periodo) return NextResponse.json({ error: 'Falta el mes' }, { status: 400 })
  if (!PROPOSITOS.includes(proposito)) return NextResponse.json({ error: 'Ese propósito no está en la lista de Payset' }, { status: 400 })
  if (!Array.isArray(c.personas) || c.personas.length === 0 || c.personas.length > 100) return NextResponse.json({ error: 'No hay nadie a quien pagar' }, { status: 400 })
  const personas: Array<{ employeeId: string; importe: number }> = []
  for (const p of c.personas as Array<Record<string, unknown>>) {
    const importe = Number(p?.importe)
    if (typeof p?.employeeId !== 'string' || !UUID.test(p.employeeId) || !Number.isFinite(importe) || importe < 0 || importe > 1_000_000) {
      return NextResponse.json({ error: 'Hay una persona o un importe que no cuadra' }, { status: 400 })
    }
    personas.push({ employeeId: p.employeeId, importe: Math.round(importe * 100) / 100 })
  }

  const s = createServiceClient()
  const ids = personas.map((p) => p.employeeId)
  const [emps, detalles] = await Promise.all([
    s.from('employees').select('id, name').in('id', ids),
    s.from('employee_payment_details').select('employee_id, datos').in('employee_id', ids),
  ])
  if (emps.error || detalles.error) {
    console.error('Empleados · pago de Payset: no se han podido leer los datos', { codigo: (emps.error ?? detalles.error)?.code ?? null })
    return NextResponse.json({ error: 'No se han podido leer los datos de pago' }, { status: 500 })
  }
  const nombre = new Map(((emps.data ?? []) as Array<{ id: string; name: string }>).map((e) => [e.id, e.name]))
  const datos = new Map(((detalles.data ?? []) as Array<{ employee_id: string; datos: DatosDePago }>).map((d) => [d.employee_id, d.datos]))

  const revisadas = personas.map((p) => {
    const d = datos.get(p.employeeId) ?? null
    const r = filaDePayset({ nombre: nombre.get(p.employeeId) ?? '', importe: p.importe, datos: d }, { concepto, proposito, cambio: cambio > 0 ? cambio : undefined })
    return { ...p, nombre: nombre.get(p.employeeId) ?? '—', datos: d, ...r }
  })

  if (formato === 'vista') {
    return NextResponse.json({
      filas: revisadas.map((r) => ({
        employeeId: r.employeeId,
        nombre: r.nombre,
        importe: r.importe,
        moneda: r.moneda,
        // Lo que se ve en la pantalla: nunca la cuenta entera
        payset: r.fila
          ? {
              nombre: `${r.fila['First name']} ${r.fila['Last name']}`,
              cuenta: r.datos ? cuentaResumida(r.datos) : '',
              swift: r.fila['BIC/SWIFT'],
              banco: r.fila['Bank name'],
              paisBanco: r.fila['Bank country'],
              ciudad: r.fila['Beneficiary city'],
              pais: r.fila['Beneficiary country'],
            }
          : null,
        avisos: r.avisos,
        problemas: r.problemas,
      })),
    })
  }

  const filas = revisadas.filter((r) => r.moneda === moneda).map((r) => r.fila).filter((f): f is FilaPayset => f !== null)
  if (filas.length === 0) return NextResponse.json({ error: `Nadie está listo para el fichero en ${moneda}: revisa lo que falta en cada persona` }, { status: 422 })
  // Rastro sin datos bancarios: quién bajó el fichero, de qué mes y de cuántas personas
  console.info('Empleados · fichero de Payset', { por: yo.id, periodo, formato, moneda, personas: filas.length, cambio: moneda === 'EUR' ? cambio : null })

  const nombreFichero = `payset-pagos-${periodo}-${moneda.toLowerCase()}`
  if (formato === 'csv') {
    return new NextResponse(csvDePayset(filas), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${nombreFichero}.csv"`, 'Cache-Control': 'no-store' },
    })
  }
  const h = hojasDePayset(filas)
  const libro = XLSX.utils.book_new()
  const hoja = XLSX.utils.aoa_to_sheet(h.transacciones)
  // La cuenta y el SWIFT como texto, como en la plantilla (que Excel no se coma los ceros de delante ni los pase a notación científica)
  for (let fila = 1; fila < h.transacciones.length; fila++) {
    for (const col of [6, 7, 8]) {
      const celda = hoja[XLSX.utils.encode_cell({ r: fila, c: col })]
      if (celda) {
        celda.t = 's'
        celda.z = '@'
      }
    }
  }
  hoja['!cols'] = h.transacciones[0].map((t) => ({ wch: Math.max(12, String(t).length + 2) }))
  XLSX.utils.book_append_sheet(libro, hoja, 'Bulk Transactions')
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(h.data), 'Data')
  const buffer = XLSX.write(libro, { type: 'buffer', bookType: 'xlsx' }) as Buffer
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombreFichero}.xlsx"`,
      'Cache-Control': 'no-store',
    },
  })
}

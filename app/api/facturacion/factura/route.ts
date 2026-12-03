import { NextResponse, type NextRequest } from 'next/server'
import { exigirAdmin } from '@/lib/facturacion/acceso'
import { LARGO_MAXIMO_NUMERO, periodoDeFactura } from '@/lib/facturacion/logica'
import { registrar } from '@/lib/facturacion/registro'
import type { DetalleFactura, LineaFactura } from '@/lib/facturacion/tipos'
import { createServiceClient } from '@/lib/supabase/service'
import { errorComoRespuesta, tipoDeCambio, zoho, zohoTodo } from '@/lib/zoho/books'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

/**
 * LA FACTURA EN ZOHO: LEERLA, CREAR EL BORRADOR, CAMBIARLO Y BORRARLO.
 *
 * Crear no manda nada al cliente: nace en borrador y se envía aparte. Solo un
 * borrador se puede BORRAR desde aquí. Cambiar, también una enviada (desde el
 * 11 nov 2026): queda enviada y el cliente no recibe nada hasta reenviarla.
 */

const FECHA = /^\d{4}-\d{2}-\d{2}$/

const responderError = (error: unknown) => {
  const { mensaje, estado } = errorComoRespuesta(error)
  return NextResponse.json({ error: mensaje }, { status: estado })
}

function validar(cuerpo: { numero?: string; fecha?: string; vence?: string; lineas?: LineaFactura[] }): string | null {
  if (!cuerpo.numero?.trim()) return 'Falta el número de factura'
  if (cuerpo.numero.trim().length > LARGO_MAXIMO_NUMERO) return `El número de factura tiene ${cuerpo.numero.trim().length} caracteres y Zoho admite ${LARGO_MAXIMO_NUMERO} como mucho: acórtalo`
  if (!cuerpo.fecha || !FECHA.test(cuerpo.fecha)) return 'Falta la fecha de la factura'
  if (!cuerpo.vence || !FECHA.test(cuerpo.vence)) return 'Falta el vencimiento'
  if (cuerpo.vence < cuerpo.fecha) return 'El vencimiento no puede ser anterior a la fecha de la factura'
  if (!Array.isArray(cuerpo.lineas) || cuerpo.lineas.length === 0) return 'La factura no tiene líneas'
  for (const l of cuerpo.lineas) {
    if (!l.descripcion?.trim()) return 'Hay una línea sin concepto'
    if (!(Number(l.importe) > 0)) return `La línea «${l.descripcion}» no tiene un importe válido`
  }
  return null
}

/** Lo que se le manda a Zoho al crear o editar. Sin nota: no se quiere en la factura ni en el correo */
async function cuerpoParaZoho(contactoId: string, c: { numero?: string; fecha?: string; vence?: string; lineas?: LineaFactura[] }) {
  const [{ contact }, { currencies }] = await Promise.all([
    zoho<{ contact?: { currency_id?: string; currency_code?: string } }>(`contacts/${encodeURIComponent(contactoId)}`),
    zoho<{ currencies?: { currency_code: string; is_base_currency?: boolean }[] }>('settings/currencies'),
  ])
  const base = currencies?.find((m) => m.is_base_currency)?.currency_code
  const extranjera = contact?.currency_id && contact.currency_code !== base
  return {
    customer_id: contactoId,
    invoice_number: c.numero!.trim(),
    date: c.fecha,
    due_date: c.vence,
    notes: '',
    terms: '',
    ...(extranjera ? { exchange_rate: await tipoDeCambio(contact.currency_id!, c.fecha!) } : {}),
    line_items: c.lineas!.map((l) => ({
      description: l.descripcion.trim(),
      rate: Math.round(Number(l.importe) * 100) / 100,
      quantity: 1,
    })),
  }
}

type FacturaCompleta = {
  invoice_id: string
  invoice_number: string
  customer_id: string
  customer_name?: string
  date: string
  due_date?: string
  total: number
  balance: number
  currency_code: string
  status: string
  template_id?: string
  line_items?: { description?: string; name?: string; rate?: number; quantity?: number; item_total?: number }[]
}

export async function GET(request: NextRequest) {
  const permiso = await exigirAdmin()
  if (!permiso.ok) return NextResponse.json({ error: permiso.mensaje }, { status: permiso.estado })

  const id = request.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta la factura' }, { status: 400 })

  try {
    const { invoice: f } = await zoho<{ invoice: FacturaCompleta }>(`invoices/${encodeURIComponent(id)}`)
    const detalle: DetalleFactura = {
      id: f.invoice_id,
      numero: f.invoice_number,
      fecha: f.date,
      vence: f.due_date || null,
      total: Number(f.total ?? 0),
      saldo: Number(f.balance ?? 0),
      moneda: f.currency_code,
      estadoZoho: f.status,
      contactoId: f.customer_id,
      plantillaPdfId: f.template_id || null,
      lineas: (f.line_items ?? []).map((l) => ({
        descripcion: l.description || l.name || '',
        importe: Number(l.item_total ?? (l.rate ?? 0) * (l.quantity ?? 1)),
      })),
    }
    return NextResponse.json({ factura: detalle })
  } catch (error) {
    return responderError(error)
  }
}

export async function POST(request: NextRequest) {
  const permiso = await exigirAdmin()
  if (!permiso.ok) return NextResponse.json({ error: permiso.mensaje }, { status: permiso.estado })

  const cuerpo = (await request.json().catch(() => ({}))) as {
    treasuryClientId?: string | null
    contactoId?: string
    period?: string
    numero?: string
    fecha?: string
    vence?: string
    lineas?: LineaFactura[]
    /** Crear otra aunque ese mes ya tenga factura: un cargo aparte */
    otraDelMes?: boolean
    /** Es la factura de un subencargo (migración 328): va aparte de la del mes y queda atada a él */
    subencargoId?: string | null
  }
  if (!cuerpo.contactoId) return NextResponse.json({ error: 'Falta elegir el cliente de Zoho' }, { status: 400 })
  if (!cuerpo.period || !/^\d{4}-\d{2}-01$/.test(cuerpo.period)) {
    return NextResponse.json({ error: 'Falta el mes' }, { status: 400 })
  }
  const invalido = validar(cuerpo)
  if (invalido) return NextResponse.json({ error: invalido }, { status: 400 })

  try {
    // Dos facturas del mismo mes son un problema contable de verdad: se pregunta antes
    if (!cuerpo.otraDelMes && !cuerpo.subencargoId) {
      const suyas = await zohoTodo<{ invoice_number: string; date: string; status: string }>('invoices', 'invoices', {
        customer_id: cuerpo.contactoId,
      })
      const repetida = suyas.find((f) => f.status !== 'void' && periodoDeFactura(f.invoice_number, f.date) === cuerpo.period)
      if (repetida) {
        return NextResponse.json({ error: `Ese cliente ya tiene «${repetida.invoice_number}» este mes.`, repetida: true }, { status: 409 })
      }
    }

    /**
     * LA MONEDA DE TESORERÍA Y LA DEL CLIENTE DE ZOHO TIENEN QUE SER LA MISMA (migración 374). Zoho factura en la moneda del contacto y pone
     * los importes tal cual: 116,59 de una comisión en dólares saldrían como 116,59 € en un contacto en euros, sin ningún error.
     */
    if (cuerpo.treasuryClientId) {
      const [{ data: tc }, { contact }] = await Promise.all([
        createServiceClient().from('treasury_clients').select('*').eq('id', cuerpo.treasuryClientId).maybeSingle(),
        zoho<{ contact?: { currency_code?: string } }>(`contacts/${encodeURIComponent(cuerpo.contactoId)}`),
      ])
      const enTesoreria = (tc as { currency?: string | null } | null)?.currency === 'USD' ? 'USD' : 'EUR'
      const enZoho = contact?.currency_code
      if (enZoho && enZoho !== enTesoreria && (enTesoreria === 'USD' || enZoho === 'USD')) {
        return NextResponse.json(
          { error: `En Tesorería se factura en ${enTesoreria} y el cliente de Zoho está en ${enZoho}. Pon el cliente de Zoho en ${enTesoreria} (o crea uno nuevo en esa moneda) y vuelve a intentarlo.` },
          { status: 400 }
        )
      }
    }

    const { invoice } = await zoho<{ invoice: FacturaCompleta }>('invoices', {
      metodo: 'POST',
      query: { ignore_auto_number_generation: 'true' },
      cuerpo: await cuerpoParaZoho(cuerpo.contactoId, cuerpo),
    })

    if (cuerpo.subencargoId) {
      const { error } = await createServiceClient()
        .from('treasury_extras')
        .update({ zoho_invoice_id: invoice.invoice_id, invoice_sent: false, paid: false })
        .eq('id', cuerpo.subencargoId)
      if (error) console.error('La factura del subencargo se creó, pero no se ha podido atar:', error.message)
    }

    // La pareja deducida por el nombre queda guardada en cuanto se usa de verdad
    if (cuerpo.treasuryClientId) {
      await createServiceClient()
        .from('treasury_clients')
        .update({ zoho_contact_id: cuerpo.contactoId })
        .eq('id', cuerpo.treasuryClientId)
        .is('zoho_contact_id', null)
    }

    await registrar(permiso, {
      tipo: 'borrador',
      zohoId: invoice.invoice_id,
      numero: invoice.invoice_number,
      cliente: invoice.customer_name,
      treasuryClientId: cuerpo.treasuryClientId,
      period: cuerpo.period,
      importe: Number(invoice.total),
      moneda: invoice.currency_code,
      detalle: { lineas: cuerpo.lineas },
    })
    return NextResponse.json({ ok: true, id: invoice.invoice_id, numero: invoice.invoice_number })
  } catch (error) {
    return responderError(error)
  }
}

export async function PUT(request: NextRequest) {
  const permiso = await exigirAdmin()
  if (!permiso.ok) return NextResponse.json({ error: permiso.mensaje }, { status: permiso.estado })

  const cuerpo = (await request.json().catch(() => ({}))) as {
    id?: string
    treasuryClientId?: string | null
    period?: string
    numero?: string
    fecha?: string
    vence?: string
    lineas?: LineaFactura[]
  }
  if (!cuerpo.id) return NextResponse.json({ error: 'Falta la factura' }, { status: 400 })
  const invalido = validar(cuerpo)
  if (invalido) return NextResponse.json({ error: invalido }, { status: 400 })

  try {
    const ruta = `invoices/${encodeURIComponent(cuerpo.id)}`
    const { invoice: actual } = await zoho<{ invoice: FacturaCompleta }>(ruta)

    /**
     * UNA FACTURA ENVIADA TAMBIÉN SE CORRIGE (11 nov 2026, lo pidió Raúl: «a veces hay errores»).
     *
     * Zoho deja editar una factura enviada y la deja enviada; el cliente no recibe nada hasta que se le vuelve a mandar desde
     * el paso 2. Dos límites: una anulada no se toca, y el total nuevo no puede quedar por debajo de lo ya cobrado (eso
     * sería un abono, que se hace en Zoho). En el registro queda cómo estaba antes, para saber qué se cambió.
     */
    if (actual.status === 'void') {
      return NextResponse.json({ error: 'Esta factura está anulada: no se puede cambiar.' }, { status: 409 })
    }
    const enviada = actual.status !== 'draft'
    const cobrado = Math.round((Number(actual.total ?? 0) - Number(actual.balance ?? 0)) * 100) / 100
    const totalNuevo = Math.round(cuerpo.lineas!.reduce((s, l) => s + Number(l.importe), 0) * 100) / 100
    if (cobrado > 0 && totalNuevo < cobrado) {
      return NextResponse.json(
        { error: `Ya hay ${cobrado} ${actual.currency_code} cobrados de esta factura y el total nuevo (${totalNuevo}) es menor. Eso es un abono: se hace en Zoho.` },
        { status: 409 }
      )
    }

    const { invoice } = await zoho<{ invoice: FacturaCompleta }>(ruta, {
      metodo: 'PUT',
      query: { ignore_auto_number_generation: 'true' },
      cuerpo: await cuerpoParaZoho(actual.customer_id, cuerpo),
    })
    // Sin migración: el tipo es el mismo y `detalle.enviada` dice que era una factura que el cliente ya tenía
    await registrar(permiso, {
      tipo: 'borrador_editado',
      zohoId: invoice.invoice_id,
      numero: invoice.invoice_number,
      cliente: invoice.customer_name,
      treasuryClientId: cuerpo.treasuryClientId,
      period: cuerpo.period,
      importe: Number(invoice.total),
      moneda: invoice.currency_code,
      detalle: {
        lineas: cuerpo.lineas,
        ...(enviada
          ? {
              enviada: true,
              estado: actual.status,
              antes: {
                numero: actual.invoice_number,
                fecha: actual.date,
                vence: actual.due_date ?? null,
                total: Number(actual.total ?? 0),
                lineas: (actual.line_items ?? []).map((l) => ({
                  descripcion: l.description || l.name || '',
                  importe: Number(l.item_total ?? (l.rate ?? 0) * (l.quantity ?? 1)),
                })),
              },
            }
          : {}),
      },
    })

    // El reflejo que frena a Comisiones y mira el tablero, con el total nuevo ya (si no, hasta que se abra el tablero)
    if (enviada) {
      const { error } = await createServiceClient()
        .from('invoices')
        .update({ invoice_number: invoice.invoice_number, total: Number(invoice.total), subtotal: Number(invoice.total), issue_date: invoice.date, due_date: invoice.due_date || invoice.date })
        .eq('zoho_invoice_id', invoice.invoice_id)
      if (error) console.error(`Reflejo de ${invoice.invoice_number} tras corregirla:`, error.message)
    }
    return NextResponse.json({ ok: true, id: invoice.invoice_id, numero: invoice.invoice_number })
  } catch (error) {
    return responderError(error)
  }
}

/** Cambiar la plantilla del PDF */
export async function PATCH(request: NextRequest) {
  const permiso = await exigirAdmin()
  if (!permiso.ok) return NextResponse.json({ error: permiso.mensaje }, { status: permiso.estado })

  const cuerpo = (await request.json().catch(() => ({}))) as { id?: string; plantillaPdfId?: string }
  if (!cuerpo.id || !cuerpo.plantillaPdfId) return NextResponse.json({ error: 'Falta la factura o la plantilla' }, { status: 400 })

  try {
    await zoho(`invoices/${encodeURIComponent(cuerpo.id)}/templates/${encodeURIComponent(cuerpo.plantillaPdfId)}`, { metodo: 'PUT' })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return responderError(error)
  }
}

export async function DELETE(request: NextRequest) {
  const permiso = await exigirAdmin()
  if (!permiso.ok) return NextResponse.json({ error: permiso.mensaje }, { status: permiso.estado })

  const id = request.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta la factura' }, { status: 400 })

  try {
    const ruta = `invoices/${encodeURIComponent(id)}`
    const { invoice } = await zoho<{ invoice: FacturaCompleta }>(ruta)
    // Una factura ya enviada no se borra: se ANULA. Sale de «por cobrar» y de las cuentas, pero el número queda en Zoho como anulado (la
    // numeración sin huecos es lo que pide cualquier auditoría) y se puede volver a facturar ese mes.
    if (invoice.status !== 'draft' && request.nextUrl.searchParams.get('modo') === 'anular') {
      if (invoice.status === 'void') return NextResponse.json({ error: 'Esta factura ya está anulada.' }, { status: 409 })
      if (invoice.status === 'paid' || Number(invoice.balance ?? invoice.total) < Number(invoice.total) - 0.005) {
        return NextResponse.json({ error: 'Esta factura tiene cobros apuntados. Quita antes el cobro en Zoho (o déjala como está).' }, { status: 409 })
      }
      await zoho(`${ruta}/status/void`, { metodo: 'POST' })
      const service = createServiceClient()
      const { data: reflejo } = await service.from('invoices').select('treasury_client_id, period').eq('zoho_invoice_id', id).maybeSingle()
      await service.from('invoices').update({ status: 'cancelled' }).eq('zoho_invoice_id', id)
      // El mes vuelve a «sin factura»: si se hace otra, la sincronización lo marca otra vez
      const r = reflejo as { treasury_client_id?: string | null; period?: string | null } | null
      if (r?.treasury_client_id && r.period) await service.from('treasury_client_months').update({ invoice_sent: false }).eq('client_id', r.treasury_client_id).eq('period', r.period)
      await registrar(permiso, {
        tipo: 'borrador_borrado',
        zohoId: id,
        numero: invoice.invoice_number,
        cliente: invoice.customer_name,
        importe: Number(invoice.total),
        moneda: invoice.currency_code,
        detalle: { anulada: true, estadoAntes: invoice.status },
      })
      return NextResponse.json({ ok: true, anulada: true })
    }
    if (invoice.status !== 'draft') {
      return NextResponse.json({ error: 'Solo se puede borrar un borrador. Una factura enviada se anula.' }, { status: 409 })
    }
    await zoho(ruta, { metodo: 'DELETE' })
    await createServiceClient().from('invoices').delete().eq('zoho_invoice_id', id)
    await registrar(permiso, {
      tipo: 'borrador_borrado',
      zohoId: id,
      numero: invoice.invoice_number,
      cliente: invoice.customer_name,
      importe: Number(invoice.total),
      moneda: invoice.currency_code,
    })
    return NextResponse.json({ ok: true })
  } catch (error) {
    return responderError(error)
  }
}

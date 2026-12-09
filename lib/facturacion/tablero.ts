import { GRUPOS_DE_CLIENTES } from '@/lib/comisiones-puente/tipos'
import { createServiceClient } from '@/lib/supabase/service'
import { recordatoriosDe } from './recordatorios'
import { festivosNacionales } from '@/lib/festivos/festivos'
import { errorComoRespuesta, zohoConfigurado, zohoTodo } from '@/lib/zoho/books'
import {
  avisosDeFila,
  claveDeContacto,
  diasLaborablesDeRetraso,
  primerDiaParaRecordar,
  tocaRecordar,
  emparejarContacto,
  estadoDesdeZoho,
  estadoParaElReflejo,
  etiquetaDeNumero,
  mesDelPeriodo,
  numeroDeSubencargo,
  numeroPropuesto,
  periodoDeFactura,
  importeDeInformes,
} from './logica'
import type { ContactoZoho, FacturaZoho, FilaFacturacion, InformeDeComision, Tablero } from './tipos'
import { quitadosEn } from '@/lib/types/treasury'

export interface ContactoCrudo {
  contact_id: string
  contact_name?: string
  company_name?: string
  email?: string
}

export interface FacturaCruda {
  invoice_id: string
  invoice_number: string
  customer_id: string
  customer_name: string
  date: string
  due_date?: string
  total: number
  balance: number
  currency_code: string
  status: string
}

export function facturaDesdeZoho(f: FacturaCruda): FacturaZoho {
  return {
    id: f.invoice_id,
    numero: f.invoice_number,
    fecha: f.date,
    vence: f.due_date || null,
    total: Number(f.total ?? 0),
    saldo: Number(f.balance ?? 0),
    moneda: f.currency_code,
    estadoZoho: f.status,
  }
}

/** Una fila de treasury_extras (migración 328) */
type FilaSubencargo = { id: string; client_id: string; concept: string; amount: number; zoho_invoice_id: string | null; invoice_sent: boolean; paid: boolean }

type FilaCliente = { id: string; name: string; email?: string | null; email_alt?: string | null; zoho_contact_id?: string | null }

function sumarMeses(period: string, salto: number): string {
  const [a, m] = period.split('-').map(Number)
  const d = new Date(Date.UTC(a, m - 1 + salto, 1))
  return d.toISOString().slice(0, 10)
}

/** La dirección pública del ERP, para el enlace del informe que ve el cliente */
export function baseDelSitio(): string {
  const url = process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || 'https://app.libertyseller.com'
  return url.replace(/\/+$/, '')
}

/**
 * EL MES ENTERO: TESORERÍA + ZOHO + LOS INFORMES DE COMISIÓN.
 *
 * Zoho se lee en directo y no se copia: la factura puede cambiar allí, y una
 * copia que no se entera enseñaría una factura que ya no existe. Lo único que se
 * escribe aquí es el reflejo que necesitan Comisiones y Tesorería.
 */
export async function cargarTablero(period: string, leido?: { contactos: ContactoCrudo[]; facturas: FacturaCruda[] }): Promise<Tablero> {
  const service = createServiceClient()

  let contactos: ContactoCrudo[] = []
  let facturas: FacturaCruda[] = []
  let errorZoho: string | null = null

  if (leido) {
    // Ya leído de Zoho para varios meses de una vez (sincronizarConZoho): se ahorran las dos llamadas
    contactos = leido.contactos
    facturas = leido.facturas
  } else if (!zohoConfigurado()) {
    errorZoho = 'Faltan las claves de Zoho en el servidor (ZOHO_CLIENT_ID, ZOHO_CLIENT_SECRET, ZOHO_REFRESH_TOKEN y ZOHO_ORGANIZATION_ID).'
  } else {
    try {
      // Dos meses atrás por la etiqueta del número; dos adelante porque una factura se puede emitir más tarde del mes que cobra
      ;[contactos, facturas] = await Promise.all([
        zohoTodo<ContactoCrudo>('contacts', 'contacts', { contact_type: 'customer' }),
        zohoTodo<FacturaCruda>('invoices', 'invoices', {
          date_start: sumarMeses(period, -2),
          date_end: sumarMeses(period, 3),
          sort_column: 'date',
          sort_order: 'D',
        }),
      ])
    } catch (e) {
      errorZoho = errorComoRespuesta(e).mensaje
    }
  }
  const zohoOk = errorZoho === null

  const [conPareja, mesesRes, informesRes] = await Promise.all([
    service
      .from('treasury_clients')
      .select('id, name, email, email_alt, position, zoho_contact_id')
      .eq('is_active', true)
      .order('position', { ascending: true, nullsFirst: false }),
    service.from('treasury_client_months').select('client_id, fee, commission, paid, invoice_sent').eq('period', period),
    service
      .from('commission_reports')
      .select('slug, comision:data->summary->totalCommission, clients:clients(name, treasury_client_id)')
      .eq('period', mesDelPeriodo(period))
      .not('slug', 'is', null),
  ])

  /**
   * LOS CLIENTES QUE SE FACTURAN JUNTOS (Tapas Party y Poker Shop). Solo la cuenta principal está enlazada con Tesorería, así
   * que el informe de la otra hay que encontrarlo por el grupo. Se lee aparte porque la principal puede no tener informe aún.
   */
  const { data: principales } = await service
    .from('clients')
    .select('name, treasury_client_id')
    .in('name', GRUPOS_DE_CLIENTES.map((g) => g.principal.nombre))
  const conEspacios = (etiqueta: string) => etiqueta.replace(/([a-z])([A-Z])/g, '$1 $2')
  const grupos = GRUPOS_DE_CLIENTES.map((g) => ({
    treasuryClientId: ((principales ?? []) as { name: string; treasury_client_id: string | null }[]).find((c) => c.name === g.principal.nombre)?.treasury_client_id ?? null,
    cuentas: [g.principal, ...g.otros].map((m) => ({ cliente: m.nombre, nombre: conEspacios(m.etiqueta) })),
  }))
  const cuentaDe = (cliente: string | undefined) => {
    for (const grupo of grupos) {
      const cuenta = grupo.cuentas.find((c) => c.cliente === cliente)
      if (cuenta) return { grupo, cuenta }
    }
    return null
  }

  let clientes = conPareja.data as FilaCliente[] | null
  const faltaMigracion = Boolean(conPareja.error)
  if (!clientes) {
    const { data } = await service
      .from('treasury_clients')
      .select('id, name, email, email_alt, position')
      .eq('is_active', true)
      .order('position', { ascending: true, nullsFirst: false })
    clientes = (data as FilaCliente[] | null) ?? []
  }

  /**
   * Los quitados de este mes en Tesorería (migración 373) tampoco se facturan: con la misma regla, la última fila hasta
   * este mes manda. `*` para que antes de lanzar la migración no falle (sin la columna, nadie está quitado).
   */
  const historial = await service.from('treasury_client_months').select('*').lte('period', period)
  const quitados = quitadosEn(
    (historial.data ?? []) as { client_id: string; period: string; fee: number | null; commission: number | null; quitado?: boolean }[],
    period
  )
  clientes = clientes.filter((c) => !quitados.has(c.id))

  /** La moneda de cada uno (migración 374). `*` para que antes de lanzarla no falle: sin la columna, todos en EUR */
  const monedas = await service.from('treasury_clients').select('*')
  const monedaDe = new Map(((monedas.data ?? []) as { id: string; currency?: string | null }[]).map((t) => [t.id, t.currency === 'USD' ? 'USD' : 'EUR']))

  /** Los subencargos del mes (migración 328). Sin la tabla, ninguno: el tablero sale como antes */
  const subencargosRes = await service
    .from('treasury_extras')
    .select('id, client_id, concept, amount, zoho_invoice_id, invoice_sent, paid')
    .eq('period', period)
    .order('created_at', { ascending: true })
  const subencargos = (subencargosRes.error ? [] : (subencargosRes.data ?? [])) as FilaSubencargo[]
  /** Las facturas que son de un subencargo: no cuentan como «la del mes» de su cliente */
  const deSubencargo = new Set(subencargos.map((x) => x.zoho_invoice_id).filter((x): x is string => Boolean(x)))

  const meses = new Map(
    ((mesesRes.data ?? []) as { client_id: string; fee: number | null; commission: number | null; paid: boolean; invoice_sent: boolean }[]).map(
      (m) => [m.client_id, m]
    )
  )

  const informes = (informesRes.data ?? []) as unknown as {
    slug: string
    comision: number | null
    clients: { name?: string; treasury_client_id?: string | null } | null
  }[]
  const informesDe = (id: string, nombre: string): InformeDeComision[] =>
    informes
      .filter((r) => {
        const deGrupo = cuentaDe(r.clients?.name)
        if (deGrupo) return deGrupo.grupo.treasuryClientId === id
        return r.clients?.treasury_client_id === id || (!r.clients?.treasury_client_id && claveDeContacto(r.clients?.name ?? '') === claveDeContacto(nombre))
      })
      .map((r) => {
        const deGrupo = cuentaDe(r.clients?.name)
        return {
          nombre: deGrupo?.cuenta.nombre ?? r.clients?.name ?? r.slug,
          url: `${baseDelSitio()}/report/commissions/${r.slug}`,
          importe: typeof r.comision === 'number' ? r.comision : null,
          cuenta: Boolean(deGrupo),
        }
      })
      // La cuenta principal primero, que es como van las líneas en la factura
      .sort((a, b) => {
        const orden = (i: InformeDeComision) => grupos.flatMap((g) => g.cuentas).findIndex((c) => c.nombre === i.nombre)
        return orden(a) - orden(b)
      })

  const delMes = facturas.filter((f) => f.status !== 'void' && periodoDeFactura(f.invoice_number, f.date) === period)

  const contactoPorId = new Map(contactos.map((c) => [c.contact_id, c]))
  const yaGuardados = new Set(clientes.map((c) => c.zoho_contact_id).filter(Boolean))
  const libres = contactos.filter((c) => !yaGuardados.has(c.contact_id))
  const usados = new Set<string>()

  const montarFila = (args: {
    treasuryClientId: string | null
    nombre: string
    contacto: ContactoCrudo | null
    parejaDeducida: boolean
    correosTesoreria: string[]
    subencargo?: FilaSubencargo
  }): FilaFacturacion => {
    const { contacto, subencargo } = args
    const mes = args.treasuryClientId && !subencargo ? meses.get(args.treasuryClientId) : undefined
    const fee = mes?.fee != null ? Number(mes.fee) : null
    const comision = mes?.commission != null ? Number(mes.commission) : null
    const totalTesoreria = subencargo ? Math.round(Number(subencargo.amount) * 100) / 100 : Math.round(((fee ?? 0) + (comision ?? 0)) * 100) / 100
    const cobradoEnTesoreria = subencargo ? Boolean(subencargo.paid) : Boolean(mes?.paid)

    // La del subencargo es la que tiene atada (de cualquier mes: se puede emitir más tarde); la del mes, una que no sea de ninguno
    const suyas = subencargo
      ? facturas.filter((f) => f.status !== 'void' && f.invoice_id === subencargo.zoho_invoice_id)
      : contacto
        ? delMes.filter((f) => f.customer_id === contacto.contact_id && !deSubencargo.has(f.invoice_id))
        : []
    const crudo = suyas[0] ?? null
    const factura = crudo ? facturaDesdeZoho(crudo) : null
    const estado = factura ? estadoDesdeZoho(factura.estadoZoho) : totalTesoreria > 0 ? 'por_crear' : 'sin_importes'

    const etiqueta =
      facturas
        .filter((f) => contacto && f.customer_id === contacto.contact_id && !deSubencargo.has(f.invoice_id))
        .map((f) => etiquetaDeNumero(f.invoice_number))
        .find(Boolean) || args.nombre
    const informesDeFila = args.treasuryClientId && !subencargo ? informesDe(args.treasuryClientId, args.nombre) : []
    const contactoTieneCorreo = Boolean(contacto?.email)

    return {
      treasuryClientId: args.treasuryClientId,
      nombre: args.nombre,
      contactoId: contacto?.contact_id ?? null,
      contactoNombre: contacto?.contact_name ?? null,
      contactoTieneCorreo,
      correosTesoreria: args.correosTesoreria,
      parejaDeducida: args.parejaDeducida,
      fee,
      comision,
      monedaTesoreria: (args.treasuryClientId && monedaDe.get(args.treasuryClientId)) || 'EUR',
      totalTesoreria,
      cobradoEnTesoreria,
      estado,
      factura,
      otrasFacturas: Math.max(0, suyas.length - 1),
      numeroPropuesto: subencargo ? numeroDeSubencargo(etiqueta, subencargo.concept, period) : numeroPropuesto(etiqueta, period),
      subencargo: subencargo ? { id: subencargo.id, concepto: subencargo.concept, importe: totalTesoreria } : null,
      informes: informesDeFila,
      avisos: zohoOk
        ? avisosDeFila({
            totalTesoreria,
            cobradoEnTesoreria,
            estadoZoho: factura?.estadoZoho ?? null,
            totalZoho: factura?.total ?? null,
            moneda: factura?.moneda ?? null,
            comision,
            hayInformes: informesDeFila.length > 0,
            importeInformes: importeDeInformes(informesDeFila),
            cuentasSinInforme: grupos
              .filter((g) => g.treasuryClientId && g.treasuryClientId === args.treasuryClientId)
              .flatMap((g) => g.cuentas.map((c) => c.nombre))
              .filter((c) => !informesDeFila.some((i) => i.nombre === c)),
            contactoTieneCorreo: contactoTieneCorreo || args.correosTesoreria.length > 0,
            hayContacto: Boolean(contacto) && estado !== 'sin_importes',
          })
        : [],
    }
  }

  const filas: FilaFacturacion[] = clientes.flatMap((c) => {
    const guardado = c.zoho_contact_id ? (contactoPorId.get(c.zoho_contact_id) ?? null) : null
    const deducido = guardado ? null : emparejarContacto(c.name, libres.filter((l) => !usados.has(l.contact_id)))
    const contacto = guardado ?? deducido
    if (contacto) usados.add(contacto.contact_id)
    const base = {
      treasuryClientId: c.id,
      nombre: c.name,
      contacto,
      parejaDeducida: Boolean(deducido),
      correosTesoreria: [c.email, c.email_alt].map((x) => x?.trim() ?? '').filter(Boolean),
    }
    // La fila del mes y, debajo, una por subencargo: cada uno es su propia factura
    return [montarFila(base), ...subencargos.filter((x) => x.client_id === c.id).map((x) => montarFila({ ...base, subencargo: x }))]
  })

  // Facturas de este mes de contactos que no están en Tesorería: existen, y se pueden enviar y cobrar igual
  for (const f of delMes) {
    if (usados.has(f.customer_id) || deSubencargo.has(f.invoice_id)) continue
    usados.add(f.customer_id)
    filas.push(
      montarFila({
        treasuryClientId: null,
        nombre: f.customer_name,
        contacto: contactoPorId.get(f.customer_id) ?? { contact_id: f.customer_id, contact_name: f.customer_name },
        parejaDeducida: false,
        correosTesoreria: [],
      })
    )
  }

  if (zohoOk && !faltaMigracion) await actualizarReflejo(period, filas, delMes, meses, subencargos)

  // «Recordar» en las que quedan por cobrar: desde cuándo se puede (3 días laborables tras emitirla) y los recordatorios ya mandados. Aquí y no
  // en el navegador: el calendario de fiestas pesa
  const porCobrar = filas.map((f) => f.factura).filter((f): f is FacturaZoho => f != null && f.saldo > 0.005)
  if (porCobrar.length > 0) {
    const recordadas = await recordatoriosDe(porCobrar.map((f) => f.id)).catch(() => new Map<string, { ultimo: string; cuantos: number }>())
    const festivos = festivosNacionales()
    const hoy = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' })
    for (const fila of filas) {
      const f = fila.factura
      if (!f || !(f.saldo > 0.005)) continue
      const r = recordadas.get(f.id)
      const diasLaborables = diasLaborablesDeRetraso(f.vence, hoy, festivos)
      fila.recordar = {
        desde: f.fecha ? primerDiaParaRecordar(f.fecha, festivos) : null,
        diasLaborables,
        toca: tocaRecordar({ diasLaborables, ultimoRecordatorio: r?.ultimo ?? null, hoy, festivos }),
        ultimo: r?.ultimo ?? null,
        cuantos: r?.cuantos ?? 0,
      }
    }
  }

  const contactosLista: ContactoZoho[] = contactos
    .map((c) => ({ id: c.contact_id, nombre: c.contact_name ?? c.company_name ?? c.contact_id }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

  return {
    filas,
    contactos: contactosLista,
    zohoOk,
    errorZoho,
    faltaMigracion,
  }
}

/**
 * LO QUE ZOHO DICE, PASADO A LO QUE MIRAN LOS DEMÁS MÓDULOS.
 *
 * `invoices` es lo que frena a Comisiones para no tocar un mes facturado, y la
 * casilla de Tesorería es lo que se mira a diario. Solo se escribe lo que ha
 * cambiado, y en Tesorería solo hacia delante: si allí dice «cobrado» y en Zoho
 * no, eso es un aviso para una persona, no algo que se borre solo.
 *
 * Un fallo aquí no tumba la pantalla: el tablero sale igual de lo leído en directo.
 */
async function actualizarReflejo(
  period: string,
  filas: FilaFacturacion[],
  delMes: FacturaCruda[],
  meses: Map<string, { paid: boolean; invoice_sent: boolean }>,
  subencargos: FilaSubencargo[] = []
): Promise<void> {
  try {
    const service = createServiceClient()
    const { data: previos } = await service
      .from('invoices')
      .select('id, zoho_invoice_id, status, total, invoice_number')
      .eq('period', period)
      .not('zoho_invoice_id', 'is', null)
    const porZoho = new Map(((previos ?? []) as { id: string; zoho_invoice_id: string; status: string; total: number; invoice_number: string }[]).map((p) => [p.zoho_invoice_id, p]))

    for (const fila of filas) {
      const f = fila.factura
      if (!f || !fila.treasuryClientId) continue
      // Un subencargo no va a `invoices` (es lo que frena a Comisiones, y su índice es uno por cliente y mes) ni marca el
      // mes: marca el subencargo, y solo hacia delante, como el mes
      if (fila.subencargo) {
        const x = subencargos.find((s) => s.id === fila.subencargo!.id)
        if (!x) continue
        const cambios: { invoice_sent?: boolean; paid?: boolean } = {}
        if (f.estadoZoho !== 'draft' && !x.invoice_sent) cambios.invoice_sent = true
        if (f.estadoZoho === 'paid' && !x.paid) cambios.paid = true
        if (Object.keys(cambios).length > 0) await service.from('treasury_extras').update(cambios).eq('id', x.id)
        continue
      }
      const status = estadoParaElReflejo(f.estadoZoho)
      const previo = porZoho.get(f.id)
      if (!previo || previo.status !== status || Number(previo.total) !== f.total || previo.invoice_number !== f.numero) {
        const { error } = await service.from('invoices').upsert(
          {
            zoho_invoice_id: f.id,
            treasury_client_id: fila.treasuryClientId,
            client_name: fila.nombre,
            invoice_number: f.numero,
            issue_date: f.fecha,
            due_date: f.vence ?? f.fecha,
            status,
            period,
            subtotal: f.total,
            vat_rate: 0,
            vat_amount: 0,
            total: f.total,
            currency: f.moneda,
          },
          { onConflict: 'zoho_invoice_id' }
        )
        if (error) console.error(`Reflejo de ${f.numero}:`, error.message)
      }

      const mes = meses.get(fila.treasuryClientId)
      if (mes) {
        const cambios: { invoice_sent?: boolean; paid?: boolean } = {}
        if (f.estadoZoho !== 'draft' && !mes.invoice_sent) cambios.invoice_sent = true
        if (f.estadoZoho === 'paid' && !mes.paid) cambios.paid = true
        if (Object.keys(cambios).length > 0) {
          await service.from('treasury_client_months').update(cambios).eq('client_id', fila.treasuryClientId).eq('period', period)
        }
      }
    }

    // Lo que se ha borrado o anulado en Zoho deja de frenar a Comisiones
    const vivas = new Set(delMes.map((f) => f.invoice_id))
    const muertas = [...porZoho.values()].filter((p) => !vivas.has(p.zoho_invoice_id)).map((p) => p.id)
    if (muertas.length > 0) await service.from('invoices').delete().in('id', muertas)
  } catch (e) {
    console.error('No se ha podido actualizar el reflejo de Zoho:', e)
  }
}

/**
 * TESORERÍA AL DÍA CON ZOHO SIN ABRIR «FACTURAS Y COBROS».
 *
 * Las marcas «Enviada» y «Cobrada» de Tesorería las pone el reflejo de cargarTablero, y ese solo corría al abrir el mes en Facturar: lo que se
 * cobraba en Zoho directamente (o se casaba con el banco allí) no llegaba a Tesorería hasta entonces. Esto lo corre para varios meses con una sola
 * lectura de Zoho (contactos y facturas de todo el tramo) y devuelve cuántas marcas ha puesto. Solo pone marcas, nunca las quita (como el reflejo).
 */
export async function sincronizarConZoho(periodos: string[]): Promise<{ ok: boolean; error: string | null; periodos: string[] }> {
  const lista = [...new Set(periodos.filter((p) => /^\d{4}-\d{2}-01$/.test(p)))].sort()
  if (lista.length === 0) return { ok: true, error: null, periodos: [] }
  if (!zohoConfigurado()) return { ok: false, error: 'Faltan las claves de Zoho en el servidor', periodos: lista }
  let leido: { contactos: ContactoCrudo[]; facturas: FacturaCruda[] }
  try {
    const [contactos, facturas] = await Promise.all([
      zohoTodo<ContactoCrudo>('contacts', 'contacts', { contact_type: 'customer' }),
      zohoTodo<FacturaCruda>('invoices', 'invoices', {
        date_start: sumarMeses(lista[0], -2),
        date_end: sumarMeses(lista[lista.length - 1], 3),
        sort_column: 'date',
        sort_order: 'D',
      }),
    ])
    leido = { contactos, facturas }
  } catch (e) {
    return { ok: false, error: errorComoRespuesta(e).mensaje, periodos: lista }
  }
  // Uno detrás de otro: cada mes escribe su reflejo y no hay prisa
  for (const p of lista) await cargarTablero(p, leido)
  return { ok: true, error: null, periodos: lista }
}

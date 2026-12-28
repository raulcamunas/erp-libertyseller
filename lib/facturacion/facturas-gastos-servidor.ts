import { auth as googleAuth } from '@googleapis/calendar'
import { createServiceClient } from '@/lib/supabase/service'
import { zohoSubirArchivo, zohoTodo } from '@/lib/zoho/books'
import { adjuntoBueno, CONSULTA_GMAIL, emparejar, importeDelCorreo, necesitaFactura, proveedorDe, type FacturaDeCorreo, type GastoZoho } from './facturas-gastos'

/**
 * LAS FACTURAS DE LOS GASTOS, CONTRA GMAIL Y ZOHO (la lógica está en facturas-gastos.ts).
 *
 * Gmail: el buzón business@ con la cuenta de servicio de la Agenda, por delegación en todo el dominio y SOLO `gmail.readonly` (ya autorizado
 * para las notas de Gemini, 28 oct 2026). No marca, no mueve, no borra nada del correo.
 *
 * Zoho: el PDF va al gasto con `POST expenses/{id}/receipt`. Lo que se ha hecho con cada correo queda en `gastos_facturas` (migración 409)
 * para no leerlo ni adjuntarlo dos veces.
 */

const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me'
const ESPERA_MS = 20_000
/** Tope de correos por pasada: con un proveedor por mes salen ~15 al mes */
const MAX_CORREOS = 200
/** Lo que Zoho admite como factura de un gasto */
export const TIPOS_ADMITIDOS: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' }
export const TAMANO_MAXIMO = 8 * 1024 * 1024
/** Lo que se espera a que llegue al banco el cargo de una factura antes de dejar de pedirla */
const DIAS_ESPERA = 20

export function gmailConfigurado(): boolean {
  return Boolean(process.env.GOOGLE_SA_CLIENT_EMAIL && process.env.GOOGLE_SA_PRIVATE_KEY && process.env.GOOGLE_IMPERSONATE_SUBJECT)
}

let clienteJwt: InstanceType<typeof googleAuth.JWT> | null = null

async function tokenGmail(): Promise<string> {
  if (!gmailConfigurado()) throw new Error('Faltan las variables de Google en el servidor (GOOGLE_SA_CLIENT_EMAIL, GOOGLE_SA_PRIVATE_KEY, GOOGLE_IMPERSONATE_SUBJECT).')
  clienteJwt ??= new googleAuth.JWT({
    email: process.env.GOOGLE_SA_CLIENT_EMAIL,
    key: process.env.GOOGLE_SA_PRIVATE_KEY?.replace(/\\n/g, '\n'),
    scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
    subject: process.env.GOOGLE_IMPERSONATE_SUBJECT,
  })
  try {
    const { token } = await clienteJwt.getAccessToken()
    if (!token) throw new Error('Google no ha dado acceso a Gmail.')
    return token
  } catch (e) {
    clienteJwt = null
    throw new Error(`Google no deja leer el correo de business@: ${e instanceof Error ? e.message : String(e)}`)
  }
}

async function gmail<T>(ruta: string): Promise<T> {
  const res = await fetch(`${GMAIL}/${ruta}`, { headers: { Authorization: `Bearer ${await tokenGmail()}` }, signal: AbortSignal.timeout(ESPERA_MS), cache: 'no-store' })
  if (!res.ok) throw new Error(`Gmail ha contestado ${res.status}`)
  return (await res.json()) as T
}

interface ParteGmail {
  partId?: string
  mimeType?: string
  filename?: string
  body?: { data?: string; attachmentId?: string; size?: number }
  parts?: ParteGmail[]
}
interface MensajeGmail {
  id: string
  internalDate: string
  payload?: ParteGmail & { headers?: { name: string; value: string }[] }
}

function fechaEnEspana(ms: number): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
}

function partes(p: ParteGmail | undefined, salida: ParteGmail[] = []): ParteGmail[] {
  if (!p) return salida
  salida.push(p)
  for (const h of p.parts ?? []) partes(h, salida)
  return salida
}

function textoDe(m: MensajeGmail): string {
  const todas = partes(m.payload)
  const plano = todas.filter((p) => p.mimeType === 'text/plain' && p.body?.data).map((p) => Buffer.from(p.body!.data!, 'base64url').toString('utf8'))
  if (plano.length > 0) return plano.join(' ').replace(/\s+/g, ' ')
  return todas
    .filter((p) => p.mimeType === 'text/html' && p.body?.data)
    .map((p) =>
      Buffer.from(p.body!.data!, 'base64url')
        .toString('utf8')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&nbsp;|&#160;/g, ' ')
        .replace(/&amp;/g, '&')
    )
    .join(' ')
    .replace(/\s+/g, ' ')
}

/** Un correo de Gmail como factura. null = no es de un proveedor conocido o no trae PDF */
async function leerFactura(id: string): Promise<{ factura: FacturaDeCorreo | null; asunto: string; remitente: string; fecha: string }> {
  const m = await gmail<MensajeGmail>(`messages/${encodeURIComponent(id)}?format=full`)
  const cab = (n: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === n)?.value ?? ''
  const remitente = (/<([^>]+)>/.exec(cab('from'))?.[1] ?? cab('from')).trim().toLowerCase()
  const asunto = cab('subject')
  const fecha = fechaEnEspana(Number(m.internalDate))
  const proveedor = proveedorDe(remitente, asunto)
  const pdfs = partes(m.payload)
    .filter((p) => p.filename && /\.pdf$/i.test(p.filename) && p.partId)
    .map((p) => ({ nombre: p.filename!, parte: p.partId! }))
  const adjunto = proveedor ? adjuntoBueno(proveedor.id, pdfs) : null
  if (!proveedor || !adjunto) return { factura: null, asunto, remitente, fecha }
  const importe = importeDelCorreo(textoDe(m))
  return { factura: { gmailId: id, fecha, remitente, asunto, adjunto, proveedor, importe: importe?.importe ?? null, moneda: importe?.moneda ?? null }, asunto, remitente, fecha }
}

/** El PDF de un correo. El id de un adjunto de Gmail cambia de una lectura a otra: se busca por la parte y se pide con el id de ESTA lectura */
export async function pdfDelCorreo(gmailId: string, parte: string): Promise<{ bytes: Uint8Array; nombre: string }> {
  const m = await gmail<MensajeGmail>(`messages/${encodeURIComponent(gmailId)}?format=full`)
  const p = partes(m.payload).find((x) => x.partId === parte)
  if (!p?.filename) throw new Error('Ese adjunto ya no está en el correo.')
  let datos = p.body?.data
  if (!datos && p.body?.attachmentId) datos = (await gmail<{ data?: string }>(`messages/${encodeURIComponent(gmailId)}/attachments/${encodeURIComponent(p.body.attachmentId)}`)).data
  if (!datos) throw new Error('Gmail no ha dado el fichero.')
  return { bytes: new Uint8Array(Buffer.from(datos, 'base64url')), nombre: p.filename }
}

interface GastoZohoCrudo {
  expense_id: string
  date: string
  total: number
  currency_code: string
  account_name: string
  description?: string
  reference_number?: string
  paid_through_account_name?: string
  has_attachment?: boolean
  expense_receipt_name?: string
}

export async function gastosDeZoho(desde: string, hasta?: string): Promise<GastoZoho[]> {
  const crudos = await zohoTodo<GastoZohoCrudo>('expenses', 'expenses', { date_start: desde, ...(hasta ? { date_end: hasta } : {}) })
  return crudos.map((e) => ({
    id: e.expense_id,
    fecha: e.date,
    total: Number(e.total),
    moneda: e.currency_code,
    cuenta: e.account_name ?? '',
    concepto: e.description ?? '',
    referencia: e.reference_number ?? '',
    pagadoDesde: e.paid_through_account_name ?? '',
    tieneFactura: Boolean(e.has_attachment || e.expense_receipt_name),
    nombreFactura: e.expense_receipt_name || null,
  }))
}

export async function adjuntarAGasto(gastoId: string, nombre: string, bytes: Uint8Array, tipo: string): Promise<void> {
  await zohoSubirArchivo(`expenses/${encodeURIComponent(gastoId)}/receipt`, 'receipt', nombre, bytes, tipo)
}

export const faltaLaTabla = (e: { code?: string; message?: string } | null) => Boolean(e && (e.code === '42P01' || e.code === 'PGRST205' || (/gastos_facturas/.test(e.message ?? '') && /exist|schema cache/i.test(e.message ?? ''))))

export interface ResultadoDePasada {
  leidos: number
  adjuntadas: { proveedor: string; gasto: string; fecha: string }[]
  sinGasto: number
  revisar: number
  faltaMigracion: boolean
  errores: string[]
  /** Solo con `soloVer`: lo que haría con cada factura */
  plan?: { proveedor: string; fecha: string; importe: string; veredicto: string }[]
}

function haceDias(n: number): string {
  return fechaEnEspana(Date.now() - n * 86_400_000)
}

/**
 * UNA PASADA: busca en Gmail las facturas de los últimos `dias`, casa las nuevas con su gasto y adjunta el PDF en Zoho.
 * Los correos ya adjuntados o descartados no se vuelven a abrir; los que esperaban su gasto, sí (el cargo puede llegar días después).
 */
export async function pasadaDeFacturas({ dias = 45, soloVer = false }: { dias?: number; soloVer?: boolean } = {}): Promise<ResultadoDePasada> {
  const sb = createServiceClient()
  const salida: ResultadoDePasada = { leidos: 0, adjuntadas: [], sinGasto: 0, revisar: 0, faltaMigracion: false, errores: [] }
  const { data: hechas, error } = await sb.from('gastos_facturas').select('gmail_id, estado').not('gmail_id', 'is', null)
  if (error && !soloVer) {
    if (faltaLaTabla(error)) return { ...salida, faltaMigracion: true }
    throw new Error(error.message)
  }
  const cerradas = new Set((hechas ?? []).filter((h) => h.estado === 'adjuntada' || h.estado === 'descartada').map((h) => h.gmail_id as string))

  const ids: string[] = []
  let pagina = ''
  do {
    const r = await gmail<{ messages?: { id: string }[]; nextPageToken?: string }>(`messages?q=${encodeURIComponent(`${CONSULTA_GMAIL} newer_than:${dias}d`)}&maxResults=100${pagina ? `&pageToken=${pagina}` : ''}`)
    ids.push(...(r.messages ?? []).map((m) => m.id))
    pagina = r.nextPageToken ?? ''
  } while (pagina && ids.length < MAX_CORREOS)

  const facturas: FacturaDeCorreo[] = []
  for (const id of ids.filter((x) => !cerradas.has(x))) {
    try {
      const { factura, asunto, remitente, fecha } = await leerFactura(id)
      salida.leidos++
      if (factura) facturas.push(factura)
      else if (!soloVer)
        await sb.from('gastos_facturas').upsert(
          { origen: 'gmail', gmail_id: id, adjunto_nombre: '—', asunto: asunto.slice(0, 200), proveedor: remitente.slice(0, 120), fecha, estado: 'descartada', motivo: 'No es la factura de un proveedor conocido', actualizado_at: new Date().toISOString() },
          { onConflict: 'gmail_id' }
        )
    } catch (e) {
      salida.errores.push(`Correo ${id}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  if (facturas.length === 0) return salida

  const gastos = await gastosDeZoho(haceDias(dias + 10))
  const veredictos = emparejar(facturas, gastos)
  if (soloVer) {
    salida.plan = facturas.map((f) => {
      const v = veredictos.get(f.gmailId)
      const g = v?.tipo === 'adjuntar' ? gastos.find((x) => x.id === v.gastoId) : null
      return { proveedor: f.proveedor.nombre, fecha: f.fecha, importe: f.importe ? `${f.importe} ${f.moneda}` : '—', veredicto: g ? `ADJUNTAR a «${g.concepto}» ${g.fecha} ${g.total} ${g.moneda}` : `${v?.tipo}: ${v && 'motivo' in v ? v.motivo : ''}` }
    })
    return salida
  }
  for (const f of facturas) {
    const v = veredictos.get(f.gmailId)
    const fila = {
      origen: 'gmail',
      gmail_id: f.gmailId,
      adjunto_nombre: f.adjunto.nombre,
      adjunto_parte: f.adjunto.parte,
      proveedor: f.proveedor.nombre,
      asunto: f.asunto.slice(0, 200),
      fecha: f.fecha,
      importe: f.importe,
      moneda: f.moneda,
      actualizado_at: new Date().toISOString(),
    }
    if (v?.tipo === 'adjuntar') {
      const g = gastos.find((x) => x.id === v.gastoId)!
      try {
        const { bytes, nombre } = await pdfDelCorreo(f.gmailId, f.adjunto.parte)
        await adjuntarAGasto(g.id, nombre, bytes, 'application/pdf')
        g.tieneFactura = true
        await sb.from('gastos_facturas').upsert({ ...fila, estado: 'adjuntada', motivo: null, expense_id: g.id, gasto_texto: `${g.concepto} · ${g.fecha} · ${g.total} ${g.moneda}`.slice(0, 200) }, { onConflict: 'gmail_id' })
        salida.adjuntadas.push({ proveedor: f.proveedor.nombre, gasto: g.concepto, fecha: g.fecha })
      } catch (e) {
        const motivo = `No se ha podido adjuntar: ${e instanceof Error ? e.message : String(e)}`
        salida.errores.push(`${f.proveedor.nombre} ${f.fecha}: ${motivo}`)
        salida.revisar++
        await sb.from('gastos_facturas').upsert({ ...fila, estado: 'revisar', motivo: motivo.slice(0, 300), expense_id: g.id }, { onConflict: 'gmail_id' })
      }
    } else if (v?.tipo === 'ya_tiene') {
      await sb.from('gastos_facturas').upsert({ ...fila, estado: 'descartada', motivo: v.motivo.slice(0, 300), expense_id: v.gastoId }, { onConflict: 'gmail_id' })
    } else {
      const estado = v?.tipo === 'revisar' ? 'revisar' : 'sin_gasto'
      if (estado === 'revisar') salida.revisar++
      else salida.sinGasto++
      // En «revisar», expense_id guarda el gasto propuesto (la pantalla lo deja elegido); solo cuenta como adjunta con estado 'adjuntada'
      await sb
        .from('gastos_facturas')
        .upsert(
          { ...fila, estado, motivo: v?.tipo === 'revisar' || v?.tipo === 'sin_gasto' ? v.motivo.slice(0, 300) : null, expense_id: v?.tipo === 'revisar' ? (v.gastoId ?? null) : null },
          { onConflict: 'gmail_id' }
        )
    }
  }
  return salida
}

/** Para la pantalla: los gastos de los últimos días que llevan factura, y de dónde salió la que tienen */
export async function gastosConSuFactura(dias = 60) {
  const sb = createServiceClient()
  const [gastos, filas] = await Promise.all([
    gastosDeZoho(haceDias(dias)),
    sb
      .from('gastos_facturas')
      .select('id, origen, gmail_id, adjunto_nombre, proveedor, asunto, fecha, importe, moneda, estado, motivo, expense_id, gasto_texto, actualizado_at')
      .gte('fecha', haceDias(dias + 15))
      .order('fecha', { ascending: false })
      .limit(500),
  ])
  const faltaMigracion = faltaLaTabla(filas.error)
  const registro = faltaMigracion ? [] : (filas.data ?? [])
  const deGasto = new Map<string, { origen: string; proveedor: string | null; nombre: string }>()
  for (const r of registro) if (r.estado === 'adjuntada' && r.expense_id) deGasto.set(r.expense_id, { origen: r.origen, proveedor: r.proveedor, nombre: r.adjunto_nombre })
  return {
    faltaMigracion,
    gastos: gastos
      .filter(necesitaFactura)
      .sort((a, b) => Number(a.tieneFactura) - Number(b.tieneFactura) || b.fecha.localeCompare(a.fecha))
      .map((g) => ({ ...g, origen: deGasto.get(g.id) ?? null })),
    // Primero las que piden una decisión (varios gastos encajan); luego las que esperan su cargo del banco. Una que lleva más de
    // DIAS_ESPERA sin gasto ya no lo va a tener (se pagó con otra tarjeta, o es de antes de llevar los gastos en Zoho): no se enseña
    pendientes: registro
      .filter((r) => r.estado === 'revisar' || (r.estado === 'sin_gasto' && String(r.fecha) >= haceDias(DIAS_ESPERA))).sort((a, b) => Number(b.estado === 'revisar') - Number(a.estado === 'revisar') || String(b.fecha).localeCompare(String(a.fecha))),
  }
}

import { promises as dnsPromesas } from 'node:dns'
import { abrirImap, cerrarImap, type ServidoresDeBuzon } from '@/lib/correo/conexion'
import { leerContrasena } from '@/lib/correo/credenciales'
import { nombreNormalizado, type Aprendido } from '@/lib/facturacion/extracto'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import type { createServiceClient } from '@/lib/supabase/service'
import { clasificar, leerAviso, type ContextoDeAviso, type FacturaCandidata } from './aviso'
import { ErrorDnsTemporal, verificarDkim, type BuscarTxt } from './dkim'

/**
 * LOS AVISOS DE PAYSET, DEL BUZÓN AL ERP — SOLO SERVIDOR.
 * =======================================================
 * pagos@libertyseller.es está conectado en Correo, así que su lectura de cada minuto ya guarda los correos en `correo_mensajes`. Después
 * de esa lectura (app/api/correo/cron) corre `leerAvisosDePayset`:
 *
 *   1. Coge los correos de Payset de ese buzón que aún no se han mirado.
 *   2. Trae cada uno ENTERO del servidor de correo y comprueba su firma DKIM de payset.io (lib/payset/dkim.ts). Sin firma buena no se marca
 *      nada solo: se apunta para revisar a mano.
 *   3. Lee el movimiento y decide qué es (lib/payset/aviso.ts) con lo que hay en el ERP: las facturas abiertas (el reflejo de Zoho en
 *      `invoices` y los subencargos de Tesorería), quién paga por quién (`payset_pagadores`) y el equipo.
 *   4. Lo guarda en `payset_movimientos` (UN movimiento por TX: si Raúl y Mario reenvían el mismo aviso, cuenta una vez). Esa inserción
 *      llega por tiempo real a los administradores y sale «Cheeeequeee, pago recibido de…».
 *   5. Si es el cobro de una factura: «cobrada» en Tesorería (treasury_client_months / treasury_extras, solo hacia delante, como el reflejo
 *      de Zoho) y en el portal del cliente. A ZOHO NO SE ESCRIBE: eso lo hace el extracto mensual.
 */

type Servicio = ReturnType<typeof createServiceClient>

export const BUZON_DE_PAGOS = (process.env.PAYSET_BUZON || 'pagos@libertyseller.es').trim().toLowerCase()
const DOMINIO_DE_PAYSET = 'payset.io'
/** Hasta cuándo atrás se miran correos sin procesar */
const DIAS_ATRAS = 45
/** Cuántos correos como mucho en una pasada (el resto, a la siguiente) */
const MAX_POR_PASADA = 20

export const FALTA_MIGRACION_PAYSET = 'Falta lanzar la migración 394_avisos_payset.sql en el editor SQL de Supabase.'

export interface ResultadoDeAvisos {
  nuevos: number
  revisar: number
  /** Por qué no se ha hecho nada (sin buzón, sin migración…) */
  saltado?: string
}

const dnsDeVerdad: BuscarTxt = (nombre) => dnsPromesas.resolveTxt(nombre)

interface FilaDeCorreo {
  id: string
  carpeta_id: string
  uid: number | string | null
  asunto: string
  texto: string
  html: string | null
  fecha: string
}

export interface FilaDeMovimiento {
  id: string
  correo_mensaje_id: string | null
  tx: string | null
  sentido: 'entra' | 'sale'
  importe: number
  moneda: string
  cuenta: string | null
  contraparte: string
  concepto: string
  fecha: string
  firma: 'valida' | 'no_valida'
  tipo: 'cobro' | 'sueldo' | 'envio_propio' | 'comision' | 'pago' | 'desconocido'
  estado: 'aplicado' | 'revisar' | 'ignorado'
  porque: string
  zoho_invoice_id: string | null
  factura_numero: string | null
  treasury_client_id: string | null
  treasury_extra_id: string | null
  cliente_nombre: string | null
  periodo: string | null
  en_extracto_at: string | null
  resuelto_at: string | null
  creado_at: string
}

/* ------------------------------------------------------------------ */
/* Lo que hay en el ERP para decidir                                    */
/* ------------------------------------------------------------------ */

/** Las facturas que se pueden cobrar ahora mismo, quién paga por quién y el equipo */
export async function contextoDeAvisos(service: Servicio): Promise<ContextoDeAviso> {
  const [facturasR, extrasR, clientesR, usadasR, pagadoresR, empleadosR] = await Promise.all([
    service.from('invoices').select('zoho_invoice_id, invoice_number, treasury_client_id, client_name, currency, total, status, period, issue_date').in('status', ['sent', 'overdue']).not('zoho_invoice_id', 'is', null),
    service.from('treasury_extras').select('id, client_id, period, concept, amount, zoho_invoice_id, paid').eq('paid', false).not('zoho_invoice_id', 'is', null),
    service.from('treasury_clients').select('id, name, currency'),
    service.from('payset_movimientos').select('zoho_invoice_id, treasury_extra_id').eq('tipo', 'cobro').eq('estado', 'aplicado'),
    service.from('payset_pagadores').select('clave, treasury_client_id'),
    service.from('employees').select('name, is_active'),
  ])
  for (const r of [facturasR, extrasR, clientesR, usadasR, pagadoresR]) if (r.error) throw r.error

  type Inv = { zoho_invoice_id: string; invoice_number: string; treasury_client_id: string | null; client_name: string; currency: string | null; total: number | string; period: string | null; issue_date: string | null }
  type Extra = { id: string; client_id: string; period: string; concept: string; amount: number | string; zoho_invoice_id: string }
  const facturas = (facturasR.data ?? []) as Inv[]
  const extras = (extrasR.data ?? []) as Extra[]
  const clientes = new Map(((clientesR.data ?? []) as Array<{ id: string; name: string; currency: string | null }>).map((c) => [c.id, c]))
  const usadas = (usadasR.data ?? []) as Array<{ zoho_invoice_id: string | null; treasury_extra_id: string | null }>
  const facturaUsada = new Set(usadas.map((u) => u.zoho_invoice_id).filter(Boolean))
  const extraUsado = new Set(usadas.map((u) => u.treasury_extra_id).filter(Boolean))

  // Un mes que en Tesorería ya está cobrado (a mano, o por otro aviso) no se vuelve a ofrecer
  const conCliente = facturas.filter((f) => f.treasury_client_id && f.period)
  const pagados = new Set<string>()
  if (conCliente.length > 0) {
    const { data } = await service
      .from('treasury_client_months')
      .select('client_id, period, paid')
      .in('client_id', [...new Set(conCliente.map((f) => f.treasury_client_id as string))])
      .eq('paid', true)
    for (const m of (data ?? []) as Array<{ client_id: string; period: string }>) pagados.add(`${m.client_id}|${m.period.slice(0, 10)}`)
  }

  const candidatas: FacturaCandidata[] = []
  for (const f of facturas) {
    if (facturaUsada.has(f.zoho_invoice_id)) continue
    if (f.treasury_client_id && f.period && pagados.has(`${f.treasury_client_id}|${f.period.slice(0, 10)}`)) continue
    candidatas.push({
      id: `inv:${f.zoho_invoice_id}`,
      numero: f.invoice_number,
      clienteId: f.treasury_client_id ?? `zoho:${nombreNormalizado(f.client_name)}`,
      cliente: (f.treasury_client_id && clientes.get(f.treasury_client_id)?.name) || f.client_name,
      moneda: (f.currency || 'EUR').toUpperCase(),
      saldo: Number(f.total),
      fecha: f.issue_date ?? f.period ?? '',
      zohoInvoiceId: f.zoho_invoice_id,
      treasuryClientId: f.treasury_client_id,
      treasuryExtraId: null,
      periodo: f.period ? f.period.slice(0, 10) : null,
    })
  }
  for (const x of extras) {
    if (extraUsado.has(x.id)) continue
    const cliente = clientes.get(x.client_id)
    candidatas.push({
      id: `extra:${x.id}`,
      numero: x.concept,
      clienteId: x.client_id,
      cliente: cliente?.name ?? 'Cliente',
      moneda: (cliente?.currency || 'EUR').toUpperCase(),
      saldo: Number(x.amount),
      fecha: x.period,
      zohoInvoiceId: x.zoho_invoice_id,
      treasuryClientId: x.client_id,
      treasuryExtraId: x.id,
      periodo: x.period.slice(0, 10),
    })
  }

  const aprendido: Aprendido[] = ((pagadoresR.data ?? []) as Array<{ clave: string; treasury_client_id: string }>).map((p) => ({ clave: p.clave, clienteId: p.treasury_client_id }))
  const empleados = ((empleadosR.data ?? []) as Array<{ name: string; is_active: boolean | null }>).filter((e) => e.is_active !== false).map((e) => e.name)
  return { facturas: candidatas, aprendido, empleados }
}

/** «Cobrada» en Tesorería (solo hacia delante) y quién paga por quién. Nunca escribe en Zoho */
export async function aplicarCobro(service: Servicio, m: Pick<FilaDeMovimiento, 'contraparte' | 'treasury_client_id' | 'treasury_extra_id' | 'periodo'>): Promise<void> {
  if (m.treasury_extra_id) {
    const { error } = await service.from('treasury_extras').update({ paid: true }).eq('id', m.treasury_extra_id)
    if (error) console.error('Payset · no se ha podido marcar el subencargo como cobrado', error.message)
  } else if (m.treasury_client_id && m.periodo) {
    const { error } = await service.from('treasury_client_months').update({ paid: true }).eq('client_id', m.treasury_client_id).eq('period', m.periodo)
    if (error) console.error('Payset · no se ha podido marcar el mes como cobrado', error.message)
  }
  const clave = nombreNormalizado(m.contraparte)
  if (m.treasury_client_id && clave.length >= 3) {
    const { error } = await service.from('payset_pagadores').upsert({ clave, treasury_client_id: m.treasury_client_id, actualizado_at: new Date().toISOString() }, { onConflict: 'clave' })
    if (error) console.error('Payset · no se ha podido aprender el pagador', error.message)
  }
}

/** Los datos de la factura que van en la fila del movimiento */
function datosDeFactura(f: FacturaCandidata | null) {
  return {
    zoho_invoice_id: f?.zohoInvoiceId ?? null,
    factura_numero: f ? f.numero : null,
    treasury_client_id: f?.treasuryClientId ?? null,
    treasury_extra_id: f?.treasuryExtraId ?? null,
    cliente_nombre: f?.cliente ?? null,
    periodo: f?.periodo ?? null,
  }
}

/* ------------------------------------------------------------------ */
/* La pasada                                                            */
/* ------------------------------------------------------------------ */

export async function leerAvisosDePayset(service: Servicio, opciones: { buscarTxt?: BuscarTxt } = {}): Promise<ResultadoDeAvisos> {
  const buscarTxt = opciones.buscarTxt ?? dnsDeVerdad

  const { data: buzon, error: errorBuzon } = await service
    .from('correo_buzones')
    .select('id, direccion, usuario, imap_host, imap_puerto, imap_seguro, smtp_host, smtp_puerto, smtp_seguro, credenciales_invalidas')
    .ilike('direccion', BUZON_DE_PAGOS)
    .maybeSingle()
  if (errorBuzon) throw errorBuzon
  if (!buzon) return { nuevos: 0, revisar: 0, saltado: `${BUZON_DE_PAGOS} no está conectado en Correo` }
  const b = buzon as ServidoresDeBuzon & { id: string; credenciales_invalidas: boolean }
  if (b.credenciales_invalidas) return { nuevos: 0, revisar: 0, saltado: `${BUZON_DE_PAGOS} tiene la contraseña rechazada` }

  // Los correos de Payset que han llegado (los de operaciones: «New transaction…»)
  const desde = new Date(Date.now() - DIAS_ATRAS * 86_400_000).toISOString()
  const { data: correos, error: errorCorreos } = await service
    .from('correo_mensajes')
    .select('id, carpeta_id, uid, asunto, texto, html, fecha')
    .eq('buzon_id', b.id)
    .eq('direccion', 'entrante')
    .ilike('de_direccion', `%@${DOMINIO_DE_PAYSET}`)
    .ilike('asunto', '%transaction%')
    .gte('fecha', desde)
    .order('fecha', { ascending: true })
    .limit(200)
  if (errorCorreos) throw errorCorreos
  const todos = (correos ?? []) as FilaDeCorreo[]
  if (todos.length === 0) return { nuevos: 0, revisar: 0 }

  const { data: vistos, error: errorVistos } = await service.from('payset_movimientos').select('correo_mensaje_id').in('correo_mensaje_id', todos.map((c) => c.id))
  if (errorVistos) {
    if (isMissingSchema(errorVistos)) return { nuevos: 0, revisar: 0, saltado: FALTA_MIGRACION_PAYSET }
    throw errorVistos
  }
  const yaVistos = new Set(((vistos ?? []) as Array<{ correo_mensaje_id: string }>).map((v) => v.correo_mensaje_id))
  const nuevos = todos.filter((c) => !yaVistos.has(c.id) && c.uid !== null).slice(0, MAX_POR_PASADA)
  if (nuevos.length === 0) return { nuevos: 0, revisar: 0 }

  const contrasena = await leerContrasena(service, b.id)
  if (!('password' in contrasena)) return { nuevos: 0, revisar: 0, saltado: `${BUZON_DE_PAGOS} no tiene contraseña guardada` }

  const rutas = new Map<string, string>()
  {
    const { data } = await service.from('correo_carpetas').select('id, ruta').in('id', [...new Set(nuevos.map((c) => c.carpeta_id))])
    for (const c of (data ?? []) as Array<{ id: string; ruta: string }>) rutas.set(c.id, c.ruta)
  }

  let ctx: ContextoDeAviso | null = null
  let apuntados = 0
  let paraRevisar = 0
  let cliente: Awaited<ReturnType<typeof abrirImap>> | null = null
  try {
    cliente = await abrirImap(b, contrasena.password)
    for (const correo of nuevos) {
      const ruta = rutas.get(correo.carpeta_id)
      if (!ruta) continue

      // 1 · El correo entero, para la firma (solo lectura y sin marcarlo como leído)
      let fuente: Buffer | null = null
      const cerrojo = await cliente.getMailboxLock(ruta, { readOnly: true })
      try {
        const m = await cliente.fetchOne(String(Number(correo.uid)), { uid: true, source: true }, { uid: true })
        fuente = m && m.source ? m.source : null
      } finally {
        cerrojo.release()
      }
      if (!fuente) continue

      let firma: 'valida' | 'no_valida'
      let motivoFirma = ''
      try {
        const r = await verificarDkim(fuente, DOMINIO_DE_PAYSET, buscarTxt)
        firma = r.valida ? 'valida' : 'no_valida'
        if (!r.valida) motivoFirma = r.motivo
      } catch (e) {
        // El DNS no contesta: ni buena ni mala, se vuelve a mirar en la próxima pasada
        if (e instanceof ErrorDnsTemporal) continue
        throw e
      }

      // 2 · Qué dice
      const leido = leerAviso({ asunto: correo.asunto, texto: correo.texto, html: correo.html, fecha: new Date(correo.fecha) })
      if (!leido.ok) {
        await insertar(service, {
          correo_mensaje_id: correo.id,
          tx: null,
          sentido: /from your account/i.test(correo.asunto) ? 'sale' : 'entra',
          importe: 0,
          moneda: 'EUR',
          contraparte: '',
          concepto: '',
          fecha: correo.fecha,
          firma,
          tipo: 'desconocido',
          estado: 'revisar',
          porque: `No se ha entendido el correo: ${leido.motivo}`,
        })
        paraRevisar += 1
        continue
      }
      const a = leido.aviso

      // El mismo aviso reenviado dos veces (por Raúl y por Mario): cuenta una vez
      const { data: repetido } = await service.from('payset_movimientos').select('id').eq('tx', a.tx).maybeSingle()
      if (repetido) {
        await insertar(service, { correo_mensaje_id: correo.id, tx: null, sentido: a.sentido, importe: a.importe, moneda: a.moneda, cuenta: a.cuenta, contraparte: a.contraparte, concepto: a.concepto, fecha: a.fecha, firma, tipo: 'desconocido', estado: 'ignorado', porque: `Repetido: ya estaba apuntado (${a.tx})` })
        continue
      }

      // 3 · Qué es. Sin firma buena no se casa nada solo
      ctx ??= await contextoDeAvisos(service)
      const c = clasificar(a, ctx)
      const sinFirma = firma !== 'valida'
      const estado = sinFirma ? 'revisar' : c.estado
      const porque = sinFirma ? `No se ha podido comprobar que lo mande Payset (${motivoFirma}). ${c.factura ? `Parece la factura ${c.factura.numero}: confírmalo a mano.` : 'Revísalo a mano.'}` : c.porque
      const fila = {
        correo_mensaje_id: correo.id,
        tx: a.tx,
        sentido: a.sentido,
        importe: a.importe,
        moneda: a.moneda,
        cuenta: a.cuenta,
        contraparte: a.contraparte,
        concepto: a.concepto,
        fecha: a.fecha,
        firma,
        tipo: c.tipo,
        estado,
        porque,
        ...datosDeFactura(sinFirma ? null : c.factura),
      }
      const insertado = await insertar(service, fila)
      if (!insertado) continue
      apuntados += 1
      if (estado === 'revisar') paraRevisar += 1

      // 4 · El cobro, en Tesorería
      if (estado === 'aplicado' && c.tipo === 'cobro' && c.factura) {
        await aplicarCobro(service, { contraparte: a.contraparte, ...datosDeFactura(c.factura) })
        // La factura ya no está abierta para el siguiente aviso de esta pasada
        const usada = c.factura.id
        ctx = { ...ctx, facturas: ctx.facturas.filter((f) => f.id !== usada) }
      }
    }
  } finally {
    await cerrarImap(cliente)
  }
  return { nuevos: apuntados, revisar: paraRevisar }
}

/** Inserta un movimiento. false si ya estaba (otra pasada se adelantó: el correo o el TX son únicos) */
async function insertar(service: Servicio, fila: Record<string, unknown>): Promise<boolean> {
  const { error } = await service.from('payset_movimientos').insert(fila)
  if (!error) return true
  if ((error as { code?: string }).code === '23505') return false
  throw error
}

/* ------------------------------------------------------------------ */
/* Para la pantalla y el portal                                         */
/* ------------------------------------------------------------------ */

export async function movimientosRecientes(service: Servicio, dias = 62): Promise<FilaDeMovimiento[]> {
  const desde = new Date(Date.now() - dias * 86_400_000).toISOString()
  const { data, error } = await service.from('payset_movimientos').select('*').gte('fecha', desde).order('fecha', { ascending: false }).limit(200)
  if (error) throw error
  return (data ?? []) as FilaDeMovimiento[]
}

/** Casar a mano un movimiento con una factura (`inv:<zoho>` o `extra:<id>`), o ignorarlo */
export async function resolverMovimiento(
  service: Servicio,
  quien: string,
  movimientoId: string,
  accion: { tipo: 'casar'; factura: string } | { tipo: 'ignorar' }
): Promise<{ ok: true } | { ok: false; mensaje: string }> {
  const { data, error } = await service.from('payset_movimientos').select('*').eq('id', movimientoId).maybeSingle()
  if (error) throw error
  const m = data as FilaDeMovimiento | null
  if (!m) return { ok: false, mensaje: 'Ese movimiento ya no existe.' }
  const ahora = new Date().toISOString()

  if (accion.tipo === 'ignorar') {
    const { error: e } = await service.from('payset_movimientos').update({ estado: 'ignorado', resuelto_por: quien, resuelto_at: ahora, porque: `${m.porque} · Ignorado a mano` }).eq('id', m.id)
    if (e) throw e
    return { ok: true }
  }

  if (m.sentido !== 'entra' || !m.tx) return { ok: false, mensaje: 'Solo se puede casar con una factura un dinero que entra.' }
  if (m.estado === 'aplicado' && m.zoho_invoice_id) return { ok: false, mensaje: 'Este cobro ya está casado con una factura.' }
  const ctx = await contextoDeAvisos(service)
  const f = ctx.facturas.find((x) => x.id === accion.factura)
  if (!f) return { ok: false, mensaje: 'Esa factura ya no está abierta (o ya se ha cobrado con otro aviso).' }
  const datos = datosDeFactura(f)
  const { error: e } = await service
    .from('payset_movimientos')
    .update({ tipo: 'cobro', estado: 'aplicado', porque: `Casado a mano con ${f.numero}`, resuelto_por: quien, resuelto_at: ahora, ...datos })
    .eq('id', m.id)
  if (e) throw e
  await aplicarCobro(service, { contraparte: m.contraparte, ...datos })
  return { ok: true }
}

/** Al subir el extracto del mes: los movimientos que ya estaban aquí quedan «en el extracto» (nunca falla) */
export async function marcarEnExtracto(service: Servicio, refs: readonly string[]): Promise<number> {
  const tx = [...new Set(refs.filter((r) => /^TX-\d+$/i.test(r)).map((r) => r.toUpperCase()))]
  if (tx.length === 0) return 0
  let n = 0
  for (let i = 0; i < tx.length; i += 200) {
    const { data, error } = await service.from('payset_movimientos').update({ en_extracto_at: new Date().toISOString() }).in('tx', tx.slice(i, i + 200)).is('en_extracto_at', null).select('id')
    if (error) {
      if (!isMissingSchema(error)) console.error('Payset · no se ha podido marcar lo del extracto', error.message)
      return n
    }
    n += (data ?? []).length
  }
  return n
}

/**
 * LAS FACTURAS DE LOS GASTOS: DE QUIÉN ES CADA CORREO Y A QUÉ GASTO VA.
 * ====================================================================
 * Raúl, 28 dic 2026: «que los gastos de empresa podamos agregar las facturas correspondientes; mira si las podemos sacar de Gmail».
 *
 * Muchos proveedores mandan la factura en PDF a business@ cada vez que cobran la tarjeta (Sellerboard por Paddle, Google Workspace, Rinkel,
 * Claude, los recibos de Stripe…). El ERP ya lee ese buzón (la misma delegación de las notas de Gemini), así que cada día busca esos correos
 * y adjunta el PDF al gasto de Zoho que le toca. Lo que no casa solo se queda en una lista para adjuntarlo a mano.
 *
 * Aquí solo hay lógica pura (se prueba en facturas-gastos.prueba.ts); Gmail y Zoho están en facturas-gastos-servidor.ts.
 *
 * CÓMO SE CASA UNA FACTURA CON SU GASTO
 *   1. El proveedor sale del remitente (y del asunto en los recibos de Stripe, que llegan todos desde stripe.com).
 *   2. Candidatos: gastos SIN factura cuyo texto del banco encaja con el proveedor («Paddle net sellerbrd» ↔ Sellerboard) y con la fecha a
 *      5 días o menos de la del correo.
 *   3. Si el correo dice el importe, se descartan los que no cuadran (con el cambio a dírhams, la tarjeta de Wio cobra algo más).
 *   4. Solo se adjunta si es UNO a UNO: un gasto que encaja con dos facturas (Google manda dos el mismo día) o una factura con dos gastos se
 *      deja para que lo decida una persona. Adjuntar mal es peor que no adjuntar.
 */

export interface GastoZoho {
  id: string
  fecha: string
  total: number
  moneda: string
  /** El tipo de gasto (la cuenta de Zoho): «Gastos de TI y de Internet» */
  cuenta: string
  /** El texto del banco: «Paddle net sellerbrd» */
  concepto: string
  referencia: string
  pagadoDesde: string
  tieneFactura: boolean
  nombreFactura: string | null
}

export interface Proveedor {
  id: string
  nombre: string
  /** Cómo sale en el banco */
  banco: RegExp
}

export interface FacturaDeCorreo {
  gmailId: string
  fecha: string
  remitente: string
  asunto: string
  adjunto: { nombre: string; parte: string }
  proveedor: Proveedor
  importe: number | null
  moneda: string | null
}

interface Regla extends Proveedor {
  remitente: RegExp
  asunto?: RegExp
  /** El PDF bueno cuando hay varios (Stripe manda «Invoice-…» y «Receipt-…») */
  adjunto?: RegExp
}

export const REGLAS: readonly Regla[] = [
  { id: 'sellerboard', nombre: 'Sellerboard', remitente: /@paddle\.com$/i, adjunto: /sellerboard/i, banco: /paddle|sellerb/i },
  { id: 'google', nombre: 'Google Workspace', remitente: /^payments-noreply@google\.com$/i, banco: /google/i },
  { id: 'rinkel', nombre: 'Rinkel', remitente: /@rinkel\.com$/i, asunto: /factura/i, banco: /rinkel/i },
  { id: 'anthropic', nombre: 'Claude (Anthropic)', remitente: /@mail\.anthropic\.com$/i, adjunto: /^invoice/i, banco: /anthropic|claude/i },
  { id: 'zoho', nombre: 'Zoho', remitente: /@zohocorp\.com$/i, banco: /zoho/i },
  { id: 'keepa', nombre: 'Keepa', remitente: /@keepa\.com$/i, banco: /keepa/i },
  { id: 'supabase', nombre: 'Supabase', remitente: /@supabase\.(com|io)$/i, banco: /supabase/i },
  { id: 'helium10', nombre: 'Helium 10', remitente: /@helium10\.com$/i, banco: /helium/i },
  { id: 'openai', nombre: 'OpenAI', remitente: /@(email\.)?openai\.com$/i, banco: /openai|chatgpt/i },
  { id: 'metricool', nombre: 'Metricool', remitente: /@metricool\.com$/i, banco: /metricool/i },
  { id: 'hostinger', nombre: 'Hostinger', remitente: /@hostinger\.com$/i, banco: /hostinger/i },
]

/** Los remitentes que se buscan en Gmail (las reglas de arriba y los recibos de Stripe) */
export const CONSULTA_GMAIL =
  'has:attachment filename:pdf -in:sent -subject:(refund OR reembolso OR failed OR fallido) ' +
  '(from:paddle.com OR from:payments-noreply@google.com OR from:rinkel.com OR from:mail.anthropic.com OR from:stripe.com OR from:zohocorp.com ' +
  'OR from:keepa.com OR from:supabase.com OR from:supabase.io OR from:helium10.com OR from:openai.com OR from:metricool.com OR from:hostinger.com)'

/** En Stripe el comercio que sale en el recibo no es como sale en el banco */
const ALIAS_STRIPE: Record<string, { nombre: string; banco: RegExp }> = {
  netsoft: { nombre: 'Hubstaff', banco: /hubstaff|netsoft/i },
}

const escapar = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const normal = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Los recibos de Stripe: «Your receipt from Instantly #2694-3590» / «Tu recibo de 3S Money Club Limited, n.º 2677-2637» */
function proveedorDeStripe(asunto: string): Proveedor | null {
  const m = /(?:receipt from|recibo de)\s+(.+?)(?:\s*,|\s+#|\s+n\.?\s*º|$)/i.exec(asunto)
  if (!m) return null
  const nombre = m[1].trim()
  const palabras = normal(nombre)
    .replace(/[^a-z0-9 ]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  if (palabras.length === 0) return null
  const alias = ALIAS_STRIPE[palabras[0]]
  if (alias) return { id: `stripe-${palabras[0]}`, ...alias }
  // Una palabra corta («3S») no basta para reconocerlo en el banco: se usa con la siguiente
  const clave = palabras[0].length >= 4 || palabras.length === 1 ? [palabras[0]] : palabras.slice(0, 2)
  return { id: `stripe-${clave.join('-')}`, nombre, banco: new RegExp(clave.map(escapar).join('\\s*'), 'i') }
}

/** De quién es una factura, por el remitente y el asunto. null = no es de un proveedor que conozcamos */
export function proveedorDe(remitente: string, asunto: string): Proveedor | null {
  const de = remitente.trim().toLowerCase()
  if (/@stripe\.com$/.test(de)) return /refund|reembolso/i.test(asunto) ? null : proveedorDeStripe(asunto)
  const regla = REGLAS.find((r) => r.remitente.test(de) && (!r.asunto || r.asunto.test(asunto)))
  return regla ? { id: regla.id, nombre: regla.nombre, banco: regla.banco } : null
}

/** El PDF que se adjunta cuando el correo trae varios */
export function adjuntoBueno<T extends { nombre: string }>(proveedorId: string, pdfs: readonly T[]): T | null {
  if (pdfs.length === 0) return null
  const regla = REGLAS.find((r) => r.id === proveedorId)
  return (
    (regla?.adjunto && pdfs.find((p) => regla.adjunto!.test(p.nombre))) ||
    pdfs.find((p) => /^(invoice|factura|fra)|^\d/i.test(p.nombre)) ||
    pdfs.find((p) => !/^(receipt|recibo|refund)/i.test(p.nombre)) ||
    pdfs[0]
  )
}

/** «1.234,56» y «1,234.56» y «166.95» y «40,00» → número */
export function numeroDe(texto: string): number | null {
  let t = texto.trim()
  const coma = t.lastIndexOf(',')
  const punto = t.lastIndexOf('.')
  if (coma >= 0 && punto >= 0) t = coma > punto ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  else if (coma >= 0) t = /,\d{1,2}$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')
  const n = Number(t)
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null
}

const MONEDA_DE_SIMBOLO: Record<string, string> = { $: 'USD', US$: 'USD', USD: 'USD', '€': 'EUR', EUR: 'EUR', '£': 'GBP', GBP: 'GBP', AED: 'AED' }

/**
 * EL IMPORTE PAGADO, SI EL CORREO LO DICE.
 * Paddle: «Amount paid $166.95 (inc. tax)». Stripe en inglés: «Amount paid $105.00» / «Total $105.00»; en español: «Total 40,00 US$».
 * Google y Rinkel no lo dicen (está en el PDF): entonces null y se casa solo por proveedor y fecha.
 */
export function importeDelCorreo(texto: string): { importe: number; moneda: string } | null {
  const t = texto.replace(/\u00a0/g, ' ')
  const delante = /(?:amount paid|importe pagado|total)\s*:?\s*(US\$|\$|€|£)\s?(\d[\d.,]*)/i
  const detras = /(?:amount paid|importe pagado|total)\s*:?\s*(\d[\d.,]*)\s?(US\$|USD|€|EUR|£|GBP|AED)/i
  // Primero lo PAGADO: el «Total» sin impuestos sale antes en los recibos de Stripe
  const i = t.search(/amount paid|importe pagado/i)
  if (i >= 0) {
    const tramo = t.slice(i, i + 60)
    const a = delante.exec(tramo)
    if (a) return conMoneda(a[1], a[2])
    const b = detras.exec(tramo)
    if (b) return conMoneda(b[2], b[1])
  }
  // Si no, el último «Total» (el de con impuestos va después del subtotal)
  const todos = [...t.matchAll(new RegExp(delante.source, 'gi'))].map((m) => conMoneda(m[1], m[2]))
  const todos2 = [...t.matchAll(new RegExp(detras.source, 'gi'))].map((m) => conMoneda(m[2], m[1]))
  const ultimo = [...todos, ...todos2].filter((x): x is { importe: number; moneda: string } => x !== null).pop()
  return ultimo ?? null
}

function conMoneda(simbolo: string, numero: string): { importe: number; moneda: string } | null {
  const importe = numeroDe(numero)
  const moneda = MONEDA_DE_SIMBOLO[simbolo.toUpperCase()] ?? MONEDA_DE_SIMBOLO[simbolo]
  return importe && moneda ? { importe, moneda } : null
}

/** Los sueldos, las comisiones del banco y las diferencias de cambio no llevan factura de proveedor */
export function necesitaFactura(g: Pick<GastoZoho, 'cuenta'>): boolean {
  return !/salari|sueldo|cargos y tasas bancarias|bank fees|ganancias o p[eé]rdidas de cambio|exchange gain/i.test(g.cuenta)
}

/** Cuántos dírhams puede costar una unidad de otra moneda con la tarjeta de Wio (el cambio del día más su margen) */
const RANGO_EN_AED: Record<string, [number, number]> = {
  USD: [3.6725 * 0.985, 3.6725 * 1.06],
  EUR: [3.7, 4.75],
  GBP: [4.3, 5.5],
}

/** true = cuadra, false = no cuadra, null = no se puede saber (el correo no dice el importe o son monedas sin rango) */
export function importeCuadra(f: Pick<FacturaDeCorreo, 'importe' | 'moneda'>, g: Pick<GastoZoho, 'total' | 'moneda'>): boolean | null {
  if (!f.importe || !f.moneda) return null
  if (f.moneda === g.moneda) return Math.abs(g.total - f.importe) <= Math.max(0.02, f.importe * 0.01)
  const rango = g.moneda === 'AED' ? RANGO_EN_AED[f.moneda] : undefined
  if (!rango) return null
  const r = g.total / f.importe
  return r >= rango[0] && r <= rango[1]
}

export function diasEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000)
}

export type Veredicto =
  | { tipo: 'adjuntar'; gastoId: string }
  | { tipo: 'sin_gasto'; motivo: string }
  /** `gastoId`: el gasto que seguramente es, para dejarlo elegido en la pantalla */
  | { tipo: 'revisar'; motivo: string; gastoId?: string }
  /** Su gasto ya tiene una factura (subida a mano o de antes): no se toca y no se pide nada */
  | { tipo: 'ya_tiene'; gastoId: string; motivo: string }

export const MARGEN_DIAS = 5

/** Los gastos que pueden ser de esta factura */
export function candidatos(f: FacturaDeCorreo, gastos: readonly GastoZoho[], margen = MARGEN_DIAS): GastoZoho[] {
  const posibles = gastos.filter((g) => !g.tieneFactura && necesitaFactura(g) && f.proveedor.banco.test(g.concepto) && Math.abs(diasEntre(g.fecha, f.fecha)) <= margen && importeCuadra(f, g) !== false)
  // Si alguno cuadra en importe, los que no se pueden comprobar sobran
  const cuadran = posibles.filter((g) => importeCuadra(f, g) === true)
  return cuadran.length > 0 ? cuadran : posibles
}

/**
 * QUÉ HACER CON CADA FACTURA. Solo se adjunta lo que casa uno a uno; el resto dice por qué no.
 */
export function emparejar(facturas: readonly FacturaDeCorreo[], gastos: readonly GastoZoho[], margen = MARGEN_DIAS): Map<string, Veredicto> {
  const elegido = new Map<string, GastoZoho | null>()
  const motivo = new Map<string, Veredicto>()
  for (const f of facturas) {
    const c = candidatos(f, gastos, margen)
    if (c.length === 0) {
      const conFactura = candidatos(f, gastos.map((g) => (g.tieneFactura ? { ...g, tieneFactura: false } : { ...g, concepto: '' })), margen)
      if (conFactura.length === 1) {
        motivo.set(f.gmailId, { tipo: 'ya_tiene', gastoId: conFactura[0].id, motivo: `El gasto «${conFactura[0].concepto}» del ${conFactura[0].fecha} ya tiene su factura` })
        continue
      }
      motivo.set(f.gmailId, { tipo: 'sin_gasto', motivo: `No hay en Zoho un gasto de ${f.proveedor.nombre} sin factura cerca del ${f.fecha} (puede que el cargo no haya llegado aún al banco)` })
      continue
    }
    if (c.length === 1) {
      elegido.set(f.gmailId, c[0])
      continue
    }
    // Varios: el de la fecha más cercana, si es solo uno
    const cerca = Math.min(...c.map((g) => Math.abs(diasEntre(g.fecha, f.fecha))))
    const masCerca = c.filter((g) => Math.abs(diasEntre(g.fecha, f.fecha)) === cerca)
    if (masCerca.length === 1) elegido.set(f.gmailId, masCerca[0])
    else motivo.set(f.gmailId, { tipo: 'revisar', motivo: `Hay ${c.length} gastos de ${f.proveedor.nombre} que encajan: elige a cuál va` })
  }
  // Uno a uno: un gasto elegido por dos facturas no se le da a ninguna
  const veces = new Map<string, number>()
  for (const g of elegido.values()) if (g) veces.set(g.id, (veces.get(g.id) ?? 0) + 1)
  for (const [gmailId, g] of elegido) {
    if (!g) continue
    if ((veces.get(g.id) ?? 0) > 1) motivo.set(gmailId, { tipo: 'revisar', gastoId: g.id, motivo: `Hay más de una factura para el gasto «${g.concepto}» del ${g.fecha}: elige cuál es` })
    else motivo.set(gmailId, { tipo: 'adjuntar', gastoId: g.id })
  }
  return motivo
}

/**
 * EL NOMBRE DEL PROVEEDOR PARA LA PANTALLA, a partir del texto del banco: «Paddle net sellerbrd» → «Sellerboard»,
 * «Google Workspace_libert» → «Google Workspace», «Metricool com» → «Metricool». Lo que no se reconoce va limpio de colas del banco.
 */
export function nombreDelGasto(concepto: string): string {
  const c = (concepto ?? '').trim()
  for (const r of [...REGLAS, ...Object.values(ALIAS_STRIPE)]) if (r.banco.test(c)) return r.nombre.replace(/ \(Anthropic\)$/, '')
  const limpio = c
    .replace(/_[a-z0-9]*$/i, '')
    .replace(/\s+(com|net|ltd|llc|inc)\b\.?/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return limpio ? limpio[0].toUpperCase() + limpio.slice(1) : '—'
}

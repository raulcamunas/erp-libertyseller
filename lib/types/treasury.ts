/**
 * Ya no existe 'equipo'. Los sueldos del equipo dejaron de ser filas de gasto
 * y pasaron a Control empleados (migración 112), que además dejó el CHECK de
 * treasury_expenses sin esa categoría: la base rechaza que vuelvan a entrar
 * por aquí. Es a propósito y es lo que impide que el mes se cuente dos veces,
 * porque el total de gastos filtra por PERIODO y por nada más —una fila de
 * sueldo que sobreviviera aquí seguiría sumando aunque no se pintara—.
 */
export type ExpenseCategory = 'marketing' | 'software' | 'otros'
export type Currency = 'EUR' | 'USD'

export interface TreasuryClient {
  id: string
  name: string
  tax_address: string | null
  email: string | null
  email_alt: string | null
  payment_day: number | null
  default_fee: number | null
  is_active: boolean
  position: number | null
  notes: string | null
  created_at: string
  updated_at: string
  /** En qué moneda se le factura (migración 374). Antes de lanzarla no viene: EUR */
  currency?: string
  /** Su contacto de Zoho, si está enlazado (Facturas y cobros): sus marcas de enviada y cobrada se ponen solas */
  zoho_contact_id?: string | null
}

export interface TreasuryClientMonth {
  id: string
  client_id: string
  /** 'yyyy-MM-01' */
  period: string
  fee: number | null
  commission: number | null
  /** Factura mandada por correo */
  invoice_sent: boolean
  paid: boolean
  notes: string | null
  /** Quitado de este mes (migración 373). Antes de lanzarla no viene */
  quitado?: boolean
}

type FilaDeMes = { client_id: string; period: string; fee: number | null; commission: number | null; quitado?: boolean | null }

/**
 * UNA FILA QUITADA (migración 373): marcada y SIN importes. Si luego entra un fee o una comisión —el informe de comisiones
 * escribe solo—, ese mes vuelve a contar: con dinero apuntado, ese mes sí es cliente.
 */
export function filaQuitada(m: FilaDeMes | undefined): boolean {
  return Boolean(m?.quitado) && m?.fee == null && m?.commission == null
}

/**
 * LOS CLIENTES QUITADOS EN UN MES: los que tienen como última fila hasta ese mes (incluido) una quitada. Así quitar a
 * alguien en diciembre lo saca también de enero y de lo que venga, hasta que tenga una fila propia o se devuelva; los
 * meses anteriores no cambian.
 */
export function quitadosEn(filas: FilaDeMes[], period: string): Set<string> {
  const ultima = new Map<string, FilaDeMes>()
  for (const m of filas) {
    if (m.period > period) continue
    const u = ultima.get(m.client_id)
    if (!u || m.period > u.period) ultima.set(m.client_id, m)
  }
  return new Set([...ultima.values()].filter(filaQuitada).map((m) => m.client_id))
}

/**
 * UN SUBENCARGO (migración 328): creatividades, packaging, un estudio… Suma en lo que paga el cliente ese mes y se factura
 * aparte, en su propia factura (Facturación). `zoho_invoice_id` = ya tiene factura; enviado y cobrado los marca Zoho.
 */
export interface TreasuryExtra {
  id: string
  client_id: string
  /** 'yyyy-MM-01' */
  period: string
  concept: string
  /** Lo que nos paga el cliente por él, en euros, sin IVA */
  amount: number
  zoho_invoice_id: string | null
  invoice_sent: boolean
  paid: boolean
  notes: string | null
}

export interface TreasuryExpense {
  id: string
  period: string
  category: ExpenseCategory
  concept: string
  amount: number
  currency: Currency
  is_recurring: boolean
  notes: string | null
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = ['marketing', 'software', 'otros']

export const EXPENSE_LABELS: Record<ExpenseCategory, string> = {
  marketing: 'Marketing',
  software: 'Software',
  otros: 'Otros gastos',
}

// El azul que tenía «Equipo» (#3B82F6) no se reutiliza aquí: se lo lleva el
// bloque «Empleados al mes», que ocupa su mismo sitio en el panel. Ver
// EMPLOYEES_COLOR en lib/types/employees.ts.
export const EXPENSE_COLORS: Record<ExpenseCategory, string> = {
  marketing: '#A855F7',
  software: '#06B6D4',
  otros: '#64748B',
}

const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]

function pad(n: number) {
  return String(n).padStart(2, '0')
}

/** 'yyyy-MM-01' del mes actual desplazado `offset` meses */
export function periodKey(offset = 0, from = new Date()): string {
  let y = from.getFullYear()
  let m = from.getMonth() + offset
  y += Math.floor(m / 12)
  m = ((m % 12) + 12) % 12
  return `${y}-${pad(m + 1)}-01`
}

/** «agosto 2026» a partir de la clave del periodo */
export function periodLabel(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

/** Mes anterior al dado */
export function previousPeriod(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return m === 1 ? `${y - 1}-12-01` : `${y}-${pad(m - 1)}-01`
}

export function euros(n: number): string {
  return `${Math.round(n).toLocaleString('es-ES')} €`
}

export function eurosPrecise(n: number): string {
  return n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €'
}

/** Un importe en su moneda: «116,59 $» para un cliente que se factura en dólares, «116,59 €» para los demás */
export function importeEn(n: number, moneda: string | null | undefined): string {
  return moneda === 'USD' ? n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $' : eurosPrecise(n)
}

/** Lo que factura un cliente, en euros: los que se facturan en dólares se pasan con el cambio de Tesorería, como los gastos */
export function clienteEnEuros(n: number, moneda: string | null | undefined, usdEur: number): number {
  return moneda === 'USD' ? n * usdEur : n
}

/** Un gasto en euros, convirtiendo si está apuntado en dólares */
export function expenseInEuros(e: TreasuryExpense, usdEur: number): number {
  const amount = Number(e.amount) || 0
  return e.currency === 'USD' ? amount * usdEur : amount
}

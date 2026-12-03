'use client'

import { Fragment, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import {
  AlertTriangle,
  Clock,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Wallet,
  Users,
  Plus,
  Trash2,
  Check,
  CopyPlus,
  CalendarDays,
  BarChart3,
  ChevronDown,
  Undo2,
} from 'lucide-react'
import {
  TreasuryClient,
  TreasuryClientMonth,
  TreasuryExpense,
  TreasuryExtra,
  ExpenseCategory,
  EXPENSE_CATEGORIES,
  EXPENSE_LABELS,
  EXPENSE_COLORS,
  periodKey,
  periodLabel,
  previousPeriod,
  eurosPrecise,
  expenseInEuros,
  quitadosEn,
  importeEn,
  clienteEnEuros,
} from '@/lib/types/treasury'
import {
  cellsForPeriod,
  type EmployeeMonthCell,
  type EmployeesCostResponse,
  type EmployeesMonthTotalWire,
} from '@/lib/employees/payload'
import { EmployeesMonthBlock } from './EmployeesMonthBlock'
import { ApuntesComisiones } from './ApuntesComisiones'
import { EvolucionModal } from './EvolucionModal'
import { FilasDeSubencargos } from './Subencargos'

interface TreasuryBoardProps {
  clients: TreasuryClient[]
  initialMonths: TreasuryClientMonth[]
  initialExpenses: TreasuryExpense[]
  /**
   * Lo que cuesta el equipo, ya calculado por el servidor para una ventana
   * ancha de meses. No son filas de gasto: los sueldos salieron de
   * treasury_expenses en la migración 112 y ahora viven en Control empleados.
   */
  initialEmployeeCost: EmployeesCostResponse
  usdEur: number
  partners: number
}

// Sin ancho: quien lo use decide. Antes llevaba `w-full` de serie y en la
// fila de gastos ganaba sobre el `w-[78px]` del importe, dejando el campo
// del concepto con ancho cero — se veía solo el número.
const numInputBase =
  'bg-transparent hover:bg-white/[0.05] focus:bg-white/[0.08] border border-transparent focus:border-[#FF6600] rounded px-1.5 py-1 text-[13px] text-white text-right outline-none transition-colors tabular-nums placeholder:text-white/20'

const numInput = `w-full ${numInputBase}`

/**
 * Si esta pantalla sabe pintar esa categoría. Fuera del componente para que
 * los useMemo que la usan no dependan de una función nueva en cada render.
 */
function knownCategory(category: string): boolean {
  return (EXPENSE_CATEGORIES as string[]).includes(category)
}

export function TreasuryBoard({
  clients: initialClients,
  initialMonths,
  initialExpenses,
  initialEmployeeCost,
  usdEur,
  partners,
}: TreasuryBoardProps) {
  const supabase = createClient()
  const [clients, setClients] = useState(initialClients)
  const [months, setMonths] = useState(initialMonths)
  const [expenses, setExpenses] = useState(initialExpenses)
  const [offset, setOffset] = useState(0)
  const [busy, setBusy] = useState(false)
  // Qué clientes se ven en la tabla: todos, solo a los que aún falta enviar / cobrar la factura, o los quitados del mes
  const [filtro, setFiltro] = useState<'todos' | 'sin_enviar' | 'sin_cobrar' | 'quitados'>('todos')
  const [evolucionAbierta, setEvolucionAbierta] = useState(false)

  const period = useMemo(() => periodKey(offset), [offset])

  // ---------- Subencargos (migración 328) ----------
  // Pocos: se leen todos de una vez. Sin la tabla, ninguno y la pantalla sigue como antes.
  const [extras, setExtras] = useState<TreasuryExtra[]>([])
  const [sinTablaDeExtras, setSinTablaDeExtras] = useState(false)
  const [desplegados, setDesplegados] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    let vivo = true
    supabase
      .from('treasury_extras')
      .select('*')
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (!vivo) return
        if (error) setSinTablaDeExtras(true)
        else setExtras((data ?? []) as TreasuryExtra[])
      })
    return () => {
      vivo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const extrasDelMes = useMemo(() => {
    const map = new Map<string, TreasuryExtra[]>()
    for (const x of extras) if (x.period === period) map.set(x.client_id, [...(map.get(x.client_id) ?? []), x])
    return map
  }, [extras, period])
  const sumaExtras = (lista: TreasuryExtra[] | undefined, soloSinCobrar = false) =>
    (lista ?? []).reduce((s, x) => s + (soloSinCobrar && x.paid ? 0 : Number(x.amount) || 0), 0)

  // ---------- Coste del equipo ----------
  // Cacheado por mes: el servidor manda una ventana ancha y solo se pide al
  // API si alguien se va a un mes que no venía. Se guarda por clave de mes y
  // no como respuesta entera porque las respuestas llegan a trozos.
  const [employeeTotals, setEmployeeTotals] = useState<Record<string, EmployeesMonthTotalWire>>(
    () => Object.fromEntries(initialEmployeeCost.totals.map((t) => [t.period, t]))
  )
  const [employeeCells, setEmployeeCells] = useState<Record<string, EmployeeMonthCell[]>>(() =>
    Object.fromEntries(
      initialEmployeeCost.periods.map((p) => [p, cellsForPeriod(initialEmployeeCost, p)])
    )
  )
  const [employeesLoading, setEmployeesLoading] = useState(false)
  const employeeDetail = initialEmployeeCost.detail

  // ---------- Datos del mes ----------
  const monthByClient = useMemo(() => {
    const map = new Map<string, TreasuryClientMonth>()
    for (const m of months) if (m.period === period) map.set(m.client_id, m)
    return map
  }, [months, period])

  /**
   * UNA FILA CON UNA CATEGORÍA QUE LA INTERFAZ YA NO CONOCE NO PUEDE SUMAR EN
   * SILENCIO.
   * El panel de gastos pinta recorriendo EXPENSE_CATEGORIES, así que una fila
   * con otra categoría —las viejas de 'equipo', por ejemplo— no aparece en
   * ninguna sección. Si además entrara en el total, esos euros estarían
   * contados sin que nadie pueda verlos, y en el caso de los sueldos estarían
   * contados DOS VECES: una por la fila y otra por el bloque «Empleados al
   * mes», que es calculado.
   *
   * La migración 112 se lleva esas filas de la base, pero el orden entre
   * desplegar el código y pegar el SQL no lo fuerza nadie, y el «deshacer» de
   * esa misma migración las devuelve. Así que la separación se hace también
   * aquí: lo conocido suma y se pinta, y lo que quede fuera se enseña como
   * aviso con su importe. Descartarlo callando sería perder dinero en vez de
   * duplicarlo, que no es mejor.
   */
  const periodExpenses = useMemo(
    () => expenses.filter((e) => e.period === period && knownCategory(e.category)),
    [expenses, period]
  )

  /** Filas del mes con una categoría que esta interfaz ya no sabe pintar */
  const strayExpenses = useMemo(
    () => expenses.filter((e) => e.period === period && !knownCategory(e.category)),
    [expenses, period]
  )

  /** Y las de cualquier otro mes, para no decir que está limpio cuando no lo está */
  const strayOtherMonths = useMemo(
    () => expenses.filter((e) => e.period !== period && !knownCategory(e.category)).length,
    [expenses, period]
  )

  const strayTotal = useMemo(
    () => strayExpenses.reduce((s, e) => s + expenseInEuros(e, usdEur), 0),
    [strayExpenses, usdEur]
  )

  /** Los quitados de este mes (migración 373): no salen en la tabla ni suman, y se arrastran a los meses siguientes */
  const quitados = useMemo(() => quitadosEn(months, period), [months, period])

  const visibleClients = useMemo(
    () =>
      clients
        .filter((c) => !quitados.has(c.id) && (c.is_active || monthByClient.has(c.id)))
        .sort((a, b) => (a.position ?? 999) - (b.position ?? 999)),
    [clients, monthByClient, quitados]
  )

  /** Los que saldrían este mes si no estuvieran quitados: la pestaña «Quitados», para devolverlos */
  const clientesQuitados = useMemo(
    () =>
      clients
        .filter((c) => quitados.has(c.id) && (c.is_active || monthByClient.has(c.id)))
        .sort((a, b) => (a.position ?? 999) - (b.position ?? 999)),
    [clients, monthByClient, quitados]
  )

  // Los que se facturan en dólares (Portico LLC) entran en euros con el cambio de Tesorería, como los gastos en dólares
  const income = useMemo(
    () =>
      visibleClients.reduce((sum, c) => {
        const m = monthByClient.get(c.id)
        return sum + clienteEnEuros((Number(m?.fee) || 0) + (Number(m?.commission) || 0) + sumaExtras(extrasDelMes.get(c.id)), c.currency, usdEur)
      }, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibleClients, monthByClient, extrasDelMes, usdEur]
  )

  /**
   * LOS SUELDOS ENTRAN AL TOTAL POR AQUÍ, Y SOLO POR AQUÍ.
   * No hay filas de gasto que los representen —la migración 112 las sacó de
   * treasury_expenses y prohibió la categoría en la propia base—, así que este
   * sumando es la única vía. Y si alguna fila de sueldo sobreviviera, no puede
   * colarse por el otro lado: `periodExpenses` ya solo admite las categorías
   * que esta pantalla sabe pintar.
   */
  const employeesEur = employeeTotals[period]?.eur ?? 0

  const expenseTotal = useMemo(
    () => periodExpenses.reduce((s, e) => s + expenseInEuros(e, usdEur), 0) + employeesEur,
    [periodExpenses, usdEur, employeesEur]
  )

  const profit = income - expenseTotal
  const perPartner = partners > 0 ? profit / partners : profit

  /**
   * CUÁNDO LAS TRES CIFRAS DE ABAJO NO SON DEFINITIVAS.
   * Dos casos, y el segundo es el que se colaba: además de que falte el coste
   * del equipo por calcular, está el mes EN CURSO con gente que cobra por
   * horas. Ahí el sueldo que se suma es lo devengado hasta hoy —el día 6 de
   * agosto, cuatro días de trabajo— mientras que los ingresos del mes ya están
   * apuntados enteros. El beneficio y el reparto entre socios salen inflados y
   * van bajando solos según el equipo ficha. No es un error de cálculo, es un
   * mes a medias, y hay que decirlo en vez de enseñarlo como un cierre.
   */
  const employeesAccruing = employeeTotals[period]?.accruing ?? 0
  /** Falta el dato: la cifra está CORTA y por eso se apaga entera */
  const employeesPartial = !(period in employeeTotals)
  /** El dato está, pero el mes sigue corriendo: la cifra es cierta y va a moverse */
  const accruingNote =
    !employeesPartial && employeesAccruing > 0
      ? `${employeesAccruing === 1 ? 'una persona cobra' : `${employeesAccruing} personas cobran`} por horas`
      : ''
  const accruingTitle = `El mes no ha terminado: ${accruingNote} y su sueldo sube cada día que trabaja, mientras que los ingresos ya están apuntados enteros. El gasto va a crecer y el beneficio a bajar.`
  const pending = useMemo(
    () =>
      visibleClients.reduce((sum, c) => {
        const m = monthByClient.get(c.id)
        const delMes = !m || m.paid ? 0 : (Number(m.fee) || 0) + (Number(m.commission) || 0)
        return sum + clienteEnEuros(delMes + sumaExtras(extrasDelMes.get(c.id), true), c.currency, usdEur)
      }, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [visibleClients, monthByClient, extrasDelMes, usdEur]
  )

  // ---------- Evolución de los últimos 12 meses ----------
  // OJO: esta gráfica vuelve a sumar los gastos por su cuenta, NO reutiliza
  // expenseTotal. Es el sitio que se olvida al tocar el total del mes: si los
  // sueldos entraran solo arriba, la tarjeta de «Gastos» cuadraría y las doce
  // barras de aquí abajo dirían otra cosa.
  const evolution = useMemo(() => {
    const keys = Array.from({ length: 12 }, (_, i) => periodKey(offset - 11 + i))
    const monedaDe = new Map(clients.map((c) => [c.id, c.currency]))
    return keys.map((k) => {
      const inc =
        months
          .filter((m) => m.period === k)
          .reduce((s, m) => s + clienteEnEuros((Number(m.fee) || 0) + (Number(m.commission) || 0), monedaDe.get(m.client_id), usdEur), 0) +
        extras.filter((x) => x.period === k).reduce((s, x) => s + clienteEnEuros(Number(x.amount) || 0, monedaDe.get(x.client_id), usdEur), 0)
      // Mismo filtro por categoría que arriba, y por el mismo motivo: si aquí
      // entrara una fila que la interfaz no pinta, las doce barras dirían una
      // cosa y la tarjeta de «Gastos» otra.
      const exp =
        expenses
          .filter((e) => e.period === k && knownCategory(e.category))
          .reduce((s, e) => s + expenseInEuros(e, usdEur), 0) + (employeeTotals[k]?.eur ?? 0)
      return { key: k, income: inc, expense: exp }
    })
  }, [months, expenses, extras, offset, usdEur, employeeTotals, clients])

  const evoMax = Math.max(1, ...evolution.flatMap((e) => [e.income, e.expense]))

  /**
   * Los meses de la gráfica que todavía no tienen coste de equipo calculado.
   * Mientras haya alguno, las cifras de arriba están incompletas y hay que
   * decirlo: un total que se queda corto sin avisar es peor que uno que tarda.
   */
  const employeesMissing = useMemo(
    () => evolution.map((e) => e.key).filter((k) => !(k in employeeTotals)),
    [evolution, employeeTotals]
  )

  // Se piden de golpe los meses que falten. Van seguidos —son una ventana de
  // doce— así que un solo tramo los cubre todos.
  useEffect(() => {
    if (employeesMissing.length === 0) return
    const from = employeesMissing[0]
    const last = employeesMissing[employeesMissing.length - 1]
    const keys = Array.from({ length: 12 }, (_, i) => periodKey(offset - 11 + i))
    // `count`, no `months`: ahí arriba `months` son las filas de facturación
    // de los clientes y confundirlas costaría un rato.
    const count = keys.indexOf(last) - keys.indexOf(from) + 1

    let cancelled = false
    setEmployeesLoading(true)
    fetch(`/api/employees/monthly-cost?from=${from}&months=${count}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((res: EmployeesCostResponse) => {
        if (cancelled) return
        setEmployeeTotals((prev) => {
          const next = { ...prev }
          for (const t of res.totals) next[t.period] = t
          return next
        })
        if (res.detail) {
          setEmployeeCells((prev) => {
            const next = { ...prev }
            for (const p of res.periods) next[p] = cellsForPeriod(res, p)
            return next
          })
        }
      })
      .catch((err) => {
        console.error('Error trayendo el coste del equipo:', err)
        toast.error('No se ha podido calcular el coste del equipo de esos meses')
      })
      .finally(() => {
        if (!cancelled) setEmployeesLoading(false)
      })

    return () => {
      cancelled = true
    }
    // `offset` entra para poder reconstruir la ventana; `employeesMissing` ya
    // cambia con él y con lo que haya en caché.
  }, [employeesMissing, offset])

  // ---------- Guardado ----------
  async function saveMonth(clientId: string, patch: Partial<TreasuryClientMonth>): Promise<boolean> {
    const existing = monthByClient.get(clientId)
    // Tocar algo de un mes quitado (un fee, una casilla) lo devuelve: si se le apunta algo, ese mes es cliente
    if (existing?.quitado && !('quitado' in patch)) patch = { ...patch, quitado: false }
    try {
      const { data, error } = await supabase
        .from('treasury_client_months')
        .upsert(
          {
            ...(existing ? { id: existing.id } : {}),
            client_id: clientId,
            period,
            fee: existing?.fee ?? null,
            commission: existing?.commission ?? null,
            invoice_sent: existing?.invoice_sent ?? false,
            paid: existing?.paid ?? false,
            ...patch,
          },
          { onConflict: 'client_id,period' }
        )
        .select('*')
        .single()
      if (error) throw error
      const row = data as TreasuryClientMonth
      setMonths((prev) =>
        prev.some((m) => m.id === row.id)
          ? prev.map((m) => (m.id === row.id ? row : m))
          : [...prev, row]
      )
      return true
    } catch (err) {
      console.error('Error guardando el mes del cliente:', err)
      const sinColumna = 'quitado' in patch && JSON.stringify(err).includes('quitado')
      toast.error(sinColumna ? 'Falta lanzar la migración 373 (quitar clientes del mes)' : 'No se pudo guardar')
      return false
    }
  }

  /**
   * QUITAR UN CLIENTE DEL MES. No se borra el cliente ni se tocan los meses anteriores: su fila de este mes se vacía y se
   * marca, y deja de salir aquí y en los meses siguientes hasta que se devuelva desde «Quitados».
   */
  async function quitarDelMes(c: TreasuryClient) {
    const susExtras = extrasDelMes.get(c.id) ?? []
    if (susExtras.length > 0) {
      toast.error(
        `${c.name} tiene ${susExtras.length === 1 ? 'un subencargo' : `${susExtras.length} subencargos`} en ${periodLabel(period)}: quítalos antes`
      )
      return
    }
    const m = monthByClient.get(c.id)
    const importe = (Number(m?.fee) || 0) + (Number(m?.commission) || 0)
    if (importe > 0 || m?.invoice_sent || m?.paid) {
      const zoho = m?.invoice_sent ? ' Su factura de Zoho no se toca: si sobra, anúlala en Facturación.' : ''
      if (!window.confirm(`¿Quitar a ${c.name} de ${periodLabel(period)}? Se borra lo apuntado este mes (${importeEn(importe, c.currency)}).${zoho}`)) return
    }
    const antes: Partial<TreasuryClientMonth> = m
      ? { fee: m.fee, commission: m.commission, invoice_sent: m.invoice_sent, paid: m.paid, quitado: false }
      : { quitado: false }
    const ok = await saveMonth(c.id, { fee: null, commission: null, invoice_sent: false, paid: false, quitado: true })
    if (!ok) return
    toast.success(`${c.name} fuera de ${periodLabel(period)}`, {
      description: 'Tampoco saldrá en los meses siguientes. Lo puedes devolver desde «Quitados».',
      action: { label: 'Deshacer', onClick: () => void saveMonth(c.id, antes) },
    })
  }

  async function devolverAlMes(c: TreasuryClient) {
    if (await saveMonth(c.id, { quitado: false })) toast.success(`${c.name} vuelve a ${periodLabel(period)}`)
  }

  async function saveClient(id: string, patch: Partial<TreasuryClient>) {
    const { error } = await supabase.from('treasury_clients').update(patch).eq('id', id)
    if (error) {
      console.error('Error guardando el cliente:', error)
      toast.error('No se pudo guardar el cliente')
      return
    }
    setClients((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }

  /** Alta rápida: se crea la fila y se rellena en la propia tabla */
  async function addClient() {
    const nextPos = Math.max(0, ...clients.map((c) => c.position ?? 0)) + 1
    const { data, error } = await supabase
      .from('treasury_clients')
      .insert({ name: 'Nuevo cliente', is_active: true, position: nextPos })
      .select('*')
      .single()
    if (error) {
      console.error('Error creando cliente:', error)
      toast.error('No se pudo crear el cliente')
      return
    }
    setClients((prev) => [...prev, data as TreasuryClient])
    toast.success('Cliente añadido: ponle nombre y su fee')
  }

  async function saveExpense(id: string, patch: Partial<TreasuryExpense>) {
    const { error } = await supabase.from('treasury_expenses').update(patch).eq('id', id)
    if (error) {
      console.error('Error guardando gasto:', error)
      toast.error('No se pudo guardar el gasto')
      return
    }
    setExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  }

  async function addExpense(category: ExpenseCategory) {
    const { data, error } = await supabase
      .from('treasury_expenses')
      .insert({
        period,
        category,
        concept: 'Nuevo gasto',
        amount: 0,
        // Ya no hay rama para 'equipo': los sueldos no se apuntan aquí. Si
        // vuelve a hacer falta, no es esto lo que hay que tocar sino Control
        // empleados, o el mes se contaría dos veces.
        currency: 'EUR',
        is_recurring: category === 'software',
      })
      .select('*')
      .single()
    if (error) {
      console.error('Error creando gasto:', error)
      toast.error('No se pudo añadir')
      return
    }
    setExpenses((prev) => [...prev, data as TreasuryExpense])
  }

  async function removeExpense(id: string) {
    const { error } = await supabase.from('treasury_expenses').delete().eq('id', id)
    if (error) {
      toast.error('No se pudo borrar')
      return
    }
    setExpenses((prev) => prev.filter((e) => e.id !== id))
  }

  /**
   * Arranca el mes copiando lo del anterior: el fee de cada cliente activo
   * y los gastos marcados como recurrentes. Las comisiones no se copian —
   * varían cada mes y arrastrarlas induciría a error.
   */
  async function copyFromPrevious() {
    const prev = previousPeriod(period)
    setBusy(true)
    try {
      const prevMonths = months.filter((m) => m.period === prev)

      // Todo cliente activo que facturara el mes pasado entra este mes con
      // el mismo fee, incluidos los dados de alta hace poco. Se rellenan
      // también las filas que ya existan vacías: si no, un cliente al que
      // se le abrió el mes sin importe se quedaba fuera para siempre.
      // Lo que ya tiene fee puesto no se toca, y las comisiones nunca se
      // arrastran: cambian cada mes.
      // No se filtra por «activo»: esa marca viene del Excel y no es de
      // fiar — hay clientes marcados como inactivos que facturaron el mes
      // pasado, y se quedaban fuera. Lo que decide es el hecho: si te
      // facturó el mes anterior, sigue siendo cliente este mes.
      const newMonths = clients
        .map((c) => {
          // Al quitado no se le trae: si se quitó, es que ya no factura
          if (quitados.has(c.id)) return null
          const existing = monthByClient.get(c.id)
          if (existing && existing.fee != null) return null
          const fee = prevMonths.find((m) => m.client_id === c.id)?.fee ?? c.default_fee ?? null
          if (fee == null) return null
          return {
            ...(existing ? { id: existing.id } : {}),
            client_id: c.id,
            period,
            fee,
            commission: existing?.commission ?? null,
            invoice_sent: existing?.invoice_sent ?? false,
            paid: existing?.paid ?? false,
          }
        })
        .filter(Boolean) as Array<Record<string, unknown>>

      if (newMonths.length > 0) {
        const { data, error } = await supabase
          .from('treasury_client_months')
          .upsert(newMonths, { onConflict: 'client_id,period' })
          .select('*')
        if (error) throw error
        const rows = (data as TreasuryClientMonth[]) ?? []
        setMonths((prev2) => {
          const byId = new Map(prev2.map((m) => [m.id, m]))
          for (const r of rows) byId.set(r.id, r)
          return [...byId.values()]
        })
      }

      // Ya no arrastra sueldos: las filas de «equipo» eran todas recurrentes y
      // este botón las recreaba cada mes. Salieron de la tabla en la migración
      // 112 y la categoría dejó de existir en el CHECK, así que aquí no queda
      // nada de equipo que copiar. El bloque «Empleados al mes» no necesita
      // que nadie le traiga nada: se calcula solo para cualquier mes.
      const already = new Set(periodExpenses.map((e) => `${e.category}|${e.concept}`))
      const newExpenses = expenses
        // El filtro por categoría no es de adorno: si quedara viva alguna fila
        // de sueldos —todas eran recurrentes—, este botón la recrearía cada
        // mes y volvería a llenar la tabla de lo que la 112 vino a sacar.
        .filter((e) => e.period === prev && e.is_recurring && knownCategory(e.category))
        .filter((e) => !already.has(`${e.category}|${e.concept}`))
        .map((e) => ({
          period,
          category: e.category,
          concept: e.concept,
          amount: e.amount,
          currency: e.currency,
          is_recurring: true,
        }))

      if (newExpenses.length > 0) {
        const { data, error } = await supabase
          .from('treasury_expenses')
          .insert(newExpenses)
          .select('*')
        if (error) throw error
        setExpenses((prev2) => [...prev2, ...((data as TreasuryExpense[]) ?? [])])
      }

      const total = newMonths.length + newExpenses.length
      toast.success(
        total > 0
          ? `Traído de ${periodLabel(prev)}: ${newMonths.length} clientes, ${newExpenses.length} gastos`
          : 'No había nada nuevo que traer'
      )
    } catch (err) {
      console.error('Error copiando del mes anterior:', err)
      toast.error('No se pudo traer el mes anterior')
    } finally {
      setBusy(false)
    }
  }

  /** Fee + comisiones del mes, sin los subencargos: es lo que lleva la factura del mes */
  const totalDelMes = (c: TreasuryClient) => {
    const m = monthByClient.get(c.id)
    return (Number(m?.fee) || 0) + (Number(m?.commission) || 0)
  }
  /** Lo que nos paga el cliente este mes: el mes y sus subencargos */
  const totalDe = (c: TreasuryClient) => totalDelMes(c) + sumaExtras(extrasDelMes.get(c.id))
  // Solo cuentan los clientes con algo que facturar este mes: los demás no tienen nada que enviar ni cobrar. Un subencargo sin
  // enviar o sin cobrar también cuenta: es otra factura
  const faltaEnviar = (c: TreasuryClient) =>
    (totalDelMes(c) > 0 && !monthByClient.get(c.id)?.invoice_sent) || (extrasDelMes.get(c.id) ?? []).some((x) => Number(x.amount) > 0 && !x.invoice_sent)
  const faltaCobrar = (c: TreasuryClient) =>
    (totalDelMes(c) > 0 && !monthByClient.get(c.id)?.paid) || (extrasDelMes.get(c.id) ?? []).some((x) => Number(x.amount) > 0 && !x.paid)
  const sinEnviar = visibleClients.filter(faltaEnviar).length
  const sinCobrar = visibleClients.filter(faltaCobrar).length
  // Si se devuelve el último quitado, la pestaña desaparece y se vuelve a «Todos»
  const filtroReal = filtro === 'quitados' && clientesQuitados.length === 0 ? 'todos' : filtro
  const shownClients =
    filtroReal === 'quitados'
      ? clientesQuitados
      : visibleClients.filter((c) => {
          if (filtroReal === 'sin_enviar') return faltaEnviar(c)
          if (filtroReal === 'sin_cobrar') return faltaCobrar(c)
          return true
        })

  function desplegar(id: string) {
    setDesplegados((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function guardarSubencargo(id: string, cambio: Partial<TreasuryExtra>) {
    const antes = extras
    setExtras((prev) => prev.map((x) => (x.id === id ? { ...x, ...cambio } : x)))
    const { error } = await supabase.from('treasury_extras').update(cambio).eq('id', id)
    if (error) {
      setExtras(antes)
      toast.error('No se ha podido guardar el subencargo')
    }
  }

  async function anadirSubencargo(clientId: string, concept: string, amount: number): Promise<boolean> {
    const { data, error } = await supabase.from('treasury_extras').insert({ client_id: clientId, period, concept, amount }).select('*').single()
    if (error || !data) {
      toast.error(sinTablaDeExtras ? 'Falta lanzar la migración 328 (subencargos)' : 'No se ha podido añadir el subencargo')
      return false
    }
    setExtras((prev) => [...prev, data as TreasuryExtra])
    return true
  }

  async function borrarSubencargo(x: TreasuryExtra) {
    const aviso = x.zoho_invoice_id
      ? `¿Quitar «${x.concept}» de Tesorería? Su factura de Zoho NO se borra: si sobra, anúlala en Facturación.`
      : `¿Quitar «${x.concept}» (${eurosPrecise(Number(x.amount))})?`
    if (!window.confirm(aviso)) return
    const { error } = await supabase.from('treasury_extras').delete().eq('id', x.id)
    if (error) {
      toast.error('No se ha podido quitar')
      return
    }
    setExtras((prev) => prev.filter((y) => y.id !== x.id))
  }

  return (
    <div className="flex flex-col gap-3 min-w-0 lg:h-full">
      {/* ---------------- Lo pactado con cada cliente ----------------
          Arriba del todo y plegado: es la referencia que se consulta antes de
          facturar, no lo que se viene a hacer aquí todos los días. */}
      <ApuntesComisiones
        nombrePorCliente={new Map(clients.map((c) => [c.id, c.name]))}
      />

      {/* Navegación de mes */}
      <div className="flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-1.5 py-1">
          <button
            onClick={() => setOffset((o) => o - 1)}
            className="h-7 w-7 flex items-center justify-center rounded-full text-white/60 hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <AnimatePresence mode="wait">
            <motion.span
              key={period}
              initial={{ opacity: 0, y: -3 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 3 }}
              transition={{ duration: 0.15 }}
              className="text-[14px] font-semibold text-white px-2 capitalize whitespace-nowrap flex items-center gap-1.5"
            >
              <CalendarDays className="h-3.5 w-3.5 text-[#FF6600]" />
              {periodLabel(period)}
            </motion.span>
          </AnimatePresence>
          <button
            onClick={() => setOffset((o) => o + 1)}
            className="h-7 w-7 flex items-center justify-center rounded-full text-white/60 hover:text-white hover:bg-white/[0.06] transition-colors"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {offset !== 0 && (
            <button
              onClick={() => setOffset(0)}
              className="text-[11px] text-white/40 hover:text-white px-2 transition-colors"
            >
              Este mes
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setEvolucionAbierta(true)}
          title="Ingresos, gastos y beneficio de los últimos 12 meses"
          className="h-9 px-4 rounded-full border border-white/10 bg-white/[0.03] text-white/80 text-[13px] font-medium flex items-center gap-2 hover:bg-white/[0.06] hover:border-white/20 transition-colors"
        >
          <BarChart3 className="h-4 w-4 text-[#FF6600]" />
          Evolución
        </button>
        <button
          onClick={copyFromPrevious}
          disabled={busy}
          title="Copiar los fees de los clientes activos y los gastos recurrentes del mes anterior"
          className="h-9 px-4 rounded-full border border-white/10 bg-white/[0.03] text-white/80 text-[13px] font-medium flex items-center gap-2 hover:bg-white/[0.06] hover:border-white/20 transition-colors disabled:opacity-50"
        >
          <CopyPlus className="h-4 w-4" />
          {busy ? 'Trayendo...' : 'Traer del mes anterior'}
        </button>
        </div>
      </div>

      {/* Resultado del mes */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 flex-shrink-0">
        {[
          {
            icon: TrendingUp,
            label: 'Ingresos',
            value: eurosPrecise(income),
            tone: 'text-green-300',
            chip: 'bg-green-400/15 text-green-300',
            // Los ingresos no dependen del coste del equipo: nunca quedan a medias
            partial: false,
            note: '',
            hint: income > 0 ? (pending > 0 ? `${eurosPrecise(pending)} sin cobrar` : 'Todo cobrado') : 'Nada facturado todavía',
          },
          {
            icon: TrendingDown,
            label: 'Gastos',
            value: eurosPrecise(expenseTotal),
            tone: 'text-red-300',
            chip: 'bg-red-400/15 text-red-300',
            partial: employeesPartial,
            note: accruingNote && `sin cerrar: ${accruingNote}`,
            hint: income > 0 ? `${Math.round((expenseTotal / income) * 100)} % de lo facturado` : '',
          },
          {
            icon: Wallet,
            label: 'Beneficio',
            value: eurosPrecise(profit),
            tone: profit >= 0 ? 'text-white' : 'text-red-300',
            chip: 'bg-white/10 text-white/80',
            partial: employeesPartial,
            note: accruingNote && 'sin cerrar: bajará según fichen',
            hint: income > 0 ? `Margen del ${Math.round((profit / income) * 100)} %` : '',
          },
          {
            icon: Users,
            label: `Para cada socio (÷${partners})`,
            value: eurosPrecise(perPartner),
            tone: 'text-[#FF8A3D]',
            chip: 'bg-[#FF6600]/20 text-[#FF8A3D]',
            partial: employeesPartial,
            note: accruingNote && 'sin cerrar: bajará según fichen',
            hint: '',
          },
        ].map((k, i) => (
          <div
            key={k.label}
            className={`rounded-2xl border px-3 py-2.5 sm:px-4 sm:py-3 ${
              i === 3
                ? 'border-[#FF6600]/35 bg-gradient-to-br from-[#FF6600]/[0.10] to-white/[0.02]'
                : 'border-white/10 bg-white/[0.025]'
            }`}
          >
            <p className="text-[11px] font-medium text-white/50 flex items-center gap-2">
              <span className={`h-6 w-6 rounded-lg flex items-center justify-center ${k.chip}`}>
                <k.icon className="h-3.5 w-3.5" />
              </span>
              {k.label}
            </p>
            {/* Dos cosas distintas y se dicen distinto. Si FALTA el coste del
                equipo, la cifra está corta y se apaga entera. Si el dato está
                pero el mes sigue corriendo —hay quien cobra por horas y lleva
                cuatro días trabajados mientras los ingresos ya están apuntados
                enteros—, la cifra es cierta pero se va a mover, y eso se avisa
                debajo en vez de enseñarla como un cierre. Un beneficio del mes
                en curso leído como definitivo se lleva por delante el reparto
                entre socios. */}
            <p
              className={`font-bold text-[21px] sm:text-[28px] leading-tight mt-1 sm:mt-1.5 tabular-nums tracking-tight ${k.tone} ${
                k.partial ? 'opacity-50' : ''
              }`}
              title={k.partial ? 'Falta por sumar el coste del equipo de este mes' : undefined}
            >
              {k.value}
            </p>
            {k.note ? (
              <p
                className="mt-0.5 text-[11px] text-yellow-400/90 truncate flex items-center gap-1"
                title={accruingTitle}
              >
                <Clock className="h-3 w-3 flex-shrink-0" />
                {k.note}
              </p>
            ) : (
              <p className="mt-0.5 text-[11px] text-white/35 truncate">{k.hint || '\u00A0'}</p>
            )}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:flex-1 lg:min-h-0 lg:overflow-y-auto xl:grid-cols-[1.35fr_1fr] xl:overflow-hidden">
        {/* Clientes */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] flex flex-col min-h-0 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/[0.06] flex flex-wrap items-center gap-y-2 flex-shrink-0">
            <h3 className="text-[11px] font-semibold text-white/55 uppercase tracking-wider flex items-center gap-2">
              Clientes · {periodLabel(period)}
              <button
                type="button"
                onClick={addClient}
                title="Dar de alta un cliente nuevo"
                className="normal-case tracking-normal text-[11px] font-medium text-white/45 hover:text-white transition-colors flex items-center gap-1"
              >
                <Plus className="h-3 w-3" /> Nuevo
              </button>
            </h3>
            <div className="flex items-center gap-1 mr-auto ml-3 max-sm:order-3 max-sm:ml-0 max-sm:w-full max-sm:overflow-x-auto">
              {([
                ['todos', 'Todos', visibleClients.length],
                ['sin_enviar', 'Sin enviar', sinEnviar],
                ['sin_cobrar', 'Sin cobrar', sinCobrar],
                ['quitados', 'Quitados', clientesQuitados.length],
              ] as const).filter(([id, , n]) => id !== 'quitados' || n > 0).map(([id, label, n]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltro(id)}
                  title={id === 'quitados' ? `Clientes quitados de ${periodLabel(period)}: desde aquí se devuelven` : undefined}
                  className={`h-6 px-2.5 rounded-full text-[11px] font-medium normal-case tracking-normal flex items-center gap-1.5 transition-colors ${
                    filtroReal === id ? 'bg-white/12 bg-white/10 text-white' : 'text-white/45 hover:text-white hover:bg-white/[0.05]'
                  }`}
                >
                  {label}
                  <span className="text-[10px] tabular-nums text-white/40">{n}</span>
                </button>
              ))}
            </div>
            {income > 0 &&
              (pending > 0 ? (
                <span className="text-[11px] text-yellow-300 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-yellow-400" />
                  {eurosPrecise(pending)} sin cobrar
                </span>
              ) : (
                <span className="text-[11px] text-green-300/80 flex items-center gap-1.5">
                  <Check className="h-3 w-3" /> Todo cobrado
                </span>
              ))}
          </div>

          <div className="flex-1 overflow-auto">
            <table className="w-full text-[12px] border-collapse">
              <thead className="sticky top-0 bg-[#0d0d0d] z-10">
                <tr>
                  <th className="text-left px-2.5 py-1.5 text-[10px] font-semibold text-white/45 uppercase tracking-wider border-b border-white/10">
                    Cliente
                  </th>
                  <th className="text-center px-1 py-1.5 text-[10px] font-semibold text-white/45 uppercase tracking-wider border-b border-white/10 w-[44px]">
                    Día
                  </th>
                  <th className="text-right px-1 py-1.5 text-[10px] font-semibold text-white/45 uppercase tracking-wider border-b border-white/10 w-[92px]">
                    Fee
                  </th>
                  <th className="text-right px-1 py-1.5 text-[10px] font-semibold text-white/45 uppercase tracking-wider border-b border-white/10 w-[92px]">
                    Comisiones
                  </th>
                  <th className="text-right px-2 py-1.5 text-[10px] font-semibold text-white/45 uppercase tracking-wider border-b border-white/10 w-[92px]">
                    Total
                  </th>
                  <th className="text-center px-1 py-1.5 text-[10px] font-semibold text-white/45 uppercase tracking-wider border-b border-white/10 w-[62px]">
                    Enviado
                  </th>
                  <th className="text-center px-1 py-1.5 text-[10px] font-semibold text-white/45 uppercase tracking-wider border-b border-white/10 w-[60px]">
                    Cobrado
                  </th>
                </tr>
              </thead>
              <tbody>
                {shownClients.map((c) => {
                  const m = monthByClient.get(c.id)
                  const total = totalDe(c)
                  const susExtras = extrasDelMes.get(c.id) ?? []
                  const abierto = desplegados.has(c.id)
                  return (
                    <Fragment key={c.id}>
                    <tr
                      key={c.id}
                      // Verde al marcar cobrado: al repasar el mes se ve de
                      // un vistazo lo que ya ha entrado sin leer casilla a
                      // casilla.
                      className={`border-b border-white/[0.04] group transition-colors hover:bg-white/[0.03] ${
                        m?.paid
                          ? 'bg-green-500/[0.07]'
                          : m?.invoice_sent
                            ? 'bg-yellow-400/[0.06]'
                            : ''
                      } ${total === 0 ? 'opacity-55 hover:opacity-100' : ''}`}
                    >
                      <td className="px-1.5 py-1 text-white font-medium">
                        <span className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => desplegar(c.id)}
                            className={`shrink-0 h-5 w-5 rounded flex items-center justify-center transition-colors ${susExtras.length > 0 ? 'text-[#FF8A3D] hover:bg-[#FF6600]/10' : 'text-white/20 hover:text-white/60 hover:bg-white/[0.05]'}`}
                            title={abierto ? 'Plegar los subencargos' : 'Subencargos: creatividades, packaging, estudios… que se facturan aparte'}
                          >
                            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${abierto ? '' : '-rotate-90'}`} />
                          </button>
                          <input
                            defaultValue={c.name}
                            key={`name-${c.id}`}
                            onBlur={(e) => {
                              const v = e.target.value.trim()
                              if (v && v !== c.name) saveClient(c.id, { name: v })
                            }}
                            className="min-w-0 flex-1 bg-transparent hover:bg-white/[0.05] focus:bg-white/[0.08] border border-transparent focus:border-[#FF6600] rounded px-1.5 py-1 text-[12px] text-white font-medium outline-none transition-colors"
                          />
                          {c.currency === 'USD' && (
                            <span className="shrink-0 rounded px-1 text-[9px] font-semibold text-sky-300 bg-sky-400/10" title="Se factura en dólares: fee y comisión van en $">
                              USD
                            </span>
                          )}
                          {susExtras.length > 0 && (
                            <button type="button" onClick={() => desplegar(c.id)} className="shrink-0 text-[10px] text-[#FF8A3D] hover:underline" title={susExtras.map((x) => `${x.concept}: ${eurosPrecise(Number(x.amount))}`).join('\n')}>
                              {susExtras.length} {susExtras.length === 1 ? 'subencargo' : 'subencargos'}
                            </button>
                          )}
                          {filtroReal === 'quitados' ? (
                            <button
                              type="button"
                              onClick={() => void devolverAlMes(c)}
                              className="shrink-0 h-5 px-1.5 rounded flex items-center gap-1 text-[10px] font-medium text-[#FF8A3D] hover:bg-[#FF6600]/10 transition-colors"
                              title={`Volver a poner a ${c.name} en ${periodLabel(period)}`}
                            >
                              <Undo2 className="h-3 w-3" /> Devolver
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void quitarDelMes(c)}
                              className="shrink-0 h-5 w-5 rounded flex items-center justify-center text-white/30 hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 transition"
                              title={`Quitar a ${c.name} de ${periodLabel(period)} (el cliente no se borra)`}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </span>
                      </td>
                      <td className="px-1 py-1">
                        <input
                          defaultValue={c.payment_day != null ? String(c.payment_day) : ''}
                          key={`day-${c.id}`}
                          onBlur={(e) => {
                            const v = e.target.value.trim()
                            const parsed = v === '' ? null : Math.round(Number(v))
                            if (parsed !== null && (Number.isNaN(parsed) || parsed < 1 || parsed > 31)) {
                              toast.error('El día de pago va del 1 al 31')
                              e.target.value = c.payment_day != null ? String(c.payment_day) : ''
                              return
                            }
                            if ((c.payment_day ?? null) === parsed) return
                            saveClient(c.id, { payment_day: parsed })
                          }}
                          inputMode="numeric"
                          placeholder="—"
                          className="w-full bg-transparent hover:bg-white/[0.05] focus:bg-white/[0.08] border border-transparent focus:border-[#FF6600] rounded px-1 py-1 text-[11px] text-white/60 text-center outline-none transition-colors tabular-nums placeholder:text-white/20"
                        />
                      </td>
                      <td className="px-1 py-1.5">
                        <input
                          defaultValue={m?.fee != null ? String(m.fee) : ''}
                          key={`fee-${c.id}-${period}`}
                          onBlur={(e) => {
                            const v = e.target.value.trim()
                            const parsed = v === '' ? null : Number(v.replace(',', '.'))
                            if (parsed !== null && Number.isNaN(parsed)) return
                            if ((m?.fee ?? null) === parsed) return
                            saveMonth(c.id, { fee: parsed })
                          }}
                          inputMode="decimal"
                          placeholder="—"
                          className={numInput}
                        />
                      </td>
                      <td className="px-1 py-1">
                        <input
                          defaultValue={m?.commission != null ? String(m.commission) : ''}
                          key={`com-${c.id}-${period}`}
                          onBlur={(e) => {
                            const v = e.target.value.trim()
                            const parsed = v === '' ? null : Number(v.replace(',', '.'))
                            if (parsed !== null && Number.isNaN(parsed)) return
                            if ((m?.commission ?? null) === parsed) return
                            saveMonth(c.id, { commission: parsed })
                          }}
                          inputMode="decimal"
                          placeholder="—"
                          className={numInput}
                        />
                      </td>
                      <td
                        className="px-2 py-1 text-right text-white font-semibold tabular-nums"
                        title={c.currency === 'USD' && total > 0 ? `Se factura en dólares. En los totales: ${eurosPrecise(total * usdEur)} (cambio ${usdEur})` : undefined}
                      >
                        {total > 0 ? importeEn(total, c.currency) : <span className="text-white/20">—</span>}
                      </td>
                      <td className="px-1 py-1 text-center">
                        <button
                          type="button"
                          onClick={() => saveMonth(c.id, { invoice_sent: !m?.invoice_sent })}
                          className={`h-5 w-5 rounded border flex items-center justify-center transition-colors mx-auto ${
                            m?.invoice_sent
                              ? 'bg-yellow-400/25 border-yellow-400/60 text-yellow-300'
                              : 'border-white/15 text-transparent hover:border-white/35'
                          }`}
                          title={m?.invoice_sent ? 'Factura enviada' : 'Marcar como enviada'}
                        >
                          <Check className="h-3 w-3" />
                        </button>
                      </td>
                      <td className="px-1 py-1 text-center">
                        <button
                          type="button"
                          onClick={() => saveMonth(c.id, { paid: !m?.paid })}
                          className={`h-5 w-5 rounded border flex items-center justify-center transition-colors mx-auto ${
                            m?.paid
                              ? 'bg-green-500/25 border-green-500/50 text-green-300'
                              : 'border-white/15 text-transparent hover:border-white/35'
                          }`}
                          title={m?.paid ? 'Cobrado' : 'Marcar como cobrado'}
                        >
                          <Check className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                    {abierto && (
                      <FilasDeSubencargos
                        subencargos={susExtras}
                        onGuardar={(id, cambio) => void guardarSubencargo(id, cambio)}
                        onAnadir={(concepto, importe) => anadirSubencargo(c.id, concepto, importe)}
                        onBorrar={(x) => void borrarSubencargo(x)}
                      />
                    )}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot className="sticky bottom-0 bg-[#0d0d0d]">
                <tr>
                  <td
                    colSpan={4}
                    className="px-2.5 py-2 text-[11px] uppercase tracking-wider text-white/40 border-t border-white/10"
                  >
                    Total facturado
                  </td>
                  <td className="px-2 py-2 text-right text-green-300 font-bold tabular-nums border-t border-white/10">
                    {eurosPrecise(income)}
                  </td>
                  <td className="border-t border-white/10" />
                  <td className="border-t border-white/10" />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Gastos */}
        <div className="rounded-2xl border border-white/10 bg-white/[0.02] flex flex-col min-h-0 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between flex-shrink-0">
            <h3 className="text-[11px] font-semibold text-white/55 uppercase tracking-wider">
              Gastos · {periodLabel(period)}
            </h3>
            <span className="text-[11px] text-white/35">cambio USD {usdEur}</span>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-2.5">
            {/* Va el primero, en el sitio exacto que ocupaba la categoría
                «Equipo»: es el gasto más grande del mes y lo primero que se
                mira. La diferencia es que ya no son filas, es un cálculo. */}
            <EmployeesMonthBlock
              period={period}
              total={employeeTotals[period] ?? null}
              cells={employeeCells[period] ?? []}
              detail={employeeDetail}
              usdEur={usdEur}
              loading={employeesLoading}
              pendingSetup={initialEmployeeCost.pendingSetup}
            />

            {/* Filas con una categoría que esta pantalla ya no pinta —las
                viejas de «equipo» si la migración 112 todavía no se ha
                pegado, o si alguien ha deshecho la importación—. No suman al
                total (los sueldos ya entran por el bloque de arriba y se
                contarían dos veces), pero tampoco se callan: el importe está
                escrito en la base y quien mira el mes tiene que saberlo. */}
            {(strayExpenses.length > 0 || strayOtherMonths > 0) && (
              <div className="rounded-lg border border-yellow-500/30 bg-yellow-400/[0.06] px-2.5 py-2">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-yellow-200">
                  <AlertTriangle className="h-3 w-3 flex-shrink-0" />
                  Gastos con una categoría retirada
                </p>
                <p className="mt-1 text-[10px] text-white/55 leading-relaxed">
                  {strayExpenses.length > 0 ? (
                    <>
                      {strayExpenses.length}{' '}
                      {strayExpenses.length === 1 ? 'fila' : 'filas'} de {periodLabel(period)} por{' '}
                      <strong className="text-white/80">{eurosPrecise(strayTotal)}</strong>. No
                      están sumadas arriba: si son sueldos, ya entran por «Empleados al mes» y
                      contarlas otra vez doblaría el gasto del mes.
                    </>
                  ) : (
                    <>
                      Este mes no tiene ninguna, pero quedan {strayOtherMonths} en otros meses.
                    </>
                  )}{' '}
                  Lanza la migración 112 o cámbialas de categoría en la base.
                </p>
                {strayExpenses.length > 0 && (
                  <div className="mt-1.5 space-y-0.5">
                    {strayExpenses.map((e) => (
                      <p
                        key={e.id}
                        className="flex items-center justify-between gap-2 text-[10px] text-white/45"
                      >
                        <span className="truncate">
                          {e.concept} · {e.category}
                        </span>
                        <span className="tabular-nums flex-shrink-0">
                          {eurosPrecise(expenseInEuros(e, usdEur))}
                        </span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {EXPENSE_CATEGORIES.map((cat) => {
              const rows = periodExpenses.filter((e) => e.category === cat)
              const subtotal = rows.reduce((s, e) => s + expenseInEuros(e, usdEur), 0)
              return (
                <div key={cat} className="rounded-xl border border-white/[0.06] bg-white/[0.015] p-2.5" style={{ borderLeft: `3px solid ${EXPENSE_COLORS[cat]}` }}>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="flex items-center gap-1.5 text-[12px] font-semibold text-white/75">
                      <span
                        className="h-2 w-2 rounded-sm"
                        style={{ backgroundColor: EXPENSE_COLORS[cat] }}
                      />
                      {EXPENSE_LABELS[cat]}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="text-[12px] font-medium text-white/65 tabular-nums">
                        {eurosPrecise(subtotal)}
                      </span>
                      <button
                        type="button"
                        onClick={() => addExpense(cat)}
                        className="h-6 w-6 rounded-md flex items-center justify-center text-white/45 hover:text-white bg-white/[0.04] hover:bg-[#FF6600]/30 transition-colors"
                        title={`Añadir gasto de ${EXPENSE_LABELS[cat].toLowerCase()}`}
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </span>
                  </div>

                  {rows.length === 0 ? (
                    <p className="text-[11px] text-white/25 pl-1">Sin gastos · pulsa + para añadir uno</p>
                  ) : (
                    <div className="space-y-0.5">
                      {rows.map((e) => (
                        <div
                          key={e.id}
                          className="group flex items-center gap-1 rounded px-1 py-0.5 hover:bg-white/[0.03] transition-colors"
                        >
                          <input
                            defaultValue={e.concept}
                            onBlur={(ev) => {
                              const v = ev.target.value.trim()
                              if (v && v !== e.concept) saveExpense(e.id, { concept: v })
                            }}
                            placeholder="Concepto"
                            className="flex-1 min-w-[80px] bg-transparent hover:bg-white/[0.05] focus:bg-white/[0.08] border border-transparent focus:border-[#FF6600] rounded px-1.5 py-1 text-[12px] text-white/80 outline-none transition-colors placeholder:text-white/20"
                          />
                          <input
                            defaultValue={String(e.amount)}
                            onBlur={(ev) => {
                              const parsed = Number(ev.target.value.replace(',', '.')) || 0
                              if (parsed !== Number(e.amount)) saveExpense(e.id, { amount: parsed })
                            }}
                            inputMode="decimal"
                            className={`${numInputBase} w-[74px] flex-shrink-0`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              saveExpense(e.id, { currency: e.currency === 'EUR' ? 'USD' : 'EUR' })
                            }
                            className="w-6 flex-shrink-0 text-[11px] font-semibold text-white/45 hover:text-white transition-colors"
                            title="Cambiar divisa"
                          >
                            {e.currency === 'USD' ? '$' : '€'}
                          </button>
                          {/* En dólares se enseña también el equivalente, que es
                              lo que suma al total del mes */}
                          <span className="w-[62px] flex-shrink-0 text-right text-[10px] text-white/30 tabular-nums">
                            {e.currency === 'USD' ? eurosPrecise(expenseInEuros(e, usdEur)) : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeExpense(e.id)}
                            className="h-5 w-5 flex-shrink-0 rounded flex items-center justify-center text-white/20 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          <div className="px-4 py-3 border-t border-white/10 bg-white/[0.02] flex items-center justify-between flex-shrink-0">
            <span className="text-[11px] uppercase tracking-wider text-white/40">
              Total gastos
            </span>
            <span className="text-red-300 font-bold text-[18px] tabular-nums">{eurosPrecise(expenseTotal)}</span>
          </div>
        </div>
      </div>

      {evolucionAbierta && (
        <EvolucionModal
          datos={evolution}
          periodoActual={period}
          incompleto={employeesMissing.length > 0}
          onSelect={(i) => {
            setOffset((o) => o + (i - 11))
            setEvolucionAbierta(false)
          }}
          onClose={() => setEvolucionAbierta(false)}
        />
      )}
    </div>
  )
}

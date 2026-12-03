'use client'

import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react'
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
  CopyPlus,
  CalendarDays,
  BarChart3,
  ChevronDown,
  Undo2,
  Search,
  HandCoins,
  History,
  Repeat,
  type LucideIcon,
} from 'lucide-react'
import { BarraReparto, CabeceraTarjeta, Iniciales, Pastilla, Tarjeta, velo } from '@/components/contabilidad/ui'
import { COLOR_ESTADO, type TonoEstado } from '@/lib/estilo/denso'
import { BotonEstado, Variacion, campoEnLinea, campoNumero, dinero } from './piezas'
import {
  TreasuryClient,
  TreasuryClientMonth,
  TreasuryExpense,
  TreasuryExtra,
  ExpenseCategory,
  EXPENSE_CATEGORIES,
  EXPENSE_LABELS,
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
  const [filtro, setFiltro] = useState<'todos' | 'sin_enviar' | 'sin_cobrar' | 'vencidos' | 'quitados'>('todos')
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

  // ---------- Para el día a día ----------
  const prevPeriod = previousPeriod(period)
  const mesCorto = (p: string) => periodLabel(p).split(' ')[0]
  /** El mes anterior, para comparar cada cliente y las cifras de arriba */
  const prevMonthByClient = useMemo(() => {
    const map = new Map<string, TreasuryClientMonth>()
    for (const m of months) if (m.period === prevPeriod) map.set(m.client_id, m)
    return map
  }, [months, prevPeriod])
  // `evolution` acaba en el mes que se mira: el penúltimo es el anterior
  const anterior = evolution[evolution.length - 2] ?? { income: 0, expense: 0 }

  /** Cómo va el cobro del mes, en euros: cobrado, enviado y sin cobrar, y por enviar */
  const cobro = useMemo(() => {
    let cobrado = 0
    let enviado = 0
    let porEnviar = 0
    const sumar = (v: number, paid: boolean, sent: boolean) => {
      if (!(v > 0)) return
      if (paid) cobrado += v
      else if (sent) enviado += v
      else porEnviar += v
    }
    for (const c of visibleClients) {
      const m = monthByClient.get(c.id)
      sumar(clienteEnEuros((Number(m?.fee) || 0) + (Number(m?.commission) || 0), c.currency, usdEur), Boolean(m?.paid), Boolean(m?.invoice_sent))
      for (const x of extrasDelMes.get(c.id) ?? []) sumar(clienteEnEuros(Number(x.amount) || 0, c.currency, usdEur), x.paid, x.invoice_sent)
    }
    return { cobrado, enviado, porEnviar, total: cobrado + enviado + porEnviar }
  }, [visibleClients, monthByClient, extrasDelMes, usdEur])

  /**
   * CUÁNDO TOCA COBRAR A CADA UNO: su «Día» de pago en el mes que se mira. Rojo si ya pasó y no está cobrado, ámbar si es esta semana.
   * Sin día de pago no se dice nada (no se inventa).
   */
  const vencimientoDe = (c: TreasuryClient): { dias: number; texto: string; tono: TonoEstado } | null => {
    const m = monthByClient.get(c.id)
    if (!c.payment_day || totalDelMes(c) <= 0 || m?.paid) return null
    const [y, mo] = period.split('-').map(Number)
    const vence = new Date(y, mo - 1, Math.min(c.payment_day, new Date(y, mo, 0).getDate()))
    const hoy = new Date()
    hoy.setHours(0, 0, 0, 0)
    const dias = Math.round((vence.getTime() - hoy.getTime()) / 86_400_000)
    if (dias < 0) return { dias, texto: `${-dias} ${dias === -1 ? 'día' : 'días'} tarde`, tono: 'rojo' }
    if (dias === 0) return { dias, texto: 'paga hoy', tono: 'ambar' }
    if (dias <= 7) return { dias, texto: `paga en ${dias} ${dias === 1 ? 'día' : 'días'}`, tono: 'ambar' }
    return null
  }
  const vencidos = visibleClients.filter((c) => (vencimientoDe(c)?.dias ?? 0) < 0)
  const shownClients =
    filtroReal === 'quitados'
      ? clientesQuitados
      : visibleClients.filter((c) => {
          if (filtroReal === 'sin_enviar') return faltaEnviar(c)
          if (filtroReal === 'sin_cobrar') return faltaCobrar(c)
          if (filtroReal === 'vencidos') return (vencimientoDe(c)?.dias ?? 0) < 0
          return true
        })

  /**
   * LO QUE QUEDÓ SIN COBRAR DE MESES ANTERIORES (al de hoy, no al que se mira). Una factura de septiembre sin la casilla de cobrada es
   * dinero que falta o una casilla que nadie marcó: las dos cosas hay que verlas.
   */
  const [verAnteriores, setVerAnteriores] = useState(false)
  const pendientesAnteriores = useMemo(() => {
    const hoyKey = periodKey(0)
    const porId = new Map(clients.map((c) => [c.id, c]))
    const out: { id: string; client: TreasuryClient; period: string; importe: number; enviada: boolean }[] = []
    for (const m of months) {
      if (m.period >= hoyKey || m.paid) continue
      const importe = (Number(m.fee) || 0) + (Number(m.commission) || 0)
      const client = porId.get(m.client_id)
      if (importe <= 0 || !client) continue
      out.push({ id: m.id, client, period: m.period, importe, enviada: m.invoice_sent })
    }
    return out.sort((a, b) => a.period.localeCompare(b.period) || a.client.name.localeCompare(b.client.name, 'es'))
  }, [months, clients])
  const totalAnteriores = pendientesAnteriores.reduce((s, p) => s + clienteEnEuros(p.importe, p.client.currency, usdEur), 0)

  async function marcarCobradaAnterior(id: string) {
    const { error } = await supabase.from('treasury_client_months').update({ paid: true }).eq('id', id)
    if (error) {
      toast.error('No se pudo marcar como cobrada')
      return
    }
    setMonths((prev) => prev.map((m) => (m.id === id ? { ...m, paid: true } : m)))
  }

  /** Ir a un mes concreto desde la lista de pendientes */
  function irAlMes(p: string) {
    const hoyKey = periodKey(0)
    setOffset((Number(p.slice(0, 4)) - Number(hoyKey.slice(0, 4))) * 12 + Number(p.slice(5, 7)) - Number(hoyKey.slice(5, 7)))
  }

  // Buscar por nombre, sin tildes ni mayúsculas
  const [buscar, setBuscar] = useState('')
  const normal = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const encontrados = (lista: TreasuryClient[]) => (buscar.trim() ? lista.filter((c) => normal(c.name).includes(normal(buscar.trim()))) : lista)

  const conFactura = visibleClients.filter((c) => totalDe(c) > 0).length
  const pctCobrado = cobro.total > 0 ? Math.round((cobro.cobrado / cobro.total) * 100) : 0
  const filtrosVisibles = (
    [
      ['todos', 'Todos', visibleClients.length],
      ['sin_enviar', 'Por enviar', sinEnviar],
      ['sin_cobrar', 'Por cobrar', sinCobrar],
      ['vencidos', 'Vencidos', vencidos.length],
      ['quitados', 'Quitados', clientesQuitados.length],
    ] as const
  ).filter(([id, , n]) => (id !== 'quitados' && id !== 'vencidos') || n > 0 || filtroReal === id)

  /** El tono de cada categoría de gasto, con los colores del ERP */
  const TONO_GASTO: Record<ExpenseCategory, TonoEstado> = { marketing: 'magenta', software: 'cian', otros: 'gris' }
  const repartoGastos = [
    { clave: 'equipo', etiqueta: 'Equipo', valor: employeesEur, tono: 'azul' as TonoEstado },
    ...EXPENSE_CATEGORIES.map((cat) => ({
      clave: cat,
      etiqueta: EXPENSE_LABELS[cat],
      valor: periodExpenses.filter((e) => e.category === cat).reduce((s, e) => s + expenseInEuros(e, usdEur), 0),
      tono: TONO_GASTO[cat],
    })),
  ]

  const boton =
    'inline-flex h-9 items-center gap-2 rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-3.5 text-[12.5px] font-medium text-[var(--ls-t2)] transition-colors hover:border-[var(--ls-linea2)] hover:text-[var(--ls-t1)] disabled:opacity-50'

  return (
    <div className="flex min-w-0 flex-col gap-3 lg:h-full lg:overflow-y-auto lg:pr-1">
      {/* ---------------- Lo pactado con cada cliente ----------------
          Arriba del todo y plegado: es la referencia que se consulta antes de
          facturar, no lo que se viene a hacer aquí todos los días. */}
      <ApuntesComisiones nombrePorCliente={new Map(clients.map((c) => [c.id, c.name]))} />

      {/* ---------------- Mes, búsqueda y acciones ---------------- */}
      <div className="flex flex-shrink-0 flex-wrap items-center gap-2">
        <div className="flex items-center gap-0.5 rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-1">
          <button
            type="button"
            onClick={() => setOffset((o) => o - 1)}
            aria-label="Mes anterior"
            className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)]"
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
              className="flex min-w-[150px] items-center justify-center gap-1.5 whitespace-nowrap px-2 text-[14px] font-semibold capitalize text-[var(--ls-t1)]"
            >
              <CalendarDays className="h-3.5 w-3.5 text-[var(--ls-acc)]" />
              {periodLabel(period)}
            </motion.span>
          </AnimatePresence>
          <button
            type="button"
            onClick={() => setOffset((o) => o + 1)}
            aria-label="Mes siguiente"
            className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-t1)]"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        {offset !== 0 && (
          <button type="button" onClick={() => setOffset(0)} className={boton}>
            Volver a {mesCorto(periodKey(0))}
          </button>
        )}

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <label className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ls-t4)]" />
            <input
              value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
              placeholder="Buscar cliente"
              className="h-9 w-[170px] rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup)] pl-8 pr-2 text-[12.5px] text-[var(--ls-t1)] outline-none transition-colors placeholder:text-[var(--ls-t4)] focus:border-[var(--ls-acc)]"
            />
          </label>
          <button type="button" onClick={() => setEvolucionAbierta(true)} title="Ingresos, gastos y beneficio de los últimos 12 meses" className={boton}>
            <BarChart3 className="h-4 w-4 text-[var(--ls-acc)]" />
            Evolución
          </button>
          <button
            type="button"
            onClick={copyFromPrevious}
            disabled={busy}
            title="Copiar los fees de los clientes activos y los gastos recurrentes del mes anterior"
            className={boton}
          >
            <CopyPlus className="h-4 w-4" />
            {busy ? 'Trayendo…' : `Traer de ${mesCorto(prevPeriod)}`}
          </button>
        </div>
      </div>

      {/* ---------------- Las cuatro cifras del mes ---------------- */}
      {/* Dos cosas distintas y se dicen distinto. Si FALTA el coste del equipo, la cifra está corta y se apaga entera. Si el dato está pero el
          mes sigue corriendo —hay quien cobra por horas y lleva días trabajados mientras los ingresos ya están apuntados enteros—, la cifra es
          cierta pero se va a mover, y eso se avisa debajo en vez de enseñarla como un cierre. */}
      <div className="grid flex-shrink-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra
          icono={TrendingUp}
          tono="verde"
          titulo="Ingresos"
          valor={dinero(income, { decimales: 0 })}
          nota={
            income > 0 ? (
              <>
                <Variacion actual={income} anterior={anterior.income} etiqueta={mesCorto(prevPeriod)} />
                <span className="text-[var(--ls-t4)]"> · {conFactura} {conFactura === 1 ? 'cliente' : 'clientes'}</span>
              </>
            ) : (
              'Nada facturado todavía'
            )
          }
        />
        <Cifra
          icono={TrendingDown}
          tono="rojo"
          titulo="Gastos"
          valor={dinero(expenseTotal, { decimales: 0 })}
          apagada={employeesPartial}
          aviso={accruingNote && `sin cerrar: ${accruingNote}`}
          avisoTitulo={accruingTitle}
          nota={
            <>
              {income > 0 && <span className="text-[var(--ls-t3)]">{Math.round((expenseTotal / income) * 100)} % de lo facturado · </span>}
              <Variacion actual={expenseTotal} anterior={anterior.expense} bueno="baja" etiqueta={mesCorto(prevPeriod)} />
            </>
          }
        />
        <Cifra
          icono={Wallet}
          tono={profit >= 0 ? 'gris' : 'rojo'}
          titulo="Beneficio"
          valor={dinero(profit, { decimales: 0 })}
          apagada={employeesPartial}
          aviso={accruingNote && 'sin cerrar: bajará según fichen'}
          avisoTitulo={accruingTitle}
          nota={income > 0 ? `Margen del ${Math.round((profit / income) * 100)} %` : ''}
        />
        <Cifra
          icono={Users}
          tono="naranja"
          destacada
          titulo={`Para cada socio (÷${partners})`}
          valor={dinero(perPartner, { decimales: 0 })}
          apagada={employeesPartial}
          aviso={accruingNote && 'sin cerrar: bajará según fichen'}
          avisoTitulo={accruingTitle}
          nota="Beneficio del mes repartido"
        />
      </div>

      {/* ---------------- Cómo va el cobro ---------------- */}
      {(cobro.total > 0 || pendientesAnteriores.length > 0) && (
        <Tarjeta className="flex-shrink-0 px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: velo('verde', 14), color: COLOR_ESTADO.verde }}>
                <HandCoins className="h-[15px] w-[15px]" />
              </span>
              <div className="leading-tight">
                <p className="text-[13px] font-semibold text-[var(--ls-t1)]">Cobro de {mesCorto(period)}</p>
                <p className="text-[11.5px] tabular-nums text-[var(--ls-t3)]">{cobro.total > 0 ? `${pctCobrado} % cobrado` : 'Nada que cobrar'}</p>
              </div>
            </div>
            {cobro.total > 0 && (
              <div className="min-w-[220px] flex-1">
                <BarraReparto
                  alto={8}
                  partes={[
                    { valor: cobro.cobrado, tono: 'verde', titulo: `Cobrado: ${dinero(cobro.cobrado)}` },
                    { valor: cobro.enviado, tono: 'ambar', titulo: `Enviado, sin cobrar: ${dinero(cobro.enviado)}` },
                    { valor: cobro.porEnviar, tono: 'gris', titulo: `Por enviar: ${dinero(cobro.porEnviar)}` },
                  ]}
                />
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[11.5px] text-[var(--ls-t3)]">
                  {(
                    [
                      ['verde', 'Cobrado', cobro.cobrado],
                      ['ambar', 'Enviado sin cobrar', cobro.enviado],
                      ['gris', 'Por enviar', cobro.porEnviar],
                    ] as const
                  ).map(([t, rotulo, v]) => (
                    <span key={rotulo} className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: COLOR_ESTADO[t] }} />
                      {rotulo} <strong className="font-semibold tabular-nums text-[var(--ls-t1)]">{dinero(v, { decimales: 0 })}</strong>
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5">
              {vencidos.length > 0 && (
                <button type="button" onClick={() => setFiltro('vencidos')} title="Ver solo los que ya tenían que haber pagado">
                  <Pastilla tono="rojo">
                    <AlertTriangle className="h-3 w-3" /> {vencidos.length} con el pago vencido
                  </Pastilla>
                </button>
              )}
              {pendientesAnteriores.length > 0 && (
                <button type="button" onClick={() => setVerAnteriores((v) => !v)} title="Facturas de meses anteriores que no están marcadas como cobradas">
                  <Pastilla tono="ambar">
                    <History className="h-3 w-3" /> {pendientesAnteriores.length} sin cobrar de meses anteriores · {dinero(totalAnteriores, { decimales: 0 })}
                    <ChevronDown className={`h-3 w-3 transition-transform ${verAnteriores ? 'rotate-180' : ''}`} />
                  </Pastilla>
                </button>
              )}
            </div>
          </div>

          {verAnteriores && pendientesAnteriores.length > 0 && (
            <div className="mt-3 overflow-hidden rounded-xl border border-[var(--ls-linea)]">
              <p className="border-b border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-1.5 text-[11px] text-[var(--ls-t3)]">
                Sin la casilla de cobrada. Si ya se cobró, márcala; si no, es dinero que falta.
              </p>
              <div className="max-h-[260px] overflow-y-auto">
                {pendientesAnteriores.map((p) => (
                  <div key={p.id} className="flex items-center gap-3 border-b border-[var(--ls-linea)] px-3 py-1.5 last:border-b-0 hover:bg-[var(--ls-sup2)]">
                    <span className="w-[124px] shrink-0 whitespace-nowrap text-[12px] capitalize text-[var(--ls-t3)]">{periodLabel(p.period)}</span>
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--ls-t1)]">{p.client.name}</span>
                    <span className="shrink-0">{p.enviada ? <Pastilla tono="ambar">enviada</Pastilla> : <Pastilla tono="gris">sin enviar</Pastilla>}</span>
                    <span className="w-[92px] shrink-0 text-right text-[12.5px] font-semibold tabular-nums text-[var(--ls-t1)]">{dinero(p.importe, { moneda: p.client.currency })}</span>
                    <button type="button" onClick={() => irAlMes(p.period)} className="shrink-0 text-[11.5px] text-[var(--ls-t3)] hover:text-[var(--ls-acc)]">
                      Ir al mes
                    </button>
                    <BotonEstado activo={false} tono="verde" onClick={() => void marcarCobradaAnterior(p.id)} title="Marcarla como cobrada">
                      Cobrada
                    </BotonEstado>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Tarjeta>
      )}

      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-[minmax(0,1.6fr)_minmax(340px,1fr)]">
        {/* ---------------- Clientes ---------------- */}
        <Tarjeta>
          <CabeceraTarjeta
            icono={Users}
            tonoIcono="naranja"
            titulo={`Clientes · ${periodLabel(period)}`}
            sub={`${conFactura} con algo que facturar · ${dinero(income)}${pending > 0 ? ` · ${dinero(pending)} por cobrar` : income > 0 ? ' · todo cobrado' : ''}`}
            accion={
              <button type="button" onClick={addClient} title="Dar de alta un cliente nuevo" className={`${boton} h-8`}>
                <Plus className="h-3.5 w-3.5" /> Nuevo
              </button>
            }
          />
          <div className="flex flex-wrap items-center gap-1 px-4 pb-2">
            {filtrosVisibles.map(([id, label, n]) => {
              const activo = filtroReal === id
              const tonoF: TonoEstado = id === 'vencidos' ? 'rojo' : id === 'sin_cobrar' ? 'verde' : id === 'sin_enviar' ? 'ambar' : 'gris'
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFiltro(id)}
                  title={id === 'quitados' ? `Clientes quitados de ${periodLabel(period)}: desde aquí se devuelven` : undefined}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition-colors"
                  style={
                    activo
                      ? { background: id === 'todos' ? 'var(--ls-sup3)' : velo(tonoF, 15), color: id === 'todos' ? 'var(--ls-t1)' : COLOR_ESTADO[tonoF] }
                      : { color: 'var(--ls-t3)' }
                  }
                >
                  {label}
                  <span className="text-[11px] tabular-nums opacity-70">{n}</span>
                </button>
              )
            })}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-[12.5px]">
              <thead>
                <tr className="border-y border-[var(--ls-linea)] bg-[var(--ls-sup2)] text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ls-t4)]">
                  <th className="px-3 py-2 text-left font-semibold">Cliente</th>
                  <th className="w-[52px] px-1 py-2 text-center font-semibold" title="Día del mes en que paga">Día</th>
                  <th className="w-[92px] px-1 py-2 text-right font-semibold">Fee</th>
                  <th className="w-[92px] px-1 py-2 text-right font-semibold">Comisión</th>
                  <th className="w-[112px] px-2 py-2 text-right font-semibold">Total</th>
                  <th className="w-[176px] px-2 py-2 text-left font-semibold">Factura</th>
                  <th className="w-[40px]" />
                </tr>
              </thead>
              <tbody>
                {encontrados(shownClients).length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-[12.5px] text-[var(--ls-t3)]">
                      {buscar.trim() ? `Nadie se llama «${buscar.trim()}» este mes` : 'Nadie en este filtro'}
                    </td>
                  </tr>
                )}
                {encontrados(shownClients).map((c) => {
                  const m = monthByClient.get(c.id)
                  const total = totalDe(c)
                  const susExtras = extrasDelMes.get(c.id) ?? []
                  const abierto = desplegados.has(c.id)
                  const venc = vencimientoDe(c)
                  const prev = prevMonthByClient.get(c.id)
                  const prevTotal = (Number(prev?.fee) || 0) + (Number(prev?.commission) || 0)
                  const cambio = prev && totalDelMes(c) > 0 && prevTotal > 0 ? totalDelMes(c) - prevTotal : 0
                  const tonoFila: TonoEstado = m?.paid ? 'verde' : m?.invoice_sent ? 'ambar' : 'gris'
                  return (
                    <Fragment key={c.id}>
                      {/* Verde al marcar cobrado, ámbar al enviar: al repasar el mes se ve de un vistazo lo que ya ha entrado */}
                      <tr
                        className={`group border-b border-[var(--ls-linea)] transition-colors hover:bg-[var(--ls-sup2)] ${total === 0 ? 'opacity-60 hover:opacity-100' : ''}`}
                        style={m?.paid ? { background: velo('verde', 5) } : m?.invoice_sent ? { background: velo('ambar', 5) } : undefined}
                      >
                        <td className="py-1.5 pl-2 pr-1">
                          <span className="flex min-w-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => desplegar(c.id)}
                              className="grid h-5 w-5 shrink-0 place-items-center rounded-md transition-colors hover:bg-[var(--ls-sup3)]"
                              style={{ color: susExtras.length > 0 ? 'var(--ls-acc)' : 'var(--ls-t4)' }}
                              title={abierto ? 'Plegar los subencargos' : 'Subencargos: creatividades, packaging, estudios… que se facturan aparte'}
                            >
                              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${abierto ? '' : '-rotate-90'}`} />
                            </button>
                            <Iniciales nombre={c.name || '?'} tono={tonoFila} tam={26} />
                            <input
                              defaultValue={c.name}
                              key={`name-${c.id}`}
                              onBlur={(e) => {
                                const v = e.target.value.trim()
                                if (v && v !== c.name) saveClient(c.id, { name: v })
                              }}
                              placeholder="Sin nombre"
                              className={`${campoEnLinea} min-w-[90px] flex-1 font-medium`}
                            />
                            {c.currency === 'USD' && (
                              <Pastilla tono="azul" title="Se factura en dólares: fee y comisión van en $">
                                USD
                              </Pastilla>
                            )}
                            {susExtras.length > 0 && (
                              <button
                                type="button"
                                onClick={() => desplegar(c.id)}
                                title={susExtras.map((x) => `${x.concept}: ${dinero(Number(x.amount), { moneda: c.currency })}`).join('\n')}
                              >
                                <Pastilla tono="naranja">+{susExtras.length} {susExtras.length === 1 ? 'subencargo' : 'subencargos'}</Pastilla>
                              </button>
                            )}
                          </span>
                        </td>
                        <td className="px-1 py-1.5">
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
                            title={venc ? `Paga el día ${c.payment_day}: ${venc.texto}` : 'Día del mes en que paga'}
                            className={`${campoEnLinea} w-full text-center tabular-nums ${venc ? 'font-semibold' : 'text-[var(--ls-t3)]'}`}
                            style={venc ? { background: velo(venc.tono, 15), color: COLOR_ESTADO[venc.tono] } : undefined}
                          />
                        </td>
                        <td className="px-1 py-1.5">
                          <input
                            defaultValue={m?.fee != null ? conComa(m.fee) : ''}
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
                            className={`${campoNumero} w-full`}
                          />
                        </td>
                        <td className="px-1 py-1.5">
                          <input
                            defaultValue={m?.commission != null ? conComa(m.commission) : ''}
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
                            className={`${campoNumero} w-full`}
                          />
                        </td>
                        <td
                          className="px-2 py-1.5 text-right"
                          title={c.currency === 'USD' && total > 0 ? `Se factura en dólares. En los totales: ${dinero(total * usdEur)} (cambio ${usdEur})` : undefined}
                        >
                          {total > 0 ? (
                            <span className="block text-[13px] font-semibold tabular-nums text-[var(--ls-t1)]">{dinero(total, { moneda: c.currency })}</span>
                          ) : (
                            <span className="text-[var(--ls-t4)]">—</span>
                          )}
                          {Math.abs(cambio) >= 1 && (
                            <span
                              className="block whitespace-nowrap text-[10.5px] font-medium tabular-nums"
                              style={{ color: cambio > 0 ? COLOR_ESTADO.verde : COLOR_ESTADO.rojo }}
                              title={`En ${periodLabel(prevPeriod)}: ${dinero(prevTotal, { moneda: c.currency })}`}
                            >
                              {cambio > 0 ? '▲' : '▼'} {dinero(Math.abs(cambio), { decimales: 0, moneda: c.currency })} vs {mesCorto(prevPeriod).slice(0, 3)}
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-1.5">
                          {/* Sin nada que facturar este mes no hay factura que enviar ni cobrar: no se enseñan, salvo que ya estén marcadas */}
                          {total > 0 || m?.invoice_sent || m?.paid ? (
                          <span className="flex items-center gap-1">
                            <BotonEstado
                              activo={Boolean(m?.invoice_sent)}
                              tono="ambar"
                              onClick={() => saveMonth(c.id, { invoice_sent: !m?.invoice_sent })}
                              title={m?.invoice_sent ? 'Factura enviada. Pulsa para desmarcar' : 'Marcar la factura como enviada'}
                            >
                              Enviada
                            </BotonEstado>
                            <BotonEstado
                              activo={Boolean(m?.paid)}
                              tono="verde"
                              onClick={() => saveMonth(c.id, { paid: !m?.paid })}
                              title={m?.paid ? 'Cobrado. Pulsa para desmarcar' : 'Marcar como cobrado'}
                            >
                              Cobrada
                            </BotonEstado>
                          </span>
                          ) : (
                            <span className="pl-1 text-[11.5px] text-[var(--ls-t4)]">Nada este mes</span>
                          )}
                        </td>
                        <td className="px-1 py-1.5 text-center">
                          {filtroReal === 'quitados' ? (
                            <button
                              type="button"
                              onClick={() => void devolverAlMes(c)}
                              className="inline-flex h-7 items-center gap-1 rounded-lg px-1.5 text-[11px] font-medium text-[var(--ls-acc)] transition-colors hover:bg-[var(--ls-acc-suave)]"
                              title={`Volver a poner a ${c.name} en ${periodLabel(period)}`}
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void quitarDelMes(c)}
                              className="grid h-7 w-7 place-items-center rounded-lg text-[var(--ls-t4)] opacity-0 transition hover:bg-[var(--ls-sup3)] hover:text-[var(--ls-e-rojo)] focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                              title={`Quitar a ${c.name} de ${periodLabel(period)} (el cliente no se borra)`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                      {abierto && (
                        <FilasDeSubencargos
                          subencargos={susExtras}
                          moneda={c.currency}
                          onGuardar={(id, cambio) => void guardarSubencargo(id, cambio)}
                          onAnadir={(concepto, importe) => anadirSubencargo(c.id, concepto, importe)}
                          onBorrar={(x) => void borrarSubencargo(x)}
                        />
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot>
                <tr className="bg-[var(--ls-sup2)]">
                  <td colSpan={4} className="px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ls-t4)]">
                    Total facturado
                  </td>
                  <td className="px-2 py-2.5 text-right text-[14px] font-bold tabular-nums" style={{ color: COLOR_ESTADO.verde }}>
                    {dinero(income)}
                  </td>
                  <td colSpan={2} className="px-2 py-2.5 text-[11.5px] text-[var(--ls-t3)]">
                    {income > 0 ? (pending > 0 ? `${dinero(pending)} por cobrar` : 'Todo cobrado') : ''}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </Tarjeta>

        {/* ---------------- Gastos ---------------- */}
        <Tarjeta>
          <CabeceraTarjeta
            icono={TrendingDown}
            tonoIcono="rojo"
            titulo={`Gastos · ${periodLabel(period)}`}
            sub={`Los dólares al cambio de ${String(usdEur).replace('.', ',')}`}
            accion={
              <span className="text-[17px] font-semibold tabular-nums" style={{ color: COLOR_ESTADO.rojo }}>
                {dinero(expenseTotal)}
              </span>
            }
          />

          {/* En qué se va: el equipo y cada categoría, de un vistazo */}
          {expenseTotal > 0 && (
            <div className="px-4 pb-3">
              <BarraReparto alto={8} partes={repartoGastos.map((r) => ({ valor: r.valor, tono: r.tono, titulo: `${r.etiqueta}: ${dinero(r.valor)}` }))} />
              <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                {repartoGastos.map((r) => (
                  <span key={r.clave} className="flex items-center gap-1.5 text-[11.5px] text-[var(--ls-t3)]">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: COLOR_ESTADO[r.tono] }} />
                    <span className="truncate">{r.etiqueta}</span>
                    <span className="ml-auto font-semibold tabular-nums text-[var(--ls-t1)]">{dinero(r.valor, { decimales: 0 })}</span>
                    <span className="w-[34px] text-right tabular-nums text-[var(--ls-t4)]">{Math.round((r.valor / expenseTotal) * 100)} %</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2 px-3 pb-3">
            {/* Va el primero: es el gasto más grande del mes y lo primero que se mira. No son filas, es un cálculo de Control empleados. */}
            <div className="rounded-xl border border-[var(--ls-linea)] p-2.5" style={{ borderLeft: `3px solid ${COLOR_ESTADO.azul}` }}>
              <EmployeesMonthBlock
                period={period}
                total={employeeTotals[period] ?? null}
                cells={employeeCells[period] ?? []}
                detail={employeeDetail}
                usdEur={usdEur}
                loading={employeesLoading}
                pendingSetup={initialEmployeeCost.pendingSetup}
              />
            </div>

            {/* Filas con una categoría que esta pantalla ya no pinta —las viejas de «equipo» si la migración 112 todavía no se ha pegado—.
                No suman al total (los sueldos ya entran por el bloque de arriba y se contarían dos veces), pero tampoco se callan. */}
            {(strayExpenses.length > 0 || strayOtherMonths > 0) && (
              <div className="rounded-xl border px-3 py-2" style={{ borderColor: velo('ambar', 35), background: velo('ambar', 7) }}>
                <p className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: COLOR_ESTADO.ambar }}>
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Gastos con una categoría retirada
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--ls-t3)]">
                  {strayExpenses.length > 0 ? (
                    <>
                      {strayExpenses.length} {strayExpenses.length === 1 ? 'fila' : 'filas'} de {periodLabel(period)} por{' '}
                      <strong className="text-[var(--ls-t1)]">{dinero(strayTotal)}</strong>. No están sumadas arriba: si son sueldos, ya entran por
                      «Empleados al mes» y contarlas otra vez doblaría el gasto del mes.
                    </>
                  ) : (
                    <>Este mes no tiene ninguna, pero quedan {strayOtherMonths} en otros meses.</>
                  )}{' '}
                  Lanza la migración 112 o cámbialas de categoría en la base.
                </p>
                {strayExpenses.length > 0 && (
                  <div className="mt-1.5 space-y-0.5">
                    {strayExpenses.map((e) => (
                      <p key={e.id} className="flex items-center justify-between gap-2 text-[11px] text-[var(--ls-t3)]">
                        <span className="truncate">
                          {e.concept} · {e.category}
                        </span>
                        <span className="shrink-0 tabular-nums">{dinero(expenseInEuros(e, usdEur))}</span>
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}

            {EXPENSE_CATEGORIES.map((cat) => {
              const rows = periodExpenses.filter((e) => e.category === cat)
              const subtotal = rows.reduce((s, e) => s + expenseInEuros(e, usdEur), 0)
              const tonoCat = TONO_GASTO[cat]
              return (
                <div key={cat} className="rounded-xl border border-[var(--ls-linea)] p-2.5" style={{ borderLeft: `3px solid ${COLOR_ESTADO[tonoCat]}` }}>
                  <div className="mb-1 flex items-center justify-between gap-2 px-1">
                    <span className="text-[12.5px] font-semibold text-[var(--ls-t1)]">{EXPENSE_LABELS[cat]}</span>
                    <span className="flex items-center gap-2">
                      <span className="text-[12.5px] font-semibold tabular-nums text-[var(--ls-t2)]">{dinero(subtotal)}</span>
                      <button
                        type="button"
                        onClick={() => addExpense(cat)}
                        className="grid h-6 w-6 place-items-center rounded-md text-[var(--ls-t3)] transition-colors hover:bg-[var(--ls-acc-suave)] hover:text-[var(--ls-acc)]"
                        title={`Añadir gasto de ${EXPENSE_LABELS[cat].toLowerCase()}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </div>

                  {rows.length === 0 ? (
                    <p className="px-1 text-[11.5px] text-[var(--ls-t4)]">Sin gastos · pulsa + para añadir uno</p>
                  ) : (
                    <div className="space-y-px">
                      {rows.map((e) => (
                        <div key={e.id} className="group flex items-center gap-1 rounded-lg transition-colors hover:bg-[var(--ls-sup2)]">
                          <input
                            defaultValue={e.concept}
                            onBlur={(ev) => {
                              const v = ev.target.value.trim()
                              if (v && v !== e.concept) saveExpense(e.id, { concept: v })
                            }}
                            placeholder="Concepto"
                            className={`${campoEnLinea} min-w-[80px] flex-1 text-[var(--ls-t2)]`}
                          />
                          {/* Si se repite cada mes: es lo que copia «Traer del mes anterior» */}
                          <button
                            type="button"
                            onClick={() => saveExpense(e.id, { is_recurring: !e.is_recurring })}
                            className="grid h-6 w-6 shrink-0 place-items-center rounded-md transition-colors hover:bg-[var(--ls-sup3)]"
                            style={{ color: e.is_recurring ? COLOR_ESTADO.cian : 'var(--ls-t4)', opacity: e.is_recurring ? 1 : 0.6 }}
                            title={e.is_recurring ? 'Se repite cada mes: «Traer del mes anterior» lo copia. Pulsa para que sea solo de este mes' : 'Solo de este mes. Pulsa para que se repita cada mes'}
                          >
                            <Repeat className="h-3 w-3" />
                          </button>
                          <input
                            defaultValue={conComa(e.amount)}
                            onBlur={(ev) => {
                              const parsed = Number(ev.target.value.replace(',', '.')) || 0
                              if (parsed !== Number(e.amount)) saveExpense(e.id, { amount: parsed })
                            }}
                            inputMode="decimal"
                            className={`${campoNumero} w-[78px] shrink-0`}
                          />
                          <button
                            type="button"
                            onClick={() => saveExpense(e.id, { currency: e.currency === 'EUR' ? 'USD' : 'EUR' })}
                            className="w-5 shrink-0 text-[12px] font-semibold text-[var(--ls-t3)] transition-colors hover:text-[var(--ls-t1)]"
                            title="Cambiar divisa"
                          >
                            {e.currency === 'USD' ? '$' : '€'}
                          </button>
                          {/* En dólares se enseña también el equivalente, que es lo que suma al total del mes */}
                          <span className="w-[64px] shrink-0 text-right text-[10.5px] tabular-nums text-[var(--ls-t4)]">
                            {e.currency === 'USD' ? dinero(expenseInEuros(e, usdEur)) : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeExpense(e.id)}
                            className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-[var(--ls-t4)] opacity-0 transition hover:text-[var(--ls-e-rojo)] focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                            title="Borrar este gasto"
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

          <div className="flex items-center justify-between border-t border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-4 py-2.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[var(--ls-t4)]">Total gastos</span>
            <span className="text-[15px] font-bold tabular-nums" style={{ color: COLOR_ESTADO.rojo }}>
              {dinero(expenseTotal)}
            </span>
          </div>
        </Tarjeta>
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

/** «894,47»: el número tal cual, con la coma de aquí (al guardar se vuelve a leer con coma o con punto) */
const conComa = (n: number | string) => String(n).replace('.', ',')

/** Una de las cuatro cifras del mes. `apagada`: le falta el coste del equipo. `aviso`: es cierta, pero el mes sigue corriendo */
function Cifra({
  icono: Icono,
  titulo,
  valor,
  tono,
  nota,
  aviso,
  avisoTitulo,
  apagada,
  destacada,
}: {
  icono: LucideIcon
  titulo: string
  valor: string
  tono: TonoEstado
  nota?: ReactNode
  aviso?: string | false
  avisoTitulo?: string
  apagada?: boolean
  destacada?: boolean
}) {
  return (
    <Tarjeta acento={tono} className="px-4 py-3.5" style={destacada ? { borderColor: velo(tono, 45) } : undefined}>
      <div className="flex items-center gap-2">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg" style={{ background: velo(tono, 15), color: COLOR_ESTADO[tono] }}>
          <Icono className="h-[15px] w-[15px]" />
        </span>
        <span className="min-w-0 truncate text-[12px] font-medium text-[var(--ls-t3)]">{titulo}</span>
      </div>
      <div
        className={`mt-2.5 truncate text-[22px] font-semibold leading-none tracking-[-0.02em] tabular-nums sm:text-[28px] ${apagada ? 'opacity-50' : ''}`}
        style={{ color: tono === 'gris' ? 'var(--ls-t1)' : COLOR_ESTADO[tono] }}
        title={apagada ? 'Falta por sumar el coste del equipo de este mes' : undefined}
      >
        {valor}
      </div>
      <div className="mt-1.5 min-h-[17px] truncate text-[11.5px] text-[var(--ls-t3)]">
        {aviso ? (
          <span className="inline-flex items-center gap-1" style={{ color: COLOR_ESTADO.ambar }} title={avisoTitulo}>
            <Clock className="h-3 w-3 shrink-0" />
            {aviso}
          </span>
        ) : (
          nota
        )}
      </div>
    </Tarjeta>
  )
}

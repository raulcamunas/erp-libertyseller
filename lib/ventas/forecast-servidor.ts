/**
 * VENTAS · EL FORECAST Y LOS OBJETIVOS · LO QUE VA A LA BASE. SOLO SERVIDOR. Lo puro (pronóstico, reparto por días, sugeridos) está en forecast.ts.
 *
 * Lee los 2 últimos años de la cuenta UNA vez (`ventas_dia`, como el tablero: la cuenta más grande son ~15.000 filas) y lo deja en cifras por día y por mes
 * con las mismas cuentas que las baldosas (`totalizar`: IVA, comisiones, COGS, FIFO, envío…). Se guarda 2 minutos por cuenta: abrir y cerrar la pestaña no
 * vuelve a leer la base. Los objetivos van en `ventas_objetivos` (migración 383).
 */

import { createServiceClient } from '@/lib/supabase/service'
import { hoyEnMadrid, totalizar, type FilaPanel } from './panel'
import { costesDelPanel, cuentasDelPanel, filasDelPanel } from './panel-servidor'
import { crecimientoInteranual, diasDe, factoresDeSemana, inicioDeMes, pronosticar, sumarDias, sumarMeses, type DiaFc, type Metrica, type MesFc, type Objetivo, type Pronostico } from './forecast'

export const MIGRACION_OBJETIVOS = 'Falta lanzar la migración 383 (ventas_objetivos) en Supabase para guardar los objetivos.'

export interface DatosForecast {
  hoy: string
  fraccion: number
  /** Los días desde 9 semanas antes de hoy (o el día 1 del mes pasado, lo que sea antes) hasta hoy */
  dias: DiaFc[]
  /** El mes en curso del año pasado, día a día (índice 0 = día 1); null si no hay historial */
  anioPasado: Array<number | null> | null
  /** Los meses desde hace 2 años hasta el de ahora (el de ahora, a medias) */
  meses: MesFc[]
  /** Peso de cada día de la semana (lunes = 0) para ventas, unidades y pedidos (el de las ventas) y para la publicidad */
  factores: { ventas: number[]; publicidad: number[] }
  pronostico: Record<Metrica, Pronostico>
  /** Lo que se crece contra el año pasado en los 3 últimos meses (null = no hay con qué comparar) */
  crecimiento: Record<'ventas' | 'neto' | 'unidades', number | null>
  objetivos: Objetivo[]
  /** La tabla de objetivos no existe aún (migración 383) */
  sinTabla: boolean
  /** Hasta cuándo están leídos los pedidos de Amazon */
  pedidosHasta: string | null
}

const cache = new Map<string, { hasta: number; valor: Promise<Omit<DatosForecast, 'objetivos' | 'sinTabla'>> }>()
export const olvidarForecast = (connectionId: string) => {
  for (const k of cache.keys()) if (k.startsWith(`${connectionId}|`)) cache.delete(k)
}

const r2 = (n: number) => Math.round(n * 100) / 100

export async function datosForecast(connectionId: string): Promise<DatosForecast> {
  const { hoy, fraccion } = hoyEnMadrid()
  const clave = `${connectionId}|${hoy}`
  const ahora = Date.now()
  let c = cache.get(clave)
  if (!c || c.hasta < ahora) {
    const valor = calcular(connectionId, hoy, fraccion)
    c = { hasta: ahora + 2 * 60_000, valor }
    cache.set(clave, c)
    valor.catch(() => cache.delete(clave))
  }
  const [base, obj] = await Promise.all([c.valor, objetivosDe(connectionId)])
  return { ...base, objetivos: obj.objetivos, sinTabla: obj.sinTabla }
}

async function calcular(connectionId: string, hoy: string, fraccion: number): Promise<Omit<DatosForecast, 'objetivos' | 'sinTabla'>> {
  const cuenta = (await cuentasDelPanel()).find((x) => x.id === connectionId)
  if (!cuenta) throw new Error('Esa cuenta no está en el panel de ventas.')
  const iva = { ...cuenta.ajustes, pct: cuenta.iva, porPais: cuenta.ivaPorPais }
  const desde = sumarMeses(hoy, -24)
  const [filas, costes] = await Promise.all([filasDelPanel(connectionId, desde, hoy), costesDelPanel(connectionId)])

  // Desde cuándo hay datos: lo que diga el historial o, si no, la primera fila
  const primeraFila = filas.reduce<string | null>((m, f) => (m == null || f.dia < m ? f.dia : m), null)
  const inicioDatos = [cuenta.estado.historicoHasta, primeraFila].filter((x): x is string => Boolean(x)).sort()[0] ?? hoy

  const porDia = new Map<string, FilaPanel[]>()
  const porMes = new Map<string, FilaPanel[]>()
  for (const f of filas) {
    const d = porDia.get(f.dia)
    if (d) d.push(f)
    else porDia.set(f.dia, [f])
    const m = inicioDeMes(f.dia)
    const x = porMes.get(m)
    if (x) x.push(f)
    else porMes.set(m, [f])
  }
  const cifras = (fs: readonly FilaPanel[], escala = 1) => {
    const t = totalizar(fs, iva, costes, escala)
    return { ventas: r2(t.ventas), unidades: t.unidades, pedidos: t.pedidos, neto: r2(t.neto), publicidad: r2(t.publicidad) }
  }
  const diaFc = (d: string): DiaFc => ({ dia: d, ...cifras(porDia.get(d) ?? []) })

  // Día a día: todo el historial de los días que piden los cálculos (los días sin filas, a cero, desde que hay datos)
  const todosLosDias: DiaFc[] = []
  for (let d = inicioDatos > desde ? inicioDatos : desde; d <= hoy; d = sumarDias(d, 1)) todosLosDias.push(diaFc(d))
  const desdeDias = [sumarDias(hoy, -62), sumarMeses(hoy, -1)].sort()[0]
  const dias = todosLosDias.filter((d) => d.dia >= desdeDias)

  // Mes a mes
  const meses: MesFc[] = []
  for (let m = desde; m <= hoy; m = sumarMeses(m, 1)) {
    const ultimo = diasDe(m)[diasDe(m).length - 1]
    if (ultimo < inicioDatos) continue
    meses.push({ mes: m, ...cifras(porMes.get(m) ?? []), parcial: m < inicioDatos })
  }

  // El mismo mes del año pasado, día a día, y las 4 últimas semanas contra las mismas del año pasado (364 días antes: mismo día de la semana)
  const mesAp = sumarMeses(hoy, -12)
  const hayAp = mesAp >= inicioDatos
  const deDia = new Map(todosLosDias.map((d) => [d.dia, d]))
  const anioPasado = hayAp ? diasDe(mesAp).map((d) => deDia.get(d)?.ventas ?? null) : null
  const suma28 = (hasta: string, m: Metrica) => {
    let s = 0
    for (let i = 1; i <= 28; i++) {
      const d = deDia.get(sumarDias(hasta, -i))
      if (!d) return null
      s += d[m]
    }
    return s
  }
  const mesAnioPasado = new Map(meses.map((m) => [m.mes, m]))

  const factores = { ventas: factoresDeSemana(todosLosDias, hoy, 'ventas'), publicidad: factoresDeSemana(todosLosDias, hoy, 'publicidad') }
  const pron = (m: Exclude<Metrica, 'neto'>) => {
    const ap = mesAnioPasado.get(mesAp)
    return pronosticar(todosLosDias, hoy, fraccion, m === 'publicidad' ? factores.publicidad : factores.ventas, m, {
      mes: ap && !ap.parcial ? ap[m] : null,
      ult28: suma28(hoy, m),
      ult28AnioPasado: suma28(sumarDias(hoy, -364), m),
    })
  }
  const ventas = pron('ventas')
  // La ganancia neta no se pronostica sola: lo del mes, con lo que va al ritmo de las ventas multiplicado como ellas (las tarifas fijas de la cuenta y los
  // ajustes de Amazon no se multiplican; ver `totalizar`). Igual que la baldosa «Pronóstico».
  const filasMes = porMes.get(inicioDeMes(hoy)) ?? []
  const netoCon = (total: number) => (ventas.llevas > 0 ? cifras(filasMes, total / ventas.llevas).neto : cifras(filasMes).neto)
  const netoLlevas = cifras(filasMes).neto
  const neto: Pronostico = {
    ...ventas,
    llevas: netoLlevas,
    hoy: deDia.get(hoy)?.neto ?? 0,
    pronostico: netoCon(ventas.pronostico),
    lineal: netoCon(ventas.lineal),
    estacional: ventas.estacional == null ? null : netoCon(ventas.estacional),
    bajo: netoCon(ventas.bajo),
    alto: netoCon(ventas.alto),
    ritmo: ventas.llevas > 0 ? (ventas.ritmo * netoLlevas) / ventas.llevas : 0,
  }

  return {
    hoy,
    fraccion,
    dias,
    anioPasado,
    meses,
    factores,
    pronostico: { ventas, unidades: pron('unidades'), pedidos: pron('pedidos'), publicidad: pron('publicidad'), neto },
    crecimiento: { ventas: crecimientoInteranual(meses, hoy, 'ventas'), neto: crecimientoInteranual(meses, hoy, 'neto'), unidades: crecimientoInteranual(meses, hoy, 'unidades') },
    pedidosHasta: cuenta.estado.pedidosHasta,
  }
}

const sinTablaErr = (e: { code?: string; message?: string } | null) => Boolean(e && (e.code === '42P01' || e.code === 'PGRST205' || /ventas_objetivos/.test(e.message ?? '')))

async function objetivosDe(connectionId: string): Promise<{ objetivos: Objetivo[]; sinTabla: boolean }> {
  const { data, error } = await createServiceClient().from('ventas_objetivos').select('mes, ventas, neto, unidades, tacos_max, nota').eq('connection_id', connectionId).order('mes')
  if (error) {
    if (sinTablaErr(error)) return { objetivos: [], sinTabla: true }
    throw error
  }
  const n = (x: unknown) => (x == null ? null : Number(x))
  return {
    objetivos: (data ?? []).map((o) => ({ mes: String(o.mes), ventas: n(o.ventas), neto: n(o.neto), unidades: n(o.unidades), tacosMax: n(o.tacos_max), nota: (o.nota as string) ?? null })),
    sinTabla: false,
  }
}

const MES = /^\d{4}-\d{2}-01$/
const numero = (x: unknown, { entero = false, max = 1e10 } = {}): number | null => {
  if (x == null || x === '') return null
  const v = Number(x)
  if (!Number.isFinite(v) || Math.abs(v) > max) throw new Error('Una cifra del objetivo no es válida.')
  return entero ? Math.round(v) : Math.round(v * 100) / 100
}

/**
 * Guarda los objetivos de unos meses (uno o el año entero). Un mes sin ninguna cifra ni nota se borra. Devuelve los objetivos de la cuenta como quedan.
 */
export async function guardarObjetivos(connectionId: string, lista: unknown, userId: string | null): Promise<Objetivo[]> {
  if (!Array.isArray(lista) || !lista.length || lista.length > 36) throw new Error('Faltan los objetivos.')
  const filas = lista.map((x) => {
    const o = (x ?? {}) as Record<string, unknown>
    const mes = String(o.mes ?? '')
    if (!MES.test(mes)) throw new Error('Mes no válido.')
    const tacos = numero(o.tacosMax, { max: 5 })
    const nota = typeof o.nota === 'string' && o.nota.trim() ? o.nota.trim().slice(0, 500) : null
    return { connection_id: connectionId, mes, ventas: numero(o.ventas), neto: numero(o.neto), unidades: numero(o.unidades, { entero: true }), tacos_max: tacos, nota, updated_by: userId, updated_at: new Date().toISOString() }
  })
  const s = createServiceClient()
  const vacios = filas.filter((f) => f.ventas == null && f.neto == null && f.unidades == null && f.tacos_max == null && !f.nota).map((f) => f.mes)
  const llenos = filas.filter((f) => !vacios.includes(f.mes))
  if (llenos.length) {
    const { error } = await s.from('ventas_objetivos').upsert(llenos, { onConflict: 'connection_id,mes' })
    if (error) throw sinTablaErr(error) ? new Error(MIGRACION_OBJETIVOS) : error
  }
  if (vacios.length) {
    const { error } = await s.from('ventas_objetivos').delete().eq('connection_id', connectionId).in('mes', vacios)
    if (error) throw sinTablaErr(error) ? new Error(MIGRACION_OBJETIVOS) : error
  }
  return (await objetivosDe(connectionId)).objetivos
}

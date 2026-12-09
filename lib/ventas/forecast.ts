/**
 * VENTAS · EL FORECAST DEL MES Y LOS OBJETIVOS (9 dic 2026). Lógica pura, sin base ni React; las pruebas en forecast.prueba.ts.
 *
 *   · El pronóstico del cierre del mes: lo que se lleva + lo que queda al ritmo de ahora, según el día de la semana (un martes no vende como un domingo).
 *     El ritmo mezcla las 2 últimas semanas y lo que va de mes, con una media RECORTADA (un Black Friday o un día sin lectura no lo tuercen). Se enseña
 *     junto al lineal de siempre (el de Sellerboard: lo que se lleva ÷ días que han pasado × días del mes) y, si hay datos, el de la estacionalidad del año
 *     pasado (el mismo mes del año pasado × cómo van las 4 últimas semanas contra las mismas del año pasado). Los tres dan la horquilla.
 *   · El objetivo del mes repartido por días con el mismo peso de cada día de la semana: lo que tocaba llevar a esta hora, lo que falta y lo que hay que
 *     vender cada día que queda para llegar (y cuánto más que el ritmo de ahora es eso).
 *   · El objetivo sugerido de un mes: el mismo mes del año pasado × lo que se crece en los 3 últimos meses (o, sin año pasado, la media de esos 3 meses).
 */

export type Metrica = 'ventas' | 'unidades' | 'pedidos' | 'neto' | 'publicidad'

/** Las cifras de un día (las del tablero: ventas con IVA, ganancia neta con todo descontado, publicidad en positivo) */
export interface DiaFc {
  dia: string
  ventas: number
  unidades: number
  pedidos: number
  neto: number
  publicidad: number
}

/** Las de un mes. `parcial`: el historial de la cuenta empieza a mitad de ese mes (no sirve para comparar ni para sugerir) */
export interface MesFc extends Omit<DiaFc, 'dia'> {
  mes: string
  parcial: boolean
}

/** El objetivo de un mes (`mes` = el día 1). Cada cifra es opcional; `tacosMax` en tanto por uno (0,12 = 12 %) */
export interface Objetivo {
  mes: string
  ventas: number | null
  neto: number | null
  unidades: number | null
  tacosMax: number | null
  nota: string | null
}

export interface Pronostico {
  /** Lo que se lleva del mes (con lo de hoy hasta ahora) */
  llevas: number
  /** Lo de hoy hasta ahora */
  hoy: number
  /** El pronóstico del cierre */
  pronostico: number
  /** Al ritmo lineal del mes (el de Sellerboard) */
  lineal: number
  /** Con la estacionalidad del año pasado (null = no hay año pasado) */
  estacional: number | null
  /** La horquilla: lo más bajo y lo más alto de los tres (nunca menos de lo que ya se lleva) */
  bajo: number
  alto: number
  /** El ritmo de un día «medio» (sin el efecto del día de la semana) */
  ritmo: number
  /** Los días que quedan, pesados por su día de la semana (lo que queda de hoy cuenta su parte) */
  restantes: number
  diasMes: number
  /** Los días que han pasado (con la parte de hoy) */
  transcurridos: number
}

const DIA_MS = 86_400_000
export const sumarDias = (dia: string, n: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA_MS).toISOString().slice(0, 10)
/** Lunes = 0 … domingo = 6 */
export const diaDeSemana = (dia: string) => (new Date(`${dia}T00:00:00Z`).getUTCDay() + 6) % 7
export const inicioDeMes = (dia: string) => `${dia.slice(0, 7)}-01`
export const diasDelMes = (dia: string) => new Date(Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)), 0)).getUTCDate()
/** El día 1 del mes `n` meses después (o antes, con n negativo) */
export function sumarMeses(dia: string, n: number): string {
  const d = new Date(Date.UTC(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1 + n, 1))
  return d.toISOString().slice(0, 10)
}
/** Todos los días de un mes */
export function diasDe(mes: string): string[] {
  const inicio = inicioDeMes(mes)
  return Array.from({ length: diasDelMes(inicio) }, (_, i) => sumarDias(inicio, i))
}

/** La media sin los extremos (un 15 % por cada lado, redondeando hacia abajo): con 8 datos quita el más alto y el más bajo */
export function mediaRecortada(xs: readonly number[], recorte = 0.15): number | null {
  if (!xs.length) return null
  const o = [...xs].sort((a, b) => a - b)
  const k = Math.floor(o.length * recorte)
  const medio = o.slice(k, o.length - k)
  return medio.reduce((a, b) => a + b, 0) / medio.length
}

const UNOS = [1, 1, 1, 1, 1, 1, 1]

/**
 * Lo que pesa cada día de la semana (lunes = 0), de los 56 días completos anteriores a hoy que estén en `dias` (media 1). Con menos de 3 semanas de
 * datos, o sin ventas, todos pesan 1. Cada peso entre 0,4 y 2 (un día raro no deja un día de la semana a cero).
 */
export function factoresDeSemana(dias: readonly DiaFc[], hoy: string, metrica: Metrica = 'ventas'): number[] {
  const desde = sumarDias(hoy, -56)
  const ventana = dias.filter((d) => d.dia >= desde && d.dia < hoy)
  if (ventana.length < 21) return [...UNOS]
  const por: number[][] = [[], [], [], [], [], [], []]
  for (const d of ventana) por[diaDeSemana(d.dia)].push(d[metrica])
  const medias = por.map((xs) => mediaRecortada(xs))
  const validas = medias.filter((m): m is number => m != null)
  const general = validas.reduce((a, b) => a + b, 0) / (validas.length || 1)
  if (!(general > 0)) return [...UNOS]
  const f = medias.map((m) => Math.min(2, Math.max(0.4, m == null ? 1 : m / general)))
  const media = f.reduce((a, b) => a + b, 0) / 7
  return f.map((x) => x / media)
}

/**
 * El ritmo de un día «medio» (cada día dividido por el peso de su día de la semana): mezcla las 2 últimas semanas completas y los días completos del mes,
 * con más peso para el mes cuanto más lleva (hasta la mitad a partir del día 15).
 */
export function ritmoBase(dias: readonly DiaFc[], hoy: string, factores: readonly number[], metrica: Metrica): { ritmo: number; ultimas2: number | null; mes: number | null; diasDelMesCompletos: number } {
  const neutro = (d: DiaFc) => d[metrica] / (factores[diaDeSemana(d.dia)] || 1)
  const completos = dias.filter((d) => d.dia < hoy)
  const ultimas2 = mediaRecortada(completos.filter((d) => d.dia >= sumarDias(hoy, -14)).map(neutro))
  const delMes = completos.filter((d) => d.dia >= inicioDeMes(hoy))
  const mes = mediaRecortada(delMes.map(neutro))
  const w = Math.min(delMes.length / 14, 0.5)
  const ritmo = mes == null ? (ultimas2 ?? 0) : ultimas2 == null ? mes : w * mes + (1 - w) * ultimas2
  return { ritmo: Math.max(0, ritmo), ultimas2, mes, diasDelMesCompletos: delMes.length }
}

/** Lo que queda del mes, pesado por el día de la semana: la parte de hoy que falta + los días que vienen */
export function pesoRestante(hoy: string, fraccion: number, factores: readonly number[]): number {
  const fr = Math.min(Math.max(fraccion, 0.05), 1)
  let r = (factores[diaDeSemana(hoy)] ?? 1) * (1 - fr)
  for (const d of diasDe(hoy)) if (d > hoy) r += factores[diaDeSemana(d)] ?? 1
  return r
}

/**
 * El pronóstico del cierre del mes de `hoy` para una cifra. `fraccion` = cuánto del día de hoy ha pasado (0–1). `anioPasado`, si lo hay: el mismo mes del
 * año pasado entero, y las 4 últimas semanas completas de ahora y del año pasado (las mismas, 364 días antes, para que caigan en el mismo día de la semana).
 */
export function pronosticar(
  dias: readonly DiaFc[],
  hoy: string,
  fraccion: number,
  factores: readonly number[],
  metrica: Metrica,
  anioPasado?: { mes: number | null; ult28: number | null; ult28AnioPasado: number | null } | null,
): Pronostico {
  const mes = inicioDeMes(hoy)
  const diasMes = diasDelMes(hoy)
  const fr = Math.min(Math.max(fraccion, 0.05), 1)
  const delMes = dias.filter((d) => d.dia >= mes && d.dia <= hoy)
  const llevas = delMes.reduce((a, d) => a + d[metrica], 0)
  const hoyV = delMes.find((d) => d.dia === hoy)?.[metrica] ?? 0
  const transcurridos = Number(hoy.slice(8, 10)) - 1 + fr
  const lineal = (llevas / transcurridos) * diasMes
  const { ritmo } = ritmoBase(dias, hoy, factores, metrica)
  const restantes = pesoRestante(hoy, fraccion, factores)
  const pronostico = llevas + ritmo * restantes
  let estacional: number | null = null
  if (anioPasado && anioPasado.mes != null && anioPasado.ult28 != null && anioPasado.ult28AnioPasado != null && anioPasado.ult28AnioPasado > 0) {
    const tendencia = Math.min(3, Math.max(0.3, anioPasado.ult28 / anioPasado.ult28AnioPasado))
    // Nunca menos de lo que ya se lleva
    estacional = Math.max(llevas, anioPasado.mes * tendencia)
  }
  const todos = [pronostico, lineal, ...(estacional != null ? [estacional] : [])]
  return {
    llevas,
    hoy: hoyV,
    pronostico,
    lineal,
    estacional,
    bajo: Math.max(llevas, Math.min(...todos)),
    alto: Math.max(...todos),
    ritmo,
    restantes,
    diasMes,
    transcurridos,
  }
}

export type EstadoPlan = 'cumplido' | 'bien' | 'justo' | 'mal'

export interface PlanDelMes {
  objetivo: number
  /** Pronóstico ÷ objetivo */
  cumplimiento: number
  estado: EstadoPlan
  /** Lo que tocaba llevar a esta hora con el objetivo repartido por días */
  tocaba: number
  /** Lo que se lleva − lo que tocaba (en positivo, por delante) */
  diferencia: number
  /** Lo que falta para el objetivo (0 si ya se ha llegado) */
  falta: number
  /** Lo que hay que hacer un día «medio» de los que quedan para llegar (null si ya no queda mes) */
  necesarioPorDia: number | null
  /** El día de hoy entero con el plan recalculado (lo de hoy ya hecho + lo que le toca a lo que queda de hoy) */
  metaHoy: number | null
  /** Cuánto más (o menos) que el ritmo de ahora es lo necesario: 0,08 = un 8 % más */
  sobreRitmo: number | null
  /** Cada día del mes: lo que le tocaba con el objetivo de partida, lo hecho (hasta hoy) y lo que le toca ahora (de hoy en adelante) */
  porDia: Array<{ dia: string; objetivo: number; real: number | null; ahora: number | null }>
}

/** El plan del mes para un objetivo: lo que tocaba, lo que falta y lo que hay que hacer cada día que queda */
export function planDelMes(dias: readonly DiaFc[], hoy: string, fraccion: number, factores: readonly number[], metrica: Metrica, objetivo: number, p: Pronostico): PlanDelMes {
  const fr = Math.min(Math.max(fraccion, 0.05), 1)
  const todos = diasDe(hoy)
  const peso = (d: string) => factores[diaDeSemana(d)] ?? 1
  const total = todos.reduce((a, d) => a + peso(d), 0)
  const objDia = (d: string) => (objetivo * peso(d)) / total
  const tocaba = todos.filter((d) => d < hoy).reduce((a, d) => a + objDia(d), 0) + objDia(hoy) * fr
  const falta = Math.max(0, objetivo - p.llevas)
  const necesarioPorDia = p.restantes > 0.0001 ? falta / p.restantes : null
  const real = new Map(dias.map((d) => [d.dia, d[metrica]]))
  const cumplimiento = objetivo > 0 ? p.pronostico / objetivo : 0
  const estado: EstadoPlan = p.llevas >= objetivo ? 'cumplido' : cumplimiento >= 1 ? 'bien' : cumplimiento >= 0.95 ? 'justo' : 'mal'
  return {
    objetivo,
    cumplimiento,
    estado,
    tocaba,
    diferencia: p.llevas - tocaba,
    falta,
    necesarioPorDia,
    metaHoy: necesarioPorDia == null ? null : p.hoy + necesarioPorDia * peso(hoy) * (1 - fr),
    sobreRitmo: necesarioPorDia != null && p.ritmo > 0 ? necesarioPorDia / p.ritmo - 1 : null,
    porDia: todos.map((d) => ({
      dia: d,
      objetivo: objDia(d),
      real: d <= hoy ? (real.get(d) ?? 0) : null,
      ahora: d < hoy || necesarioPorDia == null ? null : d === hoy ? p.hoy + necesarioPorDia * peso(d) * (1 - fr) : necesarioPorDia * peso(d),
    })),
  }
}

/**
 * Lo que se crece: los 3 últimos meses completos contra los mismos del año pasado (−50 % … +150 %). null si falta alguno de los seis o están a medias.
 */
export function crecimientoInteranual(meses: readonly MesFc[], hoy: string, metrica: Metrica): number | null {
  const de = new Map(meses.map((m) => [m.mes, m]))
  let ahora = 0
  let antes = 0
  for (let n = 1; n <= 3; n++) {
    const a = de.get(sumarMeses(hoy, -n))
    const b = de.get(sumarMeses(hoy, -n - 12))
    if (!a || !b || a.parcial || b.parcial) return null
    ahora += a[metrica]
    antes += b[metrica]
  }
  if (!(antes > 0)) return null
  return Math.min(1.5, Math.max(-0.5, ahora / antes - 1))
}

/** Un objetivo redondo: de 500 en 500 desde 10.000, de 100 en 100 desde 1.000, de 10 en 10 desde 100 */
export function redondear(v: number): number {
  const a = Math.abs(v)
  const paso = a >= 10_000 ? 500 : a >= 1_000 ? 100 : a >= 100 ? 10 : 1
  return Math.round(v / paso) * paso
}

/**
 * El objetivo sugerido de un mes para una cifra. `actual`: el pronóstico del mes en curso (si el mes de referencia es el de ahora, se usa en vez de lo que
 * se lleva). El crecimiento se aplica con tope (−30 % … +50 %): un +145 % de una cuenta pequeña no es un objetivo para todo el año que viene. Y para el mes
 * en curso nunca se sugiere menos que su pronóstico +5 % (un objetivo por debajo de lo que ya se va a hacer no dice nada). Devuelve también cómo se ha sacado.
 */
export const TOPE_CRECIMIENTO = { min: -0.3, max: 0.5 }
export function sugerirObjetivo(meses: readonly MesFc[], mes: string, hoy: string, metrica: Metrica, crecimiento: number | null, actual?: number | null): { valor: number; como: string } | null {
  const mesActual = inicioDeMes(hoy)
  const s = sugerirSinPronostico(meses, mes, hoy, metrica, crecimiento, actual)
  if (mes === mesActual && actual != null && actual > 0 && (!s || s.valor < actual)) return { valor: redondear(actual * 1.05), como: 'el pronóstico de este mes +5 %' }
  return s
}

function sugerirSinPronostico(meses: readonly MesFc[], mes: string, hoy: string, metrica: Metrica, crecimiento: number | null, actual?: number | null): { valor: number; como: string } | null {
  const de = new Map(meses.map((m) => [m.mes, m]))
  const ref = sumarMeses(mes, -12)
  const mesActual = inicioDeMes(hoy)
  const base = ref === mesActual ? (actual ?? null) : de.get(ref) && !de.get(ref)!.parcial ? de.get(ref)![metrica] : null
  const nombre = new Date(`${ref}T00:00:00Z`).toLocaleDateString('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  if (base != null && base > 0) {
    const c = crecimiento == null ? 0 : Math.min(TOPE_CRECIMIENTO.max, Math.max(TOPE_CRECIMIENTO.min, crecimiento))
    const topado = crecimiento != null && c !== crecimiento
    const pctTxt = `${c >= 0 ? '+' : '−'}${Math.round(Math.abs(c) * 100)} %`
    return {
      valor: redondear(base * (1 + c)),
      como:
        crecimiento == null
          ? `lo de ${nombre}${ref === mesActual ? ' (pronóstico)' : ''}`
          : `${nombre}${ref === mesActual ? ' (pronóstico)' : ''} ${pctTxt}, ${topado ? `el tope (se crece un ${crecimiento >= 0 ? '+' : '−'}${Math.round(Math.abs(crecimiento) * 100)} %)` : 'lo que se crece en los 3 últimos meses'}`,
    }
  }
  // Sin año pasado: la media de los 3 últimos meses completos que haya
  const ultimos = [1, 2, 3].map((n) => de.get(sumarMeses(hoy, -n))).filter((m): m is MesFc => Boolean(m && !m.parcial))
  if (!ultimos.length) return null
  const media = ultimos.reduce((a, m) => a + m[metrica], 0) / ultimos.length
  if (!(media > 0)) return null
  return { valor: redondear(media), como: `la media de ${ultimos.length === 1 ? 'el último mes' : `los ${ultimos.length} últimos meses`}` }
}

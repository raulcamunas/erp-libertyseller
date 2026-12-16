import type { EnCamino, LineaPlan, PlanCliente, ResumenPlan } from './plan-tipos'

/**
 * ¿LO ESTAMOS HACIENDO BIEN? — cómo va la reposición de un cliente.
 * ===================================================================
 * PURO. Se comprueba con como-vamos.prueba.ts. Lo pinta la pestaña «Cómo vamos» de Remesas (16 dic 2026, Raúl: «mira como si
 * fueses el propio empleado qué utilizarías tú para saber si voy a reponer stock bien o no, para analizar, revisar y trackear»).
 *
 * Responde a cuatro preguntas con lo que ya calcula el planificador, sin leer nada más:
 *
 *   1. ¿Hemos tenido stock? DISPONIBILIDAD de 90 días: de los días que podían venderse, cuántos hubo stock. Solo cuentan los
 *      productos que ya vendían ANTES de esos 90 días (`ventas180 > ventas90`): los días con stock de uno nuevo empiezan el día
 *      que entró, y contarlo como agotado antes de existir inventaba roturas. Y solo con la serie de stock fiable.
 *      Y solo lo que el plan GESTIONA: fuera los agotados hace mucho (que nadie ha dicho que se repongan), los descatalogados, lo
 *      que no vende y lo que no tiene datos. Con ellos, ShoesF salía «23 % con stock y 147.000 € perdidos» por 85 tallas viejas
 *      agotadas desde hace meses (16 dic 2026). Los agotados hace mucho se cuentan aparte: hay que preguntar al cliente.
 *   2. ¿Cuánto nos ha costado no tenerlo? VENTAS PERDIDAS: días sin stock × su ritmo con stock (× precio si lo hay). Es una
 *      estimación y se dice así.
 *   3. ¿Acierta la previsión? El acierto que ya mide el plan (lo previsto hace 30 días frente a lo vendido) y hacia qué lado falla.
 *   4. ¿Llegan los envíos? Los envíos dudosos (mucho tiempo de camino sin que Amazon reciba nada) y el plazo medido frente al que usa
 *      el plan.
 *
 * Y, para la tendencia, la foto diaria del plan (`fba_plan_pasadas.resumen`): agotados con ventas, roturas a 14 días y € en riesgo.
 */

export const DIAS_VENTANA = 90
/** A partir de aquí la disponibilidad es buena; por debajo de REGULAR, mala */
export const DISPONIBILIDAD_BIEN = 95
export const DISPONIBILIDAD_REGULAR = 85

export type Nota = 'bien' | 'regular' | 'mal' | 'sin_datos'

export interface ProductoQuePierde {
  sku: string
  asin: string | null
  nombre: string | null
  /** Días sin stock en los últimos 90 */
  diasSin: number
  /** Ventas perdidas estimadas (ud) */
  unidades: number
  /** null sin precio */
  euros: number | null
  /** Cómo está hoy */
  ahora: 'agotado' | 'rompe_pronto' | 'con_stock'
  /** Agotado hoy: cuándo vuelve con lo que ya va de camino (null = nada de camino) */
  vuelve: string | null
  /** Lo que propone el plan para él ahora (0 = nada) */
  propuesta: number
}

export interface ProductoDeMas {
  sku: string
  asin: string | null
  nombre: string | null
  vendibles: number
  cobertura: number
  /** Unidades por encima de la cobertura máxima */
  deMas: number
}

export interface PuntoDeTendencia {
  hoy: string
  agotados: number
  roturas14: number
  eurosEnRiesgo: number
  coberturaMediana: number | null
}

export interface EnvioDudoso {
  nombre: string
  referencia: string | null
  fechaEnvio: string | null
  dias: number | null
  unidades: number
}

export interface ComoVamos {
  nota: Nota
  disponibilidad: { pct: number | null; productos: number; diasSin: number; nuevosFuera: number; agotadosLargos: number }
  perdidas: { unidades: number; euros: number; sinPrecio: number; productos: number }
  peores: ProductoQuePierde[]
  acierto: { errorPct: number; desde: string; lado: 'corta' | 'larga' | null } | null
  envios: {
    dudosos: EnvioDudoso[]
    unidadesDudosas: number
    /** Transporte + recepción medidos (null = sin envíos medidos) frente a lo que usa el plan */
    plazoMedido: number | null
    plazoDelPlan: number
    enviosMedidos: number
  }
  deMas: { productos: number; unidades: number; lista: ProductoDeMas[]; coberturaMaxima: number }
  ahora: { agotadosConVentas: number; roturas14: number; eurosEnRiesgo: number }
}

const redondea = (n: number, d = 0) => Math.round(n * 10 ** d) / 10 ** d

function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta.slice(0, 10)}T00:00:00Z`) - Date.parse(`${desde.slice(0, 10)}T00:00:00Z`)) / 86_400_000)
}

type LineaMinima = Pick<LineaPlan, 'sku' | 'asin' | 'nombre' | 'ritmo' | 'precio' | 'vendibles' | 'coberturaDias' | 'agotadoHasta' | 'cantidad'> & {
  fuera?: LineaPlan['fuera']
}

/** Lo que el plan aparta y NO cuenta para la disponibilidad: no se gestiona (o no se sabe si se repone) */
const NO_SE_GESTIONA: ReadonlySet<string> = new Set([
  'agotado_largo', 'descatalogada', 'no_comprable', 'sin_datos', 'sin_ventas', 'talla_sin_ventas', 'en_cuarentena', 'fuera_de_temporada', 'antiguo', 'parado',
])

/** El ritmo con stock de una línea (ud/día): el base (lo que vendía cuando tenía stock; el previsto ya lleva la temporada que viene) */
const ritmoDe = (l: Pick<LineaPlan, 'ritmo'>): number => {
  const r = l.ritmo?.base ?? l.ritmo?.previsto ?? 0
  return Number.isFinite(r) && r > 0 ? r : 0
}

/** ¿Cuenta para la disponibilidad? Vende, ya vendía antes de la ventana y su serie de stock es fiable */
export function cuentaParaDisponibilidad(l: Pick<LineaPlan, 'ritmo'> & { fuera?: LineaPlan['fuera'] }): 'si' | 'nuevo' | 'no' {
  if (l.fuera && NO_SE_GESTIONA.has(l.fuera)) return 'no'
  if (ritmoDe(l) <= 0) return 'no'
  if (l.ritmo?.serieDeStockFiable === false) return 'no'
  // Agotado desde hace mucho: su ritmo sale del último periodo con stock, así que vendía antes. Es justo lo que más se pierde
  if (l.ritmo?.origen === 'ultimo_periodo') return 'si'
  const v90 = l.ritmo?.ventas90 ?? 0
  const v180 = l.ritmo?.ventas180 ?? 0
  return v180 > v90 ? 'si' : 'nuevo'
}

export function notaDe(pct: number | null): Nota {
  if (pct === null) return 'sin_datos'
  if (pct >= DISPONIBILIDAD_BIEN) return 'bien'
  if (pct >= DISPONIBILIDAD_REGULAR) return 'regular'
  return 'mal'
}

export interface EntradaComoVamos {
  hoy: string
  lineas: readonly LineaMinima[]
  enCamino: readonly EnCamino[]
  medidas: Pick<PlanCliente['medidas'], 'transporteMediano' | 'recepcionP75' | 'enviosMedidos'>
  plazo: Pick<PlanCliente['plazo'], 'transporte' | 'recepcion'>
  ajustes: Pick<PlanCliente['ajustes'], 'coberturaMaxima'>
  resumen: Pick<ResumenPlan, 'agotadosConVentas' | 'roturas14' | 'eurosEnRiesgo'>
  /** `lado` lo pone quien sepa si lo previsto se quedó corto o largo (null = no se sabe) */
  acierto: { errorPct: number; desde: string; previsto?: number; real?: number } | null
}

export function comoVamos(plan: EntradaComoVamos): ComoVamos {
  /* ---------- disponibilidad y ventas perdidas ---------- */
  let productos = 0
  let nuevosFuera = 0
  let diasPosibles = 0
  let diasCon = 0
  let unidades = 0
  let euros = 0
  let sinPrecio = 0
  const pierden: ProductoQuePierde[] = []
  let agotadosLargos = 0
  for (const l of plan.lineas) {
    if (l.fuera === 'agotado_largo') agotadosLargos++
    const cuenta = cuentaParaDisponibilidad(l)
    if (cuenta === 'nuevo') nuevosFuera++
    if (cuenta !== 'si') continue
    productos++
    const con = Math.max(0, Math.min(DIAS_VENTANA, l.ritmo.diasConStock90 ?? DIAS_VENTANA))
    diasPosibles += DIAS_VENTANA
    diasCon += con
    const sin = DIAS_VENTANA - con
    if (sin < 1) continue
    const ud = sin * ritmoDe(l)
    const eur = typeof l.precio === 'number' && l.precio > 0 ? ud * l.precio : null
    unidades += ud
    if (eur !== null) euros += eur
    else sinPrecio++
    const agotado = l.vendibles <= 0
    const rompe = !agotado && typeof l.coberturaDias === 'number' && l.coberturaDias < 14
    pierden.push({
      sku: l.sku,
      asin: l.asin,
      nombre: l.nombre,
      diasSin: redondea(sin),
      unidades: redondea(ud),
      euros: eur === null ? null : redondea(eur),
      ahora: agotado ? 'agotado' : rompe ? 'rompe_pronto' : 'con_stock',
      vuelve: agotado ? l.agotadoHasta ?? null : null,
      propuesta: Math.max(0, Math.round(l.cantidad ?? 0)),
    })
  }
  const pct = diasPosibles > 0 ? redondea((diasCon / diasPosibles) * 100, 1) : null
  // Por euros (lo que más duele); sin precio, detrás por unidades
  pierden.sort((a, b) => (b.euros ?? -1) - (a.euros ?? -1) || b.unidades - a.unidades)

  /* ---------- acierto: hacia qué lado ---------- */
  const a = plan.acierto
  const lado =
    a && typeof a.previsto === 'number' && typeof a.real === 'number' ? (a.previsto < a.real ? 'corta' : a.previsto > a.real ? 'larga' : null) : null
  const acierto = a ? { errorPct: a.errorPct, desde: a.desde, lado: lado as 'corta' | 'larga' | null } : null

  /* ---------- envíos ---------- */
  const dudosos: EnvioDudoso[] = plan.enCamino
    .filter((e) => e.dudoso)
    .map((e) => ({
      nombre: e.nombre,
      referencia: e.referenciaEnvio,
      fechaEnvio: e.fechaEnvio,
      dias: e.fechaEnvio ? diasEntre(e.fechaEnvio, plan.hoy) : null,
      unidades: Math.max(0, e.unidades - e.recibidas),
    }))
    .sort((x, y) => (y.dias ?? 0) - (x.dias ?? 0))
  const m = plan.medidas
  const plazoMedido = typeof m.transporteMediano === 'number' ? m.transporteMediano + (m.recepcionP75 ?? 0) : null

  /* ---------- stock de más ---------- */
  const coberturaMaxima = plan.ajustes?.coberturaMaxima ?? 90
  const deMasLista: ProductoDeMas[] = []
  for (const l of plan.lineas) {
    const r = ritmoDe(l)
    if (r <= 0 || l.vendibles <= 0) continue
    const cob = l.vendibles / r
    if (cob <= coberturaMaxima) continue
    deMasLista.push({ sku: l.sku, asin: l.asin, nombre: l.nombre, vendibles: l.vendibles, cobertura: redondea(cob), deMas: Math.max(0, Math.round(l.vendibles - r * coberturaMaxima)) })
  }
  deMasLista.sort((x, y) => y.deMas - x.deMas)

  return {
    nota: notaDe(pct),
    disponibilidad: { pct, productos, diasSin: redondea(diasPosibles - diasCon), nuevosFuera, agotadosLargos },
    perdidas: { unidades: redondea(unidades), euros: redondea(euros), sinPrecio, productos: pierden.length },
    peores: pierden.slice(0, 8),
    acierto,
    envios: {
      dudosos,
      unidadesDudosas: dudosos.reduce((s, d) => s + d.unidades, 0),
      plazoMedido,
      plazoDelPlan: (plan.plazo?.transporte ?? 0) + (plan.plazo?.recepcion ?? 0),
      enviosMedidos: m.enviosMedidos ?? 0,
    },
    deMas: { productos: deMasLista.length, unidades: deMasLista.reduce((s, x) => s + x.deMas, 0), lista: deMasLista.slice(0, 6), coberturaMaxima },
    ahora: { agotadosConVentas: plan.resumen?.agotadosConVentas ?? 0, roturas14: plan.resumen?.roturas14 ?? 0, eurosEnRiesgo: plan.resumen?.eurosEnRiesgo ?? 0 },
  }
}

/** La foto diaria del plan, en orden de fecha y una por día (la de `fba_plan_pasadas.resumen`) */
export function tendenciaDePasadas(filas: ReadonlyArray<{ hoy: string; resumen: Partial<ResumenPlan> | null }>): PuntoDeTendencia[] {
  const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)
  const porDia = new Map<string, PuntoDeTendencia>()
  for (const f of filas) {
    const r = f.resumen
    if (!r || typeof r !== 'object' || !f.hoy) continue
    porDia.set(f.hoy.slice(0, 10), {
      hoy: f.hoy.slice(0, 10),
      agotados: n(r.agotadosConVentas),
      roturas14: n(r.roturas14),
      eurosEnRiesgo: n(r.eurosEnRiesgo),
      coberturaMediana: typeof r.coberturaMediana === 'number' ? r.coberturaMediana : null,
    })
  }
  return [...porDia.values()].sort((a, b) => a.hoy.localeCompare(b.hoy))
}

/** ¿Mejora o empeora? Hoy frente al día más cercano a hace N días. Menos agotados con ventas = mejora */
export function rumbo(
  puntos: readonly PuntoDeTendencia[],
  dias = 30
): { antes: PuntoDeTendencia; ahora: PuntoDeTendencia; cambio: 'mejora' | 'empeora' | 'igual' } | null {
  if (puntos.length < 2) return null
  const ahora = puntos[puntos.length - 1]
  const t = (p: PuntoDeTendencia) => Date.parse(`${p.hoy}T00:00:00Z`)
  const objetivo = t(ahora) - dias * 86_400_000
  let antes = puntos[0]
  for (const p of puntos) if (Math.abs(t(p) - objetivo) < Math.abs(t(antes) - objetivo)) antes = p
  if (antes.hoy === ahora.hoy) return null
  const d = ahora.agotados - antes.agotados
  return { antes, ahora, cambio: d < 0 ? 'mejora' : d > 0 ? 'empeora' : 'igual' }
}

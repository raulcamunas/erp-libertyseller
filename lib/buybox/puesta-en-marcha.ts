/**
 * BUY BOX · LA PUESTA EN MARCHA DE UNA CUENTA. PURO (lo usan la pantalla, la ruta y las pruebas).
 *
 * 8 dic 2026, Raúl: «cuando enchufemos una cuenta nueva y pongamos los COGS en el tablero de ventas → Productos, que el motor de Buy Box los
 * tenga en cuenta y que podamos ya ponerlo activo con los parámetros necesarios para ganar la Buy Box».
 *
 *   · revisarCuenta()  lo que falta para encender el motor con garantías, paso a paso (vigilar, costes, comisiones, envío FBM, datos raros, freno)
 *                      y cuántos productos están listos, con cuántas Buy Box se podrían ganar con margen.
 *   · PERFILES         tres juegos de parámetros (prudente, equilibrado, agresivo) que se aplican de un clic. Ninguno toca la ganancia mínima en
 *                      euros si la cuenta tiene una: eso lo decide el cliente.
 *   · motivoNoApto()   por qué un producto no puede ir en dinámico todavía (o null si puede).
 */
import type { ConfigUI, CuentaBB, FilaBB } from './tipos-ui'
import { esGanable } from './decisiones'

export type Perfil = 'prudente' | 'equilibrado' | 'agresivo'

export const PERFILES: Record<Perfil, { nombre: string; resumen: string; ajustes: Partial<ConfigUI> }> = {
  prudente: {
    nombre: 'Prudente',
    resumen: 'Margen mínimo del 15 %, bajadas de como mucho un 8 % de golpe y 4 al día, 20 min entre cambios. Para empezar o con productos delicados.',
    ajustes: { margenMinPct: 15, maxCambioPct: 8, maxBajadasDia: 4, bajadaMaxDiaPct: 15, esperaCambioMin: 20, esperaSubidaMin: 60, pasoSubidaPct: 1.5, techoExtraPct: 20, siNoAlcanza: 'mantener', noCompetirAmazon: true, stockMinimo: 0 },
  },
  equilibrado: {
    nombre: 'Equilibrado',
    resumen: 'Margen mínimo del 10 %, bajadas de hasta un 15 % de golpe y 6 al día, 10 min entre cambios. Lo de partida del motor.',
    ajustes: { margenMinPct: 10, maxCambioPct: 15, maxBajadasDia: 6, bajadaMaxDiaPct: 25, esperaCambioMin: 10, esperaSubidaMin: 45, pasoSubidaPct: 2, techoExtraPct: 25, siNoAlcanza: 'mantener', noCompetirAmazon: true, stockMinimo: 0 },
  },
  agresivo: {
    nombre: 'Agresivo',
    resumen: 'Margen mínimo del 6 %, bajadas de hasta un 20 % de golpe y 10 al día, 5 min entre cambios; si no alcanza, se queda en el suelo. Para ganar Buy Box a toda costa (sin perder dinero).',
    ajustes: { margenMinPct: 6, maxCambioPct: 20, maxBajadasDia: 10, bajadaMaxDiaPct: 35, esperaCambioMin: 5, esperaSubidaMin: 30, pasoSubidaPct: 2.5, techoExtraPct: 30, siNoAlcanza: 'suelo', noCompetirAmazon: true, stockMinimo: 0 },
  },
}

/** Los ajustes de un perfil para una cuenta: si la cuenta tiene una ganancia mínima en euros, el % no se toca (manda el euro) */
export function ajustesDePerfil(perfil: Perfil, actual: Pick<ConfigUI, 'margenMinEur'>): Partial<ConfigUI> {
  const a = { ...PERFILES[perfil].ajustes }
  if (actual.margenMinEur != null) delete a.margenMinPct
  return a
}

/** ¿Qué perfil se parece más a los ajustes de ahora? (para marcarlo al abrir). null = a medida */
export function perfilActual(c: ConfigUI): Perfil | null {
  for (const p of ['prudente', 'equilibrado', 'agresivo'] as const) {
    const a = PERFILES[p].ajustes
    const igual = (Object.keys(a) as Array<keyof ConfigUI>).every((k) => k === 'margenMinPct' && c.margenMinEur != null ? true : c[k] === a[k])
    if (igual) return p
  }
  return null
}

/** ¿Lo enciende «Activar»? Listo, apagado y no apagado a mano por una persona */
export const seEnciende = (f: Pick<FilaBB, 'leidoAt' | 'stock' | 'coste' | 'feeRefPct' | 'dudoso' | 'canal' | 'feeFba' | 'precio' | 'error' | 'dinamico' | 'dinamicoPor' | 'reglaAmazon'>) =>
  !f.dinamico && f.dinamicoPor !== 'persona' && motivoNoApto(f) == null

/** Por qué un producto no puede ir en dinámico todavía. null = listo */
export function motivoNoApto(f: Pick<FilaBB, 'leidoAt' | 'stock' | 'coste' | 'feeRefPct' | 'dudoso' | 'canal' | 'feeFba' | 'precio' | 'error' | 'reglaAmazon'>): string | null {
  if (!f.leidoAt) return 'aún sin leer'
  if (f.precio == null) return 'sin oferta activa'
  if (!(f.stock > 0)) return 'sin stock'
  if (f.coste == null) return 'sin coste'
  if (f.feeRefPct == null) return 'sin comisiones'
  if (f.canal === 'FBA' && !(Number(f.feeFba) > 0)) return 'sin tarifa FBA'
  if (f.dudoso) return 'dato que no cuadra'
  // Amazon le mueve el precio: encenderlo sin más haría que los dos se pisaran. Se pasa con el botón «Pasar al motor»
  if (f.reglaAmazon) return 'precio automático de Amazon'
  return null
}

export type EstadoPaso = 'hecho' | 'aviso' | 'falta'
export interface Paso {
  id: 'vigilar' | 'costes' | 'comisiones' | 'envio' | 'dudosos' | 'amazon' | 'freno' | 'modo'
  estado: EstadoPaso
  titulo: string
  detalle: string
  /** Cuántos productos afecta (para el número grande) */
  n?: number
  /** Adónde ir a arreglarlo */
  ir?: 'ajustes' | 'productos' | 'ventas'
}

export interface RevisionCuenta {
  pasos: Paso[]
  /** Productos con stock que el motor lee */
  conStock: number
  /** Listos para el dinámico (coste, comisiones y nada raro) */
  aptos: number
  /** Ya en dinámico */
  dinamicos: number
  /** Listos y sin encender todavía (sin contar los que una persona apagó a mano: esos no se vuelven a encender solos) */
  porEncender: number
  /** Listos que una persona apagó a mano */
  apagadosAMano: number
  /** De los listos sin la Buy Box, cuántos se pueden ganar con margen */
  ganablesConMargen: number
  /** La suma del margen por unidad al precio de ganar de los ganables (vendiendo una de cada): para dar una idea en dinero */
  margenGanables: number
  /** Listo para darle a «Activar»: vigila, hay aptos y nada bloquea */
  listo: boolean
  /** Por qué no está listo (la primera cosa que falta) */
  bloqueo: string | null
}

const pctDe = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)

/** Todo lo que hay que saber para encender el motor en una cuenta, a partir de lo que ya se ve en la pantalla */
export function revisarCuenta(cuenta: Pick<CuentaBB, 'config' | 'mercados'>, filasCuenta: readonly FilaBB[], ahora = Date.now()): RevisionCuenta {
  const c = cuenta.config
  const leidas = filasCuenta.filter((f) => f.leidoAt)
  const conStock = leidas.filter((f) => f.stock > 0 && f.precio != null)
  const conCoste = conStock.filter((f) => f.coste != null)
  const conComision = conStock.filter((f) => f.feeRefPct != null)
  const aptos = conStock.filter((f) => motivoNoApto(f) == null)
  const dinamicos = filasCuenta.filter((f) => f.dinamico)
  const porEncender = aptos.filter((f) => !f.dinamico && f.dinamicoPor !== 'persona')
  const apagadosAMano = aptos.filter((f) => !f.dinamico && f.dinamicoPor === 'persona').length
  const ganables = aptos.filter(esGanable)
  const fbmSinEnvio = conStock.filter((f) => f.canal === 'FBM' && f.calc.envioFbm == null)
  const dudosos = conStock.filter((f) => f.dudoso)
  const deAmazon = conStock.filter((f) => f.reglaAmazon)
  const frenado = c.frenadoHasta != null && Date.parse(c.frenadoHasta) > ahora

  const pasos: Paso[] = []
  pasos.push(c.vigilar && cuenta.mercados.length > 0
    ? { id: 'vigilar', estado: 'hecho', titulo: 'Vigilando la Buy Box', detalle: `${cuenta.mercados.length} ${cuenta.mercados.length === 1 ? 'país' : 'países'}; ${conStock.length.toLocaleString('es-ES')} productos con stock leídos` }
    : { id: 'vigilar', estado: 'falta', titulo: 'Encender «Vigilar»', detalle: 'Sin vigilar no se lee nada. Leer no cambia ningún precio.', ir: 'ajustes' })
  if (c.vigilar && conStock.length > 0) {
    const p = pctDe(conCoste.length, conStock.length)
    pasos.push({
      id: 'costes', estado: p >= 90 ? 'hecho' : p >= 30 ? 'aviso' : 'falta', n: conStock.length - conCoste.length, ir: 'ventas',
      titulo: p >= 100 ? 'Todos con coste' : `${(conStock.length - conCoste.length).toLocaleString('es-ES')} productos sin coste`,
      detalle: p >= 100 ? 'El coste sale de Ventas › Productos (o del último lote).' : `Tienen coste ${conCoste.length.toLocaleString('es-ES')} de ${conStock.length.toLocaleString('es-ES')} (${p} %). Ponlo en Ventas › Productos: en cuanto esté, el motor lo usa.`,
    })
    const pc = pctDe(conComision.length, conStock.length)
    pasos.push({
      id: 'comisiones', estado: pc >= 90 ? 'hecho' : 'aviso', n: conStock.length - conComision.length,
      titulo: pc >= 100 ? 'Comisiones de Amazon leídas' : `${(conStock.length - conComision.length).toLocaleString('es-ES')} sin comisiones todavía`,
      detalle: pc >= 100 ? 'La comisión y la tarifa FBA de cada producto, de Amazon.' : 'Llegan solas con las lecturas (20 por llamada). En unas horas están todas.',
    })
    if (fbmSinEnvio.length > 0) pasos.push({ id: 'envio', estado: 'aviso', n: fbmSinEnvio.length, ir: 'ajustes', titulo: `${fbmSinEnvio.length.toLocaleString('es-ES')} FBM sin coste de envío`, detalle: 'El margen sale más alto de lo real. Pon el envío en Ajustes o en «Costo de envío» del tablero de ventas.' })
    else if (conStock.some((f) => f.canal === 'FBM')) pasos.push({ id: 'envio', estado: 'hecho', titulo: 'Envío de los FBM puesto', detalle: 'El margen de los FBM descuenta lo que cuesta mandarlos.' })
    pasos.push(dudosos.length > 0
      ? { id: 'dudosos', estado: 'aviso', n: dudosos.length, ir: 'productos', titulo: `${dudosos.length.toLocaleString('es-ES')} con un dato que no cuadra`, detalle: 'Coste o comisión rara: el motor no los toca hasta que se revisen. Los demás siguen.' }
      : { id: 'dudosos', estado: 'hecho', titulo: 'Ningún dato raro', detalle: 'Costes, comisiones y suelos con sentido frente al precio de mercado.' })
    if (deAmazon.length > 0) pasos.push({ id: 'amazon', estado: 'aviso', n: deAmazon.length, ir: 'productos', titulo: `${deAmazon.length.toLocaleString('es-ES')} con el precio automático de Amazon`, detalle: 'Amazon les mueve el precio con «Automatizar precios»: «Activar» no los enciende (se pisarían). En Productos, el botón «Amazon» de cada uno se lo quita, comprueba que Amazon lo ha quitado y lo pasa al motor.' })
  }
  if (frenado) pasos.push({ id: 'freno', estado: 'falta', ir: 'ajustes', titulo: 'Freno de emergencia echado', detalle: c.frenadoMotivo ?? 'Amazon rechazó muchos precios seguidos.' })
  if (c.vigilar) {
    pasos.push(c.modo === 'activo'
      ? { id: 'modo', estado: dinamicos.length > 0 ? 'hecho' : 'aviso', titulo: dinamicos.length > 0 ? `Activo en ${dinamicos.length.toLocaleString('es-ES')} productos` : 'Activo, pero ningún producto en dinámico', detalle: dinamicos.length > 0 ? 'Cambia precios de verdad, con suelo, techo y frenos.' : 'Enciende el dinámico en los listos con «Activar».' }
      : { id: 'modo', estado: 'aviso', titulo: 'En simulación', detalle: 'Decide y lo apunta en el Registro, pero no cambia ningún precio. Cuando te convenza, pásalo a activo.' })
  }

  const bloqueo = !c.vigilar ? 'Enciende «Vigilar» y espera a la primera lectura' : conStock.length === 0 ? 'Esperando la primera lectura de los productos con stock' : aptos.length === 0 ? (conCoste.length === 0 ? 'Ningún producto tiene coste: ponlo en Ventas › Productos' : 'Ningún producto está listo todavía (comisiones o datos que no cuadran)') : frenado ? 'El freno de emergencia está echado' : null
  return {
    pasos, conStock: conStock.length, aptos: aptos.length, dinamicos: dinamicos.length, porEncender: porEncender.length, apagadosAMano, ganablesConMargen: ganables.length,
    margenGanables: Math.round(ganables.reduce((a, f) => a + (f.margenGanar ?? 0), 0) * 100) / 100,
    listo: bloqueo == null, bloqueo,
  }
}

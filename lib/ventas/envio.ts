/**
 * COSTO DE ENVÍO · LO PURO (como «Costo de envío» de Sellerboard). Un perfil tiene una regla:
 *   · ninguno   sin gastos de envío
 *   · cobrado   lo que pagó el comprador por el envío (la de por defecto)
 *   · pedido    un importe fijo por pedido          · unidad   un importe fijo por unidad   (las de antes)
 *   · precio    tabla por país de destino × precio máximo del pedido
 *   · unidades  tabla por país × número máximo de unidades del pedido
 *   · peso      tabla por país × peso máximo del paquete (kg, con el peso de cada producto del catálogo de Amazon)
 * En las tablas, cada columna es un tope («hasta X»; null = sin límite) y cada fila un país (código ISO, el del mercado del pedido) o «resto».
 */

export type ReglaEnvio = 'ninguno' | 'cobrado' | 'pedido' | 'unidad' | 'precio' | 'unidades' | 'peso'
export const REGLAS_CON_TABLA: readonly ReglaEnvio[] = ['precio', 'unidades', 'peso']

export interface TablaEnvio {
  /** Topes de cada columna, de menor a mayor; null = sin límite (la última) */
  topes: Array<number | null>
  /** Una fila por país (ES, FR…) y «resto» para todos los demás. `importes[i]` es el de la columna i */
  filas: Array<{ zona: string; importes: Array<number | null> }>
}

export const TABLA_INICIAL: TablaEnvio = {
  topes: [null],
  filas: [
    { zona: 'ES', importes: [null] },
    { zona: 'resto', importes: [null] },
  ],
}

/** PURA. El importe de la tabla para un país y un valor (precio, unidades o peso del pedido). null si la tabla no lo cubre */
export function importeDeTabla(t: TablaEnvio | null | undefined, pais: string, valor: number): number | null {
  if (!t || !t.filas.length || !t.topes.length) return null
  const fila = t.filas.find((f) => f.zona.toUpperCase() === pais.toUpperCase()) ?? t.filas.find((f) => f.zona === 'resto')
  if (!fila) return null
  let col = t.topes.findIndex((tope) => tope === null || valor <= tope + 1e-9)
  if (col < 0) col = t.topes.length - 1 // por encima del último tope: el último
  const v = fila.importes[col]
  return v == null || !Number.isFinite(v) ? null : v
}

/**
 * PURA. El coste de envío de los pedidos FBM de una fila del resumen (un día, un país, un SKU), sin el detalle de cada pedido: se toma el pedido medio
 * de la fila (unidades por pedido; su precio, con el precio medio por unidad; su peso, con el del producto).
 */
export function costeDeFila(
  p: { regla: ReglaEnvio; importe: number; tabla?: TablaEnvio | null; porEuro?: number },
  x: { pedidos: number; unidades: number; cobrado: number; precioUnidad: number; pais: string; pesoUnidadKg: number | null }
): number {
  // Una línea de un pedido con varios productos cuyo pedido cuenta en otra (pedidos = 0): lo que va por pedido lo reparte el panel (repartirEnvio),
  // pero lo cobrado y lo fijo por unidad son suyos
  if (x.pedidos <= 0 && !['cobrado', 'unidad'].includes(p.regla)) return 0
  const aEuros = (v: number) => v / (p.porEuro && p.porEuro > 0 ? p.porEuro : 1)
  switch (p.regla) {
    case 'ninguno':
      return 0
    case 'cobrado':
      return x.cobrado
    case 'pedido':
      return aEuros(p.importe) * x.pedidos
    case 'unidad':
      return aEuros(p.importe) * x.unidades
    default: {
      const udsPorPedido = x.unidades / x.pedidos
      const valor = p.regla === 'precio' ? x.precioUnidad * udsPorPedido : p.regla === 'unidades' ? Math.ceil(udsPorPedido) : (x.pesoUnidadKg ?? 0) * udsPorPedido
      const imp = importeDeTabla(p.tabla, x.pais, valor)
      // Si la tabla no tiene importe para ese país y tramo, lo cobrado (como si no hubiera perfil)
      return imp == null ? x.cobrado : aEuros(imp) * x.pedidos
    }
  }
}

/** Reglas en las que se paga UN paquete por pedido, lleve lo que lleve */
export const esPorPedido = (r: ReglaEnvio | undefined): boolean => r === 'pedido' || (r !== undefined && REGLAS_CON_TABLA.includes(r))

/**
 * PURA. Reparte el envío de un paquete entre los productos que van dentro, según sus unidades. En céntimos y sin perder ninguno: la suma es siempre
 * el coste. (ShoesF, 21 dic 2026: dos pares en un pedido, uno llevaba los 3,60 € y el otro salía sin envío y con más beneficio del que tiene)
 */
export function repartirEnvio(coste: number, unidades: readonly number[]): number[] {
  const total = unidades.reduce((a, u) => a + Math.max(0, u), 0)
  const centimos = Math.round(coste * 100)
  let dado = 0
  let vistas = 0
  return unidades.map((u, i) => {
    vistas += total > 0 ? Math.max(0, u) : 1
    const hasta = i === unidades.length - 1 ? centimos : Math.round((centimos * vistas) / (total > 0 ? total : unidades.length))
    const parte = hasta - dado
    dado = hasta
    return parte / 100
  })
}

/** Un perfil de «Costo de envío» (migración 349; tabla y moneda, 351) */
export interface PerfilEnvio {
  id: string
  nombre: string
  prioridad: number
  desde: string | null
  hasta: string | null
  productos_modo: 'todos' | 'solo' | 'excepto'
  skus: string[]
  regla: ReglaEnvio
  importe: number
  /** Las reglas por tabla (precio, unidades, peso): país × tope. Migración 351 */
  tabla?: TablaEnvio | null
  moneda?: 'EUR' | 'USD'
}

/** PURA. El perfil que se lleva una fila (día y SKU): el primero por prioridad que la acepta. Ninguno = lo cobrado al comprador */
export function perfilDeLaFila(perfiles: readonly PerfilEnvio[], dia: string, sku: string): PerfilEnvio | null {
  for (const p of perfiles) {
    if (p.desde && dia < p.desde) continue
    if (p.hasta && dia > p.hasta) continue
    if (p.productos_modo === 'solo' && !p.skus.includes(sku)) continue
    if (p.productos_modo === 'excepto' && p.skus.includes(sku)) continue
    return p
  }
  return null
}

/**
 * PURA. Lo que cuesta mandar UN pedido FBM de una unidad de un SKU a un país (para el margen de Buy Box), en euros, con los mismos perfiles de
 * «Costo de envío» que el tablero. null = ningún perfil lo dice (no hay, o el que toca es «lo que paga el comprador»): Buy Box usa entonces el
 * suyo de Ajustes, o 0.
 */
export function envioDeUnPedido(
  perfiles: readonly PerfilEnvio[],
  dia: string,
  sku: string,
  pais: string,
  precioUnidad: number | null,
  pesoUnidadKg: number | null,
  porEuroUsd = 1
): number | null {
  const p = perfilDeLaFila(perfiles, dia, sku)
  if (!p) return null
  const aEuros = (v: number) => (p.moneda === 'USD' && porEuroUsd > 0 ? v / porEuroUsd : v)
  switch (p.regla) {
    case 'ninguno':
      return 0
    case 'cobrado':
      return null
    case 'pedido':
    case 'unidad':
      return aEuros(p.importe)
    default: {
      let valor = p.regla === 'precio' ? precioUnidad : p.regla === 'unidades' ? 1 : pesoUnidadKg
      // Sin el dato pero con un solo tramo (como el «Default» de ShoesF: un importe por país), el dato da igual
      if ((valor == null || !Number.isFinite(valor)) && p.tabla?.topes.length === 1) valor = 0
      if (valor == null || !Number.isFinite(valor)) return null
      const imp = importeDeTabla(p.tabla, pais, valor)
      return imp == null ? null : aEuros(imp)
    }
  }
}

/** PURA. El peso en kg de un valor del catálogo de Amazon con su unidad (kilograms, grams, pounds, ounces) */
export function aKg(peso: number | null | undefined, unidad: string | null | undefined): number | null {
  if (peso == null || !Number.isFinite(Number(peso))) return null
  const u = (unidad ?? 'kilograms').toLowerCase()
  const v = Number(peso)
  if (u.startsWith('g')) return v / 1000
  if (u.startsWith('pound') || u === 'lb' || u === 'lbs') return v * 0.453592
  if (u.startsWith('ounce') || u === 'oz') return v * 0.0283495
  return v
}

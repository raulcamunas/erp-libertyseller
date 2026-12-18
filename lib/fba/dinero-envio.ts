/**
 * EL DINERO DE UN ENVÍO (solo agencia, 18 dic 2026). PURO.
 *
 * Aproximado: lo vendido de cada referencia por su precio medio y su beneficio medio por unidad de los últimos 12 meses (la contabilidad de Amazon del
 * ERP, lib/fba/dinero-servidor.ts), y lo que queda por su precio y por su coste. No es la contabilidad del envío día a día: es para ver de un vistazo qué
 * envío ha dejado dinero y cuánto hay parado en el almacén.
 */

export interface DineroDeSku {
  /** Venta media por unidad, con IVA (lo que paga el comprador) */
  precio: number | null
  /** Beneficio neto medio por unidad (después de IVA, Amazon, publicidad y coste). null si la referencia no tiene coste puesto */
  neto: number | null
  /** Coste de compra por unidad */
  coste: number | null
}

export interface DineroDeEnvio {
  ingresado: number
  beneficio: number
  /** Parte de lo vendido cuyo beneficio se conoce (0–1): si es baja, el beneficio se queda corto */
  cobertura: number
  /** Lo que queda, a su precio de venta (con IVA) y a su coste */
  quedaAPrecio: number
  quedaACoste: number
  /** Unidades vendidas y que quedan sin precio conocido (lo que queda de ellas se valora con el margen medio del cliente sobre su coste) */
  sinPrecio: number
}

/** Cuántas veces su coste se vende de media una referencia del cliente (Σ precio ÷ Σ coste de las que tienen los dos). null si no hay ninguna */
export function vecesElCoste(porSku: Readonly<Record<string, DineroDeSku>>): number | null {
  let precio = 0
  let coste = 0
  for (const x of Object.values(porSku)) {
    if (x.precio == null || x.coste == null || !(x.coste > 0)) continue
    precio += x.precio
    coste += x.coste
  }
  return coste > 0 ? precio / coste : null
}

export function dineroDeEnvio(
  lineas: ReadonlyArray<{ sku: string; vendidas: number; quedanVendibles: number }>,
  porSku: Readonly<Record<string, DineroDeSku>>,
  /** Para lo que queda de una referencia que aún no se ha vendido (sin precio): su coste por esto (vecesElCoste) */
  vecesCoste: number | null = vecesElCoste(porSku)
): DineroDeEnvio {
  const d: DineroDeEnvio = { ingresado: 0, beneficio: 0, cobertura: 0, quedaAPrecio: 0, quedaACoste: 0, sinPrecio: 0 }
  let vendidas = 0
  let conNeto = 0
  for (const l of lineas) {
    const x = porSku[l.sku]
    const v = Math.max(0, l.vendidas)
    const q = Math.max(0, l.quedanVendibles)
    vendidas += v
    if (x?.precio != null) {
      d.ingresado += v * x.precio
      d.quedaAPrecio += q * x.precio
    } else {
      d.sinPrecio += v + q
      if (x?.coste != null && vecesCoste != null) d.quedaAPrecio += q * x.coste * vecesCoste
    }
    if (x?.neto != null) {
      d.beneficio += v * x.neto
      conNeto += v
    }
    if (x?.coste != null) d.quedaACoste += q * x.coste
  }
  d.cobertura = vendidas > 0 ? conNeto / vendidas : 1
  const r2 = (n: number) => Math.round(n * 100) / 100
  return { ...d, ingresado: r2(d.ingresado), beneficio: r2(d.beneficio), quedaAPrecio: r2(d.quedaAPrecio), quedaACoste: r2(d.quedaACoste) }
}

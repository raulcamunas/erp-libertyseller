'use client'

/**
 * A DÓNDE PIDE SUS DATOS EL TABLERO DE VENTAS. En el ERP, a /api/ventas (solo administradores). En la página del CLIENTE (/ventas/<token>, migración 366), a
 * /api/ventas-cliente/<token>, que solo da las cuentas de ese enlace y solo deja cambiar el coste de los productos. La página del cliente lo pone al montarse
 * (`ponerApiDeVentas`); todas las piezas del tablero (baldosas, gráfico, cuenta de resultados, catálogo, motivos de reembolso…) piden con `rutaVentas`.
 */
const DEL_ERP = '/api/ventas'
let base = DEL_ERP

export const rutaVentas = (resto = ''): string => `${base}${resto}`
export function ponerApiDeVentas(nueva: string | null) {
  base = nueva || DEL_ERP
}
/** ¿Se está enseñando el tablero a un cliente (con su enlace) y no en el ERP? */
export const esPanelDeCliente = (): boolean => base !== DEL_ERP

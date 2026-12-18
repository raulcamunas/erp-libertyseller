'use client'

import type { ClienteDeBarra } from './BarraDeClientes'
import { Bento } from './bento/Bento'

interface Props {
  clientes: ClienteDeBarra[]
  clienteInicial: string
  cuentaInicial: string | null
  pestana: string
}

/**
 * MARKETING TEST — el módulo entero (components/marketing-test/bento): la barra de cuentas a la izquierda, un periodo para todo y las pantallas.
 * Lo elegido viaja en la dirección (?c=cliente&p=cuenta&t=pestaña, y &a=ASIN, &k=campaña, &d=días), así que recargar o compartir el enlace lleva al mismo sitio.
 */
export function MarketingTest(props: Props) {
  return <Bento {...props} />
}

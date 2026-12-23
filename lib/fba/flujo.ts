/**
 * EL FLUJO DE UN ENVÍO A FBA: QUIÉN PUEDE HACER QUÉ Y CUÁNDO.
 * ==========================================================
 *
 * Función pura, sin base de datos ni red. Todo lo que decide está aquí y se
 * prueba sin montar nada — que es lo que hace falta cuando un paso en falso
 * imprime etiquetas equivocadas o crea un envío real en la cuenta de un cliente.
 *
 *
 * ============ DOS ACTORES QUE SE VAN PASANDO EL TURNO ============
 *
 *   borrador    LA AGENCIA monta qué se va a mandar. El cliente lo ve pero no
 *               lo toca: todavía es una propuesta.
 *   aprobada    EL CLIENTE ha dado el OK. Aquí y no antes se imprimen las
 *               etiquetas de producto: imprimir algo sin aprobar es tirar papel
 *               y, peor, pegar etiquetas de algo que luego no se manda.
 *   encajando   EL CLIENTE mete la mercancía en cajas y sube medidas y pesos.
 *               Es quien tiene la báscula.
 *   lista       El cliente ha terminado. Vuelve el turno a la agencia, que
 *               genera el manifiesto y el Excel de embalaje y crea el envío en
 *               Seller Central subiéndolos.
 *   enviada     La mercancía ha salido. El nº de envío FBA es OBLIGATORIO para
 *               llegar aquí: enlaza la remesa con el envío real de Seller Central
 *               y es lo que la hace pasar de «Propuestas» a «Envíos»; por él se
 *               sigue el estado y lo recibido.
 *   cerrada     Amazon ha terminado de recibir. Ya no cambia nada.
 *
 *
 * ============ SE PUEDE VOLVER ATRÁS, Y ES IMPORTANTE ============
 *
 * De `aprobada` se vuelve a `borrador` y de `lista` a `encajando`. Porque pasa:
 * el cliente aprueba y a los diez minutos dice «espera, quita las del 44». Sin
 * marcha atrás la única salida sería borrar la remesa y rehacerla, perdiendo lo
 * ya encajado.
 *
 * Y DESDE LA 216 NO HAY NINGÚN PASO SIN VUELTA. Lo había: `en_amazon`, en el que
 * el ERP creaba el plan de entrada por la API de Amazon y a partir de ahí
 * deshacerlo era cancelarlo allí. Ese paso se quitó porque nunca se usó —cero
 * remesas con plan en catorce envíos— y porque el envío se crea en Seller Central
 * a mano, subiendo los dos Excel que genera el ERP. Hasta `enviada` se puede
 * desandar: se marca por error y todavía no ha salido el camión.
 */

export type EstadoRemesa =
  | 'borrador'
  | 'aprobada'
  | 'encajando'
  | 'lista'
  | 'enviada'
  | 'cerrada'

/** Quién intenta mover el envío */
export type Actor = 'agencia' | 'cliente'

export interface Transicion {
  desde: EstadoRemesa
  hasta: EstadoRemesa
  /** Quién puede hacerla. Los dos significa cualquiera de ellos */
  quien: Actor[]
  /** El texto del botón, en el imperativo de quien lo pulsa */
  boton: string
  /** Qué pasa después. Se enseña antes de pulsar, no después */
  consecuencia: string
  /** ¿Hace falta que las cajas cuadren? */
  exigeCuadre?: boolean
  /** ¿Hace falta que cada caja tenga medidas y peso? */
  exigeMedidas?: boolean
  /** ¿Es irreversible? Se pide confirmación */
  irreversible?: boolean
  /**
   * ¿Hace falta el nº de envío FBA?
   *
   * Es lo que enlaza la remesa con el envío REAL de Seller Central. Sin él no hay
   * forma de preguntarle a Amazon por dónde va ni cuánto ha recibido, y la remesa
   * pasaría a «Envíos» —que solo enseña envíos de verdad— sin poder seguirse.
   */
  exigeReferencia?: boolean
}

export const TRANSICIONES: Transicion[] = [
  {
    desde: 'borrador',
    hasta: 'aprobada',
    // El cliente aprueba lo suyo; la agencia también puede, para los casos en
    // que el OK llega por teléfono y lo registra quien lo recibe.
    quien: ['cliente', 'agencia'],
    boton: 'Aprobar el envío',
    consecuencia: 'Se podrán imprimir las etiquetas de producto para empezar a etiquetar.',
  },
  {
    desde: 'aprobada',
    hasta: 'borrador',
    quien: ['agencia'],
    boton: 'Volver a borrador',
    consecuencia: 'Se podrá volver a cambiar qué se manda. Las etiquetas impresas dejarán de valer.',
  },
  {
    desde: 'aprobada',
    hasta: 'encajando',
    quien: ['cliente', 'agencia'],
    boton: 'Empezar a encajar',
    consecuencia: 'Se abren las cajas para meter medidas, pesos y qué va en cada una.',
  },
  {
    desde: 'encajando',
    hasta: 'lista',
    quien: ['cliente', 'agencia'],
    boton: 'He terminado de encajar',
    consecuencia: 'La agencia preparará el envío en Amazon con estas cajas.',
    exigeCuadre: true,
    exigeMedidas: true,
  },
  {
    // EL CALLEJÓN SIN SALIDA QUE ROMPÍA EL CIERRE REVERSIBLE.
    //
    // De 'encajando' solo se salía hacia 'lista'. O sea que quien se daba cuenta
    // a mitad del encajado de que faltaba una referencia no tenía por dónde
    // volver: había que terminar de encajar algo que ya se sabía que estaba mal,
    // pasar a 'lista' y deshacer dos pasos. Con el boceto reabrible eso no se
    // sostiene — un envío cambia hasta el último día.
    //
    // Se vuelve a 'aprobada' y no a 'borrador' a propósito: desandar UN paso.
    // Para cambiar qué se manda hay que seguir pasando por «Volver a borrador»,
    // que es el que sube la versión y marca las etiquetas impresas como viejas.
    desde: 'encajando',
    hasta: 'aprobada',
    quien: ['cliente', 'agencia'],
    boton: 'Volver atrás',
    consecuencia:
      'Se cierran las cajas y se vuelve al paso anterior. Lo encajado hasta ahora se conserva.',
  },
  {
    desde: 'lista',
    hasta: 'encajando',
    quien: ['cliente', 'agencia'],
    boton: 'Volver a las cajas',
    consecuencia: 'Se podrán corregir las cajas antes de que la agencia lo mande.',
  },
  {
    /**
     * EL ENVÍO SE CREA EN SELLER CENTRAL, NO AQUÍ.
     *
     * Antes había un paso 'en_amazon' entre estos dos: el ERP llamaba a la API
     * de Amazon, creaba el plan de entrada, elegía opciones de empaquetado y de
     * destino, y confirmaba. Eran 1.883 líneas y NUNCA SE USÓ — cero remesas con
     * inbound_plan_id, cero con paso_plan, en catorce envíos.
     *
     * Se quita a propósito y no por dejadez: el ERP es la herramienta que prepara
     * el envío —el boceto, las etiquetas con el SKU, los dos Excel— y quien lo
     * crea en Amazon es una persona, en Seller Central, subiendo esos ficheros.
     * Un asistente que replica media interfaz de Amazon hay que mantenerlo cada
     * vez que Amazon la cambia, y lo que se gana es no tener que ir a una pestaña.
     *
     * Así que de 'lista' se pasa directamente a 'enviada' cuando la mercancía ha
     * salido de verdad.
     */
    desde: 'lista',
    hasta: 'enviada',
    quien: ['agencia'],
    boton: 'Marcar como enviada',
    consecuencia:
      'Pasa a Envíos, enlazada con su envío de Amazon. Te pedimos el nº de envío FBA y lo comprobamos contra Amazon antes de marcarla.',
    exigeCuadre: true,
    exigeMedidas: true,
    exigeReferencia: true,
  },
  {
    desde: 'enviada',
    hasta: 'lista',
    quien: ['agencia'],
    boton: 'Volver atrás',
    consecuencia: 'Se marcó como enviada por error y todavía no ha salido.',
  },
  {
    desde: 'enviada',
    hasta: 'cerrada',
    quien: ['agencia'],
    boton: 'Cerrar',
    consecuencia: 'Amazon ha terminado de recibir. La remesa deja de moverse.',
  },
]

/** Cómo se llama cada estado en pantalla, y de qué color va */
export const ESTADOS: Record<
  EstadoRemesa,
  { texto: string; tono: 'borrador' | 'espera' | 'trabajo' | 'camino' | 'hecho'; pista: string }
> = {
  borrador: {
    texto: 'Borrador',
    tono: 'borrador',
    pista: 'Montando qué se va a mandar. El cliente todavía no lo ha aprobado.',
  },
  aprobada: {
    texto: 'Aprobada',
    tono: 'espera',
    pista: 'El cliente ha dado el OK. Toca imprimir etiquetas y empezar a etiquetar.',
  },
  encajando: {
    texto: 'Encajando',
    tono: 'trabajo',
    pista: 'El cliente está metiendo la mercancía en cajas y subiendo medidas y pesos.',
  },
  lista: {
    texto: 'Lista para enviar',
    tono: 'espera',
    pista: 'Las cajas están. Toca generar los dos Excel y crear el envío en Seller Central.',
  },
  enviada: { texto: 'Enviada', tono: 'camino', pista: 'La mercancía ha salido hacia Amazon.' },
  cerrada: { texto: 'Cerrada', tono: 'hecho', pista: 'Amazon ha terminado de recibir.' },
}

export interface Cuadre {
  /** Suma de lo declarado menos lo encajado, por SKU. 0 = cuadra */
  descuadres: Array<{ sku: string; declaradas: number; encajadas: number; diferencia: number }>
  cuadra: boolean
}

export interface EstadoDeCajas {
  cajas: number
  /** Cuántas no tienen las cuatro medidas o el peso */
  sinMedidas: number
  /** Cuántas están vacías: una caja sin contenido no es una caja */
  vacias: number
  /** Lo que se pasa de los límites de Amazon (23 kg, 63,5 cm) y no deja pasar a «Lista» (lib/fba/limites-caja.ts). Sin el dato, nada */
  fueraDeLimites?: string[]
}

export interface Motivo {
  /** Qué falta, en una frase que se pueda enseñar tal cual */
  texto: string
}

export interface Permiso {
  puede: boolean
  /** Por qué no. Vacío si puede */
  motivos: Motivo[]
}

/**
 * ¿Puede este actor hacer este paso, y si no, por qué exactamente?
 *
 * Devuelve TODOS los motivos, no el primero: si a una remesa le faltan los pesos
 * de dos cajas Y no cuadra, decir solo lo primero obliga a arreglar, reintentar,
 * y descubrir lo segundo. Se dice todo de una vez.
 */
export function puedeAvanzar(
  desde: EstadoRemesa,
  hasta: EstadoRemesa,
  actor: Actor,
  contexto: {
    cuadre?: Cuadre
    cajas?: EstadoDeCajas
    lineas?: number
    referencia?: string | null
    /**
     * El envío de su número YA HA SALIDO según Amazon (en tránsito, recibiéndose…). Entonces las cajas y el cuadre del ERP ya no se exigen:
     * las cajas de verdad están en Amazon. Pasa con la propuesta que se encajó fuera del ERP y el envío se hizo en Seller Central (ShoesF,
     * 23 dic 2026): sin esto no se podía enlazar nunca y su «+1» de envío nuevo no se iba. Lo decide la ruta preguntando a Amazon, no la pantalla.
     */
    yaEnAmazon?: boolean
  }
): Permiso {
  const t = TRANSICIONES.find((x) => x.desde === desde && x.hasta === hasta)
  if (!t) {
    return { puede: false, motivos: [{ texto: `No se puede pasar de «${desde}» a «${hasta}»` }] }
  }
  if (!t.quien.includes(actor)) {
    return {
      puede: false,
      motivos: [
        {
          texto:
            actor === 'cliente'
              ? 'Este paso lo tiene que dar Liberty Seller'
              : 'Este paso lo tiene que dar el cliente',
        },
      ],
    }
  }

  const motivos: Motivo[] = []

  // Una remesa sin referencias no se aprueba ni se manda
  if (desde === 'borrador' && (contexto.lineas ?? 0) === 0) {
    motivos.push({ texto: 'La remesa no tiene ninguna referencia' })
  }

  // Sin ninguna caja TODAS las referencias «faltan» por definición: «No hay ninguna caja» ya lo dice, y repetirlo
  // referencia por referencia —24 líneas iguales en la barra de abajo— tapaba la pantalla sin decir nada nuevo
  const exigeMedidas = !!t.exigeMedidas && !contexto.yaEnAmazon
  const exigeCuadre = !!t.exigeCuadre && !contexto.yaEnAmazon
  const sinCajas = exigeMedidas && (!contexto.cajas || contexto.cajas.cajas === 0)

  if (exigeMedidas) {
    const c = contexto.cajas
    if (!c || c.cajas === 0) {
      const total = (contexto.cuadre?.descuadres ?? []).reduce((s, d) => s + d.declaradas, 0)
      motivos.push({ texto: total > 0 ? `No hay ninguna caja: añade una y reparte las ${total.toLocaleString('es-ES')} unidades` : 'No hay ninguna caja' })
    } else {
      if (c.vacias > 0) {
        motivos.push({
          texto: `${c.vacias} caja${c.vacias === 1 ? ' está vacía' : 's están vacías'}: hay que decir qué va dentro o quitarla${c.vacias === 1 ? '' : 's'}`,
        })
      }
      if (c.sinMedidas > 0) {
        motivos.push({
          texto: `A ${c.sinMedidas} caja${c.sinMedidas === 1 ? ' le faltan' : 's les faltan'} las medidas o el peso`,
        })
      }
      // Antes solo lo miraba el envío por la API: una caja de 28 kg llegaba a «Lista», precintada, y fallaba al enviarla
      for (const texto of c.fueraDeLimites ?? []) motivos.push({ texto })
    }
  }

  if (t.exigeReferencia && !(contexto.referencia ?? '').trim()) {
    motivos.push({
      texto:
        'Falta el nº de envío FBA: lo da Seller Central al crear el envío y es lo que enlaza esta ' +
        'remesa con el envío real',
    })
  }

  if (exigeCuadre && contexto.cuadre && !contexto.cuadre.cuadra && !sinCajas) {
    const faltan = contexto.cuadre.descuadres.filter((x) => x.diferencia > 0)
    const sobran = contexto.cuadre.descuadres.filter((x) => x.diferencia < 0)
    for (const m of resumirDescuadres(faltan, 'faltan')) motivos.push({ texto: m })
    for (const m of resumirDescuadres(sobran, 'sobran')) motivos.push({ texto: m })
  }

  return { puede: motivos.length === 0, motivos }
}

/**
 * HASTA CUÁNTAS REFERENCIAS SE DICEN UNA A UNA.
 *
 * Con dos o tres, saber CUÁLES es lo útil y cabe en pantalla. Con más, una línea por referencia es una
 * pared de avisos casi idénticos —«faltan 5 de las 5», «faltan 6 de las 6»…— y la lista de cuáles ya está
 * en «Pendiente de repartir», que es donde se mira. Pasado este número se dice una sola vez cuánto y en
 * cuántas.
 */
export const MAX_DESCUADRES_EN_DETALLE = 3

function resumirDescuadres(lista: Cuadre['descuadres'], sentido: 'faltan' | 'sobran'): string[] {
  if (lista.length === 0) return []
  if (lista.length <= MAX_DESCUADRES_EN_DETALLE) {
    return lista.map((d) => {
      const n = Math.abs(d.diferencia)
      return sentido === 'faltan'
        ? `${d.sku}: ${n === 1 ? 'falta 1 unidad' : `faltan ${n} unidades`} por encajar de las ${d.declaradas} declaradas`
        : `${d.sku}: hay ${n} ${n === 1 ? 'unidad' : 'unidades'} de más en las cajas (declaradas ${d.declaradas})`
    })
  }
  const unidades = lista.reduce((s, d) => s + Math.abs(d.diferencia), 0)
  return [
    sentido === 'faltan'
      ? `Faltan ${unidades.toLocaleString('es-ES')} unidades por encajar en ${lista.length} referencias`
      : `Hay ${unidades.toLocaleString('es-ES')} unidades de más en las cajas, en ${lista.length} referencias`,
  ]
}

/** Los pasos que este actor puede dar ahora mismo desde este estado */
export function siguientesPasos(estado: EstadoRemesa, actor: Actor): Transicion[] {
  return TRANSICIONES.filter((t) => t.desde === estado && t.quien.includes(actor))
}

/**
 * ¿Se pueden imprimir ya las etiquetas de producto?
 *
 * Desde que el cliente aprueba y hasta el final. NO en borrador: lo que se está
 * mirando todavía puede cambiar, y una etiqueta pegada en la caja equivocada
 * cuesta más de quitar que de imprimir.
 */
export function puedeImprimirEtiquetas(estado: EstadoRemesa): boolean {
  return estado !== 'borrador'
}

/** ¿Se pueden tocar las cajas? Solo mientras se encaja */
export function puedeEditarCajas(estado: EstadoRemesa): boolean {
  return estado === 'encajando'
}

/** ¿Se puede cambiar QUÉ se manda? Solo mientras es una propuesta */
export function puedeEditarLineas(estado: EstadoRemesa): boolean {
  return estado === 'borrador'
}

/** El orden para pintar la barra de progreso. `cerrada` no entra: es el final */
export const PASOS_VISIBLES: EstadoRemesa[] = [
  'borrador',
  'aprobada',
  'encajando',
  'lista',
  'enviada',
]

export function indiceDePaso(estado: EstadoRemesa): number {
  const i = PASOS_VISIBLES.indexOf(estado)
  return i >= 0 ? i : PASOS_VISIBLES.length
}

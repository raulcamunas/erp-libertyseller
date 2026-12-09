/**
 * EL COGS QUE SALE DEL FICHERO DEL ERP DEL CLIENTE · LO PURO. Lo que va a la base y al correo está en costes-erp-servidor.ts.
 *
 * Shoplamp (Comercial Argi) manda cada día su volcado de stock (ARTICULOS_STOCKS.xlsx) y trae el «Coste Med.Pond.» de cada artículo: lo que le cuesta
 * una unidad. El motor de stock ya sabe a qué SKU de Amazon va cada artículo (el diccionario y los EAN); aquí se le pone a ese SKU su coste.
 *
 * LOS PACKS (Raúl, 9 dic 2026: «que los precios sean x30, x50 o lo que ponga en el producto»): el coste del ERP es POR UNIDAD, también en los artículos
 * que se llaman «Caja 25 und» (comprobado: CEBADOR S2 Caja 25 vale 0,10 € y su COGS puesto a mano era 2,50 €). Si el título de Amazon dice que es un
 * pack de N, el coste es N × el del ERP. Lo que dice el título no siempre es verdad: «Osram LUMILUX T5 HO, 20 unidades» se vende suelto (es el título
 * del fabricante). Por eso, si N × coste pasa del precio al que se vende, no se toca y queda para revisar.
 */

/** Las columnas de coste que se buscan en el fichero, por orden (la primera que exista) */
export const COLUMNAS_COSTE = ['Coste Med.Pond.', 'Coste Med. Pond.', 'Coste Medio Ponderado', 'Coste Medio', 'Precio Coste', 'Coste']

/** Un pack de más de esto es casi seguro una medida o un modelo, no unidades */
const MAX_UNIDADES = 500

/** Quita acentos y pasa a minúsculas, para que «Lámparas» y «lamparas» sean lo mismo */
function plano(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/**
 * Lo que va detrás del número y dice que NO son unidades: «Pack de 2×20W» son 2 (el 20 va con W), pero «Set 3 W» no es un set de 3.
 * Se mira justo detrás del número.
 */
const NO_ES_UNIDAD = /^\s*(?:w|v|mm|cm|m|k|kw|lm|lx|°|º|%|g|gr|kg|ml|l|h|hz|a|mah|v~)\b/

const PATRONES: RegExp[] = [
  // «Pack de 6», «PACK X 50», «Pack 25x Tubo», «Lote de 5», «Paquete de 2», «1 paquete con 25», «Caja 25 unds», «Confezione da 10», «Packung mit 10»,
  // «Pack of 4», «Blister 2»
  /\b(?:pack|lote|paquete|caja|confezione|packung|blister|bolsa)\s*(?:de|da|di|of|mit|con|x|×)?\s*(\d{1,3})(?![\d.,])/g,
  // «10 unidades», «20 uds», «6 unità», «10 pcs», «1 Stück», «12 piezas», «4 units». NO «2 tubos» ni «2 bombillas»: «Regleta LED 2 tubos» o una
  // bajo consumo «con 2 tubos» son UNA unidad (Shoplamp, 9 dic 2026). «Pack de 6 bombillas» ya lo coge el «pack»
  // El número suelto: no pegado a un modelo («G24q-2 Bombillas» no son 2) ni a una medida («2,5 unidades»)
  /(?<![\w.,/-])(\d{1,3})\s*(?:x\s*)?(?:uds?|unid|unidades|unita|pezzi|pz|stuck|stk|pcs|piezas|units?|pieces)\b/g,
  // «25er Pack», «10er-Pack», «4-Pack», «4 Pack»
  /(?<![\w.,/-])(\d{1,3})\s*(?:er)?\s*-?\s*pack\b/g,
]

export interface UnidadesDelTitulo {
  /** Cuántas unidades del artículo del ERP lleva lo que se vende en Amazon. 1 = suelto (o no lo dice) */
  unidades: number
  /** El trozo del título que lo dice (para enseñarlo) */
  texto: string | null
  /** El título dice dos cantidades distintas: no se adivina, se revisa */
  dudoso: boolean
}

/** CUÁNTAS UNIDADES DICE EL TÍTULO QUE LLEVA. Sin nada que lo diga, 1 */
export function unidadesDelTitulo(titulo: string | null | undefined): UnidadesDelTitulo {
  const t = plano(titulo ?? '')
  const vistos = new Map<number, string>()
  for (const re of PATRONES) {
    re.lastIndex = 0
    for (let m = re.exec(t); m; m = re.exec(t)) {
      const n = Number(m[1])
      const detras = t.slice(m.index + m[0].length)
      // «pack de 2x20w»: el número del pack va bien; lo que no vale es un número pegado a una unidad de medida
      if (re === PATRONES[0] && NO_ES_UNIDAD.test(detras)) continue
      if (!Number.isInteger(n) || n < 1 || n > MAX_UNIDADES) continue
      if (!vistos.has(n)) vistos.set(n, (titulo ?? '').slice(m.index, m.index + m[0].length).trim())
    }
  }
  // «1 Stück», «lote de 1»: suelto, lo diga como lo diga
  const mayores = [...vistos.entries()].filter(([n]) => n > 1)
  if (mayores.length === 0) return { unidades: 1, texto: vistos.get(1) ?? null, dudoso: false }
  if (mayores.length > 1) return { unidades: 1, texto: mayores.map(([, s]) => s).join(' / '), dudoso: true }
  return { unidades: mayores[0][0], texto: mayores[0][1], dudoso: false }
}

export const redondear = (x: number) => Math.round(x * 100) / 100

export type QuePasa = 'nuevo' | 'cambia' | 'igual' | 'a mano' | 'revisar'

export interface DecisionCoste {
  /** El coste que le toca (unidad del ERP × unidades del pack), redondeado a céntimos. null = no se escribe */
  coste: number | null
  que: QuePasa
  unidades: number
  motivo: string | null
}

/**
 * QUÉ SE HACE CON EL COSTE DE UN SKU.
 *   · costeUnidad: el del ERP (por unidad). precio: al que se vende en Amazon (con IVA), si se sabe.
 *   · aMano: alguien lo ha cambiado a mano después de encender esto → se respeta.
 *   · Un pack cuyo coste pasaría del precio de venta no se toca: el título miente (o el precio) y hay que mirarlo.
 */
export function decidirCoste(args: {
  costeUnidad: number
  titulo: string | null
  precio: number | null
  actual: number | null
  aMano: boolean
  diferenciaMinima?: number
}): DecisionCoste {
  const u = unidadesDelTitulo(args.titulo)
  if (u.dudoso) return { coste: null, que: 'revisar', unidades: 1, motivo: `El título dice dos cantidades distintas (${u.texto}): pon el coste a mano` }
  const coste = redondear(args.costeUnidad * u.unidades)
  if (u.unidades > 1 && args.precio != null && args.precio > 0 && coste >= args.precio) {
    return { coste: null, que: 'revisar', unidades: u.unidades, motivo: `«${u.texto}» × ${args.costeUnidad} € = ${coste} €, más que el precio (${args.precio} €): ¿se vende suelto?` }
  }
  if (args.aMano) return { coste, que: 'a mano', unidades: u.unidades, motivo: null }
  const minimo = args.diferenciaMinima ?? 0.01
  if (args.actual != null && Math.abs(args.actual - coste) < minimo - 1e-9) return { coste, que: 'igual', unidades: u.unidades, motivo: null }
  return { coste, que: args.actual == null ? 'nuevo' : 'cambia', unidades: u.unidades, motivo: u.unidades > 1 ? `Pack de ${u.unidades} («${u.texto}»)` : null }
}

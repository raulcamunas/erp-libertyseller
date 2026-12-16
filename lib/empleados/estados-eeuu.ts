/**
 * LOS ESTADOS DE EE. UU.: por su nombre (en inglés o en español), por su sigla y POR EL CÓDIGO POSTAL.
 *
 * Aparte de payset.ts para que el formulario de datos de pago (que va al navegador) lo use sin cargar las listas de Payset.
 *
 * El código postal (16 dic 2026): Jhanna escribió «Orlando», su ciudad, en la casilla del estado, y el Excel de Payset la dejaba fuera con «No reconozco el estado
 * «Orlando» de EE. UU.». Su ZIP, 32822, ya dice que es Florida: las tres primeras cifras de un ZIP son siempre del mismo estado (tabla pública de USPS).
 */

const POR_NOMBRE: Record<string, string> = {
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO', connecticut: 'CT', delaware: 'DE', florida: 'FL',
  georgia: 'GA', hawaii: 'HI', hawai: 'HI', idaho: 'ID', illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
  luisiana: 'LA', maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS', misisipi: 'MS', missouri: 'MO',
  misuri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'nuevo hampshire': 'NH', 'new jersey': 'NJ', 'nueva jersey': 'NJ',
  'new mexico': 'NM', 'nuevo mexico': 'NM', 'new york': 'NY', 'nueva york': 'NY', 'north carolina': 'NC', 'carolina del norte': 'NC', 'north dakota': 'ND',
  'dakota del norte': 'ND', ohio: 'OH', oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', pensilvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'carolina del sur': 'SC', 'south dakota': 'SD', 'dakota del sur': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA',
  washington: 'WA', 'west virginia': 'WV', 'virginia occidental': 'WV', wisconsin: 'WI', wyoming: 'WY', 'district of columbia': 'DC', 'distrito de columbia': 'DC',
  'puerto rico': 'PR', guam: 'GU', 'islas virgenes': 'VI', 'virgin islands': 'VI',
}

/** El nombre en español de cada sigla, para los mensajes («Florida (FL)») */
export const NOMBRE_DEL_ESTADO: Readonly<Record<string, string>> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia',
  HI: 'Hawái', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Luisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts',
  MI: 'Míchigan', MN: 'Minnesota', MS: 'Misisipi', MO: 'Misuri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'Nuevo Hampshire', NJ: 'Nueva Jersey',
  NM: 'Nuevo México', NY: 'Nueva York', NC: 'Carolina del Norte', ND: 'Dakota del Norte', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregón', PA: 'Pensilvania',
  RI: 'Rhode Island', SC: 'Carolina del Sur', SD: 'Dakota del Sur', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'Virginia Occidental', WI: 'Wisconsin', WY: 'Wyoming', DC: 'Distrito de Columbia', PR: 'Puerto Rico', GU: 'Guam', VI: 'Islas Vírgenes',
}

const SIGLAS = new Set(Object.keys(NOMBRE_DEL_ESTADO))
const sinAcentos = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
// Igual que en payset.ts: sin acentos, en minúsculas y con . , / ( ) como espacios
const plano = (s: string) => sinAcentos(s).toLowerCase().replace(/[.,/()]/g, ' ').replace(/\s+/g, ' ').trim()

/** El estado con sus 2 letras («Carolina del Norte / NC» → NC, «Illinois» → IL, «fl» → FL); null si no se reconoce (una ciudad, por ejemplo) */
export function estadoDeEeuu(texto: unknown): string | null {
  const t = sinAcentos(String(texto ?? '')).trim()
  // La sigla en mayúsculas dentro del texto («Carolina del Norte / NC»); en minúsculas solo si es todo lo que hay («fl»): «de» no es Delaware
  if (t.length === 2 && SIGLAS.has(t.toUpperCase())) return t.toUpperCase()
  const sigla = t.match(/\b([A-Z]{2})\b/g)?.find((x) => x !== 'US' && SIGLAS.has(x))
  if (sigla) return sigla
  const p = plano(t)
  if (POR_NOMBRE[p]) return POR_NOMBRE[p]
  const encontrado = Object.keys(POR_NOMBRE)
    .sort((a, b) => b.length - a.length)
    .find((k) => new RegExp(`\\b${k}\\b`).test(p))
  return encontrado ? POR_NOMBRE[encontrado] : null
}

/**
 * Las tres primeras cifras del ZIP → estado (USPS). En orden: las excepciones van antes del tramo que las contiene (055 Massachusetts dentro de Vermont, 201 Virginia
 * dentro de Washington D. C., 733 Texas dentro de Oklahoma). Fuera los tramos militares (090–099, 340, 962–966).
 */
const TRAMOS: ReadonlyArray<readonly [number, number, string]> = [
  [5, 5, 'NY'], [6, 7, 'PR'], [8, 8, 'VI'], [9, 9, 'PR'],
  [10, 27, 'MA'], [28, 29, 'RI'], [30, 38, 'NH'], [39, 49, 'ME'], [55, 55, 'MA'], [50, 59, 'VT'], [60, 69, 'CT'], [70, 89, 'NJ'],
  [100, 149, 'NY'], [150, 196, 'PA'], [197, 199, 'DE'], [201, 201, 'VA'], [200, 205, 'DC'], [206, 219, 'MD'], [220, 246, 'VA'], [247, 268, 'WV'],
  [270, 289, 'NC'], [290, 299, 'SC'], [300, 319, 'GA'], [398, 399, 'GA'], [320, 339, 'FL'], [341, 349, 'FL'],
  [350, 369, 'AL'], [370, 385, 'TN'], [386, 397, 'MS'], [400, 427, 'KY'], [430, 459, 'OH'], [460, 479, 'IN'], [480, 499, 'MI'],
  [500, 528, 'IA'], [530, 549, 'WI'], [550, 567, 'MN'], [569, 569, 'DC'], [570, 577, 'SD'], [580, 588, 'ND'], [590, 599, 'MT'],
  [600, 629, 'IL'], [630, 658, 'MO'], [660, 679, 'KS'], [680, 693, 'NE'], [700, 714, 'LA'], [716, 729, 'AR'], [733, 733, 'TX'], [730, 749, 'OK'], [750, 799, 'TX'],
  [800, 816, 'CO'], [820, 831, 'WY'], [832, 838, 'ID'], [840, 847, 'UT'], [850, 865, 'AZ'], [870, 884, 'NM'], [885, 885, 'TX'], [889, 898, 'NV'],
  [900, 961, 'CA'], [967, 968, 'HI'], [969, 969, 'GU'], [970, 979, 'OR'], [980, 994, 'WA'], [995, 999, 'AK'],
]

/** El estado por el código postal de EE. UU. («32822» o «32822-1234» → FL); null si no son 5 cifras o el tramo no es de ningún estado */
export function estadoPorCodigoPostal(codigo: unknown): string | null {
  const m = String(codigo ?? '').trim().match(/^(\d{5})(?:[-\s]?\d{4})?$/)
  if (!m) return null
  const tres = Number(m[1].slice(0, 3))
  return TRAMOS.find(([de, a]) => tres >= de && tres <= a)?.[2] ?? null
}

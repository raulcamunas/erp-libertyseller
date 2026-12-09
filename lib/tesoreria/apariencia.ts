import type { TonoEstado } from '@/lib/estilo/denso'

/**
 * LA CARA DE TESORERÍA: el emoticono de cada cliente (el mismo que lleva en Tareas Clientes), el de cada gasto y el orden de la lista.
 *
 * Puro, sin base de datos: la página lee las tres tablas y esto las cruza.
 */

/** Quita tildes, formas legales y todo lo que no sea letra o número: «Zapaterías Basoco, S.L.» → «zapateriasbasoco» */
export function claveDeNombre(nombre: string): string {
  return nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/\b(s\.?\s?l\.?\s?u\.?|s\.?\s?l\.?|s\.?\s?a\.?|llc|ltd|inc|fzco)\b\.?/g, ' ')
    .replace(/[^a-z0-9]/g, '')
}

/** Lo de dentro de los paréntesis también cuenta: «GFY Logistic S.L (Jamones Tapas Party + Pokershop)» es también «Jamones Tapas Party» */
function clavesDe(nombre: string): string[] {
  const dentro = [...nombre.matchAll(/\(([^)]*)\)/g)].flatMap((m) => m[1].split(/[+,/&]/))
  return [nombre, ...dentro].map(claveDeNombre).filter((k) => k.length >= 3)
}

/** Dos nombres son el mismo cliente si sus claves son iguales o una contiene a la otra (con al menos 4 letras, para que «ab» no case con todo) */
function casan(a: string, b: string): boolean {
  if (a === b) return true
  const [corta, larga] = a.length <= b.length ? [a, b] : [b, a]
  return corta.length >= 4 && larga.includes(corta)
}

/** Los colores de Notion (los de Tareas Clientes) en los tonos del ERP */
const TONO_DE_NOTION: Record<string, TonoEstado> = {
  gray: 'gris',
  brown: 'ambar',
  orange: 'naranja',
  yellow: 'ambar',
  green: 'verde',
  blue: 'azul',
  purple: 'violeta',
  pink: 'magenta',
  red: 'rojo',
}

export type Apariencia = { emoji: string; tono: TonoEstado }

/**
 * EL EMOTICONO DE CADA CLIENTE DE TESORERÍA, sacado de Tareas Clientes.
 *
 * Primero por el cliente del ERP enlazado con él (clients.treasury_client_id: «ShoesF» es «Zapaterías Basoco»), y si no por el propio nombre
 * de Tesorería. Una ficha de Tareas Clientes no se reparte a dos clientes de Tesorería: el primero que case se la queda.
 */
export function aparienciaDeClientes(
  tesoreria: ReadonlyArray<{ id: string; name: string }>,
  erp: ReadonlyArray<{ name: string; treasury_client_id: string | null }>,
  tareas: ReadonlyArray<{ nombre: string; icono: string | null; color: string | null }>
): Record<string, Apariencia> {
  const fichas = tareas.filter((t) => t.icono).map((t) => ({ ...t, clave: claveDeNombre(t.nombre) }))
  const salida: Record<string, Apariencia> = {}
  const usadas = new Set<string>()
  const darle = (id: string, f: (typeof fichas)[number]) => {
    salida[id] = { emoji: f.icono as string, tono: TONO_DE_NOTION[f.color ?? ''] ?? 'gris' }
    usadas.add(f.nombre)
  }
  // Dos vueltas: primero los enlazados por el ERP (son seguros) y luego por nombre, para que un nombre parecido no le quite la ficha a un enlace
  for (const t of tesoreria) {
    const nombresErp = erp.filter((c) => c.treasury_client_id === t.id).flatMap((c) => clavesDe(c.name))
    const f = fichas.find((x) => !usadas.has(x.nombre) && nombresErp.some((k) => casan(k, x.clave)))
    if (f) darle(t.id, f)
  }
  for (const t of tesoreria) {
    if (salida[t.id]) continue
    const propias = clavesDe(t.name)
    const f = fichas.find((x) => !usadas.has(x.nombre) && propias.some((k) => casan(k, x.clave)))
    if (f) darle(t.id, f)
  }
  return salida
}

/** El emoticono de una categoría de gasto (y del bloque del equipo) */
export const EMOJI_DE_CATEGORIA: Record<string, string> = {
  equipo: '👥',
  marketing: '📣',
  software: '🧩',
  otros: '🧾',
}

/** Palabra que aparece en el concepto → su emoticono. El orden importa: la primera que casa manda («Google Workspace» antes que «Google») */
const EMOJI_POR_PALABRA: ReadonlyArray<readonly [RegExp, string]> = [
  [/claude|anthropic/, '🧠'],
  [/chatgpt|openai|gpt|gemini|perplexity|mistral/, '🤖'],
  [/keepa/, '📈'],
  [/workspace|gmail|correo|email|mail/, '📧'],
  [/google ?one|drive|icloud|dropbox|almacenamiento/, '☁️'],
  [/sellerboard/, '📊'],
  [/helium/, '🎈'],
  [/metricool|buffer|hootsuite|calendario/, '📅'],
  [/rinkel|zadarma|aircall|telefon|movil|llamadas/, '📞'],
  [/hubstaff|clockify|toggl|fichaje/, '⏱️'],
  [/supabase|base de datos|postgres/, '🗄️'],
  [/easypanel|hostinger|servidor|vps|hosting|hetzner|aws|vercel/, '🖥️'],
  [/notion/, '📝'],
  [/slack|discord|whatsapp/, '💬'],
  [/canva|figma|adobe|photoshop|diseno/, '🎨'],
  [/zoho|factura|holded|quipu/, '🧾'],
  [/postmark|millionverifier|mailchimp|brevo|sendgrid/, '✉️'],
  [/linkedin/, '💼'],
  [/meta|facebook|instagram|tiktok|ads|anuncio|publicidad|campana/, '📣'],
  [/smartscout|store ?leads|jungle|scout|apollo|leads/, '🔎'],
  [/elevenlabs|remotion|voz|video|youtube/, '🎬'],
  [/github|cursor|copilot|codigo/, '👨‍💻'],
  [/dominio|domain|godaddy|namecheap|web/, '🌐'],
  [/seguro/, '🛡️'],
  [/gestor|asesor|abogado|notario/, '🧑‍💼'],
  [/alquiler|oficina|coworking/, '🏢'],
  [/banco|comision|payset|stripe|paypal|wise|revolut/, '🏦'],
  [/viaje|vuelo|hotel|tren|taxi|uber|gasolina/, '✈️'],
  [/comida|cena|restaurante|cafe/, '🍽️'],
  [/formacion|curso|mentor|libro/, '🎓'],
  [/regalo|cesta/, '🎁'],
  [/impuesto|iva|hacienda|irpf|seguridad social|autonomo/, '🏛️'],
  [/amazon/, '📦'],
]

/** El emoticono de un gasto por su concepto; si no se reconoce, el de su categoría */
export function emojiDeGasto(concepto: string, categoria: string): string {
  const texto = concepto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
  for (const [patron, emoji] of EMOJI_POR_PALABRA) if (patron.test(texto)) return emoji
  return EMOJI_DE_CATEGORIA[categoria] ?? '🧾'
}

/**
 * EL ORDEN NUEVO AL ARRASTRAR UN CLIENTE. `orden` son todos los clientes en su orden de ahora (también los que no se ven este mes); el que
 * se arrastra pasa a ocupar el sitio de `destino`. Devuelve la posición nueva (1, 2, 3…) solo de los que cambian, para no reescribir de más.
 */
export function posicionesTrasMover(
  orden: ReadonlyArray<{ id: string; position: number | null }>,
  movido: string,
  destino: string
): Array<{ id: string; position: number }> {
  const desde = orden.findIndex((c) => c.id === movido)
  const hasta = orden.findIndex((c) => c.id === destino)
  if (desde < 0 || hasta < 0 || desde === hasta) return []
  const lista = [...orden]
  const [quitado] = lista.splice(desde, 1)
  lista.splice(hasta, 0, quitado)
  return lista.map((c, i) => ({ id: c.id, position: i + 1, antes: c.position })).filter((c) => c.antes !== c.position).map(({ id, position }) => ({ id, position }))
}

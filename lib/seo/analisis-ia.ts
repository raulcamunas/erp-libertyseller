/**
 * SEO · EL ANÁLISIS CON IA DE UN PRODUCTO (migración 370). PURO: tipos, la corrección de lo que contesta la IA y el subrayado de cada campo del editor.
 *
 * Por qué existe (Raúl, 30 nov 2026): el editor recomendaba meter «la cuenta juego de mesa» en el título de Nippon porque es la búsqueda con más compras, sin ver
 * que «La Cuenta» es OTRO juego. Las búsquedas de Brand Analytics de un producto traen nombres de otros productos y marcas de la competencia (Hitster, que
 * además llega mal escrito: «hipster»), y lo único que lo puede separar con fiabilidad es leerlas sabiendo qué es el producto. La IA las lee UNA vez por
 * producto y deja:
 *   · cada búsqueda clasificada: «producto» (busca literalmente esto), «generica» (la categoría, que este producto satisface), «otro_producto» (nombra otro
 *     producto concreto) o «marca_ajena» (lleva una marca de otra empresa), con el nombre ajeno si lo hay;
 *   · cada palabra con su color para el editor: VERDE (la usa quien compra esto: ponerla), AMARILLO (floja: no la busca nadie o no aporta) y ROJO (no puede
 *     ir: marca o producto de otro, o promete algo que el producto no es).
 * El editor colorea con eso al momento, sin preguntar a la IA en cada tecla; lo que se escribe nuevo y la IA no ha visto se le pregunta al dejar de escribir.
 */

import { normalizar, raiz } from './cobertura'
import { claveDeMarca } from './marcas'
import { promocionalesEn } from './norma'

export type TipoDeBusqueda = 'producto' | 'generica' | 'otro_producto' | 'marca_ajena'
export type NivelDePalabra = 'verde' | 'amarillo' | 'rojo'
/** En el léxico además «neutro»: palabras normales de frase (verbos, adjetivos corrientes) y palabras corrientes que solo forman parte de un nombre ajeno
 *  («card», «game», «dragon»: el nombre entero ya se vigila aparte). Se saben vistas pero no se colorean */
export type NivelDelLexico = NivelDePalabra | 'neutro'

export interface BusquedaAnalizada {
  q: string
  tipo: TipoDeBusqueda
  /** La marca o el producto ajeno que nombra («La Cuenta», «Hitster»), si lo hay */
  nombre: string | null
  motivo: string | null
}

export interface PalabraAnalizada {
  nivel: NivelDelLexico
  motivo: string
}

export interface AnalisisDeProducto {
  asin: string
  busquedas: BusquedaAnalizada[]
  /** Por palabra normalizada (sin tildes, en minúsculas) */
  palabras: Record<string, PalabraAnalizada>
  /** Lo que la IA ha visto para hacerlo: si cambia (búsquedas nuevas, otro título), se repite */
  huella: string
  modelo: string | null
  hechoAt: string
}

/** Palabras que no se colorean: artículos, preposiciones… (las de cobertura.ts más alguna) */
const VACIAS = new Set(['que', 'su', 'sus', 'es', 'se', 'tu', 'tus', 'muy', 'mas', 'como', 'este', 'esta', 'estos', 'estas', 'ese', 'esa', 'nos', 'les', 'de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'o', 'u', 'con', 'sin', 'para', 'por', 'en', 'un', 'una', 'unos', 'unas', 'a', 'al', 'lo', 'mi', 'te', 'ti', 'si', 'no', 'ya', 'hay', 'cada', 'todo', 'toda', 'todos', 'todas', 'the', 'of', 'and', 'for', 'with', 'to', 'in', 'on', 'an', 'or', 'is', 'it', 'your', 'et', 'le', 'les', 'des', 'du', 'pour', 'avec', 'der', 'die', 'das', 'und', 'mit', 'fur', 'il', 'gli', 'per'])

export const esVacia = (clave: string) => VACIAS.has(clave) || clave.length < 2 || /^\d+$/.test(clave)

/** La clave de una palabra para el léxico: como normaliza el resto de SEO (minúsculas, sin tildes) */
export const claveDePalabra = (palabra: string) => normalizar(palabra).replace(/\s+/g, '')

/** Las palabras de un texto con su posición (para pintar el subrayado encima del texto tal cual) */
export function palabrasConPosicion(texto: string): Array<{ inicio: number; fin: number; palabra: string; clave: string }> {
  const salida: Array<{ inicio: number; fin: number; palabra: string; clave: string }> = []
  const re = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu
  let m: RegExpExecArray | null
  while ((m = re.exec(texto))) salida.push({ inicio: m.index, fin: m.index + m[0].length, palabra: m[0], clave: claveDePalabra(m[0]) })
  return salida
}

/* ------------------------------------------------------------------ */
/* Lo que contesta la IA, corregido                                     */
/* ------------------------------------------------------------------ */

const TIPOS: ReadonlySet<string> = new Set(['producto', 'generica', 'otro_producto', 'marca_ajena'])
const NIVELES: ReadonlySet<string> = new Set(['verde', 'amarillo', 'rojo', 'neutro'])

/** Solo las búsquedas que se le dieron, con un tipo válido. El nombre ajeno tiene que estar de verdad en la búsqueda (palabras enteras) */
export function limpiarBusquedas(crudo: unknown, dadas: readonly string[]): BusquedaAnalizada[] {
  const validas = new Map(dadas.map((q) => [claveDeMarca(q), q]))
  const salida = new Map<string, BusquedaAnalizada>()
  for (const x of Array.isArray(crudo) ? (crudo as Array<Record<string, unknown>>) : []) {
    const q = typeof x.q === 'string' ? validas.get(claveDeMarca(x.q)) : undefined
    const tipo = typeof x.t === 'string' ? x.t : typeof x.tipo === 'string' ? x.tipo : ''
    if (!q || !TIPOS.has(tipo)) continue
    const nombreCrudo = typeof x.n === 'string' ? x.n.trim() : typeof x.nombre === 'string' ? x.nombre.trim() : ''
    const nombre = nombreCrudo && ` ${claveDeMarca(q)} `.includes(` ${claveDeMarca(nombreCrudo)} `) ? nombreCrudo : null
    const motivo = typeof x.m === 'string' ? x.m.trim().slice(0, 160) : typeof x.motivo === 'string' ? x.motivo.trim().slice(0, 160) : null
    salida.set(claveDeMarca(q), { q, tipo: tipo as TipoDeBusqueda, nombre, motivo: motivo || null })
  }
  return [...salida.values()]
}

/** El léxico: solo palabras sueltas con un nivel válido y un motivo corto */
export function limpiarPalabras(crudo: unknown): Record<string, PalabraAnalizada> {
  const salida: Record<string, PalabraAnalizada> = {}
  for (const x of Array.isArray(crudo) ? (crudo as Array<Record<string, unknown>>) : []) {
    const p = typeof x.p === 'string' ? claveDePalabra(x.p) : ''
    const nivel = typeof x.c === 'string' ? x.c : typeof x.nivel === 'string' ? x.nivel : ''
    if (!p || esVacia(p) || !NIVELES.has(nivel)) continue
    const motivo = (typeof x.m === 'string' ? x.m : typeof x.motivo === 'string' ? x.motivo : '').trim().slice(0, 140)
    salida[p] = { nivel: nivel as NivelDelLexico, motivo: motivo || (nivel === 'verde' ? 'La usa quien compra este producto' : nivel === 'rojo' ? 'No debería ir en esta ficha' : nivel === 'neutro' ? '' : 'Aporta poco') }
  }
  return salida
}

/** Los nombres ajenos (marcas y productos de otros) que ha encontrado la IA, sin repetir */
export function nombresAjenos(busquedas: readonly BusquedaAnalizada[]): string[] {
  const vistos = new Map<string, string>()
  for (const b of busquedas) if ((b.tipo === 'otro_producto' || b.tipo === 'marca_ajena') && b.nombre) vistos.set(claveDeMarca(b.nombre), b.nombre)
  return [...vistos.values()]
}

export const esAjena = (t: TipoDeBusqueda) => t === 'otro_producto' || t === 'marca_ajena'

/* ------------------------------------------------------------------ */
/* El subrayado de un campo del editor                                  */
/* ------------------------------------------------------------------ */

export type CampoSubrayado = 'titulo' | 'highlights' | 'bullets' | 'backend' | 'descripcion'

export interface TrozoSubrayado {
  inicio: number
  fin: number
  nivel: NivelDePalabra
  motivo: string
  /** La palabra (o la marca entera) tal cual está en el texto */
  texto: string
}

export interface ContextoDeSubrayado {
  /** El léxico de la IA (puede estar vacío mientras se analiza) */
  palabras: Readonly<Record<string, PalabraAnalizada>>
  /** Marcas y productos de otros (las de la cuenta y las de la IA), por su clave normalizada */
  ajenas: ReadonlyArray<{ clave: string; texto: string }>
  /** La marca propia (no se pinta de rojo aunque coincida con algo) */
  marcaPropia?: string | null
  /** Lo que hay en el resto de la ficha, para avisar en el backend de lo repetido */
  restoDeLaFicha?: string
}

/**
 * Los trozos coloreados de un texto. Por orden de fuerza:
 *   1. ROJO: una marca o un producto de otro (aunque sea de varias palabras: «la cuenta», «winning moves») y, en el título, el lenguaje promocional.
 *   2. Lo que diga la IA de la palabra (verde, amarillo o rojo).
 *   3. AMARILLO: en el backend, la palabra que ya está arriba (repetir no suma); en el título, la que sale más de dos veces.
 * Lo que la IA aún no ha visto y no cae en ninguna regla se queda sin color (y se le pregunta al dejar de escribir).
 */
export function subrayar(texto: string, campo: CampoSubrayado, ctx: ContextoDeSubrayado): TrozoSubrayado[] {
  if (!texto) return []
  const palabras = palabrasConPosicion(texto)
  const propia = claveDeMarca(ctx.marcaPropia ?? '')
  const tomadas = new Array<boolean>(palabras.length).fill(false)
  const trozos: TrozoSubrayado[] = []

  // 1 · Marcas y productos de otros (frases enteras), de la más larga a la más corta
  const claves = palabras.map((p) => claveDeMarca(p.palabra))
  const ajenas = [...ctx.ajenas].filter((a) => a.clave && a.clave !== propia).sort((a, b) => b.clave.split(' ').length - a.clave.split(' ').length)
  for (const a of ajenas) {
    const partes = a.clave.split(' ')
    for (let i = 0; i + partes.length <= palabras.length; i++) {
      if (tomadas[i]) continue
      let igual = true
      for (let k = 0; k < partes.length; k++) if (claves[i + k] !== partes[k] || tomadas[i + k]) igual = false
      if (!igual) continue
      for (let k = 0; k < partes.length; k++) tomadas[i + k] = true
      const inicio = palabras[i].inicio
      const fin = palabras[i + partes.length - 1].fin
      trozos.push({ inicio, fin, nivel: 'rojo', motivo: `«${a.texto}» es de la competencia: no puede ir en la ficha`, texto: texto.slice(inicio, fin) })
    }
  }

  // Lo promocional del título (oferta, mejor, gratis…): rojo
  const promo = campo === 'titulo' ? new Set(promocionalesEn(texto).map((p) => claveDePalabra(p))) : new Set<string>()
  const repetidasTitulo = new Map<string, number>()
  if (campo === 'titulo') for (const p of palabras) if (!esVacia(p.clave)) repetidasTitulo.set(raiz(p.clave), (repetidasTitulo.get(raiz(p.clave)) ?? 0) + 1)
  const arriba = campo === 'backend' && ctx.restoDeLaFicha ? new Set(palabrasConPosicion(ctx.restoDeLaFicha).map((p) => raiz(p.clave))) : null

  palabras.forEach((p, i) => {
    if (tomadas[i] || esVacia(p.clave)) return
    const deLaIa = ctx.palabras[p.clave] ?? ctx.palabras[raiz(p.clave)]
    let nivel: NivelDePalabra | null = null
    let motivo = ''
    if (promo.has(p.clave)) {
      nivel = 'rojo'
      motivo = 'Lenguaje promocional: Amazon no lo admite en el título'
    } else if (deLaIa && deLaIa.nivel !== 'neutro') {
      nivel = deLaIa.nivel
      motivo = deLaIa.motivo
    }
    // Lo que no suma por repetido (sin pisar un rojo)
    if (nivel !== 'rojo') {
      if (arriba?.has(raiz(p.clave))) {
        nivel = 'amarillo'
        motivo = 'Ya está en el título, los highlights o las viñetas: repetirla en el backend no suma'
      } else if (campo === 'titulo' && (repetidasTitulo.get(raiz(p.clave)) ?? 0) > 2) {
        nivel = 'amarillo'
        motivo = 'Sale más de dos veces en el título'
      }
    }
    if (!nivel) return
    trozos.push({ inicio: p.inicio, fin: p.fin, nivel, motivo, texto: p.palabra })
  })
  return trozos.sort((a, b) => a.inicio - b.inicio)
}

/** Las palabras de unos textos que la IA todavía no ha visto (para preguntárselas al dejar de escribir), sin repetir */
export function palabrasSinRevisar(textos: readonly string[], palabras: Readonly<Record<string, PalabraAnalizada>>, ajenas: ReadonlyArray<{ clave: string }>, maximo = 60): string[] {
  const ajenasSueltas = new Set(ajenas.flatMap((a) => a.clave.split(' ')))
  const salida = new Map<string, string>()
  for (const t of textos)
    for (const p of palabrasConPosicion(t)) {
      if (esVacia(p.clave) || palabras[p.clave] || palabras[raiz(p.clave)] || ajenasSueltas.has(p.clave) || salida.has(p.clave)) continue
      salida.set(p.clave, p.palabra.toLowerCase())
      if (salida.size >= maximo) return [...salida.values()]
    }
  return [...salida.values()]
}

/* ------------------------------------------------------------------ */
/* Lo que se le pide a la IA                                            */
/* ------------------------------------------------------------------ */

export function instruccionesDeAnalisis(idioma: string): string {
  return [
    'Eres analista senior de SEO de Amazon en la agencia Liberty Seller. Te doy UN producto (su ficha) y las búsquedas reales de Amazon que lo han mostrado (Brand Analytics), y palabras sueltas.',
    `El marketplace está en ${idioma}.`,
    '',
    'A) Clasifica CADA búsqueda en "t":',
    '- "producto": busca literalmente este producto o lo describe (su tipo concreto, su tema, su uso). Ej.: para un trivial de cultura japonesa, «juego de preguntas anime», «trivial japon».',
    '- "generica": busca la categoría amplia y este producto la satisface aunque no sea lo único que encaje. Ej.: «juegos de mesa», «regalo friki», «juegos de mesa familiares».',
    '- "otro_producto": nombra OTRO producto concreto (otro juego, otra saga, otra película, otro personaje con licencia, otro modelo), aunque sea de la misma categoría. Ej.: «la cuenta juego de mesa», «hitster», «dobble», «harry potter juego de mesa», «monopoly». Aunque quien la escribe compre juegos de mesa, NO busca este.',
    '- "marca_ajena": lleva la marca comercial de otra empresa (fabricante o tienda). Ej.: «juegos asmodee», «hasbro gaming».',
    'Pon en "n" la marca o el producto ajeno tal cual aparece en la búsqueda (aunque esté mal escrito, como «hipster» por Hitster), o null. La marca del propio producto y las de «marcasDelCliente» NO son ajenas nunca.',
    'En "m", el motivo en 3-8 palabras en español.',
    '',
    'B) Da un color a CADA palabra de la lista "palabras" (en "c"), pensando en si debe estar en la ficha de ESTE producto:',
    '- "verde": describe el producto y la usan compradores de este producto (está en búsquedas "producto" o "generica" con compras, o es un sinónimo claro).',
    '- "amarillo": parece una palabra clave pero es floja (casi nadie la busca) o dudosa para este producto (una edad, un público o un uso que no encaja del todo). NO para palabras normales de una frase.',
    '- "rojo": NO puede ir: una palabra que POR SÍ SOLA nombra otra marca, otro producto o licencia (lego, dixit, hitster, murdoku, naruto) o algo que el producto no es y engañaría (otra categoría, otro material).',
    '- "neutro": palabras normales de frase (verbos, adverbios, adjetivos corrientes, números) y palabras corrientes que solo forman parte del nombre de otro producto (card, game, rock, dragon, ball, código, secreto): ese nombre entero ya se vigila aparte. Las palabras de «marcasDelCliente» son "verde" o "neutro", nunca "rojo".',
    'En "m", el motivo en 3-10 palabras en español, concreto para este producto (vacío si es "neutro").',
    '',
    'Contesta SOLO JSON: {"b":[{"q":"<búsqueda tal cual>","t":"producto|generica|otro_producto|marca_ajena","n":<texto o null>,"m":"<motivo>"}],"p":[{"p":"<palabra tal cual>","c":"verde|amarillo|rojo|neutro","m":"<motivo>"}]}',
  ].join('\n')
}

export function mensajeDeAnalisis(d: { marca: string | null; marcasDelCliente?: readonly string[]; ficha: { titulo: string | null; highlights: string | null; bullets: readonly string[]; backend: string | null }; busquedas: ReadonlyArray<{ q: string; compras: number | null; volumen: number | null }>; palabras: readonly string[]; marcasConocidas: readonly string[] }): string {
  return JSON.stringify(
    {
      marcaPropia: d.marca,
      marcasDelCliente: (d.marcasDelCliente ?? []).slice(0, 40),
      ficha: { titulo: d.ficha.titulo, itemHighlights: d.ficha.highlights, viñetas: d.ficha.bullets.slice(0, 7).map((b) => b.slice(0, 300)), backend: d.ficha.backend },
      marcasDeLaCompetenciaYaConocidas: d.marcasConocidas.slice(0, 80),
      busquedas: d.busquedas.map((b) => ({ q: b.q, compras: b.compras, volumen: b.volumen })),
      palabras: d.palabras,
    },
    null,
    0,
  )
}

/** Para palabras nuevas que se escriben en el editor: solo el léxico */
export function instruccionesDePalabras(idioma: string): string {
  return [
    'Eres analista senior de SEO de Amazon en la agencia Liberty Seller. Te doy UN producto (su ficha) y palabras que alguien está escribiendo en su ficha.',
    `El marketplace está en ${idioma}. Da un color a CADA palabra, pensando en si debe estar en la ficha de ESTE producto:`,
    '- "verde": describe el producto y es una palabra que usarían para buscarlo.',
    '- "amarillo": parece una palabra clave pero es floja (poco buscada) o dudosa para este producto. NO para palabras normales de una frase.',
    '- "rojo": NO puede ir: una palabra que por sí sola nombra otra marca, otro producto o licencia, o algo que el producto no es y engañaría.',
    '- "neutro": palabras normales de frase (verbos, adverbios, adjetivos corrientes, números). La marca del propio producto nunca es "rojo".',
    'En "m", el motivo en 3-10 palabras en español, concreto para este producto (vacío si es "neutro").',
    'Contesta SOLO JSON: {"p":[{"p":"<palabra>","c":"verde|amarillo|rojo|neutro","m":"<motivo>"}]}',
  ].join('\n')
}

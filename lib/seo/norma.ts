/**
 * SEO · ¿CUMPLE LA FICHA LAS REGLAS DE 2026? PURO (se prueba sin Amazon).
 *
 * Las reglas son las del SOP de la agencia (skill «seo-listing-amazon»), y los recuentos se CALCULAN aquí, nunca a ojo (es el error 6 del SOP):
 *   · Título: 75 caracteres como mucho (salvo media); ninguna palabra más de dos veces; sin ! $ ? _ { } ^ ¬ ¦; sin lenguaje promocional ni precio. Un título fuera de norma lo reescribe la IA de
 *     Amazon y se pierde el control del posicionamiento: por eso es «grave».
 *   · Viñetas: cinco, y 1.000 bytes sumando las cinco.
 *   · Backend: 249 bytes; un byte de más y Amazon ignora el campo ENTERO. Sin repetir palabras que ya están arriba (título y viñetas): Amazon indexa palabras sueltas, repetir no suma y gasta
 *     bytes que podrían llevar otra búsqueda.
 *   · Item Highlights (125 caracteres): en la Listings API son `title_differentiation` (lib/seo/edicion.ts). Se leen y se mandan si el tipo de producto los tiene; si no, se pegan a mano.
 */

import { bytesDe, caracteresDe, LIMITE_BACKEND_BYTES, LIMITE_BULLETS_BYTES, LIMITE_TITULO_CARACTERES, normalizar, palabras, raiz, tokens, type TextosDeFicha } from './cobertura'

export type Gravedad = 'grave' | 'atencion' | 'info'
export type Campo = 'titulo' | 'highlights' | 'bullets' | 'backend'

export interface Incidencia {
  /** Estable entre lecturas: sirve para recordar que ya se ha revisado */
  id: string
  gravedad: Gravedad
  campo: Campo
  /** Una línea corta para listas («título fuera de norma: 103 de 75 caracteres») */
  resumen: string
  texto: string
  accion: string
}

export interface MedidasDeFicha {
  tituloCaracteres: number
  bullets: number
  bulletsBytes: number
  backendBytes: number
  /** Bytes del backend gastados en palabras que ya están en el título o en las viñetas (o repetidas dentro del propio backend) */
  backendDesperdiciado: number
  /** Esas palabras, tal cual */
  backendRepetidas: string[]
}

/** Los caracteres que Amazon no admite en un título */
export const PROHIBIDOS_TITULO = ['!', '$', '?', '_', '{', '}', '^', '¬', '¦'] as const

/**
 * Palabras y expresiones promocionales que Amazon no quiere en el título. Se buscan como palabras enteras sobre el texto normalizado (sin tildes): «mejor» suelto no está porque «para un mejor
 * agarre» es una descripción, pero «el mejor» sí.
 */
const PROMOCIONALES = ['oferta', 'ofertas', 'barato', 'barata', 'baratos', 'baratas', 'gratis', 'descuento', 'rebaja', 'rebajas', 'promocion', 'el mejor', 'la mejor', 'los mejores', 'las mejores', 'top ventas', 'mas vendido', 'mas vendida', 'numero 1', 'n 1', 'best seller', 'bestseller', 'free', 'sale', 'cheap', 'discount', 'best', 'black friday']

const PRECIO = /\d+(?:[.,]\d+)?\s?(?:€|eur\b|euros?\b|\$|usd\b|£)/i

/** Las palabras que salen más de dos veces en el título (con su forma legible) */
export function repetidasEnTitulo(titulo: string): string[] {
  const cuenta = new Map<string, { forma: string; n: number }>()
  for (const t of tokens(titulo)) {
    const x = cuenta.get(t.raiz) ?? { forma: t.forma, n: 0 }
    x.n++
    cuenta.set(t.raiz, x)
  }
  return [...cuenta.values()].filter((x) => x.n > 2).map((x) => x.forma)
}

/* ------------------------------------------------------------------ */
/* Edades: ninguna en la ficha                                          */
/* ------------------------------------------------------------------ */

/**
 * LAS EDADES QUE LLEVA UN TEXTO DE LA FICHA. Regla de Raúl (30 nov 2026): NINGUNA edad en el listing, ni «a partir de 6 años», ni «+14», ni «4+». Si Amazon la ve,
 * trata el producto como juguete, retira el listing y pide los informes TIC (ensayos de seguridad de juguetes). Pasa con los juegos de Creative Toys y con cualquier cosa
 * que se pueda leer como pensada para niños.
 *
 * Cuidado con lo que NO es una edad: «curado 12 meses», «2 años de garantía», «más de 20 años de experiencia», «+60 °C», «2+1», «4+ jugadores», «12/24V»,
 * «Cartel + 2 Tarjetas», «tercera edad», «edad avanzada» (zapatillas para mayores), «para todas las edades» o «cualquier edad» (no dicen ninguna).
 * Devuelve los trozos encontrados (sin tildes, como se ven al normalizar), sin repetir.
 */
const NUMERO_CON_LETRA: Record<string, string> = { uno: '1', dos: '2', tres: '3', cuatro: '4', cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9', diez: '10', once: '11', doce: '12', trece: '13', catorce: '14', quince: '15', dieciseis: '16', dieciocho: '18' }
const NO_ES_EDAD_ANTES = /(garantia|curad[oa]s?|curacion|maduracion|madurad[oa]s?|experiencia|historia|tradicion|durante|hace|vida|duracion|dura|aguanta|envejecid[oa]s?|reserva|anejo|crianza|bodega)\W+(?:\w+\W+){0,2}$/
const NO_ES_EDAD_DESPUES = /^\W*(?:de\s+)?(garantia|experiencia|historia|tradicion|curacion|maduracion|vida|duracion|crianza|envejecimiento|antiguedad)/

export function edadesEn(texto: string | null | undefined): string[] {
  const t = (texto ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\b(uno|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|dieciseis|dieciocho)\b/g, (n) => NUMERO_CON_LETRA[n] ?? n)
  if (!t.trim()) return []
  const salida = new Set<string>()
  const patrones = [
    // a partir de 6 años, desde los 3 años, mayores de 14 años, niños de 3 a 99 años, recomendado 8 años
    /\b(?:a partir de(?: los)?|desde(?: los)?|mayores de|menores de|recomendad[oa]s?(?: para)?(?: a partir de| desde)?(?: los)?|(?:ninos|ninas|bebes|chicos|chicas|adolescentes|nietos)(?: y (?:ninos|ninas))? de)\s+\d+(?:\s*(?:a|-|y)\s*\d+)?\s*(?:anos?|meses)\b/g,
    // de 3 a 99 años, 6-12 años
    /\b\d+\s*(?:a|-)\s*\d+\s*anos\b/g,
    // la palabra «edad» (no «tercera edad», «edad avanzada», «mediana edad»: es la gente mayor, una búsqueda de zapatillas)
    // Tampoco «todas las edades» ni «cualquier edad»: no dicen ninguna edad (zapatillas de COZSERIES)
    /\b(?<!tercera |mediana |de la tercera |personas de |todas las |cualquier )edad(?:es)?\b(?! avanzada| adulta| madura)/g,
    // +14, +18 (no +60 °C, ni +5 %): suelto, o seguido de «años»
    /(?:^|[^\w+])\+\d{1,2}(?![\d.,]|\s*(?:°|º|grados|%|v\b|w\b|cm|mm|kg|g\b|ml|l\b|h\b|horas|min)|\s+(?!anos?\b)[a-z])/g,
    // +12 a +18 seguidos de otra palabra también («+18 cartas polémicas» en un backend); por debajo de 12 es una cantidad («Cartel + 2 Tarjetas», «+2 recambios»)
    /(?:^|[^\w+])\+1[2-8]\b(?!\s*(?:°|º|grados|%|v\b|w\b|cm|mm|kg|g\b|ml|l\b|h\b|horas|min|meses))/g,
    // 4+, 18+ (no 2+1 ni 4+ jugadores)
    /\b\d{1,2}\s?\+(?!\s*(?:\d|jugador|player|persona|pieza|unidad|uds?\b))/g,
    // inglés, alemán, francés, italiano
    /\b(?:ages?|aged)\s+\d+/g,
    /\b\d+\s*(?:years?|yrs?)\s*(?:old|and up|and over|\+)/g,
    /\b(?:ab|des|dai|dagli|a partir de)\s+\d+\s*(?:jahren?|ans|anni)\b/g,
  ]
  for (const re of patrones) for (const m of t.matchAll(re)) salida.add(m[0].replace(/^[^\w+]+/, '').trim())
  // «6 años» suelto: es una edad salvo que hable de garantía, curación, experiencia…
  for (const m of t.matchAll(/\b\d+\s*anos?\b/g)) {
    const i = m.index ?? 0
    const antes = t.slice(Math.max(0, i - 40), i)
    const despues = t.slice(i + m[0].length, i + m[0].length + 30)
    if (NO_ES_EDAD_ANTES.test(antes) || NO_ES_EDAD_DESPUES.test(despues)) continue
    if (![...salida].some((x) => x.includes(m[0]))) salida.add(m[0])
  }
  return [...salida].map((x) => x.replace(/\banos\b/g, 'años').replace(/\bano\b/g, 'año'))
}

/** El porqué, para los avisos y los bloqueos */
export const POR_QUE_SIN_EDADES = 'No se puede poner ninguna edad en la ficha: Amazon trataría el producto como juguete, retiraría el listing y pediría los informes TIC.'

export function promocionalesEn(texto: string): string[] {
  const n = ` ${normalizar(texto)} `
  return PROMOCIONALES.filter((p) => n.includes(` ${p} `))
}

/** Las palabras del backend que no aportan nada: ya están arriba o repetidas dentro del propio backend */
export function backendRepetido(backend: string, arriba: string): { palabras: string[]; bytes: number } {
  const yaArriba = new Set(palabras(arriba))
  const vistas = new Set<string>()
  const repetidas: string[] = []
  let bytes = 0
  for (const w of (backend ?? '').split(/[\s,;]+/).filter(Boolean)) {
    const n = normalizar(w)
    if (!n) continue
    // Una «palabra» con espacios por dentro tras normalizar (p. ej. «7-8kg») se mira por trozos
    const raices = n.split(' ').map(raiz)
    if (raices.every((r) => yaArriba.has(r) || vistas.has(r))) {
      repetidas.push(w)
      bytes += bytesDe(w) + 1
    }
    for (const r of raices) vistas.add(r)
  }
  return { palabras: repetidas, bytes }
}

export function medidasDe(f: TextosDeFicha): MedidasDeFicha {
  const arriba = [f.titulo ?? '', ...f.bullets].join(' ')
  const rep = backendRepetido(f.backend ?? '', arriba)
  return {
    tituloCaracteres: caracteresDe(f.titulo),
    bullets: f.bullets.length,
    bulletsBytes: f.bullets.reduce((s, b) => s + bytesDe(b), 0),
    backendBytes: bytesDe(f.backend),
    backendDesperdiciado: rep.bytes,
    backendRepetidas: rep.palabras,
  }
}

const ORDEN: Record<Gravedad, number> = { grave: 0, atencion: 1, info: 2 }
const miles = (n: number) => n.toLocaleString('es-ES')

/** LA REVISIÓN: lo que incumple, de lo más grave a lo menos, con qué hacer en cada caso */
export function revisarFicha(f: TextosDeFicha): { medidas: MedidasDeFicha; incidencias: Incidencia[] } {
  const m = medidasDe(f)
  const titulo = f.titulo ?? ''
  const inc: Incidencia[] = []

  if (!titulo.trim()) inc.push({ id: 'titulo-vacio', resumen: 'sin título', gravedad: 'grave', campo: 'titulo', texto: 'La ficha no tiene título.', accion: 'Escribirlo: marca + tipo de producto + atributo + variante, en 75 caracteres.' })
  else {
    if (m.tituloCaracteres > LIMITE_TITULO_CARACTERES)
      inc.push({
        id: 'titulo-largo', resumen: `título fuera de norma (${m.tituloCaracteres} de ${LIMITE_TITULO_CARACTERES} caracteres)`,
        gravedad: 'grave',
        campo: 'titulo',
        texto: `El título tiene ${m.tituloCaracteres} caracteres y el límite de 2026 es ${LIMITE_TITULO_CARACTERES} (sobran ${m.tituloCaracteres - LIMITE_TITULO_CARACTERES}). Amazon reescribe con su IA los títulos fuera de norma y se pierde el control del posicionamiento.`,
        accion: 'Dejarlo en 75: marca → término de categoría con más demanda → nicho → atributo diferenciador → variante. Lo que no quepa, a los Item Highlights.',
      })
    const prohibidos = PROHIBIDOS_TITULO.filter((c) => titulo.includes(c))
    if (prohibidos.length > 0) inc.push({ id: 'titulo-simbolos', resumen: `símbolos no admitidos en el título (${prohibidos.join(' ')})`, gravedad: 'grave', campo: 'titulo', texto: `El título lleva caracteres que Amazon no admite: ${prohibidos.join(' ')}`, accion: 'Quitarlos.' })
    const repes = repetidasEnTitulo(titulo)
    if (repes.length > 0) inc.push({ id: 'titulo-repetidas', resumen: `palabras repetidas en el título (${repes.join(', ')})`, gravedad: 'atencion', campo: 'titulo', texto: `En el título hay palabras más de dos veces: ${repes.join(', ')}.`, accion: 'Dejar cada palabra como mucho dos veces: repetir no suma posicionamiento y ocupa sitio.' })
    const promo = promocionalesEn(titulo)
    if (promo.length > 0) inc.push({ id: 'titulo-promocional', resumen: `lenguaje promocional en el título (${promo.join(', ')})`, gravedad: 'grave', campo: 'titulo', texto: `El título tiene lenguaje promocional: ${promo.join(', ')}.`, accion: 'Quitarlo: Amazon no lo admite en el título.' })
    if (PRECIO.test(titulo)) inc.push({ id: 'titulo-precio', resumen: 'precio en el título', gravedad: 'grave', campo: 'titulo', texto: 'El título menciona un precio.', accion: 'Quitarlo: el precio no va en el título.' })
  }

  if (m.bullets === 0) inc.push({ id: 'bullets-vacios', resumen: 'sin viñetas', gravedad: 'grave', campo: 'bullets', texto: 'La ficha no tiene viñetas.', accion: 'Escribir cinco: beneficio concreto delante y un grupo de búsquedas por viñeta, unos 200 bytes cada una.' })
  else if (m.bullets < 5) inc.push({ id: 'bullets-pocos', resumen: `${m.bullets} de 5 viñetas`, gravedad: 'atencion', campo: 'bullets', texto: `Tiene ${m.bullets} de 5 viñetas.`, accion: 'Completar hasta cinco: cada viñeta es sitio para otro grupo de búsquedas.' })
  if (m.bulletsBytes > LIMITE_BULLETS_BYTES)
    inc.push({ id: 'bullets-largos', resumen: `viñetas demasiado largas (${miles(m.bulletsBytes)} de ${miles(LIMITE_BULLETS_BYTES)} bytes)`, gravedad: 'grave', campo: 'bullets', texto: `Las viñetas suman ${miles(m.bulletsBytes)} bytes y el límite es ${miles(LIMITE_BULLETS_BYTES)} sumando las cinco.`, accion: 'Recortarlas a unos 200 bytes cada una, con el beneficio delante.' })

  if (!(f.backend ?? '').trim()) inc.push({ id: 'backend-vacio', resumen: 'backend vacío', gravedad: 'atencion', campo: 'backend', texto: 'El backend está vacío: son 249 bytes gratis para búsquedas que no caben arriba.', accion: 'Llenarlo con sinónimos, el segundo idioma si procede y los términos que no deben ir a la vista, sin repetir nada del título ni de las viñetas.' })
  else {
    if (m.backendBytes > LIMITE_BACKEND_BYTES)
      inc.push({ id: 'backend-largo', resumen: `backend ignorado por Amazon (${m.backendBytes} de ${LIMITE_BACKEND_BYTES} bytes)`, gravedad: 'grave', campo: 'backend', texto: `El backend ocupa ${m.backendBytes} bytes y el límite es ${LIMITE_BACKEND_BYTES}: con un byte de más Amazon ignora el campo ENTERO.`, accion: `Recortarlo por debajo de ${LIMITE_BACKEND_BYTES} bytes; empezar por las palabras que ya están arriba.` })
    if (m.backendRepetidas.length > 0)
      inc.push({
        id: 'backend-repetidas', resumen: `${m.backendDesperdiciado} bytes del backend repetidos`,
        gravedad: 'atencion',
        campo: 'backend',
        texto: `${m.backendDesperdiciado} bytes del backend se gastan en palabras que ya están en el título o las viñetas (o repetidas): ${m.backendRepetidas.slice(0, 12).join(', ')}${m.backendRepetidas.length > 12 ? '…' : ''}.`,
        accion: 'Quitarlas y usar ese sitio para otras búsquedas: Amazon indexa palabras sueltas y repetir no suma.',
      })
    if (/,/.test(f.backend ?? '')) inc.push({ id: 'backend-comas', resumen: 'comas en el backend', gravedad: 'info', campo: 'backend', texto: 'El backend lleva comas.', accion: 'Separar solo con espacios: las comas gastan bytes y no aportan.' })
  }

  // Ninguna edad en ningún campo (regla de Raúl, 30 nov 2026): Amazon lo trata como juguete y pide informes TIC
  const conEdad: Array<[Campo, string, string]> = [
    ['titulo', 'el título', titulo],
    ['highlights', 'los Item Highlights', f.highlights ?? ''],
    ['bullets', 'las viñetas', f.bullets.join(' \n ')],
    ['backend', 'el backend', f.backend ?? ''],
  ]
  for (const [campo, nombre, texto] of conEdad) {
    const edades = edadesEn(texto)
    if (edades.length > 0)
      inc.push({ id: `edad-${campo}`, resumen: `edad en ${nombre} (${edades.slice(0, 3).join(', ')})`, gravedad: 'grave', campo, texto: `${nombre[0].toUpperCase()}${nombre.slice(1)} ${campo === 'bullets' || campo === 'highlights' ? 'llevan' : 'lleva'} una edad: ${edades.slice(0, 4).map((e) => `«${e}»`).join(', ')}. ${POR_QUE_SIN_EDADES}`, accion: 'Quitarla.' })
  }

  inc.sort((a, b) => ORDEN[a.gravedad] - ORDEN[b.gravedad])
  return { medidas: m, incidencias: inc }
}

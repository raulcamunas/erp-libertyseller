/**
 * SEO · LA PROPUESTA DE FICHA CON IA: QUÉ SE LE PIDE Y CÓMO SE LIMPIA LO QUE DEVUELVE. PURO (se prueba sin IA ni Amazon).
 *
 * La IA propone; NUNCA aplica. La propuesta se guarda como «pendiente» y solo llega a Amazon cuando una persona pulsa «Aplicar en Amazon» (propuesta-servidor.ts).
 *
 * LO QUE SE LE EXIGE ES EL SOP DE LA AGENCIA (skill «seo-listing-amazon»), con los límites de 2026:
 *   · Título de 75 caracteres como mucho: marca → término de categoría con MÁS DEMANDA que describa literalmente el producto → nicho → atributo diferenciador → variante. Nunca abrir con el
 *     término de nicho (error 1 del SOP). Ninguna palabra más de dos veces; sin ! $ ? _ { } ^ ¬ ¦; sin lenguaje promocional ni precio.
 *   · Item Highlights de 125 caracteres: lo que no cupo en el título (formato, cantidad, duración). Se indexa igual que el título.
 *   · Cinco viñetas que sumen 1.000 bytes como mucho (unos 200 cada una), beneficio concreto delante y un grupo de búsquedas por viñeta.
 *   · Backend de 249 bytes como mucho (un byte de más y Amazon lo ignora entero), sin comas y SIN repetir ninguna palabra que ya esté arriba (título, highlights o viñetas).
 *   · Solo hechos que ya están en la ficha; fuera falsos amigos y búsquedas que compran a otro precio (se le pasan ya marcadas como descartadas).
 * Y la limpieza de aquí lo vuelve a comprobar con código, porque una IA se salta los límites y el SOP pide recuentos calculados, nunca a ojo.
 *
 * MARCAS AJENAS (fallo 13): el texto de las reglas no basta. Las marcas son el `marca` de las fotos de los rivales que se siguen (seo_competidores_fotos), menos la propia. Antes de llamar a la IA
 * se quitan las búsquedas y las palabras de Helium 10 que las llevan (propuesta-servidor.ts), y después `vigilarPropuesta` repasa la salida: quita las marcas del backend y avisa en rojo si
 * salen en el título, los highlights o las viñetas (no se borran: lo decide la persona, con doble confirmación). Sin rivales seguidos no hay lista de marcas y solo queda la regla del prompt.
 *
 * Antes eran 200 caracteres de título (con «los primeros 75 se ven en el móvil») y 250 bytes de backend: las reglas viejas. Con ellas la IA proponía títulos que Amazon ya reescribe.
 *
 * EL MOTOR DESDE EL 30 NOV 2026 (propuesta-servidor.ts, `escribirPropuesta`): la IA escribe con los datos del producto de Amazon (hechos.ts); el código comprueba lo
 * que puede (`problemasDeLaPropuesta`: nombre propio copiado tal cual, marca, qué es el producto, límites, highlights que no repiten, palabras que no pueden ir, cifras);
 * otra pasada de la IA lo revisa como un editor (`instruccionesDeRevision`: que se lea bien, nada inventado); y si hay problemas se le devuelven para que los
 * corrija, hasta dos veces. Lo que queda se enseña como aviso. El backend se llena con lo que se busca y no está arriba (`rellenarBackend`).
 */

import { bytesDe, caracteresDe, LIMITE_BACKEND_BYTES, LIMITE_BULLETS_BYTES, LIMITE_HIGHLIGHTS_CARACTERES, LIMITE_TITULO_CARACTERES, normalizar, palabras, tokens } from './cobertura'
import { edadesEn, promocionalesEn, repetidasEnTitulo } from './norma'

export interface TextosPropuestos {
  titulo: string
  /** Item Highlights (125 caracteres). Opcional: las propuestas guardadas antes de 2026 no lo tienen, y la ficha leída de Amazon tampoco (la API no lo devuelve) */
  highlights?: string
  bullets: string[]
  backend: string
}

export interface CambioRazonado {
  campo: 'titulo' | 'highlights' | 'bullets' | 'backend'
  que: string
  porQue: string
}

export interface Razonamiento {
  resumen: string
  cambios: CambioRazonado[]
  palabrasNuevas: string[]
  /** Lo que se ha dejado fuera a propósito y por qué (marca ajena, falso amigo, otro precio…): es un entregable del SOP */
  descartado?: Array<{ termino: string; porQue: string }>
  /** El nombre propio del producto tal como está en la ficha actual («Abuelita Voladora»; vacío si no tiene) y lo que ES el producto («Juego de Mesa») */
  nombreDelProducto?: string
  terminoDeCategoria?: string
  /** Cuántas vueltas de revisión y corrección ha hecho la IA antes de enseñar el borrador, cuántos problemas tenía en cada una y cuáles se le pidieron corregir */
  revision?: { vueltas: number; problemasPorVuelta: number[]; corregidos?: string[] }
}

export interface PropuestaLimpia extends TextosPropuestos {
  razonamiento: Razonamiento
  /** Lo que se ha tenido que recortar o quitar al limpiar (se enseña: no se esconde que la IA se pasó) */
  avisos: string[]
}

/** Los caracteres que Amazon no admite en un título */
const PROHIBIDOS_TITULO = /[!$?_{}^¬¦]/g
export const MAX_BULLETS = 5

const espacios = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Corta un texto en el último espacio antes del límite (no a mitad de palabra) */
export function cortarEnPalabra(texto: string, max: number): string {
  if (texto.length <= max) return texto
  const corte = texto.slice(0, max + 1).lastIndexOf(' ')
  return (corte > max * 0.6 ? texto.slice(0, corte) : texto.slice(0, max)).replace(/[\s,;:\-–|]+$/, '')
}

/** Corta un texto en el último espacio para que no pase de `max` bytes (las tildes cuentan doble) */
export function cortarEnBytes(texto: string, max: number): string {
  if (bytesDe(texto) <= max) return texto
  let corte = ''
  for (const w of texto.split(' ')) {
    const siguiente = corte ? `${corte} ${w}` : w
    if (bytesDe(siguiente) > max) break
    corte = siguiente
  }
  // Una sola palabra más larga que el límite: se corta por caracteres
  if (!corte) {
    for (const ch of texto) {
      if (bytesDe(corte + ch) > max) break
      corte += ch
    }
  }
  return corte.replace(/[\s,;:\-–|]+$/, '')
}

/** Recorta las viñetas para que sumen como mucho 1.000 bytes, quitando siempre de la más larga (las cortas ya están bien) */
export function recortarBullets(bullets: readonly string[], max = LIMITE_BULLETS_BYTES): { bullets: string[]; recortadas: number } {
  const salida = [...bullets]
  let recortadas = 0
  for (let vuelta = 0; vuelta < 20; vuelta++) {
    const total = salida.reduce((s, b) => s + bytesDe(b), 0)
    if (total <= max) break
    let i = 0
    for (let k = 1; k < salida.length; k++) if (bytesDe(salida[k]) > bytesDe(salida[i])) i = k
    const objetivo = Math.max(60, bytesDe(salida[i]) - (total - max))
    salida[i] = cortarEnBytes(salida[i], objetivo)
    recortadas++
  }
  return { bullets: salida, recortadas }
}

/** Recorta el backend a los bytes de Amazon, quitando palabras repetidas y las que ya están arriba (título, highlights y viñetas: el SOP no deja repetir nada de lo de arriba) */
export function limpiarBackend(backend: string, arriba: string): { texto: string; quitadas: number } {
  const enTitulo = new Set(palabras(arriba))
  const vistas = new Set<string>()
  const salida: string[] = []
  let quitadas = 0
  for (const w of espacios(backend.replace(/[,;|/]+/g, ' ')).split(' ')) {
    if (!w) continue
    const k = palabras(w)[0] ?? normalizar(w)
    if (!k || /^b0[a-z0-9]{8}$/i.test(w) || vistas.has(k) || enTitulo.has(k)) {
      quitadas++
      continue
    }
    vistas.add(k)
    const candidato = [...salida, w.toLowerCase()].join(' ')
    if (bytesDe(candidato) > LIMITE_BACKEND_BYTES) {
      quitadas++
      continue
    }
    salida.push(w.toLowerCase())
  }
  return { texto: salida.join(' '), quitadas }
}

const texto = (v: unknown) => (typeof v === 'string' ? v : '')

/** De lo que devuelve la IA (JSON ya interpretado) a una propuesta que cumple los límites, o un error si no sirve */
export function limpiarPropuesta(crudo: unknown): PropuestaLimpia | { error: string } {
  const o = (crudo && typeof crudo === 'object' ? crudo : {}) as Record<string, unknown>
  const avisos: string[] = []

  let titulo = espacios(texto(o.titulo).replace(PROHIBIDOS_TITULO, ' '))
  if (!titulo) return { error: 'La IA no ha devuelto un título.' }
  if (caracteresDe(titulo) > LIMITE_TITULO_CARACTERES) {
    titulo = cortarEnPalabra(titulo, LIMITE_TITULO_CARACTERES)
    avisos.push(`El título pasaba de ${LIMITE_TITULO_CARACTERES} caracteres y se ha recortado: revisa que no haya quedado cojo.`)
  }
  const repes = repetidasEnTitulo(titulo)
  if (repes.length > 0) avisos.push(`En el título hay palabras más de dos veces (${repes.join(', ')}): corrígelo antes de usarlo.`)
  const promo = promocionalesEn(titulo)
  if (promo.length > 0) avisos.push(`El título tiene lenguaje promocional (${promo.join(', ')}): quítalo antes de usarlo.`)

  let highlights = espacios(texto(o.highlights))
  if (caracteresDe(highlights) > LIMITE_HIGHLIGHTS_CARACTERES) {
    highlights = cortarEnPalabra(highlights, LIMITE_HIGHLIGHTS_CARACTERES)
    avisos.push(`Los Item Highlights pasaban de ${LIMITE_HIGHLIGHTS_CARACTERES} caracteres y se han recortado.`)
  }

  const bulletsCrudos = Array.isArray(o.bullets) ? o.bullets : []
  let bullets = bulletsCrudos.map((b) => espacios(texto(b))).filter(Boolean)
  if (bullets.length > MAX_BULLETS) {
    avisos.push(`Venían ${bullets.length} viñetas: se dejan ${MAX_BULLETS}.`)
    bullets = bullets.slice(0, MAX_BULLETS)
  }
  const recorte = recortarBullets(bullets)
  bullets = recorte.bullets
  if (recorte.recortadas > 0) avisos.push(`Las viñetas pasaban de ${LIMITE_BULLETS_BYTES.toLocaleString('es-ES')} bytes sumando las cinco y se han recortado: revisa el final de las más largas.`)

  const b = limpiarBackend(texto(o.backend), [titulo, highlights, ...bullets].join(' '))
  if (b.quitadas > 0) avisos.push(`Del backend se han quitado ${b.quitadas} palabras (repetidas, ya arriba o por pasar de ${LIMITE_BACKEND_BYTES} bytes).`)

  const r = (o.razonamiento && typeof o.razonamiento === 'object' ? o.razonamiento : {}) as Record<string, unknown>
  const cambios = (Array.isArray(r.cambios) ? r.cambios : [])
    .map((c) => (c && typeof c === 'object' ? (c as Record<string, unknown>) : {}))
    .map((c) => ({ campo: (['titulo', 'highlights', 'bullets', 'backend'].includes(texto(c.campo)) ? texto(c.campo) : 'titulo') as CambioRazonado['campo'], que: espacios(texto(c.que)).slice(0, 400), porQue: espacios(texto(c.porQue)).slice(0, 600) }))
    .filter((c) => c.que || c.porQue)
    .slice(0, 12)
  const palabrasNuevas = (Array.isArray(r.palabrasNuevas) ? r.palabrasNuevas : []).map((p) => espacios(texto(p)).slice(0, 60)).filter(Boolean).slice(0, 30)

  const descartado = (Array.isArray(r.descartado) ? r.descartado : [])
    .map((d) => (d && typeof d === 'object' ? (d as Record<string, unknown>) : {}))
    .map((d) => ({ termino: espacios(texto(d.termino)).slice(0, 80), porQue: espacios(texto(d.porQue)).slice(0, 300) }))
    .filter((d) => d.termino)
    .slice(0, 15)

  const nombreDelProducto = espacios(texto(o.nombreDelProducto)).slice(0, 120)
  const terminoDeCategoria = espacios(texto(o.terminoDeCategoria)).slice(0, 120)
  return {
    titulo,
    highlights,
    bullets,
    backend: b.texto,
    razonamiento: { resumen: espacios(texto(r.resumen)).slice(0, 1200), cambios, palabrasNuevas, descartado, ...(nombreDelProducto ? { nombreDelProducto } : {}), ...(terminoDeCategoria ? { terminoDeCategoria } : {}) },
    avisos,
  }
}

export interface DatosParaProponer {
  idioma: string
  pais: string
  /** Nuestro precio (del listing o estimado); null si no se sabe */
  precio: number | null
  ficha: { titulo: string | null; highlights?: string | null; bullets: string[]; descripcion: string | null; backend: string | null }
  /** Lo que Amazon ya sabe del producto (atributos del listing: edad, jugadores, pilas, medidas, materiales…), de hechos.ts. Lo único, con la ficha, que la IA puede afirmar */
  datosDelProducto?: Array<{ dato: string; valor: string }>
  /** El diagnóstico del embudo del producto entero (la «puerta de salida» del SOP), en una frase */
  embudo: string | null
  /** Las búsquedas DEL producto (sin ruido ni otro precio), ordenadas por compras en Amazon, con lo que dice el embudo de cada una */
  busquedas: Array<{ consulta: string; volumen: number | null; comprasTotal: number | null; cuotaComprasTuya: number | null; enLaFicha: boolean; diagnostico: string }>
  /** Las que se descartan antes de elegir (paso 3 del SOP) y por qué: la IA no debe usarlas */
  descartadas: Array<{ consulta: string; porQue: string }>
  palabrasQueFaltan: Array<{ palabra: string; peso: number }>
  terminosDeAds: Array<{ termino: string; pedidos: number }>
  /** Helium 10 (migración 312): palabras con volumen donde el producto NO sale en Brand Analytics (oportunidades), con su rango orgánico si se sabe */
  palabrasDeHelium10?: Array<{ keyword: string; volumen: number | null; rangoOrganico: number | null; enLaFicha: boolean }>
  /** Del análisis con IA del producto (migración 370): las palabras que NO pueden ir (marcas o productos de otros, o algo que el producto no es), con el motivo */
  palabrasQueNoPuedenIr?: Array<{ palabra: string; porQue: string }>
}

/**
 * EL MENSAJE DE SISTEMA: las reglas del SOP, que no cambian.
 *
 * Rehecho el 30 nov 2026 (Raúl: «no puede poner Abuela voladora si es abuelita»). La versión anterior le daba el orden del título y le decía que «Amazon indexa
 * palabras sueltas», y la IA lo leyó como permiso para encadenar búsquedas: «Creative Toys Juego reflejos Abuela voladora giratorio 2-4 jugadores» (le cambió el
 * nombre al juego, quitó «Juego de Mesa» y dejó un «giratorio» que no concuerda con nada). Ahora: el nombre propio se copia tal cual, el título tiene que leerse
 * como un nombre de producto, lo que ES el producto va siempre, y los highlights no repiten el título. Lo que el código puede comprobar lo comprueba
 * `problemasDeLaPropuesta`; lo demás, la revisión (`instruccionesDeRevision`).
 */
export function instruccionesDeSistema(idioma: string): string {
  return [
    'Eres el redactor senior de fichas de Amazon de la agencia Liberty Seller. Reescribes los cuatro campos indexables de una ficha (título, Item Highlights, viñetas y backend) para que la encuentren más compradores Y para que, al verla, la entiendan y la elijan. Una ficha que posiciona pero se lee mal no vende: las dos cosas pesan igual. No cambias lo que es el producto.',
    '',
    'CÓMO INDEXA AMAZON: por palabras sueltas, no por frases. Basta con que cada palabra esté UNA vez en algún campo (título, highlights, viñetas o backend); repetirla no suma y el orden no cambia que aparezcas. Por eso NUNCA hace falta deformar el título para meter una búsqueda entera: las palabras que no caben de forma natural van a los highlights, a las viñetas o al backend. El título decide el clic: es lo que lee el comprador.',
    '',
    'REGLAS QUE NO SE PUEDEN ROMPER:',
    '0. NINGUNA EDAD, EN NINGÚN CAMPO (ni el backend): ni «a partir de 6 años», ni «desde los 3 años», ni «+14», ni «4+», ni «para niños de 8 a 12 años», ni la palabra «edad», aunque esté en la ficha actual o en los datos del producto. Si Amazon ve una edad, trata el producto como juguete, retira el listing y pide informes de seguridad (TIC). Si la ficha actual la lleva, quítala.',
    '1. EL NOMBRE DEL PRODUCTO NO SE TOCA. Si el producto tiene nombre propio (el del juego, el modelo, la colección o la línea: «Abuelita Voladora», «Nippon», «Conga 8290»), lo copias EXACTAMENTE como está en la ficha actual: las mismas palabras en el mismo orden, sin traducirlo, sin quitar ni cambiar letras y sin cambiar un diminutivo por la palabra normal (si el juego se llama «Abuelita Voladora», NUNCA «Abuela Voladora», aunque se busque más «abuela»). Las variantes que busca la gente («abuela voladora») van en los highlights, las viñetas o el backend. Lo devuelves en «nombreDelProducto» (cadena vacía si el producto no tiene nombre propio).',
    '2. LA MARCA abre el título, escrita igual que en el título actual.',
    `3. EL TÍTULO SE LEE COMO EL NOMBRE DE UN PRODUCTO, en ${idioma} correcto: marca → nombre del producto (si lo tiene) → qué es (el término genérico de su categoría: «Juego de Mesa», «Sartén», «Funda para iPhone 15») → lo que lo diferencia → la variante (tamaño, cantidad, jugadores, color). Con sus preposiciones («de», «para», «con») y cada adjetivo junto al sustantivo al que describe y concordando con él («Tendedero Giratorio», nunca «Voladora Giratorio»). PROHIBIDO encadenar palabras clave sueltas. Léelo en voz alta: un comprador tiene que entender qué es a la primera. Aprovecha el espacio: si cabe, di también para quién es («para Adultos», «para Mujer», «Infantil») o lo que más lo distingue.`,
    '4. Lo que ES el producto (su término genérico) va SIEMPRE en el título, aunque las búsquedas que te paso no lo traigan: son solo las de este producto en Brand Analytics y casi nunca incluyen la genérica grande de la categoría. Lo devuelves en «terminoDeCategoria». Si hay varios que lo describen literalmente, el que más compras mueva.',
    `5. Título de ${LIMITE_TITULO_CARACTERES} caracteres como máximo (cuéntalos, espacios incluidos). Si no cabe todo, se cae primero la variante y después el diferenciador; nunca la marca, el nombre ni el término de categoría. Mayúscula inicial en cada palabra salvo artículos, preposiciones y conjunciones; ninguna palabra más de dos veces; sin ! $ ? _ { } ^ ¬ ¦; sin lenguaje promocional (oferta, mejor, nº1, gratis, barato, top ventas) ni precio; sin palabras enteras en mayúsculas salvo la marca y siglas.`,
    `6. ITEM HIGHLIGHTS: una frase de ${LIMITE_HIGHLIGHTS_CARACTERES} caracteres como máximo con lo que NO está en el título y decide la compra (para quién o desde qué edad, cuántas piezas o jugadores, cómo se usa, qué trae). No repitas palabras del título: aquí van las búsquedas y variantes que no cupieron arriba. Se indexa igual que el título.`,
    `7. EXACTAMENTE ${MAX_BULLETS} VIÑETAS que sumen ${LIMITE_BULLETS_BYTES} bytes como máximo (unos 150-200 cada una; las tildes y la ñ ocupan 2 bytes). Cada una abre con 2-4 palabras en MAYÚSCULAS y dos puntos que digan el beneficio, y sigue con una o dos frases concretas: qué hace, para quién, qué gana el comprador. Una de las cinco recoge lo práctico con los datos que haya (qué trae, medidas, materiales, pilas, número de jugadores o de piezas; la edad NUNCA). Nada de frases de relleno («propuesta idónea», «experiencia inolvidable», «calidad superior», «diversión asegurada») ni de palabras clave metidas a la fuerza que rompan la frase. Cada viñeta cubre un grupo de búsquedas distinto.`,
    `8. BACKEND de ${LIMITE_BACKEND_BYTES} bytes como máximo: palabras sueltas en minúsculas separadas por un espacio, sin comas, SIN ninguna palabra que ya esté en el título, los highlights o las viñetas, y sin marcas (ni la propia ni las de otros). Sinónimos, variantes (singular y plural, diminutivos, masculino y femenino), palabras de búsquedas que no han cabido arriba y errores de escritura frecuentes. Llénalo: un backend corto es sitio desperdiciado.`,
    '9. SOLO HECHOS, AUNQUE CREAS SABERLO. Todo lo que afirmes (medidas, cantidades, materiales, pilas, número de jugadores, compatibilidades, certificados, garantías, si es cooperativo o competitivo, si es para niños o para adultos) tiene que estar en «fichaActual» o en «datosDelProducto». Si un dato no está, no lo pongas, aunque conozcas el producto por otro lado (el número de pilas, la duración de la partida, cuántas cartas trae): lo que no está en los datos que te paso no existe. Si la ficha actual contradice los datos del producto, mandan los datos del producto.',
    '10. LAS BÚSQUEDAS: solo las de «busquedasDelProducto», eligiendo primero las que más COMPRAS mueven en Amazon y después el volumen. Si entre todas suman pocas compras (menos de 10), son poca muestra: no reorganices la ficha por ellas; cubre sus palabras en algún campo y conserva lo que ya describe bien el producto. Las de «descartadas» y las «palabrasQueNoPuedenIr» no entran en ningún campo, ni sueltas: son ruido, falsos amigos, otro precio, marcas o productos de otros. Fuera también los ASIN.',
    '11. «oportunidadesDeHelium10» son palabras con volumen (estimado por Helium 10) donde el producto aún no sale en Brand Analytics. Úsalas solo si describen literalmente el producto (nunca marcas de otros), preferiblemente en los highlights, las viñetas o el backend; no desplaces por ellas del título lo que es el producto.',
    '12. NO PIERDAS LO QUE YA FUNCIONA: lo que la ficha actual dice del producto y ayuda a elegirlo (la temática, para quién es sin decir edades, qué trae, para qué sirve) tiene que seguir en algún campo visible (título, highlights o viñetas). Si sale del título, pásalo a los highlights o a una viñeta.',
    `13. Todo en ${idioma}. El razonamiento, SIEMPRE en español (lo lee la agencia).`,
    '',
    'ANTES DE CONTESTAR, REPASA: ¿el nombre del producto está escrito exactamente igual que en la ficha actual? ¿El título se entiende leído en voz alta y dice qué es el producto? ¿Hay algún dato que no esté en la ficha ni en «datosDelProducto»? ¿Los highlights repiten el título? ¿El backend repite algo de arriba o está medio vacío?',
    '',
    'Devuelves SOLO un JSON con esta forma:',
    '{"nombreDelProducto": "...", "terminoDeCategoria": "...", "titulo": "...", "highlights": "...", "bullets": ["...", "...", "...", "...", "..."], "backend": "...", "razonamiento": {"resumen": "2-4 frases en español: la estrategia y qué búsqueda abre el título", "cambios": [{"campo": "titulo|highlights|bullets|backend", "que": "qué has cambiado", "porQue": "por qué, con las cifras de las búsquedas"}], "palabrasNuevas": ["..."], "descartado": [{"termino": "...", "porQue": "marca ajena / falso amigo / otro precio / no describe el producto"}]}}',
  ].join('\n')
}

/** El mensaje con los datos de ESTE producto */
export function mensajeDeDatos(d: DatosParaProponer): string {
  return JSON.stringify(
    {
      marketplace: d.pais,
      idioma: d.idioma,
      nuestroPrecio: d.precio,
      fichaActual: d.ficha,
      ...(d.datosDelProducto && d.datosDelProducto.length > 0 ? { datosDelProducto: d.datosDelProducto } : {}),
      diagnosticoDelEmbudo: d.embudo,
      busquedasDelProducto: d.busquedas.slice(0, 40),
      descartadas: d.descartadas.slice(0, 25),
      palabrasQuePesanYNoEstanEnElTitulo: d.palabrasQueFaltan.slice(0, 20),
      terminosQueTraenPedidosPorPublicidad: d.terminosDeAds.slice(0, 20),
      ...(d.palabrasDeHelium10 && d.palabrasDeHelium10.length > 0 ? { oportunidadesDeHelium10: d.palabrasDeHelium10.slice(0, 25) } : {}),
      ...(d.palabrasQueNoPuedenIr && d.palabrasQueNoPuedenIr.length > 0 ? { palabrasQueNoPuedenIr: d.palabrasQueNoPuedenIr.slice(0, 60) } : {}),
    },
    null,
    1
  )
}

/**
 * LA REVISIÓN: otra pasada de la IA, con ojos de editor, sobre lo que el código no puede comprobar (que el título se lea bien, que el nombre no se haya
 * cambiado de forma sutil, que no haya nada inventado). Solo problemas reales de una lista cerrada: si no los hay, la lista vacía.
 */
export function instruccionesDeRevision(idioma: string): string {
  return [
    'Eres el editor jefe de fichas de Amazon de la agencia Liberty Seller. Revisas el borrador de una ficha antes de que lo vea el equipo, comparándolo con la ficha actual y con los datos del producto que tiene Amazon.',
    'Solo señalas problemas REALES de esta lista. No propones cambios de gusto ni de estilo, y no señalas lo que está bien. Si no hay ninguno, devuelves la lista vacía.',
    '1. NOMBRE CAMBIADO: el nombre propio del producto (del juego, el modelo, la colección) no está escrito exactamente como en la ficha actual: cambiado, traducido, recortado o con un diminutivo cambiado («Abuelita» → «Abuela»).',
    `2. TÍTULO QUE NO SE LEE: no suena como el nombre de un producto en ${idioma} correcto: palabras clave encadenadas, un adjetivo que no concuerda o que describe al sustantivo equivocado («Abuela voladora giratorio»), faltan preposiciones. OJO: la mayúscula inicial en cada palabra salvo artículos, preposiciones y conjunciones es la norma de Amazon para los títulos: eso NO es un problema.`,
    '3. NO DICE QUÉ ES: el título no lleva el término genérico de lo que es el producto («Juego de Mesa», «Sartén»…).',
    '4. INVENTADO O CONTRADICHO: un dato que no está ni en la ficha actual ni en los datos del producto, o que los contradice (edad, medidas, cantidades, materiales, pilas, número de jugadores, cooperativo o competitivo, compatibilidades, certificados). Comprueba UNO A UNO cada número del borrador (pilas, edad, jugadores, minutos, medidas, piezas, cartas) buscándolo en la ficha actual y en los datos del producto: si no lo encuentras, es inventado.',
    '5. HIGHLIGHTS QUE REPITEN el título en vez de añadir información nueva.',
    `6. VIÑETAS MAL ESCRITAS: frases vacías o de relleno, palabras metidas a la fuerza que rompen la frase, algo confuso o que suena raro en ${idioma}, faltas de ortografía o de gramática.`,
    '7. MARCAS, PERSONAJES O FRANQUICIAS DE OTROS en cualquier campo, también en el backend («Harry Potter», «Pokémon», «Disney», «Lego», la marca de un rival), y en el backend palabras que no tienen nada que ver con el producto o promocionales («oferta», «barato», «calidad superior»).',
    '8. SE PIERDE INFORMACIÓN: algo importante que decía la ficha actual del producto (la temática, para quién es, qué trae, para qué sirve) ya no está en ningún campo visible (título, highlights ni viñetas). Solo si puedes citar la frase exacta de la ficha actual o de los datos del producto donde lo dice: lo que sepas del producto por otro lado no cuenta, y pedir que se añada sería pedir que se invente.',
    '9. EDAD: cualquier edad en cualquier campo, backend incluido («a partir de 6 años», «+14», «4+», «para niños de 8 años», «edad»). No puede ir NINGUNA: Amazon trataría el producto como juguete y pediría informes TIC. Que se pierda una edad de la ficha actual NO es un problema.',
    'Devuelves SOLO un JSON: {"problemas": [{"campo": "titulo|highlights|bullets|backend", "problema": "qué está mal, citando el texto exacto", "arreglo": "cómo dejarlo, en concreto"}], "palabrasFuera": ["SOLO las palabras sueltas de marcas, personajes o franquicias de OTROS que haya en el borrador (harry, potter…); nunca palabras que describen el producto ni variantes de su nombre"]}. En español.',
  ].join('\n')
}

export function mensajeDeRevision(d: { ficha: DatosParaProponer['ficha']; datosDelProducto?: DatosParaProponer['datosDelProducto']; borrador: TextosPropuestos & { nombreDelProducto?: string } }): string {
  return JSON.stringify({ fichaActual: d.ficha, ...(d.datosDelProducto && d.datosDelProducto.length > 0 ? { datosDelProducto: d.datosDelProducto } : {}), borrador: d.borrador }, null, 1)
}

/** Las correcciones que se le piden a la IA sobre su propio borrador (en la misma conversación) */
export function mensajeDeCorreccion(problemas: readonly ProblemaDeBorrador[]): string {
  return [
    'Tu borrador tiene estos problemas. Corrígelos TODOS sin estropear lo que estaba bien y devuelve el JSON COMPLETO, con la misma forma:',
    ...problemas.map((p) => `- ${p.campo ? `[${NOMBRE_CAMPO_VIGILADO[p.campo]}] ` : ''}${p.orden ?? p.texto}`),
  ].join('\n')
}

/** Las palabras que la revisión dice que no pueden ir en ningún campo (marcas, personajes o franquicias de otros): se quitan del backend y no se vuelven a meter */
export function palabrasVetadasDeLaRevision(crudo: unknown): string[] {
  const o = (crudo && typeof crudo === 'object' ? crudo : {}) as Record<string, unknown>
  return (Array.isArray(o.palabrasFuera) ? o.palabrasFuera : []).map((x) => espacios(texto(x)).toLowerCase().slice(0, 40)).filter((x) => palabras(x).length > 0).slice(0, 30)
}

/** Lo que devuelve la revisión, limpio (como mucho 12 problemas) */
export function problemasDeLaRevision(crudo: unknown): ProblemaDeBorrador[] {
  const o = (crudo && typeof crudo === 'object' ? crudo : {}) as Record<string, unknown>
  return (Array.isArray(o.problemas) ? o.problemas : [])
    .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {}))
    .map((x) => {
      const campo = (['titulo', 'highlights', 'bullets', 'backend'] as const).find((c) => c === texto(x.campo)) ?? null
      const problema = espacios(texto(x.problema)).slice(0, 400)
      const arreglo = espacios(texto(x.arreglo)).slice(0, 300)
      return { campo, texto: arreglo ? `${problema} → ${arreglo}` : problema, grave: false, origen: 'revision' as const }
    })
    .filter((p) => p.texto)
    .slice(0, 12)
}

/* ------------------------------------------------------------------ */
/* Lo que el código comprueba del borrador antes de enseñarlo          */
/* ------------------------------------------------------------------ */

export interface ProblemaDeBorrador {
  campo: CampoVigilado | null
  texto: string
  /** grave = no debería llegar a la persona así (nombre cambiado, marca, búsquedas descartadas): si sigue en la última vuelta, aviso rojo */
  grave: boolean
  origen: 'codigo' | 'revision'
  /** Cómo se le pide a la IA que lo arregle, si no es el mismo texto (el aviso de una cifra dice «confírmalo» a la persona; a la IA, «quítalo») */
  orden?: string
}

export interface ContextoDeRevision extends ContextoDeVigilancia {
  /** Las palabras que no pueden ir (marcas o productos de otros, u otra cosa que el producto no es), del análisis con IA */
  noPuedenIr?: readonly string[]
}

/** Las palabras con contenido de `a` que también están en `b`, en su forma legible (sin repetir) */
function compartidas(a: string, b: string): string[] {
  const enB = new Set(palabras(b))
  const salida = new Map<string, string>()
  for (const t of tokens(a)) if (enB.has(t.raiz) && !salida.has(t.raiz) && t.forma.length > 2 && !/^\d+$/.test(t.forma)) salida.set(t.raiz, t.forma)
  return [...salida.values()]
}

/**
 * LO QUE EL CÓDIGO PUEDE COMPROBAR DE UN BORRADOR (en crudo, antes de recortar nada): los límites, la marca, que el nombre propio del producto esté copiado
 * tal cual de la ficha actual y siga en el título, que el título diga qué es el producto, que los highlights no repitan el título, las palabras que no pueden
 * ir y lo que ya vigila `vigilarPropuesta` (marcas de rivales, búsquedas descartadas, cifras que no están en la ficha ni en los datos del producto).
 * Cada problema se le devuelve a la IA para que lo corrija; los que quedan en la última vuelta se enseñan como avisos.
 */
export function problemasDeLaPropuesta(crudo: unknown, ctx: ContextoDeRevision): ProblemaDeBorrador[] {
  const o = (crudo && typeof crudo === 'object' ? crudo : {}) as Record<string, unknown>
  const p: ProblemaDeBorrador[] = []
  const mal = (campo: CampoVigilado | null, t: string, grave = false) => p.push({ campo, texto: t, grave, origen: 'codigo' })

  const titulo = espacios(texto(o.titulo))
  const highlights = espacios(texto(o.highlights))
  const bullets = (Array.isArray(o.bullets) ? o.bullets : []).map((b) => espacios(texto(b))).filter(Boolean)
  const backend = espacios(texto(o.backend))
  const nombre = espacios(texto(o.nombreDelProducto))
  const categoria = espacios(texto(o.terminoDeCategoria))
  if (!titulo) {
    mal('titulo', 'No hay título.', true)
    return p
  }

  // Límites del título
  const largo = caracteresDe(titulo)
  if (largo > LIMITE_TITULO_CARACTERES) mal('titulo', `El título tiene ${largo} caracteres y el máximo es ${LIMITE_TITULO_CARACTERES}: acórtalo quitando la variante o el diferenciador, nunca la marca, el nombre ni lo que es el producto.`)
  const prohibidos = [...new Set(titulo.match(PROHIBIDOS_TITULO) ?? [])]
  if (prohibidos.length > 0) mal('titulo', `El título lleva caracteres que Amazon no admite: ${prohibidos.join(' ')}.`)
  const repes = repetidasEnTitulo(titulo)
  if (repes.length > 0) mal('titulo', `En el título hay palabras más de dos veces: ${repes.join(', ')}.`)
  const promo = promocionalesEn(titulo)
  if (promo.length > 0) mal('titulo', `El título tiene lenguaje promocional: ${promo.join(', ')}.`)

  // El nombre propio, copiado tal cual de la ficha actual, y dentro del título
  const f = ctx.fichaActual
  const fichaActualEntera = [f.titulo, f.highlights, ...f.bullets, f.descripcion].filter(Boolean).join(' \n ')
  if (nombre) {
    if (!contieneMarca(fichaActualEntera, nombre)) mal('titulo', `«${nombre}» no está escrito así en la ficha actual: el nombre del producto se copia exactamente como está (mismas palabras y letras), sin cambiarlo por una búsqueda.`, true)
    else if (!contieneMarca(titulo, nombre)) mal('titulo', `El título no lleva el nombre del producto tal cual: «${nombre}».`, true)
  }

  // Lo que es el producto
  if (!categoria) mal('titulo', 'Falta «terminoDeCategoria»: di qué es el producto con su término genérico y ponlo en el título.')
  else if (!contieneConsulta(titulo, categoria)) mal('titulo', `El título no dice qué es el producto: falta «${categoria}».`)

  // Highlights: que existan, que quepan y que no repitan el título
  if (!highlights) mal('highlights', 'Faltan los Item Highlights.')
  else {
    const largoH = caracteresDe(highlights)
    if (largoH > LIMITE_HIGHLIGHTS_CARACTERES) mal('highlights', `Los Item Highlights tienen ${largoH} caracteres y el máximo es ${LIMITE_HIGHLIGHTS_CARACTERES}.`)
    // Dos palabras ya es repetir (el nombre del producto otra vez: «Abuelita Voladora: …»)
    const repetidas = compartidas(highlights, titulo)
    if (repetidas.length >= 2) mal('highlights', `Los Item Highlights repiten palabras del título (${repetidas.join(', ')}): ahí va lo que no cabe arriba, no lo mismo otra vez.`)
  }

  // Viñetas: cinco y dentro de los bytes
  if (bullets.length !== MAX_BULLETS) mal('bullets', `Hay ${bullets.length} viñetas y tienen que ser ${MAX_BULLETS}.`)
  const bytesBullets = bullets.reduce((s, b) => s + bytesDe(b), 0)
  if (bytesBullets > LIMITE_BULLETS_BYTES) mal('bullets', `Las viñetas suman ${bytesBullets} bytes y el máximo es ${LIMITE_BULLETS_BYTES} (las tildes y la ñ cuentan 2): acórtalas.`)

  // Ninguna edad, en ningún campo (Raúl, 30 nov 2026: Amazon lo trata como juguete, retira el listing y pide informes TIC)
  const conEdad: Array<[CampoVigilado, string]> = [['titulo', titulo], ['highlights', highlights], ['bullets', bullets.join(' \n ')], ['backend', backend]]
  for (const [campo, t] of conEdad) {
    const edades = edadesEn(t)
    if (edades.length > 0)
      p.push({
        campo,
        texto: `${NOMBRE_CAMPO_VIGILADO[campo][0].toUpperCase()}${NOMBRE_CAMPO_VIGILADO[campo].slice(1)} lleva${campo === 'bullets' || campo === 'highlights' ? 'n' : ''} una edad (${edades.slice(0, 3).map((e) => `«${e}»`).join(', ')}): no puede ir ninguna. Amazon trataría el producto como juguete, retiraría el listing y pediría informes TIC.`,
        grave: true,
        origen: 'codigo',
        orden: `Quita la edad (${edades.slice(0, 3).map((e) => `«${e}»`).join(', ')}) y cualquier otra: no puede ir NINGUNA edad en ningún campo, aunque esté en la ficha actual.`,
      })
  }

  // Las palabras que no pueden ir
  const arribaTexto = [titulo, highlights, ...bullets].join(' \n ')
  const noVan = (ctx.noPuedenIr ?? []).filter((w) => palabras(w).length > 0 && contieneConsulta(arribaTexto, w))
  if (noVan.length > 0) mal(null, `Llevas palabras que no pueden ir (marcas o productos de otros, o algo que el producto no es): ${noVan.slice(0, 10).join(', ')}.`, true)

  // Lo de siempre: marcas de rivales, búsquedas descartadas, marca al principio y cifras que no están en la ficha ni en los datos
  for (const a of vigilarPropuesta({ titulo, highlights, bullets, backend }, ctx).avisos) {
    if (a.campo === 'backend' && a.nivel === 'ambar' && /marcas de rivales/.test(a.texto)) continue
    const cifra = /no está en la ficha actual ni en los datos del producto/.test(a.texto) ? a.texto.match(/«([^»]+)»/)?.[1] : null
    p.push({ campo: a.campo, texto: a.texto, grave: a.nivel === 'rojo', origen: 'codigo', ...(cifra ? { orden: `Quita «${cifra}» (o la frase que lo dice): no está ni en la ficha actual ni en los datos del producto, así que no se puede afirmar aunque creas saberlo.` } : {}) })
  }
  return p
}

/**
 * LLENA EL BACKEND con las palabras de las búsquedas del producto (y de Helium 10 y la publicidad) que no están arriba, hasta los 249 bytes. La IA lo deja a
 * menudo corto o vacío (Abuelita Voladora: vacío, porque todo lo que puso ya estaba arriba y la limpieza lo quitó), y el SOP dice que todo lo que se busca y no
 * cabe arriba va aquí. Sin marcas, sin palabras que no pueden ir, sin ASIN, sin números sueltos y sin repetir.
 */
/** Lo que nunca va al backend aunque se busque: la tienda y sus programas (Amazon no deja nombrar marcas, tampoco la suya) y lo que suena a edad (ninguna edad en la ficha) */
const NUNCA_EN_BACKEND = ['amazon', 'prime', 'asin', 'basics', 'kindle', 'alexa', 'edad', 'edades', 'años', 'año', 'meses']

export function rellenarBackend(backend: string, arriba: string, candidatos: readonly string[], prohibidas: readonly string[] = []): { texto: string; anadidas: string[] } {
  const usadas = new Set([...palabras(arriba), ...palabras(backend)])
  const fuera = new Set([...prohibidas, ...NUNCA_EN_BACKEND].flatMap((x) => palabras(x)))
  const salida = espacios(backend).split(' ').filter(Boolean)
  const anadidas: string[] = []
  for (const frase of candidatos) {
    // La palabra tal cual se escribe (con sus tildes: «niños», no «ninos»), en minúsculas; la raíz, para no repetir
    for (const w of frase.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
      const raiz = palabras(w)[0]
      // Sin lo promocional («ofertas», «barato»): Amazon no lo quiere ni en el backend
      if (!raiz || usadas.has(raiz) || fuera.has(raiz) || /^\d+$/.test(w) || w.length < 3 || /^b0[a-z0-9]{8}$/.test(w) || promocionalesEn(w).length > 0) continue
      if (bytesDe([...salida, w].join(' ')) > LIMITE_BACKEND_BYTES) continue
      salida.push(w)
      anadidas.push(w)
      usadas.add(raiz)
    }
  }
  return { texto: salida.join(' '), anadidas }
}

/** El idioma de cada marketplace (para la IA y para el `language_tag` de Amazon si el listing no lo trae) */
export const IDIOMA_DE_MARKETPLACE: Record<string, { tag: string; nombre: string }> = {
  A1RKKUPIHCS9HS: { tag: 'es_ES', nombre: 'español de España' },
  A1PA6795UKMFR9: { tag: 'de_DE', nombre: 'alemán' },
  A13V1IB3VIYZZH: { tag: 'fr_FR', nombre: 'francés' },
  APJ6JRA9NG5V4: { tag: 'it_IT', nombre: 'italiano' },
  A1F83G8C2ARO7P: { tag: 'en_GB', nombre: 'inglés británico' },
  ATVPDKIKX0DER: { tag: 'en_US', nombre: 'inglés de EE. UU.' },
  A2EUQ1WTGCTBG2: { tag: 'en_CA', nombre: 'inglés de Canadá' },
  A1AM78C64UM0Y8: { tag: 'es_MX', nombre: 'español de México' },
  A1805IZSGTT6HS: { tag: 'nl_NL', nombre: 'neerlandés' },
  A2NODRKZP88ZB9: { tag: 'sv_SE', nombre: 'sueco' },
  A1C3SOZRARQ6R3: { tag: 'pl_PL', nombre: 'polaco' },
  AMEN7PMS3EDWL: { tag: 'fr_BE', nombre: 'francés de Bélgica' },
  A33AVAJ2PDY3EV: { tag: 'tr_TR', nombre: 'turco' },
  A2Q3Y263D00KWC: { tag: 'pt_BR', nombre: 'portugués de Brasil' },
}

export interface OperacionDePatch {
  op: 'replace'
  path: string
  value: Array<{ value: string; language_tag: string; marketplace_id: string }>
}

/** El PATCH exacto que se manda a la Listings API al aplicar: título, bullets y backend de ESTE marketplace. El backend vacío no se manda (no se borra lo que hubiera) */
export function patchesDeFicha(p: TextosPropuestos, marketplaceId: string, languageTag: string): OperacionDePatch[] {
  const v = (value: string) => ({ value, language_tag: languageTag, marketplace_id: marketplaceId })
  const ops: OperacionDePatch[] = [
    { op: 'replace', path: '/attributes/item_name', value: [v(p.titulo)] },
    { op: 'replace', path: '/attributes/bullet_point', value: p.bullets.map(v) },
  ]
  if (p.backend.trim()) ops.push({ op: 'replace', path: '/attributes/generic_keyword', value: [v(p.backend.trim())] })
  return ops
}

/**
 * DIFERENCIA PALABRA A PALABRA entre dos textos, para pintar lo nuevo resaltado. Devuelve los trozos del texto NUEVO marcando cuáles no estaban en el viejo (por palabra normalizada, sin mirar el
 * orden: lo que interesa es qué palabras entran, no cuáles se han movido).
 */
export function trozosNuevos(viejo: string, nuevo: string): Array<{ texto: string; nuevo: boolean }> {
  const antes = new Set(palabras(viejo))
  return nuevo.split(/(\s+)/).map((t) => {
    if (!t.trim()) return { texto: t, nuevo: false }
    const p = palabras(t)
    return { texto: t, nuevo: p.length > 0 && p.some((x) => !antes.has(x)) }
  })
}

/* ------------------------------------------------------------------ */
/* Vigilancia de la salida: marcas ajenas, descartadas e invenciones   */
/* ------------------------------------------------------------------ */

export type CampoVigilado = 'titulo' | 'highlights' | 'bullets' | 'backend'

export interface AvisoDeVigilancia {
  /** rojo = no debería llegar a Amazon sin que una persona lo vea (pide doble confirmación); ambar = revísalo */
  nivel: 'rojo' | 'ambar'
  campo: CampoVigilado | null
  texto: string
}

const NOMBRE_CAMPO_VIGILADO: Record<CampoVigilado, string> = { titulo: 'el título', highlights: 'los Item Highlights', bullets: 'las viñetas', backend: 'el backend' }

/** Lo que pone una ficha cuando no hay marca: no es la marca de nadie */
const NO_SON_MARCA = new Set(['generic', 'generico', 'sin marca', 'unbranded', 'unknown', 'desconocido', 'na', 'n a', 'none', 'no aplica'])

/** Las palabras de un texto sin tildes ni signos, TODAS (también «de», «the»): una marca como «De'Longhi» tiene que casar entera */
const palabrasCrudas = (texto: string | null | undefined): string[] => normalizar(texto ?? '').split(' ').filter(Boolean)

/** ¿Está la secuencia `aguja` seguida dentro de `pajar`? (palabras ya normalizadas) */
function contieneSecuencia(pajar: readonly string[], aguja: readonly string[]): boolean {
  if (aguja.length === 0 || aguja.length > pajar.length) return false
  for (let i = 0; i + aguja.length <= pajar.length; i++) if (aguja.every((w, k) => pajar[i + k] === w)) return true
  return false
}

/** ¿Sale esta marca (palabras enteras, seguidas) en el texto? */
export function contieneMarca(texto: string | null | undefined, marca: string): boolean {
  return contieneSecuencia(palabrasCrudas(texto), palabrasCrudas(marca))
}

/** ¿Sale esta búsqueda entera en el texto? Por palabras con contenido y su raíz (cable/cables casan), seguidas */
export function contieneConsulta(texto: string | null | undefined, consulta: string): boolean {
  return contieneSecuencia(palabras(texto ?? ''), palabras(consulta))
}

/** La marca propia: la primera palabra del título actual (como se escribe en el título; el SOP abre siempre el título con la marca). null si no hay título */
export function marcaPropiaDe(tituloActual: string | null | undefined): string | null {
  const primera = (tituloActual ?? '').trim().split(/\s+/)[0] ?? ''
  return palabrasCrudas(primera).length > 0 ? primera.replace(/[,;:\-–|]+$/, '') : null
}

/**
 * Las marcas AJENAS de un producto: las de los rivales que se siguen, sin repetir, sin la propia (la que abre el título actual, aunque el rival la escriba con más palabras: «Cecotec Conga»
 * es de la casa si la nuestra es «Cecotec»), sin «Generic» y parecidos, y sin las que ya son palabras del título actual (una marca rival que se llame como algo que vendemos, «Home», no es ajena
 * en nuestra ficha).
 */
export function marcasAjenasDe(marcasDeRivales: ReadonlyArray<string | null | undefined>, tituloActual: string | null | undefined): string[] {
  const propia = palabrasCrudas(marcaPropiaDe(tituloActual))[0] ?? null
  const enTitulo = palabrasCrudas(tituloActual)
  const vistas = new Map<string, string>()
  for (const m of marcasDeRivales) {
    const limpia = (m ?? '').replace(/\s+/g, ' ').trim()
    const p = palabrasCrudas(limpia)
    const clave = p.join(' ')
    if (!clave || clave.length < 2 || NO_SON_MARCA.has(clave)) continue
    if (propia && p[0] === propia) continue
    if (contieneSecuencia(enTitulo, p)) continue
    if (!vistas.has(clave)) vistas.set(clave, limpia)
  }
  return [...vistas.values()]
}

/** Las marcas ajenas que salen en un texto */
export const marcasEn = (texto: string | null | undefined, marcas: readonly string[]): string[] => marcas.filter((m) => contieneMarca(texto, m))

/** Quita de una lista lo que lleva una marca ajena (búsquedas, palabras de Helium 10, términos de publicidad): antes de pedir nada a la IA */
export function sinMarcasAjenas<T>(lista: readonly T[], texto: (x: T) => string, marcas: readonly string[]): { quedan: T[]; fuera: Array<{ item: T; marca: string }> } {
  const quedan: T[] = []
  const fuera: Array<{ item: T; marca: string }> = []
  for (const x of lista) {
    const m = marcas.find((marca) => contieneMarca(texto(x), marca))
    if (m) fuera.push({ item: x, marca: m })
    else quedan.push(x)
  }
  return { quedan, fuera }
}

/** Un número con unidad («5L», «30 cm», «1.500 W», «2 piezas») normalizado: «5 l», «30 cm», «1500 w», «2 pieza» */
const UNIDADES: Record<string, string> = {
  l: 'l', litro: 'l', litros: 'l', lt: 'l', ml: 'ml', cl: 'cl',
  cm: 'cm', mm: 'mm', m: 'm', metro: 'm', metros: 'm', pulgada: 'pulgada', pulgadas: 'pulgada',
  kg: 'kg', g: 'g', gr: 'g', gramo: 'g', gramos: 'g', oz: 'oz', lb: 'lb',
  w: 'w', kw: 'kw', v: 'v', mah: 'mah', wh: 'wh', hz: 'hz', gb: 'gb', tb: 'tb',
  pieza: 'pieza', piezas: 'pieza', ud: 'ud', uds: 'ud', unidad: 'ud', unidades: 'ud',
  // Cuentas que la IA se inventa a menudo (30 nov 2026: «3 pilas AA» en Abuelita Voladora, que no está en ningún sitio)
  pila: 'pila', pilas: 'pila', bateria: 'bateria', baterias: 'bateria', jugador: 'jugador', jugadores: 'jugador', jugadora: 'jugador', jugadoras: 'jugador',
  ano: 'año', anos: 'año', mes: 'mes', meses: 'mes', hora: 'hora', horas: 'hora', minuto: 'minuto', minutos: 'minuto', carta: 'carta', cartas: 'carta', persona: 'persona', personas: 'persona',
}

/** Los números escritos con letra (la IA escribe «tres pilas» y así se saltaba la comprobación; 30 nov 2026). «Un/una» no: saldrían demasiadas cuentas */
const NUMEROS_EN_LETRA: Record<string, string> = { dos: '2', tres: '3', cuatro: '4', cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9', diez: '10', once: '11', doce: '12', veinte: '20', treinta: '30', cuarenta: '40', cincuenta: '50', sesenta: '60', cien: '100', two: '2', three: '3', four: '4', five: '5', six: '6', eight: '8', ten: '10', twelve: '12' }

export function cantidadesDe(texto: string | null | undefined): string[] {
  const plano = (texto ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\b(dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|veinte|treinta|cuarenta|cincuenta|sesenta|cien|two|three|four|five|six|eight|ten|twelve)\b/g, (n) => NUMEROS_EN_LETRA[n] ?? n)
  const salida = new Set<string>()
  for (const m of plano.matchAll(/(\d+(?:[.,]\d+)*)\s*(litros?|lt|ml|cl|l|cm|mm|metros?|minutos?|meses|mes|m|pulgadas?|kg|gramos?|gr|g|oz|lb|kw|w|v|mah|wh|hz|gb|tb|piezas?|uds?|unidad(?:es)?|pilas?|baterias?|jugador(?:es|as?)?|anos?|horas?|cartas?|personas?)(?![a-z0-9])/g)) {
    const crudo = m[1]
    // «1.500» y «1,5»: un punto o una coma seguidos de tres cifras son miles; si no, decimales
    const numero = /^\d{1,3}([.,]\d{3})+$/.test(crudo) ? crudo.replace(/[.,]/g, '') : crudo.replace(',', '.')
    const unidad = UNIDADES[m[2]]
    if (unidad) salida.add(`${Number(numero)} ${unidad}`)
  }
  return [...salida]
}

export interface ContextoDeVigilancia {
  fichaActual: { titulo: string | null; highlights?: string | null; bullets: readonly string[]; descripcion?: string | null; backend: string | null }
  /** Las búsquedas que sí son del producto (para decir de dónde ha sacado la IA una cifra) */
  consultasRelevantes: readonly string[]
  /** Las descartadas (ruido, falsos amigos, otro precio, marca ajena): ninguna puede salir entera */
  descartadas: readonly string[]
  heliumKeywords?: readonly string[]
  terminosAds?: readonly string[]
  marcasAjenas: readonly string[]
  /** Los datos del producto de Amazon en texto (hechos.ts): una cifra que está ahí no es una invención */
  datosDelProducto?: string
}

/**
 * VIGILA LA PROPUESTA ANTES DE ENSEÑARLA (fallo 13). Devuelve la propuesta con el backend ya sin marcas ajenas y los avisos:
 *   · rojo  si una marca ajena sale en el título, los highlights o las viñetas (no se toca el texto: lo decide la persona, con doble confirmación).
 *   · aviso si sale en el backend: se quita de ahí (el backend no lo lee nadie y es donde la IA las esconde).
 *   · rojo  si una búsqueda descartada sale ENTERA en cualquier campo.
 *   · rojo  si el título no abre con la marca del título actual.
 *   · ámbar si un número con unidad (5L, 30 cm) no está en la ficha actual: posible invención. No se avisa de cada palabra nueva: saldrían demasiados avisos falsos.
 */
export function vigilarPropuesta<P extends TextosPropuestos>(limpia: P, ctx: ContextoDeVigilancia): { propuesta: P; avisos: AvisoDeVigilancia[] } {
  const avisos: AvisoDeVigilancia[] = []
  const marcas = ctx.marcasAjenas

  // 1) Marcas ajenas arriba: rojo, sin tocar
  const arriba: Array<[CampoVigilado, string]> = [
    ['titulo', limpia.titulo],
    ['highlights', limpia.highlights ?? ''],
    ['bullets', limpia.bullets.join(' \n ')],
  ]
  for (const [campo, t] of arriba) {
    const m = marcasEn(t, marcas)
    if (m.length > 0) avisos.push({ nivel: 'rojo', campo, texto: `Marca de un rival en ${NOMBRE_CAMPO_VIGILADO[campo]}: ${m.join(', ')}. Amazon puede bloquear la ficha por usar marcas ajenas: quítala antes de aplicar.` })
  }

  // 2) Marcas ajenas en el backend: se quitan
  let backend = limpia.backend
  const enBackend = marcasEn(backend, marcas)
  if (enBackend.length > 0) {
    let w = backend.split(/\s+/).filter(Boolean)
    for (const marca of enBackend) {
      const p = palabrasCrudas(marca)
      const salida: string[] = []
      for (let i = 0; i < w.length; ) {
        const tramo = w.slice(i, i + p.length).map((x) => palabrasCrudas(x).join(' '))
        if (tramo.length === p.length && tramo.every((x, k) => x === p[k])) i += p.length
        else salida.push(w[i++])
      }
      w = salida
    }
    backend = w.join(' ')
    avisos.push({ nivel: 'ambar', campo: 'backend', texto: `Se han quitado del backend marcas de rivales: ${enBackend.join(', ')}.` })
  }

  // 3) Búsquedas descartadas enteras en la salida
  const todo: Array<[CampoVigilado, string]> = [...arriba, ['backend', backend]]
  const vistas = new Set<string>()
  // No es la IA quien la mete si ya estaba en la ficha actual, ni si va dentro de una búsqueda buena («freidora», ruido, dentro de «freidora de aire»): avisar ahí sería un falso rojo
  const fichaActualEntera = [ctx.fichaActual.titulo, ctx.fichaActual.highlights, ...ctx.fichaActual.bullets, ctx.fichaActual.backend].filter(Boolean).join(' \n ')
  for (const q of ctx.descartadas) {
    const clave = normalizar(q)
    if (!clave || vistas.has(clave) || palabras(q).length === 0) continue
    if (contieneConsulta(fichaActualEntera, q) || ctx.consultasRelevantes.some((r) => contieneConsulta(r, q))) continue
    const donde = todo.filter(([, t]) => contieneConsulta(t, q)).map(([c]) => NOMBRE_CAMPO_VIGILADO[c])
    if (donde.length > 0) {
      vistas.add(clave)
      avisos.push({ nivel: 'rojo', campo: todo.find(([, t]) => contieneConsulta(t, q))?.[0] ?? null, texto: `La búsqueda descartada «${q}» sale en ${donde.join(' y ')}: no es del producto (ruido, falso amigo, otro precio o marca ajena).` })
    }
  }

  // 4) El título abre con la marca
  const propia = marcaPropiaDe(ctx.fichaActual.titulo)
  if (propia) {
    const p = palabrasCrudas(propia)
    const t = palabrasCrudas(limpia.titulo)
    if (!p.every((w, k) => t[k] === w)) avisos.push({ nivel: 'rojo', campo: 'titulo', texto: `El título no empieza por la marca («${propia}»), como pide el SOP y como está ahora.` })
  }

  // 5) Cifras con unidad que no están en la ficha actual
  const f = ctx.fichaActual
  const enFicha = new Set(cantidadesDe([f.titulo, f.highlights, ...f.bullets, f.descripcion, f.backend, ctx.datosDelProducto].filter(Boolean).join(' \n ')))
  const fuentes = [...ctx.consultasRelevantes, ...(ctx.heliumKeywords ?? []), ...(ctx.terminosAds ?? [])]
  const nuevas = new Map<string, CampoVigilado>()
  for (const [campo, t] of todo) for (const c of cantidadesDe(t)) if (!enFicha.has(c) && !nuevas.has(c)) nuevas.set(c, campo)
  for (const [c, campo] of nuevas) {
    const de = fuentes.find((q) => cantidadesDe(q).includes(c))
    avisos.push({ nivel: 'ambar', campo, texto: `«${c}» (en ${NOMBRE_CAMPO_VIGILADO[campo]}) no está en la ficha actual ni en los datos del producto${de ? ` (sale de «${de}»)` : ''}: confirma que el producto es así, o es una invención.` })
  }

  return { propuesta: { ...limpia, backend }, avisos }
}

export const avisosRojos = (avisos: readonly AvisoDeVigilancia[] | null | undefined) => (avisos ?? []).filter((a) => a.nivel === 'rojo')

/* ------------------------------------------------------------------ */
/* Propuesta vieja: ficha cambiada y caducidad (fallo 14)              */
/* ------------------------------------------------------------------ */

export type CampoComparado = 'titulo' | 'bullets' | 'backend'
const NOMBRE_COMPARADO: Record<CampoComparado, string> = { titulo: 'título', bullets: 'viñetas', backend: 'backend' }
const sinEspacios = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()

/**
 * Lo que ha cambiado en la ficha desde que se pidió la propuesta: título, viñetas y backend con los espacios normalizados. Los highlights no cuentan (la lectura diaria no siempre los trae, y
 * saldría «cambiada» sin haberlo).
 */
export function cambiosDesdeLaPropuesta(esperado: Pick<TextosPropuestos, 'titulo' | 'bullets' | 'backend'>, viva: { titulo?: string | null; bullets: readonly string[]; backend?: string | null }): CampoComparado[] {
  const vinetas = (b: readonly string[]) => b.map(sinEspacios).filter(Boolean).join('\n')
  const salida: CampoComparado[] = []
  if (sinEspacios(esperado.titulo) !== sinEspacios(viva.titulo)) salida.push('titulo')
  if (vinetas(esperado.bullets ?? []) !== vinetas(viva.bullets)) salida.push('bullets')
  if (sinEspacios(esperado.backend) !== sinEspacios(viva.backend)) salida.push('backend')
  return salida
}

export function motivoFichaCambiada(campos: readonly CampoComparado[]): string {
  return `La ficha ha cambiado desde que se pidió esta propuesta (${campos.map((c) => NOMBRE_COMPARADO[c]).join(', ')}): pide una nueva.`
}

/** Decisión del dueño (21 nov 2026): una propuesta pendiente caduca a los 7 días. No se aplica y se enseña «Caducada», con el botón de pedir otra */
export const DIAS_DE_VALIDEZ_PROPUESTA = 7

export function propuestaCaducada(estado: string, creadaAt: string, ahora = Date.now()): boolean {
  const t = Date.parse(creadaAt)
  return estado === 'pendiente' && Number.isFinite(t) && ahora - t > DIAS_DE_VALIDEZ_PROPUESTA * 86_400_000
}

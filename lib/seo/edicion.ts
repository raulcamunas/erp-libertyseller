/**
 * SEO · EDITAR LA FICHA DESDE EL ERP: QUÉ SE MANDA A AMAZON Y CÓMO SE COMPRUEBA QUE HA QUEDADO. PURO (se prueba sin Amazon).
 *
 * Lo usan las dos puertas que escriben en una ficha: el editor a mano (pestaña Ficha) y «Aplicar en Amazon» de la propuesta con IA. Las dos pasan por
 * lib/seo/edicion-servidor.ts, que valida antes en Amazon (VALIDATION_PREVIEW), apunta quién y cuándo en `seo_ediciones` (migración 312) y, al releer la
 * ficha, compara campo a campo con lo enviado.
 *
 *   · planDePatch       el PATCH exacto de la Listings API, solo con los campos que cambian. Los Item Highlights van con el atributo que tenga el tipo de
 *                       producto (sale de la Product Type Definitions API); si no lo tiene, NO se pierden en silencio: se devuelve un aviso.
 *   · verificarEdicion  ¿lo que hay ahora en la ficha es lo que se mandó? Amazon acepta el envío (ACCEPTED) aunque luego gane otro contribuidor o su IA lo
 *                       reescriba: «aceptado» no es «aplicado».
 */

import { bytesDe, caracteresDe, LIMITE_BACKEND_BYTES, LIMITE_BULLETS_BYTES, LIMITE_HIGHLIGHTS_CARACTERES, LIMITE_TITULO_CARACTERES } from './cobertura'
import { edadesEn, POR_QUE_SIN_EDADES, revisarFicha, type Incidencia } from './norma'

export type CampoFicha = 'titulo' | 'highlights' | 'bullets' | 'descripcion' | 'backend'
export const CAMPOS_FICHA: readonly CampoFicha[] = ['titulo', 'highlights', 'bullets', 'descripcion', 'backend']

export const NOMBRE_DE_CAMPO: Record<CampoFicha, string> = {
  titulo: 'Título',
  highlights: 'Item Highlights',
  bullets: 'Viñetas',
  descripcion: 'Descripción',
  backend: 'Backend',
}

/** Los textos editables de una ficha. `highlights` y `descripcion` pueden faltar (propuestas viejas, tipos de producto sin highlights) */
export interface TextosFicha {
  titulo: string
  highlights?: string | null
  bullets: string[]
  descripcion?: string | null
  backend: string
}

/** Lo que Amazon admite en la descripción (2.000 caracteres en casi todas las categorías) */
export const LIMITE_DESCRIPCION_CARACTERES = 2000
export const MAX_VINETAS = 5

/** Espacios normalizados: lo que Amazon devuelve puede traer dobles espacios o saltos que no cambian nada */
export const normalizarTexto = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()

const valorDe = (t: Partial<TextosFicha>, campo: CampoFicha): string => (campo === 'bullets' ? (t.bullets ?? []).map(normalizarTexto).filter(Boolean).join('\n') : normalizarTexto(t[campo] as string | null | undefined))

/** El valor comparable de un campo (espacios normalizados; las viñetas, sin vacías y en orden). Sirve también con textos a medias (el «antes» visto) */
export const valorDeCampo = valorDe

/** Los campos que de verdad cambian entre lo que hay y lo nuevo (lo que no cambia no se manda: así no se pisa nada sin querer) */
export function camposCambiados(antes: TextosFicha, despues: TextosFicha): CampoFicha[] {
  return CAMPOS_FICHA.filter((c) => {
    // Unos highlights o una descripción que no vienen en lo nuevo no se tocan (no es «borrarlos»)
    if ((c === 'highlights' || c === 'descripcion') && (despues[c] === undefined || despues[c] === null)) return false
    return valorDe(antes, c) !== valorDe(despues, c)
  })
}

/* ------------------------------------------------------------------ */
/* Los límites, para el editor y para el servidor                      */
/* ------------------------------------------------------------------ */

export interface MedidaDeCampo {
  campo: CampoFicha
  valor: number
  limite: number
  unidad: 'car.' | 'bytes'
  pasa: boolean
}

/** Los contadores del editor, con la norma de 2026 (título 75 car., highlights 125, viñetas 1.000 bytes, descripción 2.000 car., backend 249 bytes) */
export function medidasDeEdicion(t: TextosFicha): MedidaDeCampo[] {
  const m = (campo: CampoFicha, valor: number, limite: number, unidad: MedidaDeCampo['unidad']): MedidaDeCampo => ({ campo, valor, limite, unidad, pasa: valor > limite })
  return [
    m('titulo', caracteresDe(t.titulo), LIMITE_TITULO_CARACTERES, 'car.'),
    m('highlights', caracteresDe(t.highlights ?? ''), LIMITE_HIGHLIGHTS_CARACTERES, 'car.'),
    m('bullets', t.bullets.reduce((s, b) => s + bytesDe(b), 0), LIMITE_BULLETS_BYTES, 'bytes'),
    m('descripcion', caracteresDe(t.descripcion ?? ''), LIMITE_DESCRIPCION_CARACTERES, 'car.'),
    m('backend', bytesDe(t.backend), LIMITE_BACKEND_BYTES, 'bytes'),
  ]
}

/**
 * Lo que impide mandar la edición (no hay vuelta: Amazon reescribe o ignora) y lo que solo se avisa. El servidor lo vuelve a comprobar: el navegador no
 * manda.
 */
export function bloqueosDeEdicion(t: TextosFicha, campos: readonly CampoFicha[]): { bloqueos: string[]; incidencias: Incidencia[] } {
  const bloqueos: string[] = []
  const toca = (c: CampoFicha) => campos.includes(c)
  if (toca('titulo') && !normalizarTexto(t.titulo)) bloqueos.push('El título no puede quedar vacío.')
  for (const md of medidasDeEdicion(t)) {
    if (!toca(md.campo) || !md.pasa) continue
    bloqueos.push(`${NOMBRE_DE_CAMPO[md.campo]}: ${md.valor.toLocaleString('es-ES')} de ${md.limite.toLocaleString('es-ES')} ${md.unidad}.${md.campo === 'backend' ? ' Un byte de más y Amazon lo ignora entero.' : md.campo === 'titulo' ? ' Amazon reescribe los títulos fuera de norma.' : ''}`)
  }
  // Amazon solo admite los Item Highlights con el título en 75 caracteres o menos (aunque el título no se toque en este envío)
  if (toca('highlights') && normalizarTexto(t.highlights) && caracteresDe(t.titulo) > LIMITE_TITULO_CARACTERES && !toca('titulo'))
    bloqueos.push(`Item Highlights: Amazon solo los admite con el título en ${LIMITE_TITULO_CARACTERES} caracteres o menos (tiene ${caracteresDe(t.titulo)}). Recorta el título en este mismo envío.`)
  // Ninguna edad en lo que se manda (Raúl, 30 nov 2026): Amazon lo trata como juguete, retira el listing y pide informes TIC
  for (const campo of CAMPOS_FICHA) {
    if (!toca(campo)) continue
    const valor = campo === 'bullets' ? t.bullets.join(' \n ') : ((t[campo] as string | null | undefined) ?? '')
    const edades = edadesEn(valor)
    if (edades.length > 0) bloqueos.push(`${NOMBRE_DE_CAMPO[campo]}: lleva una edad (${edades.slice(0, 3).map((e) => `«${e}»`).join(', ')}). ${POR_QUE_SIN_EDADES} Quítala antes de mandar.`)
  }
  if (toca('bullets')) {
    const llenas = t.bullets.filter((b) => normalizarTexto(b)).length
    if (llenas === 0) bloqueos.push('Hay que dejar al menos una viñeta.')
    // Nunca se recorta en silencio: quien edita elige qué viñetas quita (la confirmación dice cuáles salen)
    if (llenas > MAX_VINETAS) bloqueos.push(`Como mucho ${MAX_VINETAS} viñetas (hay ${llenas}): quita a mano las que sobren antes de mandar las viñetas.`)
  }
  const { incidencias } = revisarFicha({ titulo: t.titulo, bullets: t.bullets, descripcion: t.descripcion ?? null, backend: t.backend })
  return { bloqueos, incidencias }
}

/** Las viñetas que había y no siguen en lo nuevo (para decirlo en la confirmación: «se borran estas») */
export function vinetasQueSalen(antes: TextosFicha, despues: TextosFicha): string[] {
  const quedan = new Set(despues.bullets.map(normalizarTexto).filter(Boolean))
  return antes.bullets.map(normalizarTexto).filter((b) => b && !quedan.has(b))
}

/* ------------------------------------------------------------------ */
/* Antes de mandar: solo lo tocado y sin pisar lo que cambió en Amazon  */
/* ------------------------------------------------------------------ */

/** Los campos que se comparan con lo «esperado» (la ficha sobre la que se hizo una propuesta). Los highlights no: la lectura diaria no siempre los trae */
export const CAMPOS_ESPERADOS: readonly CampoFicha[] = ['titulo', 'bullets', 'backend']

export type DecisionDeEdicion = { ok: true; campos: CampoFicha[] } | { ok: false; motivo: string; camposCambiadosEnAmazon?: CampoFicha[] }

/**
 * QUÉ SE MANDA DE VERDAD. PURO. Con la ficha VIVA (leída de Amazon en este momento), no con la guardada (que puede tener hasta 24 h):
 *   · sin `soloCampos` (los campos que la persona tocó) no se manda nada: no se adivina;
 *   · un campo tocado que cambió en Amazon desde que se leyó (vivo ≠ `antesVisto` y vivo ≠ lo nuevo) no se pisa: hay que recargar la ficha;
 *   · con `esperado` (la ficha sobre la que se hizo una propuesta de la IA): si el título, las viñetas o el backend vivos ya no son esos, no se manda nada;
 *   · en dos idiomas en el mismo país (Bélgica, Canadá) no se edita desde aquí: el PATCH borraría el otro idioma;
 *   · se mandan los campos que cambian frente a la ficha viva Y que la persona tocó (lo que cambió en Amazon y no se ha tocado se queda como está).
 */
export function decidirEdicion(o: { viva: TextosFicha; despues: TextosFicha; soloCampos?: readonly CampoFicha[] | null; antesVisto?: Partial<TextosFicha> | null; esperado?: TextosFicha | null; otrosIdiomas?: readonly string[]; languageTag?: string | null }): DecisionDeEdicion {
  if ((o.otrosIdiomas?.length ?? 0) > 0) {
    const idiomas = [...new Set([o.languageTag, ...(o.otrosIdiomas ?? [])].filter((x): x is string => Boolean(x)))]
    return { ok: false, motivo: `Esta ficha está en dos idiomas (${idiomas.join(' y ')}) en este país: edítala en Seller Central. Desde aquí se borraría el otro idioma.` }
  }
  if (!o.soloCampos || o.soloCampos.length === 0) return { ok: false, motivo: 'No se sabe qué campos has tocado: recarga la página y vuelve a editar.' }
  if (o.esperado) {
    const distintos = CAMPOS_ESPERADOS.filter((c) => valorDe(o.viva, c) !== valorDe(o.esperado as TextosFicha, c))
    if (distintos.length > 0) return { ok: false, motivo: `La ficha ha cambiado en Amazon desde que se hizo la propuesta (${distintos.map((c) => NOMBRE_DE_CAMPO[c].toLowerCase()).join(', ')}): no se manda nada. Pide otra propuesta sobre la ficha de ahora.`, camposCambiadosEnAmazon: distintos }
  }
  if (o.antesVisto) {
    const pisados = o.soloCampos.filter((c) => {
      const vivo = valorDe(o.viva, c)
      return vivo !== valorDe(o.antesVisto as Partial<TextosFicha>, c) && vivo !== valorDe(o.despues, c)
    })
    if (pisados.length > 0) {
      const nombres = pisados.map((c) => NOMBRE_DE_CAMPO[c].toLowerCase()).join(', ')
      return { ok: false, motivo: `${pisados.length === 1 ? `Este campo (${nombres}) ha cambiado` : `Estos campos (${nombres}) han cambiado`} en Amazon desde la última lectura: recarga la ficha.`, camposCambiadosEnAmazon: pisados }
    }
  }
  const campos = camposCambiados(o.viva, o.despues).filter((c) => o.soloCampos?.includes(c))
  if (campos.length === 0) return { ok: false, motivo: 'No hay nada que cambiar: lo que quieres mandar es lo que ya está en Amazon.' }
  return { ok: true, campos }
}

/** Al aplicar (hasta 2 h después de validar): ¿algún campo de la edición ha cambiado en Amazon desde el «antes» guardado al validar? PURO */
export function camposPisadosDesdeValidar(viva: TextosFicha, antes: TextosFicha, despues: TextosFicha, campos: readonly CampoFicha[]): CampoFicha[] {
  return campos.filter((c) => {
    const vivo = valorDe(viva, c)
    return vivo !== valorDe(antes, c) && vivo !== valorDe(despues, c)
  })
}

/* ------------------------------------------------------------------ */
/* El atributo de los Item Highlights                                   */
/* ------------------------------------------------------------------ */

/**
 * LOS NOMBRES POSIBLES DEL ATRIBUTO. En la Listings API los Item Highlights se llaman `title_differentiation` (los «títulos modulares» de Amazon: item_name +
 * title_differentiation; doc «Submit modular titles»). Hasta el 30 nov 2026 aquí solo se buscaban nombres con «highlight», así que nunca se leían ni se mandaban.
 * Se mira en la definición del tipo (getDefinitionsProductType → propertyGroups[*].propertyNames) cuál de estos tiene. Si no tiene ninguno, se avisa y no se manda.
 */
export const CANDIDATOS_HIGHLIGHTS = ['title_differentiation', 'item_highlights', 'item_highlight', 'product_highlights', 'highlights'] as const

/** De los atributos que admite el tipo de producto, el de los Item Highlights (o null si no lo tiene) */
export function atributoDeHighlights(propiedades: Iterable<string>): string | null {
  const todas = [...propiedades]
  const set = new Set(todas)
  for (const c of CANDIDATOS_HIGHLIGHTS) if (set.has(c)) return c
  return todas.find((p) => /highlight/i.test(p)) ?? null
}

type ValorDeAtributo = { value?: unknown; marketplace_id?: string; language_tag?: string }

/** Los valores de un atributo que son de este marketplace (o, si ninguno dice cuál, todos) */
function delMercado(atributos: Record<string, unknown> | undefined, clave: string, marketplaceId: string): ValorDeAtributo[] {
  const lista = (atributos?.[clave] ?? []) as ValorDeAtributo[]
  if (!Array.isArray(lista)) return []
  const del = lista.filter((v) => v && (!v.marketplace_id || v.marketplace_id === marketplaceId))
  return del.length > 0 ? del : lista.filter(Boolean)
}

/**
 * Los valores de texto de un atributo de un listing, de este marketplace (o, si ninguno dice cuál, todos). Con `languageTag`, solo los de ese idioma (y
 * los que no dicen idioma): en Bélgica o Canadá una ficha trae los dos idiomas y mezclarlos daba 6 viñetas y un título en neerlandés.
 */
export function valoresDeAtributo(atributos: Record<string, unknown> | undefined, clave: string, marketplaceId: string, languageTag?: string | null): string[] {
  const lista = delMercado(atributos, clave, marketplaceId)
  const delIdioma = languageTag ? lista.filter((v) => !v.language_tag || v.language_tag === languageTag) : lista
  return delIdioma.map((v) => (typeof v.value === 'string' ? v.value.trim() : '')).filter(Boolean)
}

/** Los idiomas (language_tag) en que viene un atributo en este marketplace, en el orden en que llegan */
export function idiomasDeAtributo(atributos: Record<string, unknown> | undefined, clave: string, marketplaceId: string): string[] {
  return [...new Set(delMercado(atributos, clave, marketplaceId).map((v) => v.language_tag).filter((x): x is string => typeof x === 'string' && x.length > 0))]
}

/** Los Item Highlights de un listing leído: con el atributo conocido, o buscando entre los nombres posibles (del idioma pedido, si se dice) */
export function highlightsDeAtributos(atributos: Record<string, unknown> | undefined, marketplaceId: string, atributo?: string | null, languageTag?: string | null): string | null {
  const clave = atributo ?? atributoDeHighlights(Object.keys(atributos ?? {}))
  if (!clave) return null
  const v = valoresDeAtributo(atributos, clave, marketplaceId, languageTag)
  return v.length > 0 ? v.join(' ') : null
}

/* ------------------------------------------------------------------ */
/* El PATCH                                                            */
/* ------------------------------------------------------------------ */

export interface OperacionDeFicha {
  op: 'replace'
  path: string
  value: Array<{ value: string; language_tag: string; marketplace_id: string }>
}

const RUTA: Record<Exclude<CampoFicha, 'highlights'>, string> = {
  titulo: '/attributes/item_name',
  bullets: '/attributes/bullet_point',
  descripcion: '/attributes/product_description',
  backend: '/attributes/generic_keyword',
}

/**
 * El PATCH de los campos pedidos, en ESTE marketplace y con el idioma de la ficha. `replace` es un valor absoluto: mandarlo dos veces deja lo mismo.
 *   · Viñetas: se manda la lista entera (Amazon sustituye todas las del marketplace), sin vacías.
 *   · Backend vacío: no se manda (no se borra el que hubiera sin querer).
 *   · Highlights: solo con atributo conocido; si no, aviso.
 */
export function planDePatch(t: TextosFicha, campos: readonly CampoFicha[], o: { marketplaceId: string; languageTag: string; atributoHighlights: string | null }): { patches: OperacionDeFicha[]; avisos: string[]; enviados: CampoFicha[] } {
  const v = (value: string) => ({ value, language_tag: o.languageTag, marketplace_id: o.marketplaceId })
  const patches: OperacionDeFicha[] = []
  const avisos: string[] = []
  const enviados: CampoFicha[] = []
  for (const c of CAMPOS_FICHA) {
    if (!campos.includes(c)) continue
    if (c === 'highlights') {
      const h = normalizarTexto(t.highlights)
      if (!h) continue
      if (!o.atributoHighlights) {
        avisos.push('Este tipo de producto no tiene el atributo de Item Highlights en Amazon: no se han mandado. Pégalos a mano en Seller Central si la ficha los admite.')
        continue
      }
      patches.push({ op: 'replace', path: `/attributes/${o.atributoHighlights}`, value: [v(h)] })
      enviados.push(c)
      continue
    }
    if (c === 'bullets') {
      const lista = t.bullets.map(normalizarTexto).filter(Boolean)
      if (lista.length === 0) continue
      // Nunca se recorta en silencio (se perderían las que sobran): bloqueosDeEdicion ya lo impide; esto es la última red
      if (lista.length > MAX_VINETAS) {
        avisos.push(`Hay ${lista.length} viñetas y el ERP trabaja con ${MAX_VINETAS}: no se han mandado. Quita a mano las que sobren.`)
        continue
      }
      patches.push({ op: 'replace', path: RUTA.bullets, value: lista.map(v) })
      enviados.push(c)
      continue
    }
    const texto = c === 'descripcion' ? (t.descripcion ?? '').trim() : normalizarTexto(t[c])
    if (!texto) continue
    patches.push({ op: 'replace', path: RUTA[c], value: [v(texto)] })
    enviados.push(c)
  }
  return { patches, avisos, enviados }
}

/* ------------------------------------------------------------------ */
/* La verificación                                                     */
/* ------------------------------------------------------------------ */

export type EstadoVerificado = 'aplicada' | 'no_aplicada' | 'parcial' | 'pendiente'
export type ComparacionDeCampo = 'igual' | 'distinto' | 'sin_leer'

/** Tras cuánto se da por perdida una edición que todavía no se ve en la ficha (Amazon suele tardar minutos; con imágenes o revisiones, horas) */
export const HORAS_PARA_DAR_POR_NO_APLICADA = 24
/** Antes de esto no se juzga: Amazon procesa el envío en unos minutos */
export const MINUTOS_ANTES_DE_VERIFICAR = 5

/**
 * ¿Lo que se lee ahora es lo que se mandó? Campo a campo, con los espacios normalizados (y las viñetas en orden). Un campo que la lectura no trae (los
 * highlights de un tipo sin atributo legible) queda «sin_leer» y no cuenta.
 *   · todos iguales                 → aplicada
 *   · alguno igual y alguno distinto → parcial (si ya pasó el plazo) o pendiente
 *   · ninguno igual                  → no_aplicada (si ya pasó el plazo) o pendiente
 */
export function verificarEdicion(enviado: TextosFicha, leido: Partial<TextosFicha>, campos: readonly CampoFicha[], horasDesdeEnvio: number): { estado: EstadoVerificado; campos: Partial<Record<CampoFicha, ComparacionDeCampo>> } {
  const res: Partial<Record<CampoFicha, ComparacionDeCampo>> = {}
  for (const c of campos) {
    const l = leido[c]
    if (l === undefined || l === null) {
      res[c] = 'sin_leer'
      continue
    }
    res[c] = valorDe(enviado, c) === valorDe({ titulo: '', bullets: [], backend: '', ...leido } as TextosFicha, c) ? 'igual' : 'distinto'
  }
  const juzgados = Object.values(res).filter((x) => x !== 'sin_leer')
  const iguales = juzgados.filter((x) => x === 'igual').length
  const plazo = horasDesdeEnvio >= HORAS_PARA_DAR_POR_NO_APLICADA
  // Nada se ha podido leer (Amazon no devuelve el SKU): no se puede decir que haya quedado. Pasado el plazo, no aplicada (antes salía «aplicada»)
  if (juzgados.length === 0) return { estado: plazo ? 'no_aplicada' : 'pendiente', campos: res }
  if (iguales === juzgados.length) return { estado: 'aplicada', campos: res }
  if (!plazo) return { estado: 'pendiente', campos: res }
  return { estado: iguales > 0 ? 'parcial' : 'no_aplicada', campos: res }
}

/** Qué decir de una edición verificada que no ha quedado: lo más probable, sin inventar */
export function explicacionDeNoAplicada(estado: EstadoVerificado, campos: Partial<Record<CampoFicha, ComparacionDeCampo>>): string | null {
  if (estado !== 'no_aplicada' && estado !== 'parcial') return null
  const distintos = (Object.entries(campos) as Array<[CampoFicha, ComparacionDeCampo]>).filter(([, v]) => v === 'distinto').map(([k]) => NOMBRE_DE_CAMPO[k].toLowerCase())
  if (distintos.length === 0) return 'En 24 horas no se ha podido releer la ficha (Amazon no devuelve el SKU en esta cuenta y país): no se puede confirmar que el cambio haya quedado. Revísalo en Seller Central.'
  return `Amazon aceptó el envío pero en la ficha no está ${distintos.join(', ')}: suele ser porque otro contribuidor (o el fabricante) tiene prioridad sobre ese campo, o porque Amazon lo ha reescrito. Revísalo en Seller Central (Gestionar inventario → Editar → «Ver contribución»).`
}

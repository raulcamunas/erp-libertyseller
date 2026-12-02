/**
 * IMÁGENES DE LISTING · LOS IDIOMAS. PURO (se prueba en idiomas.prueba.ts).
 * ========================================================================
 * Las fotos y las escenas de la IA no llevan texto: otro idioma es solo otra capa de textos sobre el MISMO plan. Cada idioma se guarda por ruta
 * («foto2.beneficios.0.titulo», «marca.sello.linea1») en `textos-<idioma>.json`:
 *   textos  — los que se ven en las imágenes (la traducción, con los retoques del equipo)
 *   ia      — los que escribió la IA al traducir (para volver a ellos)
 *   origen  — el español del que sale cada uno: si el español cambia después, ese texto queda PENDIENTE y se traduce solo él
 * Iconos, fotos, cajas, escenas, composición y diseño son siempre los del español: si se cambian en otro idioma, cambian en todos.
 */
import type { Plan } from './tipos'

export type Idioma = 'fr' | 'it' | 'de' | 'en'
export type IdiomaOEs = 'es' | Idioma

export interface DatosDeIdioma {
  id: Idioma
  nombre: string
  codigo: string
  /** Para las frases: «al francés», «en francés» */
  lengua: string
  mercado: string
  /** Los marketplaces cuyas búsquedas reales (Brand Analytics) se usan al traducir */
  marketplaces: string[]
  /** Lo propio de ese idioma que se le pide a la IA */
  notas: string
}

export const IDIOMAS: readonly DatosDeIdioma[] = [
  {
    id: 'fr', nombre: 'Francés', codigo: 'FR', lengua: 'francés', mercado: 'Amazon.fr', marketplaces: ['A13V1IB3VIYZZH'],
    notas: 'Francés de Francia, tratando al comprador de vous. Tipografía francesa: espacio antes de «:», «;», «!» y «?», y comillas « ».',
  },
  {
    id: 'it', nombre: 'Italiano', codigo: 'IT', lengua: 'italiano', mercado: 'Amazon.it', marketplaces: ['APJ6JRA9NG5V4'],
    notas: 'Italiano estándar y cercano, tuteando al comprador como el original.',
  },
  {
    id: 'de', nombre: 'Alemán', codigo: 'DE', lengua: 'alemán', mercado: 'Amazon.de', marketplaces: ['A1PA6795UKMFR9'],
    notas: 'Alemán de Alemania. Trata al comprador de Sie (lo habitual en Amazon.de) o, mejor aún, usa frases sin pronombre. Sustantivos con mayúscula. ' +
      'El alemán alarga: busca la palabra compuesta o la forma corta y natural para que quepa en el mismo hueco.',
  },
  {
    id: 'en', nombre: 'Inglés', codigo: 'EN', lengua: 'inglés', mercado: 'Amazon.com (EE. UU.) y Amazon.co.uk (Reino Unido)', marketplaces: ['ATVPDKIKX0DER', 'A1F83G8C2ARO7P'],
    notas: 'Inglés neutro que valga IGUAL en EE. UU. y en Reino Unido: elige palabras que se usan en los dos países (nada de flat/apartment, ' +
      'cooker/stove, trousers/pants, holiday/vacation…) y, si una palabra se escribe distinto (colour/color, -ise/-ize), busca otra que no cambie ' +
      'o usa la forma de EE. UU. Las medidas, como en el original.',
  },
]

export const esIdioma = (x: unknown): x is Idioma => IDIOMAS.some((i) => i.id === x)
export const datosDeIdioma = (id: Idioma): DatosDeIdioma => IDIOMAS.find((i) => i.id === id)!

export interface TextosDeIdioma {
  textos: Record<string, string>
  ia: Record<string, string>
  origen: Record<string, string>
}

export const textosVacios = (): TextosDeIdioma => ({ textos: {}, ia: {}, origen: {} })

export interface EstadoDeTraduccion {
  estado: 'generando' | 'lista' | 'error'
  inicio: string
  fin?: string
  error?: string
  /** Dólares gastados en este idioma (todas sus traducciones) */
  coste: number
}

/** Los rótulos fijos de las plantillas (lo que no sale del plan) */
export const ROTULOS: Record<IdiomaOEs, { recibes: string; esencial: string }> = {
  es: { recibes: 'Lo que recibes', esencial: 'Lo esencial' },
  fr: { recibes: 'Ce que vous recevez', esencial: 'L’essentiel' },
  it: { recibes: 'Cosa ricevi', esencial: 'L’essenziale' },
  de: { recibes: 'Lieferumfang', esencial: 'Das Wichtigste' },
  en: { recibes: 'What’s in the box', esencial: 'Key facts' },
}

const SECCIONES = /^(foto[2-7]|aplus[1-4])$/
const NO_SON_TEXTO = new Set(['foto', 'caja', 'icono', 'texto_arriba'])

/** Si una ruta es de un texto que se ve en las imágenes (y se traduce) */
export function esRutaDeTexto(ruta: string): boolean {
  const partes = ruta.split('.')
  if (partes.length < 2 || partes.some((p) => !p || p === '__proto__' || p === 'constructor' || p === 'prototype')) return false
  const ultima = partes[partes.length - 1]
  if (NO_SON_TEXTO.has(ultima) || ultima.endsWith('_en')) return false
  if (partes[0] === 'marca') return partes[1] === 'sello' && partes.length === 3
  return SECCIONES.test(partes[0])
}

/** Todos los textos que se ven en las imágenes, con su ruta, en el orden del plan (los vacíos no) */
export function textosTraducibles(plan: Plan): Array<[string, string]> {
  const salida: Array<[string, string]> = []
  const recorrer = (v: unknown, ruta: string) => {
    if (typeof v === 'string') {
      if (v.trim()) salida.push([ruta, v])
    } else if (Array.isArray(v)) {
      v.forEach((x, i) => recorrer(x, `${ruta}.${i}`))
    } else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) if (!NO_SON_TEXTO.has(k) && !k.endsWith('_en')) recorrer(x, `${ruta}.${k}`)
    }
  }
  for (const [k, v] of Object.entries(plan)) if (SECCIONES.test(k)) recorrer(v, k)
  if (plan.marca?.sello) recorrer(plan.marca.sello, 'marca.sello')
  return salida
}

/** El plan con los textos de un idioma puestos encima (lo que no está traducido se queda en español). No crea rutas nuevas. */
export function aplicarTextos(plan: Plan, textos: Record<string, string>): Plan {
  const copia = JSON.parse(JSON.stringify(plan)) as Plan
  for (const [ruta, texto] of Object.entries(textos)) {
    if (typeof texto !== 'string' || !esRutaDeTexto(ruta)) continue
    const partes = ruta.split('.')
    let o: unknown = copia
    for (const p of partes.slice(0, -1)) o = o && typeof o === 'object' ? (o as Record<string, unknown>)[p] : undefined
    const ultima = partes[partes.length - 1]
    if (o && typeof o === 'object' && typeof (o as Record<string, unknown>)[ultima] === 'string') (o as Record<string, unknown>)[ultima] = texto
  }
  return copia
}

/** Las rutas que faltan por traducir: sin traducción, o su español ha cambiado desde que se tradujo */
export function pendientes(plan: Plan, t: TextosDeIdioma | null | undefined): string[] {
  return textosTraducibles(plan).filter(([ruta, es]) => !t || typeof t.textos[ruta] !== 'string' || t.origen[ruta] !== es).map(([ruta]) => ruta)
}

/**
 * Lo que se ha cambiado en el editor mirando otro idioma, separado: los textos cambiados van a ese idioma (y cuentan como al día con el español
 * de ahora, porque los ha escrito una persona viéndolo) y lo que no es texto (la foto del producto, un icono…) va al español, que es de todos.
 */
export function separarEdicion(planEs: Plan, editado: Plan, t: TextosDeIdioma): { planEs: Plan; t: TextosDeIdioma; cambiados: string[]; cambioEs: boolean } {
  const es = Object.fromEntries(textosTraducibles(planEs))
  const antes = Object.fromEntries(textosTraducibles(aplicarTextos(planEs, t.textos)))
  const textos = { ...t.textos }
  const origen = { ...t.origen }
  const cambiados: string[] = []
  const ahora = textosTraducibles(editado)
  for (const [ruta, texto] of ahora) {
    if (antes[ruta] === texto) continue
    textos[ruta] = texto
    if (es[ruta] !== undefined) origen[ruta] = es[ruta]
    cambiados.push(ruta)
  }
  // Un texto borrado del todo también es un cambio
  const siguen = new Set(ahora.map(([r]) => r))
  for (const ruta of Object.keys(antes)) {
    if (siguen.has(ruta)) continue
    textos[ruta] = ''
    if (es[ruta] !== undefined) origen[ruta] = es[ruta]
    cambiados.push(ruta)
  }
  const estructura = aplicarTextos(editado, es)
  const cambioEs = JSON.stringify(estructura) !== JSON.stringify(planEs)
  return { planEs: cambioEs ? estructura : planEs, t: { ...t, textos, origen }, cambiados, cambioEs }
}

/** Si una traducción se ha ido de largo y no va a caber en el hueco del español */
export const demasiadoLargo = (es: string, traducido: string) => traducido.length > Math.max(es.length * 1.3, es.length + 10)

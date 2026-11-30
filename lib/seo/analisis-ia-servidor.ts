import { createHash } from 'node:crypto'
import OpenAI from 'openai'
import { createServiceClient } from '@/lib/supabase/service'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { parametrosDeIa } from '@/lib/ia/modelo'
import { consultasGuardadas, fichasGuardadas } from './datos'
import { claveDeBusqueda } from './embudo'
import { claveDeMarca, marcaDelTitulo } from './marcas'
import { anadirMarcasDeIa, marcasParaDiagnostico, marcasPropias } from './marcas-servidor'
import { IDIOMA_DE_MARKETPLACE } from './propuesta'
import {
  esAjena,
  esVacia,
  instruccionesDeAnalisis,
  instruccionesDePalabras,
  limpiarBusquedas,
  limpiarPalabras,
  mensajeDeAnalisis,
  nombresAjenos,
  palabrasConPosicion,
  type AnalisisDeProducto,
  type BusquedaAnalizada,
  type PalabraAnalizada,
} from './analisis-ia'

/**
 * SEO · EL ANÁLISIS CON IA DE UN PRODUCTO (migración 370). SOLO SERVIDOR. Ver lib/seo/analisis-ia.ts.
 *
 *   · `analizarProducto`: una llamada a la IA con la ficha y hasta 150 búsquedas del producto (las de más compras). Se guarda y no se repite mientras no cambie lo
 *     que vio (búsquedas o título) o pasen 21 días. Lo que encuentra se pasa a la cuenta para que TODO SEO lo use: las búsquedas de otro producto o de otra marca
 *     se descartan para ESTE producto (en su ficha y en su propuesta con IA) y los nombres ajenos entran en las marcas de la competencia (origen 'ia').
 *   · `revisarPalabras`: las palabras nuevas que se escriben en el editor y la IA no ha visto; se añaden al léxico guardado.
 * Coste: ~0,002 $ por producto y análisis; ~0,0003 $ por tanda de palabras nuevas (modelo de lib/ia/modelo.ts, esfuerzo bajo).
 */

type Cuenta = { connectionId: string; marketplaceId: string }

export class FaltaMigracion370 extends Error {
  constructor() {
    super('Falta lanzar la migración 370 en Supabase para guardar el análisis con IA de cada producto.')
  }
}

const MAX_BUSQUEDAS = 150
const MAX_PALABRAS = 400
const VIGENCIA_DIAS = 21

interface Fila {
  asin: string
  huella: string
  busquedas: BusquedaAnalizada[]
  palabras: Record<string, PalabraAnalizada>
  modelo: string | null
  updated_at: string
}

const deFila = (f: Fila): AnalisisDeProducto => ({ asin: f.asin, busquedas: f.busquedas ?? [], palabras: f.palabras ?? {}, huella: f.huella, modelo: f.modelo, hechoAt: f.updated_at })

/** El análisis guardado de un producto. null si no hay (o falta la migración: `disponible` lo dice) */
export async function analisisGuardado(c: Cuenta, asin: string): Promise<{ analisis: AnalisisDeProducto | null; disponible: boolean }> {
  const { data, error } = await createServiceClient().from('seo_analisis_ia').select('asin, huella, busquedas, palabras, modelo, updated_at').eq('connection_id', c.connectionId).eq('marketplace_id', c.marketplaceId).eq('asin', asin).maybeSingle()
  if (error) {
    if (isMissingSchema(error)) return { analisis: null, disponible: false }
    throw error
  }
  return { analisis: data ? deFila(data as Fila) : null, disponible: true }
}

/**
 * Las búsquedas que el análisis con IA GUARDADO de cada producto da por ajenas (de otro producto o de otra marca), de toda la cuenta y país. Para que la nota de
 * las tarjetas y del selector sea la misma que la del editor (Raúl, 30 nov 2026: jamón de Montevalle 59 en la tarjeta y 80 en el editor, porque la tarjeta
 * contaba «jamón york», «pavo» o «bacon» como búsquedas del producto). Solo LEE: no pide análisis nuevos. Sin la migración 370, nada.
 */
export async function ajenasGuardadasDeLaCuenta(c: Cuenta): Promise<Record<string, string[]>> {
  const { data, error } = await createServiceClient().from('seo_analisis_ia').select('asin, busquedas').eq('connection_id', c.connectionId).eq('marketplace_id', c.marketplaceId).limit(2000)
  if (error) {
    if (isMissingSchema(error)) return {}
    throw error
  }
  const salida: Record<string, string[]> = {}
  for (const f of (data ?? []) as Array<{ asin: string; busquedas: unknown }>) {
    const lista = Array.isArray(f.busquedas) ? (f.busquedas as Array<{ q?: unknown; tipo?: unknown }>) : []
    const ajenas = lista.filter((b) => typeof b.q === 'string' && esAjena(b.tipo as Parameters<typeof esAjena>[0])).map((b) => b.q as string)
    if (ajenas.length > 0) salida[f.asin] = ajenas
  }
  return salida
}

/** Lo que ve la IA de un producto (para la huella y para la llamada) */
async function entradaDe(c: Cuenta, asin: string) {
  const [fichas, mes, semana, marcas, propias] = await Promise.all([fichasGuardadas(c.connectionId, c.marketplaceId), consultasGuardadas(c.connectionId, c.marketplaceId, 'MONTH'), consultasGuardadas(c.connectionId, c.marketplaceId, 'WEEK'), marcasParaDiagnostico(c).catch(() => []), marcasPropias(c).catch(() => [] as string[])])
  const ficha = fichas.find((f) => f.asin === asin)
  if (!ficha || !ficha.titulo) throw new Error('Todavía no se ha leído la ficha de este producto: sin ella la IA no sabe qué es.')
  // Las del mes y las de la semana juntas (la misma búsqueda una vez, con sus compras más altas): así no se queda fuera ninguna que se enseñe
  const porClave = new Map<string, { q: string; compras: number | null; volumen: number | null }>()
  for (const x of [...mes, ...semana].filter((x) => x.asin === asin)) {
    const k = claveDeBusqueda(x.consulta)
    const ya = porClave.get(k)
    if (!ya || (x.comprasTotal ?? 0) > (ya.compras ?? 0)) porClave.set(k, { q: x.consulta, compras: x.comprasTotal ?? null, volumen: x.volumen ?? null })
  }
  const busquedas = [...porClave.values()].sort((a, b) => (b.compras ?? 0) - (a.compras ?? 0) || (b.volumen ?? 0) - (a.volumen ?? 0)).slice(0, MAX_BUSQUEDAS)
  const textos = [ficha.titulo, ficha.highlights ?? '', ...ficha.bullets, ficha.backend ?? '', ...busquedas.map((b) => b.q)]
  const palabras = new Map<string, string>()
  for (const t of textos)
    for (const p of palabrasConPosicion(t)) {
      if (esVacia(p.clave) || palabras.has(p.clave)) continue
      palabras.set(p.clave, p.palabra.toLowerCase())
      if (palabras.size >= MAX_PALABRAS) break
    }
  const huella = createHash('sha1').update(JSON.stringify({ t: ficha.titulo, b: busquedas.map((b) => claveDeBusqueda(b.q)).sort() })).digest('hex').slice(0, 20)
  return { ficha, busquedas, palabras: [...palabras.values()], huella, marcas: marcas.map((m) => m.texto), propias }
}

/**
 * Analiza un producto con la IA (o devuelve el análisis guardado si sigue valiendo y no se fuerza). Lanza si falta la migración 370, la IA o la ficha.
 */
export async function analizarProducto(c: Cuenta, asin: string, opciones: { forzar?: boolean } = {}): Promise<{ analisis: AnalisisDeProducto; nuevo: boolean }> {
  const guardado = await analisisGuardado(c, asin)
  if (!guardado.disponible) throw new FaltaMigracion370()
  const entrada = await entradaDe(c, asin)
  const a = guardado.analisis
  if (!opciones.forzar && a && a.huella === entrada.huella && Date.now() - Date.parse(a.hechoAt) < VIGENCIA_DIAS * 86_400_000) return { analisis: a, nuevo: false }

  const clave = process.env.OPENAI_API_KEY?.trim()
  if (!clave) throw new Error('La IA no está configurada en el servidor (falta OPENAI_API_KEY).')
  const idioma = IDIOMA_DE_MARKETPLACE[c.marketplaceId]?.nombre ?? 'el idioma del marketplace'
  const marca = marcaDelTitulo(entrada.ficha.titulo)
  const params = parametrosDeIa({ maxSalida: 16000, esfuerzo: 'low' })
  const r = await new OpenAI({ apiKey: clave, maxRetries: 1 }).chat.completions.create({
    ...params,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: instruccionesDeAnalisis(idioma) },
      { role: 'user', content: mensajeDeAnalisis({ marca, marcasDelCliente: entrada.propias, ficha: { titulo: entrada.ficha.titulo, highlights: entrada.ficha.highlights ?? null, bullets: entrada.ficha.bullets, backend: entrada.ficha.backend ?? null }, busquedas: entrada.busquedas, palabras: entrada.palabras, marcasConocidas: entrada.marcas }) },
    ],
  })
  let crudo: { b?: unknown; p?: unknown } = {}
  try {
    crudo = JSON.parse(r.choices[0]?.message?.content ?? '{}')
  } catch {
    throw new Error('La IA ha contestado algo que no es el análisis. Vuelve a intentarlo.')
  }
  const busquedas = limpiarBusquedas(crudo.b, entrada.busquedas.map((b) => b.q))
  // Lo que ya sabía de palabras sueltas escritas en el editor se conserva; lo nuevo manda
  const palabras = { ...(a?.palabras ?? {}), ...limpiarPalabras(crudo.p) }
  // Las palabras de las marcas del cliente nunca son rojas (Creative Live Games: «creative», «live»)
  const deLasPropias = new Set([marca ?? '', ...entrada.propias].flatMap((m) => claveDeMarca(m).split(' ')).filter(Boolean))
  for (const k of Object.keys(palabras)) if (deLasPropias.has(k) && palabras[k].nivel === 'rojo') palabras[k] = { nivel: 'neutro', motivo: 'Es de la marca del vendedor' }

  const ahora = new Date().toISOString()
  const { error } = await createServiceClient().from('seo_analisis_ia').upsert({ connection_id: c.connectionId, marketplace_id: c.marketplaceId, asin, huella: entrada.huella, busquedas, palabras, modelo: params.model, updated_at: ahora }, { onConflict: 'connection_id,marketplace_id,asin' })
  if (error) {
    if (isMissingSchema(error)) throw new FaltaMigracion370()
    throw error
  }
  await pasarALaCuenta(c, asin, busquedas).catch((e) => console.error('SEO análisis IA: pasar a la cuenta:', e instanceof Error ? e.message : e))
  return { analisis: { asin, busquedas, palabras, huella: entrada.huella, modelo: params.model, hechoAt: ahora }, nuevo: true }
}

/**
 * Lo que ha visto la IA, para toda la cuenta: SOLO los nombres de marcas y productos de otros, a las marcas de la competencia (origen 'ia'; una desactivada a mano
 * no vuelve, y el diagnóstico ya no cuenta una marca que esté en la propia ficha del producto). Las búsquedas ajenas NO se pasan a la cuenta: «harry potter
 * juego de mesa» es ajena para Nippon pero es la del Trivial de Harry Potter de la misma cuenta. Valen solo para este producto (las lee la pantalla de su ficha
 * y la propuesta con IA).
 */
async function pasarALaCuenta(c: Cuenta, _asin: string, busquedas: readonly BusquedaAnalizada[]): Promise<void> {
  await anadirMarcasDeIa(c, nombresAjenos(busquedas))
}

/** Las palabras nuevas que se escriben en el editor (hasta 60 por tanda): se clasifican y se añaden al léxico guardado */
export async function revisarPalabras(c: Cuenta, asin: string, palabras: readonly string[]): Promise<Record<string, PalabraAnalizada>> {
  const guardado = await analisisGuardado(c, asin)
  if (!guardado.disponible) throw new FaltaMigracion370()
  const lista = [...new Set(palabras.map((p) => String(p).trim().toLowerCase()).filter((p) => p && p.length <= 40))].slice(0, 60)
  if (lista.length === 0) return {}
  const clave = process.env.OPENAI_API_KEY?.trim()
  if (!clave) throw new Error('La IA no está configurada en el servidor (falta OPENAI_API_KEY).')
  const fichas = await fichasGuardadas(c.connectionId, c.marketplaceId)
  const ficha = fichas.find((f) => f.asin === asin)
  if (!ficha || !ficha.titulo) throw new Error('Todavía no se ha leído la ficha de este producto.')
  const idioma = IDIOMA_DE_MARKETPLACE[c.marketplaceId]?.nombre ?? 'el idioma del marketplace'
  const params = parametrosDeIa({ maxSalida: 4000, esfuerzo: 'low' })
  const r = await new OpenAI({ apiKey: clave, maxRetries: 1 }).chat.completions.create({
    ...params,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: instruccionesDePalabras(idioma) },
      { role: 'user', content: JSON.stringify({ marcaPropia: marcaDelTitulo(ficha.titulo), ficha: { titulo: ficha.titulo, viñetas: ficha.bullets.slice(0, 5).map((b) => b.slice(0, 250)) }, palabras: lista }) },
    ],
  })
  let nuevas: Record<string, PalabraAnalizada> = {}
  try {
    nuevas = limpiarPalabras((JSON.parse(r.choices[0]?.message?.content ?? '{}') as { p?: unknown }).p)
  } catch {
    return {}
  }
  if (guardado.analisis) {
    const { error } = await createServiceClient()
      .from('seo_analisis_ia')
      .update({ palabras: { ...guardado.analisis.palabras, ...nuevas } })
      .eq('connection_id', c.connectionId)
      .eq('marketplace_id', c.marketplaceId)
      .eq('asin', asin)
    if (error && !isMissingSchema(error)) throw error
  }
  return nuevas
}

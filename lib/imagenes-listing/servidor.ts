/**
 * IMÁGENES DE LISTING · EL SERVIDOR: Storage, la IA (plan, escenas, revisión) y los trabajos en segundo plano. SOLO SERVIDOR.
 * ========================================================================================================================
 * Sin migración: todo vive en el bucket privado `imagenes-listing` (se crea solo la primera vez), un proyecto por carpeta:
 *
 *   proyectos/<id>/proyecto.json          el proyecto (nombre, marca, notas, banco de fotos, diseño del editor, estado del plan)
 *   proyectos/<id>/plan.json              el plan con los cambios del editor   ·   plan-ia.json   el plan tal como lo escribió la IA
 *   proyectos/<id>/fotos/<f>.jpg          cada foto optimizada, y <f>-recorte.webp|png sin el fondo blanco (lo hace el navegador al subirla)
 *   proyectos/<id>/escenas/<clave>.json   el estado de cada escena (intentos, notas del revisor, la elegida, el coste)
 *   proyectos/<id>/escenas/<clave>/<n>.jpg los intentos (pasos: también <n>-1/2/3.jpg, las tres viñetas)
 *   proyectos/<id>/textos-<idioma>.json   los textos en francés, italiano, alemán o inglés (por ruta; ver idiomas.ts)
 *
 * Generar un plan o una escena tarda de 30 s a 4 min: la ruta lo lanza en segundo plano (el servidor de Node sigue con él después de contestar) y
 * la pantalla pregunta cada pocos segundos. Si el servidor se reinicia a medias (un despliegue), el estado se queda en «generando» con su hora y a
 * los 12 minutos se da por caído y se puede relanzar.
 *
 * El motor es el probado fuera del ERP el 1 dic 2026 (castañuelas, bombo, chaira, fuet) con todo lo aprendido (ver la memoria del proyecto).
 */
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { createServiceClient } from '@/lib/supabase/service'
import { precioDe } from '@/lib/ia/precios'
import { MANUAL_DE_IMAGENES } from './manual'
import { controlarTextos } from './control'
import { datosDeIdioma, demasiadoLargo, esRutaDeTexto, pendientes, textosTraducibles, textosVacios, type EstadoDeTraduccion, type Idioma, type TextosDeIdioma } from './idiomas'
import { COMPARATIVAS, DETALLES, ESCENAS_ESTILO, FONDOS, FRANJAS, ICONOS_ESTILO, PAREJAS, PASOS, TARJETAS, TITULARES, completarDiseno, disenoInicial } from './estilos'
import {
  ESQUEMA_MANOS, ESQUEMA_PLAN, ESQUEMA_REVISION, ESQUEMA_TEXTO_IMPRESO, ESQUEMA_TRADUCCION, INSTRUCCIONES_CORRECCION, INSTRUCCIONES_MANOS, INSTRUCCIONES_PLAN,
  INSTRUCCIONES_REVISION, INSTRUCCIONES_TEXTO_IMPRESO, INSTRUCCIONES_TEXTOS_DE_IMAGEN, MANOS, SIN_TEXTO, instruccionesDeAcortar, instruccionesDeTraduccion,
} from './plan'
import { cortesDeTriptico, mascaraDeFondo, recortarFoto } from './recorte'
import type { ClaveDeEscena, Diseno, EstadoDeEscena, FotoDelBanco, IdImagen, IntentoDeEscena, KitDeMarca, Plan, Proyecto, ProyectoCompleto, ResumenDeProyecto } from './tipos'

export const BUCKET = 'imagenes-listing'
const MODELO_PLAN = 'gpt-6-sol'
const MODELO_JUEZ = 'gpt-6-sol'
const MODELO_JUEZ_GENERAL = 'gpt-6-luna'
const MODELO_ESCENAS = 'gpt-image-2.6-flare'
/** La «alternativa barata» genérica de la comparativa. Era gpt-image-1-mini, que OpenAI quitó (10 dic 2026: «does not exist»).
 *  gpt-image-2 en calidad baja: 196 tokens de salida ≈ 0,006 $ por imagen (2.6-flare en baja: 824 ≈ 0,025 $) */
const MODELO_BARATO = 'gpt-image-2'
const CALIDAD_BARATA = 'low' as const
/** $ por millón de tokens: texto de entrada, imagen de entrada, imagen de salida (de webs de terceros, dic 2026: la factura de verdad es la de OpenAI) */
const PRECIO_IMAGEN: Record<string, [number, number, number]> = { [MODELO_BARATO]: [5, 8, 30], [MODELO_ESCENAS]: [5, 8, 30] }
/** Un trabajo «generando» desde hace más de esto se da por muerto (el servidor se reinició) */
const CADUCIDAD_MS = 12 * 60_000
const VALIDEZ_ENLACE_S = 12 * 3600

const db = () => createServiceClient()
type Db = ReturnType<typeof db>
const carpeta = (id: string) => `proyectos/${id}`
const ahora = () => new Date().toISOString()

/* ======================================================================================================================= STORAGE */
let bucketListo = false
async function asegurarBucket(s: Db) {
  if (bucketListo) return
  const { data } = await s.storage.getBucket(BUCKET)
  if (!data) {
    const { error } = await s.storage.createBucket(BUCKET, { public: false, fileSizeLimit: '40MB' })
    if (error && !/exist/i.test(error.message)) throw new Error(`No se ha podido crear el almacén de imágenes: ${error.message}`)
  }
  bucketListo = true
}

async function leerJson<T>(s: Db, ruta: string): Promise<T | null> {
  // Con «?t=» para saltarse la caché de Storage (lección de analisis-keepa/almacen.ts: sin él se leía la versión anterior)
  const { data, error } = await s.storage.from(BUCKET).download(`${ruta}?t=${Date.now()}`)
  if (error || !data) return null
  try {
    return JSON.parse(await data.text()) as T
  } catch {
    return null
  }
}

async function escribirJson(s: Db, ruta: string, datos: unknown) {
  const { error } = await s.storage.from(BUCKET).upload(ruta, new Blob([JSON.stringify(datos)], { type: 'application/json' }), { upsert: true, contentType: 'application/json' })
  if (error) throw new Error(`No se ha podido guardar ${ruta}: ${error.message}`)
}

export async function subir(ruta: string, datos: Buffer | Uint8Array, tipo: string) {
  const s = db()
  await asegurarBucket(s)
  const { error } = await s.storage.from(BUCKET).upload(ruta, datos, { upsert: true, contentType: tipo })
  if (error) throw new Error(`No se ha podido subir ${ruta}: ${error.message}`)
}

async function descargar(s: Db, ruta: string): Promise<Buffer> {
  const { data, error } = await s.storage.from(BUCKET).download(ruta)
  if (error || !data) throw new Error(`No se ha podido leer ${ruta}`)
  return Buffer.from(await data.arrayBuffer())
}

async function firmar(s: Db, rutas: string[]): Promise<Record<string, string>> {
  const unicas = [...new Set(rutas.filter(Boolean))]
  const salida: Record<string, string> = {}
  for (let i = 0; i < unicas.length; i += 100) {
    const { data } = await s.storage.from(BUCKET).createSignedUrls(unicas.slice(i, i + 100), VALIDEZ_ENLACE_S)
    for (const f of data ?? []) if (f.path && f.signedUrl) salida[f.path] = f.signedUrl
  }
  return salida
}

/* ======================================================================================================================= PROYECTOS */
export async function listarProyectos(): Promise<ResumenDeProyecto[]> {
  const s = db()
  await asegurarBucket(s)
  const { data } = await s.storage.from(BUCKET).list('proyectos', { limit: 1000 })
  const ids = (data ?? []).filter((x) => !x.id && x.name).map((x) => x.name)
  const proyectos = (await Promise.all(ids.map((id) => leerJson<Proyecto>(s, `${carpeta(id)}/proyecto.json`)))).filter((p): p is Proyecto => !!p)
  const portadas = await firmar(s, proyectos.map((p) => p.fotos[0]?.rutaRecorte ?? p.fotos[0]?.ruta).filter(Boolean) as string[])
  const costes = await Promise.all(proyectos.map((p) => costeDe(s, p)))
  return proyectos
    .map((p, i) => ({
      id: p.id, nombre: p.nombre, marca: p.marca, fotos: p.fotos.length, plan: planVigente(p).estado, actualizado: p.actualizado, coste: costes[i],
      portada: portadas[p.fotos[0]?.rutaRecorte ?? p.fotos[0]?.ruta ?? ''] ?? null,
    }))
    .sort((a, b) => b.actualizado.localeCompare(a.actualizado))
}

export async function crearProyecto(datos: { nombre: string; marca: string; notas: string; creadoPor: string | null; kitId?: string | null }): Promise<Proyecto> {
  const s = db()
  await asegurarBucket(s)
  const p: Proyecto = {
    id: randomUUID(), nombre: datos.nombre.trim().slice(0, 140) || 'Producto sin nombre', marca: datos.marca.trim().slice(0, 80), notas: datos.notas.slice(0, 60_000),
    fotos: [], diseno: null, imagenes: {}, plan: { estado: 'sin' }, costeTextos: 0, creado: ahora(), creadoPor: datos.creadoPor, actualizado: ahora(),
  }
  await escribirJson(s, `${carpeta(p.id)}/proyecto.json`, p)
  if (datos.kitId) await aplicarKit(p.id, datos.kitId)
  return (await leerProyecto(p.id)) ?? p
}

export async function leerProyecto(id: string): Promise<Proyecto | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null
  return leerJson<Proyecto>(db(), `${carpeta(id)}/proyecto.json`)
}

export async function guardarProyecto(p: Proyecto) {
  p.actualizado = ahora()
  await escribirJson(db(), `${carpeta(p.id)}/proyecto.json`, p)
}

/** Un candado por proyecto (un solo servidor): las subidas de fotos en paralelo, el editor y los trabajos escriben el mismo proyecto.json */
const candados = new Map<string, Promise<unknown>>()
async function conCandado<T>(id: string, fn: () => Promise<T>): Promise<T> {
  const actual = (candados.get(id) ?? Promise.resolve()).catch(() => undefined).then(fn)
  candados.set(id, actual)
  try {
    return await actual
  } finally {
    if (candados.get(id) === actual) candados.delete(id)
  }
}

/** Cambia el proyecto leyéndolo justo antes, con el candado puesto */
export async function cambiarProyecto(id: string, cambio: (p: Proyecto) => void): Promise<Proyecto | null> {
  return conCandado(id, async () => {
    const p = await leerProyecto(id)
    if (!p) return null
    cambio(p)
    await guardarProyecto(p)
    return p
  })
}

export async function borrarProyecto(id: string) {
  const s = db()
  const rutas: string[] = []
  const recorrer = async (dir: string) => {
    const { data } = await s.storage.from(BUCKET).list(dir, { limit: 1000 })
    for (const x of data ?? []) {
      if (x.id) rutas.push(`${dir}/${x.name}`)
      else await recorrer(`${dir}/${x.name}`)
    }
  }
  await recorrer(carpeta(id))
  for (let i = 0; i < rutas.length; i += 100) await s.storage.from(BUCKET).remove(rutas.slice(i, i + 100))
}

/** El estado del plan, con el «generando» caducado convertido en error */
function planVigente(p: Proyecto): Proyecto['plan'] {
  if (p.plan.estado === 'generando' && p.plan.inicio && Date.now() - Date.parse(p.plan.inicio) > CADUCIDAD_MS) return { ...p.plan, estado: 'error', error: 'Se interrumpió (el servidor se reinició). Vuelve a lanzarlo.' }
  return p.plan
}

async function leerEscenas(s: Db, id: string): Promise<Record<string, EstadoDeEscena>> {
  const { data } = await s.storage.from(BUCKET).list(`${carpeta(id)}/escenas`, { limit: 200 })
  const archivos = (data ?? []).filter((x) => x.id && x.name.endsWith('.json')).map((x) => x.name)
  const escenas = await Promise.all(archivos.map((a) => leerJson<EstadoDeEscena>(s, `${carpeta(id)}/escenas/${a}`)))
  const salida: Record<string, EstadoDeEscena> = {}
  for (const e of escenas) {
    if (!e) continue
    if (e.estado === 'generando' && Date.now() - Date.parse(e.inicio) > CADUCIDAD_MS) {
      e.estado = 'error'
      e.error = 'Se interrumpió (el servidor se reinició). Vuelve a lanzarla.'
    }
    salida[e.clave] = e
  }
  return salida
}

async function costeDe(s: Db, p: Proyecto, escenas?: Record<string, EstadoDeEscena>): Promise<number> {
  const e = escenas ?? (await leerEscenas(s, p.id))
  return Math.round(((p.plan.coste ?? 0) + (p.costeTextos ?? 0) + Object.values(e).reduce((t, x) => t + (x?.coste ?? 0), 0)) * 10000) / 10000
}

export async function proyectoCompleto(id: string): Promise<ProyectoCompleto | null> {
  const s = db()
  const proyecto = await leerProyecto(id)
  if (!proyecto) return null
  proyecto.plan = planVigente(proyecto)
  proyecto.traducciones = traduccionesVigentes(proyecto)
  const idiomas = Object.keys(proyecto.traducciones ?? {}) as Idioma[]
  const [plan, planIa, escenas, kit, textos] = await Promise.all([
    leerJson<Plan>(s, `${carpeta(id)}/plan.json`), leerJson<Plan>(s, `${carpeta(id)}/plan-ia.json`), leerEscenas(s, id), proyecto.kitId ? leerKit(proyecto.kitId) : Promise.resolve(null),
    Promise.all(idiomas.map((i) => leerJson<TextosDeIdioma>(s, rutaDeTextos(id, i)))),
  ])
  const traducciones: ProyectoCompleto['traducciones'] = {}
  idiomas.forEach((i, n) => { if (textos[n]) traducciones[i] = textos[n]! })
  const rutas: string[] = []
  if (kit?.logo?.ruta) rutas.push(kit.logo.ruta)
  if (kit?.ambiente?.ruta) rutas.push(kit.ambiente.ruta)
  if (proyecto.logo?.ruta) rutas.push(proyecto.logo.ruta)
  for (const f of proyecto.fotos) rutas.push(f.ruta, f.rutaRecorte)
  for (const e of Object.values(escenas)) for (const i of e?.intentos ?? []) rutas.push(i.ruta, ...(i.partes ?? []))
  return { proyecto, plan, planIa, escenas, kit, traducciones, enlaces: await firmar(s, rutas), coste: await costeDe(s, proyecto, escenas) }
}

export async function guardarPlanEditado(id: string, plan: Plan) {
  await escribirJson(db(), `${carpeta(id)}/plan.json`, plan)
}

/* ======================================================================================================================= FOTOS */
export async function anadirFoto(id: string, original: Buffer, recorte: Buffer, tipoRecorte: string, datos: { nombre: string; ancho: number; alto: number; anchoRecorte: number; altoRecorte: number; recortada: boolean; cajaRecorte: [number, number, number, number] }): Promise<FotoDelBanco> {
  const fid = `f${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`
  const ext = tipoRecorte === 'image/webp' ? 'webp' : 'png'
  // La original, optimizada aquí también (el navegador ya la manda reducida): JPEG progresivo de buena calidad
  const jpg = await sharp(original).rotate().resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 88, mozjpeg: true }).toBuffer()
  const foto: FotoDelBanco = {
    id: fid, nombre: datos.nombre.slice(0, 120), ruta: `${carpeta(id)}/fotos/${fid}.jpg`, rutaRecorte: `${carpeta(id)}/fotos/${fid}-recorte.${ext}`,
    ancho: datos.ancho, alto: datos.alto, anchoRecorte: datos.anchoRecorte, altoRecorte: datos.altoRecorte, recortada: datos.recortada, cajaRecorte: datos.cajaRecorte, subida: ahora(),
  }
  await subir(foto.ruta, jpg, 'image/jpeg')
  await subir(foto.rutaRecorte, recorte, tipoRecorte)
  await cambiarProyecto(id, (p) => p.fotos.push(foto))
  return foto
}

/**
 * VOLVER A QUITAR EL FONDO de una foto ya subida, con el recorte de ahora (2 dic 2026: el de antes se comía los productos blancos sobre
 * blanco). Sale de la original guardada, con la misma receta que el navegador al subirla (a 1.600 px como mucho), y va a un nombre nuevo
 * (los enlaces firmados del viejo no lo enseñarían). La foto conserva su id: el plan y las imágenes la siguen usando.
 */
export async function recortarDeNuevo(id: string, fid: string): Promise<FotoDelBanco | null> {
  const p = await leerProyecto(id)
  const f = p?.fotos.find((x) => x.id === fid)
  if (!p || !f) return null
  const original = await descargar(db(), f.ruta)
  const meta = await sharp(original).metadata()
  const esc = Math.min(1, 1600 / Math.max(meta.width ?? 1, meta.height ?? 1))
  const w = Math.max(1, Math.round((meta.width ?? 1) * esc)), h = Math.max(1, Math.round((meta.height ?? 1) * esc))
  const { data } = await sharp(original).resize(w, h).flatten({ background: '#ffffff' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { alfa, caja } = recortarFoto(data, w, h)
  if (alfa) for (let i = 0; i < alfa.length; i++) data[i * 4 + 3] = alfa[i]
  const recorte = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: caja.x, top: caja.y, width: caja.ancho, height: caja.alto })
    .webp({ quality: 90, alphaQuality: 95 })
    .toBuffer()
  const rutaRecorte = `${carpeta(id)}/fotos/${fid}-recorte-${Date.now().toString(36)}.webp`
  await subir(rutaRecorte, recorte, 'image/webp')
  let vieja: string | undefined
  const q = await cambiarProyecto(id, (x) => {
    const g = x.fotos.find((y) => y.id === fid)
    if (!g) return
    vieja = g.rutaRecorte
    g.rutaRecorte = rutaRecorte
    g.anchoRecorte = caja.ancho
    g.altoRecorte = caja.alto
    g.recortada = alfa !== null
    g.cajaRecorte = [caja.x / w, caja.y / h, (caja.x + caja.ancho) / w, (caja.y + caja.alto) / h]
  })
  if (vieja && vieja !== rutaRecorte) await db().storage.from(BUCKET).remove([vieja])
  return q?.fotos.find((x) => x.id === fid) ?? null
}

export async function quitarFoto(id: string, fid: string) {
  const p = await leerProyecto(id)
  const f = p?.fotos.find((x) => x.id === fid)
  if (!p || !f) return
  await db().storage.from(BUCKET).remove([f.ruta, f.rutaRecorte])
  await cambiarProyecto(id, (q) => { q.fotos = q.fotos.filter((x) => x.id !== fid) })
}

/* ======================================================================================================================= EL LOGO */
/** El logo ya preparado en el navegador (sin fondo y vectorizado): el PNG va a Storage con un nombre nuevo cada vez (sin caché vieja) */
export async function guardarLogo(id: string, png: Buffer, datos: { ancho: number; alto: number; vector: { d: string; ancho: number; alto: number } | null }) {
  const ruta = `${carpeta(id)}/logo-${Date.now().toString(36)}.png`
  await subir(ruta, png, 'image/png')
  let vieja: string | undefined
  const p = await cambiarProyecto(id, (q) => {
    vieja = q.logo?.ruta
    q.logo = { ruta, ancho: datos.ancho, alto: datos.alto, vector: datos.vector, subido: ahora() }
  })
  if (vieja && vieja !== ruta) await db().storage.from(BUCKET).remove([vieja])
  return p?.logo ?? null
}

export async function quitarLogo(id: string) {
  let vieja: string | undefined
  await cambiarProyecto(id, (q) => {
    vieja = q.logo?.ruta
    q.logo = null
  })
  if (vieja) await db().storage.from(BUCKET).remove([vieja])
}

/* ======================================================================================================================= KITS DE MARCA */
// Un kit por cliente o marca en kits/<id>.json (y su logo y su ambiente en kits/<id>/): lo que se repite en todos sus productos
const rutaKit = (kid: string) => `kits/${kid}.json`
const kitValido = (kid: string) => /^[0-9a-f-]{36}$/i.test(kid)

async function copiar(s: Db, de: string, a: string) {
  const { error } = await s.storage.from(BUCKET).copy(de, a)
  if (error) throw new Error(`No se ha podido copiar ${de}: ${error.message}`)
}

export async function listarKits(): Promise<KitDeMarca[]> {
  const s = db()
  await asegurarBucket(s)
  const { data } = await s.storage.from(BUCKET).list('kits', { limit: 500 })
  const kits = await Promise.all((data ?? []).filter((x) => x.id && x.name.endsWith('.json')).map((x) => leerJson<KitDeMarca>(s, `kits/${x.name}`)))
  return kits.filter((k): k is KitDeMarca => !!k).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
}

export async function leerKit(kid: string): Promise<KitDeMarca | null> {
  if (!kitValido(kid)) return null
  return leerJson<KitDeMarca>(db(), rutaKit(kid))
}

/** Guarda el diseño y el logo de un producto como kit (nuevo, o pisando uno que ya existe) y deja el producto unido a él */
export async function guardarKitDesde(id: string, o: { nombre?: string; kitId?: string }): Promise<KitDeMarca> {
  const s = db()
  const p = await leerProyecto(id)
  if (!p) throw new Error('Ese proyecto no existe')
  const plan = await leerJson<Plan>(s, `${carpeta(id)}/plan.json`)
  const previo = o.kitId ? await leerKit(o.kitId) : null
  if (o.kitId && !previo) throw new Error('Ese kit no existe')
  const kid = previo?.id ?? randomUUID()
  let logo = previo?.logo ?? null
  if (p.logo) {
    const destino = `kits/${kid}/logo-${Date.now().toString(36)}.png`
    await copiar(s, p.logo.ruta, destino)
    if (logo?.ruta) await s.storage.from(BUCKET).remove([logo.ruta])
    logo = { ...p.logo, ruta: destino }
  }
  const kit: KitDeMarca = {
    id: kid, nombre: (o.nombre ?? previo?.nombre ?? plan?.producto.marca ?? p.marca ?? 'Kit').trim().slice(0, 80) || 'Kit',
    marca: plan?.producto.marca || p.marca || previo?.marca || '', diseno: completarDiseno(p.diseno, plan), logo,
    ambiente: previo?.ambiente ?? null, creado: previo?.creado ?? ahora(), actualizado: ahora(),
  }
  await escribirJson(s, rutaKit(kid), kit)
  await cambiarProyecto(id, (q) => { q.kitId = kid })
  return kit
}

/** Aplica un kit a un producto: su diseño, su logo y su marca (si el producto no tiene) */
export async function aplicarKit(id: string, kid: string | null) {
  const s = db()
  if (!kid) {
    await cambiarProyecto(id, (q) => { q.kitId = null })
    return
  }
  const kit = await leerKit(kid)
  if (!kit) throw new Error('Ese kit no existe')
  let logo: Proyecto['logo'] = null
  if (kit.logo) {
    const destino = `${carpeta(id)}/logo-${Date.now().toString(36)}.png`
    await copiar(s, kit.logo.ruta, destino)
    logo = { ...kit.logo, ruta: destino }
  }
  let vieja: string | undefined
  await cambiarProyecto(id, (q) => {
    q.kitId = kid
    q.diseno = { ...kit.diseno }
    if (logo) { vieja = q.logo?.ruta; q.logo = logo }
    if (!q.marca && kit.marca) q.marca = kit.marca
  })
  if (vieja) await s.storage.from(BUCKET).remove([vieja])
}

/** Una escena aprobada de este producto pasa a ser el ambiente de su kit: las escenas nuevas de la marca salen en el mismo set */
export async function fijarAmbiente(id: string, rutaEscena: string) {
  const s = db()
  const p = await leerProyecto(id)
  if (!p?.kitId) throw new Error('Este producto no tiene kit de marca: guárdalo antes como kit')
  if (!rutaEscena.startsWith(`${carpeta(id)}/escenas/`) || !/\.(jpg|webp|png)$/.test(rutaEscena)) throw new Error('Esa escena no es de este producto')
  const kit = await leerKit(p.kitId)
  if (!kit) throw new Error('El kit de este producto ya no existe')
  const destino = `kits/${kit.id}/ambiente-${Date.now().toString(36)}.jpg`
  await copiar(s, rutaEscena, destino)
  if (kit.ambiente?.ruta) await s.storage.from(BUCKET).remove([kit.ambiente.ruta])
  kit.ambiente = { ruta: destino, desde: p.nombre }
  kit.actualizado = ahora()
  await escribirJson(s, rutaKit(kit.id), kit)
  return kit
}

export async function quitarAmbiente(kid: string) {
  const s = db()
  const kit = await leerKit(kid)
  if (!kit) return
  if (kit.ambiente?.ruta) await s.storage.from(BUCKET).remove([kit.ambiente.ruta])
  kit.ambiente = null
  kit.actualizado = ahora()
  await escribirJson(s, rutaKit(kid), kit)
}

export async function borrarKit(kid: string) {
  const s = db()
  const kit = await leerKit(kid)
  if (!kit) return
  await s.storage.from(BUCKET).remove([rutaKit(kid), ...(kit.logo ? [kit.logo.ruta] : []), ...(kit.ambiente ? [kit.ambiente.ruta] : [])])
}

/* ======================================================================================================================= OPENAI */
function clave(): string {
  const k = process.env.OPENAI_API_KEY
  if (!k) throw new Error('Falta OPENAI_API_KEY en el servidor')
  return k
}

async function pedir(url: string, cuerpo: BodyInit, tipo?: string): Promise<Record<string, unknown>> {
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${clave()}`, ...(tipo ? { 'Content-Type': tipo } : {}) }, body: cuerpo, signal: AbortSignal.timeout(280_000) })
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${JSON.stringify(j).slice(0, 400)}`)
  return j
}

const costeTexto = (modelo: string, u: { prompt_tokens?: number; completion_tokens?: number } | undefined) => {
  const p = precioDe(modelo)
  return p && u ? ((u.prompt_tokens ?? 0) * p.entrada + (u.completion_tokens ?? 0) * p.salida) / 1e6 : 0
}

type Contenido = Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }>

/** Una llamada de texto con respuesta JSON validada por esquema; reintenta si devuelve vacío o roto */
async function pedirJson<T>(modelo: string, sistema: string, contenido: Contenido | string, esquema: unknown, esfuerzo: 'low' | 'medium' = 'medium', maximo = 16000): Promise<{ datos: T; coste: number }> {
  let coste = 0
  for (let i = 0; i < 3; i++) {
    const r = await pedir('https://api.openai.com/v1/chat/completions', JSON.stringify({
      model: modelo, max_completion_tokens: maximo, reasoning_effort: esfuerzo,
      response_format: { type: 'json_schema', json_schema: { name: 'respuesta', strict: true, schema: esquema } },
      messages: [{ role: 'system', content: sistema }, { role: 'user', content: contenido }],
    }), 'application/json')
    coste += costeTexto(modelo, r.usage as { prompt_tokens?: number; completion_tokens?: number })
    try {
      const texto = ((r.choices as Array<{ message?: { content?: string } }>)?.[0]?.message?.content) ?? ''
      return { datos: JSON.parse(texto) as T, coste }
    } catch {
      // vacío o a medias (se acabaron los tokens razonando): otra vez, y queda apuntado
      console.warn(`[imagenes-listing] ${modelo}: respuesta vacía o rota (${(r.choices as Array<{ finish_reason?: string }>)?.[0]?.finish_reason ?? '?'}), reintento ${i + 1}`)
    }
  }
  throw new Error('La IA no ha devuelto una respuesta válida')
}

async function comoDataUrl(img: Buffer, lado = 1200): Promise<string> {
  const b = await sharp(img).rotate().resize({ width: lado, height: lado, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 86 }).toBuffer()
  return `data:image/jpeg;base64,${b.toString('base64')}`
}

/** Genera (o edita con referencias) una imagen: devuelve el PNG y lo que ha costado */
async function generarImagen(prompt: string, tam: string, refs: Buffer[], modelo: string, calidad: 'low' | 'medium' | 'high'): Promise<{ png: Buffer; coste: number }> {
  let r: Record<string, unknown>
  if (refs.length) {
    const f = new FormData()
    f.append('model', modelo)
    f.append('prompt', prompt)
    f.append('size', tam)
    f.append('quality', calidad)
    f.append('n', '1')
    refs.forEach((b, i) => f.append('image[]', new Blob([new Uint8Array(b)], { type: 'image/png' }), `ref${i}.png`))
    r = await pedir('https://api.openai.com/v1/images/edits', f)
  } else {
    r = await pedir('https://api.openai.com/v1/images/generations', JSON.stringify({ model: modelo, prompt, size: tam, quality: calidad, n: 1 }), 'application/json')
  }
  const b64 = (r.data as Array<{ b64_json?: string }>)?.[0]?.b64_json
  if (!b64) throw new Error('La IA de imagen no ha devuelto ninguna imagen')
  const u = (r.usage ?? {}) as { input_tokens_details?: { text_tokens?: number; image_tokens?: number }; output_tokens?: number }
  const p = PRECIO_IMAGEN[modelo] ?? PRECIO_IMAGEN[MODELO_ESCENAS]
  const coste = ((u.input_tokens_details?.text_tokens ?? 0) * p[0] + (u.input_tokens_details?.image_tokens ?? 0) * p[1] + (u.output_tokens ?? 0) * p[2]) / 1e6
  return { png: Buffer.from(b64, 'base64'), coste }
}

/* ======================================================================================================================= EL PLAN */
const NO_SE_REVISAN = new Set(['fotos', 'foto', 'caja', 'principal', 'extras', 'producto_en', 'como_se_usa_en', 'errores_de_uso_en', 'bodegon_en', 'colores', 'pareja', 'icono', 'texto_arriba', 'titulos_en_mayusculas', 'otras_marcas_impresas'])

/** Del JSON corregido por la IA se cogen solo los textos; fotos, cajas, escenas, colores e iconos se quedan como estaban */
function conservar<T>(original: T, corregido: unknown): T {
  if (Array.isArray(original) && Array.isArray(corregido) && original.length === corregido.length) return original.map((a, i) => conservar(a, corregido[i])) as T
  if (original && typeof original === 'object' && !Array.isArray(original) && corregido && typeof corregido === 'object') {
    const salida: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(original as Record<string, unknown>)) salida[k] = NO_SE_REVISAN.has(k) || k.endsWith('_en') || !(k in (corregido as Record<string, unknown>)) ? v : conservar(v, (corregido as Record<string, unknown>)[k])
    return salida as T
  }
  return (typeof corregido === typeof original ? corregido : original) as T
}

/** Lo que sabemos del producto, para la IA (notas del equipo y la marca de venta) */
const loQueSabemos = (p: Proyecto) => `${p.marca ? `Marca con la que se vende: ${p.marca}.\n` : ''}${p.notas || '(sin notas)'}`

async function corregirTextos(p: Proyecto, plan: Plan): Promise<{ plan: Plan; coste: number }> {
  let coste = 0
  for (let vuelta = 0; vuelta < 2; vuelta++) {
    const fallos = controlarTextos(plan)
    if (!fallos.length) break
    const { datos, coste: c } = await pedirJson<Plan>(MODELO_PLAN, INSTRUCCIONES_CORRECCION,
      `LO QUE SABEMOS:\n${loQueSabemos(p).slice(-6000)}\n\nFALLOS:\n${fallos.map((f) => `- ${f.ruta}: ${f.problema}`).join('\n')}\n\nEL PLAN:\n${JSON.stringify(plan)}`, ESQUEMA_PLAN, 'low')
    console.log(`[imagenes-listing] ${p.id} corrección de textos ${vuelta + 1}: ${fallos.length} fallos, ${c.toFixed(3)} $`)
    coste += c
    plan = conservar(plan, datos)
  }
  return { plan, coste }
}

/**
 * Las búsquedas con las que los compradores llegan al producto (Brand Analytics, ya leídas por SEO en `seo_consultas`): las de más volumen
 * del último periodo de ese ASIN, en cualquier país. Más las que escriba el equipo a mano. Si no hay nada, cadena vacía.
 */
async function busquedasReales(p: Proyecto, pais?: { marketplaces: string[]; mercado: string }): Promise<string> {
  const lineas: string[] = []
  const asin = (p.asin ?? '').trim().toUpperCase()
  if (/^[A-Z0-9]{10}$/.test(asin)) {
    try {
      let q = db().from('seo_consultas').select('consulta, periodo, desde, volumen, clics_asin, compras_asin').eq('asin', asin)
      if (pais) q = q.in('marketplace_id', pais.marketplaces)
      const { data } = await q.order('desde', { ascending: false }).limit(1500)
      const filas = (data ?? []) as Array<{ consulta: string; periodo: string; desde: string; volumen: number | null; clics_asin: number | null; compras_asin: number | null }>
      const ultimo = filas.find((f) => f.periodo === 'MONTH')?.desde ?? filas[0]?.desde
      const vistas = new Set<string>()
      for (const f of filas.filter((x) => x.desde === ultimo).sort((a, b) => (b.volumen ?? 0) - (a.volumen ?? 0))) {
        const q = f.consulta.trim().toLowerCase()
        if (vistas.has(q) || vistas.size >= 25) continue
        vistas.add(q)
        lineas.push(`- «${f.consulta}» (volumen ${f.volumen ?? '?'}${f.compras_asin ? `, ${f.compras_asin} compras de este producto` : ''})`)
      }
    } catch (e) {
      console.warn(`[imagenes-listing] búsquedas de ${asin}: ${(e as Error).message}`)
    }
  }
  // Las escritas a mano son para el español: al traducir, solo las del país
  const manual = pais ? [] : (p.busquedas ?? '').split(/\n|,/).map((x) => x.trim()).filter(Boolean).slice(0, 30)
  for (const m of manual) lineas.push(`- «${m}» (prioritaria, la ha puesto el equipo)`)
  if (pais) return lineas.length ? `\n\nLAS BÚSQUEDAS REALES DE LOS COMPRADORES EN ${pais.mercado.toUpperCase()} (por volumen; úsalas cuando encajen):\n${lineas.join('\n')}` : ''
  return lineas.length
    ? `\n\nLAS BÚSQUEDAS REALES DE LOS COMPRADORES EN AMAZON (por volumen): úsalas de forma natural en titulares, beneficios, comparativa y preguntas, sin forzarlas ni repetirlas; son las palabras con las que el comprador piensa en el producto:\n${lineas.join('\n')}`
    : ''
}

async function generarPlan(id: string) {
  const s = db()
  const p = await leerProyecto(id)
  if (!p) return
  try {
    if (!p.fotos.length) throw new Error('Sube al menos una foto del producto')
    const busquedas = await busquedasReales(p)
    const contenido: Contenido = [{ type: 'text', text: `EL MANUAL DE IMÁGENES DE LA AGENCIA:\n\n${MANUAL_DE_IMAGENES}\n\nLO QUE SABEMOS DEL PRODUCTO (notas del equipo):\n\n${loQueSabemos(p).slice(0, 40_000)}${busquedas}\n\nLAS FOTOS (se citan por su identificador):` }]
    for (const f of p.fotos.slice(0, 16)) {
      contenido.push({ type: 'text', text: `Imagen ${f.id} (archivo original: ${f.nombre}; ${f.ancho}×${f.alto} px)` })
      contenido.push({ type: 'image_url', image_url: { url: await comoDataUrl(await descargar(s, f.ruta)) } })
    }
    const { datos: borrador, coste: c1 } = await pedirJson<Plan>(MODELO_PLAN, INSTRUCCIONES_PLAN, contenido, ESQUEMA_PLAN)
    console.log(`[imagenes-listing] ${id} plan: ${c1.toFixed(3)} $`)
    const { plan, coste: c2 } = await corregirTextos(p, borrador)
    await escribirJson(s, `${carpeta(id)}/plan-ia.json`, plan)
    await escribirJson(s, `${carpeta(id)}/plan.json`, plan)
    await cambiarProyecto(id, (q) => {
      q.plan = { estado: 'listo', inicio: q.plan.inicio, fin: ahora(), coste: (q.plan.coste ?? 0) + c1 + c2 }
      if (!q.diseno) q.diseno = disenoInicial(plan)
    })
  } catch (e) {
    await cambiarProyecto(id, (q) => { q.plan = { ...q.plan, estado: 'error', fin: ahora(), error: (e as Error).message.slice(0, 400) } })
  }
}

/* ======================================================================================================================= LAS ESCENAS */
interface Revision { manos_ok: boolean; uso_ok: boolean; producto_ok: boolean; texto_ok: boolean; nota: number; problemas: string[]; ok: boolean; cajas_manos: number[][] }

async function revisar(img: Buffer, refs: Buffer[], uso: string, errores: string, hechos: string, modelo = MODELO_JUEZ_GENERAL): Promise<{ v: Revision; coste: number }> {
  const contenido: Contenido = [
    { type: 'text', text: `HOW IT IS USED: ${uso}\nMISTAKES THAT MUST NOT APPEAR: ${errores}\nPRODUCT FACTS (true even if the reference photos are too small to show them): ${hechos}\n\nGENERATED IMAGE:` },
    { type: 'image_url', image_url: { url: await comoDataUrl(img, 1024) } },
    { type: 'text', text: 'REAL PHOTOS (the product and everything included with it):' },
  ]
  for (const r of refs.slice(0, 4)) contenido.push({ type: 'image_url', image_url: { url: await comoDataUrl(r, 640) } })
  const { datos, coste } = await pedirJson<Revision>(modelo, INSTRUCCIONES_REVISION, contenido, ESQUEMA_REVISION, modelo === MODELO_JUEZ_GENERAL ? 'medium' : 'low', 4000)
  return { v: datos, coste }
}

/** Cada mano recortada a tamaño completo y revisada aparte: a imagen entera los dedos raros pasan desapercibidos */
async function revisarManos(img: Buffer, cajas: number[][], uso: string, errores: string): Promise<{ ok: boolean; problemas: string[]; coste: number }> {
  const meta = await sharp(img).metadata()
  const W = meta.width ?? 1024, H = meta.height ?? 1024
  const contenido: Contenido = [{ type: 'text', text: `HOW THE PRODUCT IS HELD AND USED: ${uso}\nMISTAKES THAT MUST NOT APPEAR: ${errores}\n\nHAND CROPS:` }]
  for (const [x0, y0, x1, y1] of cajas.slice(0, 6)) {
    const w = (x1 - x0) * W, h = (y1 - y0) * H, m = 0.35 * Math.max(w, h, 40)
    const left = Math.max(0, Math.round(x0 * W - m)), top = Math.max(0, Math.round(y0 * H - m))
    const ancho = Math.min(W, Math.round(x1 * W + m)) - left, alto = Math.min(H, Math.round(y1 * H + m)) - top
    if (ancho < 40 || alto < 40) continue
    const rec = await sharp(img).extract({ left, top, width: ancho, height: alto }).resize({ width: 640, height: 640, fit: 'inside' }).jpeg({ quality: 90 }).toBuffer()
    contenido.push({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${rec.toString('base64')}` } })
  }
  if (contenido.length === 1) return { ok: true, problemas: [], coste: 0 }
  const { datos, coste } = await pedirJson<{ ok: boolean; problemas: string[] }>(MODELO_JUEZ, INSTRUCCIONES_MANOS, contenido, ESQUEMA_MANOS, 'medium', 3000)
  return { ...datos, coste }
}

async function textoImpresoIdentico(render: Buffer, real: Buffer): Promise<{ identico: boolean; diferencias: string[]; coste: number }> {
  const contenido: Contenido = [
    { type: 'text', text: 'REAL ITEM:' }, { type: 'image_url', image_url: { url: await comoDataUrl(real, 1600) } },
    { type: 'text', text: 'GENERATED RENDER:' }, { type: 'image_url', image_url: { url: await comoDataUrl(render, 1600) } },
  ]
  const { datos, coste } = await pedirJson<{ identico: boolean; diferencias: string[] }>(MODELO_JUEZ, INSTRUCCIONES_TEXTO_IMPRESO, contenido, ESQUEMA_TEXTO_IMPRESO, 'low', 3000)
  return { ...datos, coste }
}

interface Encargo {
  prompt: string
  tam: string
  intentos: number
  calidadBase: 'medium' | 'high'
  notaMinima: number
  /** La versión sin personas, si las manos o el uso no salen (escenas con gente) */
  bodegon?: string
  /** Cómo se guarda: 'jpg' normal, 'render' (fondo a blanco puro y recortado al producto), 'pasos' (se corta en tres viñetas) */
  forma: 'jpg' | 'render' | 'pasos'
}

/** Prepara y guarda una imagen generada; devuelve sus rutas y medidas */
async function guardarIntento(id: string, claveEscena: string, n: number, png: Buffer, forma: Encargo['forma']): Promise<{ ruta: string; partes?: string[]; ancho: number; alto: number }> {
  const base = `${carpeta(id)}/escenas/${claveEscena}/${n}`
  if (forma === 'render') {
    // El fondo del estudio llevado a blanco puro (246 o más → 255, como pide Amazon) y recortado al producto con un margen del 4 %
    const nivelado = await sharp(png).flatten({ background: '#ffffff' }).linear(255 / 246, 0).toBuffer()
    const recortado = await sharp(nivelado).trim({ background: '#ffffff', threshold: 6 }).toBuffer({ resolveWithObject: true })
    const m = Math.round(Math.max(recortado.info.width, recortado.info.height) * 0.04)
    const final = await sharp(recortado.data).extend({ top: m, bottom: m, left: m, right: m, background: '#ffffff' }).jpeg({ quality: 92, mozjpeg: true }).toBuffer({ resolveWithObject: true })
    await subir(`${base}.jpg`, final.data, 'image/jpeg')
    return { ruta: `${base}.jpg`, ancho: final.info.width, alto: final.info.height }
  }
  const jpg = await sharp(png).jpeg({ quality: 88, mozjpeg: true }).toBuffer({ resolveWithObject: true })
  await subir(`${base}.jpg`, jpg.data, 'image/jpeg')
  if (forma !== 'pasos') return { ruta: `${base}.jpg`, ancho: jpg.info.width, alto: jpg.info.height }
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const partes: string[] = []
  for (const [i, [x0, x1]] of cortesDeTriptico(data, info.width, info.height, info.channels).entries()) {
    const parte = await sharp(png).extract({ left: x0, top: 4, width: Math.max(20, x1 - x0), height: info.height - 8 }).jpeg({ quality: 88, mozjpeg: true }).toBuffer()
    await subir(`${base}-${i + 1}.jpg`, parte, 'image/jpeg')
    partes.push(`${base}-${i + 1}.jpg`)
  }
  return { ruta: `${base}.jpg`, partes, ancho: jpg.info.width, alto: jpg.info.height }
}

const escenaVacia = (claveEscena: ClaveDeEscena, instruccion?: string): EstadoDeEscena => ({ clave: claveEscena, estado: 'generando', inicio: ahora(), instruccion, intentos: [], elegida: null, paraRevision: false, coste: 0 })

/** Genera una escena: intentos con revisión (luna general, sol las manos recortadas y el visto bueno final con personas), la versión sin personas si hace falta */
async function generarEscena(id: string, claveEscena: ClaveDeEscena, instruccion?: string, opciones: { sinPersonas?: boolean } = {}) {
  const s = db()
  const ruta = `${carpeta(id)}/escenas/${claveEscena}.json`
  const previa = await leerJson<EstadoDeEscena>(s, ruta)
  const e: EstadoDeEscena = { ...escenaVacia(claveEscena, instruccion), intentos: previa?.intentos ?? [], coste: previa?.coste ?? 0 }
  await escribirJson(s, ruta, e)
  try {
    const p = await leerProyecto(id)
    const plan = await leerJson<Plan>(s, `${carpeta(id)}/plan.json`)
    if (!p || !plan) throw new Error('Falta el plan: genera primero los textos')
    const porId = new Map(p.fotos.map((f) => [f.id, f]))
    const busca = (n: string) => p.fotos.find((f) => n === f.id || n.includes(f.id))
    const principal = busca(plan.foto1.principal) ?? p.fotos[0]
    const tipoDe = (f: FotoDelBanco) => plan.fotos.find((x) => x.archivo === f.id || x.archivo.includes(f.id))?.tipo ?? 'producto'
    const envasado = tipoDe(principal) === 'envase'
    const otras = p.fotos.filter((f) => f.id !== principal.id && tipoDe(f) === 'producto')
    const extras = plan.foto1.extras.map(busca).filter((f): f is FotoDelBanco => !!f && f.id !== principal.id)
    const blanco = async (f: FotoDelBanco) => sharp(await descargar(s, f.rutaRecorte)).flatten({ background: '#ffffff' }).png().toBuffer()
    const refsProducto = await Promise.all([principal, ...otras].slice(0, 4).map(blanco))
    const refs = await Promise.all([principal, ...otras, ...extras].slice(0, 4).map(blanco))
    const pr = plan.producto
    const hechosBase = pr.hechos.join(' | ')
    const hechos = envasado ? `NOTE: the reference photos show the product inside its retail packaging; the scenes show the product itself unpackaged (served, sliced, in use), which is CORRECT. | ${hechosBase}` : hechosBase
    const igual = envasado
      ? `The reference photos show the product inside its packaging; show the PRODUCT ITSELF, out of the packaging, exactly as described: ${pr.producto_en}`
      : `The product is EXACTLY the one in the reference photos: ${pr.producto_en} Keep its shape, colors, parts, printed logos and proportions identical.`
    const estilo = `Photorealistic premium commercial photography for an Amazon listing. ${plan.marca.estilo_foto_en} Rich detail, sharp focus on the product.`
    const uso = `How it is used, exactly: ${pr.como_se_usa_en} NEVER: ${pr.errores_de_uso_en} ${MANOS}`
    const franja = (arriba: boolean) => `Leave the ${arriba ? 'top' : 'bottom'} quarter of the frame calm and uncluttered (a headline will be placed there).`
    const extra = instruccion ? ` ADDITIONAL REQUEST FROM THE DESIGNER (follow it): ${instruccion}` : ''
    const bodegon = (escena: string, mas = '') => `STILL LIFE WITH NO PEOPLE, NO HANDS, NO ARMS AND NO BODY PARTS anywhere in the image. ${pr.bodegon_en} ${mas} ${igual} ${estilo} ${SIN_TEXTO}${extra}`
    // Sin personas: por producto (los difíciles de sujetar) o por escena (al rehacerla)
    const sinPersonas = opciones.sinPersonas ?? !!p.sinPersonas
    // El ambiente del kit de marca: una escena aprobada de otro producto de la marca, como última referencia (mismo set, luz y color)
    const kit = p.kitId ? await leerKit(p.kitId) : null
    const ambiente = kit?.ambiente && ['foto2', 'foto4', 'aplus3', 'pasos'].includes(claveEscena)
      ? await sharp(await descargar(s, kit.ambiente.ruta)).resize({ width: 1024, height: 1024, fit: 'inside' }).png().toBuffer().catch(() => null)
      : null
    const enAmbiente = ambiente ? ' BRAND PHOTO SET: use the SAME setting, surfaces, background, props style, lighting and color grading as the LAST reference image (the brand\'s own photo set), but with this product; do not copy any other product from it.' : ''

    let encargo: Encargo
    let refsEscena = refs
    let refsRevision = refs
    let usoRevision = pr.como_se_usa_en
    let erroresRevision = pr.errores_de_uso_en
    let hechosRevision = hechos
    let comprobarTexto: Buffer | null = null
    // Un render es SOLO lo de la foto principal. Si los hechos dicen que el paquete trae manual o protector, el revisor pedía añadirlos y el
    // siguiente intento se los inventaba (chaira, 1 dic 2026): se le dice que no los pida y al generador que no los añada aunque se lo pidan
    const soloLaFoto = 'Show ONLY what is in the main reference photo: never add manuals, booklets, cards, protectors, sheaths, boxes, accessories or any other item, even if mentioned below.'
    const noPidasExtras = 'NOTE: this is a studio shot of ONLY the item exactly as in the main reference photo. Items that come in the package (manuals, protectors, boxes, accessories) must NOT appear and you must NOT ask to add them.'
    if (claveEscena === 'render') {
      refsEscena = refsRevision = refsProducto
      usoRevision = 'Not used: a studio product shot with no people.'
      hechosRevision = `${noPidasExtras} | ${hechosBase}`
      if (envasado) {
        comprobarTexto = refsProducto[0]
        erroresRevision = 'Any difference in printed text, spelling, numbers, logos, labels, colors, shape or proportions of the package; props; added text.'
        encargo = { tam: '2048x2048', intentos: 2, calidadBase: 'high', notaMinima: 8, forma: 'render', prompt:
          `Ultra high-end e-commerce STUDIO PRODUCT PHOTOGRAPH of EXACTLY the packaged product in the main reference photo, same view, angle, shape and proportions. Reproduce EVERY printed word, letter, number, logo, label and illustration EXACTLY as in the reference, letter by letter; the product visible through any transparent part looks the same. Perfectly clean, new and smooth: no dirt, wrinkles, creases or glare. Professional studio lighting, crisp detail. Seamless PURE WHITE background (#FFFFFF) with only a soft contact shadow. The package fills about 85% of the frame height, centered. No props, no other objects, no added text. ${soloLaFoto}${extra}` }
      } else {
        erroresRevision = 'Any change to the product: different shape, proportions, details, color, cord or number of pieces; props; packaging; text.'
        encargo = { tam: '2048x2048', intentos: 2, calidadBase: 'high', notaMinima: 8, forma: 'render', prompt:
          `Ultra high-end e-commerce STUDIO PRODUCT PHOTOGRAPH, like a professional 3D render: EXACTLY the product in the reference photos (the same item, same arrangement as the main reference photo, same number of pieces), ${pr.producto_en} Professional studio lighting with soft key light and subtle rim light, crisp micro-detail of the real materials and textures, accurate true colors, perfectly clean surfaces. Seamless PURE WHITE background (#FFFFFF) with only a soft natural contact shadow. The product fills about 85% of the frame, centered. No props, no packaging, no hands, no added text or logos (only what is physically printed on the real product). ${soloLaFoto}${extra}` }
      }
    } else if (claveEscena.startsWith('render-')) {
      const f = porId.get(claveEscena.slice(7))
      if (!f) throw new Error('Esa foto ya no está en el banco')
      const ref = await blanco(f)
      refsEscena = refsRevision = [ref]
      comprobarTexto = tipoDe(f) === 'envase' ? ref : null
      usoRevision = 'Not used: a studio shot of the item alone.'
      erroresRevision = 'Any difference in printed text, spelling, logos, illustrations, colors or shape.'
      hechosRevision = `${noPidasExtras} | ${hechosBase}`
      encargo = { tam: '1024x1536', intentos: 2, calidadBase: 'high', notaMinima: 8, forma: 'render', prompt:
        `Ultra high-end e-commerce STUDIO PRODUCT PHOTOGRAPH of EXACTLY the item in the reference photo (a ${tipoDe(f) === 'envase' ? 'package / box' : 'product accessory'}), same view and angle. Reproduce EVERY printed word, letter, logo, illustration and color EXACTLY as in the reference, letter by letter. Perfectly clean, new and straight. Professional studio lighting, crisp detail. Seamless PURE WHITE background (#FFFFFF) with only a soft contact shadow; the item fills about 85% of the frame. No props, no other objects, no added text. ${soloLaFoto}${extra}` }
    } else if (claveEscena === 'foto2' || claveEscena === 'foto4') {
      const f = plan[claveEscena]
      encargo = sinPersonas
        ? { tam: '1024x1024', intentos: 2, calidadBase: 'medium', notaMinima: 7, forma: 'jpg', prompt: bodegon(f.escena_en, `${franja(f.texto_arriba)}${enAmbiente}`) }
        : { tam: '1024x1024', intentos: 3, calidadBase: 'medium', notaMinima: 7, forma: 'jpg', prompt: `${f.escena_en} ${franja(f.texto_arriba)} ${uso} ${igual} ${estilo}${enAmbiente} ${SIN_TEXTO}${extra}`, bodegon: bodegon(f.escena_en, `${franja(f.texto_arriba)}${enAmbiente}`) }
    } else if (claveEscena === 'aplus3') {
      const izquierda = 'The left 40% of the frame is dark and calm for text.'
      encargo = sinPersonas
        ? { tam: '1536x1024', intentos: 2, calidadBase: 'medium', notaMinima: 7, forma: 'jpg', prompt: `Wide photo. ${bodegon(plan.aplus3.escena_en, `${izquierda}${enAmbiente}`)}` }
        : { tam: '1536x1024', intentos: 2, calidadBase: 'medium', notaMinima: 7, forma: 'jpg', prompt: `Wide photo. ${plan.aplus3.escena_en} ${izquierda} ${uso} ${igual} ${estilo}${enAmbiente} ${SIN_TEXTO}${extra}`, bodegon: bodegon(plan.aplus3.escena_en, `${izquierda}${enAmbiente}`) }
    } else if (claveEscena === 'pasos') {
      const pasos = plan.foto6.pasos.map((x, i) => `PANEL ${i + 1} (${['left', 'center', 'right'][i]}): ${x.escena_en}`).join(' ')
      encargo = sinPersonas
        ? { tam: '1536x1024', intentos: 2, calidadBase: 'medium', notaMinima: 7, forma: 'pasos', prompt:
          `A single image made of THREE EQUAL VERTICAL PANELS side by side, separated by two straight, thin, pure white vertical gutters; each panel is a separate vertical STILL LIFE photo in the same place, with NO PEOPLE, NO HANDS and NO BODY PARTS: the product and the objects arranged to show each step clearly (its position, what goes where, the result). ${pasos} ${igual} ${estilo}${enAmbiente} ${SIN_TEXTO}${extra}` }
        : { tam: '1536x1024', intentos: 2, calidadBase: 'medium', notaMinima: 7, forma: 'pasos', prompt:
          `A single image made of THREE EQUAL VERTICAL PANELS side by side, separated by two straight, thin, pure white vertical gutters; each panel is a separate vertical photo of the same person in the same place, showing one step: ${pasos} ${uso} ${igual} ${estilo}${enAmbiente} ${SIN_TEXTO}${extra}` }
    } else if (claveEscena === 'generico') {
      // La alternativa barata de la comparativa: modelo barato, sin revisión, y sin su fondo blanco
      const { png, coste } = await generarImagen(`${plan.foto5.generico_en} Centered on a pure white background, soft shadow. ${SIN_TEXTO}${extra}`, '1024x1024', [], MODELO_BARATO, CALIDAD_BARATA)
      e.coste += coste
      const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
      const alfa = mascaraDeFondo(data, info.width, info.height, 4)
      for (let i = 0; i < alfa.length; i++) data[i * 4 + 3] = alfa[i]
      const n = e.intentos.length + 1
      const recortada = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).trim({ threshold: 1 }).webp({ quality: 88, alphaQuality: 90 }).toBuffer({ resolveWithObject: true })
      const r = `${carpeta(id)}/escenas/generico/${n}.webp`
      await subir(r, recortada.data, 'image/webp')
      e.intentos.push({ n, ruta: r, tipo: 'intento', calidad: CALIDAD_BARATA, nota: null, ok: true, problemas: [], ancho: recortada.info.width, alto: recortada.info.height })
      e.elegida = r
      e.estado = 'lista'
      e.fin = ahora()
      await escribirJson(s, ruta, e)
      return
    } else {
      throw new Error(`Escena desconocida: ${claveEscena}`)
    }

    if (ambiente) refsEscena = [...refsEscena.slice(0, 4), ambiente]
    if (sinPersonas && ['foto2', 'foto4', 'aplus3', 'pasos'].includes(claveEscena)) usoRevision = 'Still life with NO people and NO hands: hands or people in the image are a mistake.'
    // Los intentos, con su revisión
    let mejor: IntentoDeEscena | null = null
    let corregir: string[] = []
    const n0 = e.intentos.length
    const probar = async (prompt: string, calidad: 'low' | 'medium' | 'high', tipo: IntentoDeEscena['tipo']): Promise<IntentoDeEscena> => {
      const { png, coste } = await generarImagen(prompt, encargo.tam, refsEscena, MODELO_ESCENAS, calidad)
      e.coste += coste
      const n = e.intentos.length + 1
      const guardado = await guardarIntento(id, claveEscena, n, png, encargo.forma)
      const { v, coste: cr } = await revisar(png, refsRevision, usoRevision, erroresRevision, hechosRevision)
      e.coste += cr
      if ((tipo === 'bodegon' || (sinPersonas && claveEscena !== 'render' && !claveEscena.startsWith('render-'))) && v.cajas_manos.length) Object.assign(v, { ok: false, nota: Math.min(v.nota, 4), problemas: ['hands appeared in the no-people version', ...v.problemas] })
      if (tipo === 'intento' && v.cajas_manos.length) {
        const m = await revisarManos(png, v.cajas_manos, usoRevision, erroresRevision)
        e.coste += m.coste
        if (!m.ok) Object.assign(v, { manos_ok: false, ok: false, nota: Math.min(v.nota, 5), problemas: [...m.problemas, ...v.problemas] })
      }
      if (v.nota < encargo.notaMinima) v.ok = false
      // Con personas: si el revisor barato la aprueba, el bueno da el visto bueno final
      if (v.ok && v.cajas_manos.length) {
        const { v: v2, coste: c2 } = await revisar(png, refsRevision, usoRevision, erroresRevision, hechosRevision, MODELO_JUEZ)
        e.coste += c2
        if (!v2.ok || v2.nota < encargo.notaMinima) Object.assign(v, { ok: false, nota: Math.min(v.nota, v2.nota), problemas: v2.problemas.length ? v2.problemas : ['the final reviewer rejected it'] })
      }
      // Un envase o un producto envasado: el texto impreso tiene que ser el mismo (la IA lo inventa si la foto es pequeña)
      if (v.ok && comprobarTexto) {
        const t = await textoImpresoIdentico(png, comprobarTexto)
        e.coste += t.coste
        if (!t.identico) {
          Object.assign(v, { ok: false, problemas: t.diferencias.length ? t.diferencias : ['printed text differs from the real item'] })
          e.motivoRechazo = `El texto impreso no coincide con el real: ${t.diferencias.join('; ').slice(0, 300) || 'la IA ha cambiado o inventado texto'}`
        }
      }
      const intento: IntentoDeEscena = { n, ruta: guardado.ruta, partes: guardado.partes, tipo, calidad, nota: v.nota, ok: v.ok, problemas: v.problemas, ancho: guardado.ancho, alto: guardado.alto }
      e.intentos.push(intento)
      await escribirJson(s, ruta, e)
      return intento
    }
    // Un intento que el filtro de OpenAI bloquea (un cuchillo en la mano y una corrección con «hacia el cuerpo» = «violencia», chaira 1 dic 2026) o que
    // falla por la red no tira la escena: el siguiente va sin la corrección, y si ya hay uno bueno se queda ese
    let bloqueos = 0
    const intentar = async (prompt: string, calidad: 'low' | 'medium' | 'high', tipo: IntentoDeEscena['tipo']): Promise<IntentoDeEscena | null> => {
      try {
        return await probar(prompt, calidad, tipo)
      } catch (err) {
        if (/moderation_blocked|safety system/i.test((err as Error).message)) {
          bloqueos++
          console.warn(`[imagenes-listing] ${id} ${claveEscena}: el filtro de OpenAI bloqueó un intento`)
          return null
        }
        if (mejor || e.intentos.length > n0) return null
        throw err
      }
    }
    for (let k = 0; k < encargo.intentos; k++) {
      const calidad = k === encargo.intentos - 1 && k > 0 ? 'high' : encargo.calidadBase
      const fix = corregir.length ? ` FIX FROM THE PREVIOUS ATTEMPT: ${corregir.join(' ')}` : ''
      const i = await intentar(encargo.prompt + fix, calidad, 'intento')
      if (!i) { corregir = []; continue }
      if (!mejor || (i.nota ?? 0) > (mejor.nota ?? 0)) mejor = i
      if (i.ok) break
      corregir = i.problemas
    }
    const ultimos = e.intentos.slice(n0)
    if (encargo.bodegon && !ultimos.some((i) => i.ok)) {
      const b = await intentar(encargo.bodegon, 'medium', 'bodegon')
      if (b && (b.ok || (b.nota ?? 0) >= (mejor?.nota ?? 0))) mejor = b
    }
    if (!mejor) throw new Error(bloqueos ? 'El filtro de OpenAI bloqueó la escena (pasa con cuchillos, armas o fuego en la mano). Prueba con una indicación más suave o pide que salga sin personas.' : 'No ha salido ninguna imagen')
    const aprobada = !!mejor?.ok
    e.elegida = mejor?.ruta ?? null
    e.ancho = mejor?.ancho
    e.alto = mejor?.alto
    e.paraRevision = !aprobada
    if (claveEscena === 'render' || claveEscena.startsWith('render-')) e.aprobado = aprobada
    if (aprobada) e.motivoRechazo = undefined
    else if (!e.motivoRechazo) e.motivoRechazo = `El revisor no la aprobó (nota ${mejor?.nota ?? '—'}): ${(mejor?.problemas ?? []).join('; ').slice(0, 300)}`
    e.estado = 'lista'
    e.fin = ahora()
    await escribirJson(s, ruta, e)
  } catch (err) {
    e.estado = 'error'
    e.error = (err as Error).message.slice(0, 400)
    e.fin = ahora()
    await escribirJson(s, ruta, e)
  }
}

/* ======================================================================================================================= TRABAJOS EN SEGUNDO PLANO */
const enCurso = new Map<string, Promise<void>>()

function lanzar(claveTrabajo: string, trabajo: () => Promise<void>): boolean {
  if (enCurso.has(claveTrabajo)) return false
  const t = trabajo().catch((e) => console.error(`[imagenes-listing] ${claveTrabajo}: ${(e as Error).message}`)).finally(() => enCurso.delete(claveTrabajo))
  enCurso.set(claveTrabajo, t)
  return true
}

/** Las escenas de un plan: el render, los de los accesorios o envases de la foto principal, las fotos 2 y 4, los pasos y la alternativa barata */
async function escenasDelPlan(id: string): Promise<ClaveDeEscena[]> {
  const p = await leerProyecto(id)
  const plan = await leerJson<Plan>(db(), `${carpeta(id)}/plan.json`)
  if (!p || !plan) return []
  const extras = plan.foto1.extras.map((n) => p.fotos.find((f) => n === f.id || n.includes(f.id))).filter((f): f is FotoDelBanco => !!f).slice(0, 2)
  return ['render', ...extras.map((f) => `render-${f.id}` as ClaveDeEscena), 'foto2', 'foto4', 'pasos', 'generico']
}

/** Lanza el plan (y, si se pide, después todas sus escenas, de tres en tres) */
export async function lanzarPlan(id: string, conEscenas: boolean): Promise<boolean> {
  await cambiarProyecto(id, (p) => { p.plan = { ...p.plan, estado: 'generando', inicio: ahora(), error: undefined } })
  return lanzar(`${id}:plan`, async () => {
    await generarPlan(id)
    const p = await leerProyecto(id)
    if (conEscenas && p?.plan.estado === 'listo') await lanzarEscenasEnTanda(id, await escenasDelPlan(id))
  })
}

async function lanzarEscenasEnTanda(id: string, claves: ClaveDeEscena[]) {
  const s = db()
  // Todas en «generando» desde ya, para que la pantalla lo enseñe
  await Promise.all(claves.map(async (c) => {
    const previa = await leerJson<EstadoDeEscena>(s, `${carpeta(id)}/escenas/${c}.json`)
    await escribirJson(s, `${carpeta(id)}/escenas/${c}.json`, { ...escenaVacia(c), intentos: previa?.intentos ?? [], coste: previa?.coste ?? 0 })
  }))
  const cola = [...claves]
  await Promise.all([0, 1, 2].map(async () => {
    for (let c = cola.shift(); c; c = cola.shift()) {
      const claveEscena = c
      await new Promise<void>((resolve) => {
        if (!lanzar(`${id}:${claveEscena}`, () => generarEscena(id, claveEscena))) return resolve()
        enCurso.get(`${id}:${claveEscena}`)?.finally(resolve)
      })
    }
  }))
}

export async function lanzarEscena(id: string, claveEscena: ClaveDeEscena, instruccion?: string, opciones: { sinPersonas?: boolean } = {}): Promise<boolean> {
  if (enCurso.has(`${id}:${claveEscena}`)) return false
  const s = db()
  const previa = await leerJson<EstadoDeEscena>(s, `${carpeta(id)}/escenas/${claveEscena}.json`)
  await escribirJson(s, `${carpeta(id)}/escenas/${claveEscena}.json`, { ...escenaVacia(claveEscena, instruccion), intentos: previa?.intentos ?? [], coste: previa?.coste ?? 0 })
  return lanzar(`${id}:${claveEscena}`, () => generarEscena(id, claveEscena, instruccion?.slice(0, 600), opciones))
}

export async function lanzarTodasLasEscenas(id: string): Promise<boolean> {
  const claves = await escenasDelPlan(id)
  if (!claves.length) return false
  return lanzar(`${id}:escenas`, () => lanzarEscenasEnTanda(id, claves))
}

/** Lo que elige una persona en el editor: la escena que vale (de los intentos) y si un render sustituye a la foto real aunque el revisor no lo aprobara */
export async function elegirEscena(id: string, claveEscena: string, rutaElegida: string | null, aprobado?: boolean) {
  const s = db()
  const ruta = `${carpeta(id)}/escenas/${claveEscena}.json`
  const e = await leerJson<EstadoDeEscena>(s, ruta)
  if (!e) return
  if (rutaElegida !== null) {
    const i = e.intentos.find((x) => x.ruta === rutaElegida)
    if (!i) return
    e.elegida = i.ruta
    e.ancho = i.ancho
    e.alto = i.alto
  }
  if (aprobado !== undefined) e.aprobado = aprobado
  await escribirJson(s, ruta, e)
}

/* ======================================================================================================================= TEXTOS DE UNA IMAGEN */
const CLAVE_DE_IMAGEN: Partial<Record<IdImagen, keyof Plan>> = {
  beneficio: 'foto2', detalles: 'foto3', lifestyle: 'foto4', comparativa: 'foto5', uso: 'foto6', cierre: 'foto7', aplus1: 'aplus1', aplus2: 'aplus2', aplus3: 'aplus3', aplus4: 'aplus4',
}

/** Reescribe con la IA solo los textos de una imagen (≈ 1 céntimo): «más emocional», «más corto», «habla de…» */
export async function reescribirTextos(id: string, imagen: IdImagen, instruccion: string): Promise<Plan> {
  const s = db()
  const p = await leerProyecto(id)
  const plan = await leerJson<Plan>(s, `${carpeta(id)}/plan.json`)
  const k = CLAVE_DE_IMAGEN[imagen]
  if (!p || !plan || !k) throw new Error('Esta imagen no tiene textos que reescribir')
  const esquema = (ESQUEMA_PLAN as { properties: Record<string, unknown> }).properties[k]
  const { datos, coste } = await pedirJson<Plan[typeof k]>(MODELO_PLAN, INSTRUCCIONES_TEXTOS_DE_IMAGEN,
    `LO QUE SABEMOS DEL PRODUCTO:\n${loQueSabemos(p).slice(0, 8000)}\nHechos: ${plan.producto.hechos.join(' | ')}\nMarca de venta: ${plan.producto.marca}${await busquedasReales(p)}\n\nLO QUE PIDE EL EQUIPO: ${instruccion.slice(0, 600)}\n\nLOS TEXTOS DE LA IMAGEN:\n${JSON.stringify(plan[k])}`,
    esquema, 'low', 6000)
  const nuevo = { ...plan, [k]: conservar(plan[k], datos) } as Plan
  await escribirJson(s, `${carpeta(id)}/plan.json`, nuevo)
  await cambiarProyecto(id, (q) => { q.costeTextos = (q.costeTextos ?? 0) + coste })
  return nuevo
}

/* ======================================================================================================================= LOS IDIOMAS */
const rutaDeTextos = (id: string, idioma: Idioma) => `${carpeta(id)}/textos-${idioma}.json`

/** El estado de las traducciones, con los «traduciendo» caducados (un reinicio del servidor a medias) convertidos en error */
function traduccionesVigentes(p: Proyecto): Proyecto['traducciones'] {
  const salida: Proyecto['traducciones'] = {}
  for (const [i, t] of Object.entries(p.traducciones ?? {}) as Array<[Idioma, EstadoDeTraduccion]>) {
    salida[i] = t.estado === 'generando' && Date.now() - Date.parse(t.inicio) > CADUCIDAD_MS ? { ...t, estado: 'error', error: 'Se interrumpió (el servidor se reinició). Vuelve a lanzarla.' } : t
  }
  return salida
}

/** Una tanda de textos a la IA (traducir o acortar), con una segunda vuelta para los que no vuelvan: id → texto */
async function pedirTextos(sistema: string, contexto: string, items: Array<{ id: string } & Record<string, string | number>>): Promise<{ textos: Record<string, string>; coste: number }> {
  const salida: Record<string, string> = {}
  let coste = 0
  let faltan = items
  for (let vuelta = 0; vuelta < 2 && faltan.length; vuelta++) {
    const { datos, coste: c } = await pedirJson<{ textos: Array<{ id: string; texto: string }> }>(MODELO_PLAN, sistema, `${contexto}\n\nLOS TEXTOS:\n${JSON.stringify(faltan)}`, ESQUEMA_TRADUCCION, 'low', 16000)
    coste += c
    const pedidos = new Set(faltan.map((x) => x.id))
    for (const x of datos.textos ?? []) if (pedidos.has(x.id) && typeof x.texto === 'string' && x.texto.trim()) salida[x.id] = x.texto.trim()
    faltan = faltan.filter((x) => !salida[x.id])
  }
  return { textos: salida, coste }
}

/**
 * Traduce los textos de las imágenes a un idioma (gpt-6-sol, ≈ 3 céntimos el set entero): todos, o solo los pendientes (los nuevos y los que han
 * cambiado en español). Con las búsquedas reales de ese país si el ASIN tiene Brand Analytics allí, y una vuelta para acortar lo que no quepa.
 */
async function traducir(id: string, idioma: Idioma, todo: boolean) {
  const s = db()
  const d = datosDeIdioma(idioma)
  let coste = 0
  try {
    const p = await leerProyecto(id)
    const plan = await leerJson<Plan>(s, `${carpeta(id)}/plan.json`)
    if (!p || !plan) throw new Error('Primero hay que generar los textos en español')
    const previo = await leerJson<TextosDeIdioma>(s, rutaDeTextos(id, idioma))
    const todos = textosTraducibles(plan)
    const faltan = new Set(todo ? todos.map(([r]) => r) : pendientes(plan, previo))
    const lote = todos.filter(([r]) => faltan.has(r))
    const nuevos: Record<string, string> = {}
    if (lote.length) {
      const yaHechos = !todo && previo ? todos.filter(([r]) => !faltan.has(r) && previo.textos[r]).slice(0, 40).map(([r, es]) => `- «${es}» → «${previo.textos[r]}»`) : []
      const contexto = `EL PRODUCTO: ${plan.producto.nombre}. ${plan.producto.que_es}\nMarca (no se traduce): ${plan.producto.marca || p.marca}\nLo que sabemos: ${plan.producto.hechos.join(' | ')}` +
        `${await busquedasReales(p, d)}${yaHechos.length ? `\n\nTEXTOS DE ESTE PRODUCTO YA TRADUCIDOS (mantén el mismo vocabulario):\n${yaHechos.join('\n')}` : ''}`
      const t1 = await pedirTextos(instruccionesDeTraduccion(d.lengua, d.mercado, d.notas), contexto, lote.map(([r, es]) => ({ id: r, es })))
      coste += t1.coste
      Object.assign(nuevos, t1.textos)
      // Lo que se ha ido de largo no cabe en el hueco del español: una vuelta para acortarlo
      const largos = lote.filter(([r, es]) => nuevos[r] && demasiadoLargo(es, nuevos[r]))
      if (largos.length) {
        const t2 = await pedirTextos(instruccionesDeAcortar(d.lengua), `EL PRODUCTO: ${plan.producto.nombre}`, largos.map(([r, es]) => ({ id: r, texto: nuevos[r], max: Math.max(14, Math.round(es.length * 1.2)) })))
        coste += t2.coste
        for (const [r, x] of Object.entries(t2.textos)) if (x.length < nuevos[r].length) nuevos[r] = x
      }
      console.log(`[imagenes-listing] ${id} traducción ${idioma}: ${lote.length} textos (${largos.length} acortados), ${coste.toFixed(3)} $`)
    }
    const vivas = new Set(todos.map(([r]) => r))
    await conCandado(`${id}:textos-${idioma}`, async () => {
      // Se vuelve a leer: el equipo puede haber retocado otros textos mientras se traducía
      const actual = todo ? textosVacios() : ((await leerJson<TextosDeIdioma>(s, rutaDeTextos(id, idioma))) ?? textosVacios())
      for (const [r, es] of lote) if (nuevos[r]) { actual.textos[r] = nuevos[r]; actual.ia[r] = nuevos[r]; actual.origen[r] = es }
      for (const m of [actual.textos, actual.ia, actual.origen]) for (const r of Object.keys(m)) if (!vivas.has(r)) delete m[r]
      await escribirJson(s, rutaDeTextos(id, idioma), actual)
    })
    const sinHacer = lote.filter(([r]) => !nuevos[r]).length
    await cambiarProyecto(id, (q) => {
      const previa = q.traducciones?.[idioma]
      q.traducciones = { ...(q.traducciones ?? {}), [idioma]: { estado: 'lista', inicio: previa?.inicio ?? ahora(), fin: ahora(), coste: (previa?.coste ?? 0) + coste, ...(sinHacer ? { error: `${sinHacer} textos no han vuelto traducidos: vuelve a pulsar «Traducir lo que falta».` } : {}) } }
      q.costeTextos = (q.costeTextos ?? 0) + coste
    })
  } catch (e) {
    await cambiarProyecto(id, (q) => {
      const previa = q.traducciones?.[idioma]
      q.traducciones = { ...(q.traducciones ?? {}), [idioma]: { estado: 'error', inicio: previa?.inicio ?? ahora(), fin: ahora(), coste: (previa?.coste ?? 0) + coste, error: (e as Error).message.slice(0, 400) } }
      q.costeTextos = (q.costeTextos ?? 0) + coste
    })
  }
}

/** Lanza las traducciones (en paralelo, en segundo plano); devuelve los idiomas lanzados (los que ya estaban traduciéndose, no) */
export async function lanzarTraducciones(id: string, idiomas: Idioma[], todo: boolean): Promise<Idioma[]> {
  const libres = [...new Set(idiomas)].filter((i) => !enCurso.has(`${id}:traducir-${i}`))
  if (!libres.length) return []
  await cambiarProyecto(id, (q) => {
    const t = { ...(q.traducciones ?? {}) }
    for (const i of libres) t[i] = { estado: 'generando', inicio: ahora(), coste: t[i]?.coste ?? 0 }
    q.traducciones = t
  })
  for (const i of libres) lanzar(`${id}:traducir-${i}`, () => traducir(id, i, todo))
  return libres
}

/** Los retoques del editor en un idioma: solo las rutas cambiadas (así no pisa lo que haya traducido la IA mientras tanto) */
export async function guardarTextosDeIdioma(id: string, idioma: Idioma, cambios: Record<string, unknown>, origen: Record<string, unknown>) {
  const s = db()
  await conCandado(`${id}:textos-${idioma}`, async () => {
    const t = (await leerJson<TextosDeIdioma>(s, rutaDeTextos(id, idioma))) ?? textosVacios()
    for (const [r, x] of Object.entries(cambios).slice(0, 500)) if (esRutaDeTexto(r) && typeof x === 'string') t.textos[r] = x.slice(0, 2000)
    for (const [r, x] of Object.entries(origen).slice(0, 500)) if (esRutaDeTexto(r) && typeof x === 'string') t.origen[r] = x.slice(0, 2000)
    await escribirJson(s, rutaDeTextos(id, idioma), t)
  })
  const p = await leerProyecto(id)
  if (p && !p.traducciones?.[idioma]) await cambiarProyecto(id, (q) => { q.traducciones = { ...(q.traducciones ?? {}), [idioma]: { estado: 'lista', inicio: ahora(), fin: ahora(), coste: 0 } } })
}

/* ======================================================================================================================= COPIAR EL ESTILO DE UNA IMAGEN */
const opciones = (l: ReadonlyArray<{ id: string; nombre: string; detalle?: string }>) => l.map((o) => `${o.id} (${o.nombre}${o.detalle ? `: ${o.detalle}` : ''})`).join('; ')
const ids = (l: ReadonlyArray<{ id: string }>) => l.map((o) => o.id)

const ESQUEMA_ESTILO = {
  type: 'object', additionalProperties: false,
  properties: {
    pareja: { type: 'string', enum: PAREJAS.map((x) => x.id) }, mayusculas: { type: 'boolean' },
    oscuro: { type: 'string' }, acento: { type: 'string' }, claro: { type: 'string' },
    titular: { type: 'string', enum: ids(TITULARES) }, tarjeta: { type: 'string', enum: ids(TARJETAS) }, icono: { type: 'string', enum: ids(ICONOS_ESTILO) },
    franja: { type: 'string', enum: ids(FRANJAS) }, fondo: { type: 'string', enum: ids(FONDOS) }, escena: { type: 'string', enum: ids(ESCENAS_ESTILO) },
    comparativa: { type: 'string', enum: ids(COMPARATIVAS) }, pasos: { type: 'string', enum: ids(PASOS) }, detalles: { type: 'string', enum: ids(DETALLES) },
    radio: { type: 'number' }, sombras: { type: 'boolean' }, explicacion: { type: 'string' },
  },
  required: ['pareja', 'mayusculas', 'oscuro', 'acento', 'claro', 'titular', 'tarjeta', 'icono', 'franja', 'fondo', 'escena', 'comparativa', 'pasos', 'detalles', 'radio', 'sombras', 'explicacion'],
}

const INSTRUCCIONES_ESTILO = `Eres el director de arte de una agencia de Amazon. Te paso una imagen de listing (o de contenido A+) que le gusta al equipo. Describe su ESTILO
eligiendo, entre las opciones del editor, las que más se le parecen. No describas el producto: solo el diseño.
- pareja (tipografía de titulares y texto): ${PAREJAS.map((x) => `${x.id} (${x.nombre}: ${x.titulo.familia}${x.mayusculas ? ', en mayúsculas' : ''}; para ${x.para})`).join('; ')}
- mayusculas: si los titulares van en mayúsculas.
- oscuro, acento, claro: colores REALES de la imagen en #RRGGBB: oscuro = el de los textos y bandas oscuras; acento = el color vivo de cajas, iconos y detalles; claro = el fondo de las infografías.
- titular: ${opciones(TITULARES)}
- tarjeta (cómo son las cajas de texto): ${opciones(TARJETAS)}
- icono: ${opciones(ICONOS_ESTILO)}
- franja (la banda de iconos): ${opciones(FRANJAS)}
- fondo (de las infografías): ${opciones(FONDOS)}
- escena (cómo va el texto sobre las fotos): ${opciones(ESCENAS_ESTILO)}
- comparativa: ${opciones(COMPARATIVAS)}; pasos: ${opciones(PASOS)}; detalles: ${opciones(DETALLES)} (si la imagen no lo muestra, el que mejor encaje con su estilo)
- radio: lo redondeado de las esquinas, de 0 (rectas) a 60 (muy redondas). sombras: si hay sombras.
- explicacion: UNA frase en español de lo que has copiado («Tipografía condensada en mayúsculas, negro y amarillo, titulares en caja…»).`

/** El estilo de una imagen de ejemplo, traducido a los ajustes del editor (gpt-6-luna con visión, ≈ medio céntimo) */
export async function estiloDeImagen(id: string, imagen: Buffer): Promise<{ cambios: Partial<Diseno>; explicacion: string; coste: number }> {
  const contenido: Contenido = [{ type: 'text', text: 'LA IMAGEN DE EJEMPLO:' }, { type: 'image_url', image_url: { url: await comoDataUrl(imagen, 1280) } }]
  const { datos: r, coste } = await pedirJson<{
    pareja: string; mayusculas: boolean; oscuro: string; acento: string; claro: string; titular: Diseno['titular']; tarjeta: Diseno['tarjeta']; icono: Diseno['icono']
    franja: Diseno['franja']; fondo: Diseno['fondo']; escena: Diseno['escena']; comparativa: Diseno['comparativa']; pasos: Diseno['pasos']; detalles: Diseno['detalles']
    radio: number; sombras: boolean; explicacion: string
  }>(MODELO_JUEZ_GENERAL, INSTRUCCIONES_ESTILO, contenido, ESQUEMA_ESTILO, 'low', 4000)
  await cambiarProyecto(id, (q) => { q.costeTextos = (q.costeTextos ?? 0) + coste })
  const hex = (c: string, d: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toUpperCase() : d)
  return {
    cambios: {
      pareja: r.pareja, mayusculas: r.mayusculas, colores: { oscuro: hex(r.oscuro, '#1E1B18'), acento: hex(r.acento, '#F26212'), claro: hex(r.claro, '#FAF7F3') },
      titular: r.titular, tarjeta: r.tarjeta, icono: r.icono, franja: r.franja, fondo: r.fondo, escena: r.escena, comparativa: r.comparativa, pasos: r.pasos,
      detalles: r.detalles, radio: Math.max(0, Math.min(60, Math.round(r.radio))), sombras: r.sombras,
    },
    explicacion: r.explicacion.slice(0, 300),
    coste,
  }
}

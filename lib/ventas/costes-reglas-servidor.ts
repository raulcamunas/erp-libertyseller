/**
 * EL COGS QUE SALE DE UNAS REGLAS · LO QUE VA A LA TIENDA Y A LA BASE. SOLO SERVIDOR. Lo puro (las reglas y el cálculo) está en costes-reglas.ts.
 *
 * Para una cuenta con reglas (`ventas_costes_reglas`, migración 372): lee de su tienda PrestaShop el precio, la marca y el modelo de cada producto y talla
 * (SOLO LEE: products, combinations, manufacturers, tax_rules, taxes), saca el PVP con IVA, calcula el coste con las reglas y lo escribe en `ventas_costes`,
 * que es el COGS que usan el tablero, Productos, el P&L y la Buy Box.
 *
 *   · El PVP es el precio base de la tienda con su IVA, SIN rebajas: comprobado el 2 dic 2026, da el mismo PVP que Clac Clac en los 1.071 códigos que están
 *     en los dos (436 tenían una rebaja en marcha ese día y Clac Clac tampoco la cuenta).
 *   · Un SKU cuyo código ya no está en la tienda (producto retirado) conserva el coste que tenga: no se borra ni se inventa.
 *   · Un coste que alguien cambia a mano DESPUÉS de subir las reglas se respeta (se cuenta como «a mano»). Subir las reglas otra vez lo recalcula todo.
 *   · Solo se escribe lo que cambia al menos la «diferencia mínima» del Excel (1 céntimo).
 *
 * Corre cada 6 horas dentro del cron de ventas (app/api/ventas/cron) para las cuentas con el cálculo encendido, y cuando se pulsa en Configuración.
 */

import { createServiceClient } from '@/lib/supabase/service'
import { fetchAll } from '@/lib/supabase/paginacion'
import { isMissingSchema } from '@/lib/plataforma/eventos'
import { leerTodo, type ConexionPS } from '@/lib/prestashop/cliente'
import { claveDe } from '@/lib/prestashop/conexion'
import { olvidarCuenta } from './panel-servidor'
import { codigoDeSku, costeDe, normMarca, prepararReglas, redondear, referenciaDeSku, resumenDeReglas, type OrigenCoste, type ReglasCoste } from './costes-reglas'

export const MIGRACION_COSTES_REGLAS = 'Falta lanzar la migración 372 (COGS por reglas) en el editor SQL de Supabase.'
const CADA_HORAS = 6
/** PrestaShop: España es el país 6 en una instalación normal. Sin regla de IVA para España, el 21 % */
const PAIS_ESPANA = '6'
const IVA_POR_DEFECTO = 21

export interface ProductoTienda {
  pvp: number
  marca: string
  modelo: string
}

/** Un texto de PrestaShop que puede venir en varios idiomas ([{ id, value }]) o tal cual */
function textoPS(v: unknown): string {
  if (Array.isArray(v)) return textoPS((v[0] as { value?: unknown } | undefined)?.value)
  if (v && typeof v === 'object' && 'language' in v) return textoPS((v as { language: unknown }).language)
  return v == null ? '' : String(v)
}
const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

/**
 * El PVP, la marca y el modelo de cada talla («779490-39») y de cada producto («779490», el precio base sin el suplemento de la talla).
 * Lanza si la tienda no deja leer algo: un PVP a medias no sirve para poner costes.
 */
export async function leerTiendaParaCostes(c: ConexionPS): Promise<{ porReferencia: Map<string, ProductoTienda>; porCodigo: Map<string, ProductoTienda>; productos: number; tallas: number }> {
  const [productos, tallas, fabricantes, reglasIva, tasas] = await Promise.all([
    leerTodo(c, 'products', ['id', 'reference', 'price', 'id_manufacturer', 'id_tax_rules_group', 'name', 'supplier_reference', 'mpn']),
    leerTodo(c, 'combinations', ['id', 'id_product', 'reference', 'price', 'supplier_reference', 'mpn']),
    leerTodo(c, 'manufacturers', ['id', 'name']),
    leerTodo(c, 'tax_rules', ['id_tax_rules_group', 'id_country', 'id_tax']),
    leerTodo(c, 'taxes', ['id', 'rate']),
  ])
  const tasa = new Map(tasas.map((t) => [String(t.id), num(t.rate)]))
  const ivaDeGrupo = new Map<string, number>()
  for (const r of reglasIva) if (String(r.id_country) === PAIS_ESPANA) ivaDeGrupo.set(String(r.id_tax_rules_group), tasa.get(String(r.id_tax)) ?? IVA_POR_DEFECTO)
  const marca = new Map(fabricantes.map((f) => [String(f.id), textoPS(f.name)]))

  const porProducto = new Map<string, { base: number; iva: number; marca: string; modelo: string; codigo: string | null }>()
  const porCodigo = new Map<string, ProductoTienda>()
  for (const p of productos) {
    const iva = ivaDeGrupo.get(String(p.id_tax_rules_group)) ?? IVA_POR_DEFECTO
    const ref = String(p.reference ?? '').trim()
    const codigo = /^\d{1,6}$/.test(ref) ? ref.padStart(6, '0') : null
    const info = { base: num(p.price), iva, marca: marca.get(String(p.id_manufacturer)) ?? '', modelo: [textoPS(p.name), textoPS(p.supplier_reference), textoPS(p.mpn)].join(' '), codigo }
    porProducto.set(String(p.id), info)
    if (codigo && info.base > 0) porCodigo.set(codigo, { pvp: redondear(info.base * (1 + iva / 100)), marca: info.marca, modelo: info.modelo })
  }
  const porReferencia = new Map<string, ProductoTienda>()
  for (const t of tallas) {
    const p = porProducto.get(String(t.id_product))
    const ref = referenciaDeSku(String(t.reference ?? ''))
    if (!p || !ref) continue
    const pvp = redondear((p.base + num(t.price)) * (1 + p.iva / 100))
    if (!(pvp > 0)) continue
    const prod = { pvp, marca: p.marca, modelo: `${p.modelo} ${textoPS(t.supplier_reference)} ${textoPS(t.mpn)}` }
    porReferencia.set(ref, prod)
    // Un producto sin referencia propia toma el código de sus tallas («001959-40» → «001959»), con el precio base
    const codigo = ref.split('-')[0]
    // (con precio base 0 —todo el precio en la talla, como 426046—, el de la primera talla)
    if (!porCodigo.has(codigo)) porCodigo.set(codigo, p.base > 0 ? { pvp: redondear(p.base * (1 + p.iva / 100)), marca: p.marca, modelo: p.modelo } : prod)
  }
  return { porReferencia, porCodigo, productos: productos.length, tallas: tallas.length }
}

/* ------------------------------------------------------------------ */
/* El cálculo de una cuenta                                            */
/* ------------------------------------------------------------------ */

export interface PasadaCostes {
  at: string
  aplicada: boolean
  /** SKU de la cuenta (con coste o en el catálogo de Amazon) */
  skus: number
  /** …cuyo producto está en la tienda */
  enTienda: number
  /** …cuyo código ya no está en la tienda: conservan su coste */
  sinTienda: number
  /** …que no empiezan por un código de artículo */
  sinCodigo: number
  /** ya tenían coste y cambia */
  cambian: number
  /** no tenían coste */
  nuevos: number
  iguales: number
  /** cambiados a mano después de subir las reglas: se respetan */
  aMano: number
  porOrigen: Partial<Record<OrigenCoste, number>>
  /** Las marcas de la tienda que no tienen tabla ni % propio (van al % general), con cuántos SKU */
  marcasSinTabla: Array<[string, number]>
  /** Los cambios más grandes primero, y después los nuevos */
  ejemplos: Array<{ sku: string; antes: number | null; ahora: number; pvp: number; marca: string; origen: OrigenCoste; detalle: string }>
  error?: string
}

/** Una fila del cálculo para el CSV: sku, marca, pvp, coste actual, coste por reglas, origen, detalle, qué pasa */
export type FilaCalculo = [string, string, number, number | null, number, OrigenCoste, string, 'cambia' | 'nuevo' | 'igual' | 'a mano']

interface FilaReglas {
  connection_id: string
  activo: boolean
  reglas: ReglasCoste
  fichero: string | null
  reglas_at: string
  ultima_pasada_at: string | null
  ultima_pasada: PasadaCostes | null
}

async function filaDeReglas(connectionId: string): Promise<FilaReglas | null> {
  const { data, error } = await createServiceClient()
    .from('ventas_costes_reglas')
    .select('connection_id, activo, reglas, fichero, reglas_at, ultima_pasada_at, ultima_pasada')
    .eq('connection_id', connectionId)
    .maybeSingle()
  if (error) {
    if (isMissingSchema(error)) throw new Error(MIGRACION_COSTES_REGLAS)
    throw error
  }
  return (data as FilaReglas | null) ?? null
}

async function tiendaDeLaCuenta(connectionId: string): Promise<ConexionPS> {
  const { data } = await createServiceClient().from('amazon_connections').select('client_id').eq('id', connectionId).maybeSingle()
  const clientId = (data as { client_id?: string } | null)?.client_id
  const c = clientId ? await claveDe(clientId) : null
  if (!c) throw new Error('Este cliente no tiene su tienda PrestaShop conectada (Auditor de stock → Conexión con la tienda).')
  return c
}

/**
 * Calcula el coste de cada SKU de la cuenta con sus reglas y, si `aplicar`, escribe los que cambian. Devuelve el resumen y, si se pide, todas las filas
 * (para el CSV de «Probar»).
 */
export async function calcularCostesPorReglas(connectionId: string, opciones: { aplicar: boolean; filas?: boolean }): Promise<{ pasada: PasadaCostes; filas?: FilaCalculo[] }> {
  const fila = await filaDeReglas(connectionId)
  if (!fila) throw new Error('Esta cuenta no tiene reglas de coste: sube primero el Excel.')
  const reglas = prepararReglas(fila.reglas)
  const minimo = Math.max(0, fila.reglas.diferenciaMinima ?? 0.01)
  const tienda = await leerTiendaParaCostes(await tiendaDeLaCuenta(connectionId))
  if (!tienda.porReferencia.size && !tienda.porCodigo.size) throw new Error('La tienda no ha devuelto ningún producto con precio.')

  const s = createServiceClient()
  const [costes, listings] = await Promise.all([
    fetchAll<{ sku: string; coste: number; updated_by: string | null; updated_at: string }>((a, b) =>
      s.from('ventas_costes').select('sku, coste, updated_by, updated_at').eq('connection_id', connectionId).order('sku').range(a, b)
    ),
    fetchAll<{ sku: string }>((a, b) => s.from('amazon_listings').select('sku').eq('connection_id', connectionId).order('id').range(a, b)),
  ])
  const actual = new Map(costes.map((c) => [c.sku, c]))
  const skus = [...new Set([...costes.map((c) => c.sku), ...listings.map((l) => l.sku)].filter(Boolean))]
  const reglasDesde = new Date(fila.reglas_at).getTime()

  const p: PasadaCostes = { at: new Date().toISOString(), aplicada: opciones.aplicar, skus: skus.length, enTienda: 0, sinTienda: 0, sinCodigo: 0, cambian: 0, nuevos: 0, iguales: 0, aMano: 0, porOrigen: {}, marcasSinTabla: [], ejemplos: [] }
  const sinTabla = new Map<string, number>()
  const filas: FilaCalculo[] = []
  const cambios: Array<PasadaCostes['ejemplos'][number]> = []
  for (const sku of skus) {
    const codigo = codigoDeSku(sku)
    if (!codigo) {
      p.sinCodigo++
      continue
    }
    const ref = referenciaDeSku(sku)
    const prod = (ref ? tienda.porReferencia.get(ref) : undefined) ?? tienda.porCodigo.get(codigo)
    if (!prod) {
      p.sinTienda++
      continue
    }
    const r = costeDe(reglas, prod.marca, prod.pvp, prod.modelo)
    if (!r) {
      p.sinTienda++
      continue
    }
    p.enTienda++
    p.porOrigen[r.origen] = (p.porOrigen[r.origen] ?? 0) + 1
    if (r.origen === 'general') sinTabla.set(normMarca(prod.marca) || '(sin marca)', (sinTabla.get(normMarca(prod.marca) || '(sin marca)') ?? 0) + 1)
    const antes = actual.get(sku)
    const previo = antes ? Number(antes.coste) : null
    let que: FilaCalculo[7]
    if (antes?.updated_by && new Date(antes.updated_at).getTime() > reglasDesde) {
      p.aMano++
      que = 'a mano'
    } else if (previo != null && Math.abs(previo - r.coste) < minimo - 1e-6) {
      p.iguales++
      que = 'igual'
    } else {
      if (previo == null) p.nuevos++
      else p.cambian++
      que = previo == null ? 'nuevo' : 'cambia'
      cambios.push({ sku, antes: previo, ahora: r.coste, pvp: prod.pvp, marca: prod.marca, origen: r.origen, detalle: r.detalle })
    }
    if (opciones.filas) filas.push([sku, prod.marca, prod.pvp, previo, r.coste, r.origen, r.detalle, que])
  }
  p.marcasSinTabla = [...sinTabla.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30)
  p.ejemplos = [...cambios]
    .sort((a, b) => (a.antes == null ? 1 : 0) - (b.antes == null ? 1 : 0) || Math.abs(b.ahora - (b.antes ?? 0)) - Math.abs(a.ahora - (a.antes ?? 0)))
    .slice(0, 60)

  if (opciones.aplicar) {
    const ahora = new Date().toISOString()
    const filasCoste = cambios.map((c) => ({ connection_id: connectionId, sku: c.sku, coste: c.ahora, updated_by: null, updated_at: ahora }))
    for (let i = 0; i < filasCoste.length; i += 500) {
      const { error } = await s.from('ventas_costes').upsert(filasCoste.slice(i, i + 500), { onConflict: 'connection_id,sku' })
      if (error) throw error
    }
    if (filasCoste.length) olvidarCuenta(connectionId)
    const { error } = await s.from('ventas_costes_reglas').update({ ultima_pasada_at: p.at, ultima_pasada: p }).eq('connection_id', connectionId)
    if (error) throw error
  }
  return { pasada: p, filas: opciones.filas ? filas : undefined }
}

/* ------------------------------------------------------------------ */
/* Lo que usa la pantalla                                              */
/* ------------------------------------------------------------------ */

export interface EstadoCostesReglas {
  tabla: boolean
  reglas: (ReturnType<typeof resumenDeReglas> & { fichero: string | null; subidas: string }) | null
  activo: boolean
  ultimaPasada: PasadaCostes | null
  cadaHoras: number
}

export async function estadoCostesPorReglas(connectionId: string): Promise<EstadoCostesReglas> {
  try {
    const f = await filaDeReglas(connectionId)
    return {
      tabla: true,
      reglas: f ? { ...resumenDeReglas(f.reglas), fichero: f.fichero, subidas: f.reglas_at } : null,
      activo: f?.activo ?? false,
      ultimaPasada: f?.ultima_pasada ?? null,
      cadaHoras: CADA_HORAS,
    }
  } catch (e) {
    if (e instanceof Error && e.message === MIGRACION_COSTES_REGLAS) return { tabla: false, reglas: null, activo: false, ultimaPasada: null, cadaHoras: CADA_HORAS }
    throw e
  }
}

/** Guarda unas reglas nuevas (ya leídas y comprobadas). No las enciende: eso se hace aparte, después de probarlas */
export async function guardarReglasDeCoste(connectionId: string, reglas: ReglasCoste, fichero: string | null, userId: string): Promise<void> {
  const { error } = await createServiceClient()
    .from('ventas_costes_reglas')
    .upsert({ connection_id: connectionId, reglas, fichero, reglas_at: new Date().toISOString(), reglas_by: userId }, { onConflict: 'connection_id' })
  if (error) {
    if (isMissingSchema(error)) throw new Error(MIGRACION_COSTES_REGLAS)
    throw error
  }
}

export async function encenderCostesPorReglas(connectionId: string, activo: boolean): Promise<void> {
  const { data, error } = await createServiceClient().from('ventas_costes_reglas').update({ activo }).eq('connection_id', connectionId).select('connection_id')
  if (error) {
    if (isMissingSchema(error)) throw new Error(MIGRACION_COSTES_REGLAS)
    throw error
  }
  if (!data?.length) throw new Error('Esta cuenta no tiene reglas de coste: sube primero el Excel.')
}

/* ------------------------------------------------------------------ */
/* El cron                                                             */
/* ------------------------------------------------------------------ */

/**
 * Las cuentas con el cálculo encendido y sin pasada en las últimas 6 horas: calcula y escribe. Un fallo de una cuenta queda en su `ultima_pasada` (con la hora,
 * para no reintentarlo en cada vuelta del cron) y no para a las demás. Sin la migración 372 no hace nada.
 */
export async function pasadaCostesPorReglas(): Promise<string[]> {
  const s = createServiceClient()
  const { data, error } = await s.from('ventas_costes_reglas').select('connection_id, ultima_pasada_at').eq('activo', true)
  if (error) {
    if (isMissingSchema(error)) return []
    throw error
  }
  const limite = Date.now() - CADA_HORAS * 3_600_000
  const hechos: string[] = []
  for (const f of (data ?? []) as Array<{ connection_id: string; ultima_pasada_at: string | null }>) {
    if (f.ultima_pasada_at && new Date(f.ultima_pasada_at).getTime() > limite) continue
    try {
      const { pasada } = await calcularCostesPorReglas(f.connection_id, { aplicar: true })
      hechos.push(`costes por reglas: ${pasada.cambian + pasada.nuevos} escritos de ${pasada.enTienda}`)
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : String(e)
      const at = new Date().toISOString()
      await s
        .from('ventas_costes_reglas')
        .update({ ultima_pasada_at: at, ultima_pasada: { at, aplicada: false, skus: 0, enTienda: 0, sinTienda: 0, sinCodigo: 0, cambian: 0, nuevos: 0, iguales: 0, aMano: 0, porOrigen: {}, marcasSinTabla: [], ejemplos: [], error: mensaje } satisfies PasadaCostes })
        .eq('connection_id', f.connection_id)
      hechos.push(`costes por reglas: ${mensaje}`)
    }
  }
  return hechos
}

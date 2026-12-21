/**
 * EL HELIUM 10 DE UN PRODUCTO, EL MISMO EN PPC Y EN SEO. SOLO SERVIDOR. No toca Amazon.
 *
 * Raúl (21 dic 2026): «si está subido a un lado, que ya se quede subido en este». El Cerebro y el ASIN Grabber se guardan una vez por producto y país en
 * seo_helium_importaciones (lib/seo/helium-servidor.ts), se suban donde se suban, y manda siempre el último.
 */
import { AdsError } from './oauth'
import { marketplaceDePais } from './cuenta'
import type { FilaCerebro, FilaGrabber } from './helium10'
import { cuentasSeoDeClientes, type CuentaDeSeo } from '@/lib/seo/datos'
import { borrarImportacion, guardarGrabber, guardarImportacion, heliumGuardadoDe, type HeliumGuardado } from '@/lib/seo/helium-servidor'
import { isMissingSchema } from '@/lib/plataforma/eventos'

export type HeliumDelProducto = { cerebro?: HeliumGuardado; grabber?: HeliumGuardado }

/** La cuenta de vendedor (SEO) que corresponde a una cuenta de anunciante: mismo cliente y mismo país. null si no está conectada */
export async function cuentaSeoDe(cuenta: { clienteAmazonId: string | null; pais: string }): Promise<CuentaDeSeo | null> {
  const mkt = marketplaceDePais(cuenta.pais)
  if (!cuenta.clienteAmazonId || !mkt) return null
  return ((await cuentasSeoDeClientes([cuenta.clienteAmazonId])).get(cuenta.clienteAmazonId) ?? []).find((c) => c.marketplaceId === mkt) ?? null
}

/** Lo que hay subido de cada producto de la cuenta (por ASIN). `sePuede`: false sin cuenta de vendedor conectada en el país (no hay dónde guardarlo) */
export async function heliumDeLaCuenta(cuenta: { clienteAmazonId: string | null; pais: string }): Promise<{ sePuede: boolean; porAsin: Record<string, HeliumDelProducto> }> {
  const seo = await cuentaSeoDe(cuenta)
  return seo ? { sePuede: true, porAsin: await heliumGuardadoDe(seo) } : { sePuede: false, porAsin: {} }
}

export interface HeliumSubido {
  cerebro?: readonly FilaCerebro[]
  ficheroCerebro?: string | null
  grabber?: readonly FilaGrabber[]
  ficheroGrabber?: string | null
}

const SIN_NOMBRE = 'Subido desde Marketing Test'

/**
 * Guarda lo que venga (cada fichero por su lado: si uno falla, el otro queda guardado). `sinRepetir`: no vuelve a guardar el mismo fichero (nombre y filas) de
 * las últimas 24 horas (la vista clásica lo manda entero cada vez que se propone).
 */
export async function guardarHelium(seo: CuentaDeSeo, asin: string, h: HeliumSubido, userId: string, sinRepetir = false): Promise<{ guardados: Array<'cerebro' | 'grabber'>; errores: string[] }> {
  const guardados: Array<'cerebro' | 'grabber'> = []
  const errores: string[] = []
  const ya = sinRepetir ? ((await heliumGuardadoDe(seo, asin))[asin] ?? {}) : {}
  const repetido = (g: HeliumGuardado | undefined, fichero: string, filas: number) => !!g && g.fichero === fichero && g.filas === filas && Date.now() - Date.parse(g.subidoAt) < 86_400_000
  const guardar = async (cual: 'cerebro' | 'grabber', fichero: string, filas: number, f: () => Promise<unknown>, migracion: string) => {
    if (repetido(ya[cual], fichero, filas)) return
    try {
      await f()
      guardados.push(cual)
    } catch (e) {
      console.error(`Helium 10: guardar el ${cual}:`, e)
      errores.push(isMissingSchema(e) ? `falta lanzar la migración ${migracion} en Supabase` : ((e as { message?: string } | null)?.message ?? 'error desconocido'))
    }
  }
  if (h.cerebro?.length) {
    const filas = h.cerebro.map((f) => ({ keyword: f.keyword, volumen: f.volumen, cerebroIq: f.cerebroIq ?? null, tendencia: f.tendencia ?? null, competidores: f.competidores, densidad: f.densidad, pujaSugerida: f.pujaSugerida, rangoOrganico: f.rankingOrganico, rangoPatrocinado: f.rangoPatrocinado ?? null, rangosRivales: f.rangosRivales ?? {} }))
    // Los rivales del Cerebro multi-ASIN: SEO los ofrece para seguirlos en «Competencia»
    const asinsRivales = [...new Set(h.cerebro.flatMap((f) => Object.keys(f.rangosRivales ?? {})))].filter((a) => a !== asin)
    const fichero = h.ficheroCerebro || SIN_NOMBRE
    await guardar('cerebro', fichero, filas.length, () => guardarImportacion(seo, { asin, tipo: 'cerebro', fichero, filas, asinsRivales, userId }), '312')
  }
  if (h.grabber?.length) {
    const fichero = h.ficheroGrabber || SIN_NOMBRE
    await guardar('grabber', fichero, h.grabber.length, () => guardarGrabber(seo, { asin, fichero, filas: h.grabber!, userId }), '403')
  }
  return { guardados, errores }
}

/** Guardar desde la pantalla de PPC: devuelve lo que queda subido del producto */
export async function subirHelium(cuenta: { clienteAmazonId: string | null; pais: string }, asin: string, h: HeliumSubido, userId: string): Promise<{ guardados: Array<'cerebro' | 'grabber'>; errores: string[]; producto: HeliumDelProducto }> {
  const seo = await cuentaSeoDe(cuenta)
  if (!seo) throw new AdsError('este país no tiene la cuenta de vendedor conectada')
  const r = await guardarHelium(seo, asin, h, userId)
  return { ...r, producto: (await heliumGuardadoDe(seo, asin))[asin] ?? {} }
}

/** Quitar un fichero subido (también deja de estar en SEO). Si había uno anterior, vuelve a ser el que se usa */
export async function quitarHelium(cuenta: { clienteAmazonId: string | null; pais: string }, asin: string, id: string): Promise<HeliumDelProducto> {
  const seo = await cuentaSeoDe(cuenta)
  if (!seo) throw new AdsError('este país no tiene la cuenta de vendedor conectada')
  const antes = (await heliumGuardadoDe(seo, asin))[asin] ?? {}
  // Solo el fichero que se está enseñando de ESTE producto
  if (antes.cerebro?.id !== id && antes.grabber?.id !== id) throw new AdsError('Ese fichero ya no es el último de este producto: vuelve a abrir el panel.')
  await borrarImportacion(seo, id)
  return (await heliumGuardadoDe(seo, asin))[asin] ?? {}
}

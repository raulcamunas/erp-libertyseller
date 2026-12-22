import { leerFilaReposicion, leerFilasSku } from '@/lib/fba/ajustes-datos'
import { ajustesDesdeFila } from '@/lib/fba/ajustes-reposicion'
import type { ClienteDeBase } from '@/lib/fba/cajas'
import { CLIENTE_ABRIL, SKU_DE_AMAZON, armarStock, type ExistenciaBya, type ProductoBya, type StockDelAlmacen } from './stock'

/**
 * LA API DE BYA PLATFORM (Almacén Dantec). SOLO SERVIDOR. La clave va en la variable BYA_API_KEY de Easypanel, nunca en el código ni en la base.
 *
 * Cómo se llama (lo confirmó Daniel, de Bizarros Y Atrevidos, el 22 dic 2026): POST /integrations/v1/execute con {operation, arguments: {path, query}}.
 * Las existencias piden el almacén y `kind: 'stock'` en `path`, y el cliente y la página en `query`. Cualquier fallo de formato contesta 400
 * `invalid_request` sin más detalle.
 *
 * La clave de Dantec también deja crear y editar productos: aquí solo se llaman las operaciones de LEER de la lista de abajo.
 */

const BASE = 'https://pro-mcp.bizarrosyatrevidos.com/integrations/v1'
/** «Almacen Dantec 1» (ALM1), el único que tiene asignado la clave */
const ALMACEN = { id: 'b04bb81d-9c31-431f-8f98-edf34ba4c04b', nombre: 'Almacen Dantec 1' }
/** El cliente de Dantec dueño de la mercancía (Bizarros Y Atrevidos SL, que lleva lo de Abril Store) */
const CLIENTE_EN_BYA = '124fcb97-3904-5ae4-afd0-50830bd868b1'
const POR_PAGINA = 100
const MAX_PAGINAS = 20

const SOLO_LEER = new Set(['inventory__CatalogueController_list', 'inventory__StockController_list'])

export const hayClaveBya = (): boolean => Boolean(process.env.BYA_API_KEY?.trim())

class ErrorDeBya extends Error {}

async function ejecutar(operation: string, args: Record<string, unknown>): Promise<unknown> {
  if (!SOLO_LEER.has(operation)) throw new ErrorDeBya(`Operación no permitida: ${operation}`)
  const clave = process.env.BYA_API_KEY?.trim()
  if (!clave) throw new ErrorDeBya('Falta la clave de BYA (BYA_API_KEY).')
  const r = await fetch(`${BASE}/execute`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ operation, arguments: args }),
    cache: 'no-store',
    signal: AbortSignal.timeout(20_000),
  })
  const j = (await r.json().catch(() => null)) as { data?: unknown; error?: string } | null
  if (r.status === 401 || r.status === 403) throw new ErrorDeBya('BYA no acepta la clave: puede que haya caducado o que le falte el permiso.')
  if (!r.ok || !j || j.error) throw new ErrorDeBya(`BYA ha contestado ${r.status}${j?.error ? ` (${j.error})` : ''}.`)
  return j.data
}

const lista = <T,>(data: unknown): T[] => (Array.isArray(data) ? (data as T[]) : Array.isArray((data as { content?: unknown })?.content) ? ((data as { content: T[] }).content) : [])

async function leerExistencias(): Promise<ExistenciaBya[]> {
  const todas: ExistenciaBya[] = []
  for (let page = 0; page < MAX_PAGINAS; page++) {
    const data = await ejecutar('inventory__StockController_list', {
      path: { warehouse: ALMACEN.id, kind: 'stock' },
      query: { customerId: CLIENTE_EN_BYA, page, size: POR_PAGINA },
    })
    const filas = lista<ExistenciaBya>(data)
    todas.push(...filas)
    if (filas.length < POR_PAGINA) break
  }
  return todas
}

/** Unidades por caja de cada SKU de Amazon: el múltiplo del producto (Remesas → Múltiplos) o, si no tiene, el de todo el catálogo */
async function leerMultiplos(service: ClienteDeBase): Promise<Record<string, number | null>> {
  const skus = Object.values(SKU_DE_AMAZON)
  const [filas, repo] = await Promise.all([leerFilasSku(service, CLIENTE_ABRIL, skus), leerFilaReposicion(service, CLIENTE_ABRIL)])
  const delCatalogo = ajustesDesdeFila(repo.fila, null).multiploCaja
  const porSku = new Map(filas.filas.map((f) => [f.sku, f.unidades_caja]))
  return Object.fromEntries(skus.map((s) => [s, porSku.get(s) ?? delCatalogo ?? null]))
}

export type LecturaDelAlmacen =
  | { ok: true; almacen: string; leidoEn: string; stock: StockDelAlmacen }
  | { ok: false; sinClave: boolean; mensaje: string }

export async function leerAlmacenDantec(service: ClienteDeBase): Promise<LecturaDelAlmacen> {
  if (!hayClaveBya()) return { ok: false, sinClave: true, mensaje: 'Falta la clave de BYA.' }
  try {
    const [catalogo, existencias, multiplos] = await Promise.all([
      ejecutar('inventory__CatalogueController_list', {}).then((d) => lista<ProductoBya>(d)),
      leerExistencias(),
      leerMultiplos(service),
    ])
    return { ok: true, almacen: ALMACEN.nombre, leidoEn: new Date().toISOString(), stock: armarStock(catalogo, existencias, multiplos) }
  } catch (e) {
    const mensaje = e instanceof ErrorDeBya ? e.message : e instanceof Error && e.name === 'TimeoutError' ? 'BYA no ha contestado en 20 segundos.' : 'No se ha podido leer el almacén.'
    if (!(e instanceof ErrorDeBya)) console.error('[almacen-dantec]', e)
    return { ok: false, sinClave: false, mensaje }
  }
}

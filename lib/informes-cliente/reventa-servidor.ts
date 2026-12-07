import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import type { DatosReventa } from './tipos'

/**
 * LO QUE IMPORTA EN UNA CUENTA DE REVENTA O ARBITRAJE (Raúl, 7 dic 2026: «enfocados a la Buy Box, a cuándo están subiendo o bajando, cuánto deberían
 * tener de stock»). SOLO SERVIDOR, solo lectura:
 *   · Buy Box y precios: el estado de hoy de cada oferta (bb_estado) y lo que pasó en el periodo (bb_eventos: la ganó, la perdió, el motor cambió el
 *     precio, subiendo o bajando).
 *   · Stock y reposición: la última pasada del planificador de Remesas (fba_plan_ultima: vendibles, en camino, cobertura, roturas) y el próximo envío
 *     propuesto (fba_envios_propuestos).
 * Si un módulo no tiene datos de ese cliente (Buy Box sin vigilar, Remesas sin plan), su parte sale null y el informe no la enseña.
 */
/** La Buy Box de cada oferta ahora mismo, por «marketplace|sku» (para la columna de cada producto) */
export type BuyBoxPorSku = Map<string, { nuestra: boolean; precioNuestro: number | null; precioBuybox: number | null }>

/**
 * `excluirSkus`: en un cliente mixto, los SKU de sus marcas propias (la Buy Box de su propia marca no se disputa: no cuenta en el porcentaje).
 */
export async function datosReventa(p: { amazonClientId: string; conexiones: string[]; desde: string; hasta: string; titulos: Record<string, string>; excluirSkus?: ReadonlySet<string> }): Promise<{ datos: DatosReventa; porSku: BuyBoxPorSku }> {
  const s = createServiceClient()
  const porSku: BuyBoxPorSku = new Map()
  const [buybox, stock] = await Promise.all([buyBox(s, p, porSku).catch(() => null), stockYReposicion(s, p.amazonClientId).catch(() => null)])
  return { datos: { buybox, stock }, porSku }
}

type Servicio = ReturnType<typeof createServiceClient>

async function todas<T>(f: (d: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, tope = 20_000): Promise<T[]> {
  const out: T[] = []
  for (let d = 0; d < tope; d += 1000) {
    const { data, error } = await f(d)
    if (error) throw error
    const filas = (data ?? []) as T[]
    out.push(...filas)
    if (filas.length < 1000) break
  }
  return out
}

async function buyBox(s: Servicio, p: { conexiones: string[]; desde: string; hasta: string; titulos: Record<string, string>; excluirSkus?: ReadonlySet<string> }, porSku: BuyBoxPorSku): Promise<DatosReventa['buybox']> {
  if (!p.conexiones.length) return null
  const fuera = (sku: string) => Boolean(p.excluirSkus?.has(sku))
  const [todosEstados, todosEventos] = await Promise.all([
    todas<{ sku: string; marketplace_id: string | null; buybox: string | null; leido_at: string | null; precio_nuestro: number | null; precio_buybox: number | null }>((d) =>
      s.from('bb_estado').select('sku, marketplace_id, buybox, leido_at, precio_nuestro, precio_buybox').in('connection_id', p.conexiones).not('leido_at', 'is', null).order('connection_id').order('sku').range(d, d + 999),
    ),
    todas<{ tipo: string; sku: string; asin: string | null; precio_antes: number | null; precio_despues: number | null }>((d) =>
      s
        .from('bb_eventos')
        .select('tipo, sku, asin, precio_antes, precio_despues')
        .in('connection_id', p.conexiones)
        .in('tipo', ['gana', 'pierde', 'precio'])
        .gte('at', `${p.desde}T00:00:00Z`)
        .lte('at', `${p.hasta}T23:59:59Z`)
        .order('id')
        .range(d, d + 999),
    ),
  ])
  // ¿Pone precios nuestro motor? Vigilando, en modo activo y con algún producto en dinámico (si no, la Buy Box la mueve otro: el repricer de Amazon, a mano…)
  const [{ data: configs }, { count: dinamicos }] = await Promise.all([
    s.from('bb_config').select('vigilar, modo').in('connection_id', p.conexiones),
    s.from('bb_productos').select('sku', { count: 'exact', head: true }).in('connection_id', p.conexiones).eq('dinamico', true),
  ])
  const motorActivo = ((configs ?? []) as Array<{ vigilar: boolean; modo: string }>).some((c) => c.vigilar && c.modo === 'activo') && (dinamicos ?? 0) > 0
  const estados = todosEstados.filter((e) => !fuera(e.sku))
  const eventos = todosEventos.filter((e) => !fuera(e.sku))
  for (const e of estados)
    porSku.set(`${e.marketplace_id ?? ''}|${e.sku}`, { nuestra: e.buybox === 'nuestra', precioNuestro: e.precio_nuestro != null ? Number(e.precio_nuestro) : null, precioBuybox: e.precio_buybox != null ? Number(e.precio_buybox) : null })
  if (!estados.length && !eventos.length) return null
  const nuestras = estados.filter((e) => e.buybox === 'nuestra').length
  const precios = eventos.filter((e) => e.tipo === 'precio' && e.precio_antes != null && e.precio_despues != null)
  const subidas = precios.filter((e) => Number(e.precio_despues) > Number(e.precio_antes))
  const bajadas = precios.filter((e) => Number(e.precio_despues) < Number(e.precio_antes))
  // Ejemplos: los cambios más grandes, con el nombre del producto (nunca el código)
  const ejemplos = [...precios]
    .sort((a, b) => Math.abs(Number(b.precio_despues) - Number(b.precio_antes)) - Math.abs(Number(a.precio_despues) - Number(a.precio_antes)))
    .filter((e, i, xs) => xs.findIndex((x) => x.sku === e.sku) === i)
    .slice(0, 4)
    .map((e) => ({ producto: p.titulos[e.sku] ?? 'Un producto del catálogo', antes: Number(e.precio_antes), despues: Number(e.precio_despues) }))
  const ultima = estados.reduce<string | null>((m, e) => (e.leido_at && (!m || e.leido_at > m) ? e.leido_at : m), null)
  return {
    ofertas: estados.length,
    nuestras,
    pct: estados.length ? nuestras / estados.length : null,
    ganadas: eventos.filter((e) => e.tipo === 'gana').length,
    perdidas: eventos.filter((e) => e.tipo === 'pierde').length,
    cambiosPrecio: precios.length,
    subidas: subidas.length,
    bajadas: bajadas.length,
    ejemplos,
    leidoAt: ultima,
    motorActivo,
  }
}

async function stockYReposicion(s: Servicio, amazonClientId: string): Promise<DatosReventa['stock']> {
  const [{ data: plan }, { data: envios }] = await Promise.all([
    s.from('fba_plan_ultima').select('calculado_at, resumen').eq('client_id', amazonClientId).maybeSingle(),
    s.from('fba_envios_propuestos').select('salir_antes_de, unidades, estado').eq('client_id', amazonClientId).in('estado', ['nuevo', 'hablado', 'esperando_cliente', 'en_preparacion']).order('salir_antes_de').limit(1),
  ])
  const r = (plan as { calculado_at: string | null; resumen: Record<string, unknown> | null } | null)?.resumen
  // Sin plan o con un plan vacío (ninguna referencia, nada en Amazon): no hay nada que contar
  if (!r || (!Number(r.referencias) && !Number(r.vendibles) && !Number(r.deCamino))) return null
  const n = (x: unknown) => (x == null || !Number.isFinite(Number(x)) ? 0 : Number(x))
  const prox = ((envios ?? []) as Array<{ salir_antes_de: string; unidades: number }>)[0] ?? null
  return {
    referencias: n(r.referencias),
    vendibles: n(r.vendibles),
    deCamino: n(r.deCamino),
    coberturaDias: r.coberturaMediana == null ? null : n(r.coberturaMediana),
    roturas14: n(r.roturas14),
    roturas30: n(r.roturas30),
    agotadosConVentas: n(r.agotadosConVentas),
    unidadesPropuestas: n(r.unidadesPropuestas),
    proximoEnvio: prox ? { salirAntesDe: prox.salir_antes_de, unidades: prox.unidades } : null,
    calculadoAt: (plan as { calculado_at: string | null } | null)?.calculado_at ?? null,
  }
}

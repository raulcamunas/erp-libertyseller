import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { emojisDeClientes } from '@/lib/ventas/emoji-servidor'
import type { ClienteDelPanel, ResumenDelPanel } from '@/components/plataforma/PanelDeClientes'
import { conMemoria } from '@/lib/plataforma/memoria'
import { repartirAvisos } from '@/lib/plataforma/avisos-del-panel'
import { responsablesDeClientes } from '@/lib/cuentas/datos'
import { marketplaceById, paisesEnTexto } from '@/lib/types/amazon'
import { esGanable } from './decisiones'
import { FOEP_VIGENCIA } from './motor'
import type { FilaBB } from './tipos-ui'

/**
 * BUY BOX · TODOS LOS CLIENTES A VISTA DE PÁJARO (la pantalla de inicio del módulo, sin cliente en la URL). Una tarjeta por cliente con su % de
 * Buy Box, cuántas le quitan, cuántas se pueden ganar con margen, los productos en dinámico y el margen medio; y los avisos (fallos al cambiar
 * precios, simulación, sin lecturas, muchas pérdidas en 24 h). Cada cliente se calcula por su lado. Memoria de 2 minutos.
 */

type Servicio = ReturnType<typeof createServiceClient>
const num = (x: unknown) => (x == null ? null : Number.isFinite(Number(x)) ? Number(x) : null)

async function todas<T>(f: (d: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>, tope = 40_000): Promise<T[]> {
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

async function cifrasDeCliente(s: Servicio, amazonClientId: string) {
  const { data: con } = await s.from('amazon_connections').select('id, marketplace_ids, marketplaces_activos').eq('client_id', amazonClientId).eq('is_active', true)
  const conexiones = (con ?? []) as Array<{ id: string; marketplace_ids: string[] | null; marketplaces_activos: string[] | null }>
  const ids = conexiones.map((c) => c.id)
  if (ids.length === 0) return null
  const [{ data: cfgs }, estados, { count: dinamicos }, eventos] = await Promise.all([
    s.from('bb_config').select('connection_id, vigilar, modo, mercados').in('connection_id', ids),
    todas<{ buybox: string | null; leido_at: string | null; precio_ganar: number | null; suelo_calc: number | null; margen_ganar: number | null; margen_actual_pct: number | null; marketplace_id: string; stock: number | null; precio_nuestro: number | null; foep_estado: string | null; foep_at: string | null }>((d) =>
      s.from('bb_estado').select('buybox, leido_at, precio_ganar, suelo_calc, margen_ganar, margen_actual_pct, marketplace_id, stock, precio_nuestro, foep_estado, foep_at').in('connection_id', ids).not('leido_at', 'is', null).order('connection_id').order('marketplace_id').order('sku').range(d, d + 999)),
    s.from('bb_productos').select('sku', { count: 'exact', head: true }).in('connection_id', ids).eq('dinamico', true),
    todas<{ tipo: string }>((d) => s.from('bb_eventos').select('tipo').in('connection_id', ids).in('tipo', ['gana', 'pierde', 'precio', 'fallo']).gte('at', new Date(Date.now() - 86_400_000).toISOString()).order('id').range(d, d + 999), 10_000),
  ])
  const config = (cfgs ?? []) as Array<{ vigilar: boolean; modo: string; mercados: string[] | null }>
  const vigilada = config.some((c) => c.vigilar)
  const simulando = config.some((c) => c.vigilar && c.modo === 'simulacion')
  const nuestras = estados.filter((e) => e.buybox === 'nuestra').length
  const perdidas = estados.filter((e) => e.buybox === 'de_otro' || e.buybox === 'nadie')
  // El mismo criterio que dentro del cliente (lib/buybox/decisiones.ts): con stock y ganándola BAJANDO, no subiendo
  const ganables = perdidas.filter((e) => esGanable({
    buybox: e.buybox as FilaBB['buybox'], stock: Number(e.stock ?? 0), precio: num(e.precio_nuestro),
    precioGanar: num(e.precio_ganar), suelo: num(e.suelo_calc), margenGanar: num(e.margen_ganar),
    // Como en datos.ts: «no puede ser la destacada» solo si Amazon lo dijo en las 8 h antes de la lectura
    foepEstado: e.foep_estado && e.foep_at && e.leido_at && Date.parse(String(e.leido_at)) - Date.parse(String(e.foep_at)) <= FOEP_VIGENCIA.restoMs ? String(e.foep_estado) : null,
  })).length
  const margenes = estados.map((e) => num(e.margen_actual_pct)).filter((x): x is number => x != null)
  const ultima = estados.reduce<string | null>((m, e) => (e.leido_at && (!m || e.leido_at > m) ? e.leido_at : m), null)
  const paises = [...new Set(estados.map((e) => e.marketplace_id))].map((m) => marketplaceById(m)?.countryCode ?? m.slice(0, 2))
  const cuenta = (t: string) => eventos.filter((e) => e.tipo === t).length
  return {
    vigilada, simulando, leidas: estados.length, nuestras, perdidas: perdidas.length, ganables, dinamicos: dinamicos ?? 0,
    margen: margenes.length ? margenes.reduce((a, b) => a + b, 0) / margenes.length : null, ultima, paises,
    gana24: cuenta('gana'), pierde24: cuenta('pierde'), cambios24: cuenta('precio'), fallos24: cuenta('fallo'),
  }
}

const hace = (iso: string | null) => {
  if (!iso) return 'sin lecturas'
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  return m < 60 ? `leído hace ${m} min` : `leído hace ${Math.round(m / 60)} h`
}
const pct = (x: number) => `${Math.round(x)} %`
const ent = (x: number) => x.toLocaleString('es-ES')

async function calculo(clientes: Array<{ slug: string; nombre: string; amazonClientId: string }>): Promise<{ clientes: ClienteDelPanel[]; resumen: ResumenDelPanel[] }> {
  const s = createServiceClient()
  const [cifras, emojis, responsables] = await Promise.all([
    Promise.all(clientes.map((c) => cifrasDeCliente(s, c.amazonClientId).catch(() => null))),
    emojisDeClientes(clientes.map((c) => c.nombre)).catch(() => new Map<string, string | null>()),
    responsablesDeClientes(),
  ])
  const tarjetas: ClienteDelPanel[] = clientes.map((c, i) => {
    const x = cifras[i]
    const base = { id: c.slug, nombre: c.nombre, emoji: emojis.get(c.nombre) ?? null, href: `/dashboard/buybox?c=${encodeURIComponent(c.slug)}`, responsable: responsables.get(c.amazonClientId) ?? null }
    if (!x) return { ...base, cifras: [], sinDatos: 'Sin cuenta de Amazon conectada' }
    if (!x.vigilada) return { ...base, sub: 'Sin vigilar', cifras: [], sinDatos: 'Buy Box sin vigilar: se enciende en Ajustes' }
    if (x.leidas === 0) return { ...base, sub: 'Vigilando', cifras: [], sinDatos: 'Esperando la primera lectura (unos minutos)' }
    const p = (x.nuestras / x.leidas) * 100
    const avisos: Array<{ texto: string; tono: 'rojo' | 'ambar' }> = []
    if (x.fallos24 > 0) avisos.push({ texto: `${ent(x.fallos24)} fallos al cambiar precios en 24 h`, tono: 'rojo' })
    if (x.pierde24 >= 10 && x.pierde24 > x.gana24) avisos.push({ texto: `Pierde la Buy Box en ${ent(x.pierde24)} productos en 24 h`, tono: 'rojo' })
    if (x.ganables > 0 && x.dinamicos === 0) avisos.push({ texto: `${ent(x.ganables)} ganables con margen y ningún producto en dinámico`, tono: 'ambar' })
    if (x.simulando) avisos.push({ texto: 'En simulación: no cambia precios', tono: 'ambar' })
    if (x.ultima && Date.now() - Date.parse(x.ultima) > 3 * 3_600_000) avisos.push({ texto: `Sin lecturas desde ${hace(x.ultima).replace('leído ', '')}`, tono: 'ambar' })
    const { aviso, masAvisos } = repartirAvisos(avisos)
    return {
      ...base,
      sub: `${paisesEnTexto(x.paises, 5)} · ${hace(x.ultima)}`,
      principal: { texto: 'Buy Box', valor: pct(p), tono: p >= 70 ? 'verde' : p >= 40 ? 'ambar' : 'rojo', orden: p, ayuda: `${ent(x.nuestras)} de ${ent(x.leidas)} productos leídos` },
      cifras: [
        { texto: 'Se la quitan', valor: ent(x.perdidas), tono: x.perdidas ? 'rojo' : 'verde', orden: x.perdidas, ayuda: 'Productos donde la Buy Box la tiene otro o nadie' },
        { texto: 'Ganables', valor: ent(x.ganables), tono: x.ganables ? 'verde' : undefined, orden: x.ganables, ayuda: 'Se podrían ganar sin bajar del suelo' },
        { texto: 'Dinámicos', valor: ent(x.dinamicos), orden: x.dinamicos, ayuda: 'Productos con el precio dinámico encendido' },
        { texto: 'Margen', valor: x.margen != null ? `${x.margen.toFixed(1).replace('.', ',')} %` : '—', tono: x.margen == null ? undefined : x.margen >= 15 ? 'verde' : x.margen >= 8 ? 'ambar' : 'rojo', orden: x.margen ?? undefined, ayuda: 'Margen medio al precio de hoy' },
      ],
      aviso,
      masAvisos,
    }
  })
  const vivas = cifras.filter((x): x is NonNullable<typeof x> => Boolean(x?.vigilada && x.leidas))
  const leidas = vivas.reduce((a, x) => a + x.leidas, 0)
  const nuestras = vivas.reduce((a, x) => a + x.nuestras, 0)
  const resumen: ResumenDelPanel[] = [
    { texto: 'Clientes vigilados', valor: `${vivas.length} de ${clientes.length}` },
    { texto: 'Buy Box', valor: leidas ? pct((nuestras / leidas) * 100) : '—', tono: !leidas ? undefined : nuestras / leidas >= 0.7 ? 'verde' : 'ambar' },
    { texto: 'Nos la quitan', valor: ent(vivas.reduce((a, x) => a + x.perdidas, 0)), tono: 'rojo' },
    { texto: 'Ganables con margen', valor: ent(vivas.reduce((a, x) => a + x.ganables, 0)), tono: 'verde' },
    { texto: 'Cambios de precio · 24 h', valor: ent(vivas.reduce((a, x) => a + x.cambios24, 0)) },
  ]
  return { clientes: tarjetas, resumen }
}

export async function panelBuyBox(clientes: Array<{ slug: string; nombre: string; amazonClientId: string }>) {
  return conMemoria(`panelBuyBox:${JSON.stringify(clientes)}`, 120_000, () => calculo(clientes))
}

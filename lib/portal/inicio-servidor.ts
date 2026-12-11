import { createServiceClient } from '@/lib/supabase/service'
import { marketplaceById } from '@/lib/types/amazon'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { cuentasDelPanel } from '@/lib/ventas/panel-servidor'
import { hoyEnMadrid } from '@/lib/ventas/panel'
import { todasLasPaginas } from '@/lib/ventas/paginas'
import { listarInformes } from '@/lib/informes-cliente/servidor'
import { inventarioDeCliente } from '@/lib/fba/inventario-datos'
import { facturasDelPortal, type AccesoPortal } from './servidor'
import type { ResumenDelInicio } from './logica'

/**
 * EL INICIO DEL PORTAL CON SUS CIFRAS (Raúl, 11 dic 2026: «veo mucho negro, muy pobre»). SOLO SERVIDOR. Cada panel del Inicio enseña algo vivo de su apartado:
 *   · ventas    → lo vendido en los últimos 30 días (hasta ayer), frente a los 30 de antes, y la curva día a día (de SUS cuentas del Sellerboard);
 *   · facturas  → lo pendiente de pago y la última factura (de SUS contactos de Zoho);
 *   · informes  → el último informe publicado (de SUS clientes de Informes);
 *   · remesas   → lo que está de camino a Amazon y lo que se está preparando (de SUS clientes de Remesas, fba_accesos).
 * Cada trozo va por su lado: si uno falla (Zoho caído), los demás salen igual. Se guarda 3 minutos por usuario.
 */

const cache = new Map<string, { en: number; r: ResumenDelInicio }>()
const n = (v: unknown) => (typeof v === 'number' ? v : Number(v ?? 0)) || 0
const masDias = (dia: string, d: number) => new Date(Date.parse(`${dia}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10)

/** La moneda de una cuenta como la enseña su Sellerboard (components/ventas/piezas.tsx · monedaDeMercados) */
function monedaDeCuenta(mercados: readonly string[] | null | undefined, activos?: readonly string[] | null): string {
  const lista = activos?.length ? activos : (mercados ?? [])
  const ms = new Set(lista.map((m) => marketplaceById(m)?.currency).filter((x): x is string => Boolean(x)))
  if (!ms.size || ms.has('EUR')) return 'EUR'
  if (ms.has('USD') && lista.includes('ATVPDKIKX0DER')) return 'USD'
  return ms.size === 1 ? [...ms][0] : 'EUR'
}

async function ventasDelInicio(a: AccesoPortal): Promise<ResumenDelInicio['ventas']> {
  if (!a.ventasCuentas.length) return null
  // Hasta ayer: el día de hoy va a medias y la curva acabaría siempre cayendo
  const hoy = masDias(hoyEnMadrid().hoy, -1)
  const desde = masDias(hoy, -29)
  const antes = masDias(hoy, -59)
  const cuentas = (await cuentasDelPanel()).filter((c) => a.ventasCuentas.includes(c.id))
  if (!cuentas.length) return null
  const monedas = new Set(cuentas.map((c) => monedaDeCuenta(c.mercados, c.mercadosActivos)))
  // Varias monedas a la vez: en euros, que es como se guardan
  const moneda = monedas.size === 1 ? [...monedas][0] : 'EUR'
  const factor = moneda === 'EUR' ? 1 : ((await tiposDeCambio()).porEuro[moneda] ?? 1)
  const s = createServiceClient()
  const { data: filas, error } = await todasLasPaginas<{ dia: string; ventas: number; unidades: number }>((i) =>
    s
      .from('ventas_dia')
      .select('dia, ventas, unidades')
      .in(
        'connection_id',
        cuentas.map((c) => c.id),
      )
      .gte('dia', antes)
      .lte('dia', hoy)
      .order('dia')
      .order('connection_id')
      .order('marketplace_id')
      .order('sku')
      .range(i, i + 999),
  )
  if (error) throw error
  const porDia = new Map<string, number>()
  for (let d = desde; d <= hoy; d = masDias(d, 1)) porDia.set(d, 0)
  let total = 0
  let previo = 0
  let unidades = 0
  for (const f of filas) {
    if (f.dia >= desde) {
      total += n(f.ventas)
      unidades += n(f.unidades)
      porDia.set(f.dia, (porDia.get(f.dia) ?? 0) + n(f.ventas))
    } else previo += n(f.ventas)
  }
  const r2 = (x: number) => Math.round(x * factor * 100) / 100
  return { moneda, total: r2(total), antes: r2(previo), unidades, serie: [...porDia.values()].map(r2), desde, hasta: hoy }
}

async function facturasDelInicio(a: AccesoPortal): Promise<ResumenDelInicio['facturas']> {
  if (!a.zohoContactos.length) return null
  const { facturas, resumen } = await facturasDelPortal(a)
  const monedas = Object.entries(resumen.pendiente)
  const [moneda, pendiente] = monedas.length ? monedas.sort((x, y) => y[1] - x[1])[0] : [facturas[0]?.moneda ?? 'EUR', 0]
  const ultima = facturas[0] ?? null
  return {
    total: resumen.total,
    pendiente,
    moneda,
    porPagar: facturas.filter((f) => f.pendiente > 0.004).length,
    vencidas: resumen.vencidas,
    ultima: ultima ? { numero: ultima.numero, fecha: ultima.fecha, importe: ultima.total, moneda: ultima.moneda, estado: ultima.estado } : null,
  }
}

async function informesDelInicio(a: AccesoPortal): Promise<ResumenDelInicio['informes']> {
  if (!a.informesClientes.length) return null
  const lista = await listarInformes({ clientes: a.informesClientes, soloPublicados: true, limite: 60 })
  const ultimo = lista[0] ?? null
  return {
    total: lista.length,
    ultimo: ultimo ? { tipo: ultimo.tipo, desde: ultimo.desde, hasta: ultimo.hasta, publicado: ultimo.enviadoAt ?? ultimo.publicadoAt ?? null } : null,
  }
}

/** Los estados de Amazon que ya no son «de camino» */
const CERRADO_EN_AMAZON = new Set(['CLOSED', 'CANCELLED', 'DELETED'])
const PREPARANDO = new Set(['borrador', 'aprobada', 'encajando', 'lista', 'en_amazon'])

async function remesasDelInicio(userId: string): Promise<ResumenDelInicio['remesas']> {
  const s = createServiceClient()
  const { data: accesos, error } = await s.from('fba_accesos').select('client_id, puede_editar').eq('user_id', userId)
  if (error) throw error
  const filasAcceso = (accesos ?? []) as Array<{ client_id: string; puede_editar: boolean }>
  const clientes = filasAcceso.map((x) => x.client_id)
  if (!clientes.length) return null
  // El que solo mira ve en Remesas su stock y sus ventas (seccionesDe): el panel enseña lo mismo, con el cálculo de «Mi stock»
  const soloMirar = filasAcceso.every((x) => !x.puede_editar)
  const stockP = soloMirar ? stockDelInicio(clientes) : Promise.resolve(null)
  const { data, error: e2 } = await s
    .from('fba_remesas')
    .select('id, nombre, fecha_envio, estado, estado_amazon')
    .in('client_id', clientes)
    .order('fecha_envio', { ascending: false })
    .limit(400)
  if (e2) throw e2
  const remesas = (data ?? []) as Array<{ id: string; nombre: string | null; fecha_envio: string; estado: string | null; estado_amazon: string | null }>
  const enCamino = remesas.filter((r) => r.estado === 'enviada' && !CERRADO_EN_AMAZON.has((r.estado_amazon ?? '').toUpperCase()))
  const preparando = remesas.filter((r) => PREPARANDO.has(r.estado ?? ''))
  // Las unidades de lo que va de camino (una consulta más, solo si hay)
  let unidadesEnCamino = 0
  if (enCamino.length) {
    const { data: lineas } = await s
      .from('fba_remesa_lineas')
      .select('unidades')
      .in(
        'remesa_id',
        enCamino.map((r) => r.id),
      )
      .limit(5000)
    unidadesEnCamino = ((lineas ?? []) as Array<{ unidades: number }>).reduce((x, l) => x + n(l.unidades), 0)
  }
  const ultima = remesas.find((r) => !PREPARANDO.has(r.estado ?? '')) ?? remesas[0] ?? null
  const unAno = masDias(hoyEnMadrid().hoy, -365)
  const stock = await stockP
  return {
    soloMirar,
    stock,
    total: remesas.length,
    enCamino: enCamino.length,
    unidadesEnCamino,
    preparando: preparando.length,
    enElAno: remesas.filter((r) => r.fecha_envio >= unAno && !PREPARANDO.has(r.estado ?? '')).length,
    ultima: ultima ? { nombre: ultima.nombre, fecha: ultima.fecha_envio, estado: estadoDeRemesa(ultima.estado, ultima.estado_amazon) } : null,
  }
}

/** El stock en Amazon de sus clientes de Remesas, sumado: el mismo cálculo que la pestaña «Mi stock» (lib/fba/inventario-datos.ts) */
async function stockDelInicio(clientes: readonly string[]): Promise<NonNullable<ResumenDelInicio['remesas']>['stock']> {
  const hoy = hoyEnMadrid().hoy
  const inventarios = await Promise.all(
    clientes.slice(0, 6).map((id) =>
      inventarioDeCliente(id, { hoy }).catch((e) => {
        console.error('[portal/inicio] stock:', e instanceof Error ? e.message : e)
        return null
      }),
    ),
  )
  const leidos = inventarios.filter((x): x is NonNullable<typeof x> => !!x && x.conectado)
  if (!leidos.length) return null
  return leidos.reduce(
    (t, x) => ({
      vendibles: t.vendibles + x.resumen.vendibles,
      entrante: t.entrante + x.resumen.entrante,
      unidades: t.unidades + x.resumen.unidadesEnAmazon,
      vendidas30: t.vendidas30 + x.resumen.vendidas30,
      referencias: t.referencias + x.resumen.referencias,
    }),
    { vendibles: 0, entrante: 0, unidades: 0, vendidas30: 0, referencias: 0 },
  )
}

/** El estado de una remesa en palabras del cliente */
function estadoDeRemesa(estado: string | null, amazon: string | null): string {
  if (PREPARANDO.has(estado ?? '')) return 'En preparación'
  const am = (amazon ?? '').toUpperCase()
  if (am === 'RECEIVING') return 'Amazon la está recibiendo'
  if (am === 'IN_TRANSIT' || am === 'SHIPPED') return 'De camino a Amazon'
  if (am === 'WORKING') return 'Preparando el envío'
  if (estado === 'enviada' && !CERRADO_EN_AMAZON.has(am)) return 'De camino a Amazon'
  return 'Recibida'
}

export async function resumenDelInicio(a: AccesoPortal): Promise<ResumenDelInicio> {
  const c = cache.get(a.userId)
  if (c && Date.now() - c.en < 3 * 60_000) return c.r
  const trozo = <T>(p: Promise<T>, que: string): Promise<T | null> =>
    p.catch((e) => {
      console.error(`[portal/inicio] ${que}:`, e instanceof Error ? e.message : e)
      return null
    })
  const [ventas, facturas, informes, remesas] = await Promise.all([
    a.apartados.includes('ventas') ? trozo(ventasDelInicio(a), 'ventas') : null,
    a.apartados.includes('facturas') ? trozo(facturasDelInicio(a), 'facturas') : null,
    a.apartados.includes('informes') ? trozo(informesDelInicio(a), 'informes') : null,
    a.conRemesas ? trozo(remesasDelInicio(a.userId), 'remesas') : null,
  ])
  const r: ResumenDelInicio = { ventas: ventas ?? null, facturas: facturas ?? null, informes: informes ?? null, remesas: remesas ?? null }
  cache.set(a.userId, { en: Date.now(), r })
  return r
}

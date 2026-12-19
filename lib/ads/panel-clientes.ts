import 'server-only'
import { createServiceClient } from '@/lib/supabase/service'
import { tiposDeCambio } from '@/lib/divisas/servidor'
import { emojisDeClientes } from '@/lib/ventas/emoji-servidor'
import type { ClientePpc, DiaPpc, PanelPpc, SumaPpc } from './panel-ppc-tipos'
import { partesDeNombre } from './reglas'
import { conMemoria } from '@/lib/plataforma/memoria'
import { repartirAvisos } from '@/lib/plataforma/avisos-del-panel'
import { responsablesDeClientes } from '@/lib/cuentas/datos'
import type { CuentaDeAnunciante } from './cuenta'

/**
 * PPC · EL PANEL DE TODOS LOS CLIENTES (la pantalla de inicio del módulo, en baldosas: components/marketing-test/bento/PanelTodos.tsx). De cada cliente con Amazon Ads:
 * lo de los últimos 7 días frente a los 7 anteriores con su serie diaria, el TACoS, lo gastado HOY frente a sus presupuestos (y las campañas que se han quedado sin), en qué
 * tipo de campaña se va el dinero, sus productos que más gastan, Brands y Display, lo que ha hecho el agente y los avisos.
 * Todo de lo ya guardado (`ads_rendimiento_diario`, `ads_sbsd_diario`, `ads_gasto_hora`, `ads_presupuesto_dia`, `ads_ventas_asin`, `ads_cambios_log`, `ads_propuestas`,
 * `ads_sincronizacion`, `ads_agente`): ni una llamada a Amazon. En euros.
 */

const DIA = 86_400_000
const dia = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const eur = (n: number) => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pct = (n: number | null) => (n == null ? '—' : `${(n * 100).toLocaleString('es-ES', { maximumFractionDigits: 1 })} %`)

async function todas<T>(pagina: (d: number) => PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const filas: T[] = []
  for (let d = 0; d < 200_000; d += 1000) {
    const { data, error } = await pagina(d)
    if (error) throw error
    const t = (data ?? []) as T[]
    filas.push(...t)
    if (t.length < 1000) break
  }
  return filas
}

async function panelPpcCalculo(clientes: Array<{ slug: string; nombre: string; amazonClientId: string; cuentas: CuentaDeAnunciante[] }>): Promise<PanelPpc> {
  const s = createServiceClient()
  const perfiles = clientes.flatMap((c) => c.cuentas.map((x) => x.id))
  const hay = perfiles.length > 0
  const hoy = Date.now()
  // Dos semanas CERRADAS (hasta ayer): «ahora» = los 7 días hasta ayer, «antes» = los 7 anteriores. Hoy, a medias, no cuenta (va aparte, en «hoy»)
  const desde = dia(hoy - 14 * DIA)
  const corte = dia(hoy - 7 * DIA)
  const fechas = Array.from({ length: 14 }, (_, i) => dia(hoy - (14 - i) * DIA))
  const nada = <T,>(): Promise<T[]> => Promise.resolve([])
  type Fila = { perfil_id: string; fecha: string; campaign_id: string; nombre: string; impresiones: number; clics: number; gasto: number; ventas: number; pedidos: number }
  type FilaSb = { perfil_id: string; fecha: string; campaign_id: string; gasto: number; ventas: number }
  type Hora = { perfil_id: string; fecha_local: string; hora: number; gasto_acum: number; suma_presupuestos: number; leido_at: string }
  type Presu = { perfil_id: string; fecha_local: string; presupuesto: number; agotada_min: number | null; estado_campana: string | null }
  type Venta = { perfil_id: string; hasta: string; ventas: number; moneda: string | null }
  const [filas, filasSb, propuestas, sincro, { porEuro }, emojis, agentes, sinBuyBox, responsables, horas, presus, ventasAsin, cambios, fichas, objetivos] = await Promise.all([
    hay ? todas<Fila>((d) => s.from('ads_rendimiento_diario').select('perfil_id, fecha, campaign_id, nombre, impresiones, clics, gasto, ventas, pedidos').in('perfil_id', perfiles).gte('fecha', desde).lt('fecha', dia(hoy)).order('perfil_id').order('fecha').order('campaign_id').range(d, d + 999)) : nada<Fila>(),
    // Brands y Display (migración 379; sin ella, nada)
    hay ? todas<FilaSb>((d) => s.from('ads_sbsd_diario').select('perfil_id, fecha, campaign_id, gasto, ventas').in('perfil_id', perfiles).gte('fecha', corte).lt('fecha', dia(hoy)).order('perfil_id').order('fecha').order('campaign_id').range(d, d + 999)).catch(() => []) : nada<FilaSb>(),
    // Las pendientes con su marca de retenida: en modo agente solo esperan a una persona las RETENIDAS (raras, ubicación); el resto las aplica el agente solo
    hay ? todas<{ perfil_id: string; retenida_at: string | null }>((d) => s.from('ads_propuestas').select('perfil_id, retenida_at').in('perfil_id', perfiles).eq('estado', 'pendiente').order('id').range(d, d + 999)).catch(() => []) : nada<{ perfil_id: string; retenida_at: string | null }>(),
    hay ? s.from('ads_sincronizacion').select('perfil_id, ultimo_ok_at').in('perfil_id', perfiles).then((r) => (r.data ?? []) as Array<{ perfil_id: string; ultimo_ok_at: string | null }>) : nada<{ perfil_id: string; ultimo_ok_at: string | null }>(),
    tiposDeCambio(),
    emojisDeClientes(clientes.map((c) => c.nombre)).catch(() => new Map<string, string | null>()),
    hay
      ? s.from('ads_agente').select('perfil_id, estado, freno_motivo, vigilar_fallos').in('perfil_id', perfiles).then((r) => (r.data ?? []) as Array<{ perfil_id: string; estado: string; freno_motivo: string | null; vigilar_fallos: number | null }>)
      : nada<{ perfil_id: string; estado: string; freno_motivo: string | null; vigilar_fallos: number | null }>(),
    // Productos sin la Buy Box ahora mismo (migración 355; sin ella, ninguno)
    hay ? s.from('ads_agente_buybox').select('perfil_id, asin').in('perfil_id', perfiles).not('sin_desde', 'is', null).then((r) => (r.data ?? []) as Array<{ perfil_id: string; asin: string }>) : nada<{ perfil_id: string; asin: string }>(),
    responsablesDeClientes(),
    // HOY: lo gastado hasta la última hora leída y la suma de presupuestos (el agente lo lee cada hora); de ayer también, por los países que van por detrás
    hay ? todas<Hora>((d) => s.from('ads_gasto_hora').select('perfil_id, fecha_local, hora, gasto_acum, suma_presupuestos, leido_at').in('perfil_id', perfiles).gte('fecha_local', dia(hoy - DIA)).order('perfil_id').order('fecha_local').order('hora').range(d, d + 999)).catch(() => []) : nada<Hora>(),
    hay ? todas<Presu>((d) => s.from('ads_presupuesto_dia').select('perfil_id, fecha_local, presupuesto, agotada_min, estado_campana').in('perfil_id', perfiles).gte('fecha_local', dia(hoy - DIA)).order('perfil_id').order('fecha_local').order('campaign_id').range(d, d + 999)).catch(() => []) : nada<Presu>(),
    // Las ventas TOTALES (con las orgánicas) de los productos anunciados, 7 días: para el TACoS
    hay ? todas<Venta>((d) => s.from('ads_ventas_asin').select('perfil_id, hasta, ventas, moneda').in('perfil_id', perfiles).eq('dias', 7).order('perfil_id').order('asin').range(d, d + 999)).catch(() => []) : nada<Venta>(),
    hay ? todas<{ perfil_id: string }>((d) => s.from('ads_cambios_log').select('perfil_id').in('perfil_id', perfiles).eq('origen', 'agente').eq('ok', true).gte('creado_at', new Date(hoy - 7 * DIA).toISOString()).order('id').range(d, d + 999)).catch(() => []) : nada<{ perfil_id: string }>(),
    hay ? s.from('ads_fichas').select('perfil_id, tacos_objetivo_pct').in('perfil_id', perfiles).then((r) => (r.data ?? []) as Array<{ perfil_id: string; tacos_objetivo_pct: number | null }>) : nada<{ perfil_id: string; tacos_objetivo_pct: number | null }>(),
    hay ? s.from('ads_productos').select('perfil_id, acos_objetivo_pct').in('perfil_id', perfiles).eq('activo', true).then((r) => (r.error ? [] : (r.data ?? [])) as Array<{ perfil_id: string; acos_objetivo_pct: number | null }>) : nada<{ perfil_id: string; acos_objetivo_pct: number | null }>(),
  ])
  const agenteDe = new Map(agentes.map((a) => [a.perfil_id, a]))
  const sinBuyBoxDe = new Map<string, number>()
  for (const b of sinBuyBox) sinBuyBoxDe.set(b.perfil_id, (sinBuyBoxDe.get(b.perfil_id) ?? 0) + 1)
  const MOTIVO_FRENO: Record<string, string> = { gasto_disparado: 'el gasto se ha disparado', acos_cuenta: 'el ACOS de la cuenta se ha disparado', errores_amazon: 'errores de Amazon', datos_viejos: 'datos sin leer', ventas_caidas: 'las ventas han caído', manual: 'frenado a mano' }
  const monedaDe = new Map(clientes.flatMap((c) => c.cuentas.map((x) => [x.id, x.moneda ?? 'EUR'] as const)))
  const enEur = (n: number, moneda: string | null | undefined) => {
    const m = moneda ?? 'EUR'
    const r = porEuro[m]
    return m === 'EUR' || !r ? n : n / r
  }
  const aEur = (n: number, perfil: string) => enEur(n, monedaDe.get(perfil))
  const r2 = (n: number) => Math.round(n * 100) / 100
  const nueva = (): SumaPpc => ({ gasto: 0, ventas: 0, clics: 0, pedidos: 0, impresiones: 0 })
  const sumar = (a: SumaPpc, b: SumaPpc) => { for (const k of ['gasto', 'ventas', 'clics', 'pedidos', 'impresiones'] as const) a[k] += b[k] }

  // Por cuenta: las dos semanas, el día a día, el tipo de campaña y el producto
  type PorCuenta = { ahora: SumaPpc; antes: SumaPpc; dias: Map<string, { gasto: number; ventas: number }>; roles: Map<string, { gasto: number; ventas: number }>; productos: Map<string, { nombre: string; gasto: number; ventas: number }> }
  const cuenta = new Map<string, PorCuenta>()
  const deCuenta = (id: string) => {
    let x = cuenta.get(id)
    if (!x) cuenta.set(id, (x = { ahora: nueva(), antes: nueva(), dias: new Map(), roles: new Map(), productos: new Map() }))
    return x
  }
  for (const f of filas) {
    const x = deCuenta(f.perfil_id)
    const g = aEur(Number(f.gasto), f.perfil_id)
    const v = aEur(Number(f.ventas), f.perfil_id)
    const t = f.fecha >= corte ? x.ahora : x.antes
    t.gasto += g; t.ventas += v; t.clics += Number(f.clics); t.pedidos += Number(f.pedidos); t.impresiones += Number(f.impresiones)
    const d = x.dias.get(f.fecha) ?? { gasto: 0, ventas: 0 }
    d.gasto += g; d.ventas += v
    x.dias.set(f.fecha, d)
    if (f.fecha < corte) continue
    const p = partesDeNombre(f.nombre)
    const rol = p?.rol ?? 'OTRAS'
    const r = x.roles.get(rol) ?? { gasto: 0, ventas: 0 }
    r.gasto += g; r.ventas += v
    x.roles.set(rol, r)
    const asin = p && /^B0[A-Z0-9]{8}$/.test(p.asin) ? p.asin : f.nombre.toUpperCase().match(/\bB0[A-Z0-9]{8}\b/)?.[0]
    if (asin) {
      const q = x.productos.get(asin) ?? { nombre: p?.resumen || asin, gasto: 0, ventas: 0 }
      q.gasto += g; q.ventas += v
      x.productos.set(asin, q)
    }
  }
  const sbsdDe = new Map<string, { gasto: number; ventas: number; campanas: Set<string> }>()
  for (const f of filasSb) {
    const x = sbsdDe.get(f.perfil_id) ?? { gasto: 0, ventas: 0, campanas: new Set<string>() }
    x.gasto += aEur(Number(f.gasto), f.perfil_id); x.ventas += aEur(Number(f.ventas), f.perfil_id)
    if (Number(f.gasto) > 0 || Number(f.ventas) > 0) x.campanas.add(f.campaign_id)
    sbsdDe.set(f.perfil_id, x)
  }
  // Hoy: la última hora leída del día más reciente de cada cuenta, si es de las últimas 6 horas (una lectura vieja no es «hoy»)
  const horaDe = new Map<string, Hora>()
  for (const h of horas) {
    const y = horaDe.get(h.perfil_id)
    if (!y || h.fecha_local > y.fecha_local || (h.fecha_local === y.fecha_local && h.hora >= y.hora)) horaDe.set(h.perfil_id, h)
  }
  for (const [k, h] of horaDe) if (hoy - Date.parse(h.leido_at) > 6 * 3_600_000) horaDe.delete(k)
  const diaPresu = new Map<string, string>()
  for (const p of presus) if (!diaPresu.has(p.perfil_id) || p.fecha_local > diaPresu.get(p.perfil_id)!) diaPresu.set(p.perfil_id, p.fecha_local)
  const presuDe = new Map<string, { presupuesto: number; sin: number; activas: number; pausadas: number }>()
  for (const p of presus) {
    if (p.fecha_local !== diaPresu.get(p.perfil_id)) continue
    const x = presuDe.get(p.perfil_id) ?? { presupuesto: 0, sin: 0, activas: 0, pausadas: 0 }
    if (p.estado_campana === 'ENABLED') {
      x.activas++
      x.presupuesto += aEur(Number(p.presupuesto), p.perfil_id)
      if (p.agotada_min != null) x.sin++
    } else if (p.estado_campana === 'PAUSED') x.pausadas++
    presuDe.set(p.perfil_id, x)
  }
  // TACoS: las ventas totales de la lectura más reciente de 7 días de cada cuenta (si es de los últimos 4 días)
  const hastaDe = new Map<string, string>()
  for (const v of ventasAsin) if (!hastaDe.has(v.perfil_id) || v.hasta > hastaDe.get(v.perfil_id)!) hastaDe.set(v.perfil_id, v.hasta)
  const ventasTotalesDe = new Map<string, number>()
  for (const v of ventasAsin) {
    if (v.hasta !== hastaDe.get(v.perfil_id) || v.hasta < dia(hoy - 4 * DIA)) continue
    ventasTotalesDe.set(v.perfil_id, (ventasTotalesDe.get(v.perfil_id) ?? 0) + enEur(Number(v.ventas), v.moneda ?? monedaDe.get(v.perfil_id)))
  }
  const cambiosDe = new Map<string, number>()
  for (const c of cambios) cambiosDe.set(c.perfil_id, (cambiosDe.get(c.perfil_id) ?? 0) + 1)
  const tacosObjDe = new Map(fichas.map((f) => [f.perfil_id, f.tacos_objetivo_pct == null ? null : Number(f.tacos_objetivo_pct)]))
  const objetivosDe = new Map<string, number[]>()
  for (const o of objetivos) if (o.acos_objetivo_pct != null) objetivosDe.set(o.perfil_id, [...(objetivosDe.get(o.perfil_id) ?? []), Number(o.acos_objetivo_pct)])
  const pendientes = new Map<string, number>()
  const retenidas = new Map<string, number>()
  for (const p of propuestas) {
    pendientes.set(p.perfil_id, (pendientes.get(p.perfil_id) ?? 0) + 1)
    if (p.retenida_at) retenidas.set(p.perfil_id, (retenidas.get(p.perfil_id) ?? 0) + 1)
  }
  const ultimo = new Map(sincro.map((x) => [x.perfil_id, x.ultimo_ok_at]))

  const total = { ahora: nueva(), antes: nueva(), dias: new Map<string, { gasto: number; ventas: number }>(), hoyGasto: 0, hoyPresu: 0, hoySin: 0, conHoy: false, gastoTacos: 0, ventasTacos: 0, cambios: 0 }
  let conAviso = 0
  const salida: ClientePpc[] = clientes.map((c) => {
    const a = nueva()
    const b = nueva()
    const dias = new Map<string, { gasto: number; ventas: number }>()
    const roles = new Map<string, { gasto: number; ventas: number }>()
    const productos: ClientePpc['top'] = []
    const paises: ClientePpc['paises'] = []
    let props = 0
    let frenado: string | null = null
    let fallosVigilar = 0
    let buyBox = 0
    let masViejo: number | null = null
    let sb = null as { gasto: number; ventas: number; campanas: number } | null
    let hoyC: ClientePpc['hoy'] = null
    let ventasTot = 0, gastoTacos = 0, conTacos = false
    let cambios7 = 0
    let estadoAgente: string | null = null
    const objetivosC: number[] = []
    let tacosObj: number | null = null
    for (const x of c.cuentas) {
      const pc = cuenta.get(x.id)
      if (pc) {
        sumar(a, pc.ahora)
        sumar(b, pc.antes)
        for (const [f, d] of pc.dias) { const y = dias.get(f) ?? { gasto: 0, ventas: 0 }; y.gasto += d.gasto; y.ventas += d.ventas; dias.set(f, y) }
        for (const [r, d] of pc.roles) { const y = roles.get(r) ?? { gasto: 0, ventas: 0 }; y.gasto += d.gasto; y.ventas += d.ventas; roles.set(r, y) }
        for (const [asin, q] of pc.productos) {
          const y = productos.find((p) => p.asin === asin)
          if (y) { y.gasto += q.gasto; y.ventas += q.ventas } else productos.push({ asin, nombre: q.nombre, pais: x.pais, gasto: q.gasto, ventas: q.ventas })
        }
      }
      paises.push({ pais: x.pais, gasto: r2(pc?.ahora.gasto ?? 0), ventas: r2(pc?.ahora.ventas ?? 0) })
      const sx = sbsdDe.get(x.id)
      if (sx && (sx.gasto > 0 || sx.ventas > 0)) sb = { gasto: (sb?.gasto ?? 0) + sx.gasto, ventas: (sb?.ventas ?? 0) + sx.ventas, campanas: (sb?.campanas ?? 0) + sx.campanas.size }
      const h = horaDe.get(x.id)
      const pr = presuDe.get(x.id)
      if (h || pr) {
        hoyC = hoyC ?? { gasto: 0, presupuesto: 0, sinPresupuesto: 0, activas: 0, pausadas: 0 }
        hoyC.gasto += h ? aEur(Number(h.gasto_acum), x.id) : 0
        hoyC.presupuesto += h && Number(h.suma_presupuestos) > 0 ? aEur(Number(h.suma_presupuestos), x.id) : (pr?.presupuesto ?? 0)
        hoyC.sinPresupuesto += pr?.sin ?? 0
        hoyC.activas += pr?.activas ?? 0
        hoyC.pausadas += pr?.pausadas ?? 0
      }
      const vt = ventasTotalesDe.get(x.id)
      if (vt != null && vt > 0) { conTacos = true; ventasTot += vt; gastoTacos += (pc?.ahora.gasto ?? 0) + (sx?.gasto ?? 0) }
      cambios7 += cambiosDe.get(x.id) ?? 0
      objetivosC.push(...(objetivosDe.get(x.id) ?? []))
      const to = tacosObjDe.get(x.id)
      if (to != null) tacosObj = tacosObj == null ? to : Math.min(tacosObj, to)
      // Con el agente encendido, lo que espera a una persona es solo lo retenido; sin agente, todo lo pendiente
      const ag = agenteDe.get(x.id)
      const conAgente = ag != null && ag.estado !== 'apagado'
      if (ag) estadoAgente = ag.estado === 'frenado' || !estadoAgente || estadoAgente === 'apagado' ? ag.estado : estadoAgente
      props += conAgente ? (retenidas.get(x.id) ?? 0) : (pendientes.get(x.id) ?? 0)
      if (ag?.estado === 'frenado') frenado = `${x.pais ?? ''} ${MOTIVO_FRENO[ag.freno_motivo ?? ''] ?? ag.freno_motivo ?? ''}`.trim()
      fallosVigilar = Math.max(fallosVigilar, Number(ag?.vigilar_fallos ?? 0))
      buyBox += sinBuyBoxDe.get(x.id) ?? 0
      const u = ultimo.get(x.id)
      const t = u ? Date.parse(u) : 0
      masViejo = masViejo == null ? t : Math.min(masViejo, t)
    }
    sumar(total.ahora, a)
    sumar(total.antes, b)
    for (const [f, d] of dias) { const y = total.dias.get(f) ?? { gasto: 0, ventas: 0 }; y.gasto += d.gasto; y.ventas += d.ventas; total.dias.set(f, y) }
    if (hoyC) { total.conHoy = true; total.hoyGasto += hoyC.gasto; total.hoyPresu += hoyC.presupuesto; total.hoySin += hoyC.sinPresupuesto }
    if (conTacos) { total.gastoTacos += gastoTacos; total.ventasTacos += ventasTot }
    total.cambios += cambios7
    const acos = a.ventas > 0 ? a.gasto / a.ventas : null
    const acosAntes = b.ventas > 0 ? b.gasto / b.ventas : null
    const diasSin = masViejo ? (hoy - masViejo) / DIA : null
    const { aviso, masAvisos } = repartirAvisos([
      frenado && { texto: `Agente frenado (${frenado}): no aplica nada hasta que alguien lo revise`, tono: 'rojo' },
      a.gasto > 20 && a.ventas === 0 && { texto: `${eur(a.gasto)} gastados en 7 días sin ninguna venta`, tono: 'rojo' },
      (diasSin == null || diasSin > 3) && { texto: diasSin == null ? 'Sin datos leídos de Amazon Ads todavía' : `Sin leer de Amazon Ads desde hace ${Math.floor(diasSin)} días`, tono: 'ambar' },
      acos != null && acosAntes != null && acos > acosAntes * 1.3 && acos > 0.25 && { texto: `ACOS ${pct(acos)}: sube desde ${pct(acosAntes)} la semana anterior`, tono: 'ambar' },
      buyBox > 0 && { texto: `${buyBox} ${buyBox === 1 ? 'producto anunciado sin' : 'productos anunciados sin'} la Buy Box: revisa el precio`, tono: 'ambar' },
      fallosVigilar >= 3 && { texto: `El agente lleva ${fallosVigilar} pasadas fallando en esta cuenta`, tono: 'ambar' },
      props > 0 && { texto: `${props} ${props === 1 ? 'cambio esperando' : 'cambios esperando'} que decida una persona`, tono: 'ambar' },
    ])
    if (aviso) conAviso++
    const red = (x: SumaPpc): SumaPpc => ({ gasto: r2(x.gasto), ventas: r2(x.ventas), pedidos: x.pedidos, clics: x.clics, impresiones: x.impresiones })
    return {
      id: c.slug,
      nombre: c.nombre,
      emoji: emojis.get(c.nombre) ?? null,
      href: `/dashboard/marketing-test?c=${encodeURIComponent(c.slug)}`,
      paises: paises.sort((p, q) => q.gasto - p.gasto),
      // Las cuentas en otra moneda (EE. UU., Reino Unido…) se pasan a euros con el cambio del día para poder sumarlas: se dice, para que «€» no confunda
      otraMoneda: [...new Set(c.cuentas.map((x) => x.moneda ?? 'EUR').filter((m) => m !== 'EUR'))],
      responsable: responsables.get(c.amazonClientId) ?? null,
      ahora: red(a),
      antes: red(b),
      serie: fechas.map((f): DiaPpc => ({ fecha: f, gasto: r2(dias.get(f)?.gasto ?? 0), ventas: r2(dias.get(f)?.ventas ?? 0) })),
      acosObjetivo: objetivosC.length ? Math.round(objetivosC.reduce((x, y) => x + y, 0) / objetivosC.length) : 25,
      tacos: conTacos && ventasTot > 0 && gastoTacos > 0 ? gastoTacos / ventasTot : null,
      tacosObjetivo: tacosObj,
      sbsd: sb ? { gasto: r2(sb.gasto), ventas: r2(sb.ventas), campanas: sb.campanas } : null,
      hoy: hoyC ? { ...hoyC, gasto: r2(hoyC.gasto), presupuesto: r2(hoyC.presupuesto) } : null,
      roles: [...roles].map(([rol, d]) => ({ rol, gasto: r2(d.gasto), ventas: r2(d.ventas) })).filter((x) => x.gasto > 0).sort((x, y) => y.gasto - x.gasto),
      top: productos.filter((p) => p.gasto > 0).sort((p, q) => q.gasto - p.gasto).slice(0, 3).map((p) => ({ ...p, gasto: r2(p.gasto), ventas: r2(p.ventas) })),
      agente: estadoAgente ? { estado: estadoAgente, cambios7 } : null,
      aviso,
      masAvisos,
      sinDatos: c.cuentas.length === 0 ? 'Sin cuentas de Amazon Ads encendidas' : null,
    }
  })
  return {
    clientes: salida,
    total: {
      ahora: total.ahora,
      antes: total.antes,
      serie: fechas.map((f) => ({ fecha: f, gasto: r2(total.dias.get(f)?.gasto ?? 0), ventas: r2(total.dias.get(f)?.ventas ?? 0) })),
      hoy: total.conHoy ? { gasto: r2(total.hoyGasto), presupuesto: r2(total.hoyPresu), sinPresupuesto: total.hoySin } : null,
      tacos: total.ventasTacos > 0 ? total.gastoTacos / total.ventasTacos : null,
      conAviso,
      cambiosAgente: total.cambios,
    },
  }
}

/** Con memoria de 2 minutos (lib/plataforma/memoria.ts): el panel lo abre todo el equipo a primera hora y cada carga lee miles de filas */
export async function panelPpc(clientes: Array<{ slug: string; nombre: string; amazonClientId: string; cuentas: CuentaDeAnunciante[] }>): Promise<PanelPpc> {
  return conMemoria(`panelPpc2:${JSON.stringify(clientes)}`, 120_000, () => panelPpcCalculo(clientes))
}

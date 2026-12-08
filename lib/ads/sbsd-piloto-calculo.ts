/**
 * AMAZON ADS · EL AGENTE EN BRANDS Y DISPLAY: QUÉ CAMBIA. PURO (sin red ni base; la prueba está en sbsd-piloto-calculo.prueba.ts).
 * ===========================================================================================================================================
 * Raúl, 7 dic 2026: «que funcione en automático como lo otro, sin necesidad de un humano». Las MISMAS reglas que Products (reglas-pujas.ts) sobre los datos de
 * Brands y Display, con lo que cambia de estos programas:
 *
 *   PUJAS        keywords y ASIN de Brands, segmentaciones de Display (también audiencias y categorías): subir lo que rinde de sobra, bajar lo que se pasa del ACoS
 *                objetivo y lo que gasta sin pedidos (proponerPujas). Con el stock a cero nunca se sube.
 *   PAUSAR       una keyword o un ASIN que pasa el tope de excluir sin un solo pedido (proponerPausas). Nunca una audiencia ni una categoría: ahí se baja la puja.
 *   PRESUPUESTO  la campaña que se queda corta cumpliendo el ACoS objetivo sube el % de la ficha (proponerPresupuestos). Con el stock a cero, no.
 *   FRENOS       ninguna subida (puja ni presupuesto) con el producto en «recortar», el mes en «recorte», los 7 días tras un evento o el stock sin leer: lo mismo que
 *                Products. La conversión con la que se juzga es la de la campaña (≥ 3 pedidos), si no la del producto en Products, la de la cuenta o la de partida.
 *   NEGATIVAS    solo Brands con keywords: el término de búsqueda que pasa el tope de excluir sin pedidos se niega en EXACTA en su campaña. Nunca uno que es
 *                justo una keyword de la campaña (eso es pausar la keyword), ni un ASIN.
 *
 * Lo que NO toca: campañas fuera de la nomenclatura («ASIN | SKU | RESUMEN | ROL» con un papel de Brands o Display), productos sin ACoS objetivo o sin precio,
 * nada que se haya cambiado en los últimos 3 días (lo cambiara el agente o una persona), ni cambios de menos de 2 céntimos. Como mucho `maxCambios` por pasada,
 * lo que más dinero mueve primero.
 */

import { proponerPausas, proponerPresupuestos, proponerPujas, type SegmentacionParaReglas } from './reglas-pujas'
import { clicsPorPedido, UMBRALES_DE_PARTIDA, type UmbralesEstimados } from './umbrales'
import { rolSbSd, type RolSbSd, type TipoDeSegmentacionSbSd } from './sbsd-calculo'
import { esAsin } from './sbsd-crear-calculo'

export interface MetricasPiloto {
  impresiones: number
  clics: number
  gasto: number
  ventas: number
  pedidos: number
}

export interface ObjetivoParaPiloto {
  id: string
  producto: 'sb' | 'sd'
  campaignId: string
  adGroupId: string
  tipo: TipoDeSegmentacionSbSd
  texto: string
  /** La puja EN VIVO (null: no se sabe, no se toca) */
  puja: number | null
  estado: 'ENABLED' | 'PAUSED' | 'ARCHIVED' | null
  metricas: MetricasPiloto
}

export interface CampanaParaPiloto {
  campaignId: string
  nombre: string
  producto: 'sb' | 'sd'
  estado: 'ENABLED' | 'PAUSED' | 'ARCHIVED' | null
  presupuesto: number | null
  gasto7: number
  ventas7: number
  diasConDatos: number
}

export interface TerminoParaPiloto {
  campaignId: string
  adGroupId: string
  termino: string
  clics: number
  gasto: number
  ventas: number
  pedidos: number
}

export interface EconomiaDeProducto {
  acosObjetivoPct: number
  cpaObjetivo: number
  /** Stock a cero (leído y fresco): nada de subir */
  sinStock: boolean
  /**
   * Por qué no se sube nada de este producto, con los MISMOS frenos que Products (aplicar-servidor.ts): postura «recortar», el mes en «recorte», los 7 días tras un
   * evento de temporada, el stock sin poder leer. null = se puede subir. Bajar, pausar y negar siguen.
   */
  noSubir?: string | null
}

export interface EntradaDelPiloto {
  campanas: readonly CampanaParaPiloto[]
  objetivos: readonly ObjetivoParaPiloto[]
  terminos: readonly TerminoParaPiloto[]
  /** Por ASIN (en mayúsculas) */
  economia: ReadonlyMap<string, EconomiaDeProducto>
  /** Ids de keyword/segmentación tocadas hace menos de 3 días, y 'campana:<id>' de las campañas con el presupuesto tocado */
  tocados: ReadonlySet<string>
  /** 'campaignId|término' de las negativas que ya existen */
  negativasYa: ReadonlySet<string>
  /** Las keywords de cada campaña EN VIVO (también las que no tienen datos en la ventana): un término igual a una de ellas no se niega nunca */
  keywordsDeCampana?: ReadonlyMap<string, ReadonlySet<string>>
  /**
   * La conversión (pedidos ÷ clics) de cada campaña en la ventana, de TODAS sus keywords y segmentaciones (también las que ya no están en vivo). Como en Products: con ≥ 3
   * pedidos es la de la campaña; si no, la que se saque de sus objetivos con ≥ 3 pedidos; si no, la de partida (10 %). Con la de partida una keyword de un producto que
   * convierte al 3 % se juzgaba a los 10 clics en vez de a los 34 (pasó el 8 dic 2026 con una negativa de la de vídeo de Creative Toys).
   */
  cvrDeCampana?: ReadonlyMap<string, number>
  muestraMinimaClics: number
  subidaPresupuestoPct: number
  umbrales?: UmbralesEstimados
  maxCambios: number
}

interface Base {
  producto: 'sb' | 'sd'
  campaignId: string
  campaignName: string
  asin: string
  rol: RolSbSd
  motivo: string
  /** Lo que se ha gastado en lo que se cambia (para ordenar) */
  gasto: number
}

export type AccionDelPiloto =
  | (Base & { tipo: 'puja'; objetivoId: string; objetivoTipo: TipoDeSegmentacionSbSd; adGroupId: string; texto: string; antes: number; despues: number })
  | (Base & { tipo: 'pausar'; objetivoId: string; objetivoTipo: TipoDeSegmentacionSbSd; adGroupId: string; texto: string })
  | (Base & { tipo: 'presupuesto'; antes: number; despues: number })
  | (Base & { tipo: 'negativizar'; adGroupId: string; termino: string })

export interface SalidaDelPiloto {
  acciones: AccionDelPiloto[]
  /** Por qué se ha saltado cada campaña que no se mira (una línea por campaña) */
  saltadas: string[]
  /** Cuántas acciones había antes del tope */
  totalAntesDelTope: number
}

const normal = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ')
const r2 = (n: number) => Math.round(n * 100) / 100
const coma = (n: number, d = 2) => n.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d })

/** El tipo de las reglas: una keyword es keyword, un ASIN es producto; audiencias y categorías van como la automática (no se pausan nunca, se baja la puja) */
const tipoParaReglas = (t: TipoDeSegmentacionSbSd): SegmentacionParaReglas['tipo'] => (t === 'keyword' ? 'keyword' : t === 'producto' ? 'producto' : 'auto')

/** Pedidos mínimos para fiarse de una conversión (el mismo criterio que Products) */
export const PEDIDOS_PARA_CVR = 3

/** La conversión de una campaña: la que llega (si es válida), si no la de sus objetivos con ≥ 3 pedidos, si no la de partida */
export function cvrDeLaCampana(dada: number | undefined, objetivos: readonly { metricas: MetricasPiloto }[], porDefecto: number): number {
  if (dada != null && Number.isFinite(dada) && dada > 0 && dada <= 1) return dada
  const clics = objetivos.reduce((s, o) => s + o.metricas.clics, 0)
  const pedidos = objetivos.reduce((s, o) => s + o.metricas.pedidos, 0)
  return pedidos >= PEDIDOS_PARA_CVR && clics > 0 ? Math.min(1, pedidos / clics) : porDefecto
}

export function decidirPiloto(e: EntradaDelPiloto): SalidaDelPiloto {
  const u = e.umbrales ?? UMBRALES_DE_PARTIDA
  const acciones: AccionDelPiloto[] = []
  const saltadas: string[] = []

  const porCampana = new Map<string, ObjetivoParaPiloto[]>()
  for (const o of e.objetivos) porCampana.set(o.campaignId, [...(porCampana.get(o.campaignId) ?? []), o])
  const terminosPorCampana = new Map<string, TerminoParaPiloto[]>()
  for (const t of e.terminos) terminosPorCampana.set(t.campaignId, [...(terminosPorCampana.get(t.campaignId) ?? []), t])

  for (const c of e.campanas) {
    if (c.estado !== 'ENABLED') continue
    const rol = rolSbSd(c.nombre, c.producto)
    const asin = c.nombre.split('|')[0]?.trim().toUpperCase() ?? ''
    if (!rol || !esAsin(asin)) {
      saltadas.push(`«${c.nombre}»: no sigue la nomenclatura (ASIN | SKU | RESUMEN | ${c.producto === 'sb' ? 'SB …' : 'SD …'}), no se toca`)
      continue
    }
    const eco = e.economia.get(asin)
    if (!eco) {
      saltadas.push(`«${c.nombre}»: el producto ${asin} no tiene ACoS objetivo o precio en Productos, no se toca`)
      continue
    }
    const programa = c.producto === 'sb' ? 'Brands' : 'Display'
    const base = { producto: c.producto, campaignId: c.campaignId, campaignName: c.nombre, asin, rol }

    // ---- pujas y pausas ----
    const cvr = cvrDeLaCampana(e.cvrDeCampana?.get(c.campaignId), porCampana.get(c.campaignId) ?? [], u.cvrPorDefectoPct / 100)
    const objs = (porCampana.get(c.campaignId) ?? []).filter((o) => o.estado === 'ENABLED' && o.puja != null && o.puja > 0 && !e.tocados.has(o.id))
    const segs: SegmentacionParaReglas[] = objs.map((o) => ({
      id: o.id,
      tipo: tipoParaReglas(o.tipo),
      texto: o.texto,
      campaignId: c.campaignId,
      campaignName: c.nombre,
      adGroupId: o.adGroupId,
      puja: o.puja!,
      activa: true,
      metricas: o.metricas,
      cvr,
    }))
    const porId = new Map(objs.map((o) => [o.id, o]))
    const pausas = proponerPausas(segs, { cpaObjetivo: eco.cpaObjetivo, muestraMinimaClics: e.muestraMinimaClics, umbrales: u })
    const pausadas = new Set(pausas.map((p) => p.objetivoId))
    for (const p of pausas) {
      const o = porId.get(p.objetivoId)!
      acciones.push({ ...base, tipo: 'pausar', objetivoId: o.id, objetivoTipo: o.tipo, adGroupId: o.adGroupId, texto: o.texto, motivo: `${programa}: ${p.motivo}`, gasto: p.metricas.gasto })
    }
    for (const p of proponerPujas(segs, { acosObjetivoPct: eco.acosObjetivoPct, cpaObjetivo: eco.cpaObjetivo, muestraMinimaClics: e.muestraMinimaClics, umbrales: u })) {
      if (pausadas.has(p.objetivoId)) continue
      if (p.direccion === 'subir' && (eco.sinStock || eco.noSubir)) continue
      const o = porId.get(p.objetivoId)!
      acciones.push({ ...base, tipo: 'puja', objetivoId: o.id, objetivoTipo: o.tipo, adGroupId: o.adGroupId, texto: o.texto, antes: p.pujaActual, despues: p.pujaNueva, motivo: `${programa}: ${p.motivo}`, gasto: p.metricas.gasto })
    }

    // ---- presupuesto ----
    if (!eco.sinStock && !eco.noSubir && !e.tocados.has(`campana:${c.campaignId}`)) {
      for (const p of proponerPresupuestos(
        [{ campaignId: c.campaignId, campaignName: c.nombre, presupuesto: c.presupuesto, activa: true, gasto7: c.gasto7, diasConDatos: c.diasConDatos, ventas7: c.ventas7 }],
        { acosObjetivoPct: eco.acosObjetivoPct, subidaPct: e.subidaPresupuestoPct, umbrales: u }
      )) {
        acciones.push({ ...base, tipo: 'presupuesto', antes: p.presupuestoActual, despues: p.presupuestoNuevo, motivo: `${programa}: ${p.motivo}`, gasto: p.metricas.gasto })
      }
    }

    // ---- negativas (Brands con keywords) ----
    if (c.producto === 'sb' && rol !== 'SB ATAQUE') {
      const keywords = new Set([...(porCampana.get(c.campaignId) ?? []).filter((o) => o.tipo === 'keyword').map((o) => normal(o.texto)), ...[...(e.keywordsDeCampana?.get(c.campaignId) ?? [])].map(normal)])
      const juntos = new Map<string, TerminoParaPiloto>()
      for (const t of terminosPorCampana.get(c.campaignId) ?? []) {
        const k = `${t.adGroupId}|${normal(t.termino)}`
        const x = juntos.get(k) ?? { ...t, termino: normal(t.termino), clics: 0, gasto: 0, ventas: 0, pedidos: 0 }
        x.clics += t.clics
        x.gasto += t.gasto
        x.ventas += t.ventas
        x.pedidos += t.pedidos
        juntos.set(k, x)
      }
      const clicsTope = Math.ceil(u.negativizarClicsPorCvr / cvr - 1e-9)
      const gastoTope = eco.cpaObjetivo > 0 ? r2(eco.cpaObjetivo * u.negativizarGastoXCpa) : 0
      for (const t of juntos.values()) {
        if (!t.termino || !t.adGroupId || t.pedidos > 0 || t.ventas > 0) continue
        if (keywords.has(t.termino) || esAsin(t.termino) || e.negativasYa.has(`${c.campaignId}|${t.termino}`)) continue
        if (t.clics < Math.max(e.muestraMinimaClics, clicsPorPedido(cvr))) continue
        const porClics = t.clics >= clicsTope
        const porGasto = gastoTope > 0 && t.gasto >= gastoTope
        if (!porClics && !porGasto) continue
        acciones.push({
          ...base,
          tipo: 'negativizar',
          adGroupId: t.adGroupId,
          termino: t.termino,
          motivo: `${programa}: «${t.termino}» lleva ${coma(t.gasto)} gastados en ${t.clics} clics sin ningún pedido (${porClics ? `${clicsTope} clics sin pedido ya no son mala suerte` : `pasa ${coma(u.negativizarGastoXCpa, 1)}× el CPA objetivo, ${coma(gastoTope)}`}): se niega en exacta en esta campaña`,
          gasto: r2(t.gasto),
        })
      }
    }
  }

  const ordenadas = acciones.sort((a, b) => b.gasto - a.gasto)
  return { acciones: ordenadas.slice(0, Math.max(0, e.maxCambios)), saltadas, totalAntesDelTope: ordenadas.length }
}

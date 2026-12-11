/**
 * AMAZON ADS · LA EXACTA DOMINIO SON LAS 5 BÚSQUEDAS QUE MÁS VENDEN DEL PRODUCTO. PURO.
 *
 * El SOP dice que DOMINIO es para «las 4-5 keywords de mayor impacto, con pujas agresivas». Hasta el 11 dic 2026 nada la llenaba con ese criterio: nacía vacía (o con
 * las semillas de día 1) y lo único que le llegaba era la cosecha cuando el producto no tenía ESTABILIDAD (22 de 33 cosechas aplicadas). Aquí se decide, producto a
 * producto, qué búsquedas tienen que estar en ella:
 *
 *   1. Se suman los términos del producto en TODAS sus campañas de la nomenclatura (30 días): una búsqueda que vende en la Automática y en la Amplia es una sola.
 *   2. Cuentan las probadas: la misma muestra que pide la cosecha (`pedidosParaCosechar`, o los pedidos de la ficha con ≥ 1 ÷ CVR clics) y ACoS ≤ objetivo. Los ASIN no
 *      (van a ATAQUE ASIN).
 *   3. Se ordenan por pedidos (y luego ventas) y se quedan las 5 primeras. Las que ya son keyword de la DOMINIO ocupan su puesto y no se tocan.
 *   4. Cada una que falta se SUBE a DOMINIO desde donde está: si ya es keyword exacta en ESTABILIDAD (u otra exacta del producto), desde ahí; si no, desde la campaña
 *      donde más vende (Automática, Amplia o Estabilidad; nunca desde ATAQUE ASIN, que segmenta por producto). Se excluye A LA VEZ en ese origen con su negativa exacta,
 *      como cualquier cosecha, para que no compitan dos campañas propias por la misma búsqueda.
 *   5. Si la cosecha normal de ese día ya iba a subir esa búsqueda a ESTABILIDAD, se REDIRIGE a DOMINIO (una sola propuesta, no dos).
 *
 * La keyword nace con el CPC que ya pagaba × 1,2 (`FACTOR_PUJA_DOMINIO`, el «+20 %» de la estructura), y el agente la sigue limitando a su puja máxima.
 * Sin DOMINIO ACTIVA en el producto no se propone nada (se crea con «Crear campañas»). No se BAJA nada de DOMINIO: lo que deja de vender lo bajan las reglas de puja.
 */

import { asinDeCampana } from './productos-agrupar'
import { esAsin, normalizarTexto, partesDeNombre, type ObjetivosParaReglas, type UmbralesDeFicha } from './reglas'
import { clicsPorPedido, UMBRALES_DE_PARTIDA, type UmbralesEstimados } from './umbrales'
import type { Rol } from './estructura'
import type { DestinoDeCampana, PropuestaNueva } from './motor-calculo'
import type { FilaDeTermino } from './terminos'

/** Cuántas búsquedas caben en DOMINIO (SOP: «4-5 keywords de mayor impacto») */
export const MAX_DOMINIO = 5
/** La keyword que sube a DOMINIO nace con el CPC histórico × esto (estructura.ts: DOMINIO puja +20 % sobre la base) */
export const FACTOR_PUJA_DOMINIO = 1.2

const DOMINIO: Rol = 'MANUAL EXACTA / DOMINIO'
/** Desde dónde se sube: las campañas que segmentan por palabra (ATAQUE ASIN segmenta por producto y no admite negativas de palabra) */
const ORIGENES: ReadonlySet<Rol> = new Set<Rol>(['AUTO RADAR', 'MANUAL AMPLIA', 'MANUAL EXACTA / ESTABILIDAD'])

export interface BusquedaDelProducto {
  termino: string
  pedidos: number
  ventas: number
  gasto: number
  clics: number
  acosPct: number | null
  /** Sus filas por campaña (una por campaña de la nomenclatura donde apareció) */
  filas: FilaDeTermino[]
}

export interface ContextoDeDominio {
  umbrales: UmbralesDeFicha
  estimados?: UmbralesEstimados
  /** Por ASIN, el objetivo del producto (null = sin ACoS objetivo: no se evalúa) */
  objetivos: ReadonlyMap<string, ObjetivosParaReglas | null>
  /** La DOMINIO ACTIVA del producto, o null */
  dominio: (asin: string) => DestinoDeCampana | null
  /** ¿El término ya es keyword de alguna DOMINIO del producto? */
  enDominio: (asin: string, termino: string) => boolean
  /** La EXACTA del producto (que no sea DOMINIO) donde el término ya es keyword, o null */
  exactaQueLoTiene: (asin: string, termino: string) => { campaignId: string; nombre: string } | null
  /** ¿Ya hay (o hubo hace poco) una propuesta así? (la cuarentena de 14 días) */
  yaHay: (campaignId: string, termino: string, tipo: 'promover') => boolean
  /** El CVR de referencia de una campaña de ese producto */
  cvrDe?: (campaignId: string, asin: string) => number
}

const redondear = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d
const coma = (n: number, d = 1) => n.toLocaleString('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: d })
const ordenar = (a: BusquedaDelProducto, b: BusquedaDelProducto) => b.pedidos - a.pedidos || b.ventas - a.ventas || (a.acosPct ?? Infinity) - (b.acosPct ?? Infinity) || a.termino.localeCompare(b.termino)

/** Las búsquedas de cada producto, sumadas en todas sus campañas de la nomenclatura. Los ASIN y lo que no es de la nomenclatura no entran */
export function busquedasPorProducto(terminos: readonly FilaDeTermino[]): Map<string, BusquedaDelProducto[]> {
  const por = new Map<string, Map<string, BusquedaDelProducto>>()
  for (const t of terminos) {
    if (!partesDeNombre(t.campaignName) || esAsin(t.termino)) continue
    const asin = asinDeCampana(t.campaignName)
    if (!asin) continue
    const clave = normalizarTexto(t.termino)
    if (!clave) continue
    const delProducto = por.get(asin) ?? new Map<string, BusquedaDelProducto>()
    por.set(asin, delProducto)
    const b = delProducto.get(clave) ?? { termino: t.termino.trim(), pedidos: 0, ventas: 0, gasto: 0, clics: 0, acosPct: null, filas: [] }
    b.pedidos += t.compras
    b.ventas += t.ventas
    b.gasto += t.gasto
    b.clics += t.clics
    b.filas.push(t)
    delProducto.set(clave, b)
  }
  const salida = new Map<string, BusquedaDelProducto[]>()
  for (const [asin, m] of por) {
    salida.set(
      asin,
      [...m.values()].map((b) => ({ ...b, gasto: redondear(b.gasto), ventas: redondear(b.ventas), acosPct: b.ventas > 0 ? redondear((b.gasto / b.ventas) * 100, 1) : null })),
    )
  }
  return salida
}

/** ¿Tiene muestra y rentabilidad para estar en DOMINIO? La misma vara que la cosecha (reglas.ts), con los datos sumados del producto */
export function esProbada(b: BusquedaDelProducto, objetivo: ObjetivosParaReglas, umbrales: UmbralesDeFicha, estimados: UmbralesEstimados, cvr: number): boolean {
  if (b.acosPct === null || b.acosPct > objetivo.acosObjetivoPct) return false
  return b.pedidos >= estimados.pedidosParaCosechar || (b.pedidos >= umbrales.comprasParaExacta && b.clics >= clicsPorPedido(cvr))
}

export interface ResultadoDeDominio {
  /** Las propuestas del día con las de DOMINIO: las redirigidas y las añadidas */
  nuevas: PropuestaNueva[]
  redirigidas: number
  anadidas: number
  /** Búsquedas que tocaba subir pero ya estaban propuestas hace poco (cuarentena) */
  repetidas: number
}

/**
 * Las propuestas del motor de hoy + lo que falta para que cada DOMINIO tenga sus 5 búsquedas. `nuevas` son las del plan normal (reglas.ts): las cosechas de una de esas
 * 5 se redirigen a DOMINIO; las que no tienen cosecha hoy se añaden.
 */
export function completarDominio(nuevas: readonly PropuestaNueva[], terminos: readonly FilaDeTermino[], ctx: ContextoDeDominio): ResultadoDeDominio {
  const u = ctx.estimados ?? UMBRALES_DE_PARTIDA
  const salida = [...nuevas]
  let redirigidas = 0
  let anadidas = 0
  let repetidas = 0

  for (const [asin, busquedas] of busquedasPorProducto(terminos)) {
    const objetivo = ctx.objetivos.get(asin)
    if (!objetivo) continue
    const destino = ctx.dominio(asin)
    if (!destino) continue

    const cvrDeBusqueda = (b: BusquedaDelProducto) => {
      const principal = [...b.filas].sort((x, y) => y.compras - x.compras || y.clics - x.clics)[0]
      return ctx.cvrDe && principal ? ctx.cvrDe(principal.campaignId, asin) : u.cvrPorDefectoPct / 100
    }
    const top = busquedas.filter((b) => esProbada(b, objetivo, ctx.umbrales, u, cvrDeBusqueda(b))).sort(ordenar).slice(0, MAX_DOMINIO)

    top.forEach((b, i) => {
      if (ctx.enDominio(asin, b.termino)) return
      const puesto = i + 1
      const texto = normalizarTexto(b.termino)
      const motivoBase = `Es la ${puesto}.ª búsqueda que más vende del producto: ${b.pedidos} pedidos con ACoS ${coma(b.acosPct as number)} % (objetivo ${coma(objetivo.acosObjetivoPct)} %) en ${b.clics} clics, sumando todas sus campañas`
      const metricas = { clics: b.clics, gasto: b.gasto, pedidos: b.pedidos, ventas: b.ventas, acosPct: b.acosPct, factorDePuja: FACTOR_PUJA_DOMINIO, puestoEnDominio: puesto }

      // ¿La cosecha de hoy ya la sube (a ESTABILIDAD)? Entonces se redirige: una sola propuesta
      const cosechas = salida.filter((p) => p.tipo === 'promover' && !p.esAsin && p.asin === asin && normalizarTexto(p.termino) === texto)
      if (cosechas.length > 0) {
        for (const p of cosechas) {
          const idx = salida.indexOf(p)
          salida[idx] = {
            ...p,
            haciaRol: DOMINIO,
            haciaCampaignId: destino.campaignId,
            haciaCampaignNombre: destino.nombre,
            haciaAdGroupId: destino.adGroupId,
            motivo: `${motivoBase}: pasa de ${p.desdeRol ?? 'su campaña'} a EXACTA DOMINIO (puja +20 %) y se excluye del origen`,
            metricas: { ...p.metricas, factorDePuja: FACTOR_PUJA_DOMINIO, puestoEnDominio: puesto },
          }
          redirigidas += 1
        }
        return
      }

      // Si no, desde donde está: la exacta que ya la tiene o, si no, la campaña donde más vende
      const exacta = ctx.exactaQueLoTiene(asin, b.termino)
      const filaDeLaExacta = exacta ? b.filas.find((f) => f.campaignId === exacta.campaignId) : undefined
      const mejor = [...b.filas]
        .filter((f) => {
          const rol = partesDeNombre(f.campaignName)?.rol
          return rol != null && ORIGENES.has(rol)
        })
        .sort((x, y) => y.compras - x.compras || y.ventas - x.ventas || y.clics - x.clics)[0]
      const origen = exacta ? { campaignId: exacta.campaignId, campaignName: exacta.nombre, adGroupId: filaDeLaExacta?.adGroupId || null } : mejor ? { campaignId: mejor.campaignId, campaignName: mejor.campaignName, adGroupId: mejor.adGroupId || null } : null
      if (!origen) return
      if (ctx.yaHay(origen.campaignId, b.termino, 'promover')) {
        repetidas += 1
        return
      }
      const desdeRol = partesDeNombre(origen.campaignName)?.rol ?? null
      salida.push({
        tipo: 'promover',
        asin,
        termino: b.termino,
        campaignId: origen.campaignId,
        campaignNombre: origen.campaignName,
        adGroupId: origen.adGroupId,
        desdeRol,
        haciaRol: DOMINIO,
        haciaCampaignId: destino.campaignId,
        haciaCampaignNombre: destino.nombre,
        haciaAdGroupId: destino.adGroupId,
        negativizarEnOrigen: true,
        motivo: `${motivoBase}: pasa de ${desdeRol ?? 'su campaña'} a EXACTA DOMINIO (puja +20 %) y se excluye del origen${exacta ? ' (allí era keyword exacta: no compiten dos exactas propias)' : ''}`,
        metricas: { ...metricas, ...(ctx.cvrDe ? { cvrPct: Math.round(ctx.cvrDe(origen.campaignId, asin) * 1000) / 10 } : {}) },
        esAsin: false,
      })
      anadidas += 1
    })
  }
  return { nuevas: salida, redirigidas, anadidas, repetidas }
}

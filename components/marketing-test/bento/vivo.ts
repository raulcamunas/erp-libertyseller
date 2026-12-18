'use client'

/* MARKETING TEST · BALDOSAS · LO QUE SE PIDE AL SERVIDOR: la cuenta entera al abrirla, las keywords de una campaña al desplegarla, el flujo de un producto al verlo,
   y los cambios a mano (puja, estado, presupuesto), que ESCRIBEN en la cuenta del cliente por /api/ads/cuenta/segmentaciones y quedan en el log con el nombre de quien los hizo. */

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { llamar } from '../llamar'
import {
  FIN, PERFIL_ID, cargarDatos, derivadas, fechasDe, guardarFlujo, historialPujaDe, hoyMadrid, LOG6, pausadaSegunLog, pujaConocida, sumarDias,
  type Campana6, type Crudo, type Metricas, type Producto6, type Ventana,
} from './datos'

/* eslint-disable @typescript-eslint/no-explicit-any */

/* ================================================================ LA CUENTA ENTERA */
type Guardado = { crudo: Crudo; at: number }
const CACHE = new Map<string, Guardado>()
const FRESCO_MS = 3 * 60_000

async function leerCuenta(perfilId: string, cuenta: Crudo['cuenta']): Promise<Crudo> {
  const hasta = sumarDias(hoyMadrid(), -1)
  const desde = sumarDias(hasta, -89)
  const q = `perfilId=${encodeURIComponent(perfilId)}`
  const opcional = <T,>(p: Promise<T>, defecto: T) => p.catch(() => defecto)
  const [rendimiento, productos, agente, motor, log, campanas] = await Promise.all([
    llamar<any>(`/api/ads/cuenta/rendimiento?${q}&desde=${desde}&hasta=${hasta}`),
    llamar<any>(`/api/ads/cuenta/productos?${q}`),
    opcional(llamar<any>(`/api/ads/cuenta/agente?${q}`), {}),
    opcional(llamar<any>(`/api/ads/cuenta/motor?${q}`), {}),
    opcional(llamar<any>(`/api/ads/cuenta/log?${q}&formato=todo&desde=${sumarDias(hasta, -179)}`), { entradas: [] }),
    opcional(llamar<any>(`/api/ads/cuenta/campanas?${q}`), null),
  ])
  return { perfilId, cuenta, hasta: rendimiento?.periodos?.actual?.hasta ?? hasta, rendimiento, productos, agente, motor, log, campanasVivas: Array.isArray(campanas?.campanas) ? campanas.campanas : null }
}

/** Abre una cuenta: lo guardado al instante (si se abrió hace poco) y lo nuevo en cuanto llega. `version` cambia cada vez que se recalculan los datos */
export function useCuenta(perfilId: string | null, cuenta: Crudo['cuenta'] | null) {
  const [estado, setEstado] = useState<{ fase: 'cargando' | 'listo' | 'error'; version: number; error: string | null; actualizando: boolean }>({ fase: 'cargando', version: 0, error: null, actualizando: false })
  const vivo = useRef(0)
  const cuentaRef = useRef(cuenta)
  cuentaRef.current = cuenta

  const cargar = useCallback(async (forzar = false) => {
    if (!perfilId || !cuentaRef.current) return
    const yo = ++vivo.current
    const g = CACHE.get(perfilId)
    if (g && !forzar) {
      cargarDatos(g.crudo)
      setEstado((e) => ({ fase: 'listo', version: e.version + 1, error: null, actualizando: Date.now() - g.at > FRESCO_MS }))
      if (Date.now() - g.at <= FRESCO_MS) return
    } else {
      setEstado((e) => ({ ...e, fase: g ? 'listo' : 'cargando', actualizando: Boolean(g), error: null }))
    }
    try {
      const crudo = await leerCuenta(perfilId, cuentaRef.current)
      if (yo !== vivo.current) return
      CACHE.set(perfilId, { crudo, at: Date.now() })
      cargarDatos(crudo)
      setEstado((e) => ({ fase: 'listo', version: e.version + 1, error: null, actualizando: false }))
    } catch (err) {
      if (yo !== vivo.current) return
      setEstado((e) => ({ ...e, fase: g ? 'listo' : 'error', error: err instanceof Error ? err.message : 'No se ha podido leer la cuenta.', actualizando: false }))
    }
  }, [perfilId])

  useEffect(() => { void cargar() }, [cargar])
  return { ...estado, recargar: () => cargar(true) }
}

/** Tras un cambio a mano, la próxima vez que se abra la cuenta se vuelve a leer entera (el log y las cifras ya no son las de antes) */
export const caducarCuenta = (perfilId: string) => { const g = CACHE.get(perfilId); if (g) g.at = 0 }

/* ================================================================ KEYWORDS, ASIN Y CLÁUSULAS DE LA AUTOMÁTICA */
export interface Seg {
  id: string; texto: string; tipo: 'keyword' | 'producto' | 'auto'; coincidencia: string
  /** La puja que se enseña: la de Amazon si ya se leyó, si no la última conocida por el log */
  puja: number; pujaEstimada: boolean
  /** null = usa la puja por defecto del grupo */
  pujaPropia: boolean
  adGroupId: string | null
  pausada: boolean
  historialPuja: ReturnType<typeof historialPujaDe>; m: Metricas; serie: number[]; cosechada: boolean
}
type FilaObjetivo = { fecha: string; objetivo_id: string; campaign_id: string; ad_group_id: string | null; texto: string; coincidencia: string | null; tipo: string } & Metricas

const CLAUSULA: Record<string, string> = { 'close-match': 'Coincidencia cercana', 'loose-match': 'Coincidencia amplia', substitutes: 'Sustitutos', complements: 'Complementos' }
const COINCIDENCIA: Record<string, string> = { EXACT: 'Exacta', PHRASE: 'Frase', BROAD: 'Amplia', TARGETING_EXPRESSION: 'ASIN', TARGETING_EXPRESSION_PREDEFINED: 'Automática', Exacta: 'Exacta', Frase: 'Frase', Amplia: 'Amplia' }
const limpiarTexto = (t: string) => CLAUSULA[t] ?? t.replace(/^asin="?([A-Z0-9]{10})"?$/i, '$1')

/** Las filas diarias de unas campañas (90 días), guardadas mientras la página esté abierta */
const FILAS = new Map<string, FilaObjetivo[]>()
const PIDIENDO = new Map<string, Promise<void>>()
const oyentesFilas = new Set<() => void>()
let versionFilas = 0
async function pedirFilas(perfilId: string, ids: string[]) {
  const faltan = ids.filter((id) => !FILAS.has(`${perfilId}|${id}`))
  if (!faltan.length) return
  const clave = `${perfilId}|${faltan.join(',')}`
  if (!PIDIENDO.has(clave)) {
    PIDIENDO.set(clave, (async () => {
      try {
        const { filas } = await llamar<{ filas: FilaObjetivo[] }>(`/api/ads/cuenta/objetivos?perfilId=${encodeURIComponent(perfilId)}&campaignIds=${faltan.join(',')}&desde=${fechasDe(90)[0]}`)
        for (const id of faltan) FILAS.set(`${perfilId}|${id}`, [])
        for (const f of filas) FILAS.get(`${perfilId}|${String(f.campaign_id)}`)?.push({ ...f, campaign_id: String(f.campaign_id), objetivo_id: String(f.objetivo_id) })
      } finally {
        PIDIENDO.delete(clave)
        versionFilas++
        oyentesFilas.forEach((f) => f())
      }
    })())
  }
  await PIDIENDO.get(clave)
}
const useVersionFilas = () => useSyncExternalStore((f) => { oyentesFilas.add(f); return () => { oyentesFilas.delete(f) } }, () => versionFilas, () => 0)

function segmentacionesDe(c: Campana6, v: Ventana, filas: FilaObjetivo[]): Seg[] {
  const fechas = fechasDe(v)
  const desde = fechas[0]
  const idx = new Map(fechas.map((f, i) => [f, i]))
  const cosechadas = new Set(LOG6.filter((e) => e.accion === 'promover' && e.campaignId === c.campaignId).map((e) => (e.valorNuevo ?? '').split(' → ')[0].toLowerCase()))
  const m = new Map<string, Seg>()
  for (const f of filas) {
    let s = m.get(f.objetivo_id)
    if (!s) {
      const texto = limpiarTexto(f.texto ?? '')
      const tipo: Seg['tipo'] = f.tipo === 'TARGETING_EXPRESSION_PREDEFINED' ? 'auto' : f.tipo === 'TARGETING_EXPRESSION' ? 'producto' : 'keyword'
      const conocida = pujaConocida(c.campaignId, texto, f.objetivo_id) ?? c.pujaDefecto ?? null
      s = { id: f.objetivo_id, texto, tipo, coincidencia: COINCIDENCIA[f.coincidencia ?? ''] ?? f.coincidencia ?? (tipo === 'auto' ? 'Automática' : tipo === 'producto' ? 'ASIN' : ''), puja: conocida ?? 0, pujaEstimada: true, pujaPropia: true, adGroupId: f.ad_group_id ? String(f.ad_group_id) : null, pausada: pausadaSegunLog(f.objetivo_id) ?? false, historialPuja: historialPujaDe(f.objetivo_id), m: { impresiones: 0, clics: 0, gasto: 0, ventas: 0, pedidos: 0, unidades: 0 }, serie: fechas.map(() => 0), cosechada: cosechadas.has(texto.toLowerCase()) }
      m.set(f.objetivo_id, s)
    }
    if (f.fecha >= desde && f.fecha <= FIN) {
      s.m.impresiones += Number(f.impresiones) || 0; s.m.clics += Number(f.clics) || 0; s.m.gasto += Number(f.gasto) || 0; s.m.ventas += Number(f.ventas) || 0; s.m.pedidos += Number(f.pedidos) || 0; s.m.unidades += Number(f.unidades) || 0
      const i = idx.get(f.fecha); if (i != null) s.serie[i] += Number(f.gasto) || 0
    }
  }
  // Sin puja conocida: el CPC que pagan con un 25 % de margen (se marca «≈» hasta que llega la de Amazon)
  for (const s of m.values()) if (!s.puja) {
    const d = derivadas(s.m)
    s.puja = Math.round((d.cpc != null ? Math.max(0.15, d.cpc * 1.25) : 0.3) * 100) / 100
  }
  return [...m.values()]
}

/* ---- lo que dice Amazon en vivo (puja, estado, grupos): GET /api/ads/cuenta/segmentaciones */
type Vivo = { grupos: Array<{ adGroupId: string; nombre: string; estado: string; pujaPorDefecto: number | null; segmentaciones: Array<{ id: string; tipo: Seg['tipo']; adGroupId: string; texto: string; coincidencia: string | null; estado: string; puja: number | null }> }> }
const VIVOS = new Map<string, { at: number; datos: Vivo }>()

/** Las keywords de una campaña con sus cifras del periodo y, en cuanto Amazon contesta, su puja y su estado de verdad */
export function useSegmentaciones(c: Campana6, v: Ventana) {
  const perfilId = PERFIL_ID
  const vf = useVersionFilas()
  const [vivo, setVivo] = useState<Vivo | null>(() => VIVOS.get(`${perfilId}|${c.campaignId}`)?.datos ?? null)
  const [errorVivo, setErrorVivo] = useState<string | null>(null)
  const [cargandoVivo, setCargandoVivo] = useState(!vivo)
  const [errorFilas, setErrorFilas] = useState<string | null>(null)

  useEffect(() => {
    let vale = true
    pedirFilas(perfilId, [c.campaignId]).catch((e) => vale && setErrorFilas(e instanceof Error ? e.message : 'Sin cifras'))
    const g = VIVOS.get(`${perfilId}|${c.campaignId}`)
    if (g && Date.now() - g.at < 60_000) { setCargandoVivo(false); return () => { vale = false } }
    setCargandoVivo(true)
    llamar<Vivo>(`/api/ads/cuenta/segmentaciones?perfilId=${encodeURIComponent(perfilId)}&campaignId=${c.campaignId}&dias=7`)
      .then((d) => { VIVOS.set(`${perfilId}|${c.campaignId}`, { at: Date.now(), datos: d }); if (vale) { setVivo(d); setErrorVivo(null) } })
      .catch((e) => vale && setErrorVivo(e instanceof Error ? e.message : 'Amazon no ha contestado'))
      .finally(() => vale && setCargandoVivo(false))
    return () => { vale = false }
  }, [perfilId, c.campaignId])

  const filas = FILAS.get(`${perfilId}|${c.campaignId}`)
  const segs = (() => {
    const base = filas ? segmentacionesDe(c, v, filas) : []
    if (!vivo) return base
    const porId = new Map(base.map((s) => [s.id, s]))
    const fechas = fechasDe(v)
    const salida: Seg[] = []
    for (const g of vivo.grupos ?? []) for (const x of g.segmentaciones ?? []) {
      if (x.estado === 'ARCHIVED') continue
      const s = porId.get(String(x.id))
      porId.delete(String(x.id))
      const puja = x.puja ?? g.pujaPorDefecto ?? s?.puja ?? 0
      salida.push({
        ...(s ?? { id: String(x.id), texto: limpiarTexto(x.texto), tipo: x.tipo, coincidencia: x.coincidencia ?? (x.tipo === 'auto' ? 'Automática' : x.tipo === 'producto' ? 'ASIN' : ''), historialPuja: historialPujaDe(String(x.id)), m: { impresiones: 0, clics: 0, gasto: 0, ventas: 0, pedidos: 0, unidades: 0 }, serie: fechas.map(() => 0), cosechada: false }),
        texto: s?.texto ?? limpiarTexto(x.texto),
        coincidencia: s?.coincidencia || x.coincidencia || (x.tipo === 'auto' ? 'Automática' : x.tipo === 'producto' ? 'ASIN' : ''),
        tipo: x.tipo, puja, pujaEstimada: false, pujaPropia: x.puja != null, adGroupId: x.adGroupId ?? g.adGroupId, pausada: x.estado === 'PAUSED',
      })
    }
    // Las que gastaron en el periodo y ya no están en la campaña (borradas o archivadas): aparte, sin tocar
    return [...salida, ...[...porId.values()].filter((s) => s.m.gasto > 0 || s.m.impresiones > 0).map((s) => ({ ...s, pausada: true }))]
  })()
  void vf
  const grupos = vivo?.grupos ?? []
  return { segs: segs.sort((a, b) => b.m.gasto - a.m.gasto || b.m.impresiones - a.m.impresiones || a.texto.localeCompare(b.texto)), cargandoCifras: !filas && !errorFilas, cargandoVivo, errorVivo, errorFilas, grupos }
}
/** Tras escribir una puja o un estado, lo que se leyó de Amazon ya no vale */
export const olvidarVivo = (campaignId: string) => VIVOS.delete(`${PERFIL_ID}|${campaignId}`)

/** Las keywords de todas las campañas de un producto (sin preguntar a Amazon: pujas del log, marcadas «≈») */
export function useTerminosDeProducto(p: Producto6, v: Ventana) {
  const perfilId = PERFIL_ID
  const vf = useVersionFilas()
  const clave = p.ids.join(',')
  useEffect(() => { if (p.ids.length) void pedirFilas(perfilId, p.ids).catch(() => undefined) }, [perfilId, clave]) // eslint-disable-line react-hooks/exhaustive-deps
  void vf
  const listo = p.ids.every((id) => FILAS.has(`${perfilId}|${id}`))
  const terminos: Array<Seg & { campana: Campana6 }> = []
  if (listo) for (const c of p.campanas6) for (const s of segmentacionesDe(c, v, FILAS.get(`${perfilId}|${c.campaignId}`) ?? [])) terminos.push({ ...s, campana: c })
  return { terminos, cargando: !listo && p.ids.length > 0 }
}

/* ================================================================ EL FLUJO DE UN PRODUCTO */
const FLUJO_PIDIENDO = new Map<string, Promise<void>>()
const FLUJO_LISTO = new Set<string>()
export function useFlujo(asin: string | null) {
  const perfilId = PERFIL_ID
  const clave = asin ? `${perfilId}|${asin}` : ''
  const [, setV] = useState(0)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (!asin || FLUJO_LISTO.has(clave)) return
    let vale = true
    setError(null)
    if (!FLUJO_PIDIENDO.has(clave)) {
      FLUJO_PIDIENDO.set(clave, llamar<any>(`/api/ads/cuenta/flujo?perfilId=${encodeURIComponent(perfilId)}&dias=30&asin=${asin}`).then((j) => { guardarFlujo(asin, j); FLUJO_LISTO.add(clave) }).finally(() => FLUJO_PIDIENDO.delete(clave)))
    }
    FLUJO_PIDIENDO.get(clave)!.then(() => vale && setV((x) => x + 1)).catch((e) => vale && setError(e instanceof Error ? e.message : 'No se ha podido leer el flujo'))
    return () => { vale = false }
  }, [clave, asin, perfilId])
  return { listo: Boolean(asin) && FLUJO_LISTO.has(clave), error }
}
/** Al recargar la cuenta, el flujo se vuelve a pedir */
export const olvidarFlujos = () => FLUJO_LISTO.clear()

/* ================================================================ ESCRIBIR EN AMAZON (lo que se toca a mano) */
export type Accion =
  | { accion: 'puja'; tipo: Seg['tipo'] | 'grupo'; id: string; texto: string; pujaAnterior: number | null; puja: number }
  | { accion: 'estado'; tipo: Seg['tipo']; id: string; texto: string; activar: boolean }
  | { accion: 'estado_campana'; activar: boolean }
  | { accion: 'presupuesto'; anterior: number | null; presupuesto: number }

/** Manda el cambio. Lanza con el mensaje de error si Amazon o el servidor dicen que no */
export async function escribir(c: Campana6, a: Accion): Promise<{ ok: true; puja?: number; presupuesto?: number; estado?: string }> {
  const r = await llamar<{ ok: true; puja?: number; presupuesto?: number; estado?: string }>('/api/ads/cuenta/segmentaciones', { metodo: 'POST', cuerpo: { perfilId: PERFIL_ID, campaignId: c.campaignId, nombreCampana: c.nombre, ...a } })
  caducarCuenta(PERFIL_ID)
  if (a.accion === 'puja' || a.accion === 'estado') olvidarVivo(c.campaignId)
  return r
}


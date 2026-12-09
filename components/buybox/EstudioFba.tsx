'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, BadgeCheck, Check, ClipboardList, Database, Download, Eye, FlaskConical, Info, Package, PackageCheck, RefreshCcw, ShoppingCart, TrendingUp, Truck, XCircle } from 'lucide-react'
import { Boton } from '@/components/ui-ls/Boton'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import { mezcla } from '@/components/ui-ls/utilidades'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import type { FilaEstudio, RespuestaEstudio } from '@/lib/buybox/tipos-ui'
import { marketplaceById } from '@/lib/types/amazon'
import { bandera, cx, dinero, entero, hace, NombreVendedor, paisCorto, Pastilla, pct, urlProducto, useTextoMotor } from './piezas'

/**
 * «MÁNDALO A FBA» (8 dic 2026): de los productos que hoy van por FBM con stock en el almacén, cuáles convendría mandar a FBA, por qué y cuánto
 * se ganaría al mes. El cálculo, en lib/buybox/estudio-fba.ts; los datos, en lib/buybox/estudio-servidor.ts.
 */
type Vista = 'manda' | 'prueba' | 'no_compensa' | 'faltan'

const VEREDICTO: Record<FilaEstudio['veredicto'], { texto: string; tono: 'verde' | 'cian' | 'gris' | 'ambar'; icono: typeof PackageCheck }> = {
  manda: { texto: 'Mándalo a FBA', tono: 'verde', icono: PackageCheck },
  prueba: { texto: 'Prueba con pocas', tono: 'cian', icono: FlaskConical },
  no_compensa: { texto: 'No compensa', tono: 'gris', icono: XCircle },
  sin_datos: { texto: 'Faltan datos', tono: 'ambar', icono: Info },
}
const FUENTE: Record<NonNullable<FilaEstudio['demandaFuente']>, string> = {
  visitas: 'visitas × conversión',
  keepa_comprados: '«comprados el mes pasado» de Amazon',
  keepa_ranking: 'caídas del ranking (Keepa)',
  nuestras_ventas: 'tus ventas ÷ tu parte de la Buy Box',
}

/** Lo que hace falta para crear la propuesta de remesa desde el estudio (Remesas › Mandar a FBA) */
export interface EnvioDesdeEstudio {
  /** El país de la remesa: solo esos productos se pueden marcar */
  mercado: string
  /** Crea la propuesta con lo marcado. true = creada (se limpia la selección) */
  crear: (lineas: Array<{ fila: FilaEstudio; unidades: number }>) => Promise<boolean>
}

const claveDe = (f: FilaEstudio) => `${f.connectionId}|${f.mkt}|${f.sku}`

/**
 * ¿Puede ir en una remesa a `mercado`? El mismo país, o otro de la UE si la remesa es de la UE: un envío de Europa entra por España y
 * Amazon lo reparte con Pan-EU (sin Pan-EU no se vende con Prime en ese otro país; la tarjeta lo dice). Reino Unido va aparte.
 */
function cabeEnRemesa(mkt: string, mercado: string): boolean {
  if (mkt === mercado) return true
  const a = marketplaceById(mkt)
  const b = marketplaceById(mercado)
  return Boolean(a && b && a.region === 'eu' && b.region === 'eu' && a.countryCode !== 'GB' && b.countryCode !== 'GB')
}

export function EstudioFba({ cliente, cuenta, url, envio }: { cliente: string; cuenta: string; url?: string; envio?: EnvioDesdeEstudio }) {
  const [datos, setDatos] = useState<RespuestaEstudio | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [vista, setVista] = useState<Vista>('manda')
  const [pagina, setPagina] = useState(1)

  const cargar = useCallback(async (forzar = false) => {
    setCargando(true)
    setError(null)
    try {
      const r = await fetch(`${url ?? '/api/buybox/estudio-fba'}?cliente=${cliente}${forzar ? '&forzar=1' : ''}`, { cache: 'no-store' })
      const j = await r.json().catch(() => null)
      if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`)
      setDatos(j as RespuestaEstudio)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se ha podido hacer el estudio')
    } finally {
      setCargando(false)
    }
  }, [cliente, url])
  useEffect(() => { void cargar() }, [cargar])

  /* ---------- lo marcado para la propuesta (solo con `envio`): de partida, los «Mándalo» del país de la remesa ---------- */
  const [marcadas, setMarcadas] = useState<Set<string> | null>(null)
  const [creando, setCreando] = useState(false)
  const sePuedeMarcar = useCallback((f: FilaEstudio) => Boolean(envio) && f.mandar > 0 && cabeEnRemesa(f.mkt, envio?.mercado ?? ''), [envio])
  const elegidas = useMemo(() => {
    if (!envio || !datos) return []
    const todas = datos.filas.filter((f) => (cuenta === 'todas' || f.connectionId === cuenta) && sePuedeMarcar(f))
    // De partida, los «Mándalo» del país de la remesa; los de otros países de la UE se marcan a mano (necesitan Pan-EU)
    return marcadas ? todas.filter((f) => marcadas.has(claveDe(f))) : todas.filter((f) => f.veredicto === 'manda' && f.mkt === envio.mercado)
  }, [envio, datos, cuenta, marcadas, sePuedeMarcar])
  const alternar = (f: FilaEstudio) =>
    setMarcadas((m) => {
      const n = new Set(m ?? elegidas.map(claveDe))
      if (n.has(claveDe(f))) n.delete(claveDe(f))
      else n.add(claveDe(f))
      return n
    })
  async function crearPropuesta() {
    if (!envio || elegidas.length === 0) return
    setCreando(true)
    try {
      if (await envio.crear(elegidas.map((f) => ({ fila: f, unidades: f.mandar })))) setMarcadas(new Set())
    } finally {
      setCreando(false)
    }
  }

  const filas = useMemo(() => (datos?.filas ?? []).filter((f) => cuenta === 'todas' || f.connectionId === cuenta), [datos, cuenta])
  const grupos = useMemo(() => ({
    manda: filas.filter((f) => f.veredicto === 'manda'),
    prueba: filas.filter((f) => f.veredicto === 'prueba'),
    no_compensa: filas.filter((f) => f.veredicto === 'no_compensa'),
  }), [filas])
  const total = useMemo(() => {
    const m = grupos.manda
    return {
      extra: m.reduce((a, f) => a + f.extraMesEur, 0),
      extraPrueba: grupos.prueba.reduce((a, f) => a + f.extraMesEur, 0),
      unidades: m.reduce((a, f) => a + f.mandar, 0),
      envio: m.reduce((a, f) => a + f.gananciaEnvioEur, 0),
      dias: m.reduce((a, f) => Math.max(a, f.diasEnVender ?? 0), 0),
      limitados: m.filter((f) => f.limitadoPorStock).length,
      inversion: m.reduce((a, f) => a + f.mandar * Number(f.costeEur ?? 0), 0),
      udsMes: m.reduce((a, f) => a + f.udsMesFba, 0),
    }
  }, [grupos])

  if (cargando && !datos) {
    return (
      <div className="min-w-0 space-y-3" role="status" aria-label="Haciendo el estudio">
        <div className="h-[150px] animate-pulse rounded-[18px] bg-[var(--ls-sup2)]" />
        <div className="grid gap-3 xl:grid-cols-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-[230px] animate-pulse rounded-[16px] bg-[var(--ls-sup2)]" />)}</div>
        <p className="text-center text-[12px] text-[var(--ls-t4)]">Cruzando visitas, Buy Box, Keepa y márgenes de cada producto…</p>
      </div>
    )
  }
  if (error) return <p className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-8 text-center text-[13px] text-[var(--ls-t3)]">{error} · <button type="button" className="text-[var(--ls-acc)] hover:underline" onClick={() => void cargar()}>volver a intentar</button></p>
  if (!datos) return null

  const lista = vista === 'faltan' ? [] : grupos[vista]
  const enPantalla = lista.slice(0, pagina * 24)

  function descargar() {
    const filasCsv = [['País', 'SKU', 'ASIN', 'Producto', 'Unidades a mandar', 'Precio con FBA', 'Moneda', 'Deja el envío (€)', 'Días en venderse', 'Ganancia extra al mes con stock (€)', 'Confianza']]
    const coma = (x: number) => x.toFixed(2).replace('.', ',')
    for (const f of grupos.manda) filasCsv.push([paisCorto(f.mkt), f.sku, f.asin ?? '', (f.titulo ?? '').replace(/[\r\n;]+/g, ' '), String(f.mandar), f.precioFba != null ? coma(f.precioFba) : '', f.moneda, coma(f.gananciaEnvioEur), f.diasEnVender != null ? String(f.diasEnVender) : '', coma(f.extraMesEur), f.confianza])
    const csv = '﻿' + filasCsv.map((l) => l.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `mandar-a-fba-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 2000)
  }

  return (
    <div className="min-w-0 space-y-4">
      {/* ---------- el titular ---------- */}
      <section className="ls-aparecer relative min-w-0 overflow-hidden rounded-[18px] border p-5 shadow-[var(--ls-sombra-1)]" style={{ borderColor: mezcla('var(--ls-e-verde)', 28), background: `radial-gradient(120% 160% at 0% 0%, ${mezcla('var(--ls-e-verde)', 15)} 0%, transparent 55%), radial-gradient(90% 120% at 100% 100%, ${mezcla('var(--ls-e-cian)', 10)} 0%, transparent 60%), var(--ls-sup)` }}>
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.07em] text-[var(--ls-t4)]"><Truck className="h-3.5 w-3.5 text-[var(--ls-e-verde)]" />Mándalo a FBA</p>
            {grupos.manda.length > 0 ? (
              <>
                <div className="mt-2 flex flex-wrap items-end gap-x-8 gap-y-3">
                  <div>
                    <p className="text-[38px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ls-e-verde)]">+{dinero(total.extra, 'EUR', 0)}<span className="ml-1 text-[16px] font-medium text-[var(--ls-t3)]">al mes</span></p>
                    <p className="mt-1 text-[11.5px] text-[var(--ls-t4)]">de más frente a hoy, si los mantienes con stock</p>
                  </div>
                  <div>
                    <p className="text-[26px] font-semibold leading-none tracking-[-0.02em] tabular-nums text-[var(--ls-t1)]">{dinero(total.envio, 'EUR', 0)}</p>
                    <p className="mt-1 text-[11.5px] text-[var(--ls-t4)]">deja este envío: {entero(total.unidades)} uds{total.dias ? ` en ~${entero(total.dias)} días` : ''}</p>
                  </div>
                </div>
                <p className="mt-3 max-w-[760px] text-[13px] leading-[1.5] text-[var(--ls-t2)]">
                  Si mandas a FBA <b className="text-[var(--ls-t1)]">{entero(grupos.manda.length)} {grupos.manda.length === 1 ? 'producto' : 'productos'}</b> ({entero(total.unidades)} unidades, {dinero(total.inversion, 'EUR', 0)} en mercancía que ya tienes en el almacén) ganarías la Buy Box con Prime: esos listings venden ~{entero(total.udsMes)} unidades al mes para ti.
                  {total.limitados > 0 && <> En {entero(total.limitados)} no tienes stock para cubrir el mes: lo de «al mes» es reponiéndolos.</>}
                  {total.extraPrueba > 0 && <> Y otros <b className="text-[var(--ls-t1)]">{entero(grupos.prueba.length)}</b> para probar con pocas unidades (+{dinero(total.extraPrueba, 'EUR', 0)} al mes si salen bien).</>}
                </p>
              </>
            ) : (
              <p className="mt-2 max-w-[720px] text-[14px] leading-[1.5] text-[var(--ls-t2)]">
                {filas.length === 0 ? 'Todavía no hay ningún producto FBM que se pueda estudiar.' : 'Ahora mismo ningún producto FBM compensa claramente mandarlo a FBA.'}
                {grupos.prueba.length > 0 && <> Hay <b className="text-[var(--ls-t1)]">{entero(grupos.prueba.length)}</b> para probar con pocas unidades.</>}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {envio && (
              <Boton icono={ClipboardList} disabled={elegidas.length === 0} cargando={creando} onClick={() => void crearPropuesta()} title={`Crea la propuesta de remesa a ${paisCorto(envio.mercado)} con los productos marcados y sus unidades; se abre en Propuestas para revisarla`}>
                Crear propuesta{elegidas.length > 0 ? ` (${entero(elegidas.length)} · ${entero(elegidas.reduce((a, f) => a + f.mandar, 0))} uds)` : ''}
              </Boton>
            )}
            {grupos.manda.length > 0 && <Boton variante={envio ? 'secundario' : undefined} icono={Download} onClick={descargar} title="La lista de «Mándalo a FBA» con las unidades de cada uno, para preparar el envío">Lista para el envío</Boton>}
            <Boton variante="fantasma" icono={RefreshCcw} cargando={cargando} onClick={() => void cargar(true)} title="Rehace el estudio con lo último leído">Rehacer</Boton>
          </div>
        </div>
        <Fuentes datos={datos} />
      </section>

      {datos.fuentes.falta380 && (
        <p className="flex gap-2 rounded-[12px] border px-4 py-3 text-[12.5px] leading-[1.5] text-[var(--ls-t2)]" style={{ borderColor: mezcla('var(--ls-e-ambar)', 40), background: mezcla('var(--ls-e-ambar)', 7) }}>
          <AlertTriangle className="mt-[2px] h-4 w-4 shrink-0 text-[var(--ls-e-ambar)]" />
          Falta lanzar la migración 380: sin ella no llegan las visitas de Amazon ni lo de Keepa, y el estudio solo puede usar lo que ve el motor.
        </p>
      )}

      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <Segmentado etiqueta="Qué ver" tamano="sm" valor={vista} onCambio={(v) => { setVista(v); setPagina(1) }} opciones={[
          { id: 'manda', texto: 'Mándalo', cuenta: grupos.manda.length },
          { id: 'prueba', texto: 'Prueba con pocas', cuenta: grupos.prueba.length },
          { id: 'no_compensa', texto: 'No compensa', cuenta: grupos.no_compensa.length },
          { id: 'faltan', texto: 'Sin estudiar', cuenta: cuenta === 'todas' ? datos.resumen.sinDatos : undefined },
        ]} />
        <p className="text-[11.5px] text-[var(--ls-t4)]">Estudio de {hace(datos.generado)} · {entero(datos.resumen.candidatos)} productos FBM con stock{datos.resumen.yaGanas ? ` · ${entero(datos.resumen.yaGanas)} ya ganan sin rivales Prime` : ''}</p>
      </div>

      {vista === 'faltan' ? (
        <SinEstudiar datos={datos} />
      ) : enPantalla.length === 0 ? (
        <p className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-10 text-center text-[13px] text-[var(--ls-t4)]">
          {vista === 'manda' ? 'Ninguno claro todavía. Con las visitas de Amazon y lo de Keepa (llegan solos en las próximas horas) el estudio afina.' : 'Ninguno en esta vista.'}
        </p>
      ) : (
        <div className="grid min-w-0 gap-3 xl:grid-cols-2">
          {enPantalla.map((f, i) => (
            <Tarjeta
              key={claveDe(f)}
              f={f}
              i={i}
              marca={
                envio
                  ? sePuedeMarcar(f)
                    ? { marcada: elegidas.some((e) => claveDe(e) === claveDe(f)), alternar: () => alternar(f), porOtroPais: f.mkt !== envio.mercado ? envio.mercado : null }
                    : { otroPais: !cabeEnRemesa(f.mkt, envio.mercado) }
                  : null
              }
            />
          ))}
        </div>
      )}
      {lista.length > enPantalla.length && <div className="text-center"><Boton variante="fantasma" onClick={() => setPagina((p) => p + 1)}>Ver más ({entero(lista.length - enPantalla.length)})</Boton></div>}

      <p className="flex gap-2 text-[11.5px] leading-[1.5] text-[var(--ls-t4)]">
        <Info className="mt-[1px] h-3.5 w-3.5 shrink-0" />
        Cómo se calcula: el precio para ganar con FBA es la oferta Prime más barata menos un paso (o el precio de quien la tiene sin Prime), nunca por debajo de tu suelo con FBA (coste + llevarlo a Amazon + comisión + tarifa FBA + tu margen mínimo). Tu parte de la Buy Box depende de cuántas ofertas Prime haya a menos de un 2 %, de si algún rival tiene repricer y de si vende Amazon. Lo que se vende sale de las visitas de 30 días por la conversión (la tuya con la Buy Box o la de la cuenta), o de Keepa. No cuenta el almacenaje mensual de Amazon.
      </p>
    </div>
  )
}

function Fuentes({ datos }: { datos: RespuestaEstudio }) {
  const t = datos.fuentes.trafico
  const leidos = t.filter((x) => x.leidoAt)
  return (
    <div className="mt-4 flex min-w-0 flex-wrap items-center gap-2 border-t border-[var(--ls-linea)] pt-3 text-[11.5px] text-[var(--ls-t3)]">
      <span className="inline-flex items-center gap-1 font-medium text-[var(--ls-t2)]"><Database className="h-3.5 w-3.5" />Datos:</span>
      {t.length === 0 ? (
        <span className="rounded-full border border-[var(--ls-linea2)] px-2 py-0.5">Visitas de Amazon: sin pedir todavía</span>
      ) : t.map((x) => (
        <span key={`${x.connectionId}|${x.mkt}`} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5" style={{ borderColor: x.estado === 'error' ? mezcla('var(--ls-e-rojo)', 40) : 'var(--ls-linea2)' }} title={x.error ?? (x.leidoAt ? `${entero(x.filas)} ASIN con visitas` : x.estado === 'pedido' ? 'Amazon está preparando el informe' : 'Se pide en los próximos minutos')}>
          <span aria-hidden>{bandera(x.mkt)}</span>
          <Eye className="h-3 w-3" />
          {x.leidoAt ? `visitas ${hace(x.leidoAt)}` : x.estado === 'pedido' ? 'preparando visitas…' : x.estado === 'error' ? 'visitas: error' : 'visitas: en cola'}
        </span>
      ))}
      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--ls-linea2)] px-2 py-0.5" title="Quién se llevó la Buy Box en 30 días y cuánto se vende, de Keepa. Se rellena solo, 30 productos cada 10 minutos cuando sobran tokens">
        <ShoppingCart className="h-3 w-3" />Keepa: {entero(datos.fuentes.keepaAsins)} listings{datos.fuentes.keepaAsins > 0 && datos.fuentes.keepaFrescos < datos.fuentes.keepaAsins ? ` (${entero(datos.fuentes.keepaFrescos)} al día)` : ''}
      </span>
      {leidos.length === 0 && t.length > 0 && <span className="text-[var(--ls-t4)]">· mientras llegan las visitas, el estudio se apoya en Keepa y en tus ventas</span>}
      {datos.sinEstudiar > 0 && <span className="text-[var(--ls-t4)]">· {entero(datos.sinEstudiar)} sin estudiar por tope (van primero los de más visitas)</span>}
    </div>
  )
}

function SinEstudiar({ datos }: { datos: RespuestaEstudio }) {
  if (datos.faltan.length === 0) return <p className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] px-4 py-10 text-center text-[13px] text-[var(--ls-t4)]">Todos los productos FBM con stock se han podido estudiar.</p>
  const max = Math.max(...datos.faltan.map((x) => x.n))
  return (
    <ul className="min-w-0 divide-y divide-[var(--ls-linea)] rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]">
      {datos.faltan.map((x) => (
        <li key={x.motivo} className="flex min-w-0 items-center gap-3 px-4 py-2.5 text-[13px]">
          <span className="min-w-0 flex-1 text-[var(--ls-t1)]">{x.motivo}</span>
          <span className="relative h-2 w-[140px] shrink-0 overflow-hidden rounded-full bg-[var(--ls-sup3)]"><span className="absolute inset-y-0 left-0 rounded-full bg-[var(--ls-e-ambar)]" style={{ width: `${Math.max(3, (x.n / max) * 100)}%` }} /></span>
          <b className="w-[64px] text-right tabular-nums text-[var(--ls-t2)]">{entero(x.n)}</b>
          {/coste/i.test(x.motivo) && <a href="/dashboard/ventas/productos" className="inline-flex shrink-0 items-center gap-1 text-[12px] text-[var(--ls-acc)] hover:underline">Poner costes<ArrowRight className="h-3 w-3" /></a>}
        </li>
      ))}
    </ul>
  )
}

type Marca = { marcada: boolean; alternar: () => void; porOtroPais: string | null } | { otroPais: boolean }

function Tarjeta({ f, i, marca }: { f: FilaEstudio; i: number; marca: Marca | null }) {
  const legible = useTextoMotor()
  const v = VEREDICTO[f.veredicto]
  const color = f.veredicto === 'manda' ? 'var(--ls-e-verde)' : f.veredicto === 'prueba' ? 'var(--ls-e-cian)' : 'var(--ls-e-gris)'
  const [abierta, setAbierta] = useState(false)
  const maxBarra = Math.max(1, f.gananciaMesFba, f.gananciaMesHoy, f.fbmAmazon?.gananciaMes ?? 0)
  return (
    <article className="ls-aparecer min-w-0 overflow-hidden rounded-[16px] border bg-[var(--ls-sup)] shadow-[var(--ls-sombra-1)]" style={{ ['--ls-i' as string]: Math.min(i, 8), borderColor: mezcla(color, 24) }}>
      <div className="flex min-w-0 items-start gap-3 p-4 pb-3">
        {marca && 'alternar' in marca && (
          <button
            type="button"
            role="checkbox"
            aria-checked={marca.marcada}
            aria-label={marca.marcada ? 'Quitar de la propuesta' : 'Meter en la propuesta'}
            title={marca.marcada ? 'Va en la propuesta: pulsa para quitarlo' : 'Pulsa para meterlo en la propuesta'}
            onClick={marca.alternar}
            className="mt-[16px] flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border transition-colors"
            style={marca.marcada ? { background: 'var(--ls-e-verde)', borderColor: 'var(--ls-e-verde)' } : { borderColor: 'var(--ls-linea2)' }}
          >
            {marca.marcada && <Check className="h-3.5 w-3.5 text-white" />}
          </button>
        )}
        <ImagenDeProducto asin={f.asin} mkt={f.mkt} lado={52} redondeo={10} titulo={f.titulo ?? f.sku} />
        <div className="min-w-0 flex-1">
          <a href={f.asin ? urlProducto(f.mkt, f.asin) : undefined} target="_blank" rel="noreferrer" className="block truncate text-[13.5px] font-medium text-[var(--ls-t1)] hover:underline" title={f.titulo ?? undefined}>{f.titulo ?? f.sku}</a>
          <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--ls-t4)]">{bandera(f.mkt)} {f.asin} · {f.sku} · {entero(f.stock)} en el almacén</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Pastilla tono={v.tono}><v.icono className="h-3 w-3" aria-hidden />{v.texto}</Pastilla>
            <Pastilla tono={f.confianza === 'alta' ? 'verde' : f.confianza === 'media' ? 'ambar' : 'gris'} title="Alta: con visitas de Amazon y (Keepa o tu conversión). Media: con una de las dos. Baja: estimado"><BadgeCheck className="h-3 w-3" aria-hidden />confianza {f.confianza}</Pastilla>
            {f.yaEnFba === 'sin_stock' && <Pastilla tono="azul" title={f.skuFba ? `Se manda el SKU por FBA que ya tienes: ${f.skuFba}` : undefined}>Reponer FBA</Pastilla>}
            {marca && 'otroPais' in marca && marca.otroPais && <Pastilla tono="gris" title="La remesa de este cliente va a otro país: este no entra en la propuesta">otro país</Pastilla>}
            {marca && 'porOtroPais' in marca && marca.porOtroPais && (
              <Pastilla tono="ambar" title={`La remesa entra por ${paisCorto(marca.porOtroPais)}: para venderse con Prime en ${paisCorto(f.mkt)} el producto tiene que estar en Pan-EU`}>entra por {paisCorto(marca.porOtroPais)} · Pan-EU</Pastilla>
            )}
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[22px] font-semibold leading-none tracking-[-0.02em] tabular-nums" style={{ color: f.extraMes > 0 ? 'var(--ls-e-verde)' : 'var(--ls-t3)' }}>{f.extraMes > 0 ? '+' : ''}{dinero(f.extraMes, f.moneda, 0)}</p>
          <p className="mt-1 text-[11px] text-[var(--ls-t4)]" title="Lo que ganarías de más cada mes frente a hoy por FBM, si no te quedas sin stock">al mes de más{f.limitadoPorStock ? ', reponiendo' : ''}</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px border-y border-[var(--ls-linea)] bg-[var(--ls-linea)] sm:grid-cols-4">
        <Dato icono={Package} etiqueta="Mandar" valor={f.mandar > 0 ? `${entero(f.mandar)} uds` : 'Nada'} nota={f.mandar === 0 ? 'no compensa' : f.diasEnVender != null ? `se venden en ~${entero(f.diasEnVender)} ${f.diasEnVender === 1 ? 'día' : 'días'}` : `para ${entero(f.udsMesFba)} uds/mes`} />
        <Dato icono={TrendingUp} etiqueta="Precio con FBA" valor={dinero(f.precioFba, f.moneda)} nota={f.sueloFba != null ? `suelo ${dinero(f.sueloFba, f.moneda)}` : ''} />
        <Dato icono={Truck} etiqueta="Buy Box" valor={`~${Math.round(f.cuota * 100)} %`} nota={f.cuotaHoy != null ? `hoy ${pct(f.cuotaHoy * 100, 0)}` : 'hoy, sin dato'} />
        <Dato icono={Eye} etiqueta="Visitas/mes" valor={f.visitasMes != null ? entero(f.visitasMes) : '—'} nota={f.conversion != null ? `convierte ${pct(f.conversion * 100, 1)}` : ''} />
      </div>

      <div className="space-y-1.5 px-4 py-3">
        <Barra texto="Hoy por FBM" valor={f.gananciaMesHoy} max={maxBarra} moneda={f.moneda} color="var(--ls-e-violeta)" detalle={f.margenHoyUd != null ? `${entero(f.udsMesHoy)} uds × ${dinero(f.margenHoyUd, f.moneda)}` : 'sin margen calculable'} />
        {f.fbmAmazon && <Barra texto="FBM bajando" valor={f.fbmAmazon.gananciaMes} max={maxBarra} moneda={f.moneda} color="var(--ls-e-azul)" detalle={`${entero(f.fbmAmazon.udsMes)} uds × ${dinero(f.fbmAmazon.margenUd, f.moneda)}`} />}
        <Barra texto="Con FBA" valor={f.gananciaMesFba} max={maxBarra} moneda={f.moneda} color={color} detalle={`${entero(f.udsMesFba)} uds × ${dinero(f.margenFbaUd, f.moneda)}`} />
      </div>

      {f.mandar > 0 && f.gananciaEnvio > 0 && <p className="mx-4 mb-2.5 flex flex-wrap items-center gap-x-1.5 rounded-[10px] px-3 py-2 text-[12px] text-[var(--ls-t2)]" style={{ background: mezcla(color, 8) }}>
        <PackageCheck className="h-3.5 w-3.5 shrink-0" style={{ color }} />
        Este envío: <b className="tabular-nums text-[var(--ls-t1)]">{entero(f.mandar)} uds → {dinero(f.gananciaEnvio, f.moneda, 0)}</b>
        {f.diasEnVender != null && <span className="text-[var(--ls-t3)]">en ~{entero(f.diasEnVender)} {f.diasEnVender === 1 ? 'día' : 'días'}</span>}
        {f.diasEnVenderHoy != null && <span className="text-[var(--ls-t4)]">· por FBM, ~{f.diasEnVenderHoy >= 60 ? `${entero(f.diasEnVenderHoy / 30)} meses` : `${entero(f.diasEnVenderHoy)} días`}</span>}
      </p>}

      <ul className="space-y-1 px-4 pb-3 text-[12.5px] leading-[1.45] text-[var(--ls-t2)]">
        {(abierta ? f.razones : f.razones.slice(0, 2)).filter((r) => !/^Este envío/.test(r)).map((r) => <li key={r} className="flex gap-2"><span className="mt-[7px] h-1 w-1 shrink-0 rounded-full" style={{ background: color }} />{legible(r)}</li>)}
        {(abierta ? f.riesgos : f.riesgos.slice(0, 1)).map((r) => <li key={r} className="flex gap-2 text-[var(--ls-t3)]"><AlertTriangle className="mt-[2px] h-3.5 w-3.5 shrink-0 text-[var(--ls-e-ambar)]" />{legible(r)}</li>)}
      </ul>

      {abierta && (
        <div className="space-y-2 border-t border-[var(--ls-linea)] px-4 py-3 text-[12px] text-[var(--ls-t3)]">
          <p>Hoy: {f.precioBuybox != null ? <>Buy Box a <b className="text-[var(--ls-t1)]">{dinero(f.precioBuybox, f.moneda)}</b>{f.canalBuybox ? ` (${f.canalBuybox})` : ''}{f.vendedorBuybox ? <> · <NombreVendedor id={f.vendedorBuybox} className="text-[var(--ls-t2)]" /></> : null}</> : 'sin Buy Box'} · tu precio {dinero(f.precio, f.moneda)}</p>
          {f.demandaMes != null && <p>El listing vende ~<b className="text-[var(--ls-t1)]">{entero(f.demandaMes)}</b> uds/mes entre todos ({f.demandaFuente ? FUENTE[f.demandaFuente] : ''}).</p>}
          {f.buybox30 && f.buybox30.length > 0 && (
            <div>
              <p className="mb-1">Quién se llevó la Buy Box en 30 días (Keepa):</p>
              <ul className="space-y-1">
                {f.buybox30.slice(0, 5).map((b) => (
                  <li key={b.v} className="flex items-center gap-2">
                    <NombreVendedor id={b.v} className="w-[150px] shrink-0 truncate text-[var(--ls-t2)]" />
                    <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--ls-sup3)]"><span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(2, b.pct)}%`, background: b.fba ? 'var(--ls-e-cian)' : 'var(--ls-e-violeta)' }} /></span>
                    <span className="w-[74px] text-right tabular-nums">{pct(b.pct, 0)} · {b.fba ? 'FBA' : 'FBM'}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {(f.razones.length > 2 || f.riesgos.length > 1 || f.buybox30?.length || f.demandaMes != null) && (
        <button type="button" onClick={() => setAbierta((x) => !x)} className={cx('w-full border-t border-[var(--ls-linea)] px-4 py-2 text-left text-[12px] text-[var(--ls-acc)] hover:bg-[var(--ls-sup2)]')}>
          {abierta ? 'Menos' : 'Por qué, con todos los datos'}
        </button>
      )}
    </article>
  )
}

function Dato({ icono: Icono, etiqueta, valor, nota }: { icono: typeof Package; etiqueta: string; valor: string; nota: string }) {
  return (
    <div className="min-w-0 bg-[var(--ls-sup)] px-3 py-2">
      <p className="flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ls-t4)]"><Icono className="h-3 w-3" />{etiqueta}</p>
      <p className="mt-0.5 truncate text-[15px] font-semibold tabular-nums text-[var(--ls-t1)]">{valor}</p>
      <p className="truncate text-[11px] text-[var(--ls-t4)]" title={nota}>{nota || ' '}</p>
    </div>
  )
}

function Barra({ texto, valor, max, moneda, color, detalle }: { texto: string; valor: number; max: number; moneda: string; color: string; detalle: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2 text-[11.5px]">
      <span className="w-[86px] shrink-0 text-[var(--ls-t3)]">{texto}</span>
      <span className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--ls-sup3)]">
        <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700" style={{ width: `${Math.max(valor > 0 ? 3 : 0, (valor / max) * 100)}%`, background: color }} />
      </span>
      <span className="w-[88px] shrink-0 text-right font-medium tabular-nums text-[var(--ls-t1)]">{dinero(valor, moneda, 0)}/mes</span>
      <span className="hidden w-[130px] shrink-0 truncate text-[var(--ls-t4)] sm:block" title={detalle}>{detalle}</span>
    </div>
  )
}

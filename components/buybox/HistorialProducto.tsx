'use client'

import { useEffect, useMemo, useState } from 'react'
import { Crown, LogIn, LogOut, ShoppingBag, Swords } from 'lucide-react'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import type { FilaBB, HistorialBB, VentaBB } from '@/lib/buybox/tipos-ui'
import { AvatarVendedor, bandera, cx, dinero, entero, hace, nombrePais, Pastilla, pct, urlVendedor, useAncho, useTextoMotor, Valoracion } from './piezas'

/**
 * EL HISTORIAL DE UN PRODUCTO, dentro de su ficha:
 *  · Ventas: cada pedido como un punto a su precio, sobre la banda de la Buy Box y nuestro precio de cada día; debajo, en qué precios se vende.
 *  · Competencia: quién compite en ESTE producto, cuánto se lleva la Buy Box, cómo va de precio frente a nosotros y cuándo entra o sale.
 */
type Vista = 'ventas' | 'competencia'
const DIA = 86_400_000

export function HistorialProducto({ f, cliente }: { f: FilaBB; cliente: string }) {
  const [vista, setVista] = useState<Vista>('ventas')
  const [dias, setDias] = useState<'30' | '90' | '180'>('90')
  const [h, setH] = useState<HistorialBB | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    setH(null)
    setError(null)
    const q = new URLSearchParams({ cliente, c: f.connectionId, mkt: f.mkt, sku: f.sku, dias })
    if (f.asin) q.set('asin', f.asin)
    fetch(`/api/buybox/historial?${q}`, { cache: 'no-store' })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j?.error ?? `Error ${r.status}`); return j as HistorialBB })
      .then((j) => { if (vivo) setH(j) })
      .catch((e) => { if (vivo) setError(e instanceof Error ? e.message : 'No se ha podido leer') })
    return () => { vivo = false }
  }, [cliente, f.connectionId, f.mkt, f.sku, f.asin, dias])

  return (
    <div className="rounded-[12px] border border-[var(--ls-linea)]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ls-linea)] px-3 py-2">
        <Segmentado etiqueta="Historial" tamano="sm" valor={vista} onCambio={setVista} opciones={[
          { id: 'ventas', texto: 'Ventas y precio', cuenta: h?.resumen.unidades },
          { id: 'competencia', texto: 'Competencia', cuenta: h?.rivales.length },
        ]} />
        <Segmentado etiqueta="Periodo" tamano="sm" valor={dias} onCambio={setDias} opciones={[{ id: '30', texto: '30 d' }, { id: '90', texto: '90 d' }, { id: '180', texto: '180 d' }]} />
      </div>
      {error && <p className="px-3 py-6 text-center text-[12.5px] text-[var(--ls-e-rojo)]">{error}</p>}
      {!error && !h && <p className="px-3 py-10 text-center text-[12.5px] text-[var(--ls-t4)]">Cargando el historial…</p>}
      {h && vista === 'ventas' && <Ventas h={h} f={f} />}
      {h && vista === 'competencia' && <Competencia h={h} f={f} />}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Ventas y precio                                                     */
/* ------------------------------------------------------------------ */

function Ventas({ h, f }: { h: HistorialBB; f: FilaBB }) {
  const m = h.moneda
  const r = h.resumen
  return (
    <div className="space-y-3 p-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Mini t={`Unidades · ${h.dias} d`} v={entero(r.unidades)} n={`${entero(r.unidades30)} en 30 días · ${entero(r.pedidos)} pedidos`} />
        <Mini t="Precio medio vendido" v={dinero(r.precioMedio, m)} n={r.precioMin != null ? `de ${dinero(r.precioMin, m)} a ${dinero(r.precioMax, m)}` : 'sin precio todavía'} />
        <Mini t="Ingresos (con IVA)" v={dinero(r.ingresos, m, 0)} n={r.ultimaVenta ? `última venta ${hace(r.ultimaVenta)}` : 'sin ventas'} />
        <Mini t="Hoy vs. lo vendido" v={f.precio != null && r.precioMedio ? pct(((f.precio - r.precioMedio) / r.precioMedio) * 100, 1) : '—'} n={f.precio != null ? `ahora a ${dinero(f.precio, m)}` : 'sin precio'} tono={f.precio != null && r.precioMedio ? (f.precio > r.precioMedio * 1.1 ? 'ambar' : 'normal') : 'normal'} />
      </div>
      <Grafica h={h} f={f} />
      {h.porPrecio.length > 0 && <PorPrecio h={h} f={f} />}
      {h.otrosPaises.length > 0 && (
        <p className="text-[11.5px] text-[var(--ls-t4)]">
          También vendido en otros países: {h.otrosPaises.map((o) => `${bandera(o.mkt)} ${o.unidades} u.`).join(' · ')}
        </p>
      )}
      {h.ventas.length > 0 && <ListaVentas ventas={h.ventas} moneda={m} />}
    </div>
  )
}

function Mini({ t, v, n, tono = 'normal' }: { t: string; v: string; n?: string; tono?: 'normal' | 'ambar' }) {
  return (
    <div className="rounded-[10px] bg-[var(--ls-sup2)] px-3 py-2">
      <p className="text-[11px] text-[var(--ls-t4)]">{t}</p>
      <p className="text-[16px] font-semibold tabular-nums" style={{ color: tono === 'ambar' ? 'var(--ls-e-ambar)' : 'var(--ls-t1)' }}>{v}</p>
      {n && <p className="truncate text-[11px] text-[var(--ls-t4)]" title={n}>{n}</p>}
    </div>
  )
}

/** Cada venta es un punto a su precio; detrás, la banda de la Buy Box de cada día y nuestro precio (lo que leyó el motor) */
function Grafica({ h, f }: { h: HistorialBB; f: FilaBB }) {
  const [sobre, setSobre] = useState<VentaBB | null>(null)
  // Al ancho real (W en px): el texto mide siempre 10,5 px, sin estirarse con la pantalla
  const [refCaja, W] = useAncho()
  const H = 240, PI = 52, PD = 14, PA = 14, PB = 26
  const fin = Date.now()
  const inicio = fin - h.dias * DIA
  const ventas = h.ventas.filter((v) => v.precio != null && Date.parse(v.fecha) >= inicio)
  const valores = [
    ...ventas.map((v) => v.precio!),
    ...h.serie.flatMap((s) => [s.precioMin, s.precioMax, s.buyboxMin, s.buyboxMax]),
    ...h.cambios.filter((c) => c.tipo === 'precio').flatMap((c) => [c.antes, c.despues]),
    f.precio, f.precioBuybox,
  ].filter((x): x is number => x != null && x > 0)
  if (valores.length === 0) {
    return <p className="rounded-[10px] bg-[var(--ls-sup2)] px-3 py-8 text-center text-[12.5px] text-[var(--ls-t4)]">Sin ventas ni lecturas en este periodo.</p>
  }
  let lo = Math.min(...valores), hi = Math.max(...valores)
  const marg = Math.max((hi - lo) * 0.12, hi * 0.03, 0.5)
  lo = Math.max(0, lo - marg); hi += marg
  const x = (t: number) => PI + ((t - inicio) / (fin - inicio)) * Math.max(1, W - PI - PD)
  const y = (v: number) => PA + (1 - (v - lo) / (hi - lo)) * (H - PA - PB)
  const xDia = (d: string) => x(Date.parse(`${d}T12:00:00Z`))
  const anchoDia = Math.max(2, Math.max(1, W - PI - PD) / h.dias - 1)
  const ticksY = Array.from({ length: 5 }, (_, i) => lo + ((hi - lo) * i) / 4)
  const ticksX = Array.from({ length: 6 }, (_, i) => inicio + ((fin - inicio) * i) / 5)
  const radio = (u: number) => 3.6 + Math.min(6, Math.sqrt(u - 1) * 2.2)

  // Nuestro precio, a escalones, desde los cambios del registro (solo los reales)
  const cambiosReales = h.cambios.filter((c) => c.tipo === 'precio' && c.despues != null)
  const escalones: string[] = []
  if (cambiosReales.length > 0) {
    let previo = cambiosReales[0].antes ?? cambiosReales[0].despues!
    let px = x(Math.max(inicio, Date.parse(cambiosReales[0].at) - 3 * DIA))
    escalones.push(`M${px},${y(previo)}`)
    for (const c of cambiosReales) {
      const cx_ = x(Math.max(inicio, Date.parse(c.at)))
      escalones.push(`L${cx_},${y(previo)}`, `L${cx_},${y(c.despues!)}`)
      previo = c.despues!
      px = cx_
    }
    escalones.push(`L${x(fin)},${y(f.precio ?? previo)}`)
  }

  return (
    <div className="relative">
      <div ref={refCaja} style={{ height: H }}>
      {W > 0 && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block select-none" role="img" aria-label={`Ventas y precios de los últimos ${h.dias} días`} onMouseLeave={() => setSobre(null)}>
        {ticksY.map((v) => (
          <g key={v}>
            <line x1={PI} x2={W - PD} y1={y(v)} y2={y(v)} stroke="var(--ls-linea)" strokeDasharray="3 5" />
            <text x={PI - 6} y={y(v) + 4} fontSize="10.5" fill="var(--ls-t4)" textAnchor="end">{v.toLocaleString('es-ES', { maximumFractionDigits: v < 20 ? 2 : 0 })}</text>
          </g>
        ))}
        {ticksX.map((t, i) => (
          <text key={t} x={x(t)} y={H - 8} fontSize="10.5" fill="var(--ls-t4)" textAnchor={i === 0 ? 'start' : i === ticksX.length - 1 ? 'end' : 'middle'}>
            {new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}
          </text>
        ))}
        {/* Banda de la Buy Box de cada día */}
        {h.serie.filter((s) => s.buyboxMin != null && s.buyboxMax != null).map((s) => (
          <rect key={`bb${s.dia}`} x={xDia(s.dia) - anchoDia / 2} width={anchoDia} y={y(s.buyboxMax!) - 1} height={Math.max(2, y(s.buyboxMin!) - y(s.buyboxMax!) + 2)} rx={1.5} fill="var(--ls-e-azul)" opacity={0.28}>
            <title>{`${s.dia} · Buy Box ${dinero(s.buyboxMin, h.moneda)}${s.buyboxMax !== s.buyboxMin ? ` – ${dinero(s.buyboxMax, h.moneda)}` : ''}${s.pct != null ? ` · nuestra el ${s.pct} %` : ''}`}</title>
          </rect>
        ))}
        {/* Nuestro precio de cada día (lo que leyó el motor) */}
        {h.serie.filter((s) => s.precioMin != null && s.precioMax != null).map((s) => (
          <rect key={`np${s.dia}`} x={xDia(s.dia) - 1} width={2} y={y(s.precioMax!) - 1.5} height={Math.max(3, y(s.precioMin!) - y(s.precioMax!) + 3)} rx={1} fill="var(--ls-t3)" opacity={0.6}>
            <title>{`${s.dia} · nuestro precio ${dinero(s.precioMin, h.moneda)}${s.precioMax !== s.precioMin ? ` – ${dinero(s.precioMax, h.moneda)}` : ''}`}</title>
          </rect>
        ))}
        {escalones.length > 0 && <path d={escalones.join(' ')} fill="none" stroke="var(--ls-t2)" strokeWidth={1.6} strokeLinejoin="round" opacity={0.8} />}
        {/* Hoy: nuestro precio y el de la Buy Box */}
        {f.precio != null && (
          <g>
            <line x1={PI} x2={W - PD} y1={y(f.precio)} y2={y(f.precio)} stroke="var(--ls-t2)" strokeDasharray="5 4" opacity={0.55} />
            <text x={PI + 6} y={y(f.precio) - 5} fontSize="10.5" fill="var(--ls-t2)" stroke="var(--ls-sup)" strokeWidth={3.5} paintOrder="stroke" fontWeight={600}>Nuestro hoy {dinero(f.precio, h.moneda)}</text>
          </g>
        )}
        {f.precioBuybox != null && f.buybox !== 'nuestra' && (
          <g>
            <line x1={PI} x2={W - PD} y1={y(f.precioBuybox)} y2={y(f.precioBuybox)} stroke="var(--ls-e-azul)" strokeDasharray="2 4" />
            <text x={PI + 6} y={y(f.precioBuybox) + (f.precio != null && f.precioBuybox < f.precio ? 13 : -5)} fontSize="10.5" fill="var(--ls-e-azul)" stroke="var(--ls-sup)" strokeWidth={3.5} paintOrder="stroke" fontWeight={600}>Buy Box hoy {dinero(f.precioBuybox, h.moneda)}</text>
          </g>
        )}
        {/* Las ventas */}
        {ventas.map((v, i) => (
          <circle
            key={`${v.fecha}${i}`}
            cx={x(Date.parse(v.fecha))}
            cy={y(v.precio!)}
            r={radio(v.unidades)}
            fill="var(--ls-mod-marketing)"
            fillOpacity={sobre === v ? 1 : 0.78}
            stroke="var(--ls-sup)"
            strokeWidth={1.5}
            className="cursor-pointer"
            onMouseEnter={() => setSobre(v)}
          />
        ))}
      </svg>}
      </div>
      {sobre && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-[9px] border border-[var(--ls-linea2)] bg-[var(--ls-sup)] px-2.5 py-1.5 text-[11.5px] shadow-[var(--ls-sombra-2)]"
          style={{ left: `${Math.min(84, Math.max(16, (x(Date.parse(sobre.fecha)) / W) * 100))}%`, top: `calc(${(y(sobre.precio!) / H) * 100}% - 10px)` }}
        >
          <b className="tabular-nums text-[var(--ls-t1)]">{dinero(sobre.precio, h.moneda)}</b>
          <span className="text-[var(--ls-t3)]"> · {sobre.unidades} {sobre.unidades === 1 ? 'unidad' : 'unidades'}{sobre.promo > 0 ? ` · promo −${dinero(sobre.promo, h.moneda)}` : ''}</span>
          <span className="block text-[var(--ls-t4)]">{new Date(sobre.fecha).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{sobre.canal ? ` · ${sobre.canal.toUpperCase()}` : ''}{/pending/i.test(sobre.estado ?? '') ? ' · pendiente' : ''}</span>
        </div>
      )}
      <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-[var(--ls-t4)]">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[var(--ls-mod-marketing)]" />Venta (más grande = más unidades)</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-[var(--ls-e-azul)] opacity-40" />Buy Box del día</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-[3px] rounded bg-[var(--ls-t2)]" />Nuestro precio</span>
        {h.serie.length < 3 && <span>La banda diaria se va llenando con las lecturas del motor (empezó el 28 nov)</span>}
      </p>
    </div>
  )
}

/** En qué precios se vende: una barra por escalón de precio, marcando el precio de hoy y el de la Buy Box */
function PorPrecio({ h, f }: { h: HistorialBB; f: FilaBB }) {
  const max = Math.max(...h.porPrecio.map((p) => p.unidades))
  const total = h.porPrecio.reduce((a, p) => a + p.unidades, 0)
  const mejor = [...h.porPrecio].sort((a, b) => b.unidades - a.unidades)[0]
  const filas = h.porPrecio.length > 14 ? [...h.porPrecio].sort((a, b) => b.unidades - a.unidades).slice(0, 14).sort((a, b) => a.precio - b.precio) : h.porPrecio
  const cerca = (p: number, v: number | null) => v != null && Math.abs(p - v) <= (p < 20 ? 0.25 : 0.5)
  return (
    <div className="rounded-[10px] border border-[var(--ls-linea)]">
      <p className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--ls-linea)] px-3 py-2 text-[12px]">
        <span className="font-medium text-[var(--ls-t2)]">A qué precio se vende</span>
        {mejor && <span className="text-[var(--ls-t4)]">Donde más: <b className="text-[var(--ls-t1)]">{dinero(mejor.precio, h.moneda)}</b> ({pct((mejor.unidades / total) * 100, 0)} de las unidades)</span>}
      </p>
      <ul className="space-y-1 px-3 py-2">
        {filas.map((p) => (
          <li key={p.precio} className="flex items-center gap-2 text-[12px] tabular-nums">
            <span className={cx('w-[78px] shrink-0 text-right', cerca(p.precio, f.precio) ? 'font-semibold text-[var(--ls-t1)]' : 'text-[var(--ls-t3)]')}>{dinero(p.precio, h.moneda)}</span>
            <span className="relative h-[14px] flex-1 overflow-hidden rounded-[4px] bg-[var(--ls-sup2)]">
              <span className="absolute inset-y-0 left-0 rounded-[4px]" style={{ width: `${(p.unidades / max) * 100}%`, background: 'var(--ls-mod-marketing)', opacity: p === mejor ? 1 : 0.55 }} />
            </span>
            <span className="w-[44px] shrink-0 text-right text-[var(--ls-t2)]">{p.unidades} u.</span>
            <span className="w-[86px] shrink-0 text-[10.5px] text-[var(--ls-t4)]">{cerca(p.precio, f.precio) ? '← precio de hoy' : cerca(p.precio, f.precioBuybox) ? '← Buy Box hoy' : ''}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function ListaVentas({ ventas, moneda }: { ventas: VentaBB[]; moneda: string }) {
  const [todas, setTodas] = useState(false)
  const lista = todas ? ventas : ventas.slice(0, 8)
  return (
    <div className="rounded-[10px] border border-[var(--ls-linea)]">
      <p className="flex items-center gap-1.5 border-b border-[var(--ls-linea)] px-3 py-2 text-[12px] font-medium text-[var(--ls-t2)]"><ShoppingBag className="h-3.5 w-3.5 text-[var(--ls-t4)]" />Últimos pedidos</p>
      <table className="w-full text-[12px] tabular-nums">
        <tbody>
          {lista.map((v, i) => (
            <tr key={`${v.fecha}${i}`} className="border-b border-[var(--ls-linea)] last:border-b-0">
              <td className="px-3 py-1.5 text-[var(--ls-t3)]">{new Date(v.fecha).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
              <td className="px-2 py-1.5 text-[var(--ls-t3)]">{v.canal?.toUpperCase() ?? ''}{/pending/i.test(v.estado ?? '') ? <span className="ml-1 text-[var(--ls-e-ambar)]">pendiente</span> : ''}</td>
              <td className="px-2 py-1.5 text-right text-[var(--ls-t2)]">{v.unidades} u.</td>
              <td className="px-3 py-1.5 text-right font-medium text-[var(--ls-t1)]">{dinero(v.precio, moneda)}{v.promo > 0 && <span className="ml-1 text-[10.5px] font-normal text-[var(--ls-e-verde)]">−{dinero(v.promo, moneda)}</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {ventas.length > 8 && (
        <button type="button" onClick={() => setTodas((t) => !t)} className="w-full border-t border-[var(--ls-linea)] py-1.5 text-[12px] text-[var(--ls-acc)] hover:underline">
          {todas ? 'Ver menos' : `Ver los ${ventas.length} pedidos`}
        </button>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Competencia                                                         */
/* ------------------------------------------------------------------ */

function Competencia({ h, f }: { h: HistorialBB; f: FilaBB }) {
  const legible = useTextoMotor()
  const rivales = useMemo(() => [...h.rivales].sort((a, b) => b.buyboxVeces - a.buyboxVeces || b.lecturas - a.lecturas), [h.rivales])
  if (rivales.length === 0 && h.movimientosRivales.length === 0) {
    return <p className="px-3 py-10 text-center text-[12.5px] text-[var(--ls-t4)]">Aún no hay rivales registrados en este producto en {nombrePais(f.mkt)}. El patrón se va armando con cada lectura del motor (más rápido con el dinámico encendido).</p>
  }
  return (
    <div className="space-y-3 p-3">
      <p className="text-[12px] leading-[1.5] text-[var(--ls-t3)]">
        <Swords className="mr-1 inline h-3.5 w-3.5 align-[-2px]" />
        Los que han aparecido en <b className="text-[var(--ls-t1)]">este producto</b> en {nombrePais(f.mkt)}: cuánto se llevan la Buy Box (en todos los productos donde coincidimos), su precio frente al nuestro y su forma de jugar.
      </p>
      <ul className="divide-y divide-[var(--ls-linea)] rounded-[10px] border border-[var(--ls-linea)]">
        {rivales.map((r) => {
          const ahora = f.vendedorBuybox === r.vendedor
          return (
            <li key={r.vendedor} className="flex items-start gap-3 px-3 py-2.5">
              <AvatarVendedor id={r.vendedor} nombre={r.nombre} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <a href={urlVendedor(f.mkt, r.vendedor)} target="_blank" rel="noreferrer" className="truncate text-[13px] font-medium text-[var(--ls-t1)] hover:underline" title={r.vendedor}>{r.nombre ?? r.vendedor}</a>
                  {ahora && <Pastilla tono="rojo"><Crown className="h-3 w-3" />Tiene la Buy Box ahora</Pastilla>}
                  <Pastilla tono={r.canal === 'FBA' ? 'cian' : r.canal === 'FBM' ? 'violeta' : 'gris'}>{r.canal}</Pastilla>
                  <Valoracion v={{ nombre: r.nombre, valoracion: r.valoracion, valoraciones: r.valoraciones }} />
                </div>
                <p className="mt-0.5 text-[12px] leading-[1.45] text-[var(--ls-t3)]">{r.perfil}</p>
                <p className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[11.5px] tabular-nums text-[var(--ls-t4)]">
                  <span>Buy Box <b className="text-[var(--ls-t2)]">{pct(r.buyboxPct, 0)}</b></span>
                  <span>Frente a nosotros <b style={{ color: r.diffMediaPct < 0 ? 'var(--ls-e-rojo)' : 'var(--ls-e-verde)' }}>{r.diffMediaPct > 0 ? '+' : ''}{pct(r.diffMediaPct, 1)}</b></span>
                  <span>Más barato el {pct(r.porDebajoPct, 0)} de las veces</span>
                  {r.reacciones > 0 && <span className="text-[var(--ls-e-ambar)]">Reaccionó {r.reacciones} {r.reacciones === 1 ? 'vez' : 'veces'} a nuestras bajadas</span>}
                  <span>Visto {hace(r.ultimaVez)}</span>
                </p>
              </div>
            </li>
          )
        })}
      </ul>
      {h.movimientosRivales.length > 0 && (
        <div className="rounded-[10px] border border-[var(--ls-linea)]">
          <p className="border-b border-[var(--ls-linea)] px-3 py-2 text-[12px] font-medium text-[var(--ls-t2)]">Quién entra y quién sale</p>
          <ul className="divide-y divide-[var(--ls-linea)]">
            {h.movimientosRivales.slice(0, 20).map((m, i) => {
              const r = h.rivales.find((x) => x.vendedor === m.vendedor)
              return (
                <li key={`${m.at}${i}`} className="flex items-center gap-2 px-3 py-1.5 text-[12px]">
                  {m.tipo === 'competidor_entra' ? <LogIn className="h-3.5 w-3.5 text-[var(--ls-e-violeta)]" /> : <LogOut className="h-3.5 w-3.5 text-[var(--ls-t4)]" />}
                  <span className="min-w-0 flex-1 truncate text-[var(--ls-t2)]">{r?.nombre ?? m.vendedor} <span className="text-[var(--ls-t4)]">· {legible(m.motivo)}</span></span>
                  <span className="shrink-0 text-[11px] text-[var(--ls-t4)]">{hace(m.at)}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </div>
  )
}

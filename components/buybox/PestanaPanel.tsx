'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Crown, Percent, ShieldAlert, ShieldCheck, Target, TrendingDown, TrendingUp, UserX, Zap } from 'lucide-react'
import { Boton } from '@/components/ui-ls/Boton'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import type { EventoBB, FilaBB, PuntoEvolucion } from '@/lib/buybox/tipos-ui'
import { Anillo, bandera, Cifra, cx, dinero, entero, MargenTexto, NombreVendedor, nombrePais, pct, Seccion, useAncho } from './piezas'
import { FilaEvento } from './PestanaRegistro'
import type { PestanaBB } from './BuyBoxApp'
import { esGanable, esSinRemedio, type FiltroBB } from '@/lib/buybox/decisiones'

type IrA = (t: PestanaBB, inicial?: { filtro?: FiltroBB; texto?: string }) => void

export function PestanaPanel({ filas, evolucion, cliente, onIr, puestaEnMarcha }: { filas: FilaBB[]; evolucion: PuntoEvolucion[]; cliente: string; onIr: IrA; puestaEnMarcha?: React.ReactNode }) {
  const leidas = filas.filter((f) => f.buybox != null)
  const nuestras = leidas.filter((f) => f.buybox === 'nuestra')
  const perdidas = leidas.filter((f) => f.buybox === 'de_otro' || f.buybox === 'nadie')
  // Los mismos criterios que Decisiones y Productos (lib/buybox/decisiones.ts): «ganable» es bajando, no subiendo
  const ganables = perdidas.filter(esGanable)
  const sinRemedio = perdidas.filter(esSinRemedio)
  const dinamicos = filas.filter((f) => f.dinamico)
  const sinCoste = filas.filter((f) => f.coste == null)
  const conMargen = leidas.filter((f) => f.margenActualPct != null)
  const margenMedio = conMargen.length ? conMargen.reduce((a, f) => a + (f.margenActualPct ?? 0), 0) / conMargen.length : null
  const hoy = filas.reduce((a, f) => ({ l: a.l + f.diaLecturas, g: a.g + f.diaGanadas }), { l: 0, g: 0 })

  const porPais = useMemo(() => {
    const m = new Map<string, { total: number; nuestras: number; dinamicos: number }>()
    for (const f of leidas) {
      const a = m.get(f.mkt) ?? { total: 0, nuestras: 0, dinamicos: 0 }
      a.total++
      if (f.buybox === 'nuestra') a.nuestras++
      if (f.dinamico) a.dinamicos++
      m.set(f.mkt, a)
    }
    return [...m.entries()].sort((a, b) => b[1].total - a[1].total)
  }, [leidas])
  const porMarca = useMemo(() => {
    const m = new Map<string, { total: number; nuestras: number }>()
    for (const f of leidas) {
      const k = f.marca?.trim() || 'Sin marca'
      const a = m.get(k) ?? { total: 0, nuestras: 0 }
      a.total++
      if (f.buybox === 'nuestra') a.nuestras++
      m.set(k, a)
    }
    return [...m.entries()].sort((a, b) => b[1].total - a[1].total).slice(0, 10)
  }, [leidas])

  const [eventos, setEventos] = useState<EventoBB[] | null>(null)
  useEffect(() => {
    void fetch(`/api/buybox/eventos?cliente=${cliente}&tipo=gana,pierde,precio,simulado,fallo,aviso`, { cache: 'no-store' }).then((r) => r.json()).then((j) => setEventos(j.eventos ?? [])).catch(() => setEventos([]))
  }, [cliente])
  const tituloDe = useMemo(() => new Map(filas.map((f) => [`${f.mkt}|${f.sku}`, f])), [filas])

  return (
    <div className="min-w-0 space-y-4">
      {puestaEnMarcha}
      <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1.5fr)_repeat(3,minmax(0,1fr))]">
        <Heroe pct={leidas.length ? (nuestras.length / leidas.length) * 100 : 0} nuestras={nuestras.length} leidas={leidas.length} hoyPct={hoy.l ? (hoy.g / hoy.l) * 100 : null} ganables={ganables.length} sinLeer={filas.length - leidas.length} />
        <Cifra i={1} icono={UserX} etiqueta="La tiene otro" valor={entero(perdidas.length)} nota={<><b className="text-[var(--ls-t1)]">{entero(ganables.length)}</b> se podrían ganar con margen · <b className="text-[var(--ls-t1)]">{entero(sinRemedio.length)}</b> sin remedio</>} tono={perdidas.length ? 'rojo' : 'verde'} />
        <Cifra i={2} icono={Percent} etiqueta="Margen medio hoy" valor={margenMedio != null ? pct(margenMedio, 1) : '—'} nota={sinCoste.length ? `${entero(sinCoste.length)} productos sin coste (no cuentan)` : 'Todos con coste'} tono={margenMedio == null ? undefined : margenMedio >= 15 ? 'verde' : margenMedio >= 8 ? 'ambar' : 'rojo'} />
        <Cifra i={3} icono={Zap} etiqueta="Precio dinámico" valor={entero(dinamicos.length)} nota={`de ${entero(filas.length)} productos vigilados`} />
      </div>

      <SaludMotor filas={filas} eventos={eventos} onIr={onIr} />

      <Seccion titulo="Evolución del % de Buy Box" subtitulo="De todas las lecturas de cada día, en cuántas la oferta destacada era la nuestra. Últimos 30 días.">
        <Grafico puntos={evolucion} />
      </Seccion>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Seccion
          titulo={<span className="inline-flex items-center gap-2"><TrendingUp className="h-4 w-4 text-[var(--ls-e-verde)]" />Se puede ganar con margen</span>}
          subtitulo="Ahora la tiene otro, pero al precio de ganar seguimos por encima del suelo. Con el dinámico encendido, el motor va a por ellos."
          acciones={<Boton variante="fantasma" tamano="sm" iconoDerecha={ArrowRight} onClick={() => onIr('productos', { filtro: 'ganables' })}>Ver todos</Boton>}
        >
          <ListaCorta filas={[...ganables].sort((a, b) => (b.margenGanar ?? 0) - (a.margenGanar ?? 0)).slice(0, 8)} derecha={(f) => (
            <span className="text-right">
              <span className="block text-[13px] font-medium tabular-nums text-[var(--ls-t1)]">{dinero(f.precioGanar, f.moneda)}</span>
              <MargenTexto importe={f.margenGanar} pctV={f.margenGanarPct} moneda={f.moneda} className="text-[12px]" />
            </span>
          )} vacio="Nada que ganar ahora mismo con margen." />
        </Seccion>
        <Seccion
          titulo={<span className="inline-flex items-center gap-2"><TrendingDown className="h-4 w-4 text-[var(--ls-e-rojo)]" />Se pierde sin remedio</span>}
          subtitulo="Para ganarla habría que bajar del suelo: o el rival vende por debajo de nuestro coste, o el suelo es alto. Revisar coste, proveedor o dejarlo estar."
          acciones={sinRemedio.length > 0 ? <Boton variante="fantasma" tamano="sm" iconoDerecha={ArrowRight} onClick={() => onIr('productos', { filtro: 'sin_remedio' })}>Ver todos</Boton> : undefined}
        >
          <ListaCorta filas={[...sinRemedio].sort((a, b) => (a.precioGanar ?? 0) / (a.suelo ?? 1) - (b.precioGanar ?? 0) / (b.suelo ?? 1)).slice(0, 8)} derecha={(f) => (
            <span className="text-right text-[12px] tabular-nums">
              <span className="block text-[var(--ls-t2)]">gana a <b className="text-[var(--ls-t1)]">{dinero(f.precioGanar, f.moneda)}</b></span>
              <span className="block text-[var(--ls-t4)]">suelo {dinero(f.suelo, f.moneda)}</span>
            </span>
          )} vacio="Ninguno: todo lo perdido se puede ganar con margen." />
        </Seccion>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-3">
        <Seccion titulo="Por país">
          <ul className="divide-y divide-[var(--ls-linea)]">
            {porPais.map(([mkt, x]) => (
              <li key={mkt} className="flex items-center gap-3 px-4 py-[10px] text-[13px]">
                <span className="text-[18px]" aria-hidden>{bandera(mkt)}</span>
                <span className="min-w-0 flex-1 truncate text-[var(--ls-t1)]">{nombrePais(mkt)}</span>
                <Barra pct={x.total ? (x.nuestras / x.total) * 100 : 0} />
                <span className="w-[86px] text-right tabular-nums text-[var(--ls-t3)]">{x.nuestras}/{x.total}</span>
              </li>
            ))}
            {porPais.length === 0 && <li className="px-4 py-6 text-center text-[13px] text-[var(--ls-t4)]">Todavía sin lecturas</li>}
          </ul>
        </Seccion>
        <Seccion titulo="Por marca" subtitulo="Las 10 con más productos">
          <ul className="divide-y divide-[var(--ls-linea)]">
            {porMarca.map(([marca, x]) => (
              <li key={marca} className="flex items-center gap-3 px-4 py-[10px] text-[13px]">
                <span className="min-w-0 flex-1 truncate text-[var(--ls-t1)]">{marca}</span>
                <Barra pct={x.total ? (x.nuestras / x.total) * 100 : 0} />
                <span className="w-[70px] text-right tabular-nums text-[var(--ls-t3)]">{x.nuestras}/{x.total}</span>
              </li>
            ))}
          </ul>
        </Seccion>
        <Seccion titulo="Últimos movimientos" acciones={<Boton variante="fantasma" tamano="sm" iconoDerecha={ArrowRight} onClick={() => onIr('registro')}>Registro</Boton>}>
          <ul className="divide-y divide-[var(--ls-linea)]">
            {eventos == null && <li className="px-4 py-6 text-center text-[13px] text-[var(--ls-t4)]">Cargando…</li>}
            {eventos?.slice(0, 7).map((e) => <FilaEvento key={e.id} e={e} fila={tituloDe.get(`${e.mkt}|${e.sku}`)} compacta />)}
            {eventos?.length === 0 && <li className="px-4 py-6 text-center text-[13px] text-[var(--ls-t4)]">Sin movimientos todavía</li>}
          </ul>
        </Seccion>
      </div>
    </div>
  )
}

function Heroe({ pct: p, nuestras, leidas, hoyPct, ganables, sinLeer }: { pct: number; nuestras: number; leidas: number; hoyPct: number | null; ganables: number; sinLeer: number }) {
  const c = p >= 70 ? 'var(--ls-e-verde)' : p >= 40 ? 'var(--ls-e-ambar)' : 'var(--ls-e-rojo)'
  return (
    <div className="ls-aparecer relative flex min-w-0 items-center gap-5 overflow-hidden rounded-[18px] border p-5 shadow-[var(--ls-sombra-1)]" style={{ borderColor: `color-mix(in srgb, ${c} 28%, transparent)`, background: `radial-gradient(120% 160% at 0% 0%, color-mix(in srgb, ${c} 16%, transparent) 0%, transparent 55%), radial-gradient(90% 120% at 100% 100%, color-mix(in srgb, var(--ls-mod-marketing) 10%, transparent) 0%, transparent 60%), var(--ls-sup)` }}>
      <Anillo pct={p}>
        <span>
          <span className="block text-[30px] font-semibold leading-none tracking-[-0.03em] tabular-nums" style={{ color: c }}>{leidas ? Math.round(p) : '—'}<span className="text-[16px]"> %</span></span>
          <span className="mt-1 block text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ls-t4)]">Buy Box</span>
        </span>
      </Anillo>
      <div className="min-w-0 space-y-2">
        <p className="flex items-center gap-2 text-[15px] font-semibold text-[var(--ls-t1)]"><Crown className="h-4 w-4 text-[var(--ls-mod-marketing)]" />Nuestra en {entero(nuestras)} de {entero(leidas)} productos</p>
        <div className="flex flex-wrap gap-2 text-[12px]">
          {hoyPct != null && <span className="rounded-full border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-2.5 py-1 text-[var(--ls-t2)]">Hoy <b className="text-[var(--ls-t1)]">{pct(hoyPct, 0)}</b> de las lecturas</span>}
          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-2.5 py-1 text-[var(--ls-t2)]"><Target className="h-3 w-3 text-[var(--ls-e-verde)]" /><b className="text-[var(--ls-t1)]">{entero(ganables)}</b> ganables con margen</span>
          {sinLeer > 0 && <span className="rounded-full border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-2.5 py-1 text-[var(--ls-t3)]">{entero(sinLeer)} aún sin leer</span>}
        </div>
      </div>
    </div>
  )
}

function Barra({ pct: p }: { pct: number }) {
  const color = p >= 70 ? 'var(--ls-e-verde)' : p >= 40 ? 'var(--ls-e-ambar)' : 'var(--ls-e-rojo)'
  return (
    <span className="relative h-2 w-[90px] shrink-0 overflow-hidden rounded-full bg-[var(--ls-sup3)]" title={`${Math.round(p)} % con la Buy Box`}>
      <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(2, p)}%`, background: color }} />
    </span>
  )
}

function ListaCorta({ filas, derecha, vacio }: { filas: FilaBB[]; derecha: (f: FilaBB) => React.ReactNode; vacio: string }) {
  if (filas.length === 0) return <p className="px-4 py-6 text-center text-[13px] text-[var(--ls-t4)]">{vacio}</p>
  return (
    <ul className="divide-y divide-[var(--ls-linea)]">
      {filas.map((f) => (
        <li key={`${f.connectionId}|${f.mkt}|${f.sku}`} className="flex items-center gap-3 px-4 py-[9px]">
          <ImagenDeProducto asin={f.asin} mkt={f.mkt} lado={36} redondeo={7} titulo={f.titulo ?? f.sku} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] text-[var(--ls-t1)]" title={f.titulo ?? undefined}>{f.titulo ?? f.sku}</span>
            <span className="block truncate text-[11px] text-[var(--ls-t4)]"><span className="font-mono">{bandera(f.mkt)} {f.asin ?? '—'} · {f.sku}</span>{f.vendedorBuybox && <> · la tiene <NombreVendedor id={f.vendedorBuybox} className="text-[var(--ls-t2)]" /></>}</span>
          </span>
          {derecha(f)}
        </li>
      ))}
    </ul>
  )
}

function Grafico({ puntos }: { puntos: PuntoEvolucion[] }) {
  const [refCaja, W] = useAncho()
  if (puntos.length < 2) return <p className="px-4 py-10 text-center text-[13px] text-[var(--ls-t4)]">La gráfica aparece a partir del segundo día de lecturas.</p>
  // Al ancho real (W en px): el texto mide siempre 11 px, sin estirarse
  const H = 200, P = 22, PI = 40
  const x = (i: number) => PI + (i * Math.max(1, W - PI - P)) / Math.max(1, puntos.length - 1)
  const y = (v: number) => H - P - (v / 100) * (H - 2 * P)
  const linea = puntos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.pct).toFixed(1)}`).join(' ')
  const area = `${linea} L${x(puntos.length - 1)},${H - P} L${x(0)},${H - P} Z`
  const ultimo = puntos[puntos.length - 1]
  return (
    <div className="px-4 pb-3 pt-2">
      <div ref={refCaja} style={{ height: H }}>
      {W > 0 && <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label={`% de Buy Box por día; el último, ${ultimo.pct} %`}>
        <defs>
          <linearGradient id="bb-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--ls-mod-marketing)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--ls-mod-marketing)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={PI} x2={W - P} y1={y(v)} y2={y(v)} stroke="var(--ls-linea)" strokeDasharray={v === 0 ? undefined : '3 5'} />
            <text x={PI - 8} y={y(v) + 4} fontSize="11" fill="var(--ls-t4)" textAnchor="end">{v} %</text>
          </g>
        ))}
        <path d={area} fill="url(#bb-area)" />
        <path d={linea} fill="none" stroke="var(--ls-mod-marketing)" strokeWidth="2.5" strokeLinejoin="round" />
        {puntos.map((p, i) => (
          <circle key={p.dia} cx={x(i)} cy={y(p.pct)} r={i === puntos.length - 1 ? 4.5 : 2.5} fill="var(--ls-mod-marketing)">
            <title>{`${p.dia}: ${p.pct} % (${p.ganadas} de ${p.lecturas} lecturas)`}</title>
          </circle>
        ))}
        <text x={x(0)} y={H - 6} fontSize="11" fill="var(--ls-t4)">{puntos[0].dia.slice(5)}</text>
        <text x={x(puntos.length - 1)} y={H - 6} fontSize="11" fill="var(--ls-t4)" textAnchor="end">{ultimo.dia.slice(5)}</text>
      </svg>}
      </div>
      <p className={cx('px-3 text-[12px] text-[var(--ls-t3)]')}>
        <Crown className="mr-1 inline h-3 w-3 align-[-1px] text-[var(--ls-mod-marketing)]" />
        Hoy {pct(ultimo.pct, 0)} · media del periodo {pct(puntos.reduce((a, p) => a + p.pct, 0) / puntos.length, 0)}
      </p>
    </div>
  )
}

/**
 * SALUD DEL MOTOR: lo que necesita a una persona. Si todo está bien, una línea verde; si no, cada cosa con su número y adónde ir.
 */
function SaludMotor({ filas, eventos, onIr }: { filas: FilaBB[]; eventos: EventoBB[] | null; onIr: IrA }) {
  const din = filas.filter((f) => f.dinamico)
  const desde = Date.now() - 86_400_000
  const avisos = (eventos ?? []).filter((e) => e.tipo === 'aviso' && Date.parse(e.at) >= desde)
  const fuera = avisos.filter((e) => /fuera del motor/.test(e.motivo ?? '')).length
  const noAplicados = avisos.filter((e) => /no ha aplicado/.test(e.motivo ?? '')).length
  type Punto = { n: number; t: string; d: string; ir: PestanaBB; filtro?: FiltroBB; grave?: boolean }
  // Si el motor deja de leer (el cron parado, Amazon sin permiso), que se vea: la lectura más reciente de la cuenta
  const ultima = filas.reduce((m, f) => (f.leidoAt && Date.parse(f.leidoAt) > m ? Date.parse(f.leidoAt) : m), 0)
  const minSinLeer = ultima > 0 ? Math.floor((Date.now() - ultima) / 60_000) : 0
  const todos: Punto[] = [
    { n: minSinLeer >= 20 ? 1 : 0, t: `el motor no lee esta cuenta desde hace ${minSinLeer >= 120 ? `${Math.floor(minSinLeer / 60)} h` : `${minSinLeer} min`}`, d: 'Lo normal es que lea cada minuto. Mira el proceso «buybox» en Estado de procesos o si Amazon ha quitado el permiso a la cuenta.', ir: 'registro', grave: true },
    { n: din.filter((f) => f.decision === 'revisar' && f.dudoso == null).length, t: 'parados antes de mandarlos a Amazon (barrera final)', d: 'El precio que salía no pasó la última comprobación (fuera de límites, salto demasiado grande, moneda distinta o menos de la mitad de la Buy Box). No se ha mandado. El motivo está en cada producto.', ir: 'productos', grave: true },
    { n: din.filter((f) => f.decision === 'fallo').length, t: 'dinámicos con fallo al cambiar el precio', d: 'Amazon rechazó el precio o falta el tipo de producto. Míralos en Registro → Fallos.', ir: 'registro', grave: true },
    { n: din.filter((f) => f.coste == null).length, t: 'dinámicos sin coste', d: 'Sin coste no hay suelo: el motor no los toca. Ponlo en la ficha o en Ventas › Productos.', ir: 'productos', grave: true },
    { n: din.filter((f) => f.dudoso != null).length, t: 'dinámicos parados por un dato que no cuadra', d: 'Coste, comisión, tarifa FBA o suelo raros frente al precio de mercado: el motor no los toca hasta que se revisen. Filtro «Dato raro» en Productos.', ir: 'productos', filtro: 'revisar', grave: true },
    { n: din.filter((f) => f.reglaAmazon).length, t: 'dinámicos que Amazon también mueve (precio automático)', d: 'Están en una regla de «Automatizar precios» de Amazon: el motor no los toca para no pisarse. En Productos, el botón «Amazon» de cada uno se lo quita y lo pasa al motor.', ir: 'productos', filtro: 'amazon', grave: true },
    { n: fuera, t: 'precios cambiados fuera del motor (24 h)', d: 'A mano, en Seller Central o por los precios automáticos de Amazon. Si son los de Amazon, quítalos en esos productos o se pisarán.', ir: 'registro', grave: true },
    { n: noAplicados, t: 'precios que Amazon no aplicó (24 h)', d: 'Lo mandamos y a los 75 min seguía el anterior. Suele ser una regla de precios de Amazon encima.', ir: 'registro', grave: true },
    { n: din.filter((f) => f.precioEnviado != null).length, t: 'precios mandados, esperando a Amazon', d: 'Amazon suele tardar de 15 a 60 min en enseñarlos. Es normal.', ir: 'productos' },
    { n: din.filter((f) => /Freno a la guerra/.test(f.motivo ?? '')).length, t: 'frenados por guerra de precios', d: 'Ya han bajado las veces máximas de hoy. Mañana siguen.', ir: 'productos' },
    { n: din.filter((f) => /con tan poco stock/.test(f.motivo ?? '')).length, t: 'sin bajar por poco stock', d: 'Las últimas unidades no se malvenden. Subir sí pueden.', ir: 'productos' },
    { n: din.filter((f) => f.precioOrigen === 'listing').length, t: 'dinámicos fuera de las 20 ofertas más baratas', d: 'Amazon no devuelve nuestra oferta: el precio sale del catálogo.', ir: 'productos' },
  ]
  const puntos = todos.filter((p) => p.n > 0)
  const graves = puntos.filter((p) => p.grave).length
  if (din.length === 0) return null
  return (
    <div className={cx('min-w-0 rounded-[14px] border px-4 py-3', graves ? 'border-[color-mix(in_srgb,var(--ls-e-ambar)_45%,transparent)] bg-[color-mix(in_srgb,var(--ls-e-ambar)_6%,var(--ls-sup))]' : 'border-[var(--ls-linea)] bg-[var(--ls-sup)]')}>
      <p className="flex items-center gap-2 text-[13px] font-medium text-[var(--ls-t1)]">
        {graves ? <ShieldAlert className="h-4 w-4 text-[var(--ls-e-ambar)]" /> : <ShieldCheck className="h-4 w-4 text-[var(--ls-e-verde)]" />}
        {graves ? `Salud del motor · ${graves} ${graves === 1 ? 'cosa necesita' : 'cosas necesitan'} que las mires` : `Salud del motor · todo en orden en los ${entero(din.length)} dinámicos`}
      </p>
      {puntos.length > 0 && (
        <ul className="mt-2 grid gap-x-6 gap-y-1.5 lg:grid-cols-2">
          {puntos.map((p) => (
            <li key={p.t} className="flex min-w-0 items-start gap-2 text-[12.5px]">
              <b className="min-w-[28px] text-right tabular-nums" style={{ color: p.grave ? 'var(--ls-e-ambar)' : 'var(--ls-t2)' }}>{entero(p.n)}</b>
              <span className="min-w-0 flex-1"><span className="text-[var(--ls-t1)]">{p.t}</span> <span className="text-[var(--ls-t4)]">· {p.d}</span></span>
              <button type="button" onClick={() => onIr(p.ir, p.filtro ? { filtro: p.filtro } : undefined)} className="shrink-0 text-[12px] text-[var(--ls-acc)] hover:underline">Ver</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

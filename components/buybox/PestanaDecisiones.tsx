'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Ban, Calculator, Crown, OctagonAlert, Shuffle, ShieldAlert, Target, TrendingUp, Truck, type LucideIcon } from 'lucide-react'
import { Boton } from '@/components/ui-ls/Boton'
import { Segmentado } from '@/components/ui-ls/Pestanas'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import { mezcla } from '@/components/ui-ls/utilidades'
import { COLOR_ESTADO } from '@/lib/estilo/denso'
import { PERFILES } from '@/lib/buybox/puesta-en-marcha'
import type { CompetidorBB, CuentaBB, FilaBB } from '@/lib/buybox/tipos-ui'
import {
  acciones, aEuros, conPerdidas, curvaMargen, enReparto, esGanable, esSinRemedio, huecoSubida, pasaFiltro, porPais, porRival, tramosDistancia,
  type AccionBB, type FiltroBB, type Hueco,
} from '@/lib/buybox/decisiones'
import { bandera, Cifra, cx, dinero, entero, marcasEje, NombreVendedor, nombrePais, Pastilla, pct, Seccion, useAncho } from './piezas'
import type { PestanaBB } from './BuyBoxApp'

/**
 * DECISIONES (8 dic 2026): qué hacer ahora y con qué dinero en juego. Todo sale de las filas que ya tiene la pantalla y de las cuentas de
 * lib/buybox/decisiones.ts (las mismas que el motor). Cada tarjeta y cada fila lleva a Productos ya filtrado, para actuar en bloque.
 */

export type IrA = (t: PestanaBB, inicial?: { filtro?: FiltroBB; texto?: string }) => void

const ICONO_ACCION: Record<AccionBB['id'], LucideIcon> = {
  perdiendo: OctagonAlert, revisar: ShieldAlert, ganables_apagados: Target, hueco: TrendingUp, sin_coste: Calculator, reparto: Shuffle, no_es_precio: Truck, sin_remedio: Ban,
}

const eur = (n: number | null | undefined, dec = 2) => dinero(n ?? null, 'EUR', dec)

export function PestanaDecisiones({ filas, porEuro, cliente, cuentas, onIr }: { filas: FilaBB[]; porEuro?: Record<string, number>; cliente: string; cuentas: CuentaBB[]; onIr: IrA }) {
  const [rivales, setRivales] = useState<Map<string, CompetidorBB>>(new Map())
  useEffect(() => {
    let vivo = true
    void fetch(`/api/buybox/competidores?cliente=${cliente}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((j) => { if (vivo) setRivales(new Map(((j.competidores ?? []) as CompetidorBB[]).map((c) => [`${c.mkt}|${c.vendedor}`, c]))) })
      .catch(() => {})
    return () => { vivo = false }
  }, [cliente])

  const r = useMemo(() => {
    const leidas = filas.filter((f) => f.buybox != null)
    const nuestras = leidas.filter((f) => f.buybox === 'nuestra').length
    const ganables = filas.filter(esGanable)
    const huecos = filas.map((f) => ({ f, h: huecoSubida(f) })).filter((x): x is { f: FilaBB; h: Hueco } => x.h != null)
    return {
      leidas: leidas.length,
      nuestras,
      ganables,
      apagados: filas.filter((f) => pasaFiltro(f, 'ganables_apagados')).length,
      sinRemedio: filas.filter(esSinRemedio).length,
      noEsPrecio: filas.filter((f) => pasaFiltro(f, 'no_es_precio')).length,
      huecos,
      perdiendo: filas.filter(conPerdidas).length,
      reparto: filas.filter(enReparto).length,
      acciones: acciones(filas, porEuro),
      tramos: tramosDistancia(filas),
      rivales: porRival(filas, porEuro),
      paises: porPais(filas),
    }
  }, [filas, porEuro])

  const margenGanables = media(r.ganables.map((f) => aEuros(f.margenGanar, f.moneda, porEuro)))
  const subidaMedia = media(r.huecos.map((x) => x.h.subidaPct))
  const pctBB = r.leidas ? (r.nuestras / r.leidas) * 100 : null

  return (
    <div className="min-w-0 space-y-4">
      <p className="rounded-[14px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-4 py-3 text-[13px] leading-[1.6] text-[var(--ls-t2)]">
        De <b className="text-[var(--ls-t1)]">{entero(r.leidas)}</b> productos leídos, la Buy Box es nuestra en el <b className="text-[var(--ls-t1)]">{pct(pctBB, 1)}</b>.{' '}
        <b className="text-[var(--ls-t1)]">{entero(r.ganables.length)}</b> se pueden ganar sin bajar del suelo{r.apagados ? (r.apagados === r.ganables.length && r.apagados > 1 ? ' (todas con el dinámico apagado)' : <> (<b className="text-[var(--ls-t1)]">{entero(r.apagados)}</b> con el dinámico apagado)</>) : null};{' '}
        <b className="text-[var(--ls-t1)]">{entero(r.sinRemedio)}</b> no tienen remedio con el margen de hoy{r.noEsPrecio ? <>, y en <b className="text-[var(--ls-t1)]">{entero(r.noEsPrecio)}</b> ya somos los más baratos: ahí no es el precio</> : null}.{' '}
        {r.huecos.length > 0 && <>En <b className="text-[var(--ls-t1)]">{entero(r.huecos.length)}</b> de las nuestras se puede subir el precio sin perderla. </>}
        {r.perdiendo > 0 && <><b style={{ color: COLOR_ESTADO.rojo }}>{entero(r.perdiendo)}</b> se venden con pérdidas.</>}
      </p>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Cifra i={0} icono={Target} tono={r.ganables.length ? 'verde' : undefined} etiqueta="Ganables con margen" valor={entero(r.ganables.length)} nota={<>{r.apagados === r.ganables.length && r.apagados > 1 ? 'todas sin dinámico' : `${entero(r.apagados)} sin dinámico`}{margenGanables != null ? <> · margen medio si se ganan <b className="text-[var(--ls-t1)]">{eur(margenGanables)}</b>/ud</> : null}</>} />
        <Cifra i={1} icono={TrendingUp} tono={r.huecos.length ? 'azul' : undefined} etiqueta="Subir sin perderla" valor={entero(r.huecos.length)} nota={subidaMedia != null ? <>subida media <b className="text-[var(--ls-t1)]">{pct(subidaMedia, 1)}</b> · {entero(r.huecos.filter((x) => x.h.yaLoSube).length)} ya los sube el motor</> : 'Ninguna nuestra con el rival bastante por encima'} />
        <Cifra i={2} icono={OctagonAlert} tono={r.perdiendo ? 'rojo' : 'verde'} etiqueta="Con pérdidas" valor={entero(r.perdiendo)} nota={r.perdiendo ? 'Con stock y un precio que pierde dinero' : 'Ninguno: todos dejan algo'} />
        <Cifra i={3} icono={Shuffle} tono={r.reparto ? 'violeta' : undefined} etiqueta="Se la reparte hoy" valor={entero(r.reparto)} nota="Amazon nos la da entre el 20 y el 80 % de las lecturas de hoy" />
      </div>

      <Seccion titulo="Qué hacer ahora" subtitulo="Por orden: primero lo que pierde dinero, luego lo que se está dejando de ganar. Cada tarjeta abre Productos ya filtrado.">
        {r.acciones.length === 0 ? (
          <p className="px-4 py-8 text-center text-[13px] text-[var(--ls-t3)]">Nada pendiente: ni pérdidas, ni datos raros, ni Buy Box por ganar o por subir.</p>
        ) : (
          <div className="grid min-w-0 gap-3 p-3 md:grid-cols-2">
            {r.acciones.map((a, i) => <TarjetaAccion key={a.id} a={a} i={i} onIr={onIr} />)}
          </div>
        )}
      </Seccion>

      <CurvaDeMargen filas={filas} porEuro={porEuro} cuentas={cuentas} />

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Seccion titulo="A qué distancia estamos de la Buy Box" subtitulo="Los que la tiene otro, por cuánto más caros vamos puesto en casa (precio + envío por los dos lados). En verde, los que se ganan con margen.">
          <Distancias tramos={r.tramos} onIr={onIr} />
        </Seccion>
        <Seccion titulo="Se puede subir sin perderla" subtitulo="Nuestras, no compartidas, con el rival más barato por encima. De más a menos margen ganado por unidad."
          acciones={r.huecos.length > 0 ? <Boton tamano="sm" variante="fantasma" iconoDerecha={ArrowRight} onClick={() => onIr('productos', { filtro: 'hueco' })}>Ver los {entero(r.huecos.length)}</Boton> : undefined}>
          <ListaHuecos huecos={r.huecos} porEuro={porEuro} onIr={onIr} />
        </Seccion>
      </div>

      <Seccion titulo="A quién se la perdemos" subtitulo="Cada rival con la Buy Box en productos nuestros: cuántos le podemos ganar con margen y cuánto margen hay en juego (por unidad, sumado)."
        acciones={<Boton tamano="sm" variante="fantasma" iconoDerecha={ArrowRight} onClick={() => onIr('competencia')}>Competencia</Boton>}>
        <TablaRivales lista={r.rivales} rivales={rivales} onIr={onIr} />
      </Seccion>

      <Seccion titulo="Las Buy Box más rentables por ganar" subtitulo="Ganables con margen, de más a menos margen por unidad si se ganan."
        acciones={r.ganables.length > 0 ? <Boton tamano="sm" variante="fantasma" iconoDerecha={ArrowRight} onClick={() => onIr('productos', { filtro: 'ganables' })}>Ver las {entero(r.ganables.length)}</Boton> : undefined}>
        <ListaGanables ganables={r.ganables} porEuro={porEuro} onIr={onIr} />
      </Seccion>

      <Seccion titulo="País por país" subtitulo="Dónde se gana, dónde se pierde y dónde hay trabajo.">
        <TablaPaises paises={r.paises} />
      </Seccion>
    </div>
  )
}

function media(xs: Array<number | null>): number | null {
  const v = xs.filter((x): x is number => x != null && Number.isFinite(x))
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null
}

/* ------------------------------------------------------------------ */
/* Tarjetas de «Qué hacer ahora»                                        */
/* ------------------------------------------------------------------ */

function TarjetaAccion({ a, i, onIr }: { a: AccionBB; i: number; onIr: IrA }) {
  const c = COLOR_ESTADO[a.tono]
  const Icono = ICONO_ACCION[a.id]
  return (
    <article className="ls-aparecer relative flex min-w-0 flex-col overflow-hidden rounded-[14px] border p-4" style={{ ['--ls-i' as string]: i, borderColor: mezcla(c, 30), background: `radial-gradient(120% 140% at 100% 0%, ${mezcla(c, 12)} 0%, transparent 60%), var(--ls-sup)` }}>
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px] border" style={{ background: mezcla(c, 14), borderColor: mezcla(c, 28), color: c }}><Icono className="h-[18px] w-[18px]" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[24px] font-semibold leading-none tabular-nums" style={{ color: c }}>{entero(a.n)}</span>
            <span className="text-[13.5px] font-semibold text-[var(--ls-t1)]">{a.titulo}</span>
          </p>
          <p className="mt-1.5 text-[12.5px] leading-[1.5] text-[var(--ls-t2)]">{a.detalle}</p>
          {a.cifra && <p className="mt-1 text-[12px] font-medium" style={{ color: c }}>{a.cifra}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 pl-12">
        <Boton tamano="sm" iconoDerecha={ArrowRight} onClick={() => onIr('productos', { filtro: a.filtro })}>Ver {a.n === 1 ? 'el producto' : `los ${entero(a.n)}`}</Boton>
        {a.otra && <Boton tamano="sm" variante="fantasma" onClick={() => onIr(a.otra!.pestana)}>{a.otra.texto}</Boton>}
      </div>
    </article>
  )
}

/* ------------------------------------------------------------------ */
/* Curva de margen: ¿y si cambio el mínimo?                             */
/* ------------------------------------------------------------------ */

function CurvaDeMargen({ filas, porEuro, cuentas }: { filas: FilaBB[]; porEuro?: Record<string, number>; cuentas: CuentaBB[] }) {
  const [modo, setModo] = useState<'pct' | 'eur'>(() => (cuentas.some((c) => c.config.vigilar && c.config.margenMinEur != null) ? 'eur' : 'pct'))
  const [sobre, setSobre] = useState<number | null>(null)
  const [refCaja, W] = useAncho()
  const curva = useMemo(() => curvaMargen(filas, modo, porEuro), [filas, modo, porEuro])
  const eje = marcasEje(Math.max(1, ...curva.puntos.map((p) => p.n)))
  // Se dibuja al ancho real (W en px): el texto mide siempre 11 px. Arriba, una franja para los nombres de las marcas.
  const H = 248, PI = 44, PD = 14, PB = 26
  const xMax = curva.puntos[curva.puntos.length - 1]?.umbral ?? 1
  const x = (u: number) => PI + (u / xMax) * Math.max(1, W - PI - PD)
  const y = (n: number) => PA + (1 - n / eje.tope) * (H - PA - PB)
  const unidad = modo === 'pct' ? ' %' : ' €'
  const fmtU = (u: number) => `${u.toLocaleString('es-ES', { maximumFractionDigits: 1 })}${unidad}`
  // Las marcas: los perfiles (en %) y el mínimo de cada cuenta vigilada
  const marcas = useMemo(() => {
    const m: Array<{ u: number; texto: string; hoy: boolean }> = []
    if (modo === 'pct') {
      for (const k of ['agresivo', 'equilibrado', 'prudente'] as const) {
        const v = PERFILES[k].ajustes.margenMinPct
        if (v != null) m.push({ u: v, texto: PERFILES[k].nombre, hoy: false })
      }
    }
    const vistos = new Set<number>()
    for (const c of cuentas.filter((c) => c.config.vigilar)) {
      const v = modo === 'pct' ? (c.config.margenMinEur == null ? c.config.margenMinPct : null) : c.config.margenMinEur
      if (v != null && v <= xMax && !vistos.has(v)) { vistos.add(v); m.push({ u: v, texto: cuentas.length > 1 ? `Hoy · ${c.nombre}` : 'Hoy', hoy: true }) }
    }
    return m
  }, [modo, cuentas, xMax])
  // Sin marcas (en € no hay perfiles ni mínimo de cuenta en €) no hace falta la franja de arriba
  const PA = marcas.length ? 34 : 12
  const linea = curva.puntos.map((p, i) => `${i ? 'L' : 'M'}${x(p.umbral).toFixed(1)},${y(p.n).toFixed(1)}`).join(' ')
  const area = `${linea} L${x(xMax).toFixed(1)},${y(0).toFixed(1)} L${x(0).toFixed(1)},${y(0).toFixed(1)} Z`
  // Una etiqueta por posición («Hoy · Equilibrado» si coinciden) y en dos filas si se pisan
  const etiquetas = (() => {
    const porU = new Map<number, { u: number; textos: string[]; hoy: boolean }>()
    for (const m of marcas) {
      const g = porU.get(m.u) ?? { u: m.u, textos: [], hoy: false }
      if (m.hoy) { g.textos.unshift(m.texto); g.hoy = true } else g.textos.push(m.texto)
      porU.set(m.u, g)
    }
    const ocupado: Array<Array<[number, number]>> = [[], []]
    return [...porU.values()].sort((a, b) => a.u - b.u).map((g) => {
      const texto = g.textos.join(' · ')
      const ancho = texto.length * 6.4 + 6
      const px = x(g.u)
      const alFinal = px + 5 + ancho > W - 2
      const [a0, a1] = alFinal ? [px - 5 - ancho, px] : [px, px + 5 + ancho]
      const fila = ocupado[0].some(([b0, b1]) => a0 < b1 + 6 && a1 > b0 - 6) ? 1 : 0
      ocupado[fila].push([a0, a1])
      return { ...g, texto, px, alFinal, fila }
    })
  })()
  const pasoX = modo === 'pct' ? (W < 460 ? 10 : 5) : (W < 460 ? 8 : 4)
  const punto = sobre != null ? curva.puntos[sobre] : null
  const hoy = marcas.find((m) => m.hoy)
  const enHoy = hoy ? curva.puntos.reduce((a, p) => (Math.abs(p.umbral - hoy.u) < Math.abs(a.umbral - hoy.u) ? p : a), curva.puntos[0]) : null
  const mejor = hoy && modo === 'pct' ? curva.puntos.find((p) => p.umbral === 6) : null
  const tipX = punto ? x(punto.umbral) : 0
  const tipIzq = tipX > W / 2

  return (
    <Seccion
      titulo="¿Y si cambio el margen mínimo?"
      subtitulo={`Cuántas de las ${entero(curva.candidatos)} Buy Box que tiene otro (con stock y sin dato raro) se ganarían con cada mínimo, y el margen medio que dejarían. Hoy, con los mínimos de cada producto, se ganan ${entero(curva.ganablesHoy)}.`}
      acciones={<Segmentado etiqueta="Mínimo en" tamano="sm" valor={modo} onCambio={(v) => { setModo(v); setSobre(null) }} opciones={[{ id: 'pct', texto: '% de margen' }, { id: 'eur', texto: '€ por unidad' }]} />}
    >
      {curva.candidatos === 0 ? (
        <p className="px-4 py-8 text-center text-[13px] text-[var(--ls-t3)]">No hay Buy Box de otros con stock y margen calculado todavía.</p>
      ) : (
        <div className="px-4 pb-3 pt-2">
          <div ref={refCaja} className="relative" style={{ height: H }}>
            {W > 0 && (
              <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block select-none" role="img" aria-label={`Con un mínimo de ${fmtU(0)} se ganarían ${curva.puntos[0].n}; con ${fmtU(xMax)}, ${curva.puntos[curva.puntos.length - 1].n}`}
                onMouseLeave={() => setSobre(null)}
                onMouseMove={(e) => {
                  const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect()
                  const u = ((e.clientX - rect.left - PI) / Math.max(1, W - PI - PD)) * xMax
                  let mejorI = 0
                  curva.puntos.forEach((p, i) => { if (Math.abs(p.umbral - u) < Math.abs(curva.puntos[mejorI].umbral - u)) mejorI = i })
                  setSobre(mejorI)
                }}>
                {eje.marcas.map((v) => (
                  <g key={v}>
                    <line x1={PI} x2={W - PD} y1={y(v)} y2={y(v)} stroke="var(--ls-linea)" strokeWidth={1} strokeDasharray={v === 0 ? undefined : '3 4'} />
                    <text x={PI - 8} y={y(v) + 3.5} textAnchor="end" fontSize={11} fill="var(--ls-t4)" className="tabular-nums">{v.toLocaleString('es-ES')}</text>
                  </g>
                ))}
                {curva.puntos.filter((_, i) => i % pasoX === 0).map((p, i, arr) => (
                  <text key={p.umbral} x={x(p.umbral)} y={H - 8} textAnchor={i === 0 ? 'start' : i === arr.length - 1 ? 'end' : 'middle'} fontSize={11} fill="var(--ls-t4)" className="tabular-nums">{fmtU(p.umbral)}</text>
                ))}
                <path d={area} fill="color-mix(in srgb, var(--ls-e-verde) 14%, transparent)" />
                <path d={linea} fill="none" stroke="var(--ls-e-verde)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {etiquetas.map((g) => {
                  const tono = g.hoy ? 'var(--ls-mod-marketing)' : 'var(--ls-t4)'
                  const yTexto = 12 + g.fila * 14
                  return (
                    <g key={g.u}>
                      <line x1={g.px} x2={g.px} y1={yTexto + 3} y2={y(0)} stroke={tono} strokeDasharray="3 4" strokeWidth={1} opacity={g.hoy ? 0.9 : 0.6} />
                      <text x={g.alFinal ? g.px - 5 : g.px + 5} y={yTexto} textAnchor={g.alFinal ? 'end' : 'start'} fontSize={11} fontWeight={600} fill={tono}>{g.texto}</text>
                    </g>
                  )
                })}
                {punto && (
                  <g pointerEvents="none">
                    <line x1={tipX} x2={tipX} y1={PA} y2={y(0)} stroke="var(--ls-t3)" strokeWidth={1} />
                    <circle cx={tipX} cy={y(punto.n)} r={4.5} fill="var(--ls-e-verde)" stroke="var(--ls-sup)" strokeWidth={2} />
                  </g>
                )}
              </svg>
            )}
            {punto && W > 0 && (
              <div className="pointer-events-none absolute z-10 w-max max-w-[240px] rounded-[10px] border border-[var(--ls-linea2)] bg-[var(--ls-sup2)] px-3 py-2 text-[12px] shadow-[var(--ls-sombra-2)]"
                style={{ top: PA + 6, ...(tipIzq ? { right: Math.max(0, W - tipX + 12) } : { left: Math.min(Math.max(0, W - 240), tipX + 12) }) }}>
                <p className="text-[var(--ls-t3)]">Con un mínimo de <b className="text-[var(--ls-t1)]">{fmtU(punto.umbral)}</b></p>
                <p className="mt-0.5 text-[var(--ls-t1)]"><b className="text-[15px] tabular-nums">{entero(punto.n)}</b> Buy Box ganables</p>
                {punto.margenMedioEur != null && <p className="text-[var(--ls-t3)]">margen medio {eur(punto.margenMedioEur)} por unidad</p>}
              </div>
            )}
          </div>
          <p className="pt-2 text-[12px] leading-[1.5] text-[var(--ls-t3)]">
            {enHoy && hoy ? <>Con el mínimo de hoy ({fmtU(hoy.u)}) entrarían <b className="text-[var(--ls-t1)]">{entero(enHoy.n)}</b>{mejor && mejor.umbral < hoy.u && mejor.n > enHoy.n ? <>; con el perfil agresivo (6 %), <b className="text-[var(--ls-t1)]">{entero(mejor.n)}</b> (+{entero(mejor.n - enHoy.n)})</> : null}. </> : null}
            Pasa el ratón por la curva. Es una foto: el motor nunca baja de lo que diga el suelo de cada producto, y un mínimo más bajo deja menos por venta.
          </p>
        </div>
      )}
    </Seccion>
  )
}

/* ------------------------------------------------------------------ */
/* Distancia, huecos, rivales, ganables y países                        */
/* ------------------------------------------------------------------ */

function Distancias({ tramos, onIr }: { tramos: ReturnType<typeof tramosDistancia>; onIr: IrA }) {
  const max = Math.max(1, ...tramos.map((t) => t.n))
  const total = tramos.reduce((a, t) => a + t.n, 0)
  if (total === 0) return <p className="px-4 py-8 text-center text-[13px] text-[var(--ls-t3)]">Ningún producto sin la Buy Box con los precios leídos.</p>
  return (
    <div className="space-y-2.5 p-4">
      {tramos.map((t) => (
        <div key={t.id} className="min-w-0" title={t.nota}>
          <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
            <span className="truncate text-[var(--ls-t2)]">{t.texto}</span>
            <span className="shrink-0 tabular-nums text-[var(--ls-t3)]"><b className="text-[var(--ls-t1)]">{entero(t.n)}</b>{t.ganables ? <> · <span style={{ color: COLOR_ESTADO.verde }}>{entero(t.ganables)} ganables</span></> : null}</span>
          </div>
          <div className="relative mt-1 h-2.5 overflow-hidden rounded-full bg-[var(--ls-sup3)]">
            <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(t.n / max) * 100}%`, background: 'color-mix(in srgb, var(--ls-e-rojo) 45%, var(--ls-sup3))' }} />
            <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(t.ganables / max) * 100}%`, background: 'var(--ls-e-verde)' }} />
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--ls-t4)]">{t.nota}</p>
        </div>
      ))}
      <div className="flex flex-wrap gap-2 pt-1">
        <Boton tamano="sm" variante="fantasma" iconoDerecha={ArrowRight} onClick={() => onIr('productos', { filtro: 'otro' })}>Ver los {entero(total)} por distancia</Boton>
      </div>
    </div>
  )
}

function FilaProducto({ f, children, onClick }: { f: FilaBB; children: React.ReactNode; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} className="flex w-full min-w-0 items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-[var(--ls-sup3)]">
        <ImagenDeProducto asin={f.asin} mkt={f.mkt} lado={36} redondeo={8} titulo={f.titulo ?? f.sku} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12.5px] font-medium text-[var(--ls-t1)]" title={f.titulo ?? f.sku}>{f.titulo ?? f.sku}</span>
          <span className="block truncate font-mono text-[10.5px] text-[var(--ls-t4)]">{bandera(f.mkt)} {f.asin ?? '—'} · {f.sku}</span>
        </span>
        {children}
      </button>
    </li>
  )
}

function ListaHuecos({ huecos, porEuro, onIr }: { huecos: Array<{ f: FilaBB; h: Hueco }>; porEuro?: Record<string, number>; onIr: IrA }) {
  const top = useMemo(() => [...huecos].sort((a, b) => (aEuros(b.h.ganancia, b.f.moneda, porEuro) ?? -1) - (aEuros(a.h.ganancia, a.f.moneda, porEuro) ?? -1)).slice(0, 10), [huecos, porEuro])
  if (top.length === 0) return <p className="px-4 py-8 text-center text-[13px] text-[var(--ls-t3)]">Ninguna: en las nuestras, el rival más barato va pegado o no hay rivales.</p>
  return (
    <ul className="divide-y divide-[var(--ls-linea)]">
      {top.map(({ f, h }) => (
        <FilaProducto key={`${f.connectionId}|${f.mkt}|${f.sku}`} f={f} onClick={() => onIr('productos', { filtro: 'hueco', texto: f.sku })}>
          <span className="shrink-0 text-right text-[12px] tabular-nums">
            <span className="block text-[var(--ls-t2)]">{dinero(f.precio, f.moneda)} → <b className="text-[var(--ls-t1)]">{dinero(h.hasta, f.moneda)}</b></span>
            <span className="block" style={{ color: COLOR_ESTADO.azul }}>+{pct(h.subidaPct, 1)}{h.ganancia != null ? ` · +${dinero(h.ganancia, f.moneda)}/ud` : ''}</span>
            {h.yaLoSube && <span className="block text-[10.5px] text-[var(--ls-t4)]">lo sube el motor</span>}
          </span>
        </FilaProducto>
      ))}
    </ul>
  )
}

function ListaGanables({ ganables, porEuro, onIr }: { ganables: FilaBB[]; porEuro?: Record<string, number>; onIr: IrA }) {
  const top = useMemo(() => [...ganables].sort((a, b) => (aEuros(b.margenGanar, b.moneda, porEuro) ?? -1) - (aEuros(a.margenGanar, a.moneda, porEuro) ?? -1)).slice(0, 10), [ganables, porEuro])
  if (top.length === 0) return <p className="px-4 py-8 text-center text-[13px] text-[var(--ls-t3)]">Ninguna Buy Box de otro se gana con margen ahora mismo.</p>
  return (
    <ul className="grid divide-y divide-[var(--ls-linea)] lg:grid-cols-2 lg:divide-y-0">
      {top.map((f) => (
        <FilaProducto key={`${f.connectionId}|${f.mkt}|${f.sku}`} f={f} onClick={() => onIr('productos', { filtro: 'ganables', texto: f.sku })}>
          <span className="shrink-0 text-right text-[12px] tabular-nums">
            <span className="block text-[var(--ls-t2)]">BB {dinero(f.precioBuybox, f.moneda)} · ganar a <b className="text-[var(--ls-t1)]">{dinero(f.precioGanar, f.moneda)}</b></span>
            <span className="block" style={{ color: COLOR_ESTADO.verde }}>{dinero(f.margenGanar, f.moneda)}/ud ({pct(f.margenGanarPct, 0)})</span>
            {!f.dinamico && <span className="block text-[10.5px]" style={{ color: COLOR_ESTADO.ambar }}>dinámico apagado</span>}
          </span>
        </FilaProducto>
      ))}
    </ul>
  )
}

function TablaRivales({ lista, rivales, onIr }: { lista: ReturnType<typeof porRival>; rivales: Map<string, CompetidorBB>; onIr: IrA }) {
  const [orden, setOrden] = useState<'productos' | 'dinero'>('productos')
  const [cuantos, setCuantos] = useState(12)
  const ordenada = useMemo(() => [...lista].sort((a, b) => (orden === 'dinero' ? b.margenEnJuegoEur - a.margenEnJuegoEur || b.productos - a.productos : b.productos - a.productos || b.margenEnJuegoEur - a.margenEnJuegoEur)), [lista, orden])
  if (lista.length === 0) return <p className="px-4 py-8 text-center text-[13px] text-[var(--ls-t3)]">Ningún rival tiene ahora la Buy Box en productos nuestros.</p>
  return (
    <div className="min-w-0">
      <div className="flex items-center justify-end px-4 pt-3">
        <Segmentado etiqueta="Ordenar rivales" tamano="sm" valor={orden} onCambio={setOrden} opciones={[{ id: 'productos', texto: 'Más productos' }, { id: 'dinero', texto: 'Más dinero en juego' }]} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[940px] text-[12.5px]">
          <thead className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ls-t4)]">
            <tr className="border-b border-[var(--ls-linea)]">
              <th className="px-4 py-2.5 text-left">Tienda</th>
              <th className="px-2 py-2.5 text-right" title="Productos nuestros en los que tiene ahora la Buy Box">Nos quita</th>
              <th className="px-2 py-2.5 text-right" title="De esos, cuántos se le pueden ganar sin bajar del suelo">Ganables</th>
              <th className="px-2 py-2.5 text-right" title="Margen por unidad si ganamos los ganables, sumado (en euros)">€ en juego</th>
              <th className="px-2 py-2.5 text-right" title="Nos la quita aunque vamos más baratos que él puestos en casa: gana por Prime, valoraciones o plazo de entrega, no por precio">Gana sin precio</th>
              <th className="px-2 py-2.5 text-right" title="Cuánto más caros vamos que él, de media, puesto en casa">Distancia</th>
              <th className="px-2 py-2.5 text-left">Canal</th>
              <th className="px-2 py-2.5 text-left">Patrón</th>
              <th className="px-4 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {ordenada.slice(0, cuantos).map((x) => {
              const c = rivales.get(`${x.mkt}|${x.vendedor}`)
              return (
                <tr key={`${x.mkt}|${x.vendedor}`} className="border-b border-[var(--ls-linea)] last:border-b-0">
                  <td className="max-w-[260px] px-4 py-2">
                    <span className="flex min-w-0 items-center gap-1.5"><span aria-hidden>{bandera(x.mkt)}</span><NombreVendedor id={x.vendedor} className="truncate font-medium text-[var(--ls-t1)]" /></span>
                  </td>
                  <td className="px-2 py-2 text-right tabular-nums font-medium text-[var(--ls-t1)]">{entero(x.productos)}</td>
                  <td className="px-2 py-2 text-right tabular-nums" style={{ color: x.ganables ? COLOR_ESTADO.verde : 'var(--ls-t4)' }}>{entero(x.ganables)}</td>
                  <td className="px-2 py-2 text-right tabular-nums text-[var(--ls-t1)]">{x.margenEnJuegoEur > 0 ? eur(x.margenEnJuegoEur) : '—'}</td>
                  <td className="px-2 py-2 text-right tabular-nums" style={{ color: x.noEsPrecio ? 'var(--ls-t1)' : 'var(--ls-t4)' }}>{entero(x.noEsPrecio)}</td>
                  <td className="px-2 py-2 text-right tabular-nums" style={{ color: (x.distanciaMedia ?? 0) > 5 ? COLOR_ESTADO.ambar : 'var(--ls-t2)' }}>{x.distanciaMedia == null ? '—' : `${x.distanciaMedia > 0 ? '+' : ''}${pct(x.distanciaMedia, 1)}`}</td>
                  <td className="px-2 py-2"><Pastilla tono={x.fba && !x.fbm ? 'cian' : x.fbm && !x.fba ? 'violeta' : 'gris'}>{x.fba && !x.fbm ? 'FBA' : x.fbm && !x.fba ? 'FBM' : 'mixto'}</Pastilla></td>
                  <td className="max-w-[240px] px-2 py-2 text-[11.5px] leading-[1.4] text-[var(--ls-t3)]">
                    {c ? (c.reacciones >= 3 ? <Pastilla tono="ambar" title="Baja justo después de que bajemos: no compensa una guerra con él">Repricer</Pastilla> : <span className="line-clamp-2">{c.perfil}</span>) : '—'}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <Boton tamano="sm" variante="fantasma" onClick={() => onIr('productos', { filtro: 'otro', texto: x.vendedor })}>Ver</Boton>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {ordenada.length > cuantos && (
        <div className="border-t border-[var(--ls-linea)] p-2.5 text-center">
          <button type="button" onClick={() => setCuantos((n) => n + 12)} className="text-[12.5px] text-[var(--ls-acc)] hover:underline">Ver {Math.min(12, ordenada.length - cuantos)} más (quedan {ordenada.length - cuantos})</button>
        </div>
      )}
    </div>
  )
}

function TablaPaises({ paises }: { paises: ReturnType<typeof porPais> }) {
  if (paises.length === 0) return <p className="px-4 py-8 text-center text-[13px] text-[var(--ls-t3)]">Sin productos vigilados.</p>
  const celda = (n: number, tono?: keyof typeof COLOR_ESTADO) => <td className="px-2 py-2 text-right tabular-nums" style={{ color: n && tono ? COLOR_ESTADO[tono] : n ? 'var(--ls-t1)' : 'var(--ls-t4)' }}>{entero(n)}</td>
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[880px] text-[12.5px]">
        <thead className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[var(--ls-t4)]">
          <tr className="border-b border-[var(--ls-linea)]">
            <th className="px-4 py-2.5 text-left">País</th>
            <th className="px-2 py-2.5 text-right">Vigilados</th>
            <th className="px-2 py-2.5 text-left">Buy Box</th>
            <th className="px-2 py-2.5 text-right">Ganables</th>
            <th className="px-2 py-2.5 text-right">Sin remedio</th>
            <th className="px-2 py-2.5 text-right" title="Nuestras que se pueden subir sin perderlas">Subir</th>
            <th className="px-2 py-2.5 text-right" title="Amazon la turna hoy">Reparto</th>
            <th className="px-2 py-2.5 text-right">Pérdidas</th>
            <th className="px-2 py-2.5 text-right">Dinámicos</th>
            <th className="px-2 py-2.5 text-right">Sin coste</th>
            <th className="px-4 py-2.5 text-right">Margen medio</th>
          </tr>
        </thead>
        <tbody>
          {paises.map((p) => {
            const v = p.pctBuyBox ?? 0
            const tono = v >= 70 ? COLOR_ESTADO.verde : v >= 40 ? COLOR_ESTADO.ambar : COLOR_ESTADO.rojo
            return (
              <tr key={p.mkt} className="border-b border-[var(--ls-linea)] last:border-b-0">
                <td className="px-4 py-2 text-[var(--ls-t1)]"><span className="mr-1.5" aria-hidden>{bandera(p.mkt)}</span>{nombrePais(p.mkt)}</td>
                <td className="px-2 py-2 text-right tabular-nums text-[var(--ls-t2)]">{entero(p.vigilados)}</td>
                <td className="px-2 py-2">
                  <span className="flex items-center gap-2">
                    <span className="relative h-1.5 w-[70px] overflow-hidden rounded-full bg-[var(--ls-sup3)]"><span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(2, v)}%`, background: tono }} /></span>
                    <span className={cx('tabular-nums', p.pctBuyBox == null ? 'text-[var(--ls-t4)]' : 'text-[var(--ls-t1)]')}>{p.pctBuyBox == null ? '—' : pct(p.pctBuyBox, 0)}</span>
                  </span>
                </td>
                {celda(p.ganables, 'verde')}
                {celda(p.sinRemedio)}
                {celda(p.hueco, 'azul')}
                {celda(p.reparto, 'violeta')}
                {celda(p.perdiendo, 'rojo')}
                {celda(p.dinamicos)}
                {celda(p.sinCoste, 'ambar')}
                <td className="px-4 py-2 text-right tabular-nums text-[var(--ls-t2)]">{p.margenMedioPct == null ? '—' : pct(p.margenMedioPct, 1)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="flex items-center gap-1.5 px-4 py-2.5 text-[11.5px] text-[var(--ls-t4)]"><Crown className="h-3.5 w-3.5" aria-hidden />El % de Buy Box es sobre lo leído; el margen medio, sobre lo que tiene coste.</p>
    </div>
  )
}

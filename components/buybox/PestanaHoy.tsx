'use client'

import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity, AlertTriangle, ArrowRight, ChevronRight, CircleDollarSign, FlaskConical, Globe2, History, OctagonAlert, Radar, ShieldAlert,
  ShieldCheck, Sparkles, Target, TrendingDown, TrendingUp, Zap, type LucideIcon,
} from 'lucide-react'
import { mezcla } from '@/components/ui-ls/utilidades'
import { ImagenDeProducto } from '@/components/productos/ImagenDeProducto'
import { acciones, esGanable, esSinRemedio, type AccionBB, type FiltroBB, type TonoAccion } from '@/lib/buybox/decisiones'
import { mapaDelCatalogo, tendencia, type Actividad, type Cubeta } from '@/lib/buybox/hoy'
import type { CuentaBB, EventoBB, FilaBB, PuntoEvolucion } from '@/lib/buybox/tipos-ui'
import { bandera, dinero, entero, NombreVendedor, nombrePais, useAncho } from './piezas'
import { FilaEvento } from './PestanaRegistro'
import type { PestanaBB } from './BuyBoxApp'
import { ACENTO, AnilloPct, BarraApilada, CAJA, Chip, colorPct, CurvaPct, Enlace, entra, FONDO_CAJA, Titulo } from './vistas'

/**
 * BUY BOX · «HOY» DE UN CLIENTE (la primera pestaña; antes «Panel»). 16 dic 2026, Raúl: «una buena herramienta para el día a día, muy visual,
 * sin saturar». De arriba abajo:
 *   1. Cómo vamos: el % de Buy Box con su curva de 30 días y la comparación con hace 7 días; debajo, el MAPA DEL CATÁLOGO (cada producto en
 *      un tramo: la tenemos, se gana bajando, no es el precio, bajo el suelo, sin coste…). Cada tramo abre Productos ya filtrado.
 *   2. Qué hacer hoy (lo de Decisiones, de lo que pierde dinero a lo que es una oportunidad) y EL MOTOR: lo que ha hecho hora a hora en 24 h y
 *      lo que necesita a una persona (la antigua «Salud del motor»).
 *   3. Dónde ganar y dónde no hay nada que hacer, con la escalera de precios de cada producto.
 *   4. Cada país y los últimos movimientos.
 * Lo que se quitó del Panel: la lista de las 10 marcas (está el filtro por marca en Productos).
 */

type IrA = (t: PestanaBB, inicial?: { filtro?: FiltroBB; texto?: string }) => void

const TONO: Record<TonoAccion, string> = {
  rojo: 'var(--ls-e-rojo)', ambar: 'var(--ls-e-ambar)', verde: 'var(--ls-e-verde)', azul: 'var(--ls-e-cian)', violeta: 'var(--ls-e-violeta)', gris: 'var(--ls-t3)',
}
const ICONO_ACCION: Record<AccionBB['id'], LucideIcon> = {
  perdiendo: CircleDollarSign, revisar: AlertTriangle, ganables_apagados: Target, hueco: TrendingUp, sin_coste: CircleDollarSign, reparto: Activity, no_es_precio: Radar, sin_remedio: TrendingDown,
}

export function PestanaHoy({ filas, evolucion, cliente, cuentas, porEuro, onIr, puestaEnMarcha }: {
  filas: FilaBB[]
  evolucion: PuntoEvolucion[]
  cliente: string
  cuentas: CuentaBB[]
  porEuro?: Record<string, number>
  onIr: IrA
  puestaEnMarcha?: React.ReactNode
}) {
  const mapa = useMemo(() => mapaDelCatalogo(filas), [filas])
  const tend = useMemo(() => tendencia(evolucion), [evolucion])
  const quehacer = useMemo(() => acciones(filas, porEuro), [filas, porEuro])
  const ganables = useMemo(() => filas.filter(esGanable).sort((a, b) => (b.margenGanar ?? 0) - (a.margenGanar ?? 0)), [filas])
  const sinRemedio = useMemo(() => filas.filter(esSinRemedio).sort((a, b) => (a.precioGanar ?? 0) / (a.suelo ?? 1) - (b.precioGanar ?? 0) / (b.suelo ?? 1)).reverse(), [filas])
  const paises = useMemo(() => {
    const m = new Map<string, { total: number; nuestras: number }>()
    for (const f of filas) {
      if (f.buybox == null) continue
      const a = m.get(f.mkt) ?? { total: 0, nuestras: 0 }
      a.total++
      if (f.buybox === 'nuestra') a.nuestras++
      m.set(f.mkt, a)
    }
    return [...m.entries()].sort((a, b) => b[1].total - a[1].total)
  }, [filas])

  const [actividad, setActividad] = useState<Actividad | null>(null)
  const [eventos, setEventos] = useState<EventoBB[] | null>(null)
  useEffect(() => {
    let vivo = true
    void fetch(`/api/buybox/actividad?cliente=${cliente}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (vivo) setActividad(j) }).catch(() => {})
    void fetch(`/api/buybox/eventos?cliente=${cliente}&tipo=gana,pierde,precio,simulado,fallo,aviso`, { cache: 'no-store' }).then((r) => r.json()).then((j) => { if (vivo) setEventos(j.eventos ?? []) }).catch(() => { if (vivo) setEventos([]) })
    return () => { vivo = false }
  }, [cliente])
  const tituloDe = useMemo(() => new Map(filas.map((f) => [`${f.mkt}|${f.sku}`, f])), [filas])

  const color = colorPct(mapa.pct)
  const vigiladas = cuentas.filter((c) => c.config.vigilar)
  const frenada = vigiladas.some((c) => c.config.frenadoHasta != null && Date.parse(c.config.frenadoHasta) > Date.now())
  const simulando = vigiladas.some((c) => c.config.modo === 'simulacion')
  const dinamicos = filas.filter((f) => f.dinamico).length

  return (
    <div className="min-w-0 space-y-5">
      {puestaEnMarcha}

      {/* ================= 1 · cómo vamos ================= */}
      <motion.section {...entra(0)} className={CAJA} style={{ background: `radial-gradient(110% 150% at 0% 0%, ${mezcla(color, 14)} 0%, transparent 50%), radial-gradient(70% 110% at 100% 0%, ${mezcla(ACENTO, 10)} 0%, transparent 60%), var(--ls-velo), var(--ls-sup)` }}>
        <div className="grid min-w-0 items-center gap-6 p-5 sm:p-6 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.05fr)]">
          <div className="mx-auto lg:mx-0"><AnilloPct pct={mapa.pct} lado={160} /></div>
          <div className="min-w-0 space-y-3 text-center lg:text-left">
            <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em]" style={{ color: ACENTO }}>
              Hoy · {paises.length} {paises.length === 1 ? 'país' : 'países'}
            </p>
            <h2 className="text-[24px] font-semibold leading-[1.15] tracking-[-0.02em] text-[var(--ls-t1)] sm:text-[28px]">
              Ganamos la Buy Box en {entero(mapa.nuestras)} <span className="text-[var(--ls-t3)]">de {entero(mapa.leidos)} productos</span>
            </h2>
            <div className="flex flex-wrap justify-center gap-2 lg:justify-start">
              {tend.delta != null && (
                <Chip color={tend.delta >= 0 ? 'var(--ls-e-verde)' : 'var(--ls-e-rojo)'} icono={tend.delta >= 0 ? TrendingUp : TrendingDown} title={`Hace 7 días: ${tend.hace7?.toLocaleString('es-ES')} %`}>
                  {tend.delta >= 0 ? '+' : ''}{tend.delta.toLocaleString('es-ES')} pts en 7 días
                </Chip>
              )}
              {frenada ? <Chip color="var(--ls-e-rojo)" icono={OctagonAlert}>Freno de emergencia</Chip>
                : simulando ? <Chip color="var(--ls-e-ambar)" icono={FlaskConical}>En simulación</Chip>
                  : dinamicos > 0 ? <Chip color="var(--ls-e-verde)" icono={Zap}>{entero(dinamicos)} en dinámico</Chip>
                    : <Chip color="var(--ls-t3)" icono={Radar}>Solo vigila</Chip>}
            </div>
          </div>
          <div className="min-w-0">
            <p className="mb-1 flex items-baseline justify-between text-[12px] text-[var(--ls-t3)]">
              <span>% de Buy Box · 30 días</span>
              {tend.media != null && <span>media <b className="text-[var(--ls-t1)]">{tend.media.toLocaleString('es-ES')} %</b></span>}
            </p>
            <CurvaPct puntos={evolucion} alto={130} etiquetas />
          </div>
        </div>

        {/* el mapa del catálogo */}
        <div className="border-t border-[var(--ls-linea)] px-5 pb-5 pt-4 sm:px-6">
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <p className="text-[13px] font-semibold text-[var(--ls-t1)]">Dónde está cada producto</p>
            <p className="text-[12px] text-[var(--ls-t4)]">{entero(mapa.total)} vigilados · pulsa un color para verlos</p>
          </div>
          <BarraApilada tramos={mapa.tramos} alto={18} onTramo={(t) => t.filtro && onIr('productos', { filtro: t.filtro })} />
          <div className="mt-3 flex flex-wrap gap-1">
            {mapa.tramos.map((t) => (
              <button
                key={t.id}
                type="button"
                disabled={!t.filtro}
                onClick={() => t.filtro && onIr('productos', { filtro: t.filtro })}
                title={t.nota}
                className="group min-w-[118px] rounded-[12px] border border-transparent px-2.5 py-2 text-left transition-colors enabled:hover:border-[var(--ls-linea)] enabled:hover:bg-[var(--ls-sup2)]"
              >
                <span className="flex items-center gap-1.5 text-[11.5px] text-[var(--ls-t3)]">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t.color }} />
                  <span className="truncate">{t.texto}</span>
                </span>
                <span className="mt-0.5 block text-[19px] font-semibold tabular-nums tracking-[-0.02em] text-[var(--ls-t1)]">
                  {entero(t.n)}
                  <span className="ml-1 text-[11.5px] font-normal text-[var(--ls-t4)]">{mapa.total ? Math.round((t.n / mapa.total) * 100) : 0} %</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </motion.section>

      {/* ================= 2 · qué hacer y el motor ================= */}
      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <motion.section {...entra(1)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
          <Titulo icono={Sparkles} sub="De lo que pierde dinero a lo que es una oportunidad">Qué hacer hoy</Titulo>
          {quehacer.length === 0 ? (
            <p className="mt-6 flex items-center gap-2 text-[13px] text-[var(--ls-e-verde)]"><ShieldCheck className="h-4 w-4" />Nada pendiente: todo lo que se puede ganar ya se está peleando.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {quehacer.slice(0, 6).map((a) => {
                const c = TONO[a.tono]
                const Icono = ICONO_ACCION[a.id]
                return (
                  <li key={a.id}>
                    <button type="button" onClick={() => onIr('productos', { filtro: a.filtro })} title={a.detalle} className="group flex w-full min-w-0 items-center gap-3 rounded-[14px] border border-[var(--ls-linea)] px-3 py-2.5 text-left transition-colors hover:border-[var(--ls-linea2)] hover:bg-[var(--ls-sup2)]" style={{ background: `linear-gradient(90deg, ${mezcla(c, 7)}, transparent 45%)` }}>
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[11px]" style={{ background: mezcla(c, 15), color: c }}><Icono className="h-[17px] w-[17px]" aria-hidden /></span>
                      <span className="w-[58px] shrink-0 text-right text-[22px] font-semibold tabular-nums tracking-[-0.03em]" style={{ color: c }}>{entero(a.n)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium text-[var(--ls-t1)]">{a.titulo}</span>
                        {a.cifra && <span className="block truncate text-[12px] text-[var(--ls-t3)]">{a.cifra}</span>}
                      </span>
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--ls-t4)] transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
          {quehacer.length > 6 && <div className="mt-3"><Enlace onClick={() => onIr('decisiones')}>Ver las {quehacer.length} en Decisiones</Enlace></div>}
        </motion.section>

        <Motor filas={filas} eventos={eventos} actividad={actividad} onIr={onIr} simulando={simulando} />
      </div>

      {/* ================= 3 · dónde ganar ================= */}
      <div className="grid min-w-0 gap-5 xl:grid-cols-2">
        <motion.section {...entra(3)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
          <Titulo icono={Target} color="var(--ls-e-cian)" sub="La tiene otro y se gana bajando sin pasar del suelo" derecha={ganables.length > 0 ? <Enlace onClick={() => onIr('productos', { filtro: 'ganables' })}>Los {entero(ganables.length)}</Enlace> : undefined}>
            Se gana bajando
          </Titulo>
          <ListaEscalera filas={ganables.slice(0, 6)} tipo="ganable" vacio="Nada que ganar ahora mismo con margen." />
        </motion.section>
        <motion.section {...entra(4)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
          <Titulo icono={TrendingDown} color="var(--ls-e-rojo)" sub="Para ganarla habría que bajar del suelo: coste, proveedor o dejarla" derecha={sinRemedio.length > 0 ? <Enlace onClick={() => onIr('productos', { filtro: 'sin_remedio' })}>Los {entero(sinRemedio.length)}</Enlace> : undefined}>
            Bajo nuestro suelo
          </Titulo>
          <ListaEscalera filas={sinRemedio.slice(0, 6)} tipo="suelo" vacio="Ninguno: todo lo perdido se puede ganar con margen." />
        </motion.section>
      </div>

      {/* ================= 4 · países y movimientos ================= */}
      <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <motion.section {...entra(5)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
          <Titulo icono={Globe2} sub="% de Buy Box de lo leído en cada país">Por país</Titulo>
          <ul className="mt-4 space-y-3">
            {paises.map(([mkt, x]) => {
              const p = x.total ? (x.nuestras / x.total) * 100 : 0
              return (
                <li key={mkt} className="grid grid-cols-[minmax(0,130px)_minmax(0,1fr)_52px] items-center gap-3">
                  <span className="flex min-w-0 items-center gap-2 text-[13px] text-[var(--ls-t2)]"><span className="text-[17px] leading-none" aria-hidden>{bandera(mkt)}</span><span className="truncate">{nombrePais(mkt)}</span></span>
                  <span className="min-w-0">
                    <span className="block h-2 overflow-hidden rounded-full bg-[var(--ls-sup3)]"><span className="block h-full rounded-full" style={{ width: `${Math.max(1.5, p)}%`, background: `linear-gradient(90deg, ${mezcla(colorPct(p), 70)}, ${colorPct(p)})` }} /></span>
                    <span className="mt-1 block text-[11px] tabular-nums text-[var(--ls-t4)]">{entero(x.nuestras)} de {entero(x.total)}</span>
                  </span>
                  <span className="text-right text-[16px] font-semibold tabular-nums tracking-[-0.02em]" style={{ color: colorPct(p) }}>{Math.round(p)} %</span>
                </li>
              )
            })}
            {paises.length === 0 && <li className="py-6 text-center text-[13px] text-[var(--ls-t4)]">Todavía sin lecturas</li>}
          </ul>
        </motion.section>
        <motion.section {...entra(6)} className={`${CAJA} p-5`} style={FONDO_CAJA}>
          <Titulo icono={History} sub="Ganadas, perdidas y precios cambiados" derecha={<Enlace onClick={() => onIr('registro')}>Registro</Enlace>}>Últimos movimientos</Titulo>
          <ul className="mt-3 divide-y divide-[var(--ls-linea)]">
            {eventos == null && <li className="py-6 text-center text-[13px] text-[var(--ls-t4)]">Cargando…</li>}
            {eventos?.filter((e) => e.tipo !== 'aviso').slice(0, 5).map((e) => <FilaEvento key={e.id} e={e} fila={tituloDe.get(`${e.mkt}|${e.sku}`)} compacta />)}
            {eventos?.length === 0 && <li className="py-6 text-center text-[13px] text-[var(--ls-t4)]">Sin movimientos todavía</li>}
          </ul>
        </motion.section>
      </div>
    </div>
  )
}

/* ================================================================== */
/* El motor: lo que ha hecho y lo que necesita                          */
/* ================================================================== */

interface PuntoSalud { n: number; t: string; d: string; ir: PestanaBB; filtro?: FiltroBB; grave?: boolean }

/** Lo que del motor necesita a una persona (la antigua «Salud del motor» del Panel, con los mismos criterios) */
function puntosDeSalud(filas: readonly FilaBB[], eventos: readonly EventoBB[] | null): PuntoSalud[] {
  const din = filas.filter((f) => f.dinamico)
  const desde = Date.now() - 86_400_000
  const avisos = (eventos ?? []).filter((e) => e.tipo === 'aviso' && Date.parse(e.at) >= desde)
  const ultima = filas.reduce((m, f) => (f.leidoAt && Date.parse(f.leidoAt) > m ? Date.parse(f.leidoAt) : m), 0)
  const minSinLeer = ultima > 0 ? Math.floor((Date.now() - ultima) / 60_000) : 0
  const todos: PuntoSalud[] = [
    { n: minSinLeer >= 20 ? 1 : 0, t: `no lee la cuenta desde hace ${minSinLeer >= 120 ? `${Math.floor(minSinLeer / 60)} h` : `${minSinLeer} min`}`, d: 'Lo normal es que lea cada minuto. Mira el proceso «buybox» en Estado de procesos o si Amazon ha quitado el permiso a la cuenta.', ir: 'registro', grave: true },
    { n: din.filter((f) => f.decision === 'revisar' && f.dudoso == null).length, t: 'parados por la barrera final', d: 'El precio que salía no pasó la última comprobación (fuera de límites, salto demasiado grande, moneda distinta o menos de la mitad de la Buy Box). No se ha mandado.', ir: 'productos', filtro: 'revisar', grave: true },
    { n: din.filter((f) => f.decision === 'fallo').length, t: 'con fallo al cambiar el precio', d: 'Amazon rechazó el precio o falta el tipo de producto. Míralos en Registro → Fallos.', ir: 'registro', grave: true },
    { n: din.filter((f) => f.coste == null).length, t: 'dinámicos sin coste', d: 'Sin coste no hay suelo: el motor no los toca. Ponlo en la ficha o en Ventas › Productos.', ir: 'productos', filtro: 'sin_coste', grave: true },
    { n: din.filter((f) => f.dudoso != null).length, t: 'con un dato que no cuadra', d: 'Coste, comisión, tarifa FBA o suelo raros frente al precio de mercado: el motor no los toca hasta que se revisen.', ir: 'productos', filtro: 'revisar', grave: true },
    { n: din.filter((f) => f.reglaAmazon).length, t: 'que Amazon también mueve', d: 'Están en una regla de «Automatizar precios» de Amazon: el motor no los toca para no pisarse. En Productos, el botón «Amazon» de cada uno se lo quita.', ir: 'productos', filtro: 'amazon', grave: true },
    { n: avisos.filter((e) => /fuera del motor/.test(e.motivo ?? '')).length, t: 'precios cambiados fuera del motor (24 h)', d: 'A mano, en Seller Central o por los precios automáticos de Amazon. Si son los de Amazon, quítalos o se pisarán.', ir: 'registro', grave: true },
    { n: avisos.filter((e) => /no ha aplicado/.test(e.motivo ?? '')).length, t: 'precios que Amazon no aplicó (24 h)', d: 'Lo mandamos y a los 75 min seguía el anterior. Suele ser una regla de precios de Amazon encima.', ir: 'registro', grave: true },
    { n: din.filter((f) => f.precioEnviado != null).length, t: 'mandados, esperando a Amazon', d: 'Amazon suele tardar de 15 a 60 min en enseñarlos. Es normal.', ir: 'productos' },
    { n: din.filter((f) => /Freno a la guerra/.test(f.motivo ?? '')).length, t: 'frenados por guerra de precios', d: 'Ya han bajado las veces máximas de hoy. Mañana siguen.', ir: 'productos' },
    { n: din.filter((f) => /con tan poco stock/.test(f.motivo ?? '')).length, t: 'sin bajar por poco stock', d: 'Las últimas unidades no se malvenden. Subir sí pueden.', ir: 'productos' },
    { n: din.filter((f) => f.precioOrigen === 'listing').length, t: 'fuera de las 20 ofertas más baratas', d: 'Amazon no devuelve nuestra oferta: el precio sale del catálogo.', ir: 'productos' },
  ]
  return todos.filter((p) => p.n > 0)
}

function Motor({ filas, eventos, actividad, onIr, simulando }: { filas: FilaBB[]; eventos: EventoBB[] | null; actividad: Actividad | null; onIr: IrA; simulando: boolean }) {
  const puntos = useMemo(() => puntosDeSalud(filas, eventos), [filas, eventos])
  const graves = puntos.filter((p) => p.grave)
  const leves = puntos.filter((p) => !p.grave)
  const h = actividad?.h24
  return (
    <motion.section {...entra(2)} className={`${CAJA} flex flex-col p-5`} style={FONDO_CAJA}>
      <Titulo icono={Zap} sub={simulando ? 'En simulación: lo que habría hecho en 24 h, hora a hora' : 'Lo que ha hecho en las últimas 24 h, hora a hora'}>El motor</Titulo>
      <div className="mt-4 grid grid-cols-4 gap-2">
        {simulando && h && h.precio === 0
          ? <Dato t="Simulados" v={entero(h.simulado)} color="var(--ls-e-ambar)" />
          : <Dato t="Precios" v={h ? entero(h.precio) : '…'} color={ACENTO} />}
        <Dato t="Ganadas" v={h ? entero(h.gana) : '…'} color="var(--ls-e-verde)" />
        <Dato t="Perdidas" v={h ? entero(h.pierde) : '…'} color="var(--ls-e-rojo)" />
        <Dato t="Fallos" v={h ? entero(h.fallo) : '…'} color={h && h.fallo > 0 ? 'var(--ls-e-rojo)' : 'var(--ls-t3)'} />
      </div>
      <div className="mt-3">{actividad ? <BarrasHora cubetas={actividad.porHora} /> : <div className="h-[92px] animate-pulse rounded-[12px] bg-[var(--ls-sup2)]" />}</div>

      <div className="mt-4 border-t border-[var(--ls-linea)] pt-3">
        {graves.length === 0 ? (
          <p className="flex items-center gap-2 text-[13px] text-[var(--ls-e-verde)]"><ShieldCheck className="h-4 w-4" />Nada que necesite a una persona</p>
        ) : (
          <p className="flex items-center gap-2 text-[13px] font-medium text-[var(--ls-e-ambar)]"><ShieldAlert className="h-4 w-4" />{graves.length === 1 ? '1 cosa necesita' : `${graves.length} cosas necesitan`} que la mires</p>
        )}
        {puntos.length > 0 && (
          <ul className="mt-2 space-y-1">
            {[...graves, ...leves].slice(0, 6).map((p) => (
              <li key={p.t}>
                <button type="button" onClick={() => onIr(p.ir, p.filtro ? { filtro: p.filtro } : undefined)} title={p.d} className="group flex w-full min-w-0 items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left text-[12.5px] transition-colors hover:bg-[var(--ls-sup2)]">
                  <b className="w-[36px] shrink-0 text-right tabular-nums" style={{ color: p.grave ? 'var(--ls-e-ambar)' : 'var(--ls-t3)' }}>{entero(p.n)}</b>
                  <span className={p.grave ? 'min-w-0 flex-1 truncate text-[var(--ls-t1)]' : 'min-w-0 flex-1 truncate text-[var(--ls-t3)]'}>{p.t}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--ls-t4)] opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </motion.section>
  )
}

function Dato({ t, v, color }: { t: string; v: string; color: string }) {
  return (
    <div className="min-w-0 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2.5 py-2">
      <p className="flex items-center gap-1.5 truncate text-[10.5px] font-medium uppercase tracking-[0.06em] text-[var(--ls-t4)]"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: color }} />{t}</p>
      <p className="mt-0.5 truncate text-[18px] font-semibold tabular-nums tracking-[-0.02em] text-[var(--ls-t1)]">{v}</p>
    </div>
  )
}

/** 24 columnas: precios cambiados (naranja), ganadas (verde) y perdidas (rojo) apiladas, al ancho real */
function BarrasHora({ cubetas }: { cubetas: Cubeta[] }) {
  const [ref, W] = useAncho()
  const H = 92
  const ABAJO = 16
  const max = Math.max(1, ...cubetas.map((c) => c.precio + c.simulado + c.gana + c.pierde + c.fallo))
  const hueco = 3
  const ancho = W > 0 ? (W - hueco * 23) / 24 : 0
  return (
    <div ref={ref} style={{ height: H }} className="min-w-0">
      {W > 0 && (
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label="Actividad del motor por hora en las últimas 24 horas">
          {cubetas.map((c, i) => {
            const x = i * (ancho + hueco)
            const alto = (v: number) => (v / max) * (H - ABAJO - 4)
            let y = H - ABAJO
            const tramos = [
              { v: c.precio, col: ACENTO },
              { v: c.simulado, col: 'color-mix(in srgb, var(--ls-e-ambar) 70%, transparent)' },
              { v: c.gana, col: 'var(--ls-e-verde)' },
              { v: c.pierde, col: 'var(--ls-e-rojo)' },
              { v: c.fallo, col: 'var(--ls-e-violeta)' },
            ]
            const total = c.precio + c.simulado + c.gana + c.pierde + c.fallo
            return (
              <g key={c.clave}>
                <title>{`${c.texto}:00 · ${c.precio} precios${c.simulado ? ` · ${c.simulado} simulados` : ''} · ${c.gana} ganadas · ${c.pierde} perdidas${c.fallo ? ` · ${c.fallo} fallos` : ''}`}</title>
                <rect x={x} y={4} width={ancho} height={H - ABAJO - 4} rx={3} fill="var(--ls-sup2)" opacity={i === 23 ? 1 : 0.55} />
                {total > 0 && tramos.map((t, k) => {
                  if (t.v <= 0) return null
                  const a = Math.max(1.5, alto(t.v))
                  y -= a
                  return <rect key={k} x={x} y={y} width={ancho} height={a} rx={2} fill={t.col} />
                })}
                {(i % 6 === 0 || i === 23) && <text x={i === 23 ? x + ancho : x + ancho / 2} y={H - 3} fontSize="10.5" fill="var(--ls-t4)" textAnchor={i === 23 ? 'end' : 'middle'}>{i === 23 ? 'ahora' : `${c.texto} h`}</text>}
              </g>
            )
          })}
        </svg>
      )}
    </div>
  )
}

/* ================================================================== */
/* Las listas con la escalera de precios                                */
/* ================================================================== */

/**
 * Cada producto con su escalera: el suelo, el precio para ganar y el nuestro en una línea. En «se gana bajando», el punto de ganar está
 * entre el suelo y nuestro precio (cuánto hay que bajar); en «bajo el suelo», por debajo del suelo (cuánto falta).
 */
function ListaEscalera({ filas, tipo, vacio }: { filas: FilaBB[]; tipo: 'ganable' | 'suelo'; vacio: string }) {
  if (filas.length === 0) return <p className="py-8 text-center text-[13px] text-[var(--ls-t4)]">{vacio}</p>
  return (
    <ul className="mt-3 divide-y divide-[var(--ls-linea)]">
      {filas.map((f) => <FilaEscalera key={`${f.connectionId}|${f.mkt}|${f.sku}`} f={f} tipo={tipo} />)}
      <li className="flex flex-wrap gap-x-4 gap-y-1 pt-3 text-[11px] text-[var(--ls-t4)]" aria-hidden>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--ls-t3)]" />nuestro suelo</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: tipo === 'ganable' ? 'var(--ls-e-cian)' : 'var(--ls-e-rojo)' }} />precio para ganar</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--ls-t1)]" />nuestro precio</span>
      </li>
    </ul>
  )
}

function FilaEscalera({ f, tipo }: { f: FilaBB; tipo: 'ganable' | 'suelo' }) {
  const valores = [f.suelo, f.precioGanar, f.precio].filter((x): x is number => x != null && x > 0)
  const min = Math.min(...valores) * 0.97
  const max = Math.max(...valores) * 1.03
  const pos = (v: number | null) => (v == null || max <= min ? null : ((v - min) / (max - min)) * 100)
  const colorGanar = tipo === 'ganable' ? 'var(--ls-e-cian)' : 'var(--ls-e-rojo)'
  return (
    <li className="flex min-w-0 items-center gap-3 py-2.5">
      <ImagenDeProducto asin={f.asin} mkt={f.mkt} lado={40} redondeo={9} titulo={f.titulo ?? f.sku} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] text-[var(--ls-t1)]" title={f.titulo ?? undefined}>{f.titulo ?? f.sku}</p>
        <p className="truncate text-[11px] text-[var(--ls-t4)]">
          <span aria-hidden>{bandera(f.mkt)}</span> <span className="font-mono">{f.asin ?? f.sku}</span>
          {f.vendedorBuybox && <> · la tiene <NombreVendedor id={f.vendedorBuybox} className="text-[var(--ls-t2)]" /></>}
        </p>
        {valores.length >= 2 && (
          <div className="relative mt-2 h-[6px] rounded-full bg-[var(--ls-sup3)]" aria-hidden>
            {pos(f.suelo) != null && <span className="absolute inset-y-0 left-0 rounded-l-full" style={{ width: `${pos(f.suelo)}%`, background: mezcla('var(--ls-e-rojo)', 35) }} />}
            {[{ v: f.suelo, c: 'var(--ls-t3)', t: 'suelo' }, { v: f.precio, c: 'var(--ls-t1)', t: 'nuestro precio' }, { v: f.precioGanar, c: colorGanar, t: 'para ganar' }].map((m) => pos(m.v) != null && (
              <span key={m.t} className="absolute top-1/2 h-[12px] w-[12px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: `${pos(m.v)}%`, borderColor: 'var(--ls-sup)', background: m.c }} title={`${m.t}: ${dinero(m.v, f.moneda)}`} />
            ))}
          </div>
        )}
      </div>
      <div className="shrink-0 text-right text-[12px] tabular-nums">
        {tipo === 'ganable' ? (
          <>
            <p className="text-[13.5px] font-semibold text-[var(--ls-t1)]">{dinero(f.precioGanar, f.moneda)}</p>
            <p style={{ color: 'var(--ls-e-verde)' }}>deja {dinero(f.margenGanar, f.moneda)}</p>
          </>
        ) : (
          <>
            <p className="text-[var(--ls-t2)]">gana a <b className="text-[var(--ls-t1)]">{dinero(f.precioGanar, f.moneda)}</b></p>
            <p className="text-[var(--ls-t4)]">suelo {dinero(f.suelo, f.moneda)}</p>
          </>
        )}
      </div>
    </li>
  )
}


'use client'

import Link from 'next/link'
import { motion } from 'framer-motion'
import { useMemo } from 'react'
import { ArrowRight, Crown, FlaskConical, Hourglass, OctagonAlert, Power, Radar, TrendingDown, TrendingUp, Zap } from 'lucide-react'
import { CabeceraDeModulo } from '@/components/ui-ls'
import { mezcla } from '@/components/ui-ls/utilidades'
import { tendencia } from '@/lib/buybox/hoy'
import type { CuentaDelPanelBB, PanelCuentasBB } from '@/lib/buybox/tipos-ui'
import { GuiaBuyBox } from './GuiaBuyBox'
import { entero } from './piezas'
import { ACENTO, AnilloPct, BalanceGanaPierde, CAJA, Chip, colorPct, CurvaPct, entra, FONDO_CAJA, Titulo } from './vistas'

/**
 * BUY BOX · TODAS LAS CUENTAS (/dashboard/buybox sin cliente). 16 dic 2026, Raúl: «control bueno por cuentas, muy visual, sin saturar».
 *   · arriba, todas las cuentas juntas: el % de Buy Box, cómo va frente a hace 7 días, la curva del mes y lo de las últimas 24 h
 *   · una tarjeta grande por cuenta vigilada (lo urgente primero): su %, su curva, el estado del motor, lo que se gana y se pierde y los avisos
 *   · las que no se vigilan, en una sola fila de nombres (antes eran 13 tarjetas apagadas que ocupaban media pantalla)
 */

const ent = (n: number) => entero(n)
const bandera = (pais: string) => (/^[A-Z]{2}$/.test(pais) ? String.fromCodePoint(...[...(pais === 'UK' ? 'GB' : pais)].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : pais)
const haceTexto = (iso: string | null) => {
  if (!iso) return 'sin lecturas'
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000))
  return m < 1 ? 'leído ahora' : m < 60 ? `leído hace ${m} min` : `leído hace ${Math.round(m / 60)} h`
}

/** Lo urgente primero: freno o fallos, luego otros avisos rojos, ámbar, y a igualdad el % más bajo */
function urgencia(c: CuentaDelPanelBB): number {
  if (c.frenado || c.fallos24 > 0) return 0
  if (c.avisos.some((a) => a.tono === 'rojo')) return 1
  if (c.avisos.length) return 2
  return 3
}

export function TodasLasCuentas({ datos }: { datos: PanelCuentasBB }) {
  const vivas = useMemo(
    () => datos.cuentas.filter((c) => c.estado === 'vivo').sort((a, b) => urgencia(a) - urgencia(b) || a.nuestras / Math.max(1, a.leidas) - b.nuestras / Math.max(1, b.leidas)),
    [datos.cuentas],
  )
  const esperando = datos.cuentas.filter((c) => c.estado === 'esperando')
  const apagadas = datos.cuentas.filter((c) => c.estado === 'sin_vigilar')
  const sinCuenta = datos.cuentas.filter((c) => c.estado === 'sin_conexion')
  const t = datos.total
  const pct = t.leidas ? (t.nuestras / t.leidas) * 100 : null
  const tend = tendencia(datos.serie)

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[1500px] flex-col">
      <CabeceraDeModulo
        icono={Crown}
        acento="marketing"
        titulo="Buy Box"
        subtitulo="Todas las cuentas: cómo va cada una y qué hay que mirar hoy. Pulsa una para entrar."
        acciones={<GuiaBuyBox />}
      />

      <div className="min-w-0 space-y-5">
        {/* ---------------- todas juntas ---------------- */}
        {vivas.length > 0 && (
          <motion.section {...entra(0)} className={`${CAJA} p-5 sm:p-6`} style={{ background: `radial-gradient(120% 140% at 0% 0%, ${mezcla(colorPct(pct), 13)} 0%, transparent 52%), radial-gradient(80% 120% at 100% 100%, ${mezcla(ACENTO, 10)} 0%, transparent 60%), var(--ls-velo), var(--ls-sup)` }}>
            <div className="grid min-w-0 items-center gap-6 lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.1fr)]">
              <div className="mx-auto lg:mx-0"><AnilloPct pct={pct} /></div>
              <div className="min-w-0 space-y-3 text-center lg:text-left">
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em]" style={{ color: ACENTO }}>
                  {vivas.length === 1 ? 'La cuenta vigilada' : `Las ${vivas.length} cuentas vigiladas`}
                </p>
                <h2 className="text-[24px] font-semibold leading-[1.15] tracking-[-0.02em] text-[var(--ls-t1)] sm:text-[27px]">
                  Ganamos la Buy Box en {ent(t.nuestras)} <span className="text-[var(--ls-t3)]">de {ent(t.leidas)} productos</span>
                </h2>
                <div className="flex flex-wrap justify-center gap-2 lg:justify-start">
                  {tend.delta != null && (
                    <Chip color={tend.delta >= 0 ? 'var(--ls-e-verde)' : 'var(--ls-e-rojo)'} icono={tend.delta >= 0 ? TrendingUp : TrendingDown} title="Puntos de % de Buy Box frente a hace 7 días">
                      {tend.delta >= 0 ? '+' : ''}{tend.delta.toLocaleString('es-ES')} pts en 7 días
                    </Chip>
                  )}
                  <Chip color="var(--ls-e-cian)" title="La tiene otro y se gana bajando sin pasar del margen mínimo">{ent(t.ganables)} se ganan bajando</Chip>
                  <Chip color={ACENTO} icono={Zap} title="Precios cambiados por el motor en las últimas 24 h">{ent(t.cambios24)} precios en 24 h</Chip>
                </div>
                <div className="mx-auto max-w-[420px] space-y-1.5 lg:mx-0">
                  <BalanceGanaPierde gana={t.gana24} pierde={t.pierde24} />
                  <p className="flex justify-between text-[12px] tabular-nums text-[var(--ls-t3)]">
                    <span><b className="text-[var(--ls-e-rojo)]">{ent(t.pierde24)}</b> perdidas</span>
                    <span className="text-[var(--ls-t4)]">últimas 24 h</span>
                    <span><b className="text-[var(--ls-e-verde)]">{ent(t.gana24)}</b> ganadas</span>
                  </p>
                </div>
              </div>
              <div className="min-w-0">
                <p className="mb-1 flex items-baseline justify-between text-[12px] text-[var(--ls-t3)]">
                  <span>% de Buy Box · últimos 30 días</span>
                  {tend.media != null && <span>media <b className="text-[var(--ls-t1)]">{tend.media.toLocaleString('es-ES')} %</b></span>}
                </p>
                <CurvaPct puntos={datos.serie} alto={140} etiquetas />
              </div>
            </div>
          </motion.section>
        )}

        {/* ---------------- cada cuenta ---------------- */}
        {vivas.length > 0 && (
          <div className={vivas.length === 1 ? 'grid min-w-0 gap-4' : vivas.length === 2 ? 'grid min-w-0 gap-4 lg:grid-cols-2' : 'grid min-w-0 gap-4 lg:grid-cols-2 xl:grid-cols-3'}>
            {vivas.map((c, i) => <TarjetaCuenta key={c.slug} c={c} i={i + 1} />)}
          </div>
        )}

        {vivas.length === 0 && (
          <motion.section {...entra(0)} className={`${CAJA} px-6 py-10 text-center`} style={FONDO_CAJA}>
            <Crown className="mx-auto h-8 w-8" style={{ color: ACENTO }} aria-hidden />
            <h2 className="mt-3 text-[18px] font-semibold text-[var(--ls-t1)]">Ninguna cuenta vigilada todavía</h2>
            <p className="mx-auto mt-1 max-w-[460px] text-[13px] text-[var(--ls-t3)]">Entra en un cliente y enciende «Vigilar» en Ajustes. Leer no cambia ningún precio.</p>
          </motion.section>
        )}

        {/* ---------------- las que no se vigilan ---------------- */}
        {(esperando.length > 0 || apagadas.length > 0 || sinCuenta.length > 0) && (
          <motion.section {...entra(vivas.length + 1)} className={`${CAJA} space-y-4 p-5`} style={FONDO_CAJA}>
            <Titulo icono={Power} color="var(--ls-t3)" sub="Pulsa una para encender «Vigilar» en sus Ajustes. Vigilar solo lee: ningún precio cambia hasta que lo actives.">
              Sin vigilar
            </Titulo>
            <div className="flex flex-wrap gap-2">
              {esperando.map((c) => (
                <Link key={c.slug} href={`/dashboard/buybox?c=${encodeURIComponent(c.slug)}`} className="inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12.5px] text-[var(--ls-t1)] transition-colors hover:bg-[var(--ls-sup2)]" style={{ borderColor: mezcla('var(--ls-e-cian)', 40) }} title="Vigilando: esperando la primera lectura (unos minutos)">
                  <Hourglass className="h-3.5 w-3.5 text-[var(--ls-e-cian)]" aria-hidden />
                  <span aria-hidden>{c.emoji ?? '•'}</span>{c.nombre}
                </Link>
              ))}
              {apagadas.map((c) => (
                <Link key={c.slug} href={`/dashboard/buybox?c=${encodeURIComponent(c.slug)}&t=ajustes`} className="group inline-flex items-center gap-2 rounded-full border border-[var(--ls-linea)] px-3 py-1.5 text-[12.5px] text-[var(--ls-t2)] transition-colors hover:border-[var(--ls-linea2)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]">
                  <span aria-hidden>{c.emoji ?? '•'}</span>{c.nombre}
                  <span className="text-[11px] text-[var(--ls-t4)] group-hover:text-[var(--ls-acc)]">Vigilar</span>
                </Link>
              ))}
              {sinCuenta.map((c) => (
                <span key={c.slug} className="inline-flex items-center gap-2 rounded-full border border-dashed border-[var(--ls-linea)] px-3 py-1.5 text-[12.5px] text-[var(--ls-t4)]" title="Sin cuenta de Amazon conectada: se conecta en Amazon API · Cuentas">
                  <span aria-hidden className="opacity-60">{c.emoji ?? '•'}</span>{c.nombre}
                </span>
              ))}
            </div>
            {sinCuenta.length > 0 && <p className="text-[11.5px] text-[var(--ls-t4)]">Las de borde punteado no tienen la cuenta de Amazon conectada (Amazon API · Cuentas).</p>}
          </motion.section>
        )}
      </div>
    </div>
  )
}

function EstadoMotor({ c }: { c: CuentaDelPanelBB }) {
  if (c.frenado) return <Chip color="var(--ls-e-rojo)" icono={OctagonAlert}>Frenado</Chip>
  if (c.modo === 'simulacion') return <Chip color="var(--ls-e-ambar)" icono={FlaskConical}>Simulación</Chip>
  if (c.dinamicos === 0) return <Chip color="var(--ls-t3)" icono={Radar}>Solo vigila</Chip>
  return <Chip color="var(--ls-e-verde)" icono={Zap}>Motor activo</Chip>
}

function TarjetaCuenta({ c, i }: { c: CuentaDelPanelBB; i: number }) {
  const pct = c.leidas ? (c.nuestras / c.leidas) * 100 : null
  const color = colorPct(pct)
  const tend = tendencia(c.serie)
  const grave = c.avisos.find((a) => a.tono === 'rojo')
  return (
    <motion.div {...entra(i)} className="min-w-0">
      <Link
        href={`/dashboard/buybox?c=${encodeURIComponent(c.slug)}`}
        className={`${CAJA} group flex h-full flex-col gap-4 p-5 transition-[box-shadow,border-color] hover:shadow-[var(--ls-sombra-2)]`}
        style={{ background: `radial-gradient(110% 120% at 0% 0%, ${mezcla(color, 10)} 0%, transparent 50%), var(--ls-velo), var(--ls-sup)`, borderColor: grave ? mezcla('var(--ls-e-rojo)', 40) : undefined }}
      >
        {/* cabecera */}
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] text-[19px]" aria-hidden>{c.emoji ?? c.nombre.slice(0, 1)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[16px] font-semibold tracking-[-0.01em] text-[var(--ls-t1)]">{c.nombre}</p>
            <p className="truncate text-[12px] text-[var(--ls-t3)]">
              <span className="tracking-[0.12em]" aria-label={`Países: ${c.paises.join(', ')}`}>{c.paises.map(bandera).join(' ')}</span>
              <span className="mx-1.5 text-[var(--ls-t4)]">·</span>{haceTexto(c.ultima)}
            </p>
          </div>
          <EstadoMotor c={c} />
        </div>

        {/* el % y su curva */}
        <div className="flex min-w-0 items-center gap-4">
          <AnilloPct pct={pct} lado={92} grosor={8} pequeno />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex items-baseline justify-between gap-2 text-[12px]">
              <span className="text-[var(--ls-t3)]"><b className="text-[var(--ls-t1)]">{ent(c.nuestras)}</b> de {ent(c.leidas)}</span>
              {tend.delta != null && (
                <span className="inline-flex items-center gap-1 font-medium tabular-nums" style={{ color: tend.delta >= 0 ? 'var(--ls-e-verde)' : 'var(--ls-e-rojo)' }}>
                  {tend.delta >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                  {tend.delta >= 0 ? '+' : ''}{tend.delta.toLocaleString('es-ES')} pts · 7 d
                </span>
              )}
            </div>
            <CurvaPct puntos={c.serie} alto={62} color={color} />
          </div>
        </div>

        {/* cifras */}
        <div className="grid grid-cols-4 gap-2">
          <Mini t="Se la quitan" v={ent(c.perdidas)} color={c.perdidas ? 'var(--ls-e-rojo)' : 'var(--ls-t1)'} />
          <Mini t="Se ganan" v={ent(c.ganables)} color={c.ganables ? 'var(--ls-e-cian)' : 'var(--ls-t1)'} title="La tiene otro y se gana bajando sin pasar del margen mínimo" />
          <Mini t="Dinámicos" v={ent(c.dinamicos)} color="var(--ls-t1)" />
          <Mini t="Margen" v={c.margen != null ? `${c.margen.toLocaleString('es-ES', { maximumFractionDigits: 1 })} %` : '—'} color={c.margen == null ? 'var(--ls-t3)' : c.margen >= 15 ? 'var(--ls-e-verde)' : c.margen >= 8 ? 'var(--ls-e-ambar)' : 'var(--ls-e-rojo)'} title="Margen medio al precio de hoy" />
        </div>

        {/* 24 h */}
        <div className="space-y-1.5">
          <BalanceGanaPierde gana={c.gana24} pierde={c.pierde24} alto={6} />
          <p className="flex flex-wrap justify-between gap-x-3 text-[11.5px] tabular-nums text-[var(--ls-t3)]">
            <span><b className="text-[var(--ls-e-rojo)]">{ent(c.pierde24)}</b> perdidas</span>
            {c.modo === 'simulacion'
              ? <span title="Lo que habría cambiado: en simulación no se manda nada a Amazon"><FlaskConical className="mr-0.5 inline h-3 w-3 align-[-1px] text-[var(--ls-e-ambar)]" />{ent(c.simulados24)} simulados · 24 h</span>
              : <span><Zap className="mr-0.5 inline h-3 w-3 align-[-1px]" style={{ color: ACENTO }} />{ent(c.cambios24)} precios · 24 h</span>}
            <span><b className="text-[var(--ls-e-verde)]">{ent(c.gana24)}</b> ganadas</span>
          </p>
        </div>

        {/* avisos */}
        <div className="mt-auto flex min-w-0 items-end justify-between gap-3">
          <div className="flex min-w-0 flex-wrap gap-1.5">
            {c.avisos.slice(0, 2).map((a) => (
              <span key={a.texto} className="truncate rounded-full px-2.5 py-1 text-[11.5px] font-medium" style={{ color: a.tono === 'rojo' ? 'var(--ls-e-rojo)' : 'var(--ls-e-ambar)', background: mezcla(a.tono === 'rojo' ? 'var(--ls-e-rojo)' : 'var(--ls-e-ambar)', 11) }}>{a.texto}</span>
            ))}
            {c.avisos.length > 2 && <span className="rounded-full px-2 py-1 text-[11.5px] text-[var(--ls-t4)]" title={c.avisos.slice(2).map((a) => a.texto).join(' · ')}>+{c.avisos.length - 2}</span>}
            {c.avisos.length === 0 && <span className="text-[12px] text-[var(--ls-e-verde)]">Todo en orden</span>}
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-[var(--ls-t3)] transition-colors group-hover:text-[var(--ls-t1)]">
            {c.responsable?.nombre?.split(' ')[0] ?? 'Entrar'}
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </span>
        </div>
      </Link>
    </motion.div>
  )
}

function Mini({ t, v, color, title }: { t: string; v: string; color: string; title?: string }) {
  return (
    <div className="min-w-0 rounded-[12px] border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2.5 py-2" title={title}>
      <p className="truncate text-[11.5px] text-[var(--ls-t4)]">{t}</p>
      <p className="mt-0.5 truncate text-[17px] font-semibold tabular-nums tracking-[-0.02em]" style={{ color }}>{v}</p>
    </div>
  )
}

'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import { toast } from 'sonner'
import { Award, Coins, Crown, Flame, Gamepad2, LifeBuoy, Lock, Medal, Trophy } from 'lucide-react'
import { JUEGOS, fichaDe, type JuegoId } from '@/lib/juegos/catalogo'
import type { EstadoDeLaSala, Marcador } from '@/lib/juegos/mesa-servidor'
import { miles } from '@/lib/juegos/poker'
import { LOGROS } from '@/lib/juegos/puntos'
import { haceCuanto, NumeroAnimado } from './efectos'
import { ICONO_DE_JUEGO, ICONO_DE_LOGRO, lugarDe } from './MarcoDeJuego'

/**
 * LA SALA DE JUEGOS: los puntos y niveles de Raúl y Mario, la banca del póker, las partidas a medias (y a quién le toca), los logros, la
 * clasificación por juego y las últimas partidas. Se relee sola.
 */

const porcentaje = (m: Marcador, j: 0 | 1) => {
  const jugadas = m.ganadas[0] + m.ganadas[1] + m.empates
  return jugadas ? Math.round((m.ganadas[j] / jugadas) * 100) : 0
}
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

export function SalaDeJuegos() {
  const [s, setS] = useState<EstadoDeLaSala | null>(null)
  const [prohibido, setProhibido] = useState<string | null>(null)
  const [pidiendo, setPidiendo] = useState(false)

  const leer = useCallback(async () => {
    try {
      const r = await fetch('/api/juegos', { cache: 'no-store' })
      if (r.status === 403) {
        setProhibido(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'La sala no es para ti.')
        return
      }
      if (r.ok) setS((await r.json()) as EstadoDeLaSala)
    } catch {}
  }, [])

  useEffect(() => {
    void leer()
    const t = setInterval(() => void leer(), 8000)
    const alVolver = () => document.visibilityState === 'visible' && void leer()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [leer])

  const rescate = async () => {
    setPidiendo(true)
    try {
      const r = await fetch('/api/juegos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'rescate' }) })
      const d = (await r.json().catch(() => ({}))) as EstadoDeLaSala & { error?: string }
      if (!r.ok) toast.error(d.error ?? 'No se ha podido.')
      else {
        setS(d)
        toast.success(`+${miles(d.rescate.cantidad)} fichas en tu banca`)
      }
    } finally {
      setPidiendo(false)
    }
  }

  if (prohibido) return <div className="mx-auto max-w-lg p-10 text-center text-[var(--ls-t3)]">{prohibido}</div>

  const yo = s?.yo ?? 0
  const el = yo === 0 ? 1 : 0
  const nombres = s?.nombres ?? ['Raúl', 'Mario']
  const total = s?.total ?? { ganadas: [0, 0] as [number, number], empates: 0 }
  const puntos = s?.puntos ?? [0, 0]
  const lider = puntos[0] === puntos[1] ? null : puntos[0] > puntos[1] ? 0 : 1
  const jugadas = total.ganadas[0] + total.ganadas[1] + total.empates
  const meTocan = s ? JUEGOS.filter((j) => s.mesas[j.id].enCurso && s.mesas[j.id].turno === yo) : []

  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 p-3 sm:p-4 md:gap-5 md:p-6">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] text-[var(--ls-acc)]">
          <Gamepad2 className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-[var(--ls-t1)]">Juegos</h1>
          <p className="truncate text-xs text-[var(--ls-t3)]">
            {nombres[0]} contra {nombres[1]}
            {s && (
              <>
                {' · '}
                <span className={s.rival.en ? 'text-emerald-400' : 'text-[var(--ls-t4)]'}>{s.rival.en ? `${nombres[el]} está ${lugarDe(s.rival.en)}` : `${nombres[el]} no está ahora`}</span>
              </>
            )}
          </p>
        </div>
      </div>

      {/* Te toca */}
      {meTocan.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="flex flex-col gap-2 rounded-2xl border border-amber-300/40 bg-amber-300/10 p-3 sm:flex-row sm:items-center sm:gap-3 sm:px-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--ls-t1)]">
            <motion.span animate={{ scale: [1, 1.3, 1] }} transition={{ repeat: Infinity, duration: 1.2 }} className="h-2.5 w-2.5 rounded-full bg-amber-300" />
            {meTocan.length === 1 ? 'Te toca en una partida' : `Te toca en ${meTocan.length} partidas`}
          </div>
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            {meTocan.map((j) => {
              const Icono = ICONO_DE_JUEGO[j.id]
              return (
                <Link key={j.id} href={`/dashboard/juegos/${j.id}`} className="flex items-center gap-1.5 rounded-xl bg-amber-300 px-3 py-1.5 text-xs font-semibold text-black hover:opacity-90">
                  <Icono className="h-3.5 w-3.5" /> {j.nombre}
                  <span className="font-normal text-black/60">{haceCuanto(s?.mesas[j.id].turnoDesde ?? null)}</span>
                </Link>
              )
            })}
          </div>
        </motion.div>
      )}

      {/* Los puntos y niveles */}
      <div className="overflow-hidden rounded-[22px] border border-[var(--ls-linea)]" style={{ background: 'radial-gradient(120% 140% at 50% 0%, #2A1A10 0%, #16110D 55%, #0E0B09 100%)' }}>
        <div className="grid grid-cols-2 items-start gap-3 px-3 pb-4 pt-5 sm:grid-cols-[1fr_auto_1fr] sm:gap-4 sm:px-6 sm:pt-6">
          {([0, 1] as const).map((j) => {
            const nivel = s?.nivel[j]
            return (
              <div key={j} className={`flex flex-col items-center gap-1 ${j === 1 ? 'sm:order-3' : ''}`}>
                <div className="flex h-6 items-center">
                  {lider === j && (
                    <motion.span initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                      <Crown className="h-6 w-6 text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,.5)]" />
                    </motion.span>
                  )}
                </div>
                <div className="text-base font-semibold text-white">
                  {nombres[j]}
                  {j === yo && <span className="ml-1 text-xs font-normal text-white/50">(tú)</span>}
                </div>
                <NumeroAnimado valor={puntos[j]} className="text-4xl font-bold tabular-nums text-white sm:text-5xl" />
                <div className="text-xs text-white/60">puntos{s && s.semana[j] > 0 ? ` · +${s.semana[j]} esta semana` : ''}</div>
                {nivel && (
                  <div className="mt-1.5 w-full max-w-[220px]">
                    <div className="flex items-center justify-between gap-1 text-[11px]">
                      <span className="flex items-center gap-1 font-semibold text-amber-200">
                        <Award className="h-3.5 w-3.5 shrink-0" /> Nivel {nivel.n} · {nivel.nombre}
                      </span>
                      {nivel.hasta !== null && <span className="tabular-nums text-white/45">{nivel.hasta}</span>}
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-[#F26212] to-[#FACC15]"
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.round(nivel.avance * 100)}%` }}
                        transition={{ duration: 0.9, ease: 'easeOut' }}
                      />
                    </div>
                  </div>
                )}
                <div className="mt-1.5 flex flex-wrap justify-center gap-x-3 gap-y-0.5 text-xs tabular-nums text-white/70">
                  <span>
                    <b className="text-white">{total.ganadas[j]}</b> ganadas
                  </span>
                  <span>
                    <b className="text-white">{porcentaje(total, j)}%</b>
                  </span>
                </div>
              </div>
            )
          })}
          <div className="col-span-2 flex flex-col items-center gap-2 text-center sm:order-2 sm:col-span-1 sm:pt-6">
            <Trophy className="hidden h-8 w-8 text-amber-400 sm:block" />
            <div className="text-xs uppercase tracking-[0.18em] text-white/50">Clasificación</div>
            <div className="text-xs tabular-nums text-white/60">
              {jugadas} {jugadas === 1 ? 'partida' : 'partidas'}
              {total.empates > 0 && ` · ${total.empates} ${total.empates === 1 ? 'empate' : 'empates'}`}
            </div>
            {s?.racha && s.racha.seguidas >= 2 && (
              <motion.div
                animate={{ scale: [1, 1.05, 1] }}
                transition={{ repeat: Infinity, duration: 2 }}
                className="flex items-center gap-1 rounded-full bg-orange-500/15 px-2.5 py-1 text-xs text-orange-200"
              >
                <Flame className="h-3.5 w-3.5" /> {nombres[s.racha.de]} lleva {s.racha.seguidas} seguidas
              </motion.div>
            )}
            <div className="max-w-[200px] text-[10px] leading-snug text-white/40">Ganar da 10–30 puntos según el juego, jugar 2, y desde la 3.ª seguida +5</div>
          </div>
        </div>
      </div>

      {/* Los juegos */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
        {JUEGOS.map((j, n) => {
          const Icono = ICONO_DE_JUEGO[j.id]
          const mesa = s?.mesas[j.id]
          const pill = !mesa
            ? null
            : mesa.enCurso && mesa.turno === yo
              ? { t: 'Te toca', c: 'bg-amber-300 text-black' }
              : mesa.enCurso && mesa.turno === el
                ? { t: `Le toca a ${nombres[el]}`, c: 'bg-white/10 text-[var(--ls-t2)]' }
                : mesa.enCurso
                  ? { t: 'A medias', c: 'bg-white/10 text-[var(--ls-t2)]' }
                  : mesa.rivalAqui
                    ? { t: `${nombres[el]} te espera`, c: 'bg-emerald-400/20 text-emerald-300' }
                    : null
          return (
            <motion.div key={j.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: n * 0.04 }}>
              <Link
                href={`/dashboard/juegos/${j.id}`}
                className={`group relative flex h-full flex-col gap-1.5 overflow-hidden rounded-2xl border bg-[var(--ls-sup2)] p-3 transition hover:-translate-y-0.5 hover:border-[var(--ls-acc)]/60 sm:p-4 ${mesa?.enCurso && mesa.turno === yo ? 'border-amber-300/60 shadow-[0_0_0_1px_rgba(252,211,77,.25)]' : 'border-[var(--ls-linea)]'}`}
              >
                <div className="flex items-start justify-between gap-1">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--ls-acc)]/15 text-[var(--ls-acc)] transition-transform group-hover:rotate-[-8deg] group-hover:scale-110 sm:h-10 sm:w-10">
                    <Icono className="h-5 w-5" />
                  </span>
                  {pill && <span className={`rounded-full px-2 py-0.5 text-right text-[10px] font-semibold leading-tight ${pill.c}`}>{pill.t}</span>}
                </div>
                <div className="text-base font-semibold text-[var(--ls-t1)]">{j.nombre}</div>
                <div className="text-xs leading-snug text-[var(--ls-t3)]">{j.lema}</div>
                <div className="mt-auto flex items-center justify-between gap-1 pt-2 text-xs">
                  <span className="text-[var(--ls-t4)]">{mesa?.enCurso && mesa.ultimaJugada ? haceCuanto(mesa.ultimaJugada) : `~${j.duracion}`}</span>
                  <span className="font-semibold text-[var(--ls-acc)] group-hover:underline">{mesa?.enCurso ? 'Seguir' : 'Jugar'}</span>
                </div>
              </Link>
            </motion.div>
          )
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
        {/* Los logros */}
        <div className="rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--ls-t1)]">
            <Medal className="h-4 w-4 text-amber-400" /> Logros
            {s && (
              <span className="ml-auto text-xs font-normal text-[var(--ls-t3)]">
                Tú {Object.values(s.logros).filter((x) => x[yo]).length} · {nombres[el]} {Object.values(s.logros).filter((x) => x[el]).length} de {LOGROS.length}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {LOGROS.map((l) => {
              const tengo = s?.logros[l.id]?.[yo] ?? null
              const tiene = s?.logros[l.id]?.[el] ?? null
              const I = ICONO_DE_LOGRO[l.icono] ?? Medal
              return (
                <div key={l.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${tengo ? 'border-amber-300/40 bg-amber-300/10' : 'border-[var(--ls-linea)] bg-[var(--ls-sup)]'}`}>
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${tengo ? 'bg-amber-300 text-black' : 'bg-[var(--ls-sup2)] text-[var(--ls-t4)]'}`}>
                    {tengo ? <I className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-semibold ${tengo ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t2)]'}`}>{l.nombre}</div>
                    <div className="text-[11px] leading-snug text-[var(--ls-t3)]">{l.texto}</div>
                  </div>
                  <div className="shrink-0 text-right text-[10px] leading-tight text-[var(--ls-t4)]">
                    {tengo && <div className="text-amber-500">Tú · {fecha(tengo)}</div>}
                    {tiene && (
                      <div>
                        {nombres[el]} · {fecha(tiene)}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {/* La banca del póker */}
          <div className="rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--ls-t1)]">
              <Coins className="h-4 w-4 text-amber-400" /> Banca del póker
            </div>
            {s ? (
              <>
                {([yo, el] as const).map((j) => (
                  <div key={j} className="flex items-baseline justify-between border-t border-[var(--ls-linea)] py-2 first:border-t-0 first:pt-0">
                    <span className="text-sm text-[var(--ls-t2)]">{j === yo ? 'Tú' : nombres[j]}</span>
                    <span className="text-right">
                      <NumeroAnimado valor={s.banca[j]} className={`tabular-nums ${j === yo ? 'text-xl font-bold text-[var(--ls-t1)]' : 'text-base font-semibold text-[var(--ls-t2)]'}`} />
                      {s.enMesa[j] > 0 && <span className="block text-[11px] text-[var(--ls-t3)]">+{miles(s.enMesa[j])} en la mesa</span>}
                    </span>
                  </div>
                ))}
                <button
                  type="button"
                  disabled={!s.rescate.puede || pidiendo}
                  onClick={() => void rescate()}
                  className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--ls-linea)] px-3 py-2 text-xs font-medium text-[var(--ls-t2)] enabled:border-amber-300/60 enabled:bg-amber-300/15 enabled:text-[var(--ls-t1)] enabled:hover:bg-amber-300/25 disabled:opacity-60"
                  title={s.rescate.porque}
                >
                  <LifeBuoy className="h-3.5 w-3.5" /> {s.rescate.puede ? `Pedir el rescate: +${miles(s.rescate.cantidad)}` : `Rescate: ${s.rescate.porque.toLowerCase()}`}
                </button>
              </>
            ) : (
              <div className="text-sm text-[var(--ls-t4)]">Cargando…</div>
            )}
          </div>

          {/* Por juego */}
          <div className="rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-4">
            <div className="mb-2 text-sm font-semibold text-[var(--ls-t1)]">Por juego</div>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-wider text-[var(--ls-t4)]">
                  <th className="py-1 text-left font-medium">Juego</th>
                  <th className="py-1 text-center font-medium">{nombres[0]}</th>
                  <th className="py-1 text-center font-medium">{nombres[1]}</th>
                  <th className="py-1 text-center font-medium" title="Empates">
                    =
                  </th>
                </tr>
              </thead>
              <tbody>
                {JUEGOS.map((j) => {
                  const m = s?.porJuego[j.id] ?? { ganadas: [0, 0] as [number, number], empates: 0 }
                  const n = m.ganadas[0] + m.ganadas[1] + m.empates
                  const Icono = ICONO_DE_JUEGO[j.id]
                  return (
                    <tr key={j.id} className="border-t border-[var(--ls-linea)] text-[var(--ls-t2)]">
                      <td className="py-1.5">
                        <span className="flex items-center gap-2">
                          <Icono className="h-3.5 w-3.5 text-[var(--ls-acc)]" /> {j.nombre}
                        </span>
                        {n > 0 && (
                          <div className="mt-1 flex h-1 overflow-hidden rounded-full bg-[var(--ls-sup)]">
                            <div className="bg-[var(--ls-acc)]" style={{ width: `${(m.ganadas[0] / n) * 100}%` }} />
                            <div className="bg-[var(--ls-t4)]" style={{ width: `${(m.empates / n) * 100}%`, opacity: 0.4 }} />
                            <div className="bg-sky-400" style={{ width: `${(m.ganadas[1] / n) * 100}%` }} />
                          </div>
                        )}
                      </td>
                      <td className={`py-1.5 text-center tabular-nums ${m.ganadas[0] > m.ganadas[1] ? 'font-bold text-amber-500' : ''}`}>{m.ganadas[0]}</td>
                      <td className={`py-1.5 text-center tabular-nums ${m.ganadas[1] > m.ganadas[0] ? 'font-bold text-amber-500' : ''}`}>{m.ganadas[1]}</td>
                      <td className="py-1.5 text-center tabular-nums text-[var(--ls-t4)]">{m.empates}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Las últimas */}
      <div className="rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-4">
        <div className="mb-2 text-sm font-semibold text-[var(--ls-t1)]">Últimas partidas</div>
        {!s ? (
          <div className="py-4 text-sm text-[var(--ls-t4)]">Cargando…</div>
        ) : s.ultimas.length === 0 ? (
          <div className="py-4 text-sm text-[var(--ls-t4)]">Todavía no habéis terminado ninguna. La primera la apunta aquí sola.</div>
        ) : (
          <ul className="divide-y divide-[var(--ls-linea)]">
            {s.ultimas.map((f, k) => {
              const Icono = ICONO_DE_JUEGO[f.juego as JuegoId]
              return (
                <li key={k} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2 text-sm">
                  <Icono className="h-4 w-4 shrink-0 text-[var(--ls-t3)]" />
                  <span className="w-16 shrink-0 text-[var(--ls-t3)] sm:w-20">{fichaDe(f.juego).nombre}</span>
                  <span className={`font-medium ${f.ganador === null ? 'text-[var(--ls-t2)]' : f.ganador === yo ? 'text-emerald-500' : 'text-[var(--ls-t1)]'}`}>
                    {f.ganador === null ? 'Empate' : `Gana ${nombres[f.ganador]}`}
                  </span>
                  <span className="order-last w-full truncate pl-7 text-xs text-[var(--ls-t3)] sm:order-none sm:w-auto sm:flex-1 sm:pl-0 sm:text-sm">{f.motivo}</span>
                  <span className="ml-auto shrink-0 text-xs tabular-nums text-[var(--ls-t4)]">
                    <span className="mr-2 text-amber-500">
                      +{f.puntos[yo]}
                      <span className="text-[var(--ls-t4)]"> / +{f.puntos[el]}</span>
                    </span>
                    {haceCuanto(f.cuando)}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}

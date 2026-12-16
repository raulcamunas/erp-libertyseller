'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { Bot, Check, Coins, Crown, DoorOpen, Flame, Gamepad2, Gift, Globe, LifeBuoy, Lock, Mail, Medal, Plus, Shirt, Swords, Trash2, Trophy, Users } from 'lucide-react'
import { asientosDe, DIFICULTADES, JUEGOS, NOMBRE_DE_LA_MAQUINA, fichaDe, type JuegoId } from '@/lib/juegos/catalogo'
import { rutaDeLaMesa } from '@/lib/juegos/claves'
import { CATEGORIAS, desbloqueado, OBJETOS, siguientePremio, textoDelRequisito, type Categoria, type Objeto, type Progreso, type Rareza } from '@/lib/juegos/coleccion'
import type { EstadoDeLaSala, Marcador, ResumenDeMesa } from '@/lib/juegos/mesa-servidor'
import { miles } from '@/lib/juegos/poker'
import { LOGROS } from '@/lib/juegos/puntos'
import { Avatar, MuestraDeObjeto } from './aspecto'
import { haceCuanto, NumeroAnimado } from './efectos'
import { JugadoresDeLaSala } from './JugadoresDeLaSala'
import { ICONO_DE_JUEGO, ICONO_DE_LOGRO, lugarDe, yLista } from './MarcoDeJuego'
import { NuevaMesa } from './NuevaMesa'

/**
 * LA SALA DE JUEGOS: el nivel, la experiencia y el avatar de cada uno, la clasificación entre las personas de la sala, cada juego (contra el otro,
 * en una mesa montada o contra la máquina), mis mesas, la colección que se desbloquea al subir de nivel, la banca del póker, los logros y las
 * últimas partidas. Desde el 14 dic 2026 no son solo Raúl y Mario: Raúl y Mario dan de alta a más personas (Jugadores de la sala) y cualquiera
 * monta mesas eligiendo quién se sienta. Se relee sola.
 */

const porcentaje = (m: Marcador, p: number) => {
  const jugadas = m.jugadas[p] ?? 0
  return jugadas ? Math.round(((m.ganadas[p] ?? 0) / jugadas) * 100) : 0
}
const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })

const RAREZA: Record<Rareza, { nombre: string; borde: string; texto: string }> = {
  comun: { nombre: 'Común', borde: 'border-[var(--ls-linea)]', texto: 'text-[var(--ls-t4)]' },
  rara: { nombre: 'Rara', borde: 'border-sky-400/50', texto: 'text-sky-400' },
  epica: { nombre: 'Épica', borde: 'border-fuchsia-400/50', texto: 'text-fuchsia-400' },
  legendaria: { nombre: 'Legendaria', borde: 'border-amber-400/60', texto: 'text-amber-500' },
}

/** Con quién es una mesa, sin mí: «Ana y Laura», «Mario y la máquina» */
function conQuien(m: ResumenDeMesa): string {
  const otros = m.nombres.filter((_, i) => i !== m.yo)
  const maquinas = m.maquinas.filter((x, i) => x !== null && i !== m.yo).length
  const personas = otros.filter((_, k) => {
    const i = k >= m.yo ? k + 1 : k
    return m.personas[i] !== null
  })
  return yLista([...personas, ...(maquinas === 1 ? ['la máquina'] : maquinas > 1 ? [`${maquinas} máquinas`] : [])])
}

type Sala = EstadoDeLaSala & { mesaNueva?: string }

export function SalaDeJuegos() {
  const [s, setS] = useState<Sala | null>(null)
  const [prohibido, setProhibido] = useState<string | null>(null)
  const [pidiendo, setPidiendo] = useState(false)
  const [montar, setMontar] = useState<{ juego: JuegoId | null } | null>(null)
  const [quitando, setQuitando] = useState<string | null>(null)
  const [uniendo, setUniendo] = useState<string | null>(null)
  const router = useRouter()

  const leer = useCallback(async () => {
    try {
      const r = await fetch('/api/juegos', { cache: 'no-store' })
      if (r.status === 403) {
        setProhibido(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? 'La sala no es para ti.')
        return
      }
      if (r.ok) setS((await r.json()) as Sala)
    } catch {}
  }, [])

  useEffect(() => {
    void leer()
    // Con la pestaña escondida no pregunta: al volver se lee al momento
    const t = setInterval(() => document.visibilityState === 'visible' && void leer(), 8000)
    const alVolver = () => document.visibilityState === 'visible' && void leer()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [leer])

  const pedir = async (cuerpo: Record<string, unknown>) => {
    const r = await fetch('/api/juegos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }).catch(() => null)
    if (!r) {
      toast.error('Sin conexión: prueba otra vez.')
      return null
    }
    const d = (await r.json().catch(() => ({}))) as Sala & { error?: string }
    if (!r.ok) {
      toast.error(d.error ?? 'No se ha podido.')
      return null
    }
    setS(d)
    return d
  }

  const rescate = async () => {
    setPidiendo(true)
    try {
      const d = await pedir({ accion: 'rescate' })
      if (d) toast.success(`+${miles(d.rescate.cantidad)} fichas en tu banca`)
    } finally {
      setPidiendo(false)
    }
  }
  const quitar = async (clave: string) => {
    if (quitando !== clave) {
      setQuitando(clave)
      setTimeout(() => setQuitando((x) => (x === clave ? null : x)), 3500)
      return
    }
    setQuitando(null)
    if (await pedir({ accion: 'quitarMesa', clave })) toast.success('Mesa quitada')
  }

  /** Sentarse en una sala abierta (o a la que te han invitado) y entrar */
  const unirme = async (clave: string) => {
    setUniendo(clave)
    try {
      const r = await fetch('/api/juegos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'unirse', clave }) }).catch(() => null)
      const d = (await r?.json().catch(() => null)) as { error?: string } | null
      if (!r?.ok) {
        toast.error(d?.error ?? 'No se ha podido.')
        void leer()
        return
      }
      router.push(rutaDeLaMesa(clave))
    } finally {
      setUniendo(null)
    }
  }

  if (prohibido) return <div className="mx-auto max-w-lg p-10 text-center text-[var(--ls-t3)]">{prohibido}</div>

  const yo = s?.yo ?? 0
  const fijo = yo === 0 || yo === 1
  // El otro de siempre (Raúl ↔ Mario), para la mesa de toda la vida
  const elFijo = yo === 0 ? 1 : 0
  const nombres = s?.nombres ?? ['Raúl', 'Mario']
  const nombre = (p: number) => nombres[p] ?? `Jugador ${p + 1}`
  const total = s?.total ?? { ganadas: [], jugadas: [], empates: 0 }
  const puntos = s?.puntos ?? []
  const personas = (s?.personas ?? []).filter((p) => p.activo || (puntos[p.n] ?? 0) > 0)
  const clasificacion = [...personas].sort((a, b) => (puntos[b.n] ?? 0) - (puntos[a.n] ?? 0) || (s?.xp[b.n] ?? 0) - (s?.xp[a.n] ?? 0))
  const lider = clasificacion.length > 1 && (puntos[clasificacion[0].n] ?? 0) > (puntos[clasificacion[1].n] ?? 0) ? clasificacion[0].n : null
  const enLaSala = (s?.personas ?? []).filter((p) => p.n !== yo && p.en)
  const mesas = s?.mesas ?? []
  const deSiempre = (j: JuegoId) => mesas.find((m) => m.clave === j)
  const montadas = mesas.filter((m) => m.clave.startsWith('mesa:'))
  const meTocan = mesas.filter((m) => m.enCurso && m.turno === m.yo)
  const conLaMaquina = s ? JUEGOS.filter((j) => s.contraLaMaquina[j.id].enCurso) : []
  const progreso: Progreso | null = s ? { nivel: s.nivel[yo].n, logros: new Set(Object.entries(s.logros).flatMap(([id, q]) => (q[yo] ? [id] : []))) } : null
  const yoNivel = s?.nivel[yo]
  const yoPremio = yoNivel ? siguientePremio(yoNivel.n) : null

  return (
    <div className="mx-auto flex w-full max-w-[1120px] flex-col gap-4 p-3 sm:p-4 md:gap-5 md:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] text-[var(--ls-acc)]">
          <Gamepad2 className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold text-[var(--ls-t1)]">Juegos</h1>
          <p className="truncate text-xs text-[var(--ls-t3)]">
            {personas.length} {personas.length === 1 ? 'persona' : 'personas'} en la sala
            {s && (
              <>
                {' · '}
                {enLaSala.length ? (
                  <span className="text-emerald-400">
                    {enLaSala.length === 1 ? `${enLaSala[0].nombre} está ${lugarDe(enLaSala[0].en ?? 'sala')}` : `${yLista(enLaSala.map((p) => p.nombre))} están conectados`}
                  </span>
                ) : (
                  <span className="text-[var(--ls-t4)]">no hay nadie más ahora</span>
                )}
              </>
            )}
          </p>
        </div>
        {s && (
          <button
            type="button"
            onClick={() => setMontar({ juego: null })}
            className="flex h-9 items-center gap-1.5 rounded-xl bg-[var(--ls-acc)] px-3 text-sm font-semibold text-white shadow-sm hover:opacity-90"
          >
            <Plus className="h-4 w-4" /> Nueva sala
          </button>
        )}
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
            {meTocan.map((m) => {
              const Icono = ICONO_DE_JUEGO[m.juego]
              return (
                <Link key={m.clave} href={rutaDeLaMesa(m.clave)} className="flex items-center gap-1.5 rounded-xl bg-amber-300 px-3 py-1.5 text-xs font-semibold text-black hover:opacity-90">
                  <Icono className="h-3.5 w-3.5" /> {fichaDe(m.juego).nombre}
                  <span className="font-normal text-black/60">
                    con {conQuien(m)} · {haceCuanto(m.turnoDesde)}
                  </span>
                </Link>
              )
            })}
          </div>
        </motion.div>
      )}

      {/* Yo (avatar, nivel, experiencia y lo próximo que gano) y la clasificación entre todos */}
      <div className="overflow-hidden rounded-[22px] border border-[var(--ls-linea)]" style={{ background: 'radial-gradient(120% 140% at 50% 0%, #2A1A10 0%, #16110D 55%, #0E0B09 100%)' }}>
        <div className="grid grid-cols-1 gap-4 px-3 pb-4 pt-5 sm:px-6 sm:pt-6 md:grid-cols-[280px_1fr] md:gap-6">
          <div className="flex flex-col items-center gap-1">
            <div className="relative mt-1">
              {lider === yo && (
                <motion.span initial={{ y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="absolute -top-5 left-1/2 z-10 -translate-x-1/2">
                  <Crown className="h-5 w-5 text-amber-400 drop-shadow-[0_0_10px_rgba(251,191,36,.6)]" />
                </motion.span>
              )}
              {s ? <Avatar equipo={s.equipo[yo]} nombre={nombre(yo)} tam={64} nivel={yoNivel?.n} /> : <span className="block h-16 w-16 rounded-full bg-white/10" />}
            </div>
            <div className="mt-1 text-base font-semibold text-white">
              {nombre(yo)}
              <span className="ml-1 text-xs font-normal text-white/50">(tú)</span>
            </div>
            {yoNivel && (
              <div className="w-full max-w-[240px]">
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className="font-semibold text-amber-200">
                    Nivel {yoNivel.n} · {yoNivel.nombre}
                  </span>
                  <span className="tabular-nums text-white/45">{yoNivel.hasta !== null ? `${miles(s?.xp[yo] ?? 0)} / ${miles(yoNivel.hasta)} XP` : `${miles(s?.xp[yo] ?? 0)} XP`}</span>
                </div>
                <div className="relative mt-1 h-2 overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-[#F26212] to-[#FACC15]"
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.round(yoNivel.avance * 100)}%` }}
                    transition={{ duration: 0.9, ease: 'easeOut' }}
                  >
                    {/* El brillo pasa solo por lo que llevas de nivel, no por la parte vacía */}
                    <motion.span
                      aria-hidden
                      className="absolute inset-y-0 left-0 w-10"
                      style={{ background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.5), rgba(255,255,255,0))' }}
                      animate={{ x: ['-40px', '260px'] }}
                      transition={{ repeat: Infinity, duration: 2.8, repeatDelay: 2.5, ease: 'easeInOut' }}
                    />
                  </motion.div>
                </div>
              </div>
            )}
            {yoPremio && yoNivel && (
              <a href="#coleccion" className="mt-1.5 flex max-w-[240px] items-center gap-2 rounded-xl bg-white/5 px-2 py-1.5 text-left ring-1 ring-white/10 hover:bg-white/10">
                <MuestraDeObjeto o={yoPremio} nombre={nombre(yo)} tam={28} />
                <span className="min-w-0 text-[11px] leading-tight text-white/60">
                  En el nivel {'nivel' in yoPremio.requisito ? yoPremio.requisito.nivel : ''}
                  <span className="block truncate font-semibold text-white">{yoPremio.nombre}</span>
                </span>
                <Gift className="ml-auto h-3.5 w-3.5 shrink-0 text-amber-300" />
              </a>
            )}
            <div className="mt-2 flex flex-wrap items-baseline justify-center gap-x-1.5">
              <NumeroAnimado valor={puntos[yo] ?? 0} className="text-3xl font-bold tabular-nums text-white sm:text-4xl" />
              <span className="text-xs text-white/60">puntos</span>
            </div>
            <div className="flex flex-wrap justify-center gap-x-3 gap-y-0.5 text-xs tabular-nums text-white/70">
              {s && (s.semana[yo] ?? 0) > 0 && <span className="text-emerald-300">+{s.semana[yo]} esta semana</span>}
              <span>
                <b className="text-white">{total.ganadas[yo] ?? 0}</b> ganadas · <b className="text-white">{porcentaje(total, yo)}%</b>
              </span>
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Trophy className="h-4 w-4 text-amber-400" />
              <span className="text-xs uppercase tracking-[0.18em] text-white/50">Clasificación</span>
              {s?.racha && s.racha.seguidas >= 2 && (
                <motion.span
                  animate={{ scale: [1, 1.05, 1] }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="ml-auto flex items-center gap-1 rounded-full bg-orange-500/15 px-2.5 py-1 text-xs text-orange-200"
                >
                  <Flame className="h-3.5 w-3.5" /> {nombre(s.racha.de)} lleva {s.racha.seguidas} seguidas
                </motion.span>
              )}
            </div>
            <ol className="flex flex-col gap-1.5">
              {clasificacion.map((p, k) => {
                const nivel = s?.nivel[p.n]
                const soy = p.n === yo
                return (
                  <motion.li
                    key={p.n}
                    layout
                    className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 ${soy ? 'bg-[#F26212]/15 ring-1 ring-[#F26212]/40' : 'bg-white/[0.04] ring-1 ring-white/5'}`}
                  >
                    <span className={`w-5 text-center text-sm font-bold tabular-nums ${k === 0 ? 'text-amber-300' : 'text-white/40'}`}>{k + 1}</span>
                    <span className="relative">
                      {s && <Avatar equipo={s.equipo[p.n]} nombre={p.nombre} tam={34} nivel={nivel?.n} />}
                      {p.en && !soy && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#16110D]" title={`Está ${lugarDe(p.en)}`} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 truncate text-sm font-semibold text-white">
                        {p.nombre}
                        {soy && <span className="text-xs font-normal text-white/50">(tú)</span>}
                        {lider === p.n && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
                        {!p.activo && <span className="text-[10px] font-normal text-white/40">desactivada</span>}
                      </div>
                      <div className="truncate text-[11px] text-white/50">
                        {nivel ? `Nivel ${nivel.n} · ${nivel.nombre}` : ''} · {total.ganadas[p.n] ?? 0} de {total.jugadas[p.n] ?? 0} ganadas
                      </div>
                    </div>
                    <div className="text-right">
                      <NumeroAnimado valor={puntos[p.n] ?? 0} className="text-lg font-bold tabular-nums text-white" />
                      {s && (s.semana[p.n] ?? 0) > 0 && <div className="text-[10px] tabular-nums text-emerald-300">+{s.semana[p.n]} semana</div>}
                    </div>
                  </motion.li>
                )
              })}
            </ol>
            <div className="text-[10px] leading-snug text-white/40">
              Entre personas: ganar da 10–30 puntos según el juego (más en mesas de más gente), jugar 2, y desde la 3.ª seguida +5. Las máquinas no cuentan. La experiencia suma
              eso y, más despacio, lo que ganes practicando contra la máquina.
            </div>
          </div>
        </div>
      </div>

      {/* Salas en las que me puedo sentar: primero a las que me invitan, luego las abiertas con sitio */}
      {(s?.salas ?? []).length > 0 && (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/[0.06] p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--ls-t1)]">
            <DoorOpen className="h-4 w-4 text-emerald-500" /> Salas para unirte
            <span className="text-xs font-normal text-[var(--ls-t3)]">Abiertas por alguien de la sala o donde te han invitado</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {(s?.salas ?? []).map((x) => {
              const Icono = ICONO_DE_JUEGO[x.juego]
              return (
                <div key={x.clave} className={`flex items-center gap-2.5 rounded-xl border bg-[var(--ls-sup)] p-2.5 ${x.invitado ? 'border-amber-300/60' : 'border-[var(--ls-linea)]'}`}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-400/15 text-emerald-500">
                    <Icono className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ls-t1)]">
                      {fichaDe(x.juego).nombre}
                      {x.invitado ? (
                        <span className="flex items-center gap-0.5 rounded-full bg-amber-300 px-1.5 py-0.5 text-[10px] font-semibold text-black">
                          <Mail className="h-3 w-3" /> Te invitan
                        </span>
                      ) : (
                        <span className="flex items-center gap-0.5 rounded-full bg-emerald-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-500">
                          <Globe className="h-3 w-3" /> Abierta
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-[var(--ls-t3)]">
                      {yLista(x.nombres)} · {x.enCurso ? 'jugando una partida' : x.libres > 0 ? `${x.libres} libre${x.libres > 1 ? 's' : ''}` : 'llena'}
                      {x.ultimaJugada ? ` · ${haceCuanto(x.ultimaJugada)}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={uniendo !== null || x.enCurso}
                    onClick={() => void unirme(x.clave)}
                    className="shrink-0 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    title={x.enCurso ? 'Están jugando: en cuanto acabe la partida te puedes sentar' : 'Sentarte en la sala'}
                  >
                    {uniendo === x.clave ? 'Entrando…' : 'Unirme'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Mis mesas: las montadas en que estoy */}
      {montadas.length > 0 && (
        <div className="rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--ls-t1)]">
            <Users className="h-4 w-4 text-[var(--ls-acc)]" /> Tus mesas
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {montadas.map((m) => {
              const Icono = ICONO_DE_JUEGO[m.juego]
              const meToca = m.enCurso && m.turno === m.yo
              const estado = meToca
                ? { t: 'Te toca', c: 'bg-amber-300 text-black' }
                : m.enCurso && m.turno !== null
                  ? { t: `Le toca a ${m.nombres[m.turno]}`, c: 'bg-white/10 text-[var(--ls-t2)]' }
                  : m.enCurso
                    ? { t: 'A medias', c: 'bg-white/10 text-[var(--ls-t2)]' }
                    : m.aqui.length
                      ? { t: `${yLista(m.aqui.map((i) => m.nombres[i]))} ${m.aqui.length > 1 ? 'esperan' : 'espera'}`, c: 'bg-emerald-400/20 text-emerald-500' }
                      : null
              return (
                <div key={m.clave} className={`flex items-center gap-2.5 rounded-xl border bg-[var(--ls-sup)] p-2.5 ${meToca ? 'border-amber-300/60' : 'border-[var(--ls-linea)]'}`}>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--ls-acc)]/15 text-[var(--ls-acc)]">
                    <Icono className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ls-t1)]">
                      {fichaDe(m.juego).nombre}
                      {estado && <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${estado.c}`}>{estado.t}</span>}
                      {m.libres > 0 && (
                        <span
                          className="flex items-center gap-0.5 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-medium text-[var(--ls-t3)]"
                          title={m.abierta ? 'Abierta: cualquiera de la sala se puede sentar' : 'Solo con invitación'}
                        >
                          {m.abierta ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                          {m.libres} libre{m.libres > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                    <div className="truncate text-[11px] text-[var(--ls-t3)]">
                      Con {conQuien(m)} · {m.ultimaJugada ? haceCuanto(m.ultimaJugada) : m.creada ? `montada ${haceCuanto(m.creada)}` : ''}
                    </div>
                  </div>
                  {m.quitable && (
                    <button
                      type="button"
                      onClick={() => void quitar(m.clave)}
                      className={`grid h-8 shrink-0 place-items-center rounded-lg border px-2 text-[11px] ${quitando === m.clave ? 'border-red-500 bg-red-500 text-white' : 'border-[var(--ls-linea)] text-[var(--ls-t4)] hover:text-red-500'}`}
                      title="Quitar la mesa"
                    >
                      {quitando === m.clave ? '¿Quitar?' : <Trash2 className="h-3.5 w-3.5" />}
                    </button>
                  )}
                  <Link href={rutaDeLaMesa(m.clave)} className="shrink-0 rounded-lg bg-[var(--ls-acc)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90">
                    {m.enCurso ? 'Seguir' : 'Entrar'}
                  </Link>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Los juegos: contra el otro de siempre, una mesa nueva o contra la máquina */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
        {JUEGOS.map((j, n) => {
          const Icono = ICONO_DE_JUEGO[j.id]
          const mesa = fijo ? deSiempre(j.id) : undefined
          const maq = s?.contraLaMaquina[j.id]
          const asientos = asientosDe(j.id)
          const pill = !mesa
            ? null
            : mesa.enCurso && mesa.turno === mesa.yo
              ? { t: 'Te toca', c: 'bg-amber-300 text-black' }
              : mesa.enCurso && mesa.turno !== null
                ? { t: `Le toca a ${nombre(elFijo)}`, c: 'bg-white/10 text-[var(--ls-t2)]' }
                : mesa.enCurso
                  ? { t: 'A medias', c: 'bg-white/10 text-[var(--ls-t2)]' }
                  : mesa.aqui.length
                    ? { t: `${nombre(elFijo)} te espera`, c: 'bg-emerald-400/20 text-emerald-300' }
                    : null
          return (
            <motion.div
              key={j.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: n * 0.04 }}
              // La subida al pasar por encima, con framer (el `transform` lo lleva framer en línea: una clase hover:-translate no podía con él)
              whileHover={{ y: -3, transition: { type: 'spring', stiffness: 600, damping: 30 } }}
              className={`group relative flex h-full flex-col gap-1.5 overflow-hidden rounded-2xl border bg-[var(--ls-sup2)] p-3 transition-[border-color,box-shadow] hover:border-[var(--ls-acc)]/60 sm:p-3.5 ${mesa?.enCurso && mesa.turno === mesa.yo ? 'border-amber-300/60 shadow-[0_0_0_1px_rgba(252,211,77,.25)]' : 'border-[var(--ls-linea)]'}`}
            >
              <div className="flex items-start justify-between gap-1">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[var(--ls-acc)]/15 text-[var(--ls-acc)] transition-transform group-hover:rotate-[-8deg] group-hover:scale-110 sm:h-10 sm:w-10">
                  <Icono className="h-5 w-5" />
                </span>
                {pill && <span className={`rounded-full px-2 py-0.5 text-right text-[10px] font-semibold leading-tight ${pill.c}`}>{pill.t}</span>}
              </div>
              <div className="text-base font-semibold text-[var(--ls-t1)]">{j.nombre}</div>
              <div className="text-xs leading-snug text-[var(--ls-t3)]">{j.lema}</div>
              <div className="text-[11px] text-[var(--ls-t4)]">
                {mesa?.enCurso && mesa.ultimaJugada ? haceCuanto(mesa.ultimaJugada) : `~${j.duracion}`} · {asientos.min === asientos.max ? `${asientos.max} jugadores` : `${asientos.min} a ${asientos.max}`}
              </div>
              <div className="mt-auto flex flex-col gap-1.5 pt-1.5">
                {fijo && (
                  <Link
                    href={`/dashboard/juegos/${j.id}`}
                    className="flex items-center justify-center gap-1 rounded-lg bg-[var(--ls-acc)] px-2 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                    title={`Contra ${nombre(elFijo)}`}
                  >
                    <Swords className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{mesa?.enCurso ? `Seguir con ${nombre(elFijo)}` : `Contra ${nombre(elFijo)}`}</span>
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setMontar({ juego: j.id })}
                  className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold ${fijo ? 'border border-[var(--ls-linea)] text-[var(--ls-t2)] hover:border-[var(--ls-acc)]/60 hover:text-[var(--ls-t1)]' : 'bg-[var(--ls-acc)] text-white hover:opacity-90'}`}
                >
                  <Users className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">Nueva mesa</span>
                </button>
                <Link
                  href={`/dashboard/juegos/${j.id}?contra=maquina`}
                  className={`relative flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold hover:border-emerald-400/70 hover:text-[var(--ls-t1)] ${maq?.enCurso ? 'border-emerald-400/60 bg-emerald-400/10 text-emerald-500' : 'border-[var(--ls-linea)] text-[var(--ls-t2)]'}`}
                  title={maq?.enCurso ? `Tienes una partida a medias con la máquina${maq.dificultad ? ` (${DIFICULTADES.find((d) => d.id === maq.dificultad)?.nombre})` : ''}` : 'Contra la máquina'}
                >
                  <Bot className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{maq?.enCurso ? 'Seguir con la máquina' : 'Contra la máquina'}</span>
                </Link>
              </div>
            </motion.div>
          )
        })}
      </div>

      {/* La colección */}
      {s && progreso && <Coleccion s={s} progreso={progreso} pedir={pedir} />}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px]">
        {/* Los logros */}
        <div className="rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--ls-t1)]">
            <Medal className="h-4 w-4 text-amber-400" /> Logros
            {s && (
              <span className="ml-auto text-xs font-normal text-[var(--ls-t3)]">
                Tú {Object.values(s.logros).filter((x) => x[yo]).length} de {LOGROS.length}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {LOGROS.map((l) => {
              const tengo = s?.logros[l.id]?.[yo] ?? null
              const otrosLoTienen = personas.filter((p) => p.n !== yo && s?.logros[l.id]?.[p.n])
              const I = ICONO_DE_LOGRO[l.icono] ?? Medal
              const regalo = OBJETOS.find((o) => 'logro' in o.requisito && o.requisito.logro === l.id)
              return (
                <div key={l.id} className={`flex items-center gap-3 rounded-xl border px-3 py-2 ${tengo ? 'border-amber-300/40 bg-amber-300/10' : 'border-[var(--ls-linea)] bg-[var(--ls-sup)]'}`}>
                  <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${tengo ? 'bg-amber-300 text-black' : 'bg-[var(--ls-sup2)] text-[var(--ls-t4)]'}`}>
                    {tengo ? <I className="h-4 w-4" /> : <Lock className="h-3.5 w-3.5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-semibold ${tengo ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t2)]'}`}>{l.nombre}</div>
                    <div className="text-[11px] leading-snug text-[var(--ls-t3)]">{l.texto}</div>
                    {regalo && (
                      <div className="mt-0.5 flex items-center gap-1 text-[10.5px] text-[var(--ls-acc)]">
                        <Gift className="h-3 w-3" /> {regalo.nombre}
                      </div>
                    )}
                  </div>
                  <div className="max-w-[40%] shrink-0 text-right text-[10px] leading-tight text-[var(--ls-t4)]">
                    {tengo && <div className="text-amber-500">Tú · {fecha(tengo)}</div>}
                    {otrosLoTienen.length > 0 && <div className="truncate">{otrosLoTienen.length <= 2 ? otrosLoTienen.map((p) => p.nombre).join(', ') : `${otrosLoTienen.length} más`}</div>}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          {/* Las personas de la sala: solo Raúl y Mario las dan de alta */}
          {s?.gestiona && <JugadoresDeLaSala alCambiar={() => void leer()} />}

          {/* Contra la máquina */}
          <div className="rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--ls-t1)]">
              <Bot className="h-4 w-4 text-emerald-500" /> Contra la máquina
            </div>
            {s ? (
              <>
                <div className="grid grid-cols-3 gap-1.5">
                  {DIFICULTADES.map((d, i) => (
                    <div key={d.id} className="rounded-xl bg-[var(--ls-sup)] px-2 py-2 text-center">
                      <div className="text-[10px] text-emerald-500">{'●'.repeat(i + 1)}</div>
                      <div className="text-lg font-bold tabular-nums text-[var(--ls-t1)]">{s.victoriasContraLaMaquina[yo]?.[d.id] ?? 0}</div>
                      <div className="text-[11px] text-[var(--ls-t3)]">{d.nombre}</div>
                    </div>
                  ))}
                </div>
                <div className="mt-2 text-[11px] leading-snug text-[var(--ls-t3)]">
                  Tus victorias. Da {DIFICULTADES.map((d) => `${Math.round(d.xp * 100)} %`).join(', ')} de la experiencia de ganar a otra persona.
                </div>
                {conLaMaquina.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {conLaMaquina.map((j) => {
                      const Icono = ICONO_DE_JUEGO[j.id]
                      return (
                        <Link
                          key={j.id}
                          href={`/dashboard/juegos/${j.id}?contra=maquina`}
                          className="flex items-center gap-1 rounded-lg border border-emerald-400/50 bg-emerald-400/10 px-2 py-1 text-[11px] font-medium text-emerald-600 hover:bg-emerald-400/20 dark:text-emerald-300"
                        >
                          <Icono className="h-3 w-3" /> {j.nombre} a medias
                        </Link>
                      )
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className="text-sm text-[var(--ls-t4)]">Cargando…</div>
            )}
          </div>

          {/* La banca del póker */}
          <div className="rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-4">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-[var(--ls-t1)]">
              <Coins className="h-4 w-4 text-amber-400" /> Banca del póker
            </div>
            {s ? (
              <>
                {[yo, ...personas.filter((p) => p.n !== yo).map((p) => p.n)].map((j) => (
                  <div key={j} className="flex items-baseline justify-between border-t border-[var(--ls-linea)] py-2 first:border-t-0 first:pt-0">
                    <span className="text-sm text-[var(--ls-t2)]">{j === yo ? 'Tú' : nombre(j)}</span>
                    <span className="text-right">
                      <NumeroAnimado valor={s.banca[j] ?? 0} className={`tabular-nums ${j === yo ? 'text-xl font-bold text-[var(--ls-t1)]' : 'text-base font-semibold text-[var(--ls-t2)]'}`} />
                      {(s.enMesa[j] ?? 0) > 0 && <span className="block text-[11px] text-[var(--ls-t3)]">+{miles(s.enMesa[j])} en la mesa</span>}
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
                <div className="mt-2 text-[11px] text-[var(--ls-t4)]">Contra la máquina se juega con fichas de práctica: la banca no se toca.</div>
              </>
            ) : (
              <div className="text-sm text-[var(--ls-t4)]">Cargando…</div>
            )}
          </div>

          {/* Por juego: quién gana más en cada uno (entre personas) */}
          <div className="rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-4">
            <div className="mb-2 text-sm font-semibold text-[var(--ls-t1)]">Por juego</div>
            <ul className="text-sm">
              {JUEGOS.map((j) => {
                const m = s?.porJuego[j.id]
                const quien = personas
                  .filter((p) => (m?.jugadas[p.n] ?? 0) > 0)
                  .sort((a, b) => (m?.ganadas[b.n] ?? 0) - (m?.ganadas[a.n] ?? 0))
                const Icono = ICONO_DE_JUEGO[j.id]
                const mejor = quien[0] && (m?.ganadas[quien[0].n] ?? 0) > (quien[1] ? (m?.ganadas[quien[1].n] ?? 0) : -1) ? quien[0].n : null
                return (
                  <li key={j.id} className="flex items-start gap-2 border-t border-[var(--ls-linea)] py-1.5 text-[var(--ls-t2)] first:border-t-0">
                    <span className="flex w-28 shrink-0 items-center gap-2">
                      <Icono className="h-3.5 w-3.5 text-[var(--ls-acc)]" /> {j.nombre}
                    </span>
                    <span className="min-w-0 flex-1 text-right text-xs tabular-nums">
                      {quien.length === 0 ? (
                        <span className="text-[var(--ls-t4)]">—</span>
                      ) : (
                        quien.map((p, k) => (
                          <span key={p.n} className={p.n === mejor ? 'font-bold text-amber-500' : ''}>
                            {k > 0 && <span className="text-[var(--ls-t4)]"> · </span>}
                            {p.n === yo ? 'Tú' : p.nombre} {m?.ganadas[p.n] ?? 0}
                          </span>
                        ))
                      )}
                      {(m?.empates ?? 0) > 0 && <span className="text-[var(--ls-t4)]"> · ={m?.empates}</span>}
                    </span>
                  </li>
                )
              })}
            </ul>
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
              const conPersona = f.sitios.filter((x) => x.persona !== null)
              const soloUna = conPersona.length === 1 ? conPersona[0] : null
              const g = f.ganador === null ? null : f.sitios[f.ganador]
              const titulo = soloUna
                ? f.ganador === null
                  ? `${soloUna.nombre} empata con la máquina`
                  : g?.persona !== null
                    ? `${soloUna.nombre} gana a la máquina`
                    : `${NOMBRE_DE_LA_MAQUINA} gana a ${soloUna.nombre}`
                : f.ganador === null
                  ? 'Empate'
                  : `Gana ${g?.nombre ?? ''}`
              const miSitio = f.sitios.findIndex((x) => x.persona === yo)
              const buena = g?.persona === yo
              const dificultad = soloUna ? f.sitios.find((x) => x.maquina)?.maquina : null
              const quienes = f.sitios.length > 2 ? yLista(f.sitios.map((x) => x.nombre)) : null
              return (
                <li key={k} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 py-2 text-sm">
                  <Icono className="h-4 w-4 shrink-0 text-[var(--ls-t3)]" />
                  <span className="w-16 shrink-0 text-[var(--ls-t3)] sm:w-20">{fichaDe(f.juego).nombre}</span>
                  <span className={`flex items-center gap-1 font-medium ${f.ganador === null ? 'text-[var(--ls-t2)]' : buena ? 'text-emerald-500' : 'text-[var(--ls-t1)]'}`}>
                    {soloUna && <Bot className="h-3.5 w-3.5 text-emerald-500" />}
                    {titulo}
                    {dificultad && <span className="text-xs font-normal text-[var(--ls-t4)]">({DIFICULTADES.find((d) => d.id === dificultad)?.nombre})</span>}
                  </span>
                  <span className="order-last w-full truncate pl-7 text-xs text-[var(--ls-t3)] sm:order-none sm:w-auto sm:flex-1 sm:pl-0 sm:text-sm">
                    {quienes ? `${quienes} · ` : ''}
                    {f.motivo}
                  </span>
                  <span className="ml-auto shrink-0 text-xs tabular-nums text-[var(--ls-t4)]">
                    {miSitio >= 0 && (
                      <span className="mr-2 text-amber-500" title="Tu experiencia">
                        +{f.xp[miSitio] ?? 0} XP
                      </span>
                    )}
                    {haceCuanto(f.cuando)}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {s && <NuevaMesa s={s} juego={montar?.juego ?? null} abierta={montar !== null} cerrar={() => setMontar(null)} pedir={pedir} />}
    </div>
  )
}

/** La colección: lo que se desbloquea al subir de nivel y con logros. Se ve todo (lo bloqueado, apagado y con lo que pide) y se elige con un clic */
function Coleccion({ s, progreso, pedir }: { s: EstadoDeLaSala; progreso: Progreso; pedir: (c: Record<string, unknown>) => Promise<EstadoDeLaSala | null> }) {
  const [cat, setCat] = useState<Categoria>('avatar')
  const [poniendo, setPoniendo] = useState<string | null>(null)
  const yo = s.yo
  const equipo = s.equipo[yo]
  const tengo = useMemo(() => OBJETOS.filter((o) => desbloqueado(o, progreso)).length, [progreso])
  const objetos = OBJETOS.filter((o) => o.categoria === cat)

  const poner = async (o: Objeto) => {
    setPoniendo(`${o.categoria}:${o.id}`)
    try {
      if (await pedir({ accion: 'equipar', categoria: o.categoria, id: o.id })) toast.success(`Te has puesto: ${o.nombre}`)
    } finally {
      setPoniendo(null)
    }
  }

  return (
    <div id="coleccion" className="scroll-mt-4 rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-[var(--ls-t1)]">
          <Shirt className="h-4 w-4 text-[var(--ls-acc)]" /> Colección
        </span>
        <span className="text-xs text-[var(--ls-t3)]">
          {tengo} de {OBJETOS.length} desbloqueados · lo tuyo lo ven los demás en la mesa
        </span>
        <div className="ml-auto h-1.5 w-28 overflow-hidden rounded-full bg-[var(--ls-sup)]">
          <motion.div className="h-full bg-[var(--ls-acc)]" initial={{ width: 0 }} animate={{ width: `${(tengo / OBJETOS.length) * 100}%` }} />
        </div>
      </div>
      <div className="-mx-1 mb-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {CATEGORIAS.map((c) => {
          const n = OBJETOS.filter((o) => o.categoria === c.id)
          const d = n.filter((o) => desbloqueado(o, progreso)).length
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setCat(c.id)}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${cat === c.id ? 'border-[var(--ls-acc)] bg-[var(--ls-acc)] text-white' : 'border-[var(--ls-linea)] text-[var(--ls-t2)] hover:text-[var(--ls-t1)]'}`}
            >
              {c.nombre}{' '}
              <span className={cat === c.id ? 'text-white/70' : 'text-[var(--ls-t4)]'}>
                {d}/{n.length}
              </span>
            </button>
          )
        })}
      </div>
      <div className="mb-2 text-[11px] text-[var(--ls-t4)]">{CATEGORIAS.find((c) => c.id === cat)?.texto}</div>
      <AnimatePresence mode="wait">
        <motion.div
          key={cat}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.15 }}
          className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6"
        >
          {objetos.map((o) => {
            const si = desbloqueado(o, progreso)
            const puesto = equipo[o.categoria] === o.id
            const r = RAREZA[o.rareza]
            return (
              <button
                key={o.id}
                type="button"
                disabled={!si || puesto || poniendo !== null}
                onClick={() => void poner(o)}
                className={`group relative flex flex-col items-center gap-1.5 rounded-xl border-2 px-1.5 pb-2 pt-3 text-center transition ${puesto ? 'border-[var(--ls-acc)] bg-[var(--ls-acc)]/10' : si ? `${r.borde} bg-[var(--ls-sup)] hover:-translate-y-0.5 hover:border-[var(--ls-acc)]/60` : 'border-dashed border-[var(--ls-linea)] bg-[var(--ls-sup)]'}`}
                title={si ? (puesto ? 'Lo llevas puesto' : 'Ponérmelo') : `Se desbloquea con: ${textoDelRequisito(o.requisito)}`}
              >
                <span className={si ? '' : 'opacity-35 grayscale'}>
                  <MuestraDeObjeto o={o} nombre={s.nombres[yo]} tam={46} />
                </span>
                {!si && (
                  <span className="absolute right-1.5 top-1.5 text-[var(--ls-t4)]">
                    <Lock className="h-3 w-3" />
                  </span>
                )}
                {puesto && (
                  <span className="absolute right-1.5 top-1.5 grid h-4 w-4 place-items-center rounded-full bg-[var(--ls-acc)] text-white">
                    <Check className="h-3 w-3" />
                  </span>
                )}
                <span className={`text-[11.5px] font-semibold leading-tight ${si ? 'text-[var(--ls-t1)]' : 'text-[var(--ls-t3)]'}`}>{o.nombre}</span>
                <span className={`text-[10px] leading-tight ${si ? r.texto : 'text-[var(--ls-t4)]'}`}>{si ? (puesto ? 'Puesto' : r.nombre) : textoDelRequisito(o.requisito)}</span>
              </button>
            )
          })}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

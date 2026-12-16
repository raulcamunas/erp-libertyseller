'use client'

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowLeft,
  Bomb,
  Bot,
  BookOpen,
  Castle,
  Coins,
  Cpu,
  Crown,
  Dice5,
  Flag,
  Flame,
  Gem,
  Globe,
  Handshake,
  LogOut,
  Lock,
  Mail,
  Maximize2,
  Medal,
  Minimize2,
  Minus,
  Play,
  Plus,
  ShieldCheck,
  Spade,
  Sparkles,
  Swords,
  Target,
  Toilet,
  Trophy,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { DIFICULTADES, dificultadDe, esDificultad, fichaDe, type Dificultad, type JuegoId } from '@/lib/juegos/catalogo'
import { CATEGORIAS, EQUIPO_INICIAL, objetoDe, TAPETES, type Categoria } from '@/lib/juegos/coleccion'
import type { EstadoDeMesa, Lugar, Unirse } from '@/lib/juegos/mesa-servidor'
import { LOGROS, rangoDelNivel } from '@/lib/juegos/puntos'
import { juegoDeLaClave } from '@/lib/juegos/claves'
import { AspectoDeMesa, Avatar, Celebracion, MuestraDeObjeto, useAspecto, type Aspecto } from './aspecto'
import { BotonDeReacciones, haceCuanto, ReaccionesFlotantes } from './efectos'
import { EscenarioDeEscritorio, PantallaDeJuego, useEsMovil, ZonaApaisada } from './pantalla'
import { activarSonido, sonar, sonidoActivo } from './sonidos'
import type { Mesa } from './useMesa'
import { toast } from 'sonner'

const usarLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect

export const ICONO_DE_JUEGO: Record<JuegoId, LucideIcon> = { brisca: Swords, pumba: Bomb, poo: Toilet, poker: Spade, domino: Dice5, damas: Crown, ajedrez: Castle }
export const ICONO_DE_LOGRO: Record<string, LucideIcon> = { Sparkles, Flame, Zap, Medal, Castle, Swords, ShieldCheck, Trophy, Dice5, Target, Coins, Gem, Crown, Bot, Cpu }

/** Los tapetes: verde de cartas, madera para los tableros */
export const TAPETE_VERDE = 'radial-gradient(120% 90% at 50% 30%, #1F6B4C 0%, #14503A 48%, #0B3124 100%)'
export const TAPETE_MADERA = 'radial-gradient(120% 90% at 50% 25%, #4A3527 0%, #33241A 55%, #1E150F 100%)'
export const TAPETE_ROJO = 'radial-gradient(120% 90% at 50% 30%, #7A2430 0%, #571820 50%, #2E0C11 100%)'

/** Dónde está alguien, para decirlo: «en la sala», «jugando contra la máquina», «en otra mesa de pumba»… */
export const lugarDe = (l: Lugar) => {
  if (l === 'sala') return 'en la sala'
  const juego = juegoDeLaClave(l)
  if (!juego) return 'por ahí'
  if (l.startsWith('maquina:')) return `practicando ${fichaDe(juego).a} contra la máquina`
  return l.startsWith('mesa:') ? `en una mesa ${fichaDe(juego).en}` : fichaDe(juego).en
}
/** «Ana», «Ana y Laura», «Ana, Laura y Mario» */
export const yLista = (xs: readonly string[]) => (xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`)

const botonCabecera =
  'flex h-9 items-center gap-1.5 rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2.5 text-sm text-[var(--ls-t2)] hover:text-[var(--ls-t1)] disabled:opacity-60 sm:px-3'

/**
 * Lo que comparten todas las mesas: la cabecera (volver a la sala, el rival, el marcador de este juego, sonido, reacciones, reglas, tablas y
 * rendirse), la portada antes de empezar, el aviso de tablas, las reacciones que llegan y el final con los puntos y logros que da.
 * Cada juego pone su tapete con `children`. En el móvil, a pantalla completa y tumbado (PantallaDeJuego); en el ordenador, la mesa llena la
 * pantalla bajo la cabecera y se escala (EscenarioDeEscritorio), con un botón para la pantalla completa de verdad.
 * Las mesas montadas son SALAS: antes de empezar se ven los sitios, las plazas libres, a quién invitar y las máquinas; quien entra sin estar
 * sentado ve la puerta para unirse.
 */
export function MarcoDeJuego<V>({
  juego,
  mesa,
  reglas,
  portada,
  tapete = TAPETE_VERDE,
  finalExtra,
  alto = 560,
  empezar,
  rendirse = { etiqueta: 'Rendirse', confirmar: '¿Seguro? Cuenta como perdida' },
  otraEtiqueta = 'Otra partida',
  opcionesNueva,
  children,
}: {
  juego: JuegoId
  mesa: Mesa<V>
  reglas: ReactNode
  portada: ReactNode
  tapete?: string
  finalExtra?: (partida: V) => ReactNode
  alto?: number
  /** En lugar del botón «Empezar»: para elegir algo antes (las ciegas del póker). Recibe con qué empezar */
  empezar?: (nueva: (opciones?: Record<string, unknown>) => void, enviando: boolean) => ReactNode
  /** null: sin botón (en el póker, si no estás sentado) */
  rendirse?: { etiqueta: string; confirmar: string } | null
  otraEtiqueta?: string
  /** Lo que se manda siempre al empezar otra (las expansiones del Poo Fighters) */
  opcionesNueva?: Record<string, unknown>
  children: (partida: V) => ReactNode
}) {
  const { e, prohibido, enviando, hacer, reaccionar } = mesa
  // La de practicar de cada uno (se elige la dificultad) y, en general, si se juega solo contra máquinas (no cuenta para la clasificación)
  const maquina = mesa.maquina
  const practicando = maquina || Boolean(e?.maquina)
  const [verReglas, setVerReglas] = useState(false)
  // Contra la máquina: la dificultad (la de la última partida de esta mesa o la última que elegiste)
  const [dificultad, setDificultad] = useState<Dificultad>('normal')
  useEffect(() => {
    const d = localStorage.getItem('juegos:dificultad')
    if (esDificultad(d)) setDificultad(d)
  }, [])
  const dificultadDeLaMesa = e?.maquina?.dificultad
  useEffect(() => {
    if (dificultadDeLaMesa) setDificultad(dificultadDeLaMesa)
  }, [dificultadDeLaMesa])
  const elegirDificultad = (d: Dificultad) => {
    setDificultad(d)
    localStorage.setItem('juegos:dificultad', d)
  }
  const [confirmar, setConfirmar] = useState(false)
  const [verMesa, setVerMesa] = useState(false)
  // En el ordenador: la mesa ocupa desde donde empieza hasta abajo del todo (sin scroll), o la pantalla entera
  const raiz = useRef<HTMLDivElement>(null)
  const [altoRaiz, setAltoRaiz] = useState<number | null>(null)
  const [completa, setCompleta] = useState(false)
  const [conSonido, setConSonido] = useState(true)
  const movil = useEsMovil()
  usarLayout(() => {
    if (movil || prohibido) return
    const medir = () => {
      const r = raiz.current
      if (!r) return
      const enCompleta = document.fullscreenElement === r
      setCompleta(enCompleta)
      if (enCompleta) return
      const main = r.closest('main')
      const abajo = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0
      const arriba = r.getBoundingClientRect().top + window.scrollY
      setAltoRaiz(Math.max(460, Math.floor(window.innerHeight - arriba - abajo)))
    }
    medir()
    // La página entra con una animación que la baja un poco: se vuelve a medir cuando acaba
    const t = setTimeout(medir, 700)
    window.addEventListener('resize', medir)
    document.addEventListener('fullscreenchange', medir)
    return () => {
      clearTimeout(t)
      window.removeEventListener('resize', medir)
      document.removeEventListener('fullscreenchange', medir)
    }
  }, [movil, prohibido])
  const alternarCompleta = () => {
    const r = raiz.current
    if (!r) return
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    else void r.requestFullscreen?.().catch(() => toast.error('El navegador no deja la pantalla completa.'))
  }
  const [, setReloj] = useState(0)
  useEffect(() => setConSonido(sonidoActivo()), [])
  useEffect(() => {
    const t = setInterval(() => setReloj((n) => n + 1), 30_000)
    return () => clearInterval(t)
  }, [])
  const Icono = ICONO_DE_JUEGO[juego]
  const ficha = fichaDe(juego)
  const yo = e?.yo ?? 0
  const n = e?.nombres.length ?? 2
  const aDos = n === 2
  // En una mesa de dos, el otro; en una de más, -1 (nadie en concreto)
  const el = aDos ? (yo === 0 ? 1 : 0) : -1
  const otros = e ? e.sitios.map((x, i) => ({ ...x, i })).filter((x) => x.i !== yo) : []
  const suNombre = aDos ? (e?.nombres[el] ?? '') : yLista(otros.map((x) => x.nombre))
  const personasFuera = otros.filter((x) => x.persona !== null && !x.aqui)
  const enCurso = Boolean(e?.partida && !e.final)
  const partidaId = (e?.partida as { id?: string } | null)?.id
  const nueva = (opciones?: Record<string, unknown>) => void hacer({ ...opcionesNueva, ...opciones, accion: 'nueva', ...(maquina ? { dificultad } : {}) })

  // Una partida nueva vuelve a enseñar el final cuando acabe
  useEffect(() => setVerMesa(false), [partidaId])

  // Suena al acabar (no al entrar a una mesa ya acabada)
  const finalVisto = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (!e) return
    const clave = e.final && partidaId ? partidaId : null
    const antes = finalVisto.current
    finalVisto.current = clave
    if (antes === undefined || !clave || antes === clave) return
    sonar(e.final?.ganador === e.yo ? 'victoria' : e.final?.ganador === null ? 'turno' : 'derrota')
    const n = e.premio?.nivel[e.yo]
    if (n && n[1] > n[0]) setTimeout(() => sonar('victoria'), 1300)
  }, [e, partidaId])

  if (prohibido) return <PuertaDeLaSala texto={prohibido} unirse={mesa.unirse} onDentro={mesa.reintentar} />

  const leTocaA = e && enCurso && e.turno !== null && e.turno !== yo ? e.sitios[e.turno] : null
  const rivalTexto = !e
    ? ''
    : practicando
      ? leTocaA?.maquina
        ? 'Pensando…'
        : `${dificultadDe(e.maquina?.dificultad ?? dificultad).nombre}`
      : !aDos
        ? personasFuera.length === 0
          ? 'Estáis todos en la mesa'
          : `Falta${personasFuera.length > 1 ? 'n' : ''} ${yLista(personasFuera.map((x) => x.nombre))}`
        : e.rival.aqui
          ? `${suNombre} está en la mesa`
          : e.rival.en
            ? `${suNombre} está ${lugarDe(e.rival.en)}`
            : `${suNombre} no está ahora`
  const esperandole = Boolean(leTocaA && leTocaA.persona !== null && !leTocaA.aqui)
  const nombreDelTurno = leTocaA?.nombre ?? suNombre
  const yoGano = e?.final?.ganador === yo
  const premio = e?.premio
  const misLogros = premio ? (premio.logros[yo] ?? []) : []
  // Los de los demás (con su nombre)
  const susLogros = premio && !practicando ? otros.flatMap((x) => (premio.logros[x.i] ?? []).map((id) => ({ id, de: x.nombre }))) : []
  const subo = premio ? premio.nivel[yo][1] > premio.nivel[yo][0] : false
  // Lo de cada sitio; el «suyo» de las mesas de dos (en las de más, el del siguiente)
  const otroSitio = aDos ? el : (yo + 1) % n
  const aspecto: Aspecto = e
    ? { mio: e.aspecto[yo], suyo: e.aspecto[otroSitio], niveles: [e.niveles[yo], e.niveles[otroSitio]], sitios: e.aspecto, yo, nivelesSitios: e.niveles, maquinas: e.sitios.map((x) => x.maquina !== null) }
    : { mio: EQUIPO_INICIAL, suyo: EQUIPO_INICIAL, niveles: [1, 1] }
  const miTapete = TAPETES[aspecto.mio.tapete]
  const fondo = miTapete?.fondo ?? tapete

  const alternarSonido = () => {
    const si = !conSonido
    activarSonido(si)
    setConSonido(si)
    if (si) sonar('ficha')
  }
  const pulsarRendirse = () => {
    if (!confirmar) {
      setConfirmar(true)
      setTimeout(() => setConfirmar(false), 3500)
      return
    }
    setConfirmar(false)
    void hacer({ accion: 'rendirse' })
  }
  const textoPortada = practicando
    ? 'La máquina contesta al momento y la partida se queda guardada si te vas. Contra ella se gana menos experiencia que contra otras personas: cuanto más difícil, más.'
    : !aDos
      ? personasFuera.length === 0
        ? `Mesa de ${n}: estáis todos, a jugar en directo.`
        : `Mesa de ${n} con ${suNombre}. Empieza cuando quieras: cada uno juega cuando puede y la partida se queda guardada.`
      : e?.rival.aqui
        ? `${suNombre} ya está aquí: a jugar en directo.`
        : `${suNombre} no está ahora: empieza y le llegará el aviso. Cada uno juega cuando puede y la partida se queda guardada.`
  const faltan = e?.sala ? Math.max(0, e.sala.min - e.sitios.length) : 0
  const botonEmpezar = faltan ? (
    <div className="rounded-xl border border-white/15 bg-black/25 px-5 py-2.5 text-sm text-white/75">
      Falta{faltan > 1 ? 'n' : ''} {faltan} para empezar: invita a alguien o pon una máquina
    </div>
  ) : empezar ? (
    empezar(nueva, enviando)
  ) : (
    <button
      type="button"
      disabled={enviando}
      onClick={() => nueva()}
      className="rounded-xl bg-[var(--ls-acc)] px-6 py-2.5 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.03] hover:opacity-90 disabled:opacity-50"
    >
      Empezar
    </button>
  )

  // El final: el título, la experiencia, la subida de nivel, los logros y lo desbloqueado (en el móvil tumbado se reparten en dos columnas)
  // A más de dos en el Pumba se juegan todos los puestos: «Quedas 2.º de 4»
  const puestosFinal = (e?.final?.detalle as { puestos?: (number | null)[] } | undefined)?.puestos
  const miPuesto = puestosFinal?.[yo] ?? null
  const acaban = puestosFinal ? puestosFinal.filter((x) => x !== null).length : 0
  const tituloFinal = !e?.final
    ? ''
    : !yoGano && miPuesto && acaban > 2
      ? `Quedas ${miPuesto}.º de ${acaban}`
      : e.final.ganador === null
      ? e.admiteTablas
        ? 'Tablas'
        : 'Empate'
      : yoGano
        ? practicando && n === 2
          ? '¡Le has ganado a la máquina!'
          : '¡Has ganado!'
        : practicando && n === 2
          ? 'Te gana la máquina'
          : `Gana ${e.nombres[e.final.ganador] ?? suNombre}`
  const cabezaFinal = e?.partida && e.final && (
    <>
      <motion.div initial={{ rotate: -20, scale: 0.4 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 10, delay: 0.1 }}>
        <Trophy className={`h-10 w-10 ${yoGano ? 'text-amber-400 drop-shadow-[0_0_18px_rgba(251,191,36,.6)]' : 'text-white/40'}`} />
      </motion.div>
      <div className="text-xl font-semibold text-white sm:text-2xl">{tituloFinal}</div>
      {!yoGano && miPuesto && acaban > 2 && e.final.ganador !== null && <div className="text-sm font-semibold text-amber-300">Gana {e.nombres[e.final.ganador]}</div>}
      <div className="text-sm text-white/75">{e.final.motivo}</div>
      {finalExtra?.(e.partida)}
    </>
  )
  const experiencia = premio && (
    <div className="flex items-center justify-center gap-3 text-sm">
      <motion.span
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ delay: 0.35, type: 'spring' }}
        className="rounded-full bg-[var(--ls-acc)]/20 px-3 py-1 font-semibold text-[#FF8A3D]"
      >
        +{premio.xp[yo] ?? 0} de experiencia
      </motion.span>
      {practicando ? (
        <span className="text-white/50">en {dificultadDe(e?.maquina?.dificultad ?? dificultad).nombre}</span>
      ) : (
        <span className="text-white/50">
          {otros
            .filter((x) => x.persona !== null)
            .map((x) => `${x.nombre} +${premio.xp[x.i] ?? 0}`)
            .join(' · ')}
        </span>
      )}
    </div>
  )
  const subida = premio && subo && <SubidaDeNivel antes={premio.nivel[yo][0]} despues={premio.nivel[yo][1]} />
  const novedades = premio
    ? [
        ...[...misLogros.map((id) => ({ id, mio: true, de: '' })), ...susLogros.map((x) => ({ ...x, mio: false }))].map(({ id, mio, de }, i) => {
          const l = LOGROS.find((x) => x.id === id)
          if (!l) return null
          const I = ICONO_DE_LOGRO[l.icono] ?? Medal
          return (
            <motion.div
              key={`logro-${id}-${mio}-${de}`}
              initial={{ x: -20, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{ delay: 0.6 + i * 0.15 }}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 text-left ${mio ? 'bg-amber-400/15 ring-1 ring-amber-300/40' : 'bg-white/5'}`}
            >
              <I className={`h-5 w-5 shrink-0 ${mio ? 'text-amber-300' : 'text-white/50'}`} />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white">
                  {mio ? 'Logro nuevo' : `Logro de ${de}`}: {l.nombre}
                </div>
                <div className="text-xs text-white/60">{l.texto}</div>
              </div>
            </motion.div>
          )
        }),
        ...(premio.desbloqueos[yo] ?? []).map((clave, i) => {
          const [cat, id] = clave.split(':') as [Categoria, string]
          const o = objetoDe(cat, id)
          if (!o || !e) return null
          return (
            <motion.div
              key={clave}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 1 + i * 0.18, type: 'spring', stiffness: 260, damping: 16 }}
              className="flex items-center gap-3 rounded-xl bg-gradient-to-r from-[#F26212]/25 to-transparent px-3 py-2 text-left ring-1 ring-[#F26212]/40"
            >
              <MuestraDeObjeto o={o} nombre={e.nombres[yo]} tam={36} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#FF8A3D]">Nuevo · {CATEGORIAS.find((c) => c.id === cat)?.nombre}</div>
                <div className="text-sm font-semibold text-white">{o.nombre}</div>
              </div>
              <Link href="/dashboard/juegos#coleccion" className="shrink-0 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-white hover:bg-white/20">
                Ponérmelo
              </Link>
            </motion.div>
          )
        }),
      ].filter(Boolean)
    : []
  const botonesFinal = (
    <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
      <button type="button" onClick={() => setVerMesa(true)} className="rounded-xl border border-white/15 px-4 py-2 text-sm text-white/80 hover:text-white">
        Ver la mesa
      </button>
      {e?.sala && (
        <button
          type="button"
          disabled={enviando}
          onClick={() => void hacer({ accion: 'sala', que: 'espera' })}
          className="rounded-xl border border-white/15 px-4 py-2 text-sm text-white/80 hover:text-white disabled:opacity-50"
          title="Volver a la sala de espera para cambiar sitios, invitar o quitar máquinas"
        >
          Cambiar la mesa
        </button>
      )}
      <button type="button" disabled={enviando} onClick={() => nueva()} className="rounded-xl bg-[var(--ls-acc)] px-5 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50">
        {otraEtiqueta}
      </button>
    </div>
  )
  const hayFinal = Boolean(e?.partida && e.final && !verMesa)

  // EN EL MÓVIL: a pantalla completa y tumbado. A la izquierda una barra fina (salir, sonido, reacciones, reglas, tablas, rendirse y el marcador) y el resto es la mesa
  if (movil) {
    const botonBarra = 'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/35 text-white/85 ring-1 ring-white/10 active:bg-black/55 disabled:opacity-50'
    return (
      <AspectoDeMesa valor={aspecto}>
        <PantallaDeJuego fondo={fondo} mueve={miTapete?.mueve} efecto={miTapete?.efecto}>
          {(ancho, alto) => (
            <>
              <div className="absolute left-0 top-0 z-20 flex h-full w-[46px] flex-col items-center gap-2 py-1.5">
                <Link href="/dashboard/juegos" className={`${botonBarra} bg-white/15 text-white`} title="Salir" aria-label="Salir">
                  <ArrowLeft className="h-4 w-4" />
                </Link>
                <button type="button" onClick={alternarSonido} className={botonBarra} aria-label={conSonido ? 'Quitar el sonido' : 'Poner el sonido'}>
                  {conSonido ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </button>
                {e && <BotonDeReacciones enLaBarra onReaccion={(id) => void reaccionar(id)} />}
                <button type="button" onClick={() => setVerReglas((v) => !v)} className={botonBarra} aria-label="Reglas">
                  <BookOpen className="h-4 w-4" />
                </button>
                {enCurso && e?.admiteTablas && (
                  <button type="button" disabled={enviando || e.tablas === yo} onClick={() => void hacer({ accion: 'tablas' })} className={botonBarra} aria-label="Ofrecer tablas">
                    <Handshake className="h-4 w-4" />
                  </button>
                )}
                {enCurso
                  ? rendirse &&
                    (confirmar ? (
                      <button
                        type="button"
                        disabled={enviando}
                        onClick={pulsarRendirse}
                        className="relative z-30 h-9 self-start whitespace-nowrap rounded-full bg-red-500 px-3 text-xs font-semibold text-white shadow-lg"
                      >
                        <Flag className="mr-1 inline h-3.5 w-3.5" />
                        {rendirse.confirmar}
                      </button>
                    ) : (
                      <button type="button" disabled={enviando} onClick={pulsarRendirse} className={botonBarra} aria-label={rendirse.etiqueta}>
                        <Flag className="h-4 w-4" />
                      </button>
                    ))
                  : e?.partida && (
                      <button type="button" disabled={enviando} onClick={() => nueva()} className={`${botonBarra} bg-[var(--ls-acc)] text-white`} aria-label={otraEtiqueta}>
                        <Play className="h-4 w-4" />
                      </button>
                    )}
                {e && (
                  <div
                    className="mt-auto flex w-9 flex-col items-center rounded-full bg-black/35 py-1.5 text-[11px] font-semibold tabular-nums leading-tight text-white ring-1 ring-white/10"
                    title={`Partidas de ${ficha.nombre} ganadas`}
                  >
                    <Trophy className="mb-0.5 h-3 w-3 text-amber-400" />
                    <span>{e.marcador.ganadas[yo]}</span>
                    {aDos ? <span className="text-white/40">{e.marcador.ganadas[el]}</span> : <span className="text-white/40">/{e.marcador.jugadas[yo] ?? 0}</span>}
                  </div>
                )}
              </div>

              <div className="absolute" style={{ left: 50, top: 6, width: ancho - 56, height: alto - 12 }}>
                <ZonaApaisada ancho={ancho - 56} alto={alto - 12}>
                  {!e ? (
                    <div className="grid h-full place-items-center text-sm text-white/70">
                      <motion.span animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.6 }}>
                        Sentándose a la mesa…
                      </motion.span>
                    </div>
                  ) : !e.partida ? (
                    <div className="flex h-full items-center justify-center gap-8">
                      <motion.div className="shrink-0" initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 16 }}>
                        {portada}
                      </motion.div>
                      <div data-desliza className="flex max-h-full w-[380px] max-w-[58%] flex-col items-center gap-2.5 overflow-y-auto overscroll-contain py-1 text-center">
                        <div className="flex items-center gap-2 text-lg font-semibold text-white">
                          <Icono className="h-5 w-5 text-[#FF8A3D]" /> {ficha.nombre}
                          {practicando ? <span className="text-sm font-normal text-emerald-300">· contra la máquina</span> : !aDos && <span className="text-sm font-normal text-white/60">· mesa de {n}</span>}
                        </div>
                        <p className="text-xs leading-snug text-white/75">{textoPortada}</p>
                        {maquina && <SelectorDeDificultad valor={dificultad} onCambiar={elegirDificultad} compacto={Boolean(empezar)} />}
                        {botonEmpezar}
                        {e.sala && <SalaDeEspera e={e} hacer={hacer} enviando={enviando} compacta />}
                      </div>
                    </div>
                  ) : (
                    children(e.partida)
                  )}
                </ZonaApaisada>
              </div>

              {e && <ReaccionesFlotantes reacciones={e.reacciones} yo={yo} nombres={e.nombres} />}

              {enCurso && e?.tablas === el && (
                <div className="absolute left-1/2 top-2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/75 py-1.5 pl-3 pr-1.5 text-xs text-white shadow-xl ring-1 ring-amber-300/40">
                  <Handshake className="h-4 w-4 text-amber-300" />
                  <span>
                    <b>{suNombre}</b> te ofrece tablas
                  </span>
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={() => void hacer({ accion: 'tablas' })}
                    className="rounded-full bg-amber-300 px-3 py-1 font-semibold text-black disabled:opacity-50"
                  >
                    Aceptar
                  </button>
                  <button type="button" disabled={enviando} onClick={() => void hacer({ accion: 'rechazarTablas' })} className="rounded-full bg-white/10 px-3 py-1 disabled:opacity-50">
                    Seguir
                  </button>
                </div>
              )}

              <AnimatePresence>
                {verReglas && (
                  <motion.div
                    initial={{ x: 40, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: 40, opacity: 0 }}
                    data-desliza
                    className="absolute bottom-2 right-2 top-2 z-40 w-[min(480px,70%)] overflow-y-auto overscroll-contain rounded-2xl bg-[#14100C]/95 p-4 pr-10 text-sm leading-relaxed text-white/80 shadow-2xl ring-1 ring-white/10 [&_b]:text-white [&_p+p]:mt-2"
                  >
                    <button
                      type="button"
                      onClick={() => setVerReglas(false)}
                      className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white"
                      aria-label="Cerrar las reglas"
                    >
                      <X className="h-4 w-4" />
                    </button>
                    {reglas}
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {hayFinal && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute bottom-0 left-[46px] right-0 top-0 z-30 grid place-items-center bg-black/70 p-3"
                  >
                    {(yoGano || subo) && <Celebracion tipo={aspecto.mio.celebracion} />}
                    <motion.div
                      initial={{ scale: 0.85, y: 20 }}
                      animate={{ scale: 1, y: 0 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                      data-desliza
                      className="relative z-40 grid max-h-full w-full max-w-[700px] grid-cols-2 gap-4 overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#101814]/95 p-4 shadow-2xl"
                    >
                      <div className="flex flex-col items-center justify-center gap-2 text-center">
                        {cabezaFinal}
                        {experiencia}
                      </div>
                      <div className="flex flex-col justify-center gap-2">
                        {subida}
                        {novedades}
                        {maquina && <SelectorDeDificultad valor={dificultad} onCambiar={elegirDificultad} compacto />}
                        {botonesFinal}
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </PantallaDeJuego>
      </AspectoDeMesa>
    )
  }

  return (
    <AspectoDeMesa valor={aspecto}>
      <div
        ref={raiz}
        className="-m-4 flex flex-col gap-2 bg-[var(--bg-color)] p-2 sm:-m-6 sm:p-3 lg:-m-8"
        style={completa ? undefined : { height: altoRaiz ?? 'calc(100vh - 80px)' }}
      >
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <Link
            href="/dashboard/juegos"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]"
            title="Volver a la sala"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:flex-none">
            <span className="hidden h-10 w-10 shrink-0 place-items-center rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] text-[var(--ls-acc)] sm:grid">
              <Icono className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-base font-semibold text-[var(--ls-t1)] sm:text-lg">{ficha.nombre}</h1>
              {practicando ? (
                <p className="flex items-center gap-1 truncate text-xs text-[var(--ls-t3)]">
                  <Bot className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>Contra la máquina ·</span>
                  <span className={leTocaA?.maquina ? 'animate-pulse text-emerald-400' : 'text-[var(--ls-t2)]'}>{rivalTexto}</span>
                </p>
              ) : (
                <p className="truncate text-xs text-[var(--ls-t3)]">
                  <span className="hidden sm:inline">
                    {aDos ? `${e?.nombres[yo] ?? ''} contra ${suNombre}` : `Con ${suNombre}`} ·{' '}
                  </span>
                  <span className={e?.rival.aqui ? 'text-emerald-400' : e?.rival.en ? 'text-amber-300/90' : 'text-[var(--ls-t4)]'}>
                    <span
                      className={`mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle ${e?.rival.aqui ? 'animate-pulse bg-emerald-400' : e?.rival.en ? 'bg-amber-300' : 'bg-[var(--ls-t4)]'}`}
                    />
                    {rivalTexto}
                  </span>
                </p>
              )}
            </div>
          </div>
          {e && (
            <div
              className="flex h-9 items-center gap-1.5 rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-2.5 text-sm sm:ml-auto sm:gap-2 sm:px-3"
              title={`Partidas de ${ficha.nombre} ganadas en esta mesa${e.marcador.empates ? ` (y ${e.marcador.empates} sin ganador)` : ''}`}
            >
              <Trophy className="h-4 w-4 text-amber-400" />
              {aDos ? (
                <>
                  <span className="hidden font-medium text-[var(--ls-t2)] sm:inline">{e.nombres[0]}</span>
                  <span className="font-semibold tabular-nums text-[var(--ls-t1)]">
                    {e.marcador.ganadas[0]} – {e.marcador.ganadas[1]}
                  </span>
                  <span className="hidden font-medium text-[var(--ls-t2)] sm:inline">{e.nombres[1]}</span>
                </>
              ) : (
                e.nombres.map((x, i) => (
                  <span key={i} className="whitespace-nowrap text-xs">
                    <span className={i === yo ? 'font-semibold text-[var(--ls-t1)]' : 'text-[var(--ls-t3)]'}>{x}</span>{' '}
                    <span className="font-semibold tabular-nums text-[var(--ls-t1)]">{e.marcador.ganadas[i] ?? 0}</span>
                  </span>
                ))
              )}
            </div>
          )}
          <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-end">
            <button
              type="button"
              onClick={alternarSonido}
              className={botonCabecera}
              title={conSonido ? 'Quitar el sonido' : 'Poner el sonido'}
              aria-label={conSonido ? 'Quitar el sonido' : 'Poner el sonido'}
            >
              {conSonido ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </button>
            {e && <BotonDeReacciones onReaccion={(id) => void reaccionar(id)} />}
            <button type="button" onClick={() => setVerReglas((v) => !v)} className={botonCabecera}>
              <BookOpen className="h-4 w-4" /> <span className="hidden sm:inline">Reglas</span>
            </button>
            <button type="button" onClick={alternarCompleta} className={botonCabecera} title={completa ? 'Salir de la pantalla completa' : 'Pantalla completa'} aria-label="Pantalla completa">
              {completa ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            {enCurso && e?.admiteTablas && (
              <button type="button" disabled={enviando || e.tablas === yo} onClick={() => void hacer({ accion: 'tablas' })} className={botonCabecera} title="Ofrecer tablas">
                <Handshake className="h-4 w-4" /> <span className="hidden sm:inline">{e.tablas === yo ? 'Tablas ofrecidas' : 'Ofrecer tablas'}</span>
              </button>
            )}
            {enCurso
              ? rendirse && (
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={pulsarRendirse}
                    className={confirmar ? 'flex h-9 items-center gap-1.5 rounded-xl bg-red-500 px-3 text-sm font-medium text-white disabled:opacity-50' : botonCabecera}
                    title={rendirse.etiqueta}
                  >
                    <Flag className="h-4 w-4" /> <span className={confirmar ? '' : 'hidden sm:inline'}>{confirmar ? rendirse.confirmar : rendirse.etiqueta}</span>
                  </button>
                )
              : e?.partida && (
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={() => nueva()}
                    className="flex h-9 items-center gap-1.5 rounded-xl bg-[var(--ls-acc)] px-3 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
                  >
                    <Play className="h-4 w-4" /> {otraEtiqueta}
                  </button>
                )}
          </div>
        </div>

        <EscenarioDeEscritorio
          fondo={fondo}
          mueve={miTapete?.mueve}
          efecto={miTapete?.efecto}
          encima={
            <>
              {e && <ReaccionesFlotantes reacciones={e.reacciones} yo={yo} nombres={e.nombres} />}

              {esperandole && e && !hayFinal && (
                <div className="pointer-events-none absolute left-1/2 top-2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs text-white/85 ring-1 ring-white/10">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-amber-300" />
                  <span>
                    Le toca a <b className="text-white">{nombreDelTurno}</b> {e.turnoDesde ? haceCuanto(e.turnoDesde) : ''}. La partida se queda guardada.
                  </span>
                </div>
              )}

              {enCurso && e?.tablas === el && (
                <div className="absolute left-1/2 top-2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/75 py-1.5 pl-3 pr-1.5 text-sm text-white shadow-xl ring-1 ring-amber-300/40">
                  <Handshake className="h-4 w-4 text-amber-300" />
                  <span>
                    <b>{suNombre}</b> te ofrece tablas
                  </span>
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={() => void hacer({ accion: 'tablas' })}
                    className="rounded-full bg-amber-300 px-3 py-1 text-xs font-semibold text-black disabled:opacity-50"
                  >
                    Aceptar
                  </button>
                  <button type="button" disabled={enviando} onClick={() => void hacer({ accion: 'rechazarTablas' })} className="rounded-full bg-white/10 px-3 py-1 text-xs disabled:opacity-50">
                    Seguir
                  </button>
                </div>
              )}

              <AnimatePresence>
                {verReglas && (
                  <motion.div
                    initial={{ x: 40, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    exit={{ x: 40, opacity: 0 }}
                    className="absolute bottom-3 right-3 top-3 z-40 w-[min(520px,60%)] overflow-y-auto overscroll-contain rounded-2xl bg-[#14100C]/95 p-5 pr-11 text-sm leading-relaxed text-white/80 shadow-2xl ring-1 ring-white/10 [&_b]:text-white [&_p+p]:mt-2"
                  >
                    <button
                      type="button"
                      onClick={() => setVerReglas(false)}
                      className="absolute right-2.5 top-2.5 grid h-8 w-8 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
                      aria-label="Cerrar las reglas"
                    >
                      <X className="h-4 w-4" />
                    </button>
                    {reglas}
                  </motion.div>
                )}
              </AnimatePresence>

          <AnimatePresence>
                {hayFinal && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-30 grid place-items-center bg-black/70 p-3">
                    {(yoGano || subo) && <Celebracion tipo={aspecto.mio.celebracion} />}
                    <motion.div
                      initial={{ scale: 0.85, y: 20 }}
                      animate={{ scale: 1, y: 0 }}
                      transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                      className="relative z-40 flex max-h-full w-full max-w-md flex-col items-center gap-3 overflow-y-auto rounded-2xl border border-white/10 bg-[#101814]/95 px-5 py-6 text-center shadow-2xl sm:px-8"
                    >
                      {cabezaFinal}
                      {premio && (
                        <div className="flex w-full flex-col gap-2">
                          {experiencia}
                          {subida}
                          {novedades}
                        </div>
                      )}
                      {maquina && <SelectorDeDificultad valor={dificultad} onCambiar={elegirDificultad} compacto />}
                      {botonesFinal}
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          }
        >
          {!e ? (
            <div className="grid flex-1 place-items-center text-sm text-white/70">
              <motion.span animate={{ opacity: [0.4, 1, 0.4] }} transition={{ repeat: Infinity, duration: 1.6 }}>
                Sentándose a la mesa…
              </motion.span>
            </div>
          ) : !e.partida ? (
            <div className="flex flex-1 items-center justify-center gap-10 py-4" style={{ minHeight: alto }}>
              <div className="flex flex-col items-center gap-5 text-center">
                <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 16 }}>
                  {portada}
                </motion.div>
                <p className="max-w-sm px-2 text-sm text-white/80">{textoPortada}</p>
                {maquina && <SelectorDeDificultad valor={dificultad} onCambiar={elegirDificultad} />}
                {botonEmpezar}
              </div>
              {e.sala && <SalaDeEspera e={e} hacer={hacer} enviando={enviando} />}
            </div>
          ) : (
            // Lo de cada juego se estira a todo el alto (sus filas se reparten con justify-between)
            <div className="flex flex-1 flex-col [&>*]:flex-1" style={{ minHeight: alto }}>
              {children(e.partida)}
            </div>
          )}
        </EscenarioDeEscritorio>
      </div>
    </AspectoDeMesa>
  )
}

/**
 * El letrero de cada jugador en la mesa: su avatar con el marco y el nivel, el nombre y si le toca (la máquina, «Pensando…»). En las mesas de dos
 * basta `soyYo`; en las de más, `sitio` dice de quién es.
 */
export function EtiquetaJugador({ nombre, extra, leToca, soyYo, sitio, compacta }: { nombre: string; extra?: ReactNode; leToca: boolean; soyYo?: boolean; sitio?: number; compacta?: boolean }) {
  const a = useAspecto()
  const i = sitio ?? (soyYo ? a.yo : undefined)
  const equipo = i !== undefined && a.sitios?.[i] ? a.sitios[i] : soyYo ? a.mio : a.suyo
  const esLaMaquina = i !== undefined && a.maquinas ? Boolean(a.maquinas[i]) : !soyYo && Boolean(a.maquinas?.some((m, k) => m && k !== a.yo))
  const nivel = esLaMaquina ? undefined : i !== undefined && a.nivelesSitios ? a.nivelesSitios[i] : soyYo ? a.niveles[0] : a.niveles[1]
  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-white/80 ${compacta ? 'text-[11px]' : 'text-xs'}`}>
      <Avatar equipo={equipo} nombre={nombre} tam={compacta ? 22 : 26} nivel={nivel} />
      <span className="font-semibold text-white">{nombre}</span>
      {extra && <span className="tabular-nums">· {extra}</span>}
      <AnimatePresence>
        {leToca && (
          // El latido va dentro (con `repeat: Infinity` en lo que sale, la salida no acaba y se queda invisible en la mesa)
          <motion.span
            key="toca"
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.5, opacity: 0, transition: { duration: 0.15 } }}
            className="inline-block"
          >
            <motion.span
              animate={{ scale: [1, 1.08, 1] }}
              transition={{ repeat: Infinity, duration: 1.4 }}
              className={`block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-black ${esLaMaquina ? 'bg-emerald-300/90 shadow-[0_0_12px_rgba(110,231,183,.5)]' : 'bg-amber-300/90 shadow-[0_0_12px_rgba(252,211,77,.5)]'}`}
            >
              {soyYo ? 'Te toca' : esLaMaquina ? 'Pensando…' : 'Le toca'}
            </motion.span>
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Las tres dificultades de la máquina, con la experiencia que da cada una */
function SelectorDeDificultad({ valor, onCambiar, compacto }: { valor: Dificultad; onCambiar: (d: Dificultad) => void; compacto?: boolean }) {
  return (
    <div className={`grid w-full grid-cols-3 gap-1.5 ${compacto ? 'max-w-sm' : 'max-w-md sm:gap-2'}`} role="radiogroup" aria-label="Dificultad de la máquina">
      {DIFICULTADES.map((d, i) => {
        const si = d.id === valor
        return (
          <button
            key={d.id}
            type="button"
            role="radio"
            aria-checked={si}
            onClick={() => onCambiar(d.id)}
            className={`flex flex-col items-center gap-0.5 rounded-xl border px-2 text-center transition ${compacto ? 'py-1.5' : 'py-2.5'} ${si ? 'border-emerald-300/80 bg-emerald-300/15 text-white shadow-[0_0_18px_rgba(110,231,183,.25)]' : 'border-white/15 bg-black/20 text-white/70 hover:text-white'}`}
          >
            <span className="flex items-center gap-1 text-sm font-semibold">
              <Bot className="h-3.5 w-3.5" />
              {d.nombre}
              <span className="text-[10px] tracking-tighter text-emerald-300">{'●'.repeat(i + 1)}</span>
            </span>
            {!compacto && <span className="text-[10.5px] leading-tight text-white/60">{d.texto}</span>}
            <span className="text-[10px] font-medium text-amber-200/90">{compacto ? `${Math.round(d.xp * 100)} % de XP` : `${Math.round(d.xp * 100)} % de la experiencia`}</span>
          </button>
        )
      })}
    </div>
  )
}

/** ¡Subes de nivel! (y de rango, si toca) */
function SubidaDeNivel({ antes, despues }: { antes: number; despues: number }) {
  const rango = rangoDelNivel(despues)
  const nuevoRango = rango !== rangoDelNivel(antes)
  return (
    <motion.div
      initial={{ scale: 0.4, opacity: 0, rotate: -6 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ delay: 0.75, type: 'spring', stiffness: 240, damping: 12 }}
      className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#F26212] via-[#F59E0B] to-[#FACC15] px-4 py-3 text-center text-black shadow-[0_0_40px_rgba(245,158,11,.45)]"
    >
      <motion.span
        aria-hidden
        className="absolute inset-y-0 w-1/3"
        style={{ background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.45), rgba(255,255,255,0))' }}
        initial={{ x: '-150%' }}
        animate={{ x: '400%' }}
        transition={{ delay: 1.1, duration: 1.1, ease: 'easeInOut' }}
      />
      <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-black/70">¡Subes de nivel!</div>
      <div className="flex items-center justify-center gap-2 text-3xl font-black tabular-nums">
        <span className="text-black/40">{antes}</span>
        <span className="text-xl">→</span>
        <motion.span initial={{ scale: 2 }} animate={{ scale: 1 }} transition={{ delay: 1.05, type: 'spring', stiffness: 300, damping: 10 }}>
          {despues}
        </motion.span>
      </div>
      <div className="text-xs font-semibold">{nuevoRango ? `Ahora eres ${rango}` : rango}</div>
    </motion.div>
  )
}

const botonSala = 'grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/10 text-white/80 hover:bg-white/20 hover:text-white disabled:opacity-40'

/**
 * LA SALA DE ESPERA de una mesa montada (antes de empezar o tras «Cambiar la mesa»): quién está sentado, las plazas libres, las máquinas, a quién
 * invitar y si la puede ver cualquiera (abierta) o solo los invitados. Cualquiera de los sentados la puede cambiar; con una partida en curso, no.
 */
function SalaDeEspera<V>({ e, hacer, enviando, compacta }: { e: EstadoDeMesa<V>; hacer: Mesa<V>['hacer']; enviando: boolean; compacta?: boolean }) {
  const [verInvitar, setVerInvitar] = useState(false)
  const [dificultad, setDificultad] = useState<Dificultad>('normal')
  const [levantarse, setLevantarse] = useState(false)
  const sala = e.sala
  if (!sala) return null
  const sitios = e.sitios
  const libres = Math.max(0, sala.plazas - sitios.length)
  const cambia = sala.cambiable && !enviando
  const sentadas = new Set(sitios.map((x) => x.persona).filter((x) => x !== null))
  const paraInvitar = sala.gente.filter((g) => !sentadas.has(g.n))
  const anfitrion = sala.anfitrion === null ? null : (sitios.find((x) => x.persona === sala.anfitrion)?.nombre ?? sala.gente.find((g) => g.n === sala.anfitrion)?.nombre ?? null)
  const minPlazas = Math.max(sala.min, sitios.length)
  const cambiar = (cuerpo: Record<string, unknown>) => void hacer({ accion: 'sala', ...cuerpo })
  const texto = compacta ? 'text-[11px]' : 'text-xs'
  return (
    <motion.div
      initial={{ x: 20, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      className={`flex shrink-0 flex-col gap-2.5 rounded-2xl bg-black/40 text-left text-white ring-1 ring-white/10 ${compacta ? 'w-full p-2.5' : 'w-[360px] p-4'}`}
    >
      <div className="flex items-center gap-2">
        <Users className="h-4 w-4 text-[#FF8A3D]" />
        <div className="min-w-0 flex-1">
          <div className={`font-semibold ${compacta ? 'text-xs' : 'text-sm'}`}>
            Sala · {sitios.length} de {sala.plazas}
          </div>
          {anfitrion && <div className={`${texto} text-white/50`}>La ha montado {anfitrion}</div>}
        </div>
        <button
          type="button"
          disabled={enviando}
          onClick={() => cambiar({ que: 'abierta', si: !sala.abierta })}
          className={`flex items-center gap-1 rounded-full px-2.5 py-1 ${texto} font-semibold ring-1 transition-colors disabled:opacity-50 ${sala.abierta ? 'bg-emerald-400/15 text-emerald-300 ring-emerald-300/40' : 'bg-white/5 text-white/70 ring-white/15'}`}
          title={sala.abierta ? 'Cualquiera de la sala la ve y se puede sentar. Pulsa para que sea solo con invitación' : 'Solo la ven los invitados. Pulsa para abrirla a todos'}
        >
          {sala.abierta ? <Globe className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          {sala.abierta ? 'Abierta' : 'Solo invitados'}
        </button>
      </div>

      <div className="flex flex-col gap-1.5">
        {sitios.map((x, i) => (
          <div key={`s${i}`} className={`flex items-center gap-2 rounded-xl px-2 py-1.5 ${i === e.yo ? 'bg-[#F26212]/15 ring-1 ring-[#F26212]/35' : 'bg-white/5'}`}>
            <Avatar equipo={e.aspecto[i] ?? EQUIPO_INICIAL} nombre={x.nombre} tam={compacta ? 22 : 26} nivel={x.maquina ? undefined : e.niveles[i]} />
            <div className="min-w-0 flex-1">
              <div className={`truncate font-medium ${compacta ? 'text-xs' : 'text-sm'}`}>
                {x.nombre}
                {i === e.yo && <span className="ml-1 text-white/50">(tú)</span>}
              </div>
              <div className={`${texto} text-white/50`}>
                {x.maquina ? (
                  <span className="text-emerald-300/90">Máquina · {dificultadDe(x.maquina).nombre}</span>
                ) : x.aqui ? (
                  <span className="text-emerald-300/90">● En la mesa</span>
                ) : x.en ? (
                  `Está ${lugarDe(x.en)}`
                ) : (
                  'No está ahora (le llegará el aviso)'
                )}
              </div>
            </div>
            {x.maquina && (
              <button type="button" disabled={!cambia} onClick={() => cambiar({ que: 'maquina', quitar: i })} className={botonSala} title="Quitar la máquina" aria-label="Quitar la máquina">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
        {Array.from({ length: libres }, (_, k) => (
          <div key={`l${k}`} className="flex items-center gap-2 rounded-xl border border-dashed border-white/20 px-2 py-1.5">
            <span className={`grid shrink-0 place-items-center rounded-full bg-white/5 text-white/40 ${compacta ? 'h-[22px] w-[22px]' : 'h-[26px] w-[26px]'}`}>
              <Plus className="h-3.5 w-3.5" />
            </span>
            <span className={`flex-1 ${texto} text-white/55`}>Sitio libre</span>
            <button
              type="button"
              disabled={!cambia}
              onClick={() => cambiar({ que: 'maquina', dificultad })}
              className={`flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 ${texto} text-white/85 hover:bg-white/20 disabled:opacity-40`}
            >
              <Bot className="h-3.5 w-3.5" /> Máquina
            </button>
            <button type="button" onClick={() => setVerInvitar(true)} className={`flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 ${texto} text-white/85 hover:bg-white/20`}>
              <UserPlus className="h-3.5 w-3.5" /> Invitar
            </button>
          </div>
        ))}
      </div>

      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 ${texto} text-white/70`}>
        <span className="flex items-center gap-1.5">
          Plazas
          <button type="button" disabled={!cambia || sala.plazas <= minPlazas} onClick={() => cambiar({ que: 'plazas', n: sala.plazas - 1 })} className={botonSala} aria-label="Una plaza menos">
            <Minus className="h-3.5 w-3.5" />
          </button>
          <b className="w-4 text-center tabular-nums text-white">{sala.plazas}</b>
          <button type="button" disabled={!cambia || sala.plazas >= sala.max} onClick={() => cambiar({ que: 'plazas', n: sala.plazas + 1 })} className={botonSala} aria-label="Una plaza más">
            <Plus className="h-3.5 w-3.5" />
          </button>
        </span>
        <span className="flex items-center gap-1">
          Máquinas
          {DIFICULTADES.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => setDificultad(d.id)}
              className={`rounded-md px-1.5 py-0.5 ${dificultad === d.id ? 'bg-white/20 font-semibold text-white' : 'text-white/55 hover:text-white'}`}
            >
              {d.nombre}
            </button>
          ))}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => setVerInvitar((v) => !v)}
          className={`flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 ${compacta ? 'text-xs' : 'text-sm'} font-medium hover:bg-white/15`}
        >
          <Mail className="h-4 w-4" /> Invitar a alguien
        </button>
        {verInvitar && (
          <div data-desliza className="flex max-h-48 flex-col gap-1 overflow-y-auto overscroll-contain">
            {paraInvitar.length === 0 && <div className={`${texto} px-1 text-white/50`}>No queda nadie más a quien invitar.</div>}
            {paraInvitar.map((g) => {
              const invitado = sala.invitados.includes(g.n)
              return (
                <div key={g.n} className="flex items-center gap-2 rounded-lg bg-white/5 px-2 py-1">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${g.en ? 'bg-emerald-400' : 'bg-white/25'}`} />
                  <span className={`min-w-0 flex-1 truncate ${texto}`}>
                    <b className="font-medium text-white">{g.nombre}</b>
                    <span className="text-white/45"> · {g.en ? lugarDe(g.en) : 'no está ahora'}</span>
                  </span>
                  <button
                    type="button"
                    disabled={enviando}
                    onClick={() => cambiar({ que: 'invitar', personas: [g.n] })}
                    className={`shrink-0 rounded-md px-2 py-0.5 ${texto} font-semibold disabled:opacity-50 ${invitado ? 'bg-emerald-400/15 text-emerald-300' : 'bg-[var(--ls-acc)] text-white hover:opacity-90'}`}
                    title={invitado ? 'Ya está invitado: se lo volvemos a recordar' : 'Le llega a la campana y la sala le sale arriba en Juegos'}
                  >
                    {invitado ? 'Invitado ✓' : 'Invitar'}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <button
        type="button"
        disabled={!cambia}
        onClick={() => {
          if (!levantarse) {
            setLevantarse(true)
            setTimeout(() => setLevantarse(false), 3000)
            return
          }
          cambiar({ que: 'levantarse' })
        }}
        className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 ${texto} disabled:opacity-40 ${levantarse ? 'bg-red-500 font-semibold text-white' : 'text-white/60 hover:text-white'}`}
      >
        <LogOut className="h-3.5 w-3.5" /> {levantarse ? (sitios.filter((x) => x.persona !== null).length <= 1 ? 'Seguro: eres el último, la sala se quita' : 'Seguro: dejar mi sitio') : 'Levantarme de la mesa'}
      </button>
    </motion.div>
  )
}

/** Quien entra en una sala en la que no está sentado: si es abierta o le han invitado, ve quién hay y se sienta; si no, el porqué */
function PuertaDeLaSala({ texto, unirse, onDentro }: { texto: string; unirse: Unirse | null; onDentro: () => void }) {
  const [info, setInfo] = useState<Unirse | null>(unirse)
  const [entrando, setEntrando] = useState(false)
  useEffect(() => setInfo(unirse), [unirse])
  // Lo que cambia mientras miras (acaba la partida, se libera un sitio): se pregunta a la sala cada 8 s
  const clave = unirse?.clave
  useEffect(() => {
    if (!clave) return
    const t = setInterval(async () => {
      const r = await fetch('/api/juegos', { cache: 'no-store' }).catch(() => null)
      const d = r?.ok ? ((await r.json().catch(() => null)) as { salas?: Unirse[] } | null) : null
      const x = d?.salas?.find((y) => y.clave === clave)
      if (x) setInfo(x)
    }, 8000)
    return () => clearInterval(t)
  }, [clave])
  if (!info) {
    return (
      <div className="mx-auto flex max-w-lg flex-col items-center gap-4 p-10 text-center text-[var(--ls-t3)]">
        <p>{texto}</p>
        <Link href="/dashboard/juegos" className="rounded-xl bg-[var(--ls-acc)] px-4 py-2 text-sm font-semibold text-white">
          Volver a la sala de juegos
        </Link>
      </div>
    )
  }
  const ficha = fichaDe(info.juego)
  const Icono = ICONO_DE_JUEGO[info.juego]
  const sentarme = async () => {
    setEntrando(true)
    const r = await fetch('/api/juegos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accion: 'unirse', clave: info.clave }) }).catch(() => null)
    const d = (await r?.json().catch(() => null)) as { error?: string } | null
    setEntrando(false)
    if (!r?.ok) {
      toast.error(d?.error ?? 'No se ha podido.')
      return
    }
    sonar('ficha')
    onDentro()
  }
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 p-6 pt-12 text-center">
      <span className="grid h-16 w-16 place-items-center rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] text-[var(--ls-acc)]">
        <Icono className="h-8 w-8" />
      </span>
      <div>
        <h1 className="text-xl font-semibold text-[var(--ls-t1)]">Sala de {ficha.nombre}</h1>
        <p className="text-sm text-[var(--ls-t3)]">
          {info.invitado ? `${info.anfitrion ?? 'Alguien'} te ha invitado` : info.anfitrion ? `La ha montado ${info.anfitrion}` : 'Sala abierta'}
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-1.5">
        {info.nombres.map((x, i) => (
          <span key={i} className="rounded-full border border-[var(--ls-linea)] bg-[var(--ls-sup2)] px-3 py-1 text-sm text-[var(--ls-t2)]">
            {x}
          </span>
        ))}
        {Array.from({ length: info.libres }, (_, k) => (
          <span key={`l${k}`} className="rounded-full border border-dashed border-[var(--ls-linea)] px-3 py-1 text-sm text-[var(--ls-t4)]">
            libre
          </span>
        ))}
      </div>
      <p className="text-sm text-[var(--ls-t3)]">
        {info.enCurso
          ? 'Están jugando una partida: en cuanto acabe te puedes sentar.'
          : info.libres > 0
            ? `${info.libres} sitio${info.libres > 1 ? 's' : ''} libre${info.libres > 1 ? 's' : ''}.`
            : 'Está llena: si hay una máquina, te sientas en su lugar.'}
      </p>
      <div className="flex gap-2">
        <Link href="/dashboard/juegos" className="rounded-xl border border-[var(--ls-linea)] px-4 py-2 text-sm text-[var(--ls-t2)] hover:text-[var(--ls-t1)]">
          Volver
        </Link>
        <button
          type="button"
          disabled={entrando || info.enCurso}
          onClick={() => void sentarme()}
          className="flex items-center gap-1.5 rounded-xl bg-[var(--ls-acc)] px-5 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
        >
          <UserPlus className="h-4 w-4" /> Sentarme
        </button>
      </div>
    </div>
  )
}

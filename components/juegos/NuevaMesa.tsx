'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { Bot, Globe, Lock, Mail, Minus, Plus, UserRound, X } from 'lucide-react'
import { asientosDe, DIFICULTADES, JUEGOS, type Dificultad, type JuegoId } from '@/lib/juegos/catalogo'
import { rutaDeLaMesa } from '@/lib/juegos/claves'
import type { EstadoDeLaSala } from '@/lib/juegos/mesa-servidor'
import { Avatar } from './aspecto'
import { ICONO_DE_JUEGO } from './MarcoDeJuego'

/**
 * MONTAR UNA SALA (14 dic 2026; salas con plazas e invitaciones desde el 16 dic): el juego, quién se sienta ya (tú siempre y, como antes, las
 * personas que elijas con «Sentar»), a quién se invita (le llega el aviso y se sienta él cuando quiera), cuántas plazas tiene, si es abierta
 * (la ve cualquiera de la sala y se puede sentar) o solo con invitación, y las máquinas. Cada juego admite los que admite (catalogo.ts ·
 * asientos). Al montarla se entra: si aún faltan para el mínimo, se espera en la sala a que se unan.
 */
type Hueco = { persona: number } | { maquina: Dificultad }

export function NuevaMesa({ s, juego: inicial, abierta, cerrar, pedir }: { s: EstadoDeLaSala; juego: JuegoId | null; abierta: boolean; cerrar: () => void; pedir: (c: Record<string, unknown>) => Promise<(EstadoDeLaSala & { mesaNueva?: string }) | null> }) {
  const router = useRouter()
  const [juego, setJuego] = useState<JuegoId>(inicial ?? 'pumba')
  const [personas, setPersonas] = useState<number[]>([])
  const [invitados, setInvitados] = useState<number[]>([])
  const [plazasElegidas, setPlazas] = useState<number | null>(null)
  const [abiertaATodos, setAbiertaATodos] = useState(true)
  const [maquinas, setMaquinas] = useState(0)
  const [dificultad, setDificultad] = useState<Dificultad>('normal')
  const [montando, setMontando] = useState(false)
  useEffect(() => {
    if (abierta && inicial) setJuego(inicial)
  }, [abierta, inicial])

  const { min, max } = asientosDe(juego)
  const total = 1 + personas.length + maquinas
  // Las plazas: al menos las del mínimo, los sentados y los invitados; por defecto, cuatro (o las que admita el juego)
  const minPlazas = Math.min(max, Math.max(min, total, total + invitados.length))
  const plazas = Math.min(max, Math.max(minPlazas, plazasElegidas ?? Math.min(max, 4)))
  // Al cambiar a un juego con menos sitios, se quitan primero máquinas y luego los últimos elegidos
  useEffect(() => {
    if (total <= max) return
    let sobran = total - max
    const quitarMaquinas = Math.min(maquinas, sobran)
    sobran -= quitarMaquinas
    if (quitarMaquinas) setMaquinas((m) => m - quitarMaquinas)
    if (sobran > 0) setPersonas((p) => p.slice(0, Math.max(0, p.length - sobran)))
  }, [juego, total, max, maquinas])
  // Con el juego cambia lo que cabe: las plazas vuelven a las de por defecto
  useEffect(() => setPlazas(null), [juego])

  const otras = s.personas.filter((p) => p.n !== s.yo && p.activo)
  const nombreDelJuego = JUEGOS.find((j) => j.id === juego)?.nombre
  /** Sentar ya a alguien (como antes): deja de estar invitado */
  const sentar = (n: number) => {
    if (personas.includes(n)) return setPersonas((p) => p.filter((x) => x !== n))
    if (total >= max) return void toast.error(`${nombreDelJuego} es como mucho de ${max}.`)
    setInvitados((v) => v.filter((x) => x !== n))
    setPersonas((p) => [...p, n])
  }
  /** Invitar: le llega el aviso y se sienta él (hace falta una plaza libre para cada invitado) */
  const invitar = (n: number) => {
    if (invitados.includes(n)) return setInvitados((v) => v.filter((x) => x !== n))
    if (total + invitados.length >= max) return void toast.error(`No quedan plazas: ${nombreDelJuego} es como mucho de ${max}.`)
    setPersonas((p) => p.filter((x) => x !== n))
    setInvitados((v) => [...v, n])
  }

  const montar = async () => {
    const sitios: Hueco[] = [{ persona: s.yo }, ...personas.map((persona) => ({ persona })), ...Array.from({ length: maquinas }, () => ({ maquina: dificultad }))]
    setMontando(true)
    try {
      const d = await pedir({ accion: 'crearMesa', juego, sitios, plazas, abierta: abiertaATodos, invitar: invitados })
      if (d?.mesaNueva) {
        cerrar()
        router.push(rutaDeLaMesa(d.mesaNueva))
      }
    } finally {
      setMontando(false)
    }
  }

  return (
    <AnimatePresence>
      {abierta && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[80] grid place-items-center bg-black/65 p-3" onClick={cerrar}>
          <motion.div
            initial={{ y: 24, scale: 0.96 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 24, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 320, damping: 26 }}
            onClick={(ev) => ev.stopPropagation()}
            className="relative flex max-h-[92vh] w-full max-w-[560px] flex-col gap-4 overflow-y-auto overscroll-contain rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-4 shadow-2xl sm:p-5"
          >
            <button type="button" onClick={cerrar} className="absolute right-3 top-3 grid h-8 w-8 place-items-center rounded-full text-[var(--ls-t3)] hover:bg-[var(--ls-sup2)] hover:text-[var(--ls-t1)]" aria-label="Cerrar">
              <X className="h-4 w-4" />
            </button>
            <div>
              <div className="text-base font-semibold text-[var(--ls-t1)]">Nueva sala</div>
              <div className="text-xs text-[var(--ls-t3)]">Elige el juego, sienta o invita a quien quieras y deja plazas libres para que se una más gente. Si no llegáis, rellena con la máquina.</div>
            </div>

            {/* El juego */}
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
              {JUEGOS.map((j) => {
                const Icono = ICONO_DE_JUEGO[j.id]
                const a = asientosDe(j.id)
                const si = j.id === juego
                return (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => setJuego(j.id)}
                    className={`flex flex-col items-center gap-0.5 rounded-xl border px-1 py-2 text-center transition ${si ? 'border-[var(--ls-acc)] bg-[var(--ls-acc)]/10 text-[var(--ls-t1)]' : 'border-[var(--ls-linea)] text-[var(--ls-t2)] hover:text-[var(--ls-t1)]'}`}
                  >
                    <Icono className={`h-4 w-4 ${si ? 'text-[var(--ls-acc)]' : ''}`} />
                    <span className="w-full truncate text-[11px] font-semibold">{j.nombre}</span>
                    <span className="text-[10px] text-[var(--ls-t4)]">{a.min === a.max ? `${a.max}` : `${a.min}–${a.max}`}</span>
                  </button>
                )
              })}
            </div>

            {/* Quién */}
            <div>
              <div className="mb-1.5 flex items-baseline justify-between text-xs">
                <span className="font-semibold text-[var(--ls-t2)]">Quién juega</span>
                <span className="tabular-nums text-[var(--ls-t3)]">
                  {total} sentado{total > 1 ? 's' : ''}
                  {invitados.length ? ` · ${invitados.length} invitado${invitados.length > 1 ? 's' : ''}` : ''}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-2 rounded-xl border border-[var(--ls-acc)] bg-[var(--ls-acc)]/10 px-2 py-1.5 text-xs font-semibold text-[var(--ls-t1)]">
                  <Avatar equipo={s.equipo[s.yo]} nombre={s.nombres[s.yo]} tam={22} /> {s.nombres[s.yo]} (tú)
                </div>
                {otras.map((p) => {
                  const sentado = personas.includes(p.n)
                  const invitado = invitados.includes(p.n)
                  return (
                    <div
                      key={p.n}
                      className={`flex items-center gap-2 rounded-xl border px-2 py-1 text-xs transition ${sentado || invitado ? 'border-[var(--ls-acc)]/60 bg-[var(--ls-acc)]/5' : 'border-[var(--ls-linea)]'}`}
                    >
                      {s.equipo[p.n] ? <Avatar equipo={s.equipo[p.n]} nombre={p.nombre} tam={22} /> : <UserRound className="h-4 w-4" />}
                      <span className="min-w-0 flex-1 truncate font-medium text-[var(--ls-t1)]">
                        {p.nombre}
                        {p.en && <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 align-middle" title="Está en la sala" />}
                      </span>
                      <button
                        type="button"
                        onClick={() => sentar(p.n)}
                        className={`rounded-lg border px-2 py-1 text-[11px] font-semibold ${sentado ? 'border-[var(--ls-acc)] bg-[var(--ls-acc)] text-white' : 'border-[var(--ls-linea)] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]'}`}
                        title="Se sienta ya, sin esperar a que entre (le llega el aviso cuando le toque)"
                      >
                        {sentado ? 'Sentado ✓' : 'Sentar'}
                      </button>
                      <button
                        type="button"
                        onClick={() => invitar(p.n)}
                        className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${invitado ? 'border-amber-400 bg-amber-300 text-black' : 'border-[var(--ls-linea)] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]'}`}
                        title="Le llega la invitación y se sienta él cuando quiera"
                      >
                        <Mail className="h-3 w-3" /> {invitado ? 'Invitado ✓' : 'Invitar'}
                      </button>
                    </div>
                  )
                })}
                {otras.length === 0 && <span className="px-1 py-1 text-xs text-[var(--ls-t4)]">Aún no hay nadie más en la sala.</span>}
              </div>
            </div>

            {/* Plazas y quién la ve */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-2.5">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--ls-t2)]">Plazas</span>
                <button
                  type="button"
                  disabled={plazas <= minPlazas}
                  onClick={() => setPlazas(plazas - 1)}
                  className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--ls-linea)] disabled:opacity-40"
                  aria-label="Una plaza menos"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-5 text-center text-sm font-semibold tabular-nums text-[var(--ls-t1)]">{plazas}</span>
                <button type="button" disabled={plazas >= max} onClick={() => setPlazas(plazas + 1)} className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--ls-linea)] disabled:opacity-40" aria-label="Una plaza más">
                  <Plus className="h-3.5 w-3.5" />
                </button>
                <span className="text-[11px] text-[var(--ls-t4)]">{plazas - total > 0 ? `${plazas - total} libre${plazas - total > 1 ? 's' : ''}` : 'llena'}</span>
              </div>
              <div className="ml-auto flex overflow-hidden rounded-lg border border-[var(--ls-linea)] text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setAbiertaATodos(true)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 ${abiertaATodos ? 'bg-emerald-400/20 text-emerald-600 dark:text-emerald-300' : 'text-[var(--ls-t3)]'}`}
                  title="Cualquiera de la sala la ve en Juegos y se puede sentar"
                >
                  <Globe className="h-3.5 w-3.5" /> Abierta
                </button>
                <button
                  type="button"
                  onClick={() => setAbiertaATodos(false)}
                  className={`flex items-center gap-1 px-2.5 py-1.5 ${!abiertaATodos ? 'bg-[var(--ls-acc)]/15 text-[var(--ls-t1)]' : 'text-[var(--ls-t3)]'}`}
                  title="Solo la ven y se sientan los invitados"
                >
                  <Lock className="h-3.5 w-3.5" /> Solo invitados
                </button>
              </div>
            </div>

            {/* La máquina */}
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] p-2.5">
              <Bot className="h-4 w-4 text-emerald-500" />
              <span className="text-xs font-semibold text-[var(--ls-t2)]">Máquinas</span>
              <div className="flex items-center gap-1">
                <button type="button" disabled={maquinas === 0} onClick={() => setMaquinas((m) => m - 1)} className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--ls-linea)] disabled:opacity-40" aria-label="Una máquina menos">
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-5 text-center text-sm font-semibold tabular-nums text-[var(--ls-t1)]">{maquinas}</span>
                <button
                  type="button"
                  disabled={total + invitados.length >= max}
                  onClick={() => setMaquinas((m) => m + 1)}
                  className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--ls-linea)] disabled:opacity-40"
                  aria-label="Una máquina más"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              {maquinas > 0 && (
                <div className="ml-auto flex gap-1">
                  {DIFICULTADES.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDificultad(d.id)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium ${d.id === dificultad ? 'border-emerald-400 bg-emerald-400/15 text-[var(--ls-t1)]' : 'border-[var(--ls-linea)] text-[var(--ls-t3)]'}`}
                    >
                      {d.nombre}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <p className="-mt-2 text-[11px] leading-snug text-[var(--ls-t4)]">
              {personas.length === 0 && invitados.length === 0 && !abiertaATodos
                ? 'Tú solo con máquinas: es practicar (no cuenta para la clasificación y da menos experiencia).'
                : 'Con dos personas o más cuenta para la clasificación. Las máquinas ni suman ni restan puntos. Dentro de la sala puedes invitar a más, poner o quitar máquinas y cambiar las plazas.'}
            </p>

            <button
              type="button"
              disabled={montando || total > max}
              onClick={() => void montar()}
              className="rounded-xl bg-[var(--ls-acc)] px-5 py-2.5 text-sm font-semibold text-white shadow-lg hover:opacity-90 disabled:opacity-50"
            >
              {montando ? 'Montando…' : total < min ? `Montar la sala y esperar (faltan ${min - total} para empezar)` : 'Montar la sala y entrar'}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

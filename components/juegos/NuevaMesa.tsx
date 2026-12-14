'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion } from 'framer-motion'
import { toast } from 'sonner'
import { Bot, Minus, Plus, UserRound, X } from 'lucide-react'
import { asientosDe, DIFICULTADES, JUEGOS, type Dificultad, type JuegoId } from '@/lib/juegos/catalogo'
import { rutaDeLaMesa } from '@/lib/juegos/claves'
import type { EstadoDeLaSala } from '@/lib/juegos/mesa-servidor'
import { Avatar } from './aspecto'
import { ICONO_DE_JUEGO } from './MarcoDeJuego'

/**
 * MONTAR UNA MESA (14 dic 2026): el juego, quién se sienta (tú siempre, y las personas de la sala que elijas) y, si sobran sitios, la máquina.
 * Cada juego admite los que admite (catalogo.ts · asientos): la brisca, el ajedrez y las damas, dos; el resto, más. Al montarla se entra.
 */
type Hueco = { persona: number } | { maquina: Dificultad }

export function NuevaMesa({ s, juego: inicial, abierta, cerrar, pedir }: { s: EstadoDeLaSala; juego: JuegoId | null; abierta: boolean; cerrar: () => void; pedir: (c: Record<string, unknown>) => Promise<(EstadoDeLaSala & { mesaNueva?: string }) | null> }) {
  const router = useRouter()
  const [juego, setJuego] = useState<JuegoId>(inicial ?? 'pumba')
  const [personas, setPersonas] = useState<number[]>([])
  const [maquinas, setMaquinas] = useState(0)
  const [dificultad, setDificultad] = useState<Dificultad>('normal')
  const [montando, setMontando] = useState(false)
  useEffect(() => {
    if (abierta && inicial) setJuego(inicial)
  }, [abierta, inicial])

  const { min, max } = asientosDe(juego)
  const total = 1 + personas.length + maquinas
  // Al cambiar a un juego con menos sitios, se quitan primero máquinas y luego los últimos elegidos
  useEffect(() => {
    if (total <= max) return
    let sobran = total - max
    const quitarMaquinas = Math.min(maquinas, sobran)
    sobran -= quitarMaquinas
    if (quitarMaquinas) setMaquinas((m) => m - quitarMaquinas)
    if (sobran > 0) setPersonas((p) => p.slice(0, Math.max(0, p.length - sobran)))
  }, [juego, total, max, maquinas])

  const otras = s.personas.filter((p) => p.n !== s.yo && p.activo)
  const alternar = (n: number) =>
    setPersonas((p) => {
      if (p.includes(n)) return p.filter((x) => x !== n)
      if (1 + p.length + maquinas >= max) {
        toast.error(`${JUEGOS.find((j) => j.id === juego)?.nombre} es como mucho de ${max}.`)
        return p
      }
      return [...p, n]
    })

  const montar = async () => {
    const sitios: Hueco[] = [{ persona: s.yo }, ...personas.map((persona) => ({ persona })), ...Array.from({ length: maquinas }, () => ({ maquina: dificultad }))]
    setMontando(true)
    try {
      const d = await pedir({ accion: 'crearMesa', juego, sitios })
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
              <div className="text-base font-semibold text-[var(--ls-t1)]">Nueva mesa</div>
              <div className="text-xs text-[var(--ls-t3)]">Elige el juego y quién se sienta. Si no llegáis, rellena con la máquina.</div>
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
                <span className="font-semibold text-[var(--ls-t2)]">Quién se sienta</span>
                <span className={`tabular-nums ${total < min || total > max ? 'text-red-500' : 'text-[var(--ls-t3)]'}`}>
                  {total} de {min === max ? max : `${min}–${max}`}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <span className="flex items-center gap-1.5 rounded-full border border-[var(--ls-acc)] bg-[var(--ls-acc)]/10 py-1 pl-1 pr-3 text-xs font-semibold text-[var(--ls-t1)]">
                  <Avatar equipo={s.equipo[s.yo]} nombre={s.nombres[s.yo]} tam={22} /> {s.nombres[s.yo]} (tú)
                </span>
                {otras.map((p) => {
                  const si = personas.includes(p.n)
                  return (
                    <button
                      key={p.n}
                      type="button"
                      onClick={() => alternar(p.n)}
                      className={`flex items-center gap-1.5 rounded-full border py-1 pl-1 pr-3 text-xs font-medium transition ${si ? 'border-[var(--ls-acc)] bg-[var(--ls-acc)]/10 text-[var(--ls-t1)]' : 'border-[var(--ls-linea)] text-[var(--ls-t3)] hover:text-[var(--ls-t1)]'}`}
                    >
                      {s.equipo[p.n] ? <Avatar equipo={s.equipo[p.n]} nombre={p.nombre} tam={22} /> : <UserRound className="h-4 w-4" />}
                      {p.nombre}
                      {p.en && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" title="Está en la sala" />}
                    </button>
                  )
                })}
                {otras.length === 0 && <span className="px-1 py-1 text-xs text-[var(--ls-t4)]">Aún no hay nadie más en la sala.</span>}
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
                <button type="button" disabled={total >= max} onClick={() => setMaquinas((m) => m + 1)} className="grid h-7 w-7 place-items-center rounded-lg border border-[var(--ls-linea)] disabled:opacity-40" aria-label="Una máquina más">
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
              {personas.length === 0
                ? 'Tú solo con máquinas: es practicar (no cuenta para la clasificación y da menos experiencia).'
                : 'Con dos personas o más cuenta para la clasificación. Las máquinas ni suman ni restan puntos.'}
            </p>

            <button
              type="button"
              disabled={montando || total < min || total > max}
              onClick={() => void montar()}
              className="rounded-xl bg-[var(--ls-acc)] px-5 py-2.5 text-sm font-semibold text-white shadow-lg hover:opacity-90 disabled:opacity-50"
            >
              {montando ? 'Montando…' : total < min ? `Faltan ${min - total} para jugar` : 'Montar la mesa y entrar'}
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

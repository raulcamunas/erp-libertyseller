'use client'

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { AnimatePresence, animate, motion } from 'framer-motion'
import { SmilePlus } from 'lucide-react'
import { REACCIONES } from '@/lib/juegos/catalogo'
import type { Jugador } from '@/lib/juegos/comun'
import { miles } from '@/lib/juegos/poker'
import type { Reaccion } from '@/lib/juegos/mesa-servidor'
import { sonar } from './sonidos'

const usarLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect

/** El ancho de una caja, que cambia con la pantalla: para que los tableros y las cartas quepan en el móvil */
export function useAncho(ref: RefObject<HTMLElement | null>, inicial = 720): number {
  const [ancho, setAncho] = useState(inicial)
  usarLayout(() => {
    const el = ref.current
    if (!el) return
    setAncho(el.clientWidth)
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref])
  return ancho
}

/** Una cifra que sube o baja hasta su valor (las fichas, los puntos) */
export function NumeroAnimado({ valor, formato = miles, className }: { valor: number; formato?: (n: number) => string; className?: string }) {
  const [mostrado, setMostrado] = useState(valor)
  const antes = useRef(valor)
  useEffect(() => {
    const desde = antes.current
    antes.current = valor
    if (desde === valor) return
    const c = animate(desde, valor, { duration: Math.min(1.2, 0.35 + Math.abs(valor - desde) / 4000), ease: 'easeOut', onUpdate: setMostrado })
    return () => c.stop()
  }, [valor])
  return <span className={className}>{formato(mostrado)}</span>
}

const COLORES = ['#F26212', '#FF8A3D', '#FACC15', '#FFFFFF', '#34D399', '#60A5FA', '#F472B6']

/** Confeti al ganar */
export function Confeti({ piezas = 90 }: { piezas?: number }) {
  const ps = useMemo(
    () =>
      Array.from({ length: piezas }, (_, i) => ({
        i,
        x: Math.random() * 100,
        deriva: (Math.random() - 0.5) * 140,
        giro: (Math.random() - 0.5) * 900,
        retraso: Math.random() * 0.6,
        dura: 2.2 + Math.random() * 1.6,
        w: 6 + Math.random() * 6,
        h: 8 + Math.random() * 10,
        color: COLORES[i % COLORES.length],
        redondo: Math.random() < 0.25,
      })),
    [piezas],
  )
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden>
      {ps.map((p) => (
        <motion.span
          key={p.i}
          className="absolute top-0 block"
          style={{ left: `${p.x}%`, width: p.w, height: p.redondo ? p.w : p.h, background: p.color, borderRadius: p.redondo ? 999 : 2 }}
          initial={{ y: -30, x: 0, rotate: 0, opacity: 1 }}
          animate={{ y: 900, x: p.deriva, rotate: p.giro, opacity: [1, 1, 0] }}
          transition={{ duration: p.dura, delay: p.retraso, ease: 'easeIn' }}
        />
      ))}
    </div>
  )
}

const textoDe = (id: string) => REACCIONES.find((r) => r.id === id)

/** Las reacciones que llegan: suben como burbujas desde el lado de quien las manda (el otro arriba, tú abajo) */
export function ReaccionesFlotantes({ reacciones, yo, nombres }: { reacciones: Reaccion[]; yo: Jugador; nombres: [string, string] }) {
  const vistas = useRef<Set<number> | null>(null)
  const [vivas, setVivas] = useState<(Reaccion & { x: number })[]>([])
  useEffect(() => {
    // Las que ya había al entrar no se enseñan
    if (vistas.current === null) {
      vistas.current = new Set(reacciones.map((r) => r.n))
      return
    }
    const nuevas = reacciones.filter((r) => !vistas.current?.has(r.n))
    if (!nuevas.length) return
    for (const r of nuevas) vistas.current.add(r.n)
    if (nuevas.some((r) => r.j !== yo)) sonar('reaccion')
    setVivas((v) => [...v, ...nuevas.map((r) => ({ ...r, x: 12 + Math.random() * 60 }))])
    for (const r of nuevas) setTimeout(() => setVivas((v) => v.filter((x) => x.n !== r.n)), 3400)
  }, [reacciones, yo])
  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden" aria-live="polite">
      <AnimatePresence>
        {vivas.map((r) => {
          const re = textoDe(r.id)
          if (!re) return null
          const mia = r.j === yo
          return (
            <motion.div
              key={r.n}
              className="absolute flex flex-col items-center"
              style={{ left: `${r.x}%`, [mia ? 'bottom' : 'top']: '14%' }}
              initial={{ opacity: 0, scale: 0.4, y: mia ? 30 : -30 }}
              animate={{ opacity: 1, scale: 1, y: mia ? -90 : 90 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ duration: 2.6, ease: 'easeOut', opacity: { duration: 0.3 }, scale: { type: 'spring', stiffness: 320, damping: 14 } }}
            >
              <span className={re.frase ? 'whitespace-nowrap rounded-2xl bg-white px-3 py-1.5 text-sm font-semibold text-black shadow-xl' : 'text-5xl drop-shadow-[0_6px_10px_rgba(0,0,0,.45)]'}>
                {re.texto}
              </span>
              <span className="mt-1 rounded-full bg-black/45 px-2 py-0.5 text-[10px] font-medium text-white/85">{mia ? 'Tú' : nombres[r.j]}</span>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

/** El botón para mandar una reacción */
export function BotonDeReacciones({
  onReaccion,
  enLaBarra,
}: {
  onReaccion: (id: string) => void
  /** En la barra de la izquierda (móvil tumbado): redondo y se abre a la derecha */ enLaBarra?: boolean
}) {
  const [abierto, setAbierto] = useState(false)
  const caja = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false)
    }
    document.addEventListener('pointerdown', fuera)
    return () => document.removeEventListener('pointerdown', fuera)
  }, [abierto])
  return (
    <div ref={caja} className="relative">
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        className={
          enLaBarra
            ? 'grid h-9 w-9 place-items-center rounded-full bg-black/35 text-white/85 ring-1 ring-white/10 active:bg-black/55'
            : 'grid h-9 w-9 place-items-center rounded-xl border border-[var(--ls-linea)] bg-[var(--ls-sup2)] text-[var(--ls-t2)] hover:text-[var(--ls-t1)]'
        }
        title="Reaccionar"
        aria-label="Reaccionar"
      >
        <SmilePlus className="h-4 w-4" />
      </button>
      <AnimatePresence>
        {abierto && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            className={`absolute z-50 w-[264px] rounded-2xl border border-[var(--ls-linea)] bg-[var(--ls-sup)] p-2 shadow-2xl ${enLaBarra ? 'left-11 top-0' : 'right-0 top-11'}`}
          >
            <div className="grid grid-cols-7 gap-1">
              {REACCIONES.filter((r) => !r.frase).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onReaccion(r.id)
                    setAbierto(false)
                  }}
                  className="grid h-9 place-items-center rounded-lg text-2xl transition-transform hover:scale-125 hover:bg-[var(--ls-sup2)]"
                >
                  {r.texto}
                </button>
              ))}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1 border-t border-[var(--ls-linea)] pt-2">
              {REACCIONES.filter((r) => r.frase).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    onReaccion(r.id)
                    setAbierto(false)
                  }}
                  className="rounded-full border border-[var(--ls-linea)] px-2.5 py-1 text-xs text-[var(--ls-t2)] hover:border-[var(--ls-acc)] hover:text-[var(--ls-t1)]"
                >
                  {r.texto}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** «hace 3 min», «hace 2 h», «hace 1 día» */
export function haceCuanto(iso: string | null, ahora = Date.now()): string {
  if (!iso) return ''
  const s = Math.max(0, (ahora - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'ahora mismo'
  const m = Math.floor(s / 60)
  if (m < 60) return `hace ${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return `hace ${h} h`
  const d = Math.floor(h / 24)
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`
}

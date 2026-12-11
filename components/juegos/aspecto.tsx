'use client'

import { createContext, useContext, useMemo, type CSSProperties, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Coins, PartyPopper, Rocket, Star } from 'lucide-react'
import { AVATARES, EQUIPO_INICIAL, FICHAS, MARCOS, REVERSOS, TABLEROS, TAPETES, type Equipo, type Objeto } from '@/lib/juegos/coleccion'
import { Confeti } from './efectos'

/**
 * EL ASPECTO DE LAS MESAS: lo que cada uno lleva puesto de la colección (coleccion.ts). Lo tuyo lo ve el otro (tu avatar con su marco, el dorso
 * de tus cartas, tus fichas); el tapete, el tablero y la celebración son de tu pantalla. MarcoDeJuego lo pone con `AspectoDeMesa` y cada pieza
 * (Naipe, NaipeFrances, las fichas del póker y del dominó, los tableros) lo lee de aquí.
 */

// ─── Contra la máquina ──────────────────────────────────────────────────────────────────────────────────────────────

const ContextoMaquina = createContext(false)
/** La página de la mesa lo pone si se entra con ?contra=maquina */
export function ContraLaMaquina({ si, children }: { si: boolean; children: ReactNode }) {
  return <ContextoMaquina.Provider value={si}>{children}</ContextoMaquina.Provider>
}
export const useContraLaMaquina = () => useContext(ContextoMaquina)

// ─── Lo que lleva cada uno ──────────────────────────────────────────────────────────────────────────────────────────

export interface Aspecto {
  mio: Equipo
  suyo: Equipo
  /** [el mío, el suyo] */
  niveles: [number, number]
}
const ContextoAspecto = createContext<Aspecto>({ mio: EQUIPO_INICIAL, suyo: EQUIPO_INICIAL, niveles: [1, 1] })
export function AspectoDeMesa({ valor, children }: { valor: Aspecto; children: ReactNode }) {
  return <ContextoAspecto.Provider value={valor}>{children}</ContextoAspecto.Provider>
}
export const useAspecto = () => useContext(ContextoAspecto)
export type DeQuien = 'mio' | 'suyo'

/** El tapete: el elegido o, con «El de cada juego», el del juego */
export function useTapete(delJuego: string): { fondo: string; mueve: boolean } {
  const { mio } = useAspecto()
  const t = TAPETES[mio.tapete]
  return t?.fondo ? { fondo: t.fondo, mueve: Boolean(t.mueve) } : { fondo: delJuego, mueve: false }
}

export interface ColoresDeTablero {
  clara: string
  oscura: string
  marco: string
}
/** Los colores del ajedrez y las damas: los del tablero elegido o los de madera de cada juego */
export function useTablero(madera: ColoresDeTablero): ColoresDeTablero {
  const { mio } = useAspecto()
  return TABLEROS[mio.tablero] ?? madera
}

// ─── Avatar ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** El avatar con su marco (los buenos giran y brillan) y, si se da, el nivel en una chapita */
export function Avatar({ equipo, nombre, tam = 40, nivel, className }: { equipo: Pick<Equipo, 'avatar' | 'marco'>; nombre: string; tam?: number; nivel?: number; className?: string }) {
  const a = AVATARES[equipo.avatar] ?? AVATARES.inicial
  const m = MARCOS[equipo.marco] ?? MARCOS.ninguno
  const aro = m.aro ? Math.max(2, Math.round(tam * 0.085)) : 0
  const dentro = tam - aro * 2
  return (
    <span className={`relative inline-grid shrink-0 place-items-center ${className ?? ''}`} style={{ width: tam, height: tam }}>
      {m.aro && (
        <motion.span
          aria-hidden
          className="absolute inset-0 rounded-full"
          style={{ background: m.aro, boxShadow: m.brillo ? `0 0 ${Math.round(tam * 0.32)}px ${m.brillo}` : undefined }}
          animate={m.gira ? { rotate: 360 } : undefined}
          transition={m.gira ? { repeat: Infinity, duration: 3.5, ease: 'linear' } : undefined}
        />
      )}
      <span
        className="relative grid select-none place-items-center rounded-full font-bold leading-none"
        style={{
          width: dentro,
          height: dentro,
          background: a.fondo,
          color: a.tinta ?? '#fff',
          fontSize: a.emoji ? dentro * 0.56 : dentro * 0.44,
          boxShadow: aro ? 'inset 0 0 0 1px rgba(0,0,0,.4)' : 'inset 0 0 0 1px rgba(255,255,255,.14)',
        }}
      >
        {a.emoji ?? (nombre.trim()[0] ?? '?').toUpperCase()}
      </span>
      {nivel != null && (
        <span
          className="absolute grid place-items-center rounded-full bg-[#141414] px-1 font-bold tabular-nums leading-none text-amber-300 ring-1 ring-amber-300/60"
          style={
            tam < 36
              ? { left: '50%', transform: 'translateX(-50%)', bottom: -6, minWidth: 14, height: 12, fontSize: 8 }
              : { right: -tam * 0.08, bottom: -tam * 0.06, minWidth: Math.max(15, tam * 0.4), height: Math.max(15, tam * 0.4), fontSize: Math.max(9, tam * 0.24) }
          }
        >
          {nivel}
        </span>
      )}
    </span>
  )
}

// ─── Dorso de las cartas ────────────────────────────────────────────────────────────────────────────────────────────

function Emblema({ tipo, color, tam }: { tipo: 'rombo' | 'estrella' | 'corona' | 'chip'; color: string; tam: number }) {
  if (tipo === 'rombo')
    return <div style={{ width: tam, height: tam, transform: 'rotate(45deg)', border: `1.5px solid ${color}`, background: `radial-gradient(circle, ${color}73, transparent 70%)` }} />
  const s = tam * 1.25
  if (tipo === 'estrella')
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden>
        <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" fill={`${color}55`} stroke={color} strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    )
  if (tipo === 'corona')
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden>
        <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" fill={`${color}40`} stroke={color} strokeWidth="1.4" strokeLinejoin="round" />
        <circle cx="12" cy="15" r="1.4" fill={color} />
      </svg>
    )
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden>
      <rect x="6.5" y="6.5" width="11" height="11" rx="1.5" fill={`${color}30`} stroke={color} strokeWidth="1.3" />
      <rect x="9.5" y="9.5" width="5" height="5" rx=".6" fill={color} opacity=".8" />
      {[8.5, 12, 15.5].map((x) => (
        <g key={x} stroke={color} strokeWidth="1.2" strokeLinecap="round">
          <path d={`M${x} 6.5V3.5`} />
          <path d={`M${x} 17.5v3`} />
          <path d={`M6.5 ${x}H3.5`} />
          <path d={`M17.5 ${x}h3`} />
        </g>
      ))}
    </svg>
  )
}

/** El dorso de una carta boca abajo (la española y la francesa), con el borde de papel incluido */
export function DorsoDeCarta({
  id,
  ancho,
  alto,
  radio,
  padding,
  sombra,
  style,
  className,
}: {
  id: string
  ancho: number
  alto: number
  radio: number
  padding: number
  sombra?: string
  style?: CSSProperties
  className?: string
}) {
  const r = REVERSOS[id] ?? REVERSOS.clasico
  return (
    <div className={className} style={{ width: ancho, height: alto, borderRadius: radio, padding, background: r.papel ?? '#F6EFE0', boxShadow: sombra, flex: '0 0 auto', ...style }}>
      <motion.div
        style={{
          width: '100%',
          height: '100%',
          borderRadius: Math.max(2, radio - 2),
          border: `1.5px solid ${r.filete}`,
          background: r.panel,
          display: 'grid',
          placeItems: 'center',
          overflow: 'hidden',
        }}
        animate={r.mueve ? { backgroundPosition: ['0% 0%', '100% 100%', '0% 0%'] } : undefined}
        transition={r.mueve ? { repeat: Infinity, duration: 7, ease: 'linear' } : undefined}
      >
        <Emblema tipo={r.emblema} color={r.color} tam={ancho * 0.34} />
      </motion.div>
    </div>
  )
}

/** El dorso que toca: el de quien tiene esas cartas (`suyo` para las del otro; el mazo y lo tuyo, el tuyo) */
export function useReverso(de: DeQuien = 'mio'): string {
  const a = useAspecto()
  return a[de].reverso
}
/** Los colores lisos del dorso (para las fichas de dominó boca abajo) */
export const lisoDelReverso = (id: string) => {
  const r = REVERSOS[id] ?? REVERSOS.clasico
  return { fondo: r.liso, filete: r.filete }
}

// ─── Fichas del póker ───────────────────────────────────────────────────────────────────────────────────────────────

export function useFichas(de: DeQuien = 'mio') {
  const a = useAspecto()
  return FICHAS[a[de].fichas] ?? FICHAS.naranja
}

/** Una ficha de póker vista desde arriba */
export function FichaDePoker({ tam = 16, id }: { tam?: number; id: string }) {
  const f = FICHAS[id] ?? FICHAS.naranja
  return (
    <span className="relative inline-block shrink-0" style={{ width: tam, height: tam }}>
      <span className="absolute inset-0 rounded-full border-2 border-dashed" style={{ background: f.cara, borderColor: f.canto, boxShadow: f.brillo ? `0 0 ${tam * 0.5}px ${f.brillo}` : undefined }} />
      <span className="absolute inset-[30%] rounded-full" style={{ background: f.centro }} />
    </span>
  )
}

/** Una pila de fichas de póker de lado */
export function PilaDeFichasDe({ n, id, tam = 26, animada = true }: { n: number; id: string; tam?: number; animada?: boolean }) {
  const f = FICHAS[id] ?? FICHAS.naranja
  return (
    <div className="relative" style={{ width: tam, height: tam * 0.55 + n * (tam * 0.16) }}>
      {Array.from({ length: n }, (_, i) => (
        <motion.span
          key={i}
          initial={animada ? { y: -30, opacity: 0 } : false}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.3 + i * 0.06, type: 'spring', stiffness: 400, damping: 18 }}
          className="absolute left-0 block rounded-[50%] border-2 border-dashed"
          style={{
            bottom: i * tam * 0.16,
            width: tam,
            height: tam * 0.55,
            background: f.cara,
            borderColor: f.canto,
            boxShadow: `0 2px 0 rgba(0,0,0,.35)${f.brillo && i === n - 1 ? `, 0 0 ${tam * 0.6}px ${f.brillo}` : ''}`,
          }}
        />
      ))}
    </div>
  )
}

// ─── Celebraciones ──────────────────────────────────────────────────────────────────────────────────────────────────

function Lluvia({ n, pieza, dura = [2.2, 3.6] }: { n: number; pieza: (i: number) => ReactNode; dura?: [number, number] }) {
  const ps = useMemo(
    () => Array.from({ length: n }, (_, i) => ({ i, x: Math.random() * 100, deriva: (Math.random() - 0.5) * 120, retraso: Math.random() * 0.9, dura: dura[0] + Math.random() * (dura[1] - dura[0]) })),
    [n, dura],
  )
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden>
      {ps.map((p) => (
        <motion.span
          key={p.i}
          className="absolute top-0 block"
          style={{ left: `${p.x}%` }}
          initial={{ y: -40, x: 0, opacity: 1 }}
          animate={{ y: 900, x: p.deriva, opacity: [1, 1, 0] }}
          transition={{ duration: p.dura, delay: p.retraso, ease: 'easeIn' }}
        >
          {pieza(p.i)}
        </motion.span>
      ))}
    </div>
  )
}

const Moneda = ({ i }: { i: number }) => (
  <motion.span
    className="block rounded-full"
    style={{ width: 18, height: 18, background: 'radial-gradient(circle at 35% 30%, #FFF6C2, #F5C542 45%, #A87410 100%)', boxShadow: 'inset 0 0 0 2px rgba(120,80,0,.45)' }}
    animate={{ scaleX: [1, 0.15, 1] }}
    transition={{ repeat: Infinity, duration: 0.5 + (i % 5) * 0.1 }}
  />
)

function Fuegos() {
  const salvas = useMemo(
    () =>
      Array.from({ length: 7 }, (_, k) => ({
        k,
        x: 12 + Math.random() * 76,
        y: 12 + Math.random() * 45,
        retraso: k * 0.35 + Math.random() * 0.2,
        color: ['#F26212', '#FACC15', '#60A5FA', '#F472B6', '#34D399', '#FFFFFF', '#A78BFA'][k % 7],
      })),
    [],
  )
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-hidden" aria-hidden>
      {salvas.map((s) => (
        <div key={s.k} className="absolute" style={{ left: `${s.x}%`, top: `${s.y}%` }}>
          {Array.from({ length: 16 }, (_, i) => {
            const ang = (i / 16) * Math.PI * 2
            return (
              <motion.span
                key={i}
                className="absolute block h-1.5 w-1.5 rounded-full"
                style={{ background: s.color, boxShadow: `0 0 8px ${s.color}` }}
                initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
                animate={{ x: Math.cos(ang) * 90, y: Math.sin(ang) * 90 + 30, opacity: [0, 1, 1, 0], scale: [0.4, 1.2, 1, 0.6] }}
                transition={{ duration: 1.4, delay: s.retraso, ease: 'easeOut' }}
              />
            )
          })}
        </div>
      ))}
    </div>
  )
}

/** Lo que salta al ganar (o al subir de nivel), según la celebración que lleves */
export function Celebracion({ tipo }: { tipo: string }) {
  if (tipo === 'monedas') return <Lluvia n={46} pieza={(i) => <Moneda i={i} />} />
  if (tipo === 'estrellas')
    return (
      <Lluvia
        n={56}
        pieza={(i) => (
          <motion.span
            className="block leading-none"
            style={{ color: i % 3 ? '#FACC15' : '#FFFFFF', fontSize: 12 + (i % 4) * 5, filter: 'drop-shadow(0 0 6px rgba(250,204,21,.8))' }}
            animate={{ rotate: 360, scale: [1, 1.4, 1] }}
            transition={{ repeat: Infinity, duration: 1.2 + (i % 3) * 0.4 }}
          >
            ★
          </motion.span>
        )}
      />
    )
  if (tipo === 'fuegos')
    return (
      <>
        <Fuegos />
        <Confeti piezas={40} />
      </>
    )
  return <Confeti />
}

// ─── Muestras para la colección ─────────────────────────────────────────────────────────────────────────────────────

const ICONO_DE_CELEBRACION: Record<string, typeof Star> = { confeti: PartyPopper, monedas: Coins, estrellas: Star, fuegos: Rocket }

/** Cómo se ve un objeto de la colección, en pequeño */
export function MuestraDeObjeto({ o, nombre, tam = 44 }: { o: Objeto; nombre: string; tam?: number }) {
  switch (o.categoria) {
    case 'avatar':
      return <Avatar equipo={{ avatar: o.id, marco: 'ninguno' }} nombre={nombre} tam={tam} />
    case 'marco':
      return <Avatar equipo={{ avatar: 'inicial', marco: o.id }} nombre={nombre} tam={tam} />
    case 'reverso': {
      const ancho = Math.round(tam * 0.7)
      return <DorsoDeCarta id={o.id} ancho={ancho} alto={tam} radio={4} padding={2} sombra="0 2px 6px rgba(0,0,0,.35)" />
    }
    case 'fichas':
      return (
        <span className="grid place-items-center" style={{ width: tam, height: tam }}>
          <PilaDeFichasDe n={3} id={o.id} tam={tam * 0.62} animada={false} />
        </span>
      )
    case 'tapete': {
      const fondo = TAPETES[o.id]?.fondo ?? 'radial-gradient(120% 90% at 50% 30%, #1F6B4C 0%, #14503A 48%, #0B3124 100%)'
      return (
        <span
          className="block rounded-lg"
          style={{ width: tam * 1.3, height: tam, background: fondo, backgroundSize: TAPETES[o.id]?.mueve ? '100% 100%' : undefined, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.08)' }}
        />
      )
    }
    case 'tablero': {
      const c = TABLEROS[o.id] ?? { clara: '#F0D9B5', oscura: '#B58863', marco: '#2A1C13' }
      return (
        <span className="grid grid-cols-4 overflow-hidden rounded-md" style={{ width: tam, height: tam, border: `3px solid ${c.marco}` }}>
          {Array.from({ length: 16 }, (_, i) => (
            <span key={i} style={{ background: (Math.floor(i / 4) + i) % 2 ? c.oscura : c.clara }} />
          ))}
        </span>
      )
    }
    case 'celebracion': {
      const I = ICONO_DE_CELEBRACION[o.id] ?? PartyPopper
      return (
        <span className="grid place-items-center rounded-full bg-gradient-to-br from-[#F26212] to-[#FACC15] text-white" style={{ width: tam, height: tam }}>
          <I style={{ width: tam * 0.5, height: tam * 0.5 }} />
        </span>
      )
    }
  }
}

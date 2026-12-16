'use client'

import { createContext, useContext, useMemo, type CSSProperties, type ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Coins, PartyPopper, Rocket, Star } from 'lucide-react'
import { AVATARES, EQUIPO_INICIAL, FICHAS, MARCOS, REVERSOS, TABLEROS, TAPETES, type EmblemaDelDorso, type Equipo, type Objeto } from '@/lib/juegos/coleccion'
import { Confeti } from './efectos'
import { EfectoVivo } from './vivos'

/**
 * EL ASPECTO DE LAS MESAS: lo que cada uno lleva puesto de la colección (coleccion.ts). Lo tuyo lo ve el otro (tu avatar con su marco, el dorso
 * de tus cartas, tus fichas); el tapete, el tablero y la celebración son de tu pantalla. MarcoDeJuego lo pone con `AspectoDeMesa` y cada pieza
 * (Naipe, NaipeFrances, las fichas del póker y del dominó, los tableros) lo lee de aquí.
 */

// ─── Qué mesa ───────────────────────────────────────────────────────────────────────────────────────────────────────

/** La mesa que se está mirando: una montada (`mesa`, su clave), la de practicar contra la máquina (`maquina`) o, sin nada, la de siempre */
export interface CualMesaValor {
  maquina?: boolean
  mesa?: string | null
}
const ContextoMesa = createContext<CualMesaValor>({})
/** La página de la mesa lo pone según la dirección (?mesa=… o ?contra=maquina) */
export function CualMesa({ children, ...valor }: CualMesaValor & { children: ReactNode }) {
  const v = useMemo(() => ({ maquina: Boolean(valor.maquina), mesa: valor.mesa ?? null }), [valor.maquina, valor.mesa])
  return <ContextoMesa.Provider value={v}>{children}</ContextoMesa.Provider>
}
export const useCualMesa = () => useContext(ContextoMesa)
/** Si es la de practicar contra la máquina */
export const useContraLaMaquina = () => Boolean(useContext(ContextoMesa).maquina)

// ─── Lo que lleva cada uno ──────────────────────────────────────────────────────────────────────────────────────────

export interface Aspecto {
  /** Lo mío y, en una mesa de dos, lo del otro (en una de más, lo del siguiente) */
  mio: Equipo
  suyo: Equipo
  /** [el mío, el suyo] */
  niveles: [number, number]
  /** Lo de cada sitio de la mesa, su nivel, si es la máquina, y el mío */
  sitios?: Equipo[]
  nivelesSitios?: number[]
  maquinas?: boolean[]
  yo?: number
}
const ContextoAspecto = createContext<Aspecto>({ mio: EQUIPO_INICIAL, suyo: EQUIPO_INICIAL, niveles: [1, 1] })
export function AspectoDeMesa({ valor, children }: { valor: Aspecto; children: ReactNode }) {
  return <ContextoAspecto.Provider value={valor}>{children}</ContextoAspecto.Provider>
}
export const useAspecto = () => useContext(ContextoAspecto)
/** De quién son esas cartas o fichas: lo mío, lo del otro (mesas de dos) o lo de un sitio de la mesa */
export type DeQuien = 'mio' | 'suyo' | number
export const equipoDe = (a: Aspecto, de: DeQuien): Equipo => (typeof de === 'number' ? (a.sitios?.[de] ?? (de === a.yo ? a.mio : a.suyo)) : a[de])

/**
 * Quién se sienta en un sitio: su equipo (avatar, marco, fichas…), si es la máquina y su nivel (la máquina no tiene). Sin `sitio`, en una mesa de dos:
 * lo mío con `soyYo` y si no lo del otro. Lo usan la etiqueta de jugador de todas las mesas y las placas del póker.
 */
export function quienEsDe(a: Aspecto, sitio?: number, soyYo?: boolean): { equipo: Equipo; esLaMaquina: boolean; nivel: number | undefined } {
  const i = sitio ?? (soyYo ? a.yo : undefined)
  const equipo = i !== undefined && a.sitios?.[i] ? a.sitios[i] : soyYo ? a.mio : a.suyo
  const esLaMaquina = i !== undefined && a.maquinas ? Boolean(a.maquinas[i]) : !soyYo && Boolean(a.maquinas?.some((m, k) => m && k !== a.yo))
  const nivel = esLaMaquina ? undefined : i !== undefined && a.nivelesSitios ? a.nivelesSitios[i] : soyYo ? a.niveles[0] : a.niveles[1]
  return { equipo, esLaMaquina, nivel }
}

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

function Emblema({ tipo, color, tam }: { tipo: EmblemaDelDorso; color: string; tam: number }) {
  if (tipo === 'rombo')
    return <div style={{ width: tam, height: tam, transform: 'rotate(45deg)', border: `1.5px solid ${color}`, background: `radial-gradient(circle, ${color}73, transparent 70%)` }} />
  const s = tam * 1.25
  if (tipo === 'estrella')
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden>
        <path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" fill={`${color}55`} stroke={color} strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    )
  if (tipo === 'llama')
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden>
        <path d="M12 2c.6 3.4 5.2 5.6 5.2 10.4A5.2 5.2 0 0 1 12 17.6a5.2 5.2 0 0 1-5.2-5.2c0-2.5 1.4-4.2 2.7-5.4.1 2 .9 3.2 2.1 3.7C11.2 7.8 11.2 4.7 12 2z" fill={`${color}55`} stroke={color} strokeWidth="1.3" strokeLinejoin="round" />
        <path d="M12 12.2c.9 1.3 2 2 2 3.4a2 2 0 0 1-4 0c0-1.3 1.1-2 2-3.4z" fill={color} opacity=".85" />
      </svg>
    )
  if (tipo === 'copo')
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden>
        <g stroke={color} strokeWidth="1.4" strokeLinecap="round" fill="none">
          <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
          <path d="M9.6 4.6 12 7l2.4-2.4M9.6 19.4 12 17l2.4 2.4" />
        </g>
      </svg>
    )
  if (tipo === 'rayo')
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden>
        <path d="M13.5 2.5 5 13.5h6l-1.5 8 9-11.5h-6z" fill={`${color}66`} stroke={color} strokeWidth="1.3" strokeLinejoin="round" />
      </svg>
    )
  if (tipo === 'luna')
    return (
      <svg width={s} height={s} viewBox="0 0 24 24" aria-hidden>
        <path d="M15.5 3.5a8.5 8.5 0 1 0 5 13.2A7 7 0 0 1 15.5 3.5z" fill={`${color}55`} stroke={color} strokeWidth="1.3" strokeLinejoin="round" />
        <circle cx="18.5" cy="5.5" r=".9" fill={color} />
        <circle cx="20.5" cy="9.5" r=".6" fill={color} />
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
          position: 'relative',
        }}
        animate={r.mueve ? { backgroundPosition: ['0% 0%', '100% 100%', '0% 0%'] } : undefined}
        transition={r.mueve ? { repeat: Infinity, duration: 7, ease: 'linear' } : undefined}
      >
        <EfectoVivo efecto={r.efecto} en="carta" />
        <div className="relative">
          <Emblema tipo={r.emblema} color={r.color} tam={ancho * 0.34} />
        </div>
      </motion.div>
    </div>
  )
}

/** El dorso que toca: el de quien tiene esas cartas (`suyo` para las del otro; el mazo y lo tuyo, el tuyo) */
export function useReverso(de: DeQuien = 'mio'): string {
  const a = useAspecto()
  return equipoDe(a, de).reverso
}
/** Los colores lisos del dorso (para las fichas de dominó boca abajo) */
export const lisoDelReverso = (id: string) => {
  const r = REVERSOS[id] ?? REVERSOS.clasico
  return { fondo: r.liso, filete: r.filete }
}

// ─── Fichas del póker ───────────────────────────────────────────────────────────────────────────────────────────────

export function useFichas(de: DeQuien = 'mio') {
  const a = useAspecto()
  return FICHAS[equipoDe(a, de).fichas] ?? FICHAS.naranja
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

/** Los valores de las fichas del casino, cada uno con su color de toda la vida */
const VALORES_DE_FICHA = [
  { v: 1, cara: '#F1F5F9', canto: '#64748B' },
  { v: 5, cara: '#DC2626', canto: '#FEE2E2' },
  { v: 25, cara: '#16A34A', canto: '#DCFCE7' },
  { v: 100, cara: '#1F2937', canto: '#E5E7EB' },
  { v: 500, cara: '#7C3AED', canto: '#EDE9FE' },
  { v: 1000, cara: '#F26212', canto: '#FFE4D2' },
  { v: 5000, cara: '#D4A017', canto: '#FFF4C2' },
  { v: 25_000, cara: '#0EA5E9', canto: '#E0F2FE' },
  { v: 100_000, cara: '#DB2777', canto: '#FCE7F3' },
]

/**
 * UN MONTÓN DE FICHAS como en el casino: columnas de hasta 10 fichas. Cuantas más fichas hay, más alto y más columnas (crece siempre con la cifra,
 * poco a poco: de 1 ficha con 50 a 40 con un millón), y del color del valor que toca; la última columna, con fichas de cambio del valor de abajo.
 * Sin animaciones: se pinta de una vez. La cifra exacta va al lado.
 */
export function MontonDeFichas({ n, tam = 16, max = 4 }: { n: number; tam?: number; max?: number }) {
  const cuanto = Math.max(0, Math.floor(n))
  if (!cuanto) return null
  let k = 0
  for (let i = 0; i < VALORES_DE_FICHA.length; i++) if (cuanto / VALORES_DE_FICHA[i].v >= 10) k = i
  const d = VALORES_DE_FICHA[k]
  const cambio = VALORES_DE_FICHA[Math.max(0, k - 1)]
  const fichas = Math.max(1, Math.min(max * 10, Math.round(3 * Math.log2(Math.max(1, cuanto / 50)))))
  const columnas = Math.ceil(fichas / 10)
  const alto = tam * 0.55
  const paso = tam * 0.17
  return (
    <div className="flex items-end" style={{ gap: tam * 0.1 }} aria-hidden>
      {Array.from({ length: columnas }, (_, c) => {
        const h = Math.min(10, fichas - c * 10)
        const f = columnas > 1 && c === columnas - 1 ? cambio : d
        return (
          <div key={c} className="relative" style={{ width: tam, height: alto + (h - 1) * paso }}>
            {Array.from({ length: h }, (_, i) => (
              <span
                key={i}
                className="absolute left-0 block rounded-[50%] border-2 border-dashed"
                style={{ bottom: i * paso, width: tam, height: alto, background: f.cara, borderColor: f.canto, boxShadow: '0 1.5px 0 rgba(0,0,0,.4)' }}
              />
            ))}
          </div>
        )
      })}
    </div>
  )
}

/**
 * UN MONTÓN DE FICHAS DE CASINO (16 dic 2026, Raúl: «añade montoncitos de fichas, que se vea visualmente que mole»). Columnas de colores, como las
 * deja el crupier: se empieza por el valor más gordo que da AL MENOS 4 fichas (con el más gordo de todos saldrían columnas de una ficha, que parecen
 * sueltas) y lo que sobra baja a los valores pequeños, cada uno con su color. Una columna lleva como mucho `alturaMax`; si sobran, otra del mismo
 * valor, hasta `columnas` (lo que no cabe no se pinta: es un dibujo, la cifra va al lado). Las fichas nuevas caen encima (solo transform y opacidad).
 */
export function columnasDeCasino(n: number, columnas = 5, alturaMax = 10): Array<{ v: number; h: number }> {
  const cuanto = Math.max(0, Math.floor(n))
  let d = 0
  for (let i = 0; i < VALORES_DE_FICHA.length; i++) if (cuanto / VALORES_DE_FICHA[i].v >= 4) d = i
  const cols: Array<{ v: number; h: number }> = []
  let resto = cuanto
  for (; d >= 0 && cols.length < columnas; d--) {
    const v = VALORES_DE_FICHA[d].v
    let k = Math.floor(resto / v)
    resto -= k * v
    while (k > 0 && cols.length < columnas) {
      const h = Math.min(alturaMax, k)
      cols.push({ v, h })
      k -= h
    }
  }
  return cols
}
export function MontonDeCasino({ n, tam = 26, columnas = 5, alturaMax = 10 }: { n: number; tam?: number; columnas?: number; alturaMax?: number }) {
  const cols = columnasDeCasino(n, columnas, alturaMax)
  if (!cols.length) return null
  // De lado: la cara es una elipse y el grosor asoma por debajo (una sombra con la misma forma, del color del canto oscurecido)
  const cara = Math.round(tam * 0.46)
  const grosor = Math.max(3, Math.round(tam * 0.17))
  return (
    <div className="relative flex items-end" style={{ gap: Math.round(tam * 0.08), paddingBottom: grosor }} aria-hidden>
      <span className="pointer-events-none absolute inset-x-[-14%] -bottom-[2px] block" style={{ height: tam * 0.55, background: 'radial-gradient(ellipse at 50% 60%, rgba(0,0,0,.55), transparent 70%)' }} />
      {cols.map((c, ci) => {
        const f = VALORES_DE_FICHA.find((x) => x.v === c.v) ?? VALORES_DE_FICHA[0]
        return (
          <div key={`${c.v}-${ci}`} className="relative" style={{ width: tam, height: cara + (c.h - 1) * grosor }}>
            {Array.from({ length: c.h }, (_, i) => (
              <motion.span
                key={i}
                initial={{ y: -tam, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 520, damping: 28, delay: Math.min(0.45, ci * 0.05 + i * 0.03) }}
                className="absolute left-0 block rounded-[50%]"
                style={{
                  bottom: i * grosor,
                  width: tam,
                  height: cara,
                  // La cara: el color, un anillo de rayas del canto y el centro
                  background: `radial-gradient(ellipse at 50% 50%, ${f.cara} 0 38%, transparent 39%), repeating-conic-gradient(from 0deg, ${f.canto} 0 12deg, ${f.cara} 12deg 30deg), ${f.cara}`,
                  boxShadow: `inset 0 0 0 ${Math.max(1, Math.round(tam * 0.06))}px ${f.cara}, 0 ${grosor}px 0 color-mix(in srgb, ${f.cara} 62%, #000), 0 ${grosor + 1}px 3px rgba(0,0,0,.5)`,
                }}
              />
            ))}
          </div>
        )
      })}
    </div>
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
          className="relative block overflow-hidden rounded-lg"
          style={{ width: tam * 1.3, height: tam, background: fondo, backgroundSize: TAPETES[o.id]?.mueve ? '100% 100%' : undefined, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.08)' }}
        >
          {/* Lo vivo, como en una mesa de verdad y en pequeño (dibujado a 520 × 400 y encogido) */}
          {TAPETES[o.id]?.efecto && (
            <span className="absolute left-0 top-0" style={{ width: 520, height: 400, transform: `scale(${(tam * 1.3) / 520})`, transformOrigin: 'top left' }}>
              <EfectoVivo efecto={TAPETES[o.id]?.efecto} en="mesa" />
            </span>
          )}
        </span>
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
